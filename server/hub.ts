import type { Config } from './config.ts'
import type { HubState, ServerEvents, Source } from './events.ts'

type Listener = <K extends keyof ServerEvents>(event: K, data: ServerEvents[K]) => void

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Holds what the page shows and tells every listener when it changes. */
export class Hub {
  readonly #startedAt: string
  readonly #sources: Source[]
  readonly #listeners = new Set<Listener>()
  readonly #now: () => Date

  constructor(config: Config, now: () => Date = () => new Date()) {
    this.#now = now
    this.#startedAt = now().toISOString()
    this.#sources = [
      {
        id: 'configuration',
        name: 'Configuration',
        covers: count(config.roster.length, 'agent in the roster', 'agents in the roster'),
        lastReadAt: this.#startedAt,
      },
      {
        id: 'sessions',
        name: 'Sessions on this machine',
        covers: count(config.workspaceFolders.length, 'workspace folder', 'workspace folders'),
        lastReadAt: null,
      },
      {
        id: 'github',
        name: 'GitHub',
        covers: count(config.repositories.length, 'repository', 'repositories'),
        lastReadAt: null,
      },
    ]
  }

  state(): HubState {
    return {
      startedAt: this.#startedAt,
      sentAt: this.#now().toISOString(),
      sources: this.#sources.map((s) => ({ ...s })),
    }
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  publish(): void {
    const state = this.state()
    for (const listener of this.#listeners) listener('hub', state)
  }
}
