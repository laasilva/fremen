import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** What Claude Code's own session file adds. Undocumented, so it can change with an update. */
export type Recorded = {
  sessionId: string
  statusSince: number | null
  desktopId: string | null
  processStart: string | null
}

export const claudeFolder = () => process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')

/**
 * Reads `sessions/<pid>.json` and nothing else. The folder also holds `.key` files, which the hub
 * never opens, so it doesn't list the folder. Returns null when there is nothing usable to read.
 */
export async function readRecorded(folder: string, pid: number): Promise<Recorded | null> {
  try {
    const raw = JSON.parse(await readFile(join(folder, 'sessions', `${pid}.json`), 'utf8'))
    if (typeof raw?.sessionId !== 'string') return null
    return {
      sessionId: raw.sessionId,
      statusSince: typeof raw.statusUpdatedAt === 'number' ? raw.statusUpdatedAt : null,
      desktopId: typeof raw.hostSessionId === 'string' ? raw.hostSessionId : null,
      processStart: typeof raw.procStart === 'string' ? raw.procStart : null,
    }
  } catch {
    return null
  }
}
