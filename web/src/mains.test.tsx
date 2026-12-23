import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MainBranch, TreeNode } from '../../server/events.ts'
import { nodeClass } from './Canvas.tsx'
import { groupParts } from './holding.ts'
import { MainsSection } from './Mains.tsx'

const now = new Date(2030, 0, 5, 18, 0).getTime()
const time = (day: number, hour: number, minute: number) => new Date(2030, 0, day, hour, minute).toISOString()
const main = (repository: string, state: MainBranch['checks']['state'], at: string | null = null): MainBranch => ({
  repository: `example-org/${repository}`, name: 'main', checks: { state, at, dated: 'check' },
})
const node = (...mains: MainBranch[]): TreeNode => ({
  id: 'project:Orchard', type: 'project', name: 'Orchard', role: null, status: null, since: null, summary: null, children: [],
  holds: { sessions: [], pulls: [], merged: [], issues: [], mains },
})

describe("a project's main branch", () => {
  it.each([
    [main('app', 'passed', time(5, 17, 12)), 'main: checks passed at 17:12'],
    [main('app', 'failed', time(5, 16, 40)), 'main: checks failed at 16:40'],
    [main('app', 'failed', time(4, 16, 40)), 'main: checks failed on 4 Jan, at 16:40'],
    [main('app', 'pending', time(5, 17, 50)), 'main: checks running'],
    [main('app', 'none'), 'main: no checks yet'],
  ])('is said on the node and in the panel: %#', (m, words) => {
    expect(groupParts(node(m), now).map((p) => p.text)).toEqual([words])
    expect(renderToStaticMarkup(<MainsSection mains={[m]} now={now} />)).toContain(words)
  })

  it('makes the node red when it failed, with the mark beside its words, and nothing else does', () => {
    const red = node(main('app', 'failed', time(5, 16, 40)))
    expect(nodeClass(red, false)).toBe('fr-node static bad fr-group')
    expect(groupParts(red, now)[0]!.mark).toBe('trouble')
    for (const state of ['passed', 'pending', 'none'] as const) expect(nodeClass(node(main('app', state)), false)).toBe('fr-node static fr-group')
  })

  it('comes first of the words when it failed, and last when it did not', () => {
    const texts = (m: MainBranch) => {
      const project = node(m)
      return groupParts({ ...project, children: [{ ...node(), type: 'agent', name: 'Ada' }] }, now).map((p) => p.text)
    }
    expect(texts(main('app', 'failed', time(5, 16, 40)))).toEqual(['main: checks failed at 16:40', '1 agent'])
    expect(texts(main('app', 'pending'))).toEqual(['1 agent', 'main: checks running'])
  })

  it('has the way to its commits in the panel only when it failed', () => {
    const panel = (m: MainBranch) => renderToStaticMarkup(<MainsSection mains={[m]} now={now} />)
    expect(panel({ ...main('app', 'failed'), name: 'release/a#1' })).toContain('href="https://github.com/example-org/app/commits/release/a%231"')
    expect(panel(main('app', 'passed'))).not.toContain('href')
  })

  it('of several, names each red one, or counts them', () => {
    const [app, api, site] = [main('app', 'passed', time(5, 17, 12)), main('api', 'failed', time(5, 16, 40)), main('site', 'none')]
    expect(groupParts(node(app, api, site), now).map((p) => p.text)).toEqual(['api main: checks failed at 16:40'])
    expect(groupParts(node(app, site), now).map((p) => p.text)).toEqual(['2 main branches: 1 passed, 1 with no checks yet'])
    const panel = renderToStaticMarkup(<MainsSection mains={[app, api, site]} now={now} />)
    for (const words of ['app main: checks passed at 17:12', 'api main: checks failed at 16:40', 'site main: no checks yet']) expect(panel).toContain(words)
  })
})
