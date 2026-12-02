import { readFile } from 'node:fs/promises'

export type ProcessCheck = 'same' | 'other' | 'unknown'

/**
 * Whether a process is still the one a session recorded: an id is reused after its process ends.
 * Linux gives the start time in /proc. Elsewhere the recorded format isn't known yet (issue #8),
 * so the answer is "unknown", and the session stays as `claude agents --json` listed it.
 */
export async function checkProcess(
  pid: number,
  recordedStart: string | null,
  platform: string = process.platform,
): Promise<ProcessCheck> {
  if (platform !== 'linux' || recordedStart === null) return 'unknown'
  try {
    const stat = await readFile(`/proc/${pid}/stat`, 'utf8')
    return startTime(stat) === recordedStart ? 'same' : 'other'
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'other' : 'unknown'
  }
}

/** Field 22 of /proc/<pid>/stat. Field 2, the name in brackets, can itself hold spaces. */
export const startTime = (stat: string) =>
  stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? null
