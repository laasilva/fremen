import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import type { Release } from './events.ts'

export const CONFIG_FILE = 'fremen.config.json'

/**
 * `project` is null for an agent who works across every project, and for the planner. `readers` are the
 * agents who read its pull requests.
 */
export type Agent = { name: string; role: string; project: string | null; plans: boolean; readers?: string[] }

/**
 * `project` is null when the configuration doesn't tie the repository to one. `releases` is the release
 * that a title's first word cuts, by that word, or null where titles choose none. `byHand` is how a release
 * is marked where a merge releases nothing by itself, and null everywhere else.
 */
export type Repository = {
  name: string
  project: string | null
  releases?: Record<string, Release> | null
  byHand?: ByHand | null
}

/** GitHub's own releases, or the tags of a pattern, as `v*`. */
export type ByHand = 'releases' | { tags: string }

/** US dollars for a million tokens. `write5m` and `write1h` write the cache, and `read` reads it. */
export type Price = { input: number; write5m: number; write1h: number; read: number; output: number }

/** `date` is when the prices were read off the list, and shows beside every estimate. */
export type Prices = { date: string; models: Record<string, Price> }

export type Config = {
  port: number
  workspaceFolders: string[]
  repositories: Repository[]
  githubEverySeconds: number
  roster: Agent[]
  /** The names that a message calls the owner by. */
  owner: string[]
  prices: Prices | null
}

/** A problem the person starting the hub can fix. Its message is one sentence, shown as it is. */
export class ConfigError extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

function fail(what: string): never {
  throw new ConfigError(`${CONFIG_FILE}: ${what}.`)
}

function list(raw: Record<string, unknown>, key: string): unknown[] {
  const value = raw[key]
  if (!Array.isArray(value)) fail(`"${key}" is missing or isn't a list`)
  return value
}

function folder(value: unknown, home: string): string {
  if (!isText(value)) fail('every entry of "workspaceFolders" must be a folder path')
  const path = value === '~' ? home : value.startsWith('~/') ? join(home, value.slice(2)) : value
  if (!isAbsolute(path)) fail(`the workspace folder "${value}" must start with / or ~/`)
  return resolve(path)
}

const RELEASES: unknown[] = ['patch', 'minor', 'major'] satisfies Release[]

function releasesOf(raw: unknown, repository: string): Record<string, Release> | null {
  if (raw === undefined) return null
  if (!isRecord(raw) || Object.keys(raw).length === 0 || !Object.entries(raw).every(([word, cuts]) => /^\w+$/.test(word) && RELEASES.includes(cuts)))
    fail(`the "releases" of the repository "${repository}" must give a title's first word its release, as { "fix": "patch" }: patch, minor or major`)
  return raw as Record<string, Release>
}

function byHandOf(raw: unknown, repository: string): ByHand | null {
  if (raw === undefined) return null
  if (raw === 'releases') return raw
  if (!isRecord(raw) || !isText(raw.tags) || /[\s"\\]/.test(raw.tags))
    fail(`the "byHand" of the repository "${repository}" must be "releases", or the tags that mark one, as { "tags": "v*" }`)
  return { tags: raw.tags }
}

const KINDS = ['input', 'write5m', 'write1h', 'read', 'output'] as const

function pricesOf(raw: unknown): Prices | null {
  if (raw === undefined) return null
  if (!isRecord(raw) || !isText(raw.date) || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date))
    fail('"prices" must have a "date", as 2030-01-31, and "models"')
  if (!isRecord(raw.models)) fail('"prices" must have "models"')
  const models = Object.entries(raw.models).map(([model, p]): [string, Price] => {
    const price = isRecord(p) ? p : {}
    for (const kind of KINDS)
      if (typeof price[kind] !== 'number' || !(price[kind] >= 0))
        fail(`the price of "${model}" needs "${kind}", in US dollars for a million tokens`)
    return [model, price as Price]
  })
  return { date: raw.date, models: Object.fromEntries(models) }
}

export function parseConfig(text: string, home = homedir()): Config {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    fail("the file isn't valid JSON")
  }
  if (!isRecord(raw)) fail('the file must hold one JSON object')

  const port = raw.port
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1024 || port > 65535)
    fail('"port" must be a whole number from 1024 to 65535')

  const folders = list(raw, 'workspaceFolders')
  if (folders.length === 0) fail('"workspaceFolders" must name at least one folder')

  const repositories = list(raw, 'repositories').map((r): Repository => {
    const { name, project = null, releases, byHand }: Record<string, unknown> = isRecord(r) ? r : { name: r }
    if (!isText(name) || !/^[\w.-]+\/[\w.-]+$/.test(name))
      fail('every entry of "repositories" must be owner/name, or an object with that as its "name"')
    if (project !== null && !isText(project))
      fail(`the "project" of the repository "${name}" must be a project's name`)
    const cuts = releasesOf(releases, name)
    const marked = byHandOf(byHand, name)
    if (cuts && marked)
      fail(`the repository "${name}" has "releases", where a merge is the release, and "byHand", where it isn't`)
    return { name, project, releases: cuts, byHand: marked }
  })

  const every = raw.githubEverySeconds ?? 120
  if (typeof every !== 'number' || !Number.isInteger(every) || every < 60)
    fail('"githubEverySeconds" must be a whole number, 60 or more')

  const roster = list(raw, 'roster').map((a): Agent => {
    if (!isRecord(a) || !isText(a.name) || !isText(a.role))
      fail('every agent in "roster" needs a "name" and a "role"')
    const { project = null } = a
    if (project !== null && !isText(project))
      fail(`the "project" of the agent "${a.name}" must be a project's name, or left out`)
    if (a.plans !== undefined && typeof a.plans !== 'boolean')
      fail(`"plans" of the agent "${a.name}" must be true or false`)
    const { readers = [] } = a
    if (!Array.isArray(readers) || !readers.every(isText)) fail(`"readers" of the agent "${a.name}" must be a list of names`)
    return { name: a.name, role: a.role, project, plans: a.plans === true, readers }
  })
  if (new Set(roster.map((a) => a.name)).size !== roster.length)
    fail('two agents in "roster" have the same name')
  for (const { name, readers = [] } of roster)
    for (const reader of readers)
      if (reader === name || !roster.some((a) => a.name === reader))
        fail(`"readers" of the agent "${name}" has "${reader}", who must be another agent in "roster"`)
  if (roster.filter((a) => a.plans).length !== 1)
    fail('exactly one agent in "roster" must have "plans": true')

  const owner = raw.owner === undefined ? ['the owner'] : list(raw, 'owner')
  if (!owner.every(isText)) fail('every entry of "owner" must be a name')

  return {
    owner,
    prices: pricesOf(raw.prices),
    port,
    workspaceFolders: folders.map((f) => folder(f, home)),
    repositories,
    githubEverySeconds: every,
    roster,
  }
}

export function loadConfig(directory: string): Config {
  let text: string
  try {
    text = readFileSync(join(directory, CONFIG_FILE), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new ConfigError(
        `Fremen needs a configuration: create ${CONFIG_FILE} in this folder by copying fremen.config.example.json and changing its values.`,
      )
    throw new ConfigError(`${CONFIG_FILE} is there but can't be read.`)
  }
  return parseConfig(text)
}
