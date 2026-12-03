import type { ClosedReader, MergedPull, Need, OpenIssue, OpenPull, OwnerIssue, Pending, TreeNode } from '../../server/events.ts'
import { allNodes, itemOf, type Part } from './holding.ts'

/**
 * An issue as the page knows it. One for the owner is read with the pull requests, more often than the
 * rest, so `owner` is there before `issue` is, and goes when it is closed.
 */
export type AnyIssue = { id: string; owner: OwnerIssue | null; issue: OpenIssue | null }
/** Either half says where it is and what it is called. */
export const faceOf = ({ owner, issue }: AnyIssue) => (owner ?? issue)!

export type PullState = 'For you' | 'In trouble' | 'Other open'
export type IssueState = 'For you' | 'Blocked' | 'In progress' | 'Not started'
const PULLS: PullState[] = ['For you', 'In trouble', 'Other open']
const ISSUES: IssueState[] = ['For you', 'Blocked', 'In progress', 'Not started']

export const inTrouble = (p: OpenPull) => p.checks.state === 'failed' || p.conflicts === true
/** As the node counts them: one in trouble is not the owner's turn. */
export const pullState = (p: OpenPull, waits: Set<string>): PullState =>
  inTrouble(p) ? 'In trouble' : waits.has(itemOf('pull', p)) ? 'For you' : 'Other open'

export const isBlocked = (issue: OpenIssue | null) => issue?.blockedBy.some((b) => b.open) ?? false
/** Somebody took it: GitHub has it assigned, or its first line names an agent. */
export const isTaken = (issue: OpenIssue | null) =>
  issue !== null && (issue.assignees.length > 0 || issue.agent !== null)
/** The first that fits. The row says the rest. */
export const issueState = ({ owner, issue }: AnyIssue): IssueState =>
  owner ? 'For you' : isBlocked(issue) ? 'Blocked' : isTaken(issue) ? 'In progress' : 'Not started'

/** Everything pending on a node, as the page shows it. */
export function pendingOn(node: TreeNode, tree: TreeNode, pending: Pending, merged: MergedPull[]) {
  const ids = pending.nodes[node.id] ?? { pulls: [], issues: [], merged: [] }
  const all = allNodes(tree)
  const pulls = new Map(all.flatMap((n) => n.holds.pulls).map((p) => [itemOf('pull', p), p]))
  const owners = new Map(all.flatMap((n) => n.holds.issues).map((i) => [itemOf('issue', i), i]))
  const read = new Map(pending.issues.map((i) => [itemOf('issue', i), i]))
  const done = new Map(merged.map((p) => [itemOf('pull', p), p]))
  const own = node.holds.issues.map((i) => itemOf('issue', i))
  return {
    pulls: ids.pulls.flatMap((id) => pulls.get(id) ?? []),
    issues: [...new Set([...own, ...ids.issues])]
      .map((id): AnyIssue => ({ id, owner: owners.get(id) ?? null, issue: read.get(id) ?? null }))
      // Read as the owner's, and not in the fresher list, which wasn't read whole: nothing says what it is now.
      .filter((i) => i.owner !== null || (i.issue !== null && i.issue.forOwner === null))
      .toSorted((a, b) => faceOf(a).openedAt.localeCompare(faceOf(b).openedAt)),
    merged: ids.merged.flatMap((id) => done.get(id) ?? []),
  }
}

/** One thing by its id: as the list for the owner has it, or else as the tree does. */
export function itemIn(
  id: string,
  needs: Need[],
  tree: TreeNode,
  issues: OpenIssue[],
): { pull: OpenPull } | { issue: AnyIssue } | { reader: ClosedReader } | { stopped: Extract<Need, { kind: 'stopped' }> } | null {
  const stopped = needs.find((n) => n.item === id && n.kind === 'stopped')
  if (stopped?.kind === 'stopped') return { stopped }
  const reader = needs.find((n) => n.item === id && n.kind === 'open')
  if (reader?.kind === 'open') return { reader: reader.reader }
  const held = allNodes(tree).map((n) => n.holds)
  const pull = [...needs.flatMap((n) => (n.kind === 'merge' ? n.pull : [])), ...held.flatMap((h) => h.pulls)].find((p) => itemOf('pull', p) === id)
  if (pull) return { pull }
  const owner = [...needs.flatMap((n) => ('issue' in n ? n.issue : [])), ...held.flatMap((h) => h.issues)].find((i) => itemOf('issue', i) === id)
  return owner ? { issue: { id, owner, issue: issues.find((i) => itemOf('issue', i) === id) ?? null } } : null
}

/** The name of a state or a milestone that opens in place, and nowhere else is it made up. */
export const keyOf = (kind: 'pulls' | 'issues' | 'milestone' | 'known' | 'turn', name: string) => `${kind}:${name}`
const ON = '\n'
/** What is opened on one node, of what was opened on any. */
export const openedOn = (node: string, opened: Set<string>): Set<string> =>
  new Set([...opened].flatMap((k) => (k.startsWith(node + ON) ? k.slice(node.length + ON.length) : [])))
export function toggled(opened: Set<string>, node: string, key: string): Set<string> {
  const next = new Set(opened)
  if (!next.delete(node + ON + key)) next.add(node + ON + key)
  return next
}

const ONE_LIST = 5
const OPEN_ROWS = 7
const NEVER_CLOSED: string[] = ['For you', 'In trouble', 'Blocked']

/** A state's rows. Closed, it is its heading and count until it is opened. */
export type StatePart<S, T> = { state: S; rows: T[]; closed: boolean }
/** A kind in its order: one list up to five rows, and otherwise a part for each state. */
export type Kind<S, T> = { list: T[] } | { parts: StatePart<S, T>[] }

function kind<S extends string, T>(rows: T[], order: S[], stateOf: (row: T) => S): Kind<S, T> {
  const parts = order
    .map((state) => ({ state, rows: rows.filter((r) => stateOf(r) === state) }))
    .filter((p) => p.rows.length > 0)
  if (rows.length <= ONE_LIST) return { list: parts.flatMap((p) => p.rows) }
  return {
    parts: parts.map((p) => ({
      ...p,
      closed: p.state === 'Not started' || (p.rows.length > OPEN_ROWS && !NEVER_CLOSED.includes(p.state)),
    })),
  }
}

/** The owner's are in the order of "Needs you", and the rest as they were opened. */
export function pullKind(pulls: OpenPull[], needs: Need[]): Kind<PullState, OpenPull> {
  const place = new Map(needs.map((n, i) => [n.item, i]))
  const at = (p: OpenPull) => place.get(itemOf('pull', p)) ?? needs.length
  return kind(pulls.toSorted((a, b) => at(a) - at(b)), PULLS, (p) => pullState(p, new Set(place.keys())))
}
export const issueKind = (issues: AnyIssue[]) => kind(issues, ISSUES, issueState)

/** The line under "Issues", most pressing first, with zeros left out. */
export const issueParts = (issues: AnyIssue[]): Part[] =>
  ISSUES.flatMap((state) => {
    const n = issues.filter((i) => issueState(i) === state).length
    return n === 0 ? [] : { text: `${n} ${state.toLowerCase()}`, ...(state === 'For you' && { forYou: true }) }
  })

/** "Not started" by milestone: the one due first, then by number, and those with none last. */
export function byMilestone(issues: AnyIssue[]): { title: string; rows: AnyIssue[] }[] {
  /** A later letter for what comes later, so that the three sort as text. */
  const order = (i: AnyIssue) => {
    const m = i.issue?.milestone
    if (!m) return 'c'
    return `${m.dueOn ? `a${m.dueOn}` : 'b'} ${String(m.number).padStart(6, '0')}`
  }
  const groups = new Map<string, AnyIssue[]>()
  for (const i of issues.toSorted((a, b) => order(a).localeCompare(order(b)))) {
    const title = i.issue?.milestone?.title ?? 'No milestone'
    groups.set(title, [...(groups.get(title) ?? []), i])
  }
  return [...groups].map(([title, rows]) => ({
    title,
    rows: rows.toSorted((a, b) => faceOf(a).openedAt.localeCompare(faceOf(b).openedAt)),
  }))
}
