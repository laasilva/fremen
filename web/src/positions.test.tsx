import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TreeNode } from '../../server/events.ts'
import { App } from './App.tsx'
import type { useHub } from './useHub.ts'
import { FIRST, type Options } from './options.ts'

const node = (id: string, change: Partial<TreeNode> = {}): TreeNode => ({
  id, type: 'agent', name: id, role: 'Coder', status: 'idle', since: null, summary: { state: 'none', open: 0, trouble: 0, merged: 0 },
  holds: { sessions: [], pulls: [], merged: [], issues: [] }, children: [], ...change,
})
const call = { name: 'Bash', at: new Date().toISOString(), end: null }
const hub: ReturnType<typeof useHub> = {
  hub: null,
  tree: node('Ada', {
    children: [
      node('Example', { type: 'project', role: null, status: null, summary: null, children: [node('Grace', { status: 'busy', summary: { state: 'trouble', open: 3, trouble: 1, merged: 2 } }), node('Alan', { status: 'closed' })] }),
      node('Other', { type: 'project', role: null, status: null, summary: null, children: [node('Edsger')] }),
    ],
  }),
  merged: [], needs: [], pending: { issues: [], nodes: {} }, connected: true, spending: null,
  activity: { Grace: { calls: [call], lastHour: 1, strip: [3], exchanges: [], others: 0, lastWrote: null } },
}
vi.mock('./useHub.ts', () => ({ useHub: () => hub, useNow: () => Date.parse(call.at) }))

/** The canvas library draws nothing without a browser. This draws what it was given, in its order. */
vi.mock('@xyflow/react', async (original) => ({
  ...(await original<object>()),
  ReactFlowProvider: ({ children }: any) => children,
  useReactFlow: () => ({}),
  useViewport: () => ({ x: 0, y: 0, zoom: 1 }),
  useViewportStore: () => 5000,
  Background: () => null,
  MiniMap: () => null,
  Handle: ({ id, position }: any) => <i data-port={`${id} ${position}`} />,
  ReactFlow: ({ nodes, edges, nodeTypes: { tree: Tree }, edgeTypes: { trace: Trace }, children }: any) => (
    <div>
      {nodes.map((n: any) => <Tree key={n.id} data={n.data} />)}
      <svg>{edges.map((e: any) => <Trace key={e.id} {...e} targetHandleId={e.targetHandle} sourceX={0} sourceY={0} targetX={100} targetY={200} />)}</svg>
      {children}
    </div>
  ),
}))

describe('the page in each position', () => {
  afterEach(() => vi.unstubAllGlobals())
  const html = (options: Partial<Options> = {}) => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'fremen.view' ? JSON.stringify(options) : null), setItem: () => {} })
    vi.stubGlobal('window', { history: { state: null, replaceState: () => {} }, addEventListener: () => {}, matchMedia: () => ({ matches: false }) })
    vi.stubGlobal('history', { state: null })
    return renderToStaticMarkup(<App />)
  }
  /** What is written, in its order. Which position is pressed is no text. */
  const text = (page: string) => page.replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n')

  it('has the tree', () => {
    for (const word of ['Ada', 'Grace', 'Bash', '1 in trouble', 'Example', 'Edsger']) expect(text(html())).toContain(word)
  })

  it.each<Partial<Options>>([{ direction: 'right' }, { lines: 'off' }, { light: 'night' }, { light: 'day' }, { direction: 'right', lines: 'off', light: 'day' }])(
    'has exactly the same text in the same order: %o',
    (options) => {
      expect(text(html(options))).toBe(text(html(FIRST)))
      const compact = { ...options, shows: 'compact' } as const
      expect(text(html(compact))).toBe(text(html({ shows: 'compact' })))
    },
  )

  it('takes each option', () => {
    expect(html()).toContain('data-texture="on"')
    expect(html({ lines: 'off' })).toContain('data-texture="off"')
    expect(html()).toContain('data-port="out bottom"')
    expect(html({ direction: 'right' })).toContain('data-port="out right"')
    expect(html({ direction: 'right' }).match(/<path d="[^"]+"/g)).not.toEqual(html().match(/<path d="[^"]+"/g))
    expect(html()).toContain('fr-doing')
    expect(html({ shows: 'compact' })).not.toContain('fr-doing')
  })
})
