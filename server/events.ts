/** What the server sends to the page. Types only, so the page can import them too. */

export type Source = {
  id: 'configuration' | 'sessions' | 'github' | 'issues' | 'activity'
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
  /** Everything on the page is invented. */
  demo: boolean
  sources: Source[]
}

export type ReadLine = {
  by: string
  verdict: 'can leave draft' | 'changes asked'
  at: string
  /** The commit the reader named, shortened as they wrote it, or null. */
  commit: string | null
}

/** What a pull request needs first, as `owner/name#N`, and where that is recorded. */
export type NeedsFirst = {
  name: string
  /** Its base is that one's branch, the fixed line `Needs first:`, or "needs #N first" in its description. */
  from: 'base' | 'line' | 'words'
}

export type Release = 'patch' | 'minor' | 'major'

/** Whether the owner can merge a pull request now. */
export type Stands =
  | { can: 'now' }
  /** What it needs is the owner's to merge, and comes before it. */
  | { can: 'after'; after: NeedsFirst[] }
  /** What it needs is open and isn't the owner's to merge. `why` ends "waits for #20, …". */
  | { can: 'not yet'; waits: (NeedsFirst & { why: string })[] }
  /** Its description says it needs something first that can't be read as a pull request. */
  | { can: 'not known'; from: 'line' | 'words' }
  /** It isn't the owner's itself. `why` ends "Not yet: …". */
  | { can: 'not hers'; why: string }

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
  /** The reader's word that counts, of the latest line of each reader, or null without one. */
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
  /**
   * Whether the checks ran before the base branch got its newest commit (`old`), so that nothing says the two
   * work together. `by` is how it is known: by comparing the two times, or by the run's own log, which names the
   * commit it tested. With no run for the pull request it is by `nothing`: no check tests the two together, so
   * there is nothing to be old. `base` is the main branch's name, or "its base". Null with no check, or no time.
   */
  tested:
    | { base: string; startedAt: string; movedAt: string; old: boolean; by: 'times' | 'log' }
    | { base: string; old: false; by: 'nothing' }
    | null
  /** Null while GitHub has not worked it out, often right after a merge. */
  conflicts: boolean | null
  /**
   * The last commit is not the one that was read. GitHub no longer gives when a commit was pushed:
   * when the reader names no commit, one made before the read and pushed after it is missed.
   */
  changedSinceRead: boolean
  size: { added: number; removed: number; files: number }
  /** When it last left draft, or when it was opened if it never was one. Null for a draft. */
  outOfDraftAt: string | null
  needsFirst: NeedsFirst[]
  /** Where its description says it needs something first that the hub can't read as a pull request, or null. */
  unreadable: 'line' | 'words' | null
  /** Since when no reader's line is about its last commit, or null when one is. */
  unreadSince: string | null
  stands: Stands
  /** What its title would cut, or null in a repository whose titles choose no release. */
  release: { word: string; cuts: Release | null } | null
}

/** An open issue: its facts, as GitHub lists them and as the fixed lines say. The page puts it in a list. */
export type OpenIssue = {
  repository: string
  number: number
  title: string
  url: string
  openedAt: string
  labels: string[]
  milestone: { title: string; number: number; dueOn: string | null } | null
  /** GitHub accounts. Several agents can share one, so they don't say which agent has it. */
  assignees: string[]
  /** It has the owner's label. `decides` and `recommendations` are as in `OwnerIssue`. */
  forOwner: { decides: boolean; recommendations: string[] } | null
  /** The name on the description's `Agent:` line, or null without one. Nothing else gives it an agent. */
  agent: string | null
  /** What it is blocked by. `forOwner` is known only of an open issue in a watched repository. */
  blockedBy: { name: string; title: string; open: boolean; forOwner: boolean }[]
  /** The open issues of the watched repositories that it blocks, as `owner/name#N`. */
  holdsUp: string[]
}

/**
 * Everything pending, by node. A pull request is named `pull:owner/name#N` and an issue
 * `issue:owner/name#N`. The pull requests themselves are in the tree, each on one node, and
 * those merged today in their own message.
 */
export type Pending = {
  issues: OpenIssue[]
  /** By the node's id. A node with nothing pending isn't here. */
  nodes: Record<string, { pulls: string[]; issues: string[]; merged: string[] }>
}

/** An open issue labelled for the owner. */
export type OwnerIssue = {
  /** The name on its description's `Agent:` line. In the roster, the issue is on that agent's node. */
  agent: string | null
  repository: string
  number: number
  title: string
  url: string
  openedAt: string
  /** The issue has a "Decide first" section. Without one, it asks for something only she can do. */
  decides: boolean
  /** Its own lines that start with `Recommendation:`. */
  recommendations: string[]
  /** The open issues GitHub records as blocked by it. */
  holdsUp: string[]
}

/**
 * One thing that waits for the owner: to merge, to decide, or one that only she can do. `item` is
 * `pull:owner/name#N` or `issue:owner/name#N`, as the panels know it.
 */
export type Need =
  /** `depth` is how far it is set in under the ones it comes after. */
  | { kind: 'merge'; item: string; pull: OpenPull; depth: 0 | 1 | 2 }
  | { kind: 'decide' | 'do'; item: string; issue: OwnerIssue }
  /** An agent waits for the owner's answer in its session. `item` is `stopped:`, the name and when it asked. */
  | { kind: 'stopped'; item: string; agent: string; project: string | null; stopped: Stopped }
  /** Only the owner can open a session. `item` is `reader:` and the agent's name. */
  | { kind: 'open'; item: string; reader: ClosedReader }

/**
 * A session waits for the owner: its record ends with a call to a tool whose only job is to ask her, and
 * nothing after it, or Claude Code says that it waits. What it asked never leaves the server.
 */
export type Stopped = {
  /** `screen` is something open in the session, and `unknown` a wait that the hub has no word for. */
  on: 'question' | 'plan' | 'permission' | 'screen' | 'unknown'
  /** The tool that asks, or the one that a permission is for. Null when the record doesn't say which. */
  tool: string | null
  /** Null when no source has a time for it. */
  since: string | null
  /** When the call that waits was made, to know it among the turn's calls. Null when that isn't one call. */
  call: string | null
}

/** A draft with no reader's line about its last commit. `name` is `owner/name#N`. */
export type Unread = { name: string; title: string; url: string; since: string }

/** An agent with no open session, and the drafts that none of their readers can read until one opens. */
export type ClosedReader = {
  name: string
  /** When it was last known to be open, if anything recorded that. */
  since: string | null
  /** Whose drafts they are. */
  of: string[]
  /** The one that has waited the longest first. */
  drafts: Unread[]
}

export type MergedPull = {
  repository: string
  number: number
  title: string
  url: string
  agent: string | null
  mergedAt: string
}

/** A repository's main branch, with the checks at its newest commit. */
export type MainBranch = { repository: string; name: string; checks: OpenPull['checks'] }

/** A repository where a merge releases nothing by itself, and what merged since its last release. */
export type Unreleased = {
  repository: string
  /** Null when it has none yet, and then nothing is listed. */
  release: { name: string; at: string } | null
  /** Newest first. */
  merged: MergedPull[]
  /** More merged than GitHub was asked for, so these are only the latest. */
  cut: boolean
}

/**
 * `waiting` is a session that Claude Code says is blocked on something of the owner's. `open` is one whose
 * recorded status is none of these. `closed` is an agent with no
 * open session. `unknown` is an agent whose sessions haven't been read yet.
 */
export type Status = 'busy' | 'waiting' | 'idle' | 'open' | 'closed' | 'unknown'

export type SessionInfo = {
  id: string
  status: Status
  since: string | null
  startedAt: string | null
  /** The desktop app's own id for the session. */
  desktopId: string | null
  /** From the workspace folder down, and only for a session the roster doesn't know. Its recorded name is never sent. */
  folder: string | null
}

/**
 * An agent's pull requests in one word, from its open ones and those merged today: `trouble` when an
 * open one has a failed check or a conflict, `pending` while any is open, `merged` when none is open
 * and one merged today, `none` with neither.
 */
export type Summary = {
  state: 'trouble' | 'pending' | 'merged' | 'none'
  open: number
  trouble: number
  merged: number
}

/** What a node holds. It shows in the side panel and is never a node of its own. */
export type Holds = {
  sessions: SessionInfo[]
  pulls: OpenPull[]
  merged: MergedPull[]
  issues: OwnerIssue[]
  /** A closed agent's only, and left out when no draft waits for its read. */
  toRead?: Unread[]
  /** An agent's only, and left out while it waits for nobody. */
  stopped?: Stopped
  /** A project's only, or that of the repositories with none. Left out where no repository releases by hand. */
  unreleased?: Unreleased[]
  /** A project's only, one for each of its repositories. */
  mains?: MainBranch[]
}

/**
 * One node of the tree: the planner, an agent, a project, a group beside the projects, or a session
 * the roster doesn't know.
 */
export type TreeNode = {
  id: string
  type: 'agent' | 'project' | 'group' | 'session'
  name: string
  role: string | null
  /** An agent's only. With several sessions, the busiest one speaks for it. */
  status: Status | null
  /** ISO time the status last changed, or null when that isn't recorded. */
  since: string | null
  /** An agent's only. */
  summary: Summary | null
  holds: Holds
  children: TreeNode[]
}

/** The last message between an agent and another, with its first line. */
export type Exchange = {
  /** The other agent, by the roster's name. */
  with: string
  /** The agent whose panel this is wrote it. */
  out: boolean
  at: string
  firstLine: string
  /** Sending it failed. Whether a message was read or answered is recorded nowhere. */
  failed: boolean
  count: number
}

/** What an agent is doing: tool names and times, and the messages it exchanged with other agents. */
export type Activity = {
  /** The last calls, newest first. `end` is null for one still running. */
  calls: { name: string; at: string; end: string | null }[]
  lastHour: number
  /** The five-minute parts of today something happened in, counted from midnight. */
  strip: number[]
  exchanges: Exchange[]
  /**
   * The last message it sent that went, and whether the other agent sent it one after that. Null when
   * there is none, or when it went to a session the roster doesn't know.
   */
  lastWrote: { to: string; at: string; back: boolean } | null
  /** Messages to or from a session the roster doesn't know now. Only counted. */
  others: number
  /** The session that has waited longest for the owner's answer, of the agent's open ones. */
  stopped?: Stopped | null
}

/** By the name of the roster's agent. */
export type Activities = Record<string, Activity>

/** Tokens in (the cache included) and out, and what they would cost at list prices. */
export type Spent = {
  input: number
  output: number
  /** An estimate in US dollars, or null when a model used has no price in the configuration. */
  cost: number | null
}

export type Spendings = {
  /** By the name of the roster's agent: the last seven days, today last, and its context now. */
  agents: Record<string, { week: Spent[]; context: number | null }>
  /** The date of the price table, or null without one. */
  pricesFrom: string | null
  /** Models used this week that the table has no price for. */
  unpriced: string[]
}

export type Turn = {
  startedAt: string
  /** Null while it runs. */
  endedAt: string | null
  /** How many tool calls it made, and the one or two tools it called most. */
  count: number
  mostly: string[]
  /** The last hundred calls at most, newest first. `words` is the agent's own description of a command. */
  calls: { id: string; name: string; at: string; end: string | null; words: string | null }[]
}

/** Why a message was picked, by a rule the page says. The last two are what the message itself says. */
export type Reason = 'not delivered' | 'nothing back' | 'a decision waits' | 'waits for the owner'
/**
 * A conversation worth knowing of: the newest message a rule picked, every reason in the conversation,
 * and how many more messages were picked.
 */
export type Known = {
  with: string
  at: string
  firstLine: string
  reasons: Reason[]
  /** When the message was sent that nothing came back on. */
  silentSince: string | null
  more: number
}

/** What an agent's panel asks for when it opens. None of it goes to the canvas. */
export type AgentDetail = {
  /** The busiest first. `folder` is from the workspace folder down, or null outside every one. */
  sessions: {
    id: string
    status: Status
    since: string | null
    startedAt: string | null
    folder: string | null
    branch: string | null
    model: string | null
    effort: string | null
  }[]
  /** The first line of its last reply that ended a turn: the agent's own words. */
  reply: string | null
  /** The busiest session's, the latest first. */
  turns: Turn[]
  known: Known[]
}

/** One message of a conversation the page opened. */
export type Said = { from: string; at: string; text: string; failed: boolean }

export type ServerEvents = { hub: HubState; tree: TreeNode; merged: MergedPull[]; needs: Need[]; pending: Pending; activity: Activities; spending: Spendings }
