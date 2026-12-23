import type { Config } from './config.ts'
import type {
  Activities,
  HubState,
  MergedPull,
  Need,
  OpenPull,
  OwnerIssue,
  Pending,
  ServerEvents,
  Source,
  Spendings,
  TreeNode,
} from './events.ts'
import type { Issues, ReadIssue } from './github/issues.ts'
import type { Pulls } from './github/pulls.ts'
import { bothNames, type OpenSession, type ReadSessions } from './sessions/read.ts'
import { needsOf, withStanding } from './needs.ts'
import { pendingOf } from './pending.ts'
import { closedReaders } from './readers.ts'
import { buildTree } from './tree.ts'

type Listener = <K extends keyof ServerEvents>(event: K, data: ServerEvents[K]) => void

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Holds what the page shows and tells every listener when it changes. */
export class Hub {
  readonly #startedAt: string
  readonly #sources: Source[]
  readonly #listeners = new Set<Listener>()
  readonly #now: () => Date
  readonly #demo: boolean
  readonly #config: Config
  readonly #folders: string[]
  #tree: TreeNode
  #needs: Need[] = []
  #issues: ReadIssue[] = []
  #pending: Pending = { issues: [], nodes: {} }
  #activity: Activities = {}
  #spending: Spendings = { agents: {}, pricesFrom: null, unpriced: [] }
  #sessions: OpenSession[] | null = null
  /** The roster's agents whose only session is in a folder the hub doesn't watch. */
  #elsewhere = new Set<string>()
  #lastOpen = new Map<string, string>()
  #pulls: Omit<Pulls, 'open'> & { open: OpenPull[] } = { open: [], merged: [], issues: [], problem: null }

  constructor(config: Config, demo = false, now: () => Date = () => new Date()) {
    this.#demo = demo
    this.#now = now
    this.#config = config
    this.#folders = config.workspaceFolders.flatMap(bothNames)
    this.#tree = buildTree(config.roster, null)
    this.#startedAt = now().toISOString()
    this.#sources = [
      {
        id: 'configuration',
        name: 'Configuration',
        covers: count(config.roster.length, 'agent in the roster', 'agents in the roster'),
        lastReadAt: this.#startedAt,
        problem: null,
      },
      {
        id: 'sessions',
        name: 'Sessions on this machine',
        covers: count(config.workspaceFolders.length, 'workspace folder', 'workspace folders'),
        lastReadAt: null,
        problem: null,
      },
      {
        id: 'github',
        name: 'GitHub',
        covers: count(config.repositories.length, 'repository', 'repositories'),
        lastReadAt: null,
        problem: null,
      },
      {
        id: 'issues',
        name: 'Issues',
        covers: count(config.repositories.length, 'repository', 'repositories'),
        lastReadAt: null,
        problem: null,
      },
      {
        id: 'activity',
        name: 'Activity',
        covers: count(config.workspaceFolders.length, 'workspace folder', 'workspace folders'),
        lastReadAt: null,
        problem: null,
      },
    ]
  }

  state(): HubState {
    return {
      startedAt: this.#startedAt,
      sentAt: this.#now().toISOString(),
      demo: this.#demo,
      sources: this.#sources.map((s) => ({ ...s })),
    }
  }

  tree(): TreeNode {
    return this.#tree
  }

  merged(): MergedPull[] {
    return this.#pulls.merged
  }

  needs(): Need[] {
    return this.#needs
  }

  /** Everything pending on each node, with every open issue. */
  pending(): Pending {
    return this.#pending
  }

  /** The open sessions as last read. Only their transcripts are followed. */
  sessions(): OpenSession[] {
    return this.#sessions ?? []
  }

  /** When a source was last read. One that can't be read leaves what was there, and its time. */
  readAt(id: Source['id']): Date | null {
    const at = this.#sources.find((s) => s.id === id)!.lastReadAt
    return at === null ? null : new Date(at)
  }

  activity(): Activities {
    return this.#activity
  }

  spending(): Spendings {
    return this.#spending
  }

  /** Activity, spending and when an agent was last open come out of the same transcripts. */
  async refreshActivity(
    read: () => Promise<{
      activity: Activities
      spending: Spendings
      lastOpen?: Map<string, string>
    }>,
  ): Promise<void> {
    await this.#refresh('activity', async () => {
      const { activity, spending, lastOpen } = await read()
      if (lastOpen) this.#lastOpen = lastOpen
      if (JSON.stringify(activity) !== JSON.stringify(this.#activity)) {
        this.#activity = activity
        this.#send('activity', activity)
      }
      if (JSON.stringify(spending) !== JSON.stringify(this.#spending)) {
        this.#spending = spending
        this.#send('spending', spending)
      }
      return null
    })
  }

  async refreshSessions(read: () => Promise<ReadSessions>): Promise<void> {
    await this.#refresh('sessions', async () => {
      const { sessions, elsewhere } = await read()
      this.#sessions = sessions
      this.#elsewhere = new Set(elsewhere)
      return null
    })
  }

  async refreshPulls(read: () => Promise<Pulls>): Promise<void> {
    await this.#refresh('github', async () => {
      const before = JSON.stringify(this.#pulls.merged)
      const now = await read()
      this.#pulls = { ...now, open: withStanding(now.open, this.#config.repositories) }
      if (JSON.stringify(this.#pulls.merged) !== before) this.#send('merged', this.#pulls.merged)
      return this.#pulls.problem
    })
  }

  /** The issues for the owner, when they can say that another has lost the label: read whole, and last. */
  #ownersNow(): OwnerIssue[] | null {
    const [pulls, issues] = [this.readAt('github'), this.readAt('issues')]
    return pulls && issues && pulls >= issues && this.#pulls.problem === null ? this.#pulls.issues : null
  }

  async refreshIssues(read: () => Promise<Issues>): Promise<void> {
    await this.#refresh('issues', async () => {
      const { issues, problem } = await read()
      this.#issues = issues
      return problem
    })
  }

  /** A failure keeps what was last read, and the source says what went wrong. */
  async #refresh(id: Source['id'], read: () => Promise<string | null>): Promise<void> {
    const source = this.#sources.find((s) => s.id === id)!
    const before = source.problem
    try {
      source.problem = await read()
      source.lastReadAt = this.#now().toISOString()
      const { roster } = this.#config
      const named = this.#sessions && new Set([...this.#sessions.flatMap((s) => s.name ?? []), ...this.#elsewhere])
      const readers = closedReaders(roster, named, this.#pulls.open, this.#lastOpen)
      const stopped = roster.flatMap((a) => {
        const s = this.#activity[a.name]?.stopped
        return s ? { agent: a.name, project: a.project, stopped: s } : []
      })
      const needs = needsOf(this.#pulls.open, this.#pulls.issues, readers, stopped)
      if (JSON.stringify(needs) !== JSON.stringify(this.#needs)) {
        this.#needs = needs
        this.#send('needs', needs)
      }
      const tree = buildTree(
        roster,
        this.#sessions,
        { ...this.#pulls, others: this.#issues, readers, stopped },
        this.#config.repositories,
        this.#lastOpen,
        this.#folders,
        this.#elsewhere,
      )
      if (JSON.stringify(tree) !== JSON.stringify(this.#tree)) {
        this.#tree = tree
        this.#send('tree', tree)
      }
      const pending = pendingOf(
        tree,
        this.#pulls.open,
        this.#issues,
        this.#config.repositories,
        this.#pulls.merged,
        this.#ownersNow(),
      )
      if (JSON.stringify(pending) !== JSON.stringify(this.#pending)) {
        this.#pending = pending
        this.#send('pending', pending)
      }
    } catch (error) {
      source.problem =
        // An error about a transcript can name a path or hold a piece of its text.
        error instanceof Error && id !== 'activity' ? error.message : 'It could not be read.'
    }
    if (source.problem !== before) this.publish()
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  publish(): void {
    this.#send('hub', this.state())
  }

  #send<K extends keyof ServerEvents>(event: K, data: ServerEvents[K]): void {
    for (const listener of this.#listeners) listener(event, data)
  }
}
