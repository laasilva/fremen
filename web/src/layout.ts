import type { Edge, Node } from '@xyflow/react'
import type { TreeNode } from '../../server/events.ts'

export type TreeFlowNode = Node<{ node: TreeNode }, 'tree'>

export const NODE = { width: 300, height: 84 }
/** A pull request's and an issue's lines are longer. Nothing hangs from it, so it can be wider than its column. */
const PULL = { ...NODE, width: 420 }
const STEP = { x: NODE.width + 80, y: NODE.height + 24 }

/** An agent's only session is the agent's own node. It gets nodes of its own when it has several. */
export function shownChildren(node: TreeNode): TreeNode[] {
  const sessions = node.children.filter((c) => c.type === 'session')
  return node.type === 'agent' && sessions.length === 1
    ? node.children.filter((c) => c.type !== 'session')
    : node.children
}

/** The node waits for the owner, or something below it does: the path to it is marked too. */
export const needsYou = (node: TreeNode): boolean => node.needsYou || node.children.some(needsYou)

/** Left to right: a column for each level, each parent centred on its children. */
export function layout(root: TreeNode): { nodes: TreeFlowNode[]; edges: Edge[] } {
  const nodes: TreeFlowNode[] = []
  const edges: Edge[] = []
  let row = 0

  const place = (node: TreeNode, depth: number): number => {
    const rows = shownChildren(node).map((child) => {
      edges.push({
        id: `${node.id}>${child.id}`,
        source: node.id,
        target: child.id,
        className: needsYou(child) ? 'needs-you' : undefined,
      })
      return place(child, depth + 1)
    })
    const at = rows.length > 0 ? (rows[0]! + rows.at(-1)!) / 2 : row++
    nodes.push({
      id: node.id,
      type: 'tree',
      position: { x: depth * STEP.x, y: at * STEP.y },
      data: { node },
      ...(node.type === 'pull' || node.type === 'issue' ? PULL : NODE),
    })
    return at
  }
  place(root, 0)
  return { nodes, edges }
}
