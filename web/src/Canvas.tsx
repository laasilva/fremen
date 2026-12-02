import { Controls, Handle, Position, ReactFlow, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useMemo } from 'react'
import type { Status, TreeNode } from '../../server/events.ts'
import { duration } from './ago.ts'
import { layout, type TreeFlowNode } from './layout.ts'
import { useNow } from './useHub.ts'

const WORD: Record<Status, string> = {
  busy: 'Busy',
  idle: 'Idle',
  open: 'Open',
  closed: 'Closed',
  unknown: 'Not read yet',
}

export function NodeText({ node, now }: { node: TreeNode; now: number }) {
  return (
    <>
      <strong>{node.name}</strong>
      {node.role && <span>{node.role}</span>}
      {node.folder && <span className="folder">{node.folder}</span>}
      {node.status && (
        <span className={`status status-${node.status}`}>
          {WORD[node.status]}
          {node.since && ` for ${duration(node.since, now)}`}
        </span>
      )}
    </>
  )
}

function FlowNode({ data }: NodeProps<TreeFlowNode>) {
  const now = useNow()
  return (
    <div className={`node node-${data.node.type}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <NodeText node={data.node} now={now} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
}

const nodeTypes = { tree: FlowNode }

/** Pan by dragging, zoom with the wheel or the buttons. Nothing on it can be changed. */
export function Canvas({ tree }: { tree: TreeNode }) {
  const { nodes, edges } = useMemo(() => layout(tree), [tree])
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      deleteKeyCode={null}
      minZoom={0.2}
      fitView
      fitViewOptions={{ maxZoom: 1 }}
      aria-label="The planner, the projects and their agents"
    >
      <Controls showInteractive={false} />
    </ReactFlow>
  )
}
