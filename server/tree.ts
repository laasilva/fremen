import type { Agent, Repository } from './config.ts'
import type { OpenPull, OwnerIssue, Status, TreeNode } from './events.ts'
import { canMerge, pullId, issueId } from './needs.ts'
import type { OpenSession } from './sessions/read.ts'

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())

/** Only what is known to be recorded gets a word of its own; any other status is just "open". */
const statusOf = (s: OpenSession): Status =>
  s.status === 'busy' || s.status === 'idle' ? s.status : 'open'

/** `agent` is the roster's agent with the session's name, or null when there is none. */
const sessionNode = (s: OpenSession, agent: Agent | null): TreeNode => ({
  id: `session:${s.id}`,
  type: 'session',
  // Claude Code can make a name from the first thing typed, so only a name from the roster shows.
  name: agent?.name ?? 'Unnamed session',
  role: null,
  folder: agent ? null : s.folder,
  status: statusOf(s),
  since: iso(s.statusSince),
  startedAt: iso(s.startedAt),
  desktopId: s.desktopId,
  pull: null,
  issue: null,
  needsYou: false,
  children: [],
})

const issueNode = (issue: OwnerIssue): TreeNode => ({
  ...branch('group', issueId(issue), issue.title, []),
  type: 'issue',
  issue,
  needsYou: true,
})

const pullNode = (pull: OpenPull): TreeNode => ({
  id: pullId(pull),
  type: 'pull',
  name: pull.title,
  role: null,
  folder: null,
  status: null,
  since: null,
  startedAt: null,
  desktopId: null,
  pull,
  issue: null,
  needsYou: canMerge(pull),
  children: [],
})

/** Names repeat, so an agent can have several sessions. The busiest one speaks for it. */
const RANK: Status[] = ['busy', 'open', 'idle']
const rank = (s: OpenSession) => RANK.indexOf(statusOf(s))

function agentNode(
  agent: Agent,
  sessions: OpenSession[] | null,
  pulls: OpenPull[],
): TreeNode {
  const own = (sessions ?? [])
    .filter((s) => s.name === agent.name)
    .toSorted((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
    .map((s) => sessionNode(s, agent))
  const speaks = own[0]
  return {
    id: `agent:${agent.name}`,
    type: 'agent',
    name: agent.name,
    role: agent.role,
    folder: null,
    status: speaks?.status ?? (sessions ? 'closed' : 'unknown'),
    since: speaks?.since ?? null,
    startedAt: speaks?.startedAt ?? null,
    desktopId: speaks?.desktopId ?? null,
    pull: null,
    issue: null,
    needsYou: false,
    children: [...own, ...pulls.filter((p) => p.agent === agent.name).map(pullNode)],
  }
}

const branch = (
  type: 'project' | 'group',
  id: string,
  name: string,
  children: TreeNode[],
): TreeNode => ({
  id,
  type,
  name,
  role: null,
  folder: null,
  status: null,
  since: null,
  startedAt: null,
  desktopId: null,
  pull: null,
  issue: null,
  needsYou: false,
  children,
})

/** A group that is there only when it holds something. */
const group = (id: string, name: string, children: TreeNode[]) =>
  children.length > 0 ? [branch('group', id, name, children)] : []

/**
 * The planner, then the agents of no project, then the projects and their agents, from the roster.
 * `sessions` is null until they have been read once: until then nobody can be called closed. A pull
 * request hangs from the agent its `Agent:` line names. When that is nobody in the roster it hangs
 * under the project of its repository, and beside the projects when the configuration gives the
 * repository none.
 */
export function buildTree(
  roster: Agent[],
  sessions: OpenSession[] | null,
  pulls: OpenPull[] = [],
  repositories: Repository[] = [],
  issues: OwnerIssue[] = [],
): TreeNode {
  const planner = roster.find((a) => a.plans)
  if (!planner) throw new Error('The roster has no planner.')
  const others = roster.filter((a) => a !== planner)
  const known = new Set(roster.map((a) => a.name))

  // GitHub answers with a repository's own letter case, which the configuration may not have.
  const projectOf = new Map(repositories.map((r) => [r.name.toLowerCase(), r.project]))
  const projectFor = (p: { repository: string }) =>
    projectOf.get(p.repository.toLowerCase()) ?? null
  const loose = pulls
    .filter((p) => p.agent === null || !known.has(p.agent))
    .map((pull) => ({ pull, project: projectFor(pull) }))
  const asked = issues.map((issue) => ({ issue, project: projectFor(issue) }))

  const names = new Set([...others, ...loose, ...asked].flatMap((l) => l.project ?? []))
  const projects = [...names].map((project) => {
    const own = loose.filter((l) => l.project === project).map((l) => l.pull)
    return branch('project', `project:${project}`, project, [
      ...asked.filter((a) => a.project === project).map((a) => issueNode(a.issue)),
      ...others.filter((a) => a.project === project).map((a) => agentNode(a, sessions, pulls)),
      ...group(
        `unnamed:${project}`,
        'Author not named',
        own.filter((p) => p.agent === null).map(pullNode),
      ),
      ...group(
        `outside:${project}`,
        'Author not in the roster',
        own.filter((p) => p.agent !== null).map(pullNode),
      ),
    ])
  })

  const across = others.filter((a) => a.project === null)
  const overseers = across.length
    ? [
        {
          ...branch(
            'project',
            'across',
            'Across every project',
            across.map((a) => agentNode(a, sessions, pulls)),
          ),
          role: `${across.length} ${across.length === 1 ? 'agent' : 'agents'}`,
        },
      ]
    : []

  const strangers = (sessions ?? []).filter((s) => s.name === null || !known.has(s.name))
  const root = agentNode(planner, sessions, pulls)
  return {
    ...root,
    children: [
      ...root.children,
      ...overseers,
      ...projects,
      ...group(
        'asked',
        'For the owner, with no project',
        asked.filter((a) => a.project === null).map((a) => issueNode(a.issue)),
      ),
      ...group('strangers', 'Not in the roster', strangers.map((s) => sessionNode(s, null))),
      ...group(
        'unnamed',
        'No agent of the roster named',
        loose.filter((l) => l.project === null).map((l) => pullNode(l.pull)),
      ),
    ],
  }
}
