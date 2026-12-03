import type { Repository } from './config.ts'
import type { MergedPull, OpenIssue, OpenPull, OwnerIssue, Pending, TreeNode } from './events.ts'
import type { ReadIssue } from './github/issues.ts'
import { issueId, pullId } from './needs.ts'

const nameOf = (r: { repository: string; number: number }) => `${r.repository}#${r.number}`
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** What the issues say of each other comes from the one list: GitHub would charge for asking it. */
function whole(read: ReadIssue[]): OpenIssue[] {
  const open = new Map(read.map((i) => [nameOf(i).toLowerCase(), i]))
  return read.map((issue) => ({
    ...issue,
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
 * Everything pending on each node, by name: a project's is all of its repositories', whoever it
 * names; an agent's is what starts with `Agent:` and its name, wherever that is; a group of agents has its agents'.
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
  // The owner's are read more often, so a new one is here before it is in the other list, and so is the agent
  // that its first line names now. The canvas goes by the same.
  const owners = every(tree).flatMap((n) => n.holds.issues)
  const agentNow = new Map(owners.map((i) => [issueId(i), i.agent]))
  const issues = whole(read).map((i) => ({ ...i, agent: agentNow.has(issueId(i)) ? agentNow.get(issueId(i))! : i.agent }))
  const among = (pull: (p: OpenPull | MergedPull) => boolean, issue: (i: OpenIssue | OwnerIssue) => boolean) => ({
    pulls: pulls.filter(pull).map(pullId),
    issues: [...new Set([...issues, ...owners].filter(issue).map(issueId))],
    merged: done.filter(pull).map(pullId),
  })
  const on = (node: TreeNode): Pending['nodes'][string] => {
    if (node.type === 'agent') return among((p) => p.agent === node.name, (i) => i.agent === node.name)
    const project = node.type === 'project' ? node.name : null
    if (project !== null || node.id === 'noproject')
      return among((p) => projectFor(p) === project, (i) => projectFor(i) === project)
    const names = new Set(node.children.filter((c) => c.type === 'agent').map((c) => c.name))
    return among((p) => names.has(p.agent ?? ''), (i) => names.has(i.agent ?? ''))
  }
  const nodes = every(tree).map((n): [string, Pending['nodes'][string]] => [n.id, on(n)])
  return { issues, nodes: Object.fromEntries(nodes.filter(([, n]) => n.pulls.length + n.issues.length + n.merged.length > 0)) }
}
