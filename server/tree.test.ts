import { describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'
import type { MergedPull, OpenPull, OwnerIssue, TreeNode } from './events.ts'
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
  pid: 1,
  name,
  folder: '/work/example/app',
  status,
  waitingFor: null,
  statusSince: 2_000,
  startedAt: 1_000,
  desktopId: null,
})
const pull = (number: number): OpenPull => ({
  repository: 'example-org/example-app',
  number,
  title: `Pull ${number}`,
  url: '',
  agent: 'Grace',
  draft: true,
  openedAt: '2030-01-01T10:00:00Z',
  read: null,
  changedSinceRead: false,
  checks: { state: 'none', at: null, dated: 'check' }, tested: null,
  conflicts: false,
  needsFirst: [], unreadable: null,
  unreadSince: null,
  size: { added: 1, removed: 0, files: 1 },
  outOfDraftAt: null,
  stands: { can: 'not hers', why: 'a draft' },
  release: null,
})
const merged = (number: number, agent: string | null = 'Grace'): MergedPull => ({
  repository: 'example-org/example-app',
  number,
  title: `Merged ${number}`,
  url: '',
  agent,
  mergedAt: '2030-01-01T10:00:00Z',
})
const issue = (number: number): OwnerIssue => ({
  repository: 'example-org/example-app',
  number,
  agent: null,
  title: `Issue ${number}`,
  url: '',
  openedAt: '2030-01-01T10:00:00Z',
  decides: true,
  recommendations: [],
  holdsUp: [],
})
const github = (open: OpenPull[], done: MergedPull[] = [], issues: OwnerIssue[] = []) => ({
  open,
  merged: done,
  issues,
})
const draw = (node: TreeNode): unknown => [
  `${node.name}${node.status ? ` ${node.status}` : ''}`,
  ...node.children.map(draw),
]
const every = (node: TreeNode): TreeNode[] => [node, ...node.children.flatMap(every)]
const held = (tree: TreeNode, name: string) => {
  const { holds } = every(tree).find((n) => n.name === name)!
  return [...holds.issues, ...holds.pulls, ...holds.merged].map((h) => h.title)
}

describe('the tree', () => {
  it('says since when a closed agent has been closed, and only a closed one', () => {
    const at = '2030-01-01T10:00:00.000Z'
    const since = (sessions: OpenSession[] | null, known: Map<string, string>) =>
      every(buildTree(config.roster, sessions, undefined, [], known)).find((n) => n.name === 'Grace')!.since
    const known = new Map([['Grace', at]])
    expect(since([], known)).toBe(at)
    expect(since([], new Map())).toBeNull()
    expect(since(null, known)).toBeNull()
    expect(since([open('1', 'Grace')], known)).not.toBe(at)
  })

  it('is the planner, the projects and their agents, and shows a closed agent', () => {
    expect(draw(buildTree(config.roster, [open('1', 'Ada'), open('2', 'Grace', 'busy')]))).toEqual([
      'Ada idle',
      ['Example', ['Grace busy']],
      ['Other', ['Alan closed']],
    ])
  })

  it('has one node for an agent with many pull requests, and none for anything it holds', () => {
    const seventeen = Array.from({ length: 17 }, (_, i) => pull(i + 1))
    const repositories = [{ name: 'example-org/example-app', project: 'Example' }]
    const everything = github(
      [...seventeen, { ...pull(18), agent: null }],
      [merged(19)],
      [issue(20)],
    )
    const sessions = [open('1', 'Grace'), open('2', 'Grace'), open('3', 'Someone')]
    const tree = buildTree(config.roster, sessions, everything, repositories)
    expect(draw(tree)).toEqual([
      'Ada closed',
      ['Example', ['Grace idle']],
      ['Other', ['Alan closed']],
      ['Not in the roster', ['Unnamed session idle']],
    ])
    expect(held(tree, 'Grace')).toEqual([...seventeen.map((p) => p.title), 'Merged 19'])
    expect(held(tree, 'Example')).toEqual(['Issue 20', 'Pull 18'])
  })

  it('puts agents with no project first, in a group that holds nothing itself', () => {
    const across = (name: string) => ({ name, role: 'Operations', project: null, plans: false })
    const roster = [...config.roster, across('Edsger'), across('Barbara')]
    const repositories = [{ name: 'example-org/example-app', project: 'Example' }]
    const pulls = [{ ...pull(7), agent: 'Edsger' }, { ...pull(8), agent: null }]
    const tree = buildTree(roster, [open('1', 'Edsger', 'busy')], github(pulls), repositories)
    expect(draw(tree)).toEqual([
      'Ada closed',
      ['Across every project', ['Edsger busy'], ['Barbara closed']],
      ['Example', ['Grace closed']],
      ['Other', ['Alan closed']],
    ])
    expect(held(tree, 'Across every project')).toEqual([])
    expect(held(tree, 'Edsger')).toEqual(['Pull 7'])
    expect(held(tree, 'Example')).toEqual(['Pull 8'])
    expect(every(buildTree(config.roster, [])).map((n) => n.name)).not.toContain('Across every project')
  })

  it('shows a group the roster names as a project, such as one for the overseers', () => {
    const roster = [
      ...config.roster,
      { name: 'Edsger', role: 'Operations', project: 'Overseers', plans: false },
    ]
    expect(draw(buildTree(roster, []))).toContainEqual(['Overseers', ['Edsger closed']])
  })

  it('moves an agent when the roster gives another project, with its pull requests', () => {
    const move = (project: string) =>
      config.roster.map((a) => (a.name === 'Grace' ? { ...a, project } : a))
    const tree = buildTree(move('Other'), [], github([pull(7)]))
    expect(draw(tree)).toEqual(['Ada closed', ['Other', ['Grace closed'], ['Alan closed']]])
    expect(held(tree, 'Grace')).toEqual(['Pull 7'])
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
    expect(grace.holds.sessions.map((s) => s.id)).toEqual(['2', '1'])
  })

  it('takes a session that works before one that waits, and one that waits before an idle one', () => {
    const status = (...of: string[]) =>
      buildTree(config.roster, of.map((s, i) => open(`${i}`, 'Grace', s))).children[0]!.children[0]!.status
    expect(status('waiting', 'busy')).toBe('busy')
    expect(status('idle', 'waiting')).toBe('waiting')
    expect(status('later', 'waiting')).toBe('waiting')
  })

  it('gives an issue for the owner to the agent its first line names, once, and else to its project', () => {
    const issues = [{ ...issue(1), agent: 'Grace' }, { ...issue(2), agent: 'Nobody' }, issue(3)]
    const tree = buildTree(config.roster, [], github([], [], issues), [{ name: 'example-org/example-app', project: 'Example' }])
    const on = (name: string) => every(tree).find((n) => n.name === name)!
    expect(on('Grace').holds.issues.map((i) => i.number)).toEqual([1])
    // It changes no colour: that is the pull requests'.
    expect(on('Grace').summary!.state).toBe('none')
    expect(every(tree).flatMap((n) => n.holds.issues.map((i) => i.number)).toSorted()).toEqual([1, 2, 3])
  })

  it('holds a session outside the roster by its folder, never by its recorded name', () => {
    const sessions = [open('1', 'Please fix the sign-up page'), { ...open('2', null), folder: '/work/example' }, { ...open('3', null), folder: '/elsewhere/secret' }]
    const tree = buildTree(config.roster, sessions, undefined, [], new Map(), ['/work/example'])
    const strangers = tree.children.at(-1)!
    expect(strangers.name).toBe('Not in the roster')
    expect(strangers.children.map((c) => c.holds.sessions[0]!.folder)).toEqual([
      'app',
      'example',
      null,
    ])
    for (const word of ['sign-up', '/work', 'secret']) expect(JSON.stringify(tree)).not.toContain(word)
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
