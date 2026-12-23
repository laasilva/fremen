import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'

const example = readFileSync(new URL('../fremen.config.example.json', import.meta.url), 'utf8')
const changed = (change: object) => JSON.stringify({ ...JSON.parse(example), ...change })

describe('the configuration', () => {
  it('accepts the committed example, and reads ~ as the home folder', () => {
    const config = parseConfig(example, '/home/ada')
    expect(config.workspaceFolders).toEqual(['/home/ada/work/example'])
    expect(config.roster.map((a) => [a.name, a.project, a.plans])).toEqual([
      ['Ada', null, true],
      ['Grace', 'Example', false],
      ['Edsger', null, false],
    ])
  })

  it('takes a repository with its project, or as plain text with none', () => {
    const repositories = [{ name: 'a/b', project: 'Example' }, { name: 'c/d' }, 'e/f']
    expect(parseConfig(changed({ repositories })).repositories).toEqual([
      { name: 'a/b', project: 'Example', releases: null, byHand: null },
      { name: 'c/d', project: null, releases: null, byHand: null },
      { name: 'e/f', project: null, releases: null, byHand: null },
    ])
  })

  it('takes the release that a title\'s first word cuts, for a repository that has them', () => {
    const releases = { fix: 'patch', update: 'minor', feature: 'major' }
    expect(parseConfig(changed({ repositories: [{ name: 'a/b', releases }] })).repositories[0]!.releases).toEqual(releases)
  })

  it.each([['releases', 'releases'], [{ tags: 'v*' }, { tags: 'v*' }]])('takes how a repository released by hand marks a release: %j', (byHand, read) => {
    expect(parseConfig(changed({ repositories: [{ name: 'a/b', byHand }] })).repositories[0]!.byHand).toEqual(read)
  })

  it.each([['tags'], [{ tags: '' }], [{ tags: 'v "1"' }], [{}], [null], [true]])('refuses %j as byHand', (byHand) => {
    expect(() => parseConfig(changed({ repositories: [{ name: 'a/b', byHand }] }))).toThrow('"byHand" of the repository "a/b"')
  })

  it('refuses a repository both released by a merge and by hand', () => {
    const repositories = [{ name: 'a/b', releases: { fix: 'patch' }, byHand: 'releases' }]
    expect(() => parseConfig(changed({ repositories }))).toThrow('has "releases", where a merge is the release, and "byHand"')
  })

  it('has in the example a price for each current model', () => {
    const { models } = parseConfig(example).prices!
    for (const model of ['fable-5-2', 'opus-5-6', 'opus-5-5', 'sonnet-5-6', 'sonnet-5-5', 'haiku-5-5']) expect(models).toHaveProperty(`claude-${model}`)
  })

  it('takes who reads an agent\'s work, and nobody when it is left out', () => {
    expect(parseConfig(example).roster.map((a) => a.readers)).toEqual([[], ['Edsger'], []])
  })

  it.each([
    ['no list', 'Ada', 'must be a list of names'],
    ['somebody who is not in the roster', ['Alan'], 'has "Alan", who must be another agent'],
    ['the agent itself', ['Grace'], 'has "Grace", who must be another agent'],
  ])('refuses %s as readers', (_, readers, why) => {
    const roster = [{ name: 'Ada', role: 'Planner', plans: true }, { name: 'Grace', role: 'Coder', readers }]
    expect(() => parseConfig(changed({ roster }))).toThrow(why)
  })

  it.each([[{ fix: 'small' }], [{ 'fix:': 'patch' }], [{}], ['patch'], [['patch']], [null]])('refuses %j as releases', (releases) => {
    expect(() => parseConfig(changed({ repositories: [{ name: 'a/b', releases }] }))).toThrow('"releases" of the repository "a/b"')
  })

  it.each([
    ['not JSON', '{', "isn't valid JSON"],
    ['no port', changed({ port: undefined }), '"port"'],
    ['no folder', changed({ workspaceFolders: [] }), '"workspaceFolders"'],
    ['a relative folder', changed({ workspaceFolders: ['work'] }), 'must start with / or ~/'],
    ['a repository without its owner', changed({ repositories: ['app'] }), 'owner/name'],
    [
      'a repository object without a name',
      changed({ repositories: [{ project: 'Example' }] }),
      'owner/name',
    ],
    [
      'a project that is not a name',
      changed({ repositories: [{ name: 'a/b', project: 3 }] }),
      'must be a project',
    ],
    [
      'a project that is not a name in the roster',
      changed({ roster: [{ name: 'Ada', role: 'Planner', project: 3, plans: true }] }),
      "project\" of the agent",
    ],
    ['prices with no date', changed({ prices: { models: {} } }), '"date"'],
    [
      'a price with a part missing',
      changed({ prices: { date: '2030-01-01', models: { a: { input: 1 } } } }),
      'needs "write5m"',
    ],
    ['an agent without a role', changed({ roster: [{ name: 'Ada', project: 'X' }] }), '"role"'],
    [
      'two agents with one name',
      changed({ roster: [1, 2].map(() => ({ name: 'Ada', role: 'Coder', project: 'X' })) }),
      'same name',
    ],
    [
      'nobody who plans',
      changed({ roster: [{ name: 'Ada', role: 'Planner', project: 'X' }] }),
      'exactly one agent',
    ],
  ])('says what is wrong: %s', (_, text, message) => {
    expect(() => parseConfig(text)).toThrow(message)
  })

  it('missing, stops the hub with one sentence saying what to create', () => {
    const empty = mkdtempSync(join(tmpdir(), 'fremen-'))
    try {
      const main = fileURLToPath(new URL('./main.ts', import.meta.url))
      const run = spawnSync(process.execPath, [main], { cwd: empty, encoding: 'utf8' })
      expect(run.status).toBe(1)
      expect(run.stdout).toBe('')
      expect(run.stderr.trim()).toBe(
        'Fremen needs a configuration: create fremen.config.json in this folder by copying fremen.config.example.json and changing its values.',
      )
    } finally {
      rmSync(empty, { recursive: true })
    }
  })
})

describe('the names that a message calls the owner by', () => {
  const owner = (change: object) =>
    parseConfig(JSON.stringify({ port: 4747, workspaceFolders: ['/work'], repositories: [], roster: [{ name: 'Ada', role: 'Planner', plans: true }], ...change })).owner

  it('are "the owner" when the configuration has none, or its own list', () => {
    expect(owner({})).toEqual(['the owner'])
    expect(owner({ owner: ['the owner', 'Edsger'] })).toEqual(['the owner', 'Edsger'])
    expect(() => owner({ owner: [3] })).toThrow('every entry of "owner"')
  })
})
