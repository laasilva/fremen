import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Panel } from '../../web/src/Panel.tsx'
import { NodeText } from '../../web/src/Canvas.tsx'
import type { Repository } from '../config.ts'
import { parseConfig } from '../config.ts'
import type { TreeNode } from '../events.ts'
import { Hub } from '../hub.ts'
import { parsePulls } from './pulls.ts'
import { buildQuery } from './query.ts'
import { parseUnreleased } from './unreleased.ts'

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

describe('what is merged and not released', () => {
  it('is what merged into the main branch after the commit of the last release, newest first', () => {
    const { unreleased, problem } = read(answer(repository({ latestRelease: release })))
    expect(problem).toBeNull()
    expect(unreleased).toEqual([
      {
        repository: APP,
        release: { name: 'v1.4.2', at: day(6, 11) },
        merged: [
          { repository: APP, number: 42, title: 'Pull 42', url: 'u42', agent: null, mergedAt: day(9) },
          { repository: APP, number: 41, title: 'Pull 41', url: 'u41', agent: 'Tomas', mergedAt: day(7) },
        ],
        cut: false,
      },
    ])
  })
  it('leaves out the one the release was made from, though merged in the same second, and one into another branch', () => {
    const done = [merged(40, day(6)), merged(43, day(6, 12), { mergeCommit: { oid: oid(40) } }), merged(44, day(8), { baseRefName: 'branch-41' })]
    expect(read(answer(repository({ latestRelease: release }, done))).unreleased[0]!.merged).toEqual([])
  })
  it('says when more merged than GitHub was asked for', () => {
    const done = [merged(42, day(9)), merged(41, day(7))]
    expect(read(answer(repository({ latestRelease: release }, done, 80))).unreleased[0]!.cut).toBe(true)
    // An older one is at the end of the list, so none is missing.
    expect(read(answer(repository({ latestRelease: release }, [...done, merged(39, day(5))], 80))).unreleased[0]!.cut).toBe(false)
  })
  it('says there is no release yet, and lists nothing', () => {
    expect(read(answer(repository({ latestRelease: null }))).unreleased).toEqual([{ repository: APP, release: null, merged: [], cut: false }])
  })
  it('is nothing for a repository that is not released by hand, or that GitHub did not show', () => {
    const plain: Repository = { name: 'example-org/lantern-site', project: null }
    expect(read(answer(repository({ latestRelease: release }), repository({})), [byHand(), plain]).unreleased).toHaveLength(1)
    expect(read(JSON.stringify({ data: { r0: null } })).unreleased).toEqual([])
  })

  const tag = (name: string, day: string, annotated = false) => ({
    name,
    target: annotated ? { oid: oid(9), tagger: { date: day }, target: { oid: oid(40), committedDate: day } } : { oid: oid(40), committedDate: day },
  })
  it('finds the last tag of the pattern, a light one or an annotated one', () => {
    const tags = { totalCount: 3, nodes: [tag('v1.5.0-rc.1', day(8)), tag('v1.4.2', day(6), true), tag('v1.4.1', day(3))] }
    const pattern = byHand({ tags: 'v*.*.*' })
    expect(read(answer(repository({ tags })), [pattern]).unreleased[0]!.release).toEqual({ name: 'v1.5.0-rc.1', at: day(8) })
    const stable = byHand({ tags: 'v*.*.[0-9]' })
    expect(read(answer(repository({ tags })), [stable]).unreleased[0]!.release).toBeNull()
    const exact = { totalCount: 2, nodes: [tag('v1.4.2', day(6), true), tag('v1.4.1', day(3))] }
    expect(read(answer(repository({ tags: exact })), [pattern]).unreleased[0]).toMatchObject({ release: { name: 'v1.4.2', at: day(6) }, merged: [{ number: 42 }, { number: 41 }] })
  })
  it('says so when none of the tags asked for fits, and more were there', () => {
    const tags = { totalCount: 300, nodes: [tag('v-app-2', day(8))] }
    const { unreleased, problem } = read(answer(repository({ tags })), [byHand({ tags: 'v*-site' })])
    expect(unreleased).toEqual([])
    expect(problem).toBe(`No release was found among the last tags of ${APP}.`)
  })
  it('asks for the last release only of a repository released by hand, by the start of its pattern', () => {
    const query = buildQuery([byHand(), byHand({ tags: 'site-v*' }), { name: 'example-org/x', project: null }])
    expect(query.match(/latestRelease/g)).toHaveLength(1)
    expect(query).toContain('r1: repository(owner: "example-org", name: "orchard-app") { ...asked tags: refs(refPrefix: "refs/tags/", first: 100, query: "site-v"')
    expect(query).toContain('r2: repository(owner: "example-org", name: "x") { ...asked  }')
  })
})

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
    await h.refreshSessions(async () => [])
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
