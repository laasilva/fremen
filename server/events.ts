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

export type ReadLine = {
  by: string
  verdict: 'can leave draft' | 'changes asked'
  at: string
  /** The commit the reader named, shortened as they wrote it, or null. */
  commit: string | null
}

/** An open pull request: only what GitHub records, and the fixed lines in its texts. */
export type OpenPull = {
  repository: string
  number: number
  title: string
  url: string
  /** The name on the description's `Agent:` line, or null without one. */
  agent: string | null
  draft: boolean
  openedAt: string
  /** The latest comment with a reader's `Read:` line, or null without one. */
  read: ReadLine | null
  /**
   * `at` is when the last check ended, or when the first one not yet finished was recorded. With no
   * such time it is the last commit's, and `dated` says so. A green check can be weeks old.
   */
  checks: {
    state: 'passed' | 'failed' | 'pending' | 'none'
    at: string | null
    dated: 'check' | 'commit'
  }
  conflicts: boolean
  /**
   * The last commit is not the one that was read. GitHub no longer gives when a commit was pushed:
   * when the reader names no commit, one made before the read and pushed after it is missed.
   */
  changedSinceRead: boolean
}

export type MergedPull = {
  repository: string
  number: number
  title: string
  url: string
  agent: string | null
  mergedAt: string
}

/**
 * `open` is a session whose recorded status is neither busy nor idle. `closed` is an agent with no
 * open session. `unknown` is an agent whose sessions haven't been read yet.
 */
export type Status = 'busy' | 'idle' | 'open' | 'closed' | 'unknown'

/** One node of the tree the page draws. */
export type TreeNode = {
  id: string
  type: 'agent' | 'project' | 'group' | 'session' | 'pull'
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
  /** Set on a `pull` node only. */
  pull: OpenPull | null
  children: TreeNode[]
}

export type ServerEvents = { hub: HubState; tree: TreeNode; merged: MergedPull[] }
