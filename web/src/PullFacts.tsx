import type { ReactNode } from 'react'
import type { OpenPull } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Fact } from './IssueFacts.tsx'
import { Trouble } from './Panel.tsx'
import { canBeMerged, checks, shortName, sizeOf, testedOn, whyMerged } from './standing.ts'

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The reader's word, and what is known of the commits since. */
function readOf({ read, changedSinceRead }: OpenPull, now: number): [words: string, from?: string] {
  if (!read) return ['No Read line']
  const by = `${read.verdict === 'changes asked' ? 'Changes asked by' : 'By'} ${read.by}`
  if (read.commit)
    return [`${by} at ${read.commit}`, `${changedSinceRead ? 'Changed since' : 'Its last commit'}. Written ${ago(read.at, now)}.`]
  return [`${by} ${ago(read.at, now)}`, `It names no commit. The last one is ${changedSinceRead ? 'newer' : 'older'}.`]
}

/** What is recorded of one pull request, and under a line where it comes from. */
export function PullFacts({ pull, now }: { pull: OpenPull; now: number }) {
  const ran = capital(checks(pull, now).replace(/^Checks /, ''))
  const [read, since] = readOf(pull, now)
  const lines: [name: string, value: ReactNode, from?: string | undefined][] = [
    ['Can merge', canBeMerged(pull), whyMerged(pull)],
    ['Size', sizeOf(pull)],
    ['Out of draft', pull.outOfDraftAt ? ago(pull.outOfDraftAt, now) : 'No, it is a draft'],
    ['Checks', pull.checks.state === 'failed' ? <Trouble>{ran}</Trouble> : ran, pull.checks.state === 'none' ? undefined : `At its last commit.${testedOn(pull, now)}`],
  ]
  if (pull.conflicts !== false) lines.push(['Conflicts', pull.conflicts ? <Trouble>Yes</Trouble> : 'Not known yet'])
  lines.push(['Read', read, since])
  if (pull.release) {
    const { word, cuts } = pull.release
    const starts = word ? `Its title starts with "${word}"` : 'Its title starts with no word'
    lines.push(['Release', cuts ? `A ${cuts} release` : 'None', `${starts}${cuts ? '' : ', which cuts none'}.`])
  }
  lines.push(['Opened', ago(pull.openedAt, now)])
  return (
    <>
      <h3 className="fr-item-title">{pull.title}</h3>
      <p className="fr-mono fr-dim">
        {shortName(pull)} · a pull request · {pull.agent ?? 'no author named'}
      </p>
      <dl className="fr-facts">
        {lines.map(([name, value, from]) => (
          <Fact key={name} name={name} from={from}>
            {value}
          </Fact>
        ))}
      </dl>
      <a className="fr-key" href={pull.url} target="_blank" rel="noreferrer">
        Open on GitHub
      </a>
    </>
  )
}
