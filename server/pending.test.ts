import { describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'
import type { OpenPull } from './events.ts'
import type { ReadIssue } from './github/issues.ts'
import { Hub } from './hub.ts'
import { pendingOf } from './pending.ts'

// Every agent, repository and issue here is invented.
const APP = 'example-org/app'
const SITE = 'example-org/site'
const at = '2030-01-01T10:00:00Z'
const issue = (number: number, change: Partial<ReadIssue> = {}): ReadIssue => ({
  repository: APP, number, title: `Issue ${number}`, url: '', openedAt: '2030-01-01T10:00:00Z',
  labels: [], milestone: null, assignees: [], blockedBy: [], forOwner: null, agent: null, ...change,
})
const pull = (number: number, change: Partial<OpenPull> = {}): OpenPull => ({
  repository: APP, number, title: `Pull ${number}`, url: '', agent: 'Grace', draft: true,
  openedAt: '2030-01-01T10:00:00Z', read: null, changedSinceRead: false,
  checks: { state: 'none', at: null, dated: 'check' }, conflicts: false, needsFirst: [], closes: [], ...change,
})

const config = parseConfig(
  JSON.stringify({
    port: 4747,
    workspaceFolders: ['/work/example'],
    repositories: [{ name: APP, project: 'Orchard' }, { name: SITE, project: 'Lantern' }, 'example-org/loose'],
    roster: [
      { name: 'Ada', role: 'Planner', plans: true },
      { name: 'Edsger', role: 'Operations' },
      { name: 'Grace', role: 'Coder', project: 'Orchard' },
    ],
  }),
)
it('says of an issue what the others and the pull requests say of it', () => {
  const tree = new Hub(config).tree()
  const forOwner = { decides: true, recommendations: [] }
  const blocked = issue(7, {
    blockedBy: [{ name: `${APP}#8`, title: 'Before', open: true }, { name: `${APP}#2`, title: 'Done', open: false }, { name: 'else/where#1', title: 'Far', open: true }],
  })
  const { issues } = pendingOf(tree, [pull(1, { agent: null, closes: [`${APP}#7`] })], [blocked, issue(8, { forOwner })], config.repositories)
  expect(issues[0]).toMatchObject({
    agent: null,
    closedBy: [`${APP}#1`],
    blockedBy: [{ name: `${APP}#8`, forOwner: true, open: true }, { open: false, forOwner: false }, { name: 'else/where#1', forOwner: false }],
    holdsUp: [],
  })
  expect(issues[1]).toMatchObject({ forOwner, holdsUp: [`${APP}#7`], closedBy: [] })
})

describe('what is pending on a node', () => {
  const read = async (pulls: OpenPull[], issues: ReadIssue[]) => {
    const hub = new Hub(config)
    await hub.refreshPulls(async () => ({ open: pulls, merged: [], issues: [], problem: null }))
    await hub.refreshIssues(async () => ({ issues, problem: null }))
    return hub.pending()
  }

  it('is every pull request and issue of a project, whoever holds it, and an agent\'s own on the agent', async () => {
    const { nodes, issues } = await read(
      [pull(1), pull(2, { agent: 'Edsger' }), pull(3, { agent: null }), pull(4, { agent: 'Grace', repository: SITE })],
      [issue(7, { agent: 'Grace' }), issue(8, { assignees: ['x'] }), issue(9), issue(5, { repository: SITE, agent: 'Edsger' })],
    )
    expect(nodes['project:Orchard']).toEqual({
      pulls: [`pull:${APP}#1`, `pull:${APP}#2`, `pull:${APP}#3`],
      issues: [`issue:${APP}#7`, `issue:${APP}#8`, `issue:${APP}#9`],
      merged: [],
    })
    expect(nodes['agent:Grace']).toEqual({ pulls: [`pull:${APP}#1`, `pull:${SITE}#4`], issues: [`issue:${APP}#7`], merged: [] })
    // Not Edsger's project, but its own agents' work wherever that is.
    expect(nodes.across).toEqual({ pulls: [`pull:${APP}#2`], issues: [`issue:${SITE}#5`], merged: [] })
    expect(nodes['agent:Ada']).toBeUndefined()
    // Assigned with no name: the project's, and no agent's.
    expect(Object.entries(nodes).filter(([, n]) => n.issues.includes(`issue:${APP}#8`)).map(([id]) => id)).toEqual(['project:Orchard'])
    expect(issues.map((i) => [i.number, i.agent])).toEqual([
      [7, 'Grace'], [8, null], [9, null], [5, 'Edsger'],
    ])
  })

  it('has those merged today of a project, and an agent\'s own', async () => {
    const hub = new Hub(config)
    const done = { repository: APP, number: 9, title: '', url: '', agent: 'Edsger', mergedAt: at }
    await hub.refreshPulls(async () => ({ open: [], merged: [done], issues: [], problem: null }))
    const { nodes } = hub.pending()
    for (const id of ['project:Orchard', 'agent:Edsger', 'across']) expect(nodes[id]?.merged, id).toEqual([`pull:${APP}#9`])
    expect(nodes['agent:Grace']).toBeUndefined()
  })

  it('has a node to be on when a repository has nothing but plain issues', async () => {
    const { nodes } = await read([], [issue(5, { repository: SITE }), issue(6, { repository: 'example-org/loose' })])
    expect(nodes['project:Lantern']?.issues).toEqual([`issue:${SITE}#5`])
    expect(nodes.noproject?.issues).toEqual(['issue:example-org/loose#6'])
  })

  it('gives an issue to no agent for a pull request that closes it, whoever wrote that', async () => {
    const { nodes, issues } = await read([pull(1, { closes: ['Example-Org/App#7'] })], [issue(7, { assignees: ['x'] })])
    expect(issues[0]).toMatchObject({ agent: null, closedBy: [`${APP}#1`] })
    expect(nodes['agent:Grace']?.issues).toEqual([])
  })

  it('says what closes an issue as soon as the pull requests are read, which is more often', async () => {
    const hub = new Hub(config)
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: null }))
    expect(hub.pending().issues[0]!.closedBy).toEqual([])
    const sent: string[] = []
    hub.subscribe((event) => sent.push(event))
    await hub.refreshPulls(async () => ({ open: [pull(1, { closes: [`${APP}#7`] })], merged: [], issues: [], problem: null }))
    expect(hub.pending().issues[0]!.closedBy).toEqual([`${APP}#1`])
    expect(sent).toContain('pending')
    sent.length = 0
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: null }))
    expect(sent).not.toContain('pending')
  })

  it('keeps what was read when GitHub fails, and says what went wrong', async () => {
    const hub = new Hub(config)
    await hub.refreshIssues(async () => ({ issues: [issue(7)], problem: 'Only some.' }))
    await hub.refreshIssues(() => Promise.reject(new Error("GitHub didn't answer in 30 seconds.")))
    expect(hub.pending().issues).toHaveLength(1)
    expect(hub.state().sources.find((s) => s.id === 'issues')?.problem).toBe("GitHub didn't answer in 30 seconds.")
  })

  it('is empty before anything was read', () => expect(pendingOf(new Hub(config).tree(), [], [], [])).toEqual({ issues: [], nodes: {} }))
})
