import { realpathSync } from 'node:fs'
import { basename, isAbsolute, relative } from 'node:path'
import { parseSessions } from './command.ts'
import type { ProcessCheck } from './process.ts'
import type { Recorded } from './registry.ts'

export type OpenSession = {
  id: string
  pid: number
  name: string | null
  folder: string
  status: string | null
  statusSince: number | null
  startedAt: number | null
  desktopId: string | null
}

export type Readers = {
  list: () => Promise<string>
  recorded: (pid: number) => Promise<Recorded | null>
  check: (pid: number, recordedStart: string | null) => Promise<ProcessCheck>
}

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

export type ReadSessions = {
  /** Those whose folder is inside a workspace folder. */
  sessions: OpenSession[]
  /** The roster's names with a session outside of the folders and none inside. Nothing else of it is kept. */
  elsewhere: string[]
}

/**
 * The open sessions. One outside of the workspace folders can be another person's, so it is dropped here,
 * first: its file and its record are never opened, and a name the roster doesn't have goes no further.
 */
export async function readSessions(folders: string[], names: Set<string>, readers: Readers): Promise<ReadSessions> {
  const listed = parseSessions(await readers.list())
  const shown = listed.filter((s) => folders.some((f) => isInside(f, s.cwd)))
  const inside = new Set(shown.map((s) => s.name))
  const outside = listed.flatMap((s) => (s.name !== null && names.has(s.name) && !inside.has(s.name) ? s.name : []))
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
          statusSince: own?.statusSince ?? null,
          startedAt: s.startedAt,
          desktopId: own?.desktopId ?? null,
        },
      ]
    }),
  )
  return { sessions: read.flat(), elsewhere: [...new Set(outside)] }
}
