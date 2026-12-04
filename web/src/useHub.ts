import { useEffect, useState } from 'react'
import { follow } from './signin.ts'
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
    // It reconnects by itself when the server goes away and comes back, and stops when signed out.
    const set: Record<string, (data: string) => void> = {
      hub: (d) => setHub(JSON.parse(d) as HubState),
      tree: (d) => setTree(JSON.parse(d) as TreeNode),
      merged: (d) => setMerged(JSON.parse(d) as MergedPull[]),
      needs: (d) => setNeeds(JSON.parse(d) as Need[]),
      pending: (d) => setPending(JSON.parse(d) as Pending),
      activity: (d) => setActivity(JSON.parse(d) as Activities),
      spending: (d) => setSpending(JSON.parse(d) as Spendings),
    }
    return follow('/events', (event, data) => set[event]?.(data), setConnected)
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
