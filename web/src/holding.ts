import type { Need, Summary, TreeNode, Unreleased } from '../../server/events.ts'
import { stoppedId } from '../../server/needs.ts'
import { roughly } from './ago.ts'
import { blockOf } from './stops.ts'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const itemOf = (kind: 'pull' | 'issue', p: { repository: string; number: number }) =>
  `${kind}:${p.repository}#${p.number}`

export const itemsOf = ({ name, holds }: TreeNode): string[] => [
  ...(holds.stopped ? [stoppedId(name, holds.stopped)] : []),
  ...holds.pulls.map((p) => itemOf('pull', p)),
  ...holds.issues.map((i) => itemOf('issue', i)),
  ...(holds.toRead ? [`reader:${name}`] : []),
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

/** Those of a group that "Only what needs you" leaves. */
export const forOwner = (children: TreeNode[], needs: Need[]): TreeNode[] =>
  children.filter((child) => needsIn(child, needs) > 0)

/** How many agents that leaves on the canvas, and of how many. The planner is always there. */
export function agentsLeft(tree: TreeNode, needs: Need[]): [left: number, all: number] {
  const agents = (nodes: TreeNode[]) => nodes.filter((n) => n.type === 'agent').length
  return [agents([tree, ...tree.children.flatMap((g) => forOwner(g.children, needs))]), agents(allNodes(tree))]
}

/**
 * A piece of a node's words. The diamond stands before the ones that are the owner's turn, and a mark
 * before the one that says what the node's colour means.
 */
export type Part = { text: string; forYou?: boolean; mark?: 'trouble' | 'pending' | 'merged' }

const some = (parts: (Part | false)[]): Part[] => parts.filter((p) => p !== false)

/**
 * An agent's pull requests in words, the most pressing first, leaving out what is zero:
 * "1 in trouble · 2 for you · 3 more open · 2 merged today". "Open" counts the rest. `issues` of the ones for
 * the owner are issues: they are in the one count for them, and in none of the pull requests'.
 */
export function summaryParts({ open, trouble, merged }: Summary, forYou: number, issues = 0): Part[] {
  const pulls = Math.max(forYou - issues, 0)
  const rest = open - trouble - pulls
  return some([
    trouble > 0 && { text: `${trouble} in trouble`, mark: 'trouble' },
    forYou > 0 && { text: `${forYou} for you`, forYou: true },
    rest > 0 && (trouble + pulls > 0 ? { text: `${rest} more open` } : { text: `${rest} open`, mark: 'pending' }),
    merged > 0 && { text: `${merged} merged today`, ...(open === 0 && { mark: 'merged' }) },
  ])
}

/** What a project's or a group's pull requests with no agent lack. */
export const noAuthor = ({ holds }: TreeNode) =>
  `with no author ${holds.pulls.some((p) => p.agent !== null) ? 'in the roster' : 'named'}`

/** "5 merged", or "50+ merged" when GitHub was asked for no more. The node and its panel both say it so. */
export const mergedSince = (all: Unreleased[]) =>
  `${all.reduce((n, u) => n + u.merged.length, 0)}${all.some((u) => u.cut) ? '+' : ''} merged`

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
    holds.unreleased?.some((u) => u.merged.length > 0) === true && {
      text: `${mergedSince(holds.unreleased)}, not released`,
    },
  ])
}

/** The drafts that wait for a closed reader are one thing for the owner, and say so in words of their own. */
export function partsOf(node: TreeNode, needs: number, now = Date.now()): Part[] {
  const { summary, holds } = node
  if (!summary) return groupParts(node)
  const drafts = holds.toRead?.length ?? 0
  const { stopped } = holds
  return some([
    // An agent does nothing until she answers, so it comes first.
    !!stopped && { text: blockOf(stopped, now), forYou: true },
    ...summaryParts(summary, needs - (drafts > 0 ? 1 : 0) - (stopped ? 1 : 0), holds.issues.length),
    drafts > 0 && { text: `${drafts} ${drafts === 1 ? 'draft waits' : 'drafts wait'} for a read here`, forYou: true },
  ])
}

/** The last two folders, the part that tells two sessions apart. A short path is shown whole. */
export function shortFolder(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : path
}
