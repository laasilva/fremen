import { useEffect } from 'react'

/** A list of the bar lies over the canvas, so it goes when it isn't what the keyboard is on. */
export function useBarLists(): void {
  useEffect(() => {
    /** Escape takes one step: out of the open list, and not out of the panel behind it. */
    const onKey = (e: KeyboardEvent) => {
      const list = e.key === 'Escape' && document.querySelector<HTMLDetailsElement>('.drop[open]')
      if (!list) return
      e.stopImmediatePropagation()
      list.open = false
      list.querySelector('summary')?.focus()
    }
    const onLeave = (e: FocusEvent) => {
      const list = (e.target as Element).closest<HTMLDetailsElement>('.drop[open]')
      if (list && e.relatedTarget && !list.contains(e.relatedTarget as Node)) list.open = false
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('focusout', onLeave)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('focusout', onLeave)
    }
  }, [])
}
