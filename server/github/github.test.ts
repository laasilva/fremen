import { describe, expect, it } from 'vitest'
import { parseConfig } from '../config.ts'
import { Hub } from '../hub.ts'
import { agentOf, parsePulls, readLineOf } from './pulls.ts'
import { searches, startOfDay } from './query.ts'

// Every description, comment and repository here is invented.
const day = (n: number) => `2030-01-0${n}T10:00:00Z`
const comment = (body: string, n = 1) => ({ body, createdAt: day(n) })
const raw = (change: object = {}) => ({
  number: 7,
  title: 'Scale a recipe',
  url: 'https://github.com/example-org/example-app/pull/7',
  isDraft: true,
  createdAt: day(1),
  body: 'Agent: Grace\n\nCloses #3',
  mergeable: 'MERGEABLE',
  repository: { nameWithOwner: 'example-org/example-app' },
  comments: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: null } }] },
  ...change,
})
const answer = (open: object[], merged: object[] = [], issueCount = open.length) =>
  JSON.stringify({ data: { open: { issueCount, nodes: open }, merged: { nodes: merged } } })
const one = (change: object) => parsePulls(answer([raw(change)])).open[0]!

describe('whose a text is', () => {
  it.each([
    ['Agent: Grace', 'Grace'],
    ['\r\nAgent: Grace Hopper  \r\nCloses #3', 'Grace Hopper'],
    ['Written by **Grace**.', null],
    ['Closes #3\nAgent: Grace', null],
    ['**Agent: Grace**', null],
    ['Agent:', null],
    ['', null],
  ])('%o: %s', (text, agent) => expect(agentOf(text)).toBe(agent))
})

describe("a reader's word", () => {
  it.each([
    ['Agent: Ada\nRead: can leave draft.', 'can leave draft'],
    ['Agent: Ada\r\n\r\nRead: changes asked.\r\n\r\nTwo points.', 'changes asked'],
    ['Read: can leave draft.', undefined],
    ['Agent: Ada\nI think it can leave draft.', undefined],
    ['Agent: Ada\nRead: can leave draft', undefined],
    ['Agent: Ada\nOne thing first.\nRead: can leave draft.', undefined],
    ["*Ada's read.* It can leave draft.", undefined],
  ])('%o: %s', (body, verdict) => expect(readLineOf(comment(body))?.verdict).toBe(verdict))

  it('is the latest one, and never the author reading their own work', () => {
    const read = (...nodes: object[]) => one({ comments: { nodes } }).read
    expect(
      read(comment('Agent: Ada\nRead: can leave draft.', 3), comment('Agent: Ada\nRead: changes asked.', 2)),
    ).toEqual({ by: 'Ada', verdict: 'can leave draft', at: day(3) })
    expect(read(comment('Agent: Grace\nRead: can leave draft.'))).toBeNull()
  })
})

describe('an open pull request', () => {
  it('has the date of its last check, whatever kind of check it is', () => {
    const checks = (state: string) =>
      one({
        commits: {
          nodes: [
            {
              commit: {
                statusCheckRollup: {
                  state,
                  contexts: { nodes: [{ completedAt: day(2) }, { createdAt: day(3) }, {}] },
                },
              },
            },
          ],
        },
      }).checks
    expect(checks('SUCCESS')).toEqual({ state: 'passed', ranAt: day(3) })
    expect(checks('FAILURE').state).toBe('failed')
    expect(checks('ERROR').state).toBe('failed')
    expect(checks('PENDING').state).toBe('running')
    expect(one({}).checks).toEqual({ state: 'none', ranAt: null })
  })

  it('says it conflicts only when GitHub says so', () => {
    expect(one({ mergeable: 'CONFLICTING' }).conflicts).toBe(true)
    expect(one({ mergeable: 'UNKNOWN' }).conflicts).toBe(false)
  })
})

describe('what is asked', () => {
  it('is one pair of searches for every repository, and only today for the merged ones', () => {
    const now = new Date(2030, 0, 2, 15, 30)
    const { open, merged } = searches(['a/b', 'c/d'], now)
    expect(open).toBe('is:pr repo:a/b repo:c/d is:open sort:created-asc')
    expect(merged).toContain(`merged:>=${startOfDay(now)}`)
    expect(new Date(startOfDay(now)).getTime()).toBe(new Date(2030, 0, 2).getTime())
  })
})

describe('the hub', () => {
  const config = parseConfig(
    JSON.stringify({
      port: 4747,
      workspaceFolders: ['/work/example'],
      repositories: ['example-org/example-app'],
      roster: [
        { name: 'Ada', role: 'Planner', project: 'All', plans: true },
        { name: 'Grace', role: 'Coder', project: 'Example' },
      ],
    }),
  )

  it('hangs each pull request from the agent it names, and the rest from a branch of their own', async () => {
    const hub = new Hub(config)
    const open = [
      raw(),
      raw({ number: 8, body: 'Agent: Someone else' }),
      raw({ number: 9, body: 'No line' }),
      raw({ number: 10, body: 'Agent: Ada' }),
    ]
    await hub.refreshPulls(async () => parsePulls(answer(open)))
    const ids = (id: string) => {
      const find = (n = hub.tree()): string[] | undefined =>
        n.id === id ? n.children.map((c) => c.id) : n.children.map(find).find(Boolean)
      return find()
    }
    const pull = (n: number) => `pull:example-org/example-app#${n}`
    expect(ids('agent:Grace')).toEqual([pull(7)])
    expect(ids('unnamed')).toEqual([pull(8), pull(9)])
    expect(ids('agent:Ada')).toContain(pull(10))
  })

  it('keeps the last reading when GitHub is unreachable, and says so', async () => {
    const hub = new Hub(config)
    const merged = { ...raw(), mergedAt: day(2) }
    await hub.refreshPulls(async () => parsePulls(answer([raw()], [merged])))
    const source = () => hub.state().sources.find((s) => s.id === 'github')!
    const lastReadAt = source().lastReadAt

    await hub.refreshPulls(async () => Promise.reject(new Error("GitHub didn't answer in 30 seconds.")))
    expect(source()).toMatchObject({ problem: "GitHub didn't answer in 30 seconds.", lastReadAt })
    expect(JSON.stringify(hub.tree())).toContain('Scale a recipe')
    expect(hub.merged()).toHaveLength(1)

    await hub.refreshPulls(async () => parsePulls('<html>'))
    expect(source().problem).toContain("wasn't the expected list")
    await hub.refreshPulls(async () => parsePulls(answer([raw()], [], 130)))
    expect(source().problem).toBe('GitHub has 130 open pull requests, and the page shows the oldest 1.')
  })
})
