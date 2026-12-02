import type { HubState, MergedPull } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Canvas } from './Canvas.tsx'
import { shortName } from './standing.ts'
import { useHub, useNow } from './useHub.ts'

export function App() {
  const { hub, tree, merged, connected } = useHub()
  return (
    <main>
      <TopBar hub={hub} merged={merged} connected={connected} now={useNow()} />
      <div className="canvas">{tree && <Canvas tree={tree} />}</div>
    </main>
  )
}

type Props = { hub: HubState | null; merged: MergedPull[]; connected: boolean; now: number }

/** The hub's own state: whether it answers, and how fresh each source is. */
export function TopBar({ hub, merged, connected, now }: Props) {
  return (
    <header>
      <h1>Fremen</h1>
      <p role="status">
        {connected ? 'Connected to the hub.' : 'Not connected. Is the hub running?'}
      </p>
      {hub && (
        <ul>
          <li>Last update {ago(hub.sentAt, now)}</li>
          {hub.sources.map((s) => (
            <li key={s.id}>
              {s.name}, {s.covers}: {s.lastReadAt ? `read ${ago(s.lastReadAt, now)}` : 'not read yet'}
              {s.problem && <strong> {s.problem}</strong>}
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>Merged today: {merged.length}</summary>
        <ul>
          {merged.map((p) => (
            <li key={p.url}>
              <a href={p.url} target="_blank" rel="noreferrer">
                {shortName(p)} {p.title}
              </a>{' '}
              · {p.agent ?? 'no agent named'} · {ago(p.mergedAt, now)}
            </li>
          ))}
        </ul>
      </details>
    </header>
  )
}
