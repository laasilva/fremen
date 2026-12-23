import { realpathSync } from 'node:fs'
import { basename, isAbsolute, relative } from 'node:path'
import type { Status } from '../events.ts'
import { parseSessions } from './command.ts'
import type { ProcessCheck } from './process.ts'
import type { Recorded } from './registry.ts'

export type OpenSession = {
  id: string
  pid: number
  name: string | null
  folder: string
  status: string | null
  waitingFor: string | null
  statusSince: number | null
  startedAt: number | null
  desktopId: string | null
}

export type Readers = {
  list: () => Promise<string>
  recorded: (pid: number) => Promise<Recorded | null>
  check: (pid: number, recordedStart: string | null) => Promise<ProcessCheck>
}

/** Only what is known to be recorded gets a word of its own; any other status is just "open". */
export const statusOf = ({ status }: OpenSession): Status =>
  status === 'busy' || status === 'waiting' || status === 'idle' ? status : 'open'

/** Names repeat, so an agent can have several sessions. The busiest one speaks for it. */
const RANK: Status[] = ['busy', 'waiting', 'open', 'idle']
export const busiest = (a: OpenSession, b: OpenSession) =>
  RANK.indexOf(statusOf(a)) - RANK.indexOf(statusOf(b)) || a.id.localeCompare(b.id)

/** A folder as configured, and as the system names it once links are followed. */
export function bothNames(folder: string): string[] {
  try {
    return [...new Set([folder, realpathSync(folder)])]
  } catch {
    return [folder]
  }
}

export function isInside(folder: string, path: string): boolean {
  const way = relative(folder, path)
  return way === '' || (way !== '..' && !way.startsWith('../') && !isAbsolute(way))
}

/** From the workspace folder down, so that no full path reaches the page. Outside of them it is nothing. */
export function shownFolder(path: string, folders: string[]): string | null {
  const inside = folders.filter((f) => isInside(f, path)).toSorted((a, b) => b.length - a.length)[0]
  if (inside === undefined) return null
  return relative(inside, path) || basename(inside)
}

/** The open sessions whose folder is inside a workspace folder. The rest are dropped here, first. */
export async function readSessions(folders: string[], readers: Readers): Promise<OpenSession[]> {
  const shown = parseSessions(await readers.list()).filter((s) =>
    folders.some((f) => isInside(f, s.cwd)),
  )
  const read = await Promise.all(
    shown.map(async (s): Promise<OpenSession[]> => {
      const file = await readers.recorded(s.pid)
      // A file left by an earlier process with this id says nothing about this session.
      const own = file?.sessionId === s.sessionId ? file : null
      if (own && (await readers.check(s.pid, own.processStart)) === 'other') return []
      return [
        {
          id: s.sessionId,
          pid: s.pid,
          name: s.name,
          folder: s.cwd,
          status: s.status,
          waitingFor: s.waitingFor,
          statusSince: own?.statusSince ?? null,
          startedAt: s.startedAt,
          desktopId: own?.desktopId ?? null,
        },
      ]
    }),
  )
  return read.flat()
}
