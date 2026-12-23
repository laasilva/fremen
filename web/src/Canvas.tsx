import {
  Background,
  BackgroundVariant,
  Handle,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  useViewportStore,
  type EdgeProps,
  type MiniMapNodeProps,
  type NodeProps,
  type OnNodesChange,
} from '@xyflow/react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FocusEvent, type RefObject } from 'react'
import type {
  Activities,
  Activity,
  Need,
  Spendings,
  Spent,
  TreeNode,
} from '../../server/events.ts'
import { doing, quietSince, Strip, wrote } from './Activity.tsx'
import { stopLine } from './stops.ts'
import { isRed, partsOf, shortFolder, type Part } from './holding.ts'
import { GRID, layout, NODE, PORTS, traceOf, type TraceEdge, type TreeFlowNode } from './layout.ts'
import { still } from './light.ts'
import { ForYou, Mark } from './Mark.tsx'
import { FIRST, type Options } from './options.ts'
import { figure, spentOn } from './Spending.tsx'
import { Lamp, State, stateWords } from './State.tsx'
import { useNow } from './useHub.ts'

const TINT = { trouble: 'fr-w-bad', pending: 'fr-w-pend', merged: 'fr-w-ok' }

export const Words = ({ parts }: { parts: Part[] }) =>
  parts.map((p, i) => (
    <span key={p.text} className={p.mark && TINT[p.mark]}>
      {p.forYou ? (
        <ForYou text={p.text} />
      ) : (
        <>
          {p.mark && <Mark of={p.mark} />}
          {p.text}
        </>
      )}
      {/* It ends its part, so a new line never starts with it. */}
      {i < parts.length - 1 && <span className="fr-sep"> · </span>}
    </span>
  ))

/** Closed, with nothing open or merged today and nothing for the owner. It is one line. */
const folded = (node: TreeNode) =>
  node.status === 'closed' && node.summary?.state === 'none' && node.holds.issues.length === 0 && !node.holds.toRead

/** Who and how, its sessions and what it is doing, a strip of its day, what it holds in words, and today's spending. */
type TextProps = {
  node: TreeNode
  needs: number
  activity?: Activity
  spent?: Spent | null
  now: number
  /** A compact one leaves what it does, its day and its spending to the panel. */
  shows?: Options['shows']
}

export function NodeText({ node, needs, activity, spent, now, shows = 'full' }: TextProps) {
  const full = shows === 'full'
  if (folded(node))
    return (
      <>
        <Lamp of="closed" />
        {[node.name, node.role, stateWords({ status: 'closed', since: node.since, now })].filter(Boolean).join(' · ')}
      </>
    )
  const sessions = node.holds.sessions.length > 1 ? `${node.holds.sessions.length} sessions` : ''
  const last = wrote(node.status, activity, now)
  const { stopped } = node.holds
  const [before, tool, after] = stopped ? stopLine(stopped) : (doing(activity, now) ?? ['', '', ''])
  const line = [sessions, before].filter(Boolean).join(' · ')
  const parts = partsOf(node, needs, now)
  return (
    <>
      <div className="fr-node-top">
        <strong className="fr-name">{node.name}</strong>
        {node.role && <span className="fr-role">{node.role}</span>}
        {node.status && (
          <span className="fr-state">
            <State status={node.status} since={node.since} activity={activity} now={now} />
          </span>
        )}
      </div>
      {node.type === 'session' && <span>{shortFolder(node.holds.sessions[0]?.folder ?? '')}</span>}
      {full && last && <span>{[sessions, last].filter(Boolean).join(' · ')}</span>}
      {full && !last && node.type === 'agent' && node.status !== 'closed' && (line || tool) && (
        <span className="fr-doing">
          <span>{line}</span>
          <span className="tool">{tool}</span>
          <span>{after}</span>
        </span>
      )}
      {full && activity && <Strip parts={activity.strip} now={now} />}
      {(node.summary?.state === 'none' || parts.length > 0) && (
        <span className="fr-words">
          {parts.length === 0 ? (
            <span className="fr-dim">No pull requests open or merged today</span>
          ) : (
            <Words parts={parts} />
          )}
        </span>
      )}
      {full && spent && (
        <span className="fr-spent">
          <span>Today</span> <span>{figure(spent)}</span>
        </span>
      )}
    </>
  )
}

const Select = createContext<{
  options: Options
  selected: string | null
  activity: Activities
  spending: Spendings | null
  select: (id: string) => void
}>({
  options: FIRST,
  selected: null,
  activity: {},
  spending: null,
  select: () => {},
})

const STATUS = { trouble: 'bad', pending: 'pend', merged: 'ok', none: '' }

/** The frame and the ground, from where its pull requests stand, or from a project's red main branch. A closed one is dashed. */
export const nodeClass = (node: TreeNode, selected: boolean) =>
  [
    folded(node) ? 'fr-fold' : 'fr-node',
    'static',
    node.summary && STATUS[node.summary.state],
    node.holds.mains?.some(isRed) && 'bad',
    (node.type === 'project' || node.type === 'group') && 'fr-group',
    node.status === 'closed' && !folded(node) && 'closed',
    selected && 'selected',
  ]
    .filter(Boolean)
    .join(' ')

function FlowNode({ data: { node, needs } }: NodeProps<TreeFlowNode>) {
  const now = useNow()
  const { options, selected, activity, spending, select } = useContext(Select)
  const intoView = useIntoView()
  return (
    <>
      <button
        type="button"
        className={nodeClass(node, selected === node.id)}
        aria-pressed={selected === node.id}
        data-node={node.id}
        onFocus={intoView}
        onClick={() => select(node.id)}
      >
        <NodeText
          node={node}
          needs={needs}
          activity={node.type === 'agent' ? activity[node.name] : undefined}
          spent={spending && spentOn(node, spending)}
          now={now}
          shows={options.shows}
        />
      </button>
      {Object.entries(PORTS[options.direction]).map(([id, port]) => (
        <Handle
          key={id}
          id={id}
          type={id === 'out' || id === 'rail' ? 'source' : 'target'}
          isConnectable={false}
          {...port}
        />
      ))}
    </>
  )
}

/** In a turn and not quiet. Only then do the dashes run along an agent's trace. */
export const isWorking = (node: TreeNode | undefined, activity: Activities, now: number) =>
  node?.type === 'agent' && node.status === 'busy' && !quietSince('busy', activity[node.name], now)

/** Who belongs to whom. */
export function Trace({ data, targetHandleId, ...ends }: EdgeProps<TraceEdge>) {
  const now = useNow()
  const { activity, options } = useContext(Select)
  const { path, pad } = traceOf(targetHandleId, ends, options.direction)
  return (
    <g className="fr-traces">
      <path d={path} />
      {isWorking(data?.to, activity, now) && <path className="fr-flow" d={path} />}
      {pad && <rect className="fr-pad" x={pad[0] - 3} y={pad[1] - 3} width={6} height={6} />}
    </g>
  )
}

/** In the small map a node is a short bar, whatever its height. */
const MapBar = ({ x, y, width, height, className }: MiniMapNodeProps) => (
  <rect className={className} x={x} y={y} width={width} height={Math.min(height, 48)} />
)

/** With a real minus sign, as wide as the plus. */
const signed = (n: number) => `${Math.round(n) < 0 ? '−' : '+'}${String(Math.abs(Math.round(n))).padStart(4, '0')}`

/** Where the view is: the real zoom, and how far the view has moved down and right on the canvas. */
export const readout = (view: { x: number; y: number; zoom: number }, onScreen: number) =>
  `ZM ${Math.round(view.zoom * 100)} · NS ${signed(-view.y / view.zoom)} · EW ${signed(-view.x / view.zoom)} · ${onScreen} on screen`

const FIT = { maxZoom: 1, padding: 0.06 }

function Coordinates({ nodes }: { nodes: TreeFlowNode[] }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const view = useViewport()
  const width = useViewportStore((s) => s.width)
  const height = useViewportStore((s) => s.height)
  const seen = nodes.filter(({ position, measured }) => {
    const left = position.x * view.zoom + view.x
    const top = position.y * view.zoom + view.y
    const [w, h] = [NODE.width * view.zoom, (measured?.height ?? NODE.height) * view.zoom]
    return left + w > 0 && left < width && top + h > 0 && top < height
  })
  return (
    <div className="fr-coord">
      <button type="button" className="fr-key square" aria-label="Zoom in" onClick={() => void zoomIn()}>
        +
      </button>
      <button type="button" className="fr-key square" aria-label="Zoom out" onClick={() => void zoomOut()}>
        −
      </button>
      <button type="button" className="fr-key" onClick={() => void fitView(FIT)}>
        Fit
      </button>
      <span className="fr-label">{readout(view, seen.length)}</span>
    </div>
  )
}

/**
 * A node the keyboard comes to is moved into view, when the panel or the edge of the screen cut it. The
 * browser tries to by scrolling the canvas's own boxes, and the library puts them back a moment later. So
 * they are put back first, or the node would be measured where it doesn't stay.
 */
function useIntoView() {
  const { getViewport, setViewport } = useReactFlow()
  return (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.matches(':focus-visible')) return
    for (let box = e.currentTarget.parentElement; box && !box.matches('.under'); box = box.parentElement) {
      box.scrollTop = 0
      box.scrollLeft = 0
    }
    const [node, canvas] = [e.currentTarget, e.currentTarget.closest('.react-flow')!].map((x) => x.getBoundingClientRect())
    const by = (low: number, high: number, from: number, to: number) =>
      low < from + EDGE ? from + EDGE - low : high > to - EDGE ? Math.max(to - EDGE - high, from + EDGE - low) : 0
    const [top, bottom] = clearOf(e.currentTarget.closest('.fr-canvas')!, canvas!, node!.height)
    const [x, y] = [by(node!.left, node!.right, canvas!.left, canvas!.right), by(node!.top, node!.bottom, top, bottom)]
    const view = getViewport()
    if (x !== 0 || y !== 0) void setViewport({ ...view, x: view.x + x, y: view.y + y })
  }
}
const EDGE = 16

/**
 * The part of the canvas, from top to bottom, with nothing drawn over it: under the notices, and above the
 * keys, the figures and the map. A node too tall for that has the whole canvas.
 */
function clearOf(area: Element, canvas: DOMRect, height: number): [top: number, bottom: number] {
  const over = (part: string) => area.querySelector(part)?.getBoundingClientRect()
  const notes = over('.notes')
  const top = notes && notes.height > 0 ? notes.bottom : canvas.top
  const bottom = Math.min(canvas.bottom, ...['.fr-coord', '.map'].flatMap((part) => over(part)?.top ?? []))
  return height <= bottom - top - 2 * EDGE ? [top, bottom] : [canvas.top, canvas.bottom]
}

/**
 * What the library has no setting for. It calls its canvas an application, which takes a screen reader's own
 * keys away, and this one has no keys. It makes each line a picture, and the order of the nodes says the same.
 */
const forScreenReaders = (canvas: HTMLElement | null) => {
  canvas?.setAttribute('role', 'group')
  canvas?.querySelector('.react-flow__edges')?.setAttribute('aria-hidden', 'true')
}

const nodeTypes = { tree: FlowNode }
const edgeTypes = { trace: Trace }

type Props = {
  tree: TreeNode
  options: Options
  /** Only the agents with something for the owner. */
  only: boolean
  needs: Need[]
  activity: Activities
  spending: Spendings | null
  selected: string | null
  select: (id: string) => void
  /** The node to bring into view. It changes when "Needs you" opens an item. */
  moveTo: { node: string } | null
}

/** Pan by dragging, zoom with the wheel or the buttons. A node opens its panel. */
export function Canvas(props: Props) {
  /** Where it has moved to. It outlives the part under it, which is made anew and must not go there again. */
  const moved = useRef<Props['moveTo']>(null)
  return (
    // Another direction, or fewer agents, is another picture, so it is fitted anew.
    <ReactFlowProvider key={`${props.options.direction} ${props.only}`}>
      <Flow {...props} moved={moved} />
    </ReactFlowProvider>
  )
}

function Flow({ tree, options, only, needs, activity, spending, selected, select, moveTo, moved }: Props & { moved: RefObject<Props['moveTo']> }) {
  const [heights, setHeights] = useState<Map<string, number>>(new Map())
  const measure = useCallback<OnNodesChange<TreeFlowNode>>((changes) => {
    const seen = [...changes].flatMap((c): [string, number][] =>
      c.type === 'dimensions' && c.dimensions ? [[c.id, c.dimensions.height]] : [],
    )
    if (seen.length > 0) setHeights((before) => new Map([...before, ...seen]))
  }, [])
  const { nodes, edges } = useMemo(() => layout(tree, needs, heights, options.direction, only), [tree, needs, heights, options.direction, only])
  const { setCenter, getZoom, fitView } = useReactFlow()
  // The first fit can only be right once every node has its height.
  const ready = nodes.every((n) => n.measured)
  const [fitted, setFitted] = useState(false)
  useEffect(() => {
    if (!ready || fitted) return
    setFitted(true)
    void fitView(FIT)
  }, [ready, fitted, fitView])
  useEffect(() => {
    if (moveTo === moved.current) return
    moved.current = moveTo
    const node = nodes.find((n) => n.id === moveTo?.node)
    if (node)
      void setCenter(
        node.position.x + NODE.width / 2,
        node.position.y + (node.measured?.height ?? NODE.height) / 2,
        { zoom: getZoom(), duration: still() ? 0 : 300 },
      )
    // Only a new target moves the canvas. A later reading of the tree must not.
  }, [moveTo])
  return (
    <Select value={{ options, selected, activity, spending, select }}>
      <ReactFlow
        ref={forScreenReaders}
        nodes={nodes}
        edges={edges}
        onNodesChange={measure}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        minZoom={0.2}
        attributionPosition="bottom-center"
        aria-label="The planner, the projects and their agents"
      >
        <div aria-hidden="true">
          <Background variant={BackgroundVariant.Cross} gap={GRID} size={8} />
        </div>
        <Coordinates nodes={nodes} />
        <MiniMap
          className="map"
          style={{ width: 132, height: 84 }}
          ariaLabel="A small map of the tree"
          nodeComponent={MapBar}
          nodeClassName={(n) => STATUS[(n as TreeFlowNode).data.node.summary?.state ?? 'none']}
          nodeBorderRadius={0}
        />
      </ReactFlow>
    </Select>
  )
}
