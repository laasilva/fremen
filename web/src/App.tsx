import type { HubState } from '../../server/events.ts'
import { ago } from './ago.ts'
import { useHub, useNow } from './useHub.ts'

export function App() {
  const { hub, connected } = useHub()
  return <HubPage hub={hub} connected={connected} now={useNow()} />
}

type Props = { hub: HubState | null; connected: boolean; now: number }

export function HubPage({ hub, connected, now }: Props) {
  return (
    <main>
      <h1>Fremen</h1>
      <p role="status">
        {connected ? 'Connected to the hub.' : 'Not connected. Is the hub running?'}
        {hub && ` Last update ${ago(hub.sentAt, now)}.`}
      </p>
      {hub && (
        <>
          <p>Started {ago(hub.startedAt, now)}.</p>
          <table>
            <caption>Sources</caption>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Configured</th>
                <th scope="col">Last read</th>
              </tr>
            </thead>
            <tbody>
              {hub.sources.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td>{s.covers}</td>
                  <td>{s.lastReadAt ? ago(s.lastReadAt, now) : 'Not read yet'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  )
}
