import type { Need } from '../../server/events.ts'
import { ago } from './ago.ts'
import type { Since } from './visit.ts'

const short = (name: string) => name.split('/').at(-1)
const HEADING: Record<Need['rank'], string> = {
  1: 'Decisions that hold up work',
  2: 'Out of draft, read, checks green or none, no conflicts',
  3: 'Only you can do',
  4: 'Other decisions',
}

type Open = (item: string) => void

function Item({ need, now, open }: { need: Need; now: number; open: Open }) {
  return (
    <li>
      <button type="button" onClick={() => open(need.item)}>
        {need.title}
      </button>{' '}
      {short(need.name)} · {ago(need.since, now)}
      {need.holdsUp.length > 0 && ` · holds up ${need.holdsUp.map(short).join(', ')}`}
      {need.recommendations.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </li>
  )
}

/** Everything that waits for the owner, in rank order. Each opens its panel, which links to GitHub. The last rank is folded to one line. */
export function NeedsList({ needs, now, open }: { needs: Need[]; now: number; open: Open }) {
  const ranks = ([1, 2, 3] as const).filter((r) => needs.some((n) => n.rank === r))
  const rest = needs.filter((n) => n.rank === 4)
  return (
    <details className="needs">
      <summary>Needs you {needs.length}</summary>
      {ranks.map((rank) => (
        <section key={rank}>
          <h2>{HEADING[rank]}</h2>
          <ol>
            {needs
              .filter((n) => n.rank === rank)
              .map((n) => (
                <Item key={n.item} need={n} now={now} open={open} />
              ))}
          </ol>
        </section>
      ))}
      {rest.length > 0 && (
        <details>
          <summary>
            {HEADING[4]}: {rest.length}
          </summary>
          <ol>
            {rest.map((n) => (
              <Item key={n.item} need={n} now={now} open={open} />
            ))}
          </ol>
        </details>
      )}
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
