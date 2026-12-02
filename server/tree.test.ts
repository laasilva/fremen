import { describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'
import type { TreeNode } from './events.ts'
import { Hub } from './hub.ts'
import type { OpenSession } from './sessions/read.ts'
import { buildTree } from './tree.ts'

const config = parseConfig(
  JSON.stringify({
    port: 4747,
    workspaceFolders: ['/work/example'],
    repositories: [],
    roster: [
      { name: 'Ada', role: 'Planner', project: 'All', plans: true },
      { name: 'Grace', role: 'Coder', project: 'Example' },
      { name: 'Alan', role: 'Designer', project: 'Other' },
    ],
  }),
)
const open = (id: string, name: string | null, status = 'idle'): OpenSession => ({
  id,
  name,
  folder: '/work/example/app',
  status,
  statusSince: 2_000,
  startedAt: 1_000,
  desktopId: null,
})
const draw = (node: TreeNode): unknown => [
  `${node.name}${node.status ? ` ${node.status}` : ''}`,
  ...node.children.map(draw),
]

describe('the tree', () => {
  it('is the planner, the projects and their agents, and shows a closed agent', () => {
    expect(draw(buildTree(config.roster, [open('1', 'Ada'), open('2', 'Grace', 'busy')]))).toEqual([
      'Ada idle',
      ['Ada idle'],
      ['Example', ['Grace busy', ['Grace busy']]],
      ['Other', ['Alan closed']],
    ])
  })

  it('calls nobody closed before the sessions have been read', () => {
    expect(draw(buildTree(config.roster, null))).toEqual([
      'Ada unknown',
      ['Example', ['Grace unknown']],
      ['Other', ['Alan unknown']],
    ])
  })

  it('keeps two sessions with one name apart, and the busiest speaks for the agent', () => {
    const tree = buildTree(config.roster, [open('1', 'Grace'), open('2', 'Grace', 'busy')])
    const grace = tree.children[0]!.children[0]!
    expect(grace.status).toBe('busy')
    expect(grace.children.map((c) => c.id)).toEqual(['session:2', 'session:1'])
  })

  it('shows a session outside the roster by its folder, never by its recorded name', () => {
    const tree = buildTree(config.roster, [open('1', 'Please fix the sign-up page'), open('2', null)])
    const strangers = tree.children.at(-1)!
    expect(strangers.name).toBe('Not in the roster')
    expect(strangers.children.map((c) => [c.name, c.folder])).toEqual([
      ['Unnamed session', '/work/example/app'],
      ['Unnamed session', '/work/example/app'],
    ])
  })

  it('claims nothing about a status it does not know', () => {
    const tree = buildTree(config.roster, [open('1', 'Ada', 'something new')])
    expect(tree.status).toBe('open')
  })
})

describe('the hub', () => {
  it('sends the tree only when it changed, and says when a read failed', async () => {
    const hub = new Hub(config)
    const sent: string[] = []
    hub.subscribe((event) => sent.push(event))
    const source = () => hub.state().sources.find((s) => s.id === 'sessions')!

    await hub.refreshSessions(async () => [open('1', 'Ada')])
    await hub.refreshSessions(async () => [open('1', 'Ada')])
    expect(sent).toEqual(['tree'])
    const lastRead = source().lastReadAt
    expect(lastRead).not.toBeNull()

    await hub.refreshSessions(async () => Promise.reject(new Error('The claude command was not found.')))
    expect(source()).toMatchObject({ problem: 'The claude command was not found.', lastReadAt: lastRead })
    expect(hub.tree().status).toBe('idle')

    await hub.refreshSessions(async () => [])
    expect(source().problem).toBeNull()
    expect(hub.tree().status).toBe('closed')
    expect(sent).toEqual(['tree', 'hub', 'tree', 'hub'])
  })
})
