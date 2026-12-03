/**
 * Where everything on the canvas stands. This is the one place that knows which way the tree reads: the
 * places, the sides a trace leaves and enters by, and its path.
 */
import { Position, type Edge, type Node } from '@xyflow/react'
import tokens from '../../design/system/project/tokens.json'
import type { Need, TreeNode } from '../../server/events.ts'
import { forOwner, needsIn } from './holding.ts'
import type { Options } from './options.ts'

/** `needs` is how many of the things the node holds wait for the owner. */
export type TreeFlowNode = Node<{ node: TreeNode; needs: number }, 'tree'>
/** `to` is the node the trace leads to: its dashes run while that agent is in a turn. */
export type TraceEdge = Edge<{ to: TreeNode }, 'trace'>

const token = (name: string) =>
  Number.parseInt(tokens.spacing.tokens.find((t) => t.name === name)!.value, 10)

/** A node is as high as what it says. The height here is a guess until the browser has measured it. */
export const NODE = { width: token('node-width'), height: 150 }
/** The pitch of the canvas's crosses. */
export const GRID = token('grid')
/** Between the columns, and between a node and the next one under it. The brackets stand in the gap. */
const GAP = { x: 28, y: 26 }
/** Under the planner the traces turn, and under a group they need less. */
const UNDER = { planner: 44, group: 32 }
/** An agent stands a little to the right of its group, or to the right a little under its top. It leaves room for the trace. */
const INDENT = 22
/** How far in from its group's edge that trace runs, and the cut of every corner. */
const RAIL = 10
const CUT = 8
/** The bar across the groups runs this far before them. */
const BUS = 18
/** To the right, a group's trace comes in this far down its side, beside its name. */
const NAME = 30

/** Where a trace can leave or enter a node: from the planner, from a group, into a group and into an agent. */
export const PORTS = {
  down: {
    out: { position: Position.Bottom, style: {} },
    rail: { position: Position.Bottom, style: { left: RAIL } },
    group: { position: Position.Top, style: {} },
    agent: { position: Position.Left, style: {} },
  },
  right: {
    out: { position: Position.Right, style: {} },
    rail: { position: Position.Right, style: { top: RAIL } },
    group: { position: Position.Left, style: { top: NAME } },
    agent: { position: Position.Top, style: {} },
  },
} as const

type Put = (node: TreeNode, x: number, y: number) => void
type HeightOf = (node: TreeNode) => number
/** A group's agents, or the ones of them that are drawn. */
type Under = (group: TreeNode) => TreeNode[]

/** The planner, its groups side by side under it, and each group's agents in one column. */
function down(root: TreeNode, under: Under, heightOf: HeightOf, put: Put) {
  const step = NODE.width + INDENT + GAP.x
  const last = Math.max(root.children.length - 1, 0)
  const groups = heightOf(root) + UNDER.planner
  const agents = groups + Math.max(0, ...root.children.map(heightOf)) + UNDER.group
  put(root, (last * step) / 2, 0)
  root.children.forEach((group, column) => {
    put(group, column * step, groups)
    let y = agents
    for (const child of under(group)) {
      put(child, column * step + INDENT, y)
      y += heightOf(child) + GAP.y
    }
  })
}

/** The planner, its groups in a column beside it, and each group's agents in one row. */
function right(root: TreeNode, under: Under, heightOf: HeightOf, put: Put) {
  const groups = NODE.width + UNDER.planner
  const agents = groups + NODE.width + GAP.x
  let y = 0
  const tops = root.children.map((group) => {
    const top = y
    y += Math.max(heightOf(group), ...under(group).map((c) => INDENT + heightOf(c))) + GAP.y
    return top
  })
  // Its trace leaves from the middle of its side, between the first group's and the last one's. It is put
  // first, because the keyboard and a screen reader go through the nodes in this order.
  put(root, 0, ((tops[0] ?? 0) + (tops.at(-1) ?? 0)) / 2 + NAME - heightOf(root) / 2)
  root.children.forEach((group, row) => {
    put(group, groups, tops[row]!)
    under(group).forEach((child, n) => put(child, agents + n * (NODE.width + GAP.x), tops[row]! + INDENT))
  })
}

/** With `only`, a group keeps its node and its words, and of its agents those with something for the owner. */
export function layout(
  root: TreeNode,
  needs: Need[],
  heights: Map<string, number> = new Map(),
  direction: Options['direction'] = 'down',
  only = false,
): { nodes: TreeFlowNode[]; edges: TraceEdge[] } {
  const nodes: TreeFlowNode[] = []
  const heightOf: HeightOf = (node) => heights.get(node.id) ?? NODE.height
  const put: Put = (node, x, y) =>
    nodes.push({
      id: node.id,
      type: 'tree',
      position: { x, y },
      data: { node, needs: needsIn(node, needs) },
      width: NODE.width,
      // The browser's own measure is handed back, or it would hide the node until the next one.
      ...(heights.has(node.id) && { measured: { width: NODE.width, height: heightOf(node) } }),
    })
  const trace = (from: TreeNode, to: TreeNode, out: 'out' | 'rail', into: 'group' | 'agent'): TraceEdge => ({
    id: `${from.id}>${to.id}`,
    type: 'trace',
    source: from.id,
    sourceHandle: out,
    target: to.id,
    targetHandle: into,
    data: { to },
  })
  const under: Under = ({ children }) => (only ? forOwner(children, needs) : children)
  ;({ down, right })[direction](root, under, heightOf, put)
  const edges = root.children.flatMap((group) => [
    trace(root, group, 'out', 'group'),
    ...under(group).map((child) => trace(group, child, 'rail', 'agent')),
  ])
  return { nodes, edges }
}

type Ends = { sourceX: number; sourceY: number; targetX: number; targetY: number }
type Step = ['M' | 'l', number, number] | ['V' | 'H', number]

/**
 * A circuit trace: straight runs, with corners cut at 45 degrees. `pad` is where it meets the bar. A trace to
 * the right is one downwards with its two axes changed for each other.
 */
export function traceOf(
  into: string | null | undefined,
  { sourceX, sourceY, targetX, targetY }: Ends,
  direction: Options['direction'] = 'down',
): { path: string; pad: [number, number] | null } {
  const turned = direction === 'right'
  const [x, y, toX, toY] = turned ? [sourceY, sourceX, targetY, targetX] : [sourceX, sourceY, targetX, targetY]
  const draw = (...steps: Step[]) =>
    steps
      .map(([letter, a, b]) => {
        if (b === undefined) return `${turned ? (letter === 'V' ? 'H' : 'V') : letter}${a}`
        return turned ? `${letter}${b} ${a}` : `${letter}${a} ${b}`
      })
      .join('')
  if (into === 'agent') return { path: draw(['M', x, y], ['V', toY - CUT], ['l', CUT, CUT], ['H', toX]), pad: null }
  const bus = toY - BUS
  const pad: [number, number] = turned ? [bus, x] : [x, bus]
  const way = Math.sign(Math.round(toX - x))
  if (way === 0) return { path: draw(['M', x, y], ['V', toY]), pad }
  // With less than a corner between them the cut is smaller, or the trace would come back on itself.
  const cut = Math.min(CUT, Math.abs(toX - x))
  return { path: draw(['M', x, y], ['V', bus], ['H', toX - way * cut], ['l', way * cut, cut], ['V', toY]), pad }
}
