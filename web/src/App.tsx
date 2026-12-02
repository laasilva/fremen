import type { HubState } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Canvas } from './Canvas.tsx'
import { useHub, useNow } from './useHub.ts'

export function App() {
  const { hub, tree, connected } = useHub()
  return (
    <main>
      <TopBar hub={hub} connected={connected} now={useNow()} />
      <div className="canvas">{tree && <Canvas tree={tree} />}</div>
    </main>
  )
}

type Props = { hub: HubState | null; connected: boolean; now: number }

/** The hub's own state: whether it answers, and how fresh each source is. */
export function TopBar({ hub, connected, now }: Props) {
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
    </header>
  )
}
