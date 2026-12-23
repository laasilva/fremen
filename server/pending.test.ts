import { describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'
import type { OpenPull, OwnerIssue } from './events.ts'
import type { ReadIssue } from './github/issues.ts'
import { Hub } from './hub.ts'
import { pendingOf } from './pending.ts'
import { issueState, pendingOn } from '../web/src/kinds.ts'

// Every agent, repository and issue here is invented.
const APP = 'example-org/app'
const SITE = 'example-org/site'
const at = '2030-01-01T10:00:00Z'
const issue = (number: number, change: Partial<ReadIssue> = {}): ReadIssue => ({
  repository: APP, number, title: `Issue ${number}`, url: '', openedAt: '2030-01-01T10:00:00Z',
  labels: [], milestone: null, assignees: [], blockedBy: [], forOwner: null, agent: null, ...change,
})
const pull = (number: number, change: Partial<OpenPull> = {}): OpenPull => ({
  repository: APP, number, title: `Pull ${number}`, url: '', agent: 'Grace', draft: true,
  openedAt: '2030-01-01T10:00:00Z', read: null, changedSinceRead: false,
  checks: { state: 'none', at: null, dated: 'check' }, tested: null, conflicts: false, needsFirst: [], unreadable: null, unreadSince: null,
  size: { added: 1, removed: 0, files: 1 }, outOfDraftAt: null, stands: { can: 'now' }, release: null, ...change,
})

const config = parseConfig(
  JSON.stringify({
    port: 4747,
    workspaceFolders: ['/work/example'],
    repositories: [{ name: APP, project: 'Orchard' }, { name: SITE, project: 'Lantern' }, 'example-org/loose'],
    roster: [
      { name: 'Ada', role: 'Planner', plans: true },
      { name: 'Edsger', role: 'Operations' },
      { name: 'Grace', role: 'Coder', project: 'Orchard' },
    ],
  }),
)
it('says of an issue what the others and the pull requests say of it', () => {
  const tree = new Hub(config).tree()
  const forOwner = { decides: true, recommendations: [] }
  const blocked = issue(7, {
    blockedBy: [{ name: `${APP}#8`, title: 'Before', open: true }, { name: `${APP}#2`, title: 'Done', open: false }, { name: 'else/where#1', title: 'Far', open: true }],
  })
  const { issues } = pendingOf(tree, [], [blocked, issue(8, { forOwner })], config.repositories)
  expect(issues[0]).toMatchObject({
    agent: null,
    blockedBy: [{ name: `${APP}#8`, forOwner: true, open: true }, { open: false, forOwner: false }, { name: 'else/where#1', forOwner: false }],
    holdsUp: [],
  })
  expect(issues[1]).toMatchObject({ forOwner, holdsUp: [`${APP}#7`] })
})

describe('an issue that loses the owner\'s label', () => {
  const forOwner = { decides: true, recommendations: [] }
  const labelled = issue(7, { forOwner, labels: ['needs: owner', 'bug'], assignees: ['x'] })
  const owners = (...numbers: number[]): OwnerIssue[] =>
    numbers.map((number) => ({ repository: APP.toUpperCase(), number, title: '', url: '', openedAt: at, agent: null, decides: true, recommendations: [], holdsUp: [] }))
  const look = (issues: OwnerIssue[], problem: string | null = null) => async () => ({ open: [], merged: [], issues, problem })

  it('stays in its project without the label at the next look, and no longer waits for them', async () => {
    const hub = new Hub(config)
    await hub.refreshPulls(look(owners(7)))
    await hub.refreshIssues(async () => ({ issues: [labelled, issue(8, { blockedBy: [{ name: `${APP}#7`, title: '', open: true }] })], problem: null }))
    expect(hub.pending().issues[0]).toMatchObject({ forOwner, labels: ['needs: owner', 'bug'] })
    expect(hub.pending().issues[1]!.blockedBy[0]!.forOwner).toBe(true)
    expect(hub.needs()).toHaveLength(1)

    await hub.refreshPulls(look([]))
    const { issues, nodes } = hub.pending()
    expect(issues[0]).toMatchObject({ forOwner: null, labels: ['bug'], assignees: ['x'] })
    expect(issues[1]!.blockedBy[0]).toMatchObject({ open: true, forOwner: false })
    expect(nodes['project:Orchard']!.issues).toContain(`issue:${APP}#7`)
    expect(hub.needs()).toEqual([])
    // As the page has it: in the state its other facts give it.
    const project = hub.tree().children.find((n) => n.id === 'project:Orchard')!
    const shown = pendingOn(project, hub.tree(), hub.pending(), []).issues
    expect(shown.map((i) => [i.issue!.number, issueState(i)])).toEqual([[7, 'In progress'], [8, 'Blocked']])
  })

  it('keeps it while GitHub has not been read, or not whole', async () => {
    const hub = new Hub(config)
    await hub.refreshIssues(async () => ({ issues: [labelled], problem: null }))
    expect(hub.pending().issues[0]!.forOwner).toEqual(forOwner)
    await hub.refreshPulls(look([], 'One repository was not read.'))
    expect(hub.pending().issues[0]!.forOwner).toEqual(forOwner)
  })

  it('keeps one that was just added, which the owner\'s list is too old to have', async () => {
    let minute = 0
    const hub = new Hub(config, false, () => new Date(2030, 0, 1, 10, minute++))
    await hub.refreshPulls(look([]))
    await hub.refreshIssues(async () => ({ issues: [labelled], problem: null }))
    await hub.refreshPulls(() => Promise.reject(new Error('GitHub did not answer.')))
    expect(hub.pending().issues[0]!.forOwner).toEqual(forOwner)
    await hub.refreshPulls(look([]))
    expect(hub.pending().issues[0]!.forOwner).toBeNull()
  })
})

describe('what is pending on a node', () => {
  it.each([['Edsger', ['across', 'agent:Edsger', 'project:Orchard']], [null, ['project:Orchard']]])(
    'goes by the owner\'s list for whose an issue for them is, as the canvas does: %s',
    async (agent, on) => {
      const hub = new Hub(config)
      const own = { repository: APP, number: 7, title: '', url: '', openedAt: at, agent, decides: true, recommendations: [], holdsUp: [] }
      // The list of all is older, and its first line named another agent then.
      await hub.refreshIssues(async () => ({ issues: [issue(7, { agent: 'Grace', forOwner: { decides: true, recommendations: [] } })], problem: null }))
      await hub.refreshPulls(async () => ({ open: [], merged: [], issues: [own], problem: null }))
      const { nodes, issues } = hub.pending()
      expect(Object.keys(nodes).filter((id) => nodes[id]!.issues.length > 0).toSorted()).toEqual(on)
      expect(issues[0]!.agent).toBe(agent)
    },
  )

  it('is an owner\'s issue on the agent it names and on its project, before the list of all issues has it', async () => {
    const hub = new Hub(config)
    const own = { repository: APP, number: 7, title: '', url: '', openedAt: at, agent: 'Edsger', decides: true, recommendations: [], holdsUp: [] }
    await hub.refreshPulls(async () => ({ open: [], merged: [], issues: [own], problem: null }))
    const { nodes } = hub.pending()
    for (const id of ['agent:Edsger', 'project:Orchard', 'across']) expect(nodes[id]?.issues, id).toEqual([`issue:${APP}#7`])
    const project = hub.tree().children.find((n) => n.id === 'project:Orchard')!
    expect(project.holds.issues).toEqual([])
    expect(pendingOn(project, hub.tree(), hub.pending(), []).issues.map((i) => issueState(i))).toEqual(['For you'])
  })

  const read = async (pulls: OpenPull[], issues: ReadIssue[]) => {
    const hub = new Hub(config)
    await hub.refreshPulls(async () => ({ open: pulls, merged: [], issues: [], problem: null }))
    await hub.refreshIssues(async () => ({ issues, problem: null }))
    return hub.pending()
  }

  it('is every pull request and issue of a project, whoever holds it, and an agent\'s own on the agent', async () => {
    const { nodes, issues } = await read(
      [pull(1), pull(2, { agent: 'Edsger' }), pull(3, { agent: null }), pull(4, { agent: 'Grace', repository: SITE })],
      [issue(7, { agent: 'Grace' }), issue(8, { assignees: ['x'] }), issue(9), issue(5, { repository: SITE, agent: 'Edsger' })],
    )
    expect(nodes['project:Orchard']).toEqual({
      pulls: [`pull:${APP}#1`, `pull:${APP}#2`, `pull:${APP}#3`],
      issues: [`issue:${APP}#7`, `issue:${APP}#8`, `issue:${APP}#9`],
      merged: [],
    })
    expect(nodes['agent:Grace']).toEqual({ pulls: [`pull:${APP}#1`, `pull:${SITE}#4`], issues: [`issue:${APP}#7`], merged: [] })
    // Not Edsger's project, but its own agents' work wherever that is.
    expect(nodes.across).toEqual({ pulls: [`pull:${APP}#2`], issues: [`issue:${SITE}#5`], merged: [] })
    expect(nodes['agent:Ada']).toBeUndefined()
    // Assigned with no name: the project's, and no agent's.
    expect(Object.entries(nodes).filter(([, n]) => n.issues.includes(`issue:${APP}#8`)).map(([id]) => id)).toEqual(['project:Orchard'])
    expect(issues.map((i) => [i.number, i.agent])).toEqual([
      [7, 'Grace'], [8, null], [9, null], [5, 'Edsger'],
    ])
  })

  it('has those merged today of a project, and an agent\'s own', async () => {
    const hub = new Hub(config)
    const done = { repository: APP, number: 9, title: '', url: '', agent: 'Edsger', mergedAt: at }
    await hub.refreshPulls(async () => ({ open: [], merged: [done], issues: [], problem: null }))
    const { nodes } = hub.pending()
    for (const id of ['project:Orchard', 'agent:Edsger', 'across']) expect(nodes[id]?.merged, id).toEqual([`pull:${APP}#9`])
    expect(nodes['agent:Grace']).toBeUndefined()
  })

  it('has a node to be on when a repository has nothing but plain issues', async () => {
    const { nodes } = await read([], [issue(5, { repository: SITE }), issue(6, { repository: 'example-org/loose' })])
    expect(nodes['project:Lantern']?.issues).toEqual([`issue:${SITE}#5`])
    expect(nodes.noproject?.issues).toEqual(['issue:example-org/loose#6'])
  })

  it('moves an issue with its first line, from one agent to another and back to its project', async () => {
    const on = async (agent: string | null) => {
      const { nodes } = await read([], [issue(7, { agent, assignees: ['x'] })])
      return Object.entries(nodes).filter(([, n]) => n.issues.length > 0).map(([id]) => id).toSorted()
    }
    expect(await on('Grace')).toEqual(['agent:Grace', 'project:Orchard'])
    expect(await on('Edsger')).toEqual(['across', 'agent:Edsger', 'project:Orchard'])
    expect(await on(null)).toEqual(['project:Orchard'])
  })

  it('is sent when it changed, and not when it was only read again', async () => {
    const hub = new Hub(config)
    const sent: string[] = []
    hub.subscribe((event) => sent.push(event))
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: null }))
    expect(sent).toContain('pending')
    sent.length = 0
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: null }))
    expect(sent).not.toContain('pending')
  })

  it('keeps what was read when GitHub fails, and says what went wrong', async () => {
    const hub = new Hub(config)
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: 'Only some.' }))
    await hub.refreshIssues(() => Promise.reject(new Error("GitHub didn't answer in 30 seconds.")))
    expect(hub.pending().issues).toHaveLength(1)
    expect(hub.state().sources.find((s) => s.id === 'issues')?.problem).toBe("GitHub didn't answer in 30 seconds.")
  })

  it('is empty before anything was read', () => expect(pendingOf(new Hub(config).tree(), [], [], [])).toEqual({ issues: [], nodes: {} }))
})
