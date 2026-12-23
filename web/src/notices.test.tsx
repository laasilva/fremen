import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Need, Source, Stopped } from '../../server/events.ts'
import { needsOf } from '../../server/needs.ts'
import { ask, News, permission, readOnce, standing, tabTitle, tell, wordsOf } from './notices.ts'
import { FIRST } from './options.ts'
import { ViewKey } from './ViewKey.tsx'

// Every agent, repository and pull request here is invented.
const APP = 'example-org/orchard-app'
const merge = (number: number, title = `Pull ${number}`) =>
  ({ kind: 'merge', item: `pull:${APP}#${number}`, depth: 0, pull: { repository: APP, number, title } }) as unknown as Need
const asked = (kind: 'decide' | 'do', number: number) =>
  ({ kind, item: `issue:${APP}#${number}`, issue: { repository: APP, number, title: `Issue ${number}` } }) as unknown as Need
const reader = (drafts: number) =>
  ({ kind: 'open', item: 'reader:Kei', reader: { name: 'Kei', since: null, of: ['Bram'], drafts: Array(drafts).fill({ name: `${APP}#1` }) } }) as unknown as Need
const items = (needs: Need[]) => needs.map((n) => n.item)

describe('what is new', () => {
  it('is nothing that was there when the page opened, also while the hub is still reading', () => {
    const news = new News()
    expect(news.take([merge(1)], false)).toEqual([])
    expect(news.take([merge(1), merge(2), reader(1)], false)).toEqual([])
    expect(news.take([merge(1), merge(2), reader(1)], true)).toEqual([])
    expect(items(news.take([merge(1), merge(2), reader(1), merge(3)], true))).toEqual(items([merge(3)]))
  })
  it('is nothing when the count goes down, and nothing twice, also when a thing leaves and comes back', () => {
    const news = new News()
    news.take([merge(1), merge(2)], true)
    expect(news.take([merge(2)], true)).toEqual([])
    expect(news.take([merge(1), merge(2)], true)).toEqual([])
    expect(items(news.take([merge(2), merge(3)], true))).toEqual(items([merge(3)]))
    expect(news.take([], true)).toEqual([])
    expect(news.take([merge(3)], true)).toEqual([])
  })
  it('is found though the count stays the same or goes down', () => {
    const news = new News()
    news.take([merge(1), merge(2)], true)
    expect(items(news.take([merge(3)], true))).toEqual(items([merge(3)]))
  })
  it('is not all of it again when the hub was started again', () => {
    const news = new News()
    news.take([merge(1)], true)
    expect(news.take([], false)).toEqual([])
    expect(items(news.take([merge(1), merge(2)], false))).toEqual(items([merge(2)]))
  })

  const source = (id: Source['id'], lastReadAt: string | null, problem: string | null = null) => ({ id, lastReadAt, problem }) as Source
  it.each([
    [false, [source('github', null), source('sessions', null)]],
    [false, [source('github', 'then'), source('sessions', null)]],
    [false, [source('github', null, 'No answer.'), source('sessions', 'then')]],
    [false, [source('github', 'then'), source('sessions', 'then'), source('activity', null)]],
    [true, [source('github', 'then'), source('sessions', 'then'), source('activity', 'then')]],
    // It can't be read, so no closed reader or stop is coming. One repository that can't be read stops no notice.
    [true, [source('github', 'then', 'One is missing.'), source('sessions', null, 'No answer.'), source('activity', null, 'No.')]],
    [false, []],
  ])('counts from when GitHub and the sessions were read: %s', (read, sources) => expect(readOnce(sources)).toBe(read))
})

describe('the words of a notice', () => {
  it.each([
    [merge(42, 'Print a recipe'), 'To merge: Print a recipe · orchard-app#42'],
    [asked('decide', 65), 'To decide: Issue 65 · orchard-app#65'],
    [asked('do', 62), 'Only you: Issue 62 · orchard-app#62'],
    [reader(2), "Only you: Open Kei's session: 2 drafts wait for a read"],
    [reader(1), "Only you: Open Kei's session: 1 draft waits for a read"],
  ])('are the kind and the title of one thing: %#', (need, body) => expect(wordsOf([need])).toEqual({ title: 'Fremen: 1 new for you', body }))
  it('tell a second question of the same agent as new, after the first was answered', () => {
    const asked = (minute: number) =>
      needsOf([], [], [], [{ agent: 'Odile', project: 'Orchard', stopped: { on: 'question', tool: 'AskUserQuestion', since: `2030-01-02T10:${minute}:00.000Z`, call: null } }])
    const news = new News()
    news.take([], true)
    expect(news.take(asked(10), true)).toHaveLength(1)
    expect(news.take(asked(10), true)).toEqual([])
    expect(news.take([], true)).toEqual([])
    expect(news.take(asked(20), true)).toHaveLength(1)
  })
  it('say who is stopped on her, and on what, for one', () => {
    const stop = (on: Stopped['on'], tool: string | null = 'AskUserQuestion') =>
      ({ kind: 'stopped', item: `stopped:Odile@${on}`, agent: 'Odile', project: 'Orchard', stopped: { on, tool, since: 'then', call: null } }) as Need
    expect(wordsOf([stop('question')])).toEqual({ title: 'Fremen: Odile is stopped on you', body: 'A question' })
    expect(wordsOf([stop('plan')])).toEqual({ title: 'Fremen: Odile is stopped on you', body: 'A plan to approve' })
    const said = (on: Stopped['on'], tool: string | null) => wordsOf([stop(on, tool)]).body
    expect(said('permission', 'Bash')).toBe('A permission, to run Bash')
    expect(said('permission', null)).toBe('A permission')
    expect(said('screen', null)).toBe('Something open on its screen')
    expect(said('unknown', null)).toBe('Answer in its session')
    expect(wordsOf([stop('question'), merge(1)])).toEqual({ title: 'Fremen: 2 new for you', body: '1 stopped on you · 1 to merge' })
  })
  it('are the counts of several', () => {
    expect(wordsOf([merge(1), merge(2), asked('decide', 3)])).toEqual({ title: 'Fremen: 3 new for you', body: '2 to merge · 1 to decide' })
    expect(wordsOf([asked('do', 3), reader(1)]).body).toBe('2 only you can do')
  })
})

describe('a notice', () => {
  /** A browser that keeps the notices it was asked for. */
  function browser(visible: boolean, focused: boolean) {
    const shown: { title: string; body?: string; tag?: string; onclick: (() => void) | null; closed: boolean }[] = []
    const focus = vi.fn()
    class Stand {
      onclick = null
      closed = false
      constructor(title: string, { body, tag }: NotificationOptions) {
        shown.push(Object.assign(this, { title, body, tag }))
      }
      close() {
        this.closed = true
      }
    }
    const document = { visibilityState: visible ? 'visible' : 'hidden', hasFocus: () => focused } as const
    return { shown, focus, page: { Notification: Stand, document, focus } }
  }

  it('is one for one reading, however many are new', () => {
    const { shown, page } = browser(false, false)
    tell(true, [merge(42, 'Print a recipe')], () => {}, page)
    tell(true, [merge(1), merge(2), asked('decide', 3)], () => {}, page)
    tell(true, [], () => {}, page)
    expect(shown.map((n) => [n.title, n.body])).toEqual([
      ['Fremen: 1 new for you', 'To merge: Print a recipe · orchard-app#42'],
      ['Fremen: 3 new for you', '2 to merge · 1 to decide'],
    ])
    expect(shown[0]!.tag).not.toBe(shown[1]!.tag)
  })
  it.each([[true, true, 0], [true, false, 1], [false, false, 1]])('with the page visible %s and in front %s: %i', (visible, focused, count) => {
    const { shown, page } = browser(visible, focused)
    tell(true, [merge(1)], () => {}, page)
    expect(shown).toHaveLength(count)
  })
  it('is none while notices are off', () => {
    const { shown, page } = browser(false, false)
    expect(tell(false, [merge(1)], () => {}, page)).toBe(true)
    expect(shown).toEqual([])
  })
  it('is none, and takes nothing down, where the browser throws', () => {
    const { page } = browser(false, false)
    const Notification = class {
      onclick = null
      close() {}
      constructor() {
        throw new TypeError('Illegal constructor.')
      }
    }
    expect(tell(true, [merge(1)], () => {}, { ...page, Notification })).toBe(false)
    expect(tell(true, [], () => {}, { ...page, Notification })).toBe(true)
  })
  it('brings the page forward and opens "For you" when it is pressed, and goes', () => {
    const { shown, focus, page } = browser(false, false)
    const open = vi.fn()
    tell(true, [merge(1)], open, page)
    expect([focus.mock.calls.length, open.mock.calls.length]).toEqual([0, 0])
    shown[0]!.onclick!()
    expect([focus.mock.calls.length, open.mock.calls.length, shown[0]!.closed]).toEqual([1, 1, true])
  })
})

describe('the browser\'s question', () => {
  afterEach(() => vi.unstubAllGlobals())
  it.each([['default', 1], ['granted', 0], ['denied', 0]] as const)('is asked when there is no answer yet: %s, %i', async (now, times) => {
    const requestPermission = vi.fn(async () => 'granted')
    vi.stubGlobal('Notification', { permission: now, requestPermission })
    expect(permission()).toBe(now)
    await ask()
    expect(requestPermission).toHaveBeenCalledTimes(times)
  })
  it('is none where the browser has no notices', async () => {
    vi.stubGlobal('Notification', undefined)
    expect(permission()).toBe('none')
    await ask()
  })
})

describe('the switch', () => {
  it.each([
    ['off', false, 'granted', { on: false, why: null }],
    ['off', false, 'denied', { on: false, why: null }],
    ['off', false, 'default', { on: false, why: null }],
    ['on', false, 'granted', { on: true, why: null }],
    ['on', false, 'denied', { on: false, why: 'refused' }],
    ['on', true, 'default', { on: false, why: null }],
    ['on', false, 'default', { on: false, why: 'unanswered' }],
    ['on', false, 'none', { on: false, why: 'cannot' }],
    ['off', false, 'none', { on: false, why: null }],
  ] as const)('asked for %s, with the question open %s and the browser at %s', (wanted, asking, now, notices) =>
    expect(standing(wanted, asking, now)).toEqual(notices),
  )
  it('says "Off" and why when the browser refuses, and "On" when it raises them', () => {
    const html = (on: boolean, why: 'refused' | 'unanswered' | 'cannot' | null) =>
      renderToStaticMarkup(<ViewKey options={{ ...FIRST, notices: 'on' }} notices={{ on, why }} choose={() => {}} />)
        .split('aria-label="Notices"')[1]!
        .replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
    const refused = "Your browser doesn't let this page show notices. Its settings for this page change that."
    const unanswered = 'The browser has given no answer. "On" asks it.'
    expect(html(false, 'cannot')).toContain(`role="status">This browser can't show notices for this page.<`)
    expect(html(false, 'refused')).toMatch(/aria-pressed="true">Off</)
    expect(html(false, 'refused')).toContain(`role="status">${refused}<`)
    expect(html(false, 'unanswered')).toMatch(/aria-pressed="true">Off</)
    expect(html(false, 'unanswered')).toContain(`role="status">${unanswered}<`)
    expect(html(true, null)).toMatch(/aria-pressed="true">On</)
    expect(html(true, null)).toContain('role="status"></span>')
  })
})

it('the tab has the count, and at none the name alone', () => {
  expect([tabTitle(10), tabTitle(1), tabTitle(0)]).toEqual(['(10) Fremen', '(1) Fremen', 'Fremen'])
})
