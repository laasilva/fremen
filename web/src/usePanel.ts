import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Where the keyboard and the scroll are in a panel. `of` names the panel and `inside` what it shows in place of
 * its lists. Back from there it is at the same place and on the same button. After a reload, or when that
 * button has gone, it is at the top.
 */
export function usePanel(of: string, inside: string | null, back: () => void) {
  const panel = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  /** Where the panel was, and which button opened what it shows now. */
  const left = useRef<{ of: string; scroll: number; opens: string } | null>(null)
  useLayoutEffect(() => {
    if (!panel.current) return
    if (inside) {
      panel.current.scrollTop = 0
      // A key that goes from one thing to the next keeps the keyboard.
      if (!panel.current.contains(document.activeElement)) panel.current.querySelector('button')?.focus()
      return
    }
    const place = left.current?.of === of ? left.current : null
    left.current = null
    const buttons = panel.current.querySelectorAll<HTMLElement>('[data-opens]')
    const button = place && [...buttons].find((b) => b.dataset.opens === place.opens)
    if (button) {
      panel.current.scrollTop = place.scroll
      const row = button.closest('.fr-row') ?? button
      row.scrollIntoView({ block: 'nearest' })
    }
    const target = button ?? heading.current
    target?.focus({ preventScroll: true })
  }, [inside])
  useEffect(() => {
    left.current = null
    heading.current?.focus()
  }, [of])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back])
  return {
    panel,
    heading,
    leave: (opens: string) => {
      left.current = { of, scroll: panel.current?.scrollTop ?? 0, opens }
    },
    /** It went on to the next thing without going back, so the way back is to the button of that one. */
    onto: (opens: string) => {
      left.current = { of, scroll: left.current?.scroll ?? 0, opens }
    },
  }
}
