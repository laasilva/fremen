import type { ReactNode } from 'react'
import type { ClosedReader, Need, OpenIssue, OpenPull, OwnerIssue, TreeNode } from '../../server/events.ts'
import { ago, roughly } from './ago.ts'
import { Heading } from './Heading.tsx'
import { IssueFacts } from './IssueFacts.tsx'
import { faceOf, itemIn } from './kinds.ts'
import { Out } from './Mark.tsx'
import { closedFor, ReaderFacts, titleOf, waits } from './ReaderFacts.tsx'
import { PullFacts } from './PullFacts.tsx'
import { StoppedFacts } from './StoppedFacts.tsx'
import { answerIn, stopFacts, titleOfStop } from './stops.ts'
import { canBeMerged, shortName, sizeOf } from './standing.ts'
import { usePanel } from './usePanel.ts'

/** Solid amber says it is the owner's turn, and at zero nothing is. It opens "For you", and closes it. */
export const NeedsKey = ({ count, open, press }: { count: number; open: boolean; press: () => void }) => (
  <button type="button" data-needs className={count > 0 ? 'fr-needs' : 'fr-key'} aria-expanded={open} onClick={press}>
    {count > 0 && <span className="diamond">◆</span>} {`Needs you ${count}`}
  </button>
)

type RowProps = {
  item: string
  /** Without an address there is nothing to open on GitHub. */
  of: { title: string; url?: string }
  facts: string
  stands: string
  /** It can't be done now, or it holds nothing up. */
  wait: boolean
  order?: number
  depth?: number
  open: (item: string) => void
  children?: ReactNode
}

/** Every row is the owner's here, so none says so but for its edge. */
const Row = ({ item, of, facts, stands, wait, order, depth, open, children }: RowProps) => (
  <li className={`fr-row you${depth ? ` after-${depth}` : ''}`}>
    {order && <span className="fr-ord">{order}</span>}
    <div>
      <button type="button" className="fr-row-title" data-opens={item} onClick={() => open(item)}>
        {of.title}
      </button>
      <span className="fr-row-facts">{facts}</span>
      <span className={`fr-row-state${wait ? ' wait' : ''}`}>{stands}</span>
      {children}
    </div>
    {of.url && <Out url={of.url} title={of.title} />}
  </li>
)

const cuts = ({ release }: OpenPull) =>
  release ? ` · cuts ${release.cuts ? `a ${release.cuts}` : 'no'} release` : ''

const holdsUp = ({ holdsUp: { length } }: OwnerIssue) =>
  `Holds up ${length === 0 ? 'nothing' : `${length} ${length === 1 ? 'issue' : 'issues'}`}`

type ListProps = { needs: Need[]; now: number; open: (item: string) => void }

function ToMerge({ needs, now, open }: ListProps) {
  const run = needs.flatMap((n) => (n.kind === 'merge' ? n : []))
  if (run.length === 0) return null
  const order = new Map(run.map((n, i) => [n.item, i + 1]))
  const repositories = [...new Set(run.map((n) => n.pull.repository))]
  const free = run.filter((n) => n.pull.stands.can === 'now').length
  return (
    <section>
      <Heading count={`${run.length} · ${free} can go now`}>To merge</Heading>
      {repositories.map((repository) => {
        const rows = run.filter((n) => n.pull.repository === repository)
        const name = repository.split('/').at(-1)
        return [
          <h4 key={repository} className="fr-sub">
            <span>{name}</span> <b>{rows.length}</b>
          </h4>,
          <ol key={`${repository} rows`} className="fr-rows" aria-label={`To merge, ${name}`}>
            {rows.map(({ item, pull, depth }) => (
              <Row
                key={item}
                item={item}
                of={pull}
                facts={[
                  pull.agent ?? 'No author named',
                  `#${pull.number}`,
                  sizeOf(pull),
                  `out of draft ${roughly(pull.outOfDraftAt ?? pull.openedAt, now)}`,
                ].join(' · ')}
                stands={canBeMerged(pull) + cuts(pull)}
                wait={pull.stands.can !== 'now'}
                order={order.get(item)!}
                depth={depth}
                open={open}
              />
            ))}
          </ol>,
        ]
      })}
    </section>
  )
}

const ReaderRow = ({ item, reader, now, open }: { item: string; reader: ClosedReader; now: number; open: ListProps['open'] }) => (
  <Row
    item={item}
    of={{ title: titleOf(reader) }}
    facts={`Reads ${reader.of.map((a) => `${a}'s`).join(' and ')} work · ${closedFor(reader, now)}`}
    stands={waits(reader)}
    wait={false}
    open={open}
  />
)

function Asked({ needs, now, open, kinds, name }: ListProps & { kinds: Need['kind'][]; name: string }) {
  const asked = needs.flatMap((n) => (n.kind !== 'merge' && n.kind !== 'stopped' && kinds.includes(n.kind) ? n : []))
  if (asked.length === 0) return null
  return (
    <section>
      <Heading count={asked.length}>{name}</Heading>
      <ol className="fr-rows" aria-label={name}>
        {asked.map((n) =>
          n.kind === 'open' ? (
            <ReaderRow key={n.item} item={n.item} reader={n.reader} now={now} open={open} />
          ) : (
            <Row
              key={n.item}
              item={n.item}
              of={n.issue}
              facts={`${shortName(n.issue)} · waiting ${roughly(n.issue.openedAt, now)}`}
              stands={holdsUp(n.issue)}
              wait={n.issue.holdsUp.length === 0}
              open={open}
            >
              {n.issue.recommendations.map((line) => (
                <span key={line} className="fr-row-note">
                  {line}
                </span>
              ))}
            </Row>
          ),
        )}
      </ol>
    </section>
  )
}

/** First: an agent does nothing until she answers. There is nothing to open on GitHub. */
function StoppedOnYou({ needs, now, open }: ListProps) {
  const stopped = needs.flatMap((n) => (n.kind === 'stopped' ? n : []))
  if (stopped.length === 0) return null
  return (
    <section>
      <Heading count={stopped.length}>Stopped on you</Heading>
      <ol className="fr-rows" aria-label="Stopped on you">
        {stopped.map((n) => (
          <Row
            key={n.item}
            item={n.item}
            of={{ title: titleOfStop(n.agent, n.stopped) }}
            facts={stopFacts(n, now)}
            stands={answerIn(n.agent)}
            wait={false}
            open={open}
          />
        ))}
      </ol>
    </section>
  )
}

type Props = {
  needs: Need[]
  tree: TreeNode
  issues: OpenIssue[]
  /** When GitHub was last read. */
  readAt: string | null
  now: number
  /** The item whose facts are open in place of the list. */
  item: string | null
  open: (item: string) => void
  /** One step out, as Escape and the browser's back button do. */
  back: () => void
}

/** Everything that waits for the owner, in the order to do it. It shows and links, and changes nothing. */
export function ForYou({ needs, tree, issues, readAt, now, item, open, back }: Props) {
  const { panel, heading, leave, onto } = usePanel('For you', item, back)
  const found = item === null ? null : itemIn(item, needs, tree, issues)
  if (found) {
    const place = needs.findIndex((n) => n.item === item)
    const step = (by: number) => {
      const next = needs.at((place + by) % needs.length)!.item
      onto(next)
      open(next)
    }
    const title =
      'pull' in found ? found.pull.title
      : 'issue' in found ? faceOf(found.issue).title
      : 'stopped' in found ? titleOfStop(found.stopped.agent, found.stopped.stopped)
      : titleOf(found.reader)
    return (
      <aside ref={panel} className="fr-panel" aria-label={title}>
        <div className="fr-between">
          <button type="button" className="fr-key" onClick={back}>
            ‹ For you
          </button>
          <div className="steps">
            <span className="fr-mono fr-dim" role="status">
              {place < 0 ? 'No longer for you' : `${place + 1} of ${needs.length}`}
            </span>
            {place >= 0 && (
              <>
                <button type="button" className="fr-key square" aria-label="Previous" onClick={() => step(-1)}>
                  ‹
                </button>
                <button type="button" className="fr-key square" aria-label="Next" onClick={() => step(1)}>
                  ›
                </button>
              </>
            )}
          </div>
        </div>
        {'pull' in found && <PullFacts pull={found.pull} now={now} />}
        {'issue' in found && <IssueFacts issue={found.issue} now={now} />}
        {'reader' in found && <ReaderFacts reader={found.reader} now={now} />}
        {'stopped' in found && <StoppedFacts need={found.stopped} now={now} />}
      </aside>
    )
  }
  const list: ListProps = {
    needs,
    now,
    open: (id) => {
      leave(id)
      open(id)
    },
  }
  return (
    <aside ref={panel} className="fr-panel" aria-label="For you">
      <div className="fr-between">
        <h2 ref={heading} tabIndex={-1} className="fr-title">
          For you
        </h2>
        <button type="button" className="fr-key" onClick={back}>
          Close
        </button>
      </div>
      <p>
        {needs.length > 0 && (needs.length === 1 ? '1 thing' : `${needs.length} things`)}
        {needs.length === 0 && readAt && 'Nothing needs you now.'}{' '}
        <span className="fr-dim">
          {needs.length > 0 && '· '}
          {readAt ? `GitHub read ${ago(readAt, now)}` : 'GitHub is not read yet'}
        </span>
      </p>
      <StoppedOnYou {...list} />
      <ToMerge {...list} />
      <Asked {...list} kinds={['decide']} name="To decide" />
      <Asked {...list} kinds={['do', 'open']} name="Only you can do" />
    </aside>
  )
}
