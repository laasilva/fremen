import { describe, expect, it } from 'vitest'
import { parseConfig } from '../config.ts'
import type { TreeNode } from '../events.ts'
import { Hub } from '../hub.ts'
import { needsOf, withStanding } from '../needs.ts'
import { parsePulls } from './pulls.ts'
import { intoOf, Proofs } from './tested.ts'

// Every repository, commit and log here is invented.
const APP = 'example-org/example-app'
const at = (hour: number) => `2030-01-02T${String(hour).padStart(2, '0')}:00:00Z`
const [HEAD, NOW, BEFORE] = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40)]
const line = (into: string) => `2030-01-02T10:00:00Z HEAD is now at 1a2b3c4 Merge ${HEAD} into ${into}\n`

/** A check of a run made at one hour, whose job began at another. */
const check = (made: number, began = made, change: object = {}) => ({
  databaseId: 1, conclusion: 'SUCCESS', startedAt: at(began), completedAt: at(began + 1),
  checkSuite: { workflowRun: { event: 'pull_request', createdAt: at(made) } }, ...change,
})
const named = (name: string, made: number, workflow = 1, change: object = {}) =>
  check(made, made, { name, checkSuite: { workflowRun: { event: 'pull_request', createdAt: at(made), workflow: { databaseId: workflow } } }, ...change })
const other = (began: number) => check(began, began, { checkSuite: { workflowRun: null } })
const pushed = (made: number) => check(made, made, { checkSuite: { workflowRun: { event: 'push', createdAt: at(made) } } })
const rollup = (state: string, nodes: object[]) => ({ state, contexts: { nodes } })

/** One pull request that all else would let the owner merge. Its base got its newest commit at 12. */
const answer = (checks: object[], { base = 'main', main = null as object | null } = {}) =>
  JSON.stringify({
    data: {
      r0: {
        nameWithOwner: APP,
        defaultBranchRef: { name: 'main', target: { oid: NOW, committedDate: at(12), statusCheckRollup: main } },
        open: {
          totalCount: 1,
          nodes: [{
            number: 7, title: 'Scale a recipe', url: 'u7', isDraft: false, createdAt: at(1), body: 'Agent: Grace', authorAssociation: 'OWNER',
            mergeable: 'MERGEABLE', baseRefName: base, baseRef: { target: { oid: NOW, committedDate: at(12) } }, headRefName: 'scale',
            isCrossRepository: false, additions: 1, deletions: 1, changedFiles: 1, timelineItems: { nodes: [] },
            comments: { nodes: [{ body: 'Agent: Ada\nRead: can leave draft.', authorAssociation: 'OWNER', createdAt: at(9) }] },
            commits: { nodes: [{ commit: { oid: HEAD, committedDate: at(8), statusCheckRollup: checks.length > 0 ? rollup('SUCCESS', checks) : null } }] },
          }],
        },
        merged: { totalCount: 0, nodes: [] },
        issues: { totalCount: 0, nodes: [] },
      },
    },
  })
const read = (json: string) => parsePulls(json, [APP])
const stands = (pulls: { open: Parameters<typeof withStanding>[0] }) => withStanding(pulls.open)[0]!.stands
const OLD = { can: 'not hers', why: 'its checks ran before main moved' }

describe('checks from before the base branch moved', () => {
  it("aren't enough to merge on, and nothing of it is in the owner's list", () => {
    const pulls = read(answer([check(10)]))
    expect(stands(pulls)).toEqual(OLD)
    expect(needsOf(withStanding(pulls.open), [])).toEqual([])
    expect(pulls.open[0]!.tested).toEqual({ base: 'main', startedAt: at(10), movedAt: at(12), old: true, by: 'times' })
  })

  it.each([
    ['a run made since', [check(13)], { can: 'now' }],
    ['one job run again of a run made before', [check(10, 14)], OLD],
    ['one check run again, as after the pull request is opened again', [named('test', 13), named('test', 10)], { can: 'now' }],
    ['the same in the other order', [named('test', 10), named('test', 13)], { can: 'now' }],
    ['one of two checks run since', [named('test', 13), named('lint', 10)], OLD],
    ['one of two jobs of one name, in two workflows', [named('test', 13), named('test', 10, 2)], OLD],
    ["a run made since, beside another program's check from before", [check(13), other(10)], { can: 'now' }],
    ['a run made before, and one for the push alone since', [check(10), pushed(13)], OLD],
    ["only another program's check, from before", [other(10)], { can: 'now' }],
    ['only a run for the push, from before', [pushed(10)], { can: 'now' }],
    ["only another program's check, since", [other(13)], { can: 'now' }],
    ['no checks at all', [], { can: 'now' }],
  ])('%s', (_, checks, expected) => expect(stands(read(answer(checks)))).toEqual(expected))

  it('are told from checks that test nothing with the base, and from none', () => {
    expect(read(answer([other(10)])).open[0]!.tested).toEqual({ base: 'main', old: false, by: 'nothing' })
    expect(read(answer([])).open[0]!.tested).toBeNull()
  })

  it("aren't told when GitHub left some out", () => {
    const some = JSON.parse(answer([check(10)]))
    some.data.r0.open.nodes[0].commits.nodes[0].commit.statusCheckRollup.contexts.totalCount = 101
    expect(read(JSON.stringify(some)).open[0]!.tested).toBeNull()
  })

  it("doesn't name a branch that isn't the main one", () => {
    expect(stands(read(answer([check(10)], { base: 'a-branch-of-theirs' })))).toMatchObject({ why: 'its checks ran before its base moved' })
  })
})

describe("the commit that a run's log says it tested", () => {
  const proved = async (checks: object[], logs: Record<number, string | null>) => {
    const asked: number[] = []
    const proofs = new Proofs(async (repository, job) => (expect(repository).toBe(APP), asked.push(job), job in logs ? logs[job]! : ''))
    const look = async () => stands(await proofs.check(read(answer(checks))))
    return { look, proofs, asked }
  }

  it('decides over the times, and is read once', async () => {
    const { look, proofs, asked } = await proved([check(13)], { 1: line(BEFORE) })
    expect(await look()).toEqual(OLD)
    expect(await look()).toEqual(OLD)
    expect(asked).toEqual([1])
    expect((await proofs.check(read(answer([check(13)])))).open[0]!.tested).toMatchObject({ old: true, by: 'log' })
  })

  it('is looked for in the shortest jobs first, and the times stand where none has it', async () => {
    const jobs = [named('a', 13, 1, { completedAt: at(18) }), named('b', 13, 1, { databaseId: 2 }), named('c', 13, 1, { databaseId: 3, completedAt: at(15) })]
    const found = await proved(jobs, { 3: line(NOW), 1: line(BEFORE) })
    expect(await found.look()).toEqual({ can: 'now' })
    expect(found.asked).toEqual([2, 3])
    const none = await proved([check(13)], {})
    expect(await none.look()).toEqual({ can: 'now' })
    await none.look()
    expect(none.asked).toEqual([1])
  })

  it('is that of the newest run, though an older one is shorter', async () => {
    const checks = [named('test', 10, 1, { databaseId: 1 }), named('test', 13, 1, { databaseId: 2, completedAt: at(18) })]
    const { look, asked } = await proved(checks, { 1: line(BEFORE), 2: line(NOW) })
    expect(await look()).toEqual({ can: 'now' })
    expect(asked).toEqual([2])
  })

  it('is asked for again after a failure, and not for ever', async () => {
    const logs: Record<number, string | null> = { 1: null }
    const later = await proved([check(13)], logs)
    expect(await later.look()).toEqual({ can: 'now' })
    logs[1] = line(BEFORE)
    expect(await later.look()).toEqual(OLD)
    await later.look()
    expect(later.asked).toEqual([1, 1])
    const gone = await proved([check(13)], { 1: null })
    for (let i = 0; i < 8; i++) await gone.look()
    expect(gone.asked).toHaveLength(5)
  })

  it("isn't read where it would change nothing", async () => {
    const { look, asked } = await proved([check(10)], { 1: line(NOW) })
    expect(await look()).toEqual(OLD)
    expect(asked).toEqual([])
  })

  it('is the whole line of the checkout, and nothing else', () => {
    expect(intoOf(`words\n${line(NOW)}more words`)).toBe(NOW)
    expect(intoOf(`Merge ${HEAD} into ${NOW}`)).toBeNull()
    expect(intoOf('HEAD is now at 1a2b3c4 Scale a recipe')).toBeNull()
  })
})

describe("a project's main branch", () => {
  const config = parseConfig(JSON.stringify({
    port: 4747, githubEverySeconds: 60, workspaceFolders: ['/work'], repositories: [{ name: APP, project: 'Example' }],
    roster: [{ name: 'Mara', role: 'Planner', plans: true }, { name: 'Grace', role: 'Coder', project: 'Example' }],
  }))
  it.each([
    ['passed', rollup('SUCCESS', [check(12)]), at(13)],
    ['failed', rollup('FAILURE', [check(12)]), at(13)],
    ['pending', rollup('PENDING', [check(12, 12, { completedAt: null })]), at(12)],
    ['none', null, null],
  ])('%s', async (state, main, when) => {
    const hub = new Hub(config)
    await hub.refreshPulls(async () => read(answer([check(13)], { main })))
    const project = hub.tree().children.find((n: TreeNode) => n.name === 'Example')!
    expect(project.holds.mains).toMatchObject([{ repository: APP, name: 'main', checks: { state, at: when } }])
  })

  it('makes a node of a project with nobody in it only when it is red', async () => {
    const hub = new Hub({ ...config, roster: config.roster.slice(0, 1) })
    const names = async (main: object) => {
      const pulls = read(answer([check(13)], { main }))
      await hub.refreshPulls(async () => ({ ...pulls, open: [] }))
      return hub.tree().children.map((n: TreeNode) => n.name)
    }
    expect(await names(rollup('SUCCESS', [check(12)]))).toEqual([])
    expect(await names(rollup('FAILURE', [check(12)]))).toEqual(['Example'])
  })
})
