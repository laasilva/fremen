import { useEffect, useState } from 'react'
import type { Source } from '../../server/events.ts'

/** What the page shows beside the canvas. */
export type View = {
  /** The node whose panel is open, or null for the canvas alone and for "For you". */
  node: string | null
  /** "For you" is open, the list of what waits for the owner. */
  forYou: boolean
  /** What the panel shows in place of its lists: the facts of one thing, or a conversation. */
  inside: { what: 'facts' | 'talk'; id: string } | null
}

export const CANVAS: View = { node: null, forYou: false, inside: null }

/** The canvas, then a panel on it, then something inside the panel. */
const depth = (v: View) => (v.node === null && !v.forYou ? 0 : v.inside === null ? 1 : 2)

const text = (v: unknown) => (typeof v === 'string' ? v : null)

/** The browser keeps the state of an entry over a reload, so it can be another version's. */
export function viewOf(state: unknown): View {
  const kept = (state as { view?: Partial<View> } | null)?.view
  const forYou = kept?.forYou === true
  const node = forYou ? null : text(kept?.node)
  if (node === null && !forYou) return CANVAS
  const { what, id } = kept?.inside ?? {}
  const inside = (what === 'facts' || what === 'talk') && text(id) !== null ? { what, id: id! } : null
  return { node, forYou, inside }
}

/**
 * Whether the thing whose facts are open is no longer there, such as a pull request that merged. A hub
 * that just started has read nothing yet, and then nothing has gone: the pull requests and the issues
 * come in answers of their own. With `there` null the page itself has no list yet, though the hub does.
 */
export function gone({ inside }: View, there: Set<string> | null, sources: Source[]): boolean {
  if (there === null) return false
  if (inside?.what !== 'facts' || there.has(inside.id)) return false
  const from = inside.id.startsWith('issue:') ? 'issues' : 'github'
  return sources.some((s) => s.id === from && s.lastReadAt !== null)
}

type BrowserHistory = Pick<History, 'state' | 'pushState' | 'replaceState' | 'back'>

/**
 * One entry of the browser's history for each depth. Escape, "Close" and "Back to" all ask the browser
 * to go back, so they and its own button can't differ.
 */
export class Steps {
  readonly #history: BrowserHistory
  readonly #show: (view: View) => void
  #view: View
  /** The browser goes back a moment after it is asked. What to open then waits here. */
  #going: { then: View | null } | null = null

  constructor(history: BrowserHistory, show: (view: View) => void) {
    this.#history = history
    this.#show = show
    this.#view = viewOf(history.state)
  }

  go(view: View): void {
    if (this.#going) this.#going.then = view
    else if (depth(view) < depth(this.#view)) {
      this.#going = { then: view }
      this.#history.back()
    } else {
      // Pressed on the way out of a panel: the panel's own entry has gone.
      if (depth(view) - depth(this.#view) === 2)
        this.#history.pushState({ view: { ...view, inside: null } }, '')
      if (depth(view) > depth(this.#view)) this.#history.pushState({ view }, '')
      else this.#history.replaceState({ view }, '')
      this.#view = view
      this.#show(view)
    }
  }

  /** One step out. A second press while the browser is on its way must not leave the page. */
  back = (): void => {
    if (this.#going || depth(this.#view) === 0) return
    this.#going = { then: null }
    this.#history.back()
  }

  /** The browser went back or forward, by its own button or because it was asked here. */
  moved(state: unknown): void {
    const then = this.#going?.then
    this.#going = null
    this.#view = viewOf(state)
    this.#show(this.#view)
    if (then) this.go(then)
  }
}

export function useSteps(): [View, Steps] {
  const [view, setView] = useState(() => viewOf(history.state))
  const [steps] = useState(() => new Steps(history, setView))
  useEffect(() => {
    const onPop = (e: PopStateEvent) => steps.moved(e.state)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [steps])
  return [view, steps]
}
