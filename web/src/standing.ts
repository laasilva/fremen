import type { NeedsFirst, OpenPull } from '../../server/events.ts'
import { duration } from './ago.ts'

/** Where a pull request stands, in GitHub's terms and the reader's line. Never "ready". */
export function standing({ draft, read, changedSinceRead }: OpenPull): string {
  const place = draft ? 'Draft' : 'Out of draft'
  if (!read) return draft ? 'Draft · no read yet' : 'Out of draft · no Read line'
  const word = read.verdict === 'changes asked' ? 'changes asked by' : 'read by'
  return `${place} · ${word} ${read.by}${read.commit ? ` at ${read.commit}` : ''}${changedSinceRead ? ' · changed since' : ''}`
}

/** The checks always come with when they ran: a green one can be weeks old. A row passes `roughly`. */
export function checks({ checks: { state, at, dated } }: OpenPull, now: number, long = duration): string {
  const ago = (iso: string, now: number) => `${long(iso, now)} ago`
  if (state === 'none') return 'No checks'
  if (state === 'pending') {
    if (!at) return 'Checks pending, no date recorded'
    return dated === 'check'
      ? `Checks pending for ${long(at, now)}`
      : `Checks pending, last commit ${ago(at, now)}`
  }
  const word = state === 'passed' ? 'Checks passed' : 'Checks failed'
  return at ? `${word} ${ago(at, now)}` : `${word}, no date recorded`
}

/** What the checks ran on, beside the base branch as it is now. */
export function testedOn({ tested }: OpenPull, now: number): string {
  if (!tested) return ''
  const { base, old } = tested
  if (tested.by === 'nothing') return ` No check here tests it together with ${base}.`
  if (tested.by === 'log') return old ? ` The run's log says they tested an older ${base === 'its base' ? 'base' : base}.` : ` The run's log says they tested ${base} as it is now.`
  const times = ` They started ${duration(tested.startedAt, now)} ago, and ${base} last moved ${duration(tested.movedAt, now)} ago.`
  return old ? times : `${times} Fremen knows these two times only, not what the checks tested.`
}

export const shortName = (p: { repository: string; number: number }) =>
  `${p.repository.split('/')[1]}#${p.number}`

/** As its own repository writes it, "#41", and one of another with its name, "orchard-api#70". */
const nameIn = ({ repository }: OpenPull, name: string) =>
  name.toLowerCase().startsWith(`${repository.toLowerCase()}#`) ? `#${name.split('#')[1]}` : name.split('/').at(-1)!

/** Whether it can be merged now, in one sentence of the owner's list. */
export function canBeMerged(pull: OpenPull): string {
  const { stands } = pull
  if (stands.can === 'now') return 'Can be merged'
  if (stands.can === 'after') return `After ${stands.after.map((n) => nameIn(pull, n.name)).join(' and ')}`
  if (stands.can === 'not hers') return `Not yet: ${stands.why}`
  if (stands.can === 'not known') return "Can't tell what it needs first"
  return `Not yet: waits for ${stands.waits.map((w) => `${nameIn(pull, w.name)}, ${w.why}`).join(', and ')}`
}

const SAYS: Record<NeedsFirst['from'], (name: string) => string> = {
  base: (name) => `Its base is ${name}'s branch`,
  line: (name) => `Its description has the line "Needs first:" with ${name}`,
  words: (name) => `Its description says it needs ${name} first`,
}

/** What that comes from. */
export function whyMerged(pull: OpenPull): string {
  const { stands, needsFirst } = pull
  const all = (needs: NeedsFirst[]) =>
    needs.map((n) => `${SAYS[n.from](nameIn(pull, n.name))}, and ${nameIn(pull, n.name)} is open.`).join(' ')
  if (stands.can === 'after') return all(stands.after)
  if (stands.can === 'not yet') return all(stands.waits)
  if (stands.can === 'not known')
    return `Its description ${stands.from === 'line' ? 'has a line "Needs first:"' : 'says it needs something first'} that the hub can't read as pull requests. Read it on GitHub before merging.`
  if (stands.can === 'not hers')
    return 'It is yours when it is out of draft and read, with no conflict, no check failed or pending, and none from before its base moved.'
  const named = needsFirst.map((n) => nameIn(pull, n.name)).join(', ')
  return `Out of draft, read, ${pull.checks.state === 'none' ? 'no checks' : 'checks passed'}, no conflict, and nothing it needs is open${named && ` where the hub looks: ${named}`}.`
}

export const sizeOf = ({ size }: OpenPull) =>
  `+${size.added} \u2212${size.removed} in ${size.files} ${size.files === 1 ? 'file' : 'files'}`
