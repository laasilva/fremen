import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { OpenPull, TreeNode } from '../../server/events.ts'
import { TopBar } from './App.tsx'
import { NodeText, PullText, shortFolder } from './Canvas.tsx'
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
  const html = renderToStaticMarkup(<TopBar hub={hub} merged={[]} connected={false} now={later(90)} />)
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
  pull: null,
  issue: null,
  needsYou: false,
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

describe('a pull request', () => {
  const pull: OpenPull = {
    repository: 'example-org/example-app',
    number: 7,
    title: 'Scale a recipe',
    url: 'https://github.com/example-org/example-app/pull/7',
    agent: 'Grace',
    draft: false,
    openedAt: at,
    read: null,
    checks: { state: 'passed', at, dated: 'check' },
    conflicts: false,
    changedSinceRead: false,
    needsFirst: [],
  }
  const text = (change: Partial<OpenPull>, s = 60) =>
    renderToStaticMarkup(<PullText pull={{ ...pull, ...change }} now={later(s)} />)
      .replace(/<[^>]+>/g, '')
  const read = (verdict: 'can leave draft' | 'changes asked') => ({ by: 'Ada', verdict, at, commit: null })

  it.each([
    [{ draft: true }, 'Draft · no read yet'],
    [{ draft: true, read: read('changes asked') }, 'Draft · changes asked by Ada'],
    [{ draft: true, read: read('can leave draft') }, 'Draft · read by Ada'],
    [{}, 'Out of draft · no Read line'],
    [{ read: read('can leave draft') }, 'Out of draft · read by Ada'],
    [{ read: read('changes asked') }, 'Out of draft · changes asked by Ada'],
    [
      { read: read('can leave draft'), changedSinceRead: true },
      'Out of draft · read by Ada · changed since',
    ],
  ])('%o stands at "%s", and is never called ready', (change, words) => {
    expect(text(change)).toContain(`example-app#7 · ${words}`)
    expect(text(change)).not.toMatch(/ready/i)
  })

  it('shows when its checks ran, however long ago, and its trouble', () => {
    expect(text({}, 14 * 86400)).toContain('Checks passed 14 days ago')
    expect(text({ checks: { state: 'failed', at, dated: 'check' }, conflicts: true })).toContain(
      'Checks failed 1 min ago · Conflicts',
    )
    expect(text({ checks: { state: 'none', at: null, dated: 'check' } })).toContain('No checks')
    expect(text({ checks: { state: 'pending', at, dated: 'check' } }, 31 * 86400)).toContain(
      'Checks pending for 31 days',
    )
    expect(text({ checks: { state: 'pending', at, dated: 'commit' } }, 13 * 86400)).toContain(
      'Checks pending, last commit 13 days ago',
    )
  })

  it('links to GitHub', () => {
    const html = renderToStaticMarkup(<PullText pull={pull} now={later(0)} />)
    expect(html).toContain('href="https://github.com/example-org/example-app/pull/7"')
  })
})
