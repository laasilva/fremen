import type { MergedPull, Unreleased } from '../../server/events.ts'
import { ago, roughlyAgo } from './ago.ts'
import { Heading } from './Heading.tsx'
import { mergedSince } from './holding.ts'
import { Out } from './Mark.tsx'
import { Part, type Rows } from './PendingKinds.tsx'

/** Under its repository's name, so each says its number alone. They have no facts of their own to open. */
const MergedRows = ({ merged, label, rows }: { merged: MergedPull[]; label: string; rows: Rows }) => (
  <ul className="fr-rows" aria-label={label}>
    {merged.map((p) => (
      <li key={p.url} className="fr-row">
        <div>
          <span className="fr-row-title">{p.title}</span>
          <span className="fr-row-facts">
            {rows.whose && `${p.agent ?? 'No author named'} · `}
            #{p.number} · merged {roughlyAgo(p.mergedAt, rows.now)}
          </span>
        </div>
        <Out url={p.url} title={p.title} />
      </li>
    ))}
  </ul>
)

const nameOf = (u: Unreleased) => u.repository.split('/').at(-1)

/**
 * What a release would carry, for each repository where a merge releases nothing by itself. Plain ink: nothing
 * here waits for the owner. One with no release yet says so, and opens to nothing.
 */
export function UnreleasedSection({ unreleased, rows }: { unreleased: Unreleased[]; rows: Rows }) {
  const made = unreleased.filter((u) => u.release !== null)
  return (
    <section>
      <Heading count={made.length > 0 ? mergedSince(made) : undefined}>Not released</Heading>
      {unreleased.map((u) => {
        if (!u.release)
          return (
            <h4 key={u.repository} className="fr-sub">
              <span>{nameOf(u)} · no release yet</span>
            </h4>
          )
        const name = `${nameOf(u)} · since ${u.release.name}`
        return (
          <Part
            key={u.repository}
            rows={rows}
            name={name}
            count={`${u.merged.length}${u.cut ? '+' : ''}`}
            at={`unreleased ${u.repository}`}
            closed={u.merged.length > 0}
          >
            {u.merged.length > 0 && <MergedRows merged={u.merged} label={`Not released, ${nameOf(u)}`} rows={rows} />}
            <p className="fr-mono fr-dim">
              {u.release.name} was released {ago(u.release.at, rows.now)}.
              {u.cut && ` Only the latest ${u.merged.length} merged are listed.`}
            </p>
          </Part>
        )
      })}
    </section>
  )
}
