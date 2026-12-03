import { ago } from './ago.ts'
import type { Since } from './visit.ts'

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
