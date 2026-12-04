import { describe, expect, it } from 'vitest'
import type { Source } from '../../server/events.ts'
import { CANVAS, gone, Steps, viewOf, type View } from './steps.ts'

const panel = (node: string): View => ({ node, forYou: false, inside: null })
const talk = (node: string, id: string): View => ({ ...panel(node), inside: { what: 'talk', id } })
const facts = (node: string, id: string): View => ({ ...panel(node), inside: { what: 'facts', id } })

/** A browser's history: going back is asked for, and happens later. */
function browser(before: unknown[] = [null]) {
  const entries = [...before]
  let at = entries.length - 1
  let asked = 0
  let shown: View = viewOf(entries[at])
  const history = {
    get state() {
      return entries[at]
    },
    pushState(state: unknown) {
      entries.splice(++at, Infinity, state)
    },
    replaceState(state: unknown) {
      entries[at] = state
    },
    back: () => void asked++,
  }
  const steps = new Steps(history, (v) => (shown = v))
  const move = (by: number) => {
    at += by
    if (at < 0) throw new Error('It left the page.')
    steps.moved(entries[at])
  }
  return {
    steps,
    /** What was asked happens. */
    settle: () => {
      while (asked > 0) {
        asked--
        move(-1)
      }
    },
    backButton: () => move(-1),
    forwardButton: () => move(1),
    shown: () => shown,
    depth: () => at,
  }
}

describe('the browser\'s back button and Escape', () => {
  it.each([
    ['a conversation', talk('Ada', 'Grace')],
    ['a pull request\'s facts', facts('Ada', 'example/app#1')],
  ])('leave %s, then the panel, in the same steps', (_, inside) => {
    const button = browser()
    const escape = browser()
    const seen = [button, escape].map((b) => {
      b.steps.go(panel('Ada'))
      b.steps.go(inside)
      return [0, 1].map(() => {
        if (b === button) b.backButton()
        else {
          b.steps.back()
          b.settle()
        }
        return b.shown()
      })
    })
    expect(seen[0]).toEqual([panel('Ada'), CANVAS])
    expect(seen[1]).toEqual(seen[0])
    expect([button.depth(), escape.depth()]).toEqual([0, 0])
  })

  it('never leave the page when Escape is pressed again and again', () => {
    const b = browser()
    b.steps.go(panel('Ada'))
    for (let i = 0; i < 3; i++) b.steps.back()
    b.settle()
    b.steps.back()
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([CANVAS, 0])
  })

  it('go from another node\'s panel to the canvas, not to the panel before it', () => {
    const b = browser()
    b.steps.go(panel('Ada'))
    b.steps.go(panel('Grace'))
    expect(b.depth()).toBe(1)
    b.steps.go(talk('Grace', 'Ada'))
    b.steps.go(panel('Alan'))
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([panel('Alan'), 1])
    b.backButton()
    expect(b.shown()).toEqual(CANVAS)
  })

  it('open the node pressed while the browser is on its way', () => {
    const b = browser()
    b.steps.go(panel('Ada'))
    b.steps.back()
    b.steps.go(panel('Grace'))
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([panel('Grace'), 1])
  })

  it('have a panel between the canvas and what is inside it, however it was opened', () => {
    const b = browser()
    b.steps.go(panel('Ada'))
    b.steps.back()
    b.steps.go(facts('Ada', 'x'))
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([facts('Ada', 'x'), 2])
    b.backButton()
    expect(b.shown()).toEqual(panel('Ada'))
  })

  it('work after a reload and with the forward button', () => {
    const b = browser([null, { view: panel('Ada') }, { view: talk('Ada', 'Grace') }])
    b.steps.back()
    b.settle()
    expect(b.shown()).toEqual(panel('Ada'))
    b.forwardButton()
    expect(b.shown()).toEqual(talk('Ada', 'Grace'))
  })
})

describe('"For you"', () => {
  const list: View = { node: null, forYou: true, inside: null }
  const row = (id: string): View => ({ ...list, inside: { what: 'facts', id } })

  it('is one step from the canvas, and the facts of a row one more, however many were gone through', () => {
    const b = browser()
    b.steps.go(list)
    for (const id of ['x', 'y', 'z']) b.steps.go(row(id))
    expect([b.shown(), b.depth()]).toEqual([row('z'), 2])
    b.steps.back()
    b.settle()
    expect(b.shown()).toEqual(list)
    b.backButton()
    expect([b.shown(), b.depth()]).toEqual([CANVAS, 0])
  })

  it('takes the place of a node\'s panel, and a node\'s panel takes its place', () => {
    const b = browser()
    b.steps.go(panel('Ada'))
    b.steps.go(facts('Ada', 'x'))
    b.steps.go(list)
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([list, 1])
    b.steps.go(row('x'))
    b.steps.go(panel('Grace'))
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([panel('Grace'), 1])
  })

  it('has the list between the canvas and the facts, when it is on its way out', () => {
    const b = browser()
    b.steps.go(list)
    b.steps.back()
    b.steps.go(row('x'))
    b.settle()
    b.backButton()
    expect(b.shown()).toEqual(list)
  })

  it('is kept over a reload', () => {
    expect(viewOf({ view: row('x') })).toEqual(row('x'))
    expect(viewOf({ view: { ...row('x'), node: 'Ada' } })).toEqual(row('x'))
    expect(viewOf({ view: { node: 'Ada', item: 'x', inside: null } })).toEqual(panel('Ada'))
  })
})

describe('what is open', () => {
  const there = new Set(['pull:example/app#1', 'issue:example/app#2'])
  const pull = (n: number) => facts('Ada', `pull:example/app#${n}`)
  const issue = (n: number) => facts('Ada', `issue:example/app#${n}`)
  const sources = (github: string | null, issues: string | null) =>
    [{ id: 'github', lastReadAt: github }, { id: 'issues', lastReadAt: issues }] as Source[]
  const both = sources('2030', '2030')

  it('has gone when it is no longer there, a pull request or an issue', () => {
    expect([1, 3].map((n) => gone(pull(n), there, both))).toEqual([false, true])
    expect([2, 3].map((n) => gone(issue(n), there, both))).toEqual([false, true])
    expect([gone(talk('Ada', 'Grace'), there, both), gone(panel('Ada'), there, both)]).toEqual([false, false])
  })

  it('has not gone because a hub that just started has read nothing yet', () => {
    const nothing = new Set<string>()
    expect([gone(pull(1), nothing, sources(null, null)), gone(issue(2), nothing, sources(null, null))]).toEqual([false, false])
    // The pull requests come first, and the issues in an answer of their own.
    expect([gone(pull(1), nothing, sources('2030', null)), gone(issue(2), nothing, sources('2030', null))]).toEqual([true, false])
    expect([gone(pull(1), nothing, sources(null, '2030')), gone(issue(2), nothing, sources(null, '2030'))]).toEqual([false, true])
    expect(gone(pull(1), nothing, [])).toBe(false)
  })

  it('has not gone while the page waits for the first list, though the hub has read both', () => {
    expect([gone(pull(1), null, both), gone(issue(2), null, both)]).toEqual([false, false])
  })
})

it('reads a history entry it did not write as the canvas', () => {
  for (const state of [null, 1, {}, { view: null }, { view: { node: 3 } }]) expect(viewOf(state)).toEqual(CANVAS)
  expect(viewOf({ view: { node: 'Ada', inside: { what: 'else', id: 'x' } } })).toEqual(panel('Ada'))
})
