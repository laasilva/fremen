import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Activity, Spent, TreeNode } from '../../server/events.ts'
import { nodeClass, NodeText } from './Canvas.tsx'
import { follow } from './light.ts'
import { FIRST, keepOptions, LOOK, readOptions, type Options } from './options.ts'
import { ViewKey } from './ViewKey.tsx'

const kept = (text: string | null) => readOptions({ getItem: () => text })

describe('the options kept in the browser', () => {
  it('are the first ones until something was chosen', () => {
    expect(kept(null)).toEqual({ direction: 'down', shows: 'full', lines: 'on', light: 'computer', notices: 'off' })
  })
  it('come back, each by itself', () => {
    const all: Options = { direction: 'right', shows: 'compact', lines: 'off', light: 'day', notices: 'on' }
    expect(kept(JSON.stringify(all))).toEqual(all)
    expect(kept('{"light":"night"}')).toEqual({ ...FIRST, light: 'night' })
  })
  it('come back from where they were written', () => {
    const storage = new Map<string, string>()
    const all: Options = { direction: 'right', shows: 'compact', lines: 'off', light: 'day', notices: 'on' }
    keepOptions({ setItem: (key, text) => void storage.set(key, text) }, all)
    expect(readOptions({ getItem: (key) => storage.get(key) ?? null })).toEqual(all)
  })
  it.each(['', 'not json', '3', '"x"', '[]', '{"direction":"up","shows":1,"lines":null,"other":"x"}'])('are the first ones for %j', (text) =>
    expect(kept(text)).toEqual(FIRST),
  )
})

describe('the "View" key', () => {
  const html = (options: Options) => renderToStaticMarkup(<ViewKey options={options} notices={{ on: false, why: null }} choose={() => {}} />)
  const on = (options: Options) => [...html(options).matchAll(/aria-pressed="true"[^>]*>([^<]+)/g)].map((m) => m[1])

  it('has a switch for each option, which says where it stands', () => {
    expect([...html(FIRST).matchAll(/role="group" aria-label="([^"]+)"/g)].map((m) => m[1])).toEqual(['Direction', 'A node shows', 'Scan lines', 'Light', 'Notices'])
    expect([...html(FIRST).matchAll(/aria-pressed/g)]).toHaveLength(11)
    expect(on(FIRST)).toEqual(['Down', 'Full', 'On', 'As the computer', 'Off'])
    expect(on({ direction: 'right', shows: 'compact', lines: 'off', light: 'night', notices: 'off' })).toEqual(['Right', 'Compact', 'Off', 'Night', 'Off'])
    expect(html(FIRST)).toContain('Reset view')
  })

  /** Every button in it, by its text, with what a click does. */
  function clicks(options: Options) {
    const chosen: Partial<Options>[] = []
    const found: [name: string, click: () => void][] = []
    const look = (part: ReactNode): void => {
      if (Array.isArray(part)) return part.forEach(look)
      const { type, props } = (part ?? {}) as ReactElement<{ children?: ReactNode; onClick?: () => void }>
      if (typeof type === 'function') look((type as (p: typeof props) => ReactNode)(props))
      else if (type === 'button') found.push([String(props.children), props.onClick!])
      else if (props) look(props.children)
    }
    look(ViewKey({ options, notices: { on: false, why: null }, choose: (change) => void chosen.push(change) }))
    return { found, chosen }
  }

  it('chooses the position that is pressed, and "Reset view" the first ones', () => {
    const { found, chosen } = clicks({ direction: 'right', shows: 'compact', lines: 'off', light: 'day', notices: 'on' })
    for (const [, click] of found) click()
    expect(found.map(([name], i) => [name, chosen[i]])).toEqual([
      ['Down', { direction: 'down' }], ['Right', { direction: 'right' }], ['Full', { shows: 'full' }], ['Compact', { shows: 'compact' }],
      ['On', { lines: 'on' }], ['Off', { lines: 'off' }], ['Night', { light: 'night' }], ['Daylight', { light: 'day' }], ['As the computer', { light: 'computer' }],
      // What she asked to be told of isn't the look, so it stays, and stands after the key.
      ['Reset view', LOOK], ['Off', { notices: 'off' }], ['On', { notices: 'on' }],
    ])
  })
})

describe('the light', () => {
  afterEach(() => vi.unstubAllGlobals())
  /** A computer whose setting can change. */
  function computer(day: boolean) {
    const listeners = new Set<() => void>()
    const media = { matches: day, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) }
    vi.stubGlobal('window', { matchMedia: () => media })
    const page = { dataset: {}, style: {} } as unknown as HTMLElement
    return { page, listeners, turn: (to: boolean) => ((media.matches = to), listeners.forEach((f) => f())) }
  }

  it('is the computer\'s, also when that changes, until another is chosen', () => {
    const { page, listeners, turn } = computer(true)
    const end = follow('computer', page)
    expect([page.dataset.theme, page.style.colorScheme]).toEqual(['day', 'light'])
    turn(false)
    expect([page.dataset.theme, page.style.colorScheme]).toEqual(['night', 'dark'])
    end()
    expect(listeners.size).toBe(0)
  })
  it.each([['night', true], ['day', false]] as const)('is %s whatever the computer has', (light, day) => {
    const { page, turn } = computer(day)
    follow(light, page)
    turn(day)
    expect(page.dataset.theme).toBe(light)
  })
})

describe('a compact node', () => {
  const at = '2030-01-01T10:00:00Z'
  const now = Date.parse(at) + 120_000
  const activity = { calls: [{ name: 'Bash', at, end: null }], lastHour: 1, strip: [3], exchanges: [], others: 0, lastWrote: null } as Activity
  const spent = { tokens: 5000, cost: 1 } as unknown as Spent
  const node = (change: Partial<TreeNode> = {}): TreeNode => ({
    id: 'Ada', type: 'agent', name: 'Ada', role: 'Coder', status: 'busy', since: at, summary: { state: 'trouble', open: 3, trouble: 1, merged: 2 },
    holds: { sessions: [], pulls: [], merged: [], issues: [] }, children: [], ...change,
  })
  const html = (shows: Options['shows'], n = node()) =>
    renderToStaticMarkup(<NodeText node={n} needs={1} activity={activity} spent={spent} now={now} shows={shows} />)
  const part = (text: string, name: string) => text.match(new RegExp(`<(span|div) class="${name}">.*?(?=<(?:span|div) class="fr-(?:doing|strip|words|spent)|$)`))?.[0]

  it('leaves what it does, its day and its spending', () => {
    for (const gone of ['fr-doing', 'fr-strip', 'fr-spent', 'Bash']) {
      expect(html('full'), gone).toContain(gone)
      expect(html('compact'), gone).not.toContain(gone)
    }
  })
  it.each([
    node(),
    node({ summary: { state: 'none', open: 0, trouble: 0, merged: 0 }, status: 'idle' }),
    node({ summary: { state: 'merged', open: 0, trouble: 0, merged: 2 }, status: 'closed' }),
    node({ summary: { state: 'none', open: 0, trouble: 0, merged: 0 }, status: 'closed' }),
  ])('has the same name, state, words and colour: $status, $summary.state', (n) => {
    expect(part(html('compact', n), 'fr-node-top')).toBe(part(html('full', n), 'fr-node-top'))
    expect(part(html('compact', n), 'fr-words')).toBe(part(html('full', n), 'fr-words'))
    expect(part(html('full'), 'fr-words')).toContain('in trouble')
    // The frame takes no option at all.
    expect(nodeClass.length).toBe(2)
  })
})
