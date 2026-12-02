import type { Agent } from './config.ts'
import type { Status, TreeNode } from './events.ts'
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
  children: [],
})

/** Names repeat, so an agent can have several sessions. The busiest one speaks for it. */
const RANK: Status[] = ['busy', 'open', 'idle']
const rank = (s: OpenSession) => RANK.indexOf(statusOf(s))

function agentNode(agent: Agent, sessions: OpenSession[] | null): TreeNode {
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
    children: own,
  }
}

const projectNode = (id: string, name: string, children: TreeNode[]): TreeNode => ({
  id,
  type: 'project',
  name,
  role: null,
  folder: null,
  status: null,
  since: null,
  startedAt: null,
  desktopId: null,
  children,
})

/**
 * The planner, then the projects, then each project's agents, from the roster. `sessions` is null
 * until they have been read once: until then nobody can be called closed.
 */
export function buildTree(roster: Agent[], sessions: OpenSession[] | null): TreeNode {
  const planner = roster.find((a) => a.plans)
  if (!planner) throw new Error('The roster has no planner.')
  const others = roster.filter((a) => a !== planner)
  const projects = [...new Set(others.map((a) => a.project))].map((project) =>
    projectNode(
      `project:${project}`,
      project,
      others.filter((a) => a.project === project).map((a) => agentNode(a, sessions)),
    ),
  )

  const known = new Set(roster.map((a) => a.name))
  const strangers = (sessions ?? []).filter((s) => s.name === null || !known.has(s.name))
  if (strangers.length > 0)
    projects.push(projectNode('strangers', 'Not in the roster', strangers.map((s) => sessionNode(s, null))))

  const root = agentNode(planner, sessions)
  return { ...root, children: [...root.children, ...projects] }
}
