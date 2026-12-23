import type { MainBranch } from '../../server/events.ts'
import { Heading } from './Heading.tsx'
import { isRed, mainWords } from './holding.ts'
import { Out } from './Mark.tsx'
import { Trouble } from './Panel.tsx'

/** A branch's name can hold a "/", which stays, and more that an address can't. */
const commitsOf = ({ repository, name }: MainBranch) =>
  `https://github.com/${repository}/commits/${name.split('/').map(encodeURIComponent).join('/')}`

/** How the checks at each main branch's newest commit ended. */
export const MainsSection = ({ mains, now }: { mains: MainBranch[]; now: number }) => (
  <section>
    <Heading>{mains.length > 1 ? 'Main branches' : 'Main branch'}</Heading>
    <ul className="fr-rows" aria-label="Main branches">
      {mains.map((m) => {
        const words = mainWords(m, mains.length > 1, now)
        return (
          <li key={m.repository} className="fr-row">
            {isRed(m) ? <Trouble>{words}</Trouble> : <span className="fr-row-facts">{words}</span>}
            {isRed(m) && <Out url={commitsOf(m)} title={`the commits of ${m.repository}, ${m.name}`} />}
          </li>
        )
      })}
    </ul>
    <p className="fr-mono fr-dim">The checks at the newest commit.</p>
  </section>
)
