/**
 * Where everything on the canvas stands. This is the one place that knows the tree reads downwards: the
 * places, the sides a trace leaves and enters by, and its path. Another direction is another such file.
 */
import { Position, type Edge, type Node } from '@xyflow/react'
import tokens from '../../design/system/project/tokens.json'
import type { Need, TreeNode } from '../../server/events.ts'
import { needsIn } from './holding.ts'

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
/** An agent stands a little to the right of its group, which leaves room for the trace down the left. */
const INDENT = 22
/** How far in from its group's left edge that trace runs, and the cut of every corner. */
const RAIL = 10
const CUT = 8
/** The bar across the groups runs this far above them. */
const BUS = 18

/** Where a trace can leave or enter a node. */
export const PORTS = {
  out: { position: Position.Bottom, style: {} },
  rail: { position: Position.Bottom, style: { left: RAIL } },
  top: { position: Position.Top, style: {} },
  side: { position: Position.Left, style: {} },
} as const

/** Top to bottom: the planner, its groups side by side, and each group's agents in one column. */
export function layout(
  root: TreeNode,
  needs: Need[],
  heights: Map<string, number> = new Map(),
): { nodes: TreeFlowNode[]; edges: TraceEdge[] } {
  const nodes: TreeFlowNode[] = []
  const edges: TraceEdge[] = []
  const heightOf = (node: TreeNode) => heights.get(node.id) ?? NODE.height
  const put = (node: TreeNode, x: number, y: number) =>
    nodes.push({
      id: node.id,
      type: 'tree',
      position: { x, y },
      data: { node, needs: needsIn(node, needs) },
      width: NODE.width,
      // The browser's own measure is handed back, or it would hide the node until the next one.
      ...(heights.has(node.id) && { measured: { width: NODE.width, height: heightOf(node) } }),
    })
  const trace = (from: TreeNode, to: TreeNode, out: 'out' | 'rail', into: 'top' | 'side') =>
    edges.push({
      id: `${from.id}>${to.id}`,
      type: 'trace',
      source: from.id,
      sourceHandle: out,
      target: to.id,
      targetHandle: into,
      data: { to },
    })
  const step = NODE.width + INDENT + GAP.x
  const last = Math.max(root.children.length - 1, 0)
  const groups = heightOf(root) + UNDER.planner
  const agents = groups + Math.max(0, ...root.children.map(heightOf)) + UNDER.group

  put(root, (last * step) / 2, 0)
  root.children.forEach((group, column) => {
    const x = column * step
    put(group, x, groups)
    trace(root, group, 'out', 'top')
    let y = agents
    for (const child of group.children) {
      put(child, x + INDENT, y)
      trace(group, child, 'rail', 'side')
      y += heightOf(child) + GAP.y
    }
  })
  return { nodes, edges }
}

type Ends = { sourceX: number; sourceY: number; targetX: number; targetY: number }

/** A circuit trace: straight runs, with corners cut at 45 degrees. `pad` is where it meets the bar. */
export function traceOf(into: string | null | undefined, ends: Ends): { path: string; pad: [number, number] | null } {
  const { sourceX: x, sourceY: y, targetX, targetY } = ends
  if (into === 'side') return { path: `M${x} ${y}V${targetY - CUT}l${CUT} ${CUT}H${targetX}`, pad: null }
  const bus = targetY - BUS
  const way = Math.sign(Math.round(targetX - x))
  if (way === 0) return { path: `M${x} ${y}V${targetY}`, pad: [x, bus] }
  return {
    path: `M${x} ${y}V${bus}H${targetX - way * CUT}l${way * CUT} ${CUT}V${targetY}`,
    pad: [x, bus],
  }
}
