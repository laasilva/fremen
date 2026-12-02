import type { OpenPull } from '../../server/events.ts'
import { ago } from './ago.ts'

/** Where a pull request stands, in GitHub's terms and the reader's line. Never "ready". */
export function standing({ draft, read }: OpenPull): string {
  const place = draft ? 'Draft' : 'Out of draft'
  if (!read) return draft ? 'Draft · no read yet' : 'Out of draft · no Read line'
  if (read.verdict === 'changes asked') return `${place} · changes asked by ${read.by}`
  return `${place} · read by ${read.by}`
}

/** The checks always come with when they ran: a green one can be weeks old. */
export function checks({ checks: { state, ranAt } }: OpenPull, now: number): string {
  if (state === 'none') return 'No checks'
  if (state === 'running') return 'Checks running'
  const word = state === 'passed' ? 'Checks passed' : 'Checks failed'
  return ranAt ? `${word} ${ago(ranAt, now)}` : `${word}, no date recorded`
}

export const shortName = (p: { repository: string; number: number }) =>
  `${p.repository.split('/')[1]}#${p.number}`
