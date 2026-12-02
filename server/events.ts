/** What the server sends to the page. Types only, so the page can import them too. */

export type Source = {
  id: 'configuration' | 'sessions' | 'github'
  name: string
  /** What the configuration asks this source to cover, in words. */
  covers: string
  /** ISO time of the last successful read, or null when it has never been read. */
  lastReadAt: string | null
  /** Why the latest read failed, in one sentence, or null when it didn't. */
  problem: string | null
}

export type HubState = {
  startedAt: string
  /** When the server sent this state, so the page can tell a live stream from a stale one. */
  sentAt: string
  sources: Source[]
}

/**
 * `open` is a session whose recorded status is neither busy nor idle. `closed` is an agent with no
 * open session. `unknown` is an agent whose sessions haven't been read yet.
 */
export type Status = 'busy' | 'idle' | 'open' | 'closed' | 'unknown'

/** One node of the tree the page draws. Later issues add types, such as a pull request. */
export type TreeNode = {
  id: string
  type: 'agent' | 'project' | 'session'
  name: string
  role: string | null
  /** The folder of a session the roster doesn't know. Its recorded name is never sent. */
  folder: string | null
  status: Status | null
  /** ISO time the status last changed, or null when that isn't recorded. */
  since: string | null
  startedAt: string | null
  /** The desktop app's own id for the session. */
  desktopId: string | null
  children: TreeNode[]
}

export type ServerEvents = { hub: HubState; tree: TreeNode }
