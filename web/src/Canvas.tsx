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
import type {
  Activities,
  Activity,
  Need,
  Spendings,
  Spent,
  Status,
  Summary,
  TreeNode,
} from '../../server/events.ts'
import { doing, quietSince, Strip, wrote } from './Activity.tsx'
import { duration } from './ago.ts'
import { partsOf, shortFolder, type Part } from './holding.ts'
import { layout, NODE, type TreeFlowNode } from './layout.ts'
import { Mark } from './Mark.tsx'
import { figure, today } from './Spending.tsx'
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

/** Who and how, its sessions and what it is doing, what it holds in words, and a strip of its day. */
type TextProps = { node: TreeNode; needs: number; activity?: Activity; spent?: Spent | null; now: number }

export function NodeText({ node, needs, activity, spent, now }: TextProps) {
  const quiet = quietSince(node.status, activity, now)
  const since = quiet ?? node.since
  const sessions = node.holds.sessions.length > 1 ? `${node.holds.sessions.length} sessions` : ''
  const last = wrote(node.status, activity, now)
  const [before, tool, after] = doing(activity, now) ?? ['', '', '']
  return (
    <>
      <div className="top">
        <strong>{node.name}</strong>
        {node.role && <span className="role">{node.role}</span>}
        {node.status && (
          <span className={`status status-${quiet ? 'quiet' : node.status}`}>
            {quiet ? 'Quiet' : WORD[node.status]}
            {since && ` for ${duration(since, now)}`}
          </span>
        )}
      </div>
      {node.type === 'session' && <span>{shortFolder(node.holds.sessions[0]?.folder ?? '')}</span>}
      {last && <span className="wrote">{[sessions, last].filter(Boolean).join(' · ')}</span>}
      {!last && node.type === 'agent' && node.status !== 'closed' && (
        <span className="doing">
          <span>{[sessions, before].filter(Boolean).join(' · ')}</span>
          <span className="tool">{tool}</span>
          <span>{after}</span>
        </span>
      )}
      <span className="words">
        <StateMark summary={node.summary} needs={needs} />
        {node.summary?.state === 'none' ? (
          <span className="none">No pull requests open or merged today</span>
        ) : (
          <Words parts={partsOf(node, needs)} />
        )}
      </span>
      {activity && <Strip parts={activity.strip} now={now} />}
      {spent && <span className="spent">Today {figure(spent)}</span>}
    </>
  )
}

const Select = createContext<{
  selected: string | null
  activity: Activities
  spending: Spendings | null
  select: (id: string) => void
}>({
  selected: null,
  activity: {},
  spending: null,
  select: () => {},
})

function FlowNode({ data: { node, needs } }: NodeProps<TreeFlowNode>) {
  const now = useNow()
  const { selected, activity, spending, select } = useContext(Select)
  return (
    <button
      type="button"
      className={`node node-${node.type} ${node.summary ? `sum-${node.summary.state}` : ''}`}
      aria-pressed={selected === node.id}
      onClick={() => select(node.id)}
    >
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} />
      <Handle id="side" type="target" position={Position.Left} isConnectable={false} />
      <NodeText
        node={node}
        needs={needs}
        activity={node.type === 'agent' ? activity[node.name] : undefined}
        spent={spending && node.type !== 'session' ? today(node, spending) : null}
        now={now}
      />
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
  activity: Activities
  spending: Spendings | null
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

function Flow({ tree, needs, activity, spending, selected, select, moveTo }: Props) {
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
    <Select value={{ selected, activity, spending, select }}>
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
