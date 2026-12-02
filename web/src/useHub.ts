import { useEffect, useState } from 'react'
import type { HubState } from '../../server/events.ts'

/** The hub's state as the server last sent it, and whether the stream is open now. */
export function useHub(): { hub: HubState | null; connected: boolean } {
  const [hub, setHub] = useState<HubState | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    // The browser reconnects by itself when the server goes away and comes back.
    const stream = new EventSource('/events')
    stream.onopen = () => setConnected(true)
    stream.onerror = () => setConnected(false)
    stream.addEventListener('hub', (e) => setHub(JSON.parse(e.data) as HubState))
    return () => stream.close()
  }, [])

  return { hub, connected }
}

export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
