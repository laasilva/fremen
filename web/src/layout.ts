import type { Edge, Node } from '@xyflow/react'
import type { Need, TreeNode } from '../../server/events.ts'
import { needsIn } from './holding.ts'

/** `needs` is how many of the things the node holds wait for the owner. */
export type TreeFlowNode = Node<{ node: TreeNode; needs: number }, 'tree'>

export const NODE = { width: 260, height: 148 }
const GAP = { x: 64, y: 24 }
/** An agent stands a little to the right of its group, which leaves room for the line down the left. */
const INDENT = 28

/** Top to bottom: the planner, its groups side by side, and each group's agents in one column. */
export function layout(root: TreeNode, needs: Need[]): { nodes: TreeFlowNode[]; edges: Edge[] } {
  const nodes: TreeFlowNode[] = []
  const edges: Edge[] = []
  const put = (node: TreeNode, x: number, y: number) =>
    nodes.push({
      id: node.id,
      type: 'tree',
      position: { x, y },
      data: { node, needs: needsIn(node, needs) },
      ...NODE,
    })
  const step = NODE.width + INDENT + GAP.x
  const row = NODE.height + GAP.y
  const last = Math.max(root.children.length - 1, 0)

  put(root, (last * step) / 2, 0)
  root.children.forEach((group, column) => {
    const x = column * step
    put(group, x, row + GAP.y)
    edges.push({ id: `${root.id}>${group.id}`, source: root.id, target: group.id, targetHandle: 'top' })
    group.children.forEach((child, i) => {
      put(child, x + INDENT, row * (i + 2) + GAP.y)
      edges.push({
        id: `${group.id}>${child.id}`,
        source: group.id,
        sourceHandle: 'column',
        target: child.id,
        targetHandle: 'side',
      })
    })
  })
  return { nodes, edges: edges.map((e) => ({ ...e, type: 'smoothstep' })) }
}
