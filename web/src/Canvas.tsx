import {
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { createContext, Fragment, useContext, useEffect, useMemo } from 'react'
import type { Need, Status, Summary, TreeNode } from '../../server/events.ts'
import { duration } from './ago.ts'
import { partsOf, shortFolder, type Part } from './holding.ts'
import { layout, NODE, type TreeFlowNode } from './layout.ts'
import { Mark } from './Mark.tsx'
import { useNow } from './useHub.ts'

export const WORD: Record<Status, string> = {
  busy: 'Busy',
  idle: 'Idle',
  open: 'Open',
  closed: 'Closed',
  unknown: 'Not read yet',
}

export const Words = ({ parts }: { parts: Part[] }) =>
  parts.map((p, i) => (
    <Fragment key={p.text}>
      {i > 0 && ' · '}
      {p.forYou ? <span className="for-you">◆ {p.text}</span> : p.text}
    </Fragment>
  ))

/** The clock means it waits on somebody else. With something for the owner, the solid words lead. */
function StateMark({ summary, needs }: { summary: Summary | null; needs: number }) {
  if (!summary || summary.state === 'none') return null
  if (summary.state === 'pending' && needs > 0) return null
  return <Mark of={summary.state} />
}

/** Four lines at most: who and how, its sessions or folder, and what it holds in words. */
export function NodeText({ node, needs, now }: { node: TreeNode; needs: number; now: number }) {
  return (
    <>
      <div className="top">
        <strong>{node.name}</strong>
        {node.role && <span className="role">{node.role}</span>}
        {node.status && (
          <span className={`status status-${node.status}`}>
            {WORD[node.status]}
            {node.since && ` for ${duration(node.since, now)}`}
          </span>
        )}
      </div>
      {node.type === 'session' && <span>{shortFolder(node.holds.sessions[0]?.folder ?? '')}</span>}
      {node.type === 'agent' && node.holds.sessions.length > 1 && (
        <span>{node.holds.sessions.length} sessions</span>
      )}
      <span className="words">
        <StateMark summary={node.summary} needs={needs} />
        {node.summary?.state === 'none' ? (
          <span className="none">No pull requests open or merged today</span>
        ) : (
          <Words parts={partsOf(node, needs)} />
        )}
      </span>
    </>
  )
}

const Select = createContext<{ selected: string | null; select: (id: string) => void }>({
  selected: null,
  select: () => {},
})

function FlowNode({ data: { node, needs } }: NodeProps<TreeFlowNode>) {
  const now = useNow()
  const { selected, select } = useContext(Select)
  return (
    <button
      type="button"
      className={`node node-${node.type} ${node.summary ? `sum-${node.summary.state}` : ''}`}
      aria-pressed={selected === node.id}
      onClick={() => select(node.id)}
    >
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} />
      <Handle id="side" type="target" position={Position.Left} isConnectable={false} />
      <NodeText node={node} needs={needs} now={now} />
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
      <Handle
        id="column"
        type="source"
        position={Position.Bottom}
        style={{ left: 12 }}
        isConnectable={false}
      />
    </button>
  )
}

const nodeTypes = { tree: FlowNode }

type Props = {
  tree: TreeNode
  needs: Need[]
  selected: string | null
  select: (id: string) => void
  /** The node to bring into view. It changes when "Needs you" opens an item. */
  moveTo: { node: string } | null
}

/** Pan by dragging, zoom with the wheel or the buttons. A node opens its panel. */
export const Canvas = (props: Props) => (
  <ReactFlowProvider>
    <Flow {...props} />
  </ReactFlowProvider>
)

function Flow({ tree, needs, selected, select, moveTo }: Props) {
  const { nodes, edges } = useMemo(() => layout(tree, needs), [tree, needs])
  const { setCenter, getZoom } = useReactFlow()
  useEffect(() => {
    const place = layout(tree, needs).nodes.find((n) => n.id === moveTo?.node)?.position
    if (place)
      void setCenter(place.x + NODE.width / 2, place.y + NODE.height / 2, {
        zoom: getZoom(),
        duration: 300,
      })
    // Only a new target moves the canvas. A later reading of the tree must not.
  }, [moveTo])
  return (
    <Select value={{ selected, select }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        minZoom={0.2}
        fitView
        fitViewOptions={{ maxZoom: 1 }}
        aria-label="The planner, the projects and their agents"
      >
        <Controls showInteractive={false} />
      </ReactFlow>
    </Select>
  )
}
