import type { MergedPull, OpenPull, Summary } from './events.ts'

const inTrouble = (p: OpenPull) => p.checks.state === 'failed' || p.conflicts === true

/** The rule of issue #18. `merged` holds only those merged today. */
export function summarise(open: OpenPull[], merged: MergedPull[]): Summary {
  const trouble = open.filter(inTrouble).length
  const state =
    trouble > 0 ? 'trouble' : open.length > 0 ? 'pending' : merged.length > 0 ? 'merged' : 'none'
  return { state, open: open.length, trouble, merged: merged.length }
}
