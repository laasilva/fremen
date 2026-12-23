import type { Agent, Repository } from './config.ts'
import type { ClosedReader, Holds, MainBranch, MergedPull, OpenPull, OwnerIssue, SessionInfo, Status, Stopped, TreeNode, Unreleased } from './events.ts'
import { shownFolder, type OpenSession } from './sessions/read.ts'
import { summarise } from './summary.ts'

export type FromGitHub = {
  open: OpenPull[]
  merged: MergedPull[]
  issues: OwnerIssue[]
  /** What else is open in a repository. It gives the repository's project a node, and nothing more. */
  others?: { repository: string }[]
  /** The closed agents that drafts wait for. */
  readers?: ClosedReader[]
  /** The agents that wait for the owner's answer. */
  stopped?: { agent: string; stopped: Stopped }[]
  /** What the repositories that release by hand have not released. */
  unreleased?: Unreleased[]
  mains?: MainBranch[]
}
const NOTHING: FromGitHub = { open: [], merged: [], issues: [] }

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())

/** Only what is known to be recorded gets a word of its own; any other status is just "open". */
const statusOf = (s: OpenSession): Status =>
  s.status === 'busy' || s.status === 'idle' ? s.status : 'open'

/**
 * Claude Code can make a session's name from the first thing typed, so no name is sent: an agent's
 * is the roster's, and a session the roster doesn't know shows its folder, from the workspace folder down.
 */
const sessionInfo = (s: OpenSession, folder: string | null): SessionInfo => ({
  id: s.id,
  status: statusOf(s),
  since: iso(s.statusSince),
  startedAt: iso(s.startedAt),
  desktopId: s.desktopId,
  folder,
})

/** Names repeat, so an agent can have several sessions. The busiest one speaks for it. */
const RANK: Status[] = ['busy', 'open', 'idle']
const rank = (s: OpenSession) => RANK.indexOf(statusOf(s))

const branch = (
  type: 'project' | 'group',
  id: string,
  name: string,
  children: TreeNode[],
  holds: Partial<Holds> = {},
): TreeNode => ({
  id,
  type,
  name,
  role: null,
  status: null,
  since: null,
  summary: null,
  holds: { sessions: [], pulls: [], merged: [], issues: [], ...holds },
  children,
})

const strangerNode = (s: OpenSession, folders: string[]): TreeNode => {
  const session = sessionInfo(s, shownFolder(s.folder, folders))
  return {
    ...branch('group', `session:${s.id}`, 'Unnamed session', [], { sessions: [session] }),
    type: 'session',
    status: session.status,
    since: session.since,
  }
}

const holdsAnything = (n: TreeNode) =>
  Object.values(n.holds).some((held) => (Array.isArray(held) ? held.length > 0 : held != null))

/**
 * The planner, then the agents of no project, then the projects and their agents, from the roster.
 * A session the roster doesn't know is a node too. Nothing else is: what an agent or a project
 * holds goes in `holds`. `sessions` is null until
 * they have been read once: until then nobody can be called closed. A pull request belongs to the
 * agent its `Agent:` line names, and so does an issue for the owner. When that is nobody in the roster it belongs to the project of its
 * repository, and to a group beside the projects when the configuration gives the repository none.
 */
export function buildTree(
  roster: Agent[],
  sessions: OpenSession[] | null,
  github: FromGitHub = NOTHING,
  repositories: Repository[] = [],
  lastOpen: Map<string, string> = new Map(),
  /** The workspace folders, under every name they have. */
  folders: string[] = [],
): TreeNode {
  const planner = roster.find((a) => a.plans)
  if (!planner) throw new Error('The roster has no planner.')
  const others = roster.filter((a) => a !== planner)
  const known = new Set(roster.map((a) => a.name))

  const agentNode = (agent: Agent): TreeNode => {
    const own = (sessions ?? [])
      .filter((s) => s.name === agent.name)
      .toSorted((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
      .map((s) => sessionInfo(s, null))
    const pulls = github.open.filter((p) => p.agent === agent.name)
    const merged = github.merged.filter((p) => p.agent === agent.name)
    const toRead = github.readers?.find((r) => r.name === agent.name)?.drafts
    const stopped = own.length > 0 ? github.stopped?.find((s) => s.agent === agent.name)?.stopped : undefined
    return {
      id: `agent:${agent.name}`,
      type: 'agent',
      name: agent.name,
      role: agent.role,
      status: own[0]?.status ?? (sessions ? 'closed' : 'unknown'),
      // A closed one's is when it was last known to be open, if anything recorded that.
      since: own[0] ? own[0].since : sessions ? (lastOpen.get(agent.name) ?? null) : null,
      summary: summarise(pulls, merged),
      holds: {
        sessions: own,
        pulls,
        merged,
        issues: github.issues.filter((i) => i.agent === agent.name),
        ...(toRead && { toRead }),
        ...(stopped && { stopped }),
      },
      children: [],
    }
  }

  // GitHub answers with a repository's own letter case, which the configuration may not have.
  const projectOf = new Map(repositories.map((r) => [r.name.toLowerCase(), r.project]))
  const projectFor = (p: { repository: string }) =>
    projectOf.get(p.repository.toLowerCase()) ?? null
  const unclaimed = <T extends { agent: string | null }>(held: T[]) =>
    held.filter((p) => p.agent === null || !known.has(p.agent))
  const loose = unclaimed(github.open)
  const looseMerged = unclaimed(github.merged)
  const looseIssues = unclaimed(github.issues)
  const heldBy = (project: string | null): Partial<Holds> => {
    const mains = project === null ? [] : (github.mains?.filter((m) => projectFor(m) === project) ?? [])
    const unreleased = github.unreleased?.filter((u) => projectFor(u) === project) ?? []
    return {
      pulls: loose.filter((p) => projectFor(p) === project),
      merged: looseMerged.filter((p) => projectFor(p) === project),
      issues: looseIssues.filter((i) => projectFor(i) === project),
      ...(unreleased.length > 0 && { unreleased }),
      ...(mains.length > 0 && { mains }),
    }
  }

  const plain = github.others ?? []
  // A main branch says something on a project's node, and makes one of its own only when it is red.
  const red = (github.mains ?? []).filter((m) => m.checks.state === 'failed')
  const names = new Set([
    ...others.flatMap((a) => a.project ?? []),
    ...[...loose, ...looseMerged, ...github.issues, ...plain, ...(github.unreleased ?? []), ...red].flatMap((p) => projectFor(p) ?? []),
  ])
  const projects = [...names].map((project) =>
    branch(
      'project',
      `project:${project}`,
      project,
      others.filter((a) => a.project === project).map(agentNode),
      heldBy(project),
    ),
  )

  const across = others.filter((a) => a.project === null).map(agentNode)
  const strangers = (sessions ?? []).filter((s) => s.name === null || !known.has(s.name))
  const beside = [
    branch('group', 'noproject', 'No project', [], heldBy(null)),
    branch('group', 'strangers', 'Not in the roster', strangers.map((s) => strangerNode(s, folders))),
  ].filter(
    (n) =>
      n.children.length > 0 ||
      holdsAnything(n) ||
      (n.id === 'noproject' && plain.some((o) => projectFor(o) === null)),
  )

  return {
    ...agentNode(planner),
    children: [
      ...(across.length > 0
        ? [branch('group', 'across', 'Across every project', across)]
        : []),
      ...projects,
      ...beside,
    ],
  }
}
