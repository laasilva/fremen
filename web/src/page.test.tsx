import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { TreeNode } from '../../server/events.ts'
import { TopBar } from './App.tsx'
import { NodeText, shortFolder } from './Canvas.tsx'
import { ago } from './ago.ts'
import { layout } from './layout.ts'

const at = '2030-01-01T10:00:00.000Z'
const later = (s: number) => Date.parse(at) + s * 1000

it.each([
  [-2, '0 s ago'],
  [59, '59 s ago'],
  [60, '1 min ago'],
  [3 * 3600 + 120, '3 h 2 min ago'],
  [3 * 86400, '3 days ago'],
])('%i seconds later reads "%s"', (s, text) => expect(ago(at, later(s))).toBe(text))

it('shows each source, how fresh it is and what went wrong, and a lost stream', () => {
  const hub = {
    startedAt: at,
    sentAt: at,
    sources: [
      {
        id: 'sessions' as const,
        name: 'Sessions',
        covers: '1 workspace folder',
        lastReadAt: at,
        problem: 'The claude command was not found.',
      },
    ],
  }
  const html = renderToStaticMarkup(<TopBar hub={hub} connected={false} now={later(90)} />)
  expect(html).toContain('Not connected')
  expect(html).toContain('read 1 min ago')
  expect(html).toContain('The claude command was not found.')
})

const node = (id: string, change: Partial<TreeNode> = {}): TreeNode => ({
  id,
  type: 'agent',
  name: id,
  role: null,
  folder: null,
  status: 'idle',
  since: at,
  startedAt: at,
  desktopId: null,
  children: [],
  ...change,
})
const session = (id: string) => node(id, { type: 'session' })

describe('the tree on the canvas', () => {
  it('says a status and for how long', () => {
    const text = (n: TreeNode) => renderToStaticMarkup(<NodeText node={n} now={later(240)} />)
    expect(text(node('Ada', { status: 'busy' }))).toContain('Busy for 4 min')
    expect(text(node('Ada', { status: 'closed', since: null }))).toContain('Closed<')
  })

  it.each([
    ['/work/example/tools', '…/example/tools'],
    ['/work/a/b/c/example/tools', '…/example/tools'],
    ['/work/tools', '/work/tools'],
    ['/', '/'],
  ])('shows the folder %s as %s', (path, shown) => {
    expect(shortFolder(path)).toBe(shown)
    const html = renderToStaticMarkup(
      <NodeText node={node('x', { name: 'Unnamed session', folder: path })} now={later(0)} />,
    )
    expect(html).toContain(`>${shown}<`)
  })

  it('places every node once, no two in one place, and parents before their children', () => {
    const root = node('Ada', {
      children: [
        node('Example', { type: 'project', children: [node('Grace'), node('Alan')] }),
        node('Other', { type: 'project', children: [node('Edsger')] }),
      ],
    })
    const { nodes, edges } = layout(root)
    const places = new Set(nodes.map((n) => `${n.position.x},${n.position.y}`))
    expect([nodes.length, places.size, edges.length]).toEqual([6, 6, 5])
    const x = new Map(nodes.map((n) => [n.id, n.position.x]))
    for (const e of edges) expect(x.get(e.source)!).toBeLessThan(x.get(e.target)!)
  })

  it('draws sessions apart only when an agent has several', () => {
    const ids = (n: TreeNode) => layout(n).nodes.map((x) => x.id).toSorted()
    expect(ids(node('Ada', { children: [session('s1')] }))).toEqual(['Ada'])
    expect(ids(node('Ada', { children: [session('s1'), session('s2')] }))).toEqual(['Ada', 's1', 's2'])
  })
})
