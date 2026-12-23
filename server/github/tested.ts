import { execFile } from 'node:child_process'
import type { OpenPull } from '../events.ts'
import { canMerge } from '../needs.ts'
import type { Pulls } from './pulls.ts'

/** What GitHub says of a check, as far as it tells what the check ran on. */
export type RawCheck = {
  databaseId?: number
  conclusion?: string | null
  startedAt?: string | null
  completedAt?: string | null
  /** A status has this one, and no run. */
  createdAt?: string | null
  checkSuite?: { workflowRun: { event: string; createdAt: string } | null } | null
}

/** The newest commit of a branch. */
export type Tip = { oid?: string; committedDate?: string }

/** One whose times look right, and where the proof is: the jobs that could say it, the shortest first. */
export type ToProve = { url: string; repository: string; jobs: number[]; tip: string }

/** The runs that test a pull request merged into its base. A run for a push tests its branch alone. */
const merging = (checks: RawCheck[]) => checks.filter((c) => c.checkSuite?.workflowRun?.event === 'pull_request')

/**
 * Whether the checks began before the base got its newest commit. A run's own start is when it was made:
 * a job of it that is run again starts later and still tests the old base. The earliest counts, since each
 * has to have run since. A check that is of no such run, a secret scanner say, reads the branch alone: it says
 * the same before and after the base moved, so its time holds nothing back.
 */
export function testedOf(checks: RawCheck[], base: string, tip: Tip | undefined): OpenPull['tested'] {
  const runs = merging(checks)
  if (runs.length === 0) return checks.length > 0 ? { base, old: false, by: 'nothing' } : null
  const startedAt = runs.map((c) => c.checkSuite!.workflowRun!.createdAt).toSorted((a, b) => Date.parse(a) - Date.parse(b))[0]
  const movedAt = tip?.committedDate
  if (!startedAt || !movedAt) return null
  return { base, startedAt, movedAt, old: Date.parse(startedAt) < Date.parse(movedAt), by: 'times' }
}

/** How many of a run's jobs are looked at for the line. One that takes no code has none. */
const JOBS = 3
const took = (c: RawCheck) => Date.parse(c.completedAt ?? '') - Date.parse(c.startedAt ?? '')
export const jobsOf = (checks: RawCheck[]): number[] =>
  merging(checks)
    .filter((c) => c.databaseId !== undefined && c.conclusion === 'SUCCESS')
    .toSorted((a, b) => took(a) - took(b))
    .slice(0, JOBS)
    .map((c) => c.databaseId!)

const LINE = /HEAD is now at [0-9a-f]+ Merge [0-9a-f]{40} into ([0-9a-f]{40})\b/

/** The commit of the base that a job's log says it was merged into. Nothing else of the log is kept. */
export const intoOf = (log: string): string | null => LINE.exec(log)?.[1] ?? null

/** One job's log, through the `gh` sign-in. Any failure is no answer: what gh prints can hold private text. */
export function readLog(repository: string, job: number): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      'gh',
      ['api', `repos/${repository}/actions/jobs/${job}/logs`],
      { timeout: 30_000, maxBuffer: 50_000_000 },
      (error, stdout) => resolve(error ? '' : stdout),
    )
  })
}

/**
 * Right after a base moved, a new run can still test the old merge, and no time shows it. The proof is a line
 * of the run's log, so that is read, once for each run, and only where the owner would be told to merge.
 */
export class Proofs {
  readonly #into = new Map<string, Promise<string | null>>()
  readonly #read: (repository: string, job: number) => Promise<string>

  constructor(read: (repository: string, job: number) => Promise<string>) {
    this.#read = read
  }

  async check(pulls: Pulls): Promise<Pulls> {
    const asked = new Map((pulls.toProve ?? []).map((a) => [a.url, a]))
    const open = await Promise.all(
      pulls.open.map(async (pull) => {
        const ask = asked.get(pull.url)
        if (!ask || !pull.tested || pull.tested.by === 'nothing' || !canMerge(pull)) return pull
        const into = await this.#intoOf(ask)
        return into === null ? pull : { ...pull, tested: { ...pull.tested, old: into !== ask.tip, by: 'log' as const } }
      }),
    )
    return { ...pulls, open }
  }

  #intoOf({ repository, jobs }: ToProve): Promise<string | null> {
    const key = jobs.join()
    const known = this.#into.get(key)
    if (known) return known
    const found = (async () => {
      for (const job of jobs) {
        const into = intoOf(await this.#read(repository, job))
        if (into) return into
      }
      return null
    })()
    this.#into.set(key, found)
    return found
  }
}
