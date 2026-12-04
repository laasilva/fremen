import { useLayoutEffect, useState } from 'react'
import { follow } from './light.ts'

/**
 * How the owner likes the page to look, and whether it raises notices. It is kept in this browser, and the hub
 * doesn't know it. What a colour means, the words and what the page never shows are no options.
 */
export const POSITIONS = {
  direction: ['down', 'right'],
  shows: ['full', 'compact'],
  lines: ['on', 'off'],
  light: ['night', 'day', 'computer'],
  notices: ['off', 'on'],
} as const
export type Options = { [O in keyof typeof POSITIONS]: (typeof POSITIONS)[O][number] }

/** Where "Reset view" goes back to. Notices aren't how the page looks, and must not stop without a word. */
export const LOOK: Omit<Options, 'notices'> = { direction: 'down', shows: 'full', lines: 'on', light: 'computer' }
export const FIRST: Options = { ...LOOK, notices: 'off' }

const KEY = 'fremen.view'

/** What isn't a position any more, or never was, is the first one. */
export function readOptions(storage: Pick<Storage, 'getItem'>): Options {
  let kept: unknown = null
  try {
    kept = JSON.parse(storage.getItem(KEY) ?? 'null')
  } catch {
    // Not written by this page.
  }
  const of = (name: string) => (kept as Record<string, unknown> | null)?.[name]
  const known = Object.entries(POSITIONS).filter(([name, all]) => (all as readonly unknown[]).includes(of(name)))
  return { ...FIRST, ...Object.fromEntries(known.map(([name]) => [name, of(name)])) }
}

export const keepOptions = (storage: Pick<Storage, 'setItem'>, options: Options) =>
  storage.setItem(KEY, JSON.stringify(options))

export function useOptions(): [Options, (change: Partial<Options>) => void] {
  const [options, setOptions] = useState(() => readOptions(localStorage))
  useLayoutEffect(() => follow(options.light), [options.light])
  return [
    options,
    (change) => {
      const next = { ...options, ...change }
      setOptions(next)
      keepOptions(localStorage, next)
    },
  ]
}
