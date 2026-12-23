import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Repository } from '../../server/config.ts'
import { parseConfig } from '../../server/config.ts'
import type { TreeNode } from '../../server/events.ts'
import { parsePulls } from '../../server/github/pulls.ts'
import { parseUnreleased } from '../../server/github/unreleased.ts'
import { Hub } from '../../server/hub.ts'
import { NodeText } from './Canvas.tsx'
import { Panel } from './Panel.tsx'

// Every repository, tag and pull request here is invented.
const APP = 'example-org/orchard-app'
const day = (n: number, hour = 10) => `2030-01-${String(n).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`
const oid = (n: number) => String(n).padEnd(40, '0')
const merged = (number: number, at: string, change: object = {}) => ({
  number,
  title: `Pull ${number}`,
  url: `u${number}`,
  mergedAt: at,
  updatedAt: at,
  baseRefName: 'main',
  mergeCommit: { oid: oid(number) },
  body: number % 2 ? 'Agent: Tomas' : 'No agent named',
  authorAssociation: 'OWNER',
  ...change,
})
const release = { tagName: 'v1.4.2', publishedAt: day(6, 11), tagCommit: { oid: oid(40), committedDate: day(6) } }
const repository = (more: object, done = [merged(41, day(7)), merged(42, day(9)), merged(40, day(6)), merged(39, day(5))], totalCount = done.length) => ({
  nameWithOwner: APP,
  defaultBranchRef: { name: 'main' },
  open: { totalCount: 0, nodes: [] },
  merged: { totalCount, nodes: done },
  issues: { totalCount: 0, nodes: [] },
  ...more,
})
const answer = (...repositories: object[]) =>
  JSON.stringify({ data: Object.fromEntries(repositories.map((r, i) => [`r${i}`, r])) })
const byHand = (how: Repository['byHand'] = 'releases'): Repository => ({ name: APP, project: 'Orchard', byHand: how })
const read = (json: string, repositories = [byHand()]) => parseUnreleased(json, repositories)

describe('on the page', () => {
  const config = parseConfig(
    JSON.stringify({
      port: 4747,
      workspaceFolders: ['/work'],
      repositories: [byHand(), { name: 'example-org/lantern-site', project: 'Lantern', byHand: 'releases' }],
      roster: [{ name: 'Mara', role: 'Planner', plans: true }, { name: 'Tomas', role: 'Coder', project: 'Orchard' }],
    }),
  )
  async function hub() {
    const json = answer(repository({ latestRelease: release }), { ...repository({ latestRelease: null }), nameWithOwner: 'example-org/lantern-site' })
    const names = config.repositories.map((r) => r.name)
    const h = new Hub(config, false, () => new Date(day(10)))
    await h.refreshSessions(async () => ({ sessions: [], elsewhere: [] }))
    await h.refreshPulls(async () => ({ ...parsePulls(json, names, new Date(day(10))), ...parseUnreleased(json, config.repositories) }))
    return h
  }
  const project = (tree: TreeNode, name: string) => tree.children.find((n) => n.name === name)!
  const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('is on the project, in plain ink, the same count on the node and in its panel, and nothing for the owner', async () => {
    const h = await hub()
    const orchard = project(h.tree(), 'Orchard')
    const node = renderToStaticMarkup(<NodeText node={orchard} needs={0} activity={undefined} spent={null} now={Date.parse(day(10))} shows="full" />)
    expect(plain(node)).toContain('2 merged, not released')
    expect(node).not.toMatch(/diamond|fr-w-|you/)
    const panel = renderToStaticMarkup(
      <Panel node={orchard} project="Orchard" held={{ pulls: [], issues: [], merged: [] }} needs={[]} roster={new Set()} issuesReadAt={null}
        activity={undefined} detail={null} issues={[]} spending={null} now={Date.parse(day(10))} inside={null} open={() => {}} back={() => {}} />,
    )
    const section = plain(panel.slice(panel.indexOf('Not released')))
    expect(section).toMatch(/^Not released 2 merged orchard-app · since v1.4.2 2 $/)
    expect(panel).toContain('aria-expanded="false"')
    expect(h.needs()).toEqual([])
  })
  it('with no release yet, says so, opens to nothing and adds nothing to the node', async () => {
    const lantern = project((await hub()).tree(), 'Lantern')
    const node = renderToStaticMarkup(<NodeText node={lantern} needs={0} activity={undefined} spent={null} now={0} shows="full" />)
    expect(node).not.toContain('released')
    const panel = renderToStaticMarkup(
      <Panel node={lantern} project="Lantern" held={{ pulls: [], issues: [], merged: [] }} needs={[]} roster={new Set()} issuesReadAt={null}
        activity={undefined} detail={null} issues={[]} spending={null} now={0} inside={null} open={() => {}} back={() => {}} />,
    )
    expect(plain(panel.slice(panel.indexOf('Not released')))).toMatch(/^Not released lantern-site · no release yet $/)
    expect(panel).not.toContain('aria-expanded')
  })
})
