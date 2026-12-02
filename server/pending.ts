import type { Repository } from './config.ts'
import type { MergedPull, OpenIssue, OpenPull, Pending, TreeNode } from './events.ts'
import type { ReadIssue } from './github/issues.ts'
import { issueId, pullId } from './needs.ts'

const nameOf = (r: { repository: string; number: number }) => `${r.repository}#${r.number}`
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

const closing = (issue: ReadIssue, pulls: OpenPull[]) =>
  pulls.filter((p) => p.closes.some((c) => same(c, nameOf(issue))))

/**
 * Which agent holds an issue, and what says so. This is the planning session's recommendation on issue
 * #40, which the owner hasn't answered, and this is the only place that knows it.
 *
 * The open pull request that closes the issue gives it to that pull request's agent, the newest one
 * when there are several. Otherwise the newest claim on the issue does. GitHub's assignee can't say it:
 * the agents can share one account. With neither it is nobody's, never a guess.
 */
export function holderOf(issue: ReadIssue, pulls: OpenPull[]): OpenIssue['holder'] {
  const newest = closing(issue, pulls)
    .filter((p) => p.agent !== null)
    .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt))
    .at(-1)
  return newest?.agent ? { agent: newest.agent, pull: nameOf(newest) } : issue.claim
}

/** What the issues say of each other comes from the one list: GitHub would charge for asking it. */
function whole(read: ReadIssue[], pulls: OpenPull[]): OpenIssue[] {
  const open = new Map(read.map((i) => [nameOf(i).toLowerCase(), i]))
  return read.map(({ claim: _, ...issue }, i) => ({
    ...issue,
    holder: holderOf(read[i]!, pulls),
    closedBy: closing(read[i]!, pulls).map(nameOf),
    blockedBy: issue.blockedBy.map((b) => ({
      ...b,
      forOwner: b.open && open.get(b.name.toLowerCase())?.forOwner != null,
    })),
    holdsUp: read
      .filter((other) => other.blockedBy.some((b) => same(b.name, nameOf(issue))))
      .map(nameOf),
  }))
}

const every = (node: TreeNode): TreeNode[] => [node, ...node.children.flatMap(every)]

/**
 * Everything pending on each node, by name: a project's is all of its repositories', whoever wrote or
 * holds it; an agent's is its own, wherever it is; a group of agents has its agents'.
 */
export function pendingOf(
  tree: TreeNode,
  pulls: OpenPull[],
  read: ReadIssue[],
  repositories: Repository[],
  done: MergedPull[] = [],
): Pending {
  const projectOf = new Map(repositories.map((r) => [r.name.toLowerCase(), r.project]))
  const projectFor = (r: { repository: string }) => projectOf.get(r.repository.toLowerCase()) ?? null
  const issues = whole(read, pulls)
  const among = (pull: (p: OpenPull | MergedPull) => boolean, issue: (i: OpenIssue) => boolean) => ({
    pulls: pulls.filter(pull).map(pullId),
    issues: issues.filter(issue).map(issueId),
    merged: done.filter(pull).map(pullId),
  })
  const on = (node: TreeNode): Pending['nodes'][string] => {
    if (node.type === 'agent') return among((p) => p.agent === node.name, (i) => i.holder?.agent === node.name)
    const project = node.type === 'project' ? node.name : null
    if (project !== null || node.id === 'noproject')
      return among((p) => projectFor(p) === project, (i) => projectFor(i) === project)
    const names = new Set(node.children.filter((c) => c.type === 'agent').map((c) => c.name))
    return among((p) => names.has(p.agent ?? ''), (i) => names.has(i.holder?.agent ?? ''))
  }
  const nodes = every(tree).map((n): [string, Pending['nodes'][string]] => [n.id, on(n)])
  return { issues, nodes: Object.fromEntries(nodes.filter(([, n]) => n.pulls.length + n.issues.length + n.merged.length > 0)) }
}
