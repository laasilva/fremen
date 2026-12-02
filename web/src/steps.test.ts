import { describe, expect, it } from 'vitest'
import { itemOf } from './holding.ts'
import type { TreeNode } from '../../server/events.ts'
import { CANVAS, gone, Steps, viewOf, type View } from './steps.ts'

const panel = (node: string, item: string | null = null): View => ({ node, item, inside: null })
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
      b.steps.go(panel('Ada', 'x'))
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
    expect(seen[0]).toEqual([panel('Ada', 'x'), CANVAS])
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
    b.steps.go(panel('Alan', 'x'))
    b.settle()
    expect([b.shown(), b.depth()]).toEqual([panel('Alan', 'x'), 1])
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

it('knows when the pull request whose facts are open is no longer held', () => {
  const ada = { holds: { pulls: [{ repository: 'example/app', number: 1 }] } } as unknown as TreeNode
  const id = (n: number) => facts('Ada', itemOf('pull', { repository: 'example/app', number: n } as never))
  expect(gone(id(1), ada)).toBe(false)
  expect(gone(id(2), ada)).toBe(true)
  expect([gone(talk('Ada', 'Grace'), ada), gone(panel('Ada'), ada), gone(id(2), null)]).toEqual([false, false, false])
})

it('reads a history entry it did not write as the canvas', () => {
  for (const state of [null, 1, {}, { view: null }, { view: { node: 3 } }]) expect(viewOf(state)).toEqual(CANVAS)
  expect(viewOf({ view: { node: 'Ada', inside: { what: 'else', id: 'x' } } })).toEqual(panel('Ada'))
})
