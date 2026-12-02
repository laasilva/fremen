import type { Need, OpenPull, Summary, TreeNode } from '../../server/events.ts'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const itemOf = (kind: 'pull' | 'issue', p: { repository: string; number: number }) =>
  `${kind}:${p.repository}#${p.number}`

const itemsOf = ({ holds }: TreeNode): string[] => [
  ...holds.pulls.map((p) => itemOf('pull', p)),
  ...holds.issues.map((i) => itemOf('issue', i)),
]

export const allNodes = (node: TreeNode): TreeNode[] => [node, ...node.children.flatMap(allNodes)]

/** The node whose panel shows an item. */
export const holderOf = (tree: TreeNode, item: string): TreeNode | null =>
  allNodes(tree).find((n) => itemsOf(n).includes(item)) ?? null

/** How many of the things a node holds wait for the owner. */
export function needsIn(node: TreeNode, needs: Need[]): number {
  const own = new Set(itemsOf(node))
  return needs.filter((n) => own.has(n.item)).length
}

/**
 * A piece of a node's words. The diamond stands before the ones that are the owner's turn, and a mark
 * before the one that says what the node's colour means.
 */
export type Part = { text: string; forYou?: boolean; mark?: 'trouble' | 'pending' | 'merged' }

const some = (parts: (Part | false)[]): Part[] => parts.filter((p) => p !== false)

/**
 * An agent's pull requests in words, the most pressing first, leaving out what is zero:
 * "1 in trouble · 2 for you · 3 more open · 2 merged today". "Open" counts the rest.
 */
export function summaryParts({ open, trouble, merged }: Summary, forYou: number): Part[] {
  const rest = open - trouble - forYou
  return some([
    trouble > 0 && { text: `${trouble} in trouble`, mark: 'trouble' },
    forYou > 0 && { text: `${forYou} for you`, forYou: true },
    rest > 0 && (trouble + forYou > 0 ? { text: `${rest} more open` } : { text: `${rest} open`, mark: 'pending' }),
    merged > 0 && { text: `${merged} merged today`, ...(open === 0 && { mark: 'merged' }) },
  ])
}

/** What a project's or a group's pull requests with no agent lack. */
export const noAuthor = ({ holds }: TreeNode) =>
  `with no author ${holds.pulls.some((p) => p.agent !== null) ? 'in the roster' : 'named'}`

/** A project's or a group's second line: its agents, and what its own panel lists. */
export function groupParts(node: TreeNode): Part[] {
  const { children, holds } = node
  const decisions = holds.issues.filter((i) => i.decides).length
  const things = holds.issues.length - decisions
  const agents = children.filter((c) => c.type === 'agent').length
  const sessions = children.filter((c) => c.type === 'session').length
  return some([
    agents > 0 && { text: count(agents, 'agent') },
    sessions > 0 && { text: count(sessions, 'session') },
    decisions > 0 && { text: `${count(decisions, 'decision')} for you`, forYou: true },
    things > 0 && { text: `${count(things, 'thing')} only you can do`, forYou: true },
    holds.pulls.length > 0 && {
      text: `${count(holds.pulls.length, 'pull request')} ${noAuthor(node)}`,
    },
  ])
}

export const partsOf = (node: TreeNode, needs: number): Part[] =>
  node.summary ? summaryParts(node.summary, needs) : groupParts(node)

const inTrouble = (p: OpenPull) => p.checks.state === 'failed' || p.conflicts === true

/** For the owner first, in the order of the needs, then in trouble, then the rest as they came. */
export function inPanelOrder(pulls: OpenPull[], needs: Need[]): OpenPull[] {
  const place = new Map(needs.map((n, i) => [n.item, i]))
  const at = (p: OpenPull) =>
    place.get(itemOf('pull', p)) ?? needs.length + (inTrouble(p) ? 0 : 1)
  return pulls.toSorted((a, b) => at(a) - at(b))
}

/** The last two folders, the part that tells two sessions apart. A short path is shown whole. */
export function shortFolder(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : path
}
