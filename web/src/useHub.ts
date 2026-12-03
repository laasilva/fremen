import { useEffect, useState } from 'react'
import type { Activities, HubState, MergedPull, Need, Pending, Spendings, TreeNode } from '../../server/events.ts'

/** What the server last sent, and whether the stream is open now. */
export function useHub(): {
  hub: HubState | null
  tree: TreeNode | null
  merged: MergedPull[]
  /** Null until it has come: what is new is told from the first. */
  needs: Need[] | null
  /** Null until it has come: an empty list would say that nothing is pending. */
  pending: Pending | null
  activity: Activities
  spending: Spendings | null
  connected: boolean
} {
  const [hub, setHub] = useState<HubState | null>(null)
  const [tree, setTree] = useState<TreeNode | null>(null)
  const [merged, setMerged] = useState<MergedPull[]>([])
  const [needs, setNeeds] = useState<Need[] | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [activity, setActivity] = useState<Activities>({})
  const [spending, setSpending] = useState<Spendings | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    // The browser reconnects by itself when the server goes away and comes back.
    const stream = new EventSource('/events')
    stream.onopen = () => setConnected(true)
    stream.onerror = () => setConnected(false)
    stream.addEventListener('hub', (e) => setHub(JSON.parse(e.data) as HubState))
    stream.addEventListener('tree', (e) => setTree(JSON.parse(e.data) as TreeNode))
    stream.addEventListener('merged', (e) => setMerged(JSON.parse(e.data) as MergedPull[]))
    stream.addEventListener('needs', (e) => setNeeds(JSON.parse(e.data) as Need[]))
    stream.addEventListener('pending', (e) => setPending(JSON.parse(e.data) as Pending))
    stream.addEventListener('activity', (e) => setActivity(JSON.parse(e.data) as Activities))
    stream.addEventListener('spending', (e) => setSpending(JSON.parse(e.data) as Spendings))
    return () => stream.close()
  }, [])

  return { hub, tree, merged, needs, pending, activity, spending, connected }
}

export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
