import { useEffect, useState } from 'react'
import type { Need, Source } from '../../server/events.ts'
import type { Options } from './options.ts'
import { titleOf, waiting } from './ReaderFacts.tsx'
import { shortName } from './standing.ts'

/** What is newly the owner's, each thing once for as long as the page is open. */
export class News {
  readonly #seen = new Set<string>()
  #started = false

  /** Until the hub has `read` everything the list is made of, what comes was there when the page opened. */
  take(needs: Need[], read: boolean): Need[] {
    const fresh = needs.filter((n) => !this.#seen.has(n.item))
    for (const { item } of fresh) this.#seen.add(item)
    const started = this.#started
    this.#started ||= read
    return started ? fresh : []
  }
}

/**
 * Closed readers come from the sessions, and a session stopped on her from what they did. Where those can't be
 * read there are none, and nothing to wait for.
 */
export function readOnce(sources: Source[]): boolean {
  const of = (id: Source['id']) => sources.find((s) => s.id === id)
  const tried = (id: Source['id']) => of(id)?.lastReadAt != null || of(id)?.problem != null
  return of('github')?.lastReadAt != null && tried('sessions') && tried('activity')
}

const KIND: Record<Need['kind'], [one: string, several: string]> = {
  merge: ['To merge', 'to merge'],
  decide: ['To decide', 'to decide'],
  do: ['Only you', 'only you can do'],
  open: ['Only you', 'only you can do'],
  stopped: ['Stopped on you', 'stopped on you'],
}

function thing(need: Need): string {
  if (need.kind === 'stopped') return `${need.agent} is stopped on you`
  if (need.kind === 'open') return `${titleOf(need.reader)}: ${waiting(need.reader)}`
  const of = need.kind === 'merge' ? need.pull : need.issue
  return `${of.title} · ${shortName(of)}`
}

/** The notice for what one reading brought. It has nothing that the page doesn't show. */
export function wordsOf(fresh: Need[]): { title: string; body: string } {
  const [first] = fresh
  if (first?.kind === 'stopped' && fresh.length === 1)
    return { title: `Fremen: ${first.agent} is stopped on you`, body: first.stopped.on === 'plan' ? 'A plan to approve' : 'A question' }
  const counts = [...new Set(fresh.map((n) => KIND[n.kind][1]))].map(
    (name) => `${fresh.filter((n) => KIND[n.kind][1] === name).length} ${name}`,
  )
  return {
    title: `Fremen: ${fresh.length} new for you`,
    body: first && fresh.length === 1 ? `${KIND[first.kind][0]}: ${thing(first)}` : counts.join(' · '),
  }
}

type Page = {
  Notification: new (title: string, options: NotificationOptions) => Pick<Notification, 'onclick' | 'close'>
  document: Pick<Document, 'visibilityState' | 'hasFocus'>
  focus: () => void
}

/**
 * Nothing while the page is in front and can be seen: the count there and in the tab is enough. False when the
 * browser throws: some let a page ask for notices and then raise none for it.
 */
export function tell(on: boolean, fresh: Need[], open: () => void, page: Page = window): boolean {
  if (!on || fresh.length === 0 || (page.document.visibilityState === 'visible' && page.document.hasFocus())) return true
  const { title, body } = wordsOf(fresh)
  // Two tabs that read the same raise the same notice, and the browser shows one.
  const options = { body, tag: fresh.map((n) => n.item).join(' ') }
  let notice: InstanceType<Page['Notification']>
  try {
    notice = new page.Notification(title, options)
  } catch {
    return false
  }
  notice.onclick = () => {
    page.focus()
    notice.close()
    open()
  }
  return true
}

export const tabTitle = (count: number) => (count > 0 ? `(${count}) Fremen` : 'Fremen')

/** What the browser says, or `none` for one that has no notices at all. */
export type Permission = NotificationPermission | 'none'

export const permission = (): Permission => (typeof Notification === 'undefined' ? 'none' : Notification.permission)

/** The browser's own question, which it asks only while it has no answer. */
export const ask = async (): Promise<void> => {
  if (permission() === 'default') await Notification.requestPermission()
}

export type Notices = {
  /** Asked for, and let by the browser. */
  on: boolean
  /** Asked for, and why it is still off. Nothing while the browser's question is open. */
  why: 'refused' | 'unanswered' | 'cannot' | null
}

/** `permission` can change in the browser's settings at any time, so it is read at each drawing of the page. */
export const standing = (wanted: Options['notices'], asking: boolean, now = permission()): Notices => ({
  on: wanted === 'on' && now === 'granted',
  why: wanted === 'off' || now === 'granted' || asking ? null : WHY[now],
})

const WHY = { denied: 'refused', default: 'unanswered', none: 'cannot' } as const

/** The second is for the press on "On", the only thing that has the browser ask. */
export function useNotices(
  wanted: Options['notices'],
  needs: Need[] | null,
  sources: Source[],
  open: () => void,
): [Notices, () => void] {
  const [asking, setAsking] = useState(false)
  const [news] = useState(() => new News())
  /** The browser said yes, and then could raise none: it can't, whatever it says. */
  const [raisesNone, setRaisesNone] = useState(false)
  const notices = standing(wanted, asking, raisesNone ? 'none' : permission())
  const read = readOnce(sources)
  useEffect(() => {
    const fresh = needs ? news.take(needs, read) : []
    if (!tell(notices.on, fresh, open)) setRaisesNone(true)
  }, [needs, read])
  const count = needs?.length ?? 0
  useEffect(() => {
    document.title = tabTitle(count)
  }, [count])
  return [
    notices,
    () => {
      setAsking(true)
      void ask().finally(() => setAsking(false))
    },
  ]
}
