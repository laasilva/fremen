import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export const CONFIG_FILE = 'fremen.config.json'

/** `project` is null for an agent who works across every project, and for the planner. */
export type Agent = { name: string; role: string; project: string | null; plans: boolean }

/** `project` is null when the configuration doesn't tie the repository to one. */
export type Repository = { name: string; project: string | null }

export type Config = {
  port: number
  workspaceFolders: string[]
  repositories: Repository[]
  githubEverySeconds: number
  roster: Agent[]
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
    const { name, project = null } = isRecord(r) ? r : { name: r }
    if (!isText(name) || !/^[\w.-]+\/[\w.-]+$/.test(name))
      fail('every entry of "repositories" must be owner/name, or an object with that as its "name"')
    if (project !== null && !isText(project))
      fail(`the "project" of the repository "${name}" must be a project's name`)
    return { name, project }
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
    return { name: a.name, role: a.role, project, plans: a.plans === true }
  })
  if (new Set(roster.map((a) => a.name)).size !== roster.length)
    fail('two agents in "roster" have the same name')
  if (roster.filter((a) => a.plans).length !== 1)
    fail('exactly one agent in "roster" must have "plans": true')

  return {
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
