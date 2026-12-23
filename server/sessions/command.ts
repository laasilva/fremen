import { execFile } from 'node:child_process'

/** One open session, as `claude agents --json` prints it. Only what the hub uses is kept. */
export type ListedSession = {
  pid: number
  sessionId: string
  name: string | null
  cwd: string
  status: string | null
  /** What a `waiting` one is blocked on, in Claude Code's own words. */
  waitingFor: string | null
  startedAt: number | null
}

/** The documented way to list the sessions open on this machine. */
export function listSessions(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('claude', ['agents', '--json'], { timeout: 10_000 }, (error, stdout) => {
      if (!error) return resolve(stdout)
      // The command's own output can hold private text, so only the kind of failure is passed on.
      if (error.code === 'ENOENT') reject(new Error('The claude command was not found.'))
      else if (error.killed) reject(new Error('claude agents --json took more than 10 seconds.'))
      else reject(new Error('claude agents --json failed.'))
    })
  })
}

export function parseSessions(json: string): ListedSession[] {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    raw = null
  }
  if (!Array.isArray(raw)) throw new Error("claude agents --json didn't print a list.")
  return raw.flatMap((s: Record<string, unknown> | null): ListedSession[] => {
    if (typeof s?.pid !== 'number' || typeof s.sessionId !== 'string' || typeof s.cwd !== 'string')
      return []
    return [
      {
        pid: s.pid,
        sessionId: s.sessionId,
        cwd: s.cwd,
        name: typeof s.name === 'string' ? s.name : null,
        status: typeof s.status === 'string' ? s.status : null,
        waitingFor: typeof s.waitingFor === 'string' ? s.waitingFor : null,
        startedAt: typeof s.startedAt === 'number' ? s.startedAt : null,
      },
    ]
  })
}
