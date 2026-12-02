import { Controls, Handle, Position, ReactFlow, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useMemo } from 'react'
import type { OpenPull, OwnerIssue, Status, TreeNode } from '../../server/events.ts'
import { ago, duration } from './ago.ts'
import { layout, type TreeFlowNode } from './layout.ts'
import { checks, shortName, standing } from './standing.ts'
import { useNow } from './useHub.ts'

const WORD: Record<Status, string> = {
  busy: 'Busy',
  idle: 'Idle',
  open: 'Open',
  closed: 'Closed',
  unknown: 'Not read yet',
}

export function PullText({ pull, now }: { pull: OpenPull; now: number }) {
  const failed = pull.checks.state === 'failed'
  return (
    <>
      <a href={pull.url} target="_blank" rel="noreferrer" title={pull.title}>
        {pull.title}
      </a>
      <span>
        {shortName(pull)} · {standing(pull)}
      </span>
      <span>
        <span className={failed ? 'trouble' : undefined}>{checks(pull, now)}</span>
        {pull.conflicts && <span className="trouble"> · Conflicts</span>}
        {` · opened ${ago(pull.openedAt, now)}`}
      </span>
    </>
  )
}

export function IssueText({ issue, now }: { issue: OwnerIssue; now: number }) {
  return (
    <>
      <a href={issue.url} target="_blank" rel="noreferrer" title={issue.title}>
        {issue.title}
      </a>
      <span>
        {shortName(issue)} · {issue.decides ? 'A decision' : 'Only you can do'} ·{' '}
        {ago(issue.openedAt, now)}
      </span>
      {issue.holdsUp.length > 0 && <span>Holds up {issue.holdsUp.length}</span>}
    </>
  )
}

/** The last two folders, the part that tells two sessions apart. A short path is shown whole. */
export function shortFolder(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : path
}

export function NodeText({ node, now }: { node: TreeNode; now: number }) {
  if (node.pull) return <PullText pull={node.pull} now={now} />
  if (node.issue) return <IssueText issue={node.issue} now={now} />
  return (
    <>
      <strong>{node.name}</strong>
      {node.role && <span>{node.role}</span>}
      {node.folder && <span className="folder">{shortFolder(node.folder)}</span>}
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
    <div
      className={`node node-${data.node.type} ${data.node.needsYou ? 'needs-you' : ''}`}
      title={data.node.folder ?? undefined}
    >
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
