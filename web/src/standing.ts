import type { OpenPull } from '../../server/events.ts'
import { ago, duration } from './ago.ts'

/** Where a pull request stands, in GitHub's terms and the reader's line. Never "ready". */
export function standing({ draft, read, changedSinceRead }: OpenPull): string {
  const place = draft ? 'Draft' : 'Out of draft'
  if (!read) return draft ? 'Draft · no read yet' : 'Out of draft · no Read line'
  const word = read.verdict === 'changes asked' ? 'changes asked by' : 'read by'
  return `${place} · ${word} ${read.by}${read.commit ? ` at ${read.commit}` : ''}${changedSinceRead ? ' · changed since' : ''}`
}

/** The checks always come with when they ran: a green one can be weeks old. */
export function checks({ checks: { state, at, dated } }: OpenPull, now: number): string {
  if (state === 'none') return 'No checks'
  if (state === 'pending') {
    if (!at) return 'Checks pending, no date recorded'
    return dated === 'check'
      ? `Checks pending for ${duration(at, now)}`
      : `Checks pending, last commit ${ago(at, now)}`
  }
  const word = state === 'passed' ? 'Checks passed' : 'Checks failed'
  return at ? `${word} ${ago(at, now)}` : `${word}, no date recorded`
}

export const shortName = (p: { repository: string; number: number }) =>
  `${p.repository.split('/')[1]}#${p.number}`
