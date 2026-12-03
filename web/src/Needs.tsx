import { useRef } from 'react'
import type { Need } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Heading } from './Heading.tsx'
import type { Since } from './visit.ts'

const short = (name: string) => name.split('/').at(-1)
const HEADING: Record<Need['rank'], string> = {
  1: 'Decisions that hold up work',
  2: 'Pull requests for you',
  3: 'Only you can do',
  4: 'Other decisions',
}

type Open = (item: string) => void

function Item({ need, now, open }: { need: Need; now: number; open: Open }) {
  return (
    <li className="fr-row you">
      <div>
        <button type="button" className="fr-row-title" onClick={() => open(need.item)}>
          {need.title}
        </button>{' '}
        <span className="fr-row-facts">
          {short(need.name)} · {ago(need.since, now)}
          {need.holdsUp.length > 0 && ` · holds up ${need.holdsUp.map(short).join(', ')}`}
        </span>
        {need.recommendations.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </li>
  )
}

/** Everything that waits for the owner, in rank order. Each opens its panel, which links to GitHub. The last rank is folded to one line. */
export function NeedsList({ needs, now, open }: { needs: Need[]; now: number; open: Open }) {
  const list = useRef<HTMLDetailsElement>(null)
  /** The list lies over the canvas, so it goes when something in it has been chosen. */
  const choose: Open = (item) => {
    if (list.current) {
      // The panel takes the keyboard when it opens. One that is open already doesn't.
      list.current.querySelector('summary')?.focus()
      list.current.open = false
    }
    open(item)
  }
  const ranks = ([1, 2, 3] as const).filter((r) => needs.some((n) => n.rank === r))
  const rest = needs.filter((n) => n.rank === 4)
  return (
    <details ref={list} className="drop" name="bar">
      {/* Solid amber says it is the owner's turn, and at zero nothing is. */}
      {needs.length > 0 ? (
        <summary className="fr-needs">
          <span className="diamond">◆</span> {`Needs you ${needs.length}`}
        </summary>
      ) : (
        <summary className="fr-key">Needs you 0</summary>
      )}
      <div className="dropped">
      {needs.length === 0 && <p>Nothing needs you now.</p>}
      {ranks.map((rank) => (
        <section key={rank}>
          <Heading>{HEADING[rank]}</Heading>
          {rank === 2 && <p className="quiet">Out of draft, read, checks green or none, no conflicts.</p>}
          <ol className="fr-rows" aria-label={HEADING[rank]}>
            {needs
              .filter((n) => n.rank === rank)
              .map((n) => (
                <Item key={n.item} need={n} now={now} open={choose} />
              ))}
          </ol>
        </section>
      ))}
      {rest.length > 0 && (
        <details className="rest">
          <summary>
            {HEADING[4]}: {rest.length}
          </summary>
          <ol className="fr-rows" aria-label={HEADING[4]}>
            {rest.map((n) => (
              <Item key={n.item} need={n} now={now} open={choose} />
            ))}
          </ol>
        </details>
      )}
      </div>
    </details>
  )
}

/** One line about what changed since this browser last had the page open. */
export function SinceLine({ since, now }: { since: Since; now: number }) {
  const parts = [
    since.merged.length > 0 && `${since.merged.length} merged`,
    since.opened.length > 0 && `${since.opened.length} opened`,
    since.gone.length > 0 && `${since.gone.length} no longer open`,
  ].filter((p) => p !== false)
  return (
    <p>
      Since you were last here, {ago(since.at, now)}: {parts.join(', ') || 'nothing changed'}.
    </p>
  )
}
