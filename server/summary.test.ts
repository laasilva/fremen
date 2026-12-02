import { expect, it } from 'vitest'
import type { MergedPull, OpenPull } from './events.ts'
import { summarise } from './summary.ts'

const open = (change: Partial<OpenPull> = {}) =>
  ({ checks: { state: 'passed', at: null, dated: 'check' }, conflicts: false, ...change }) as OpenPull
const merged = {} as MergedPull
const failed = open({ checks: { state: 'failed', at: null, dated: 'check' } })

it.each([
  ['all merged', [], [merged, merged, merged], { state: 'merged', open: 0, trouble: 0, merged: 3 }],
  ['two merged, one pending', [open()], [merged, merged], { state: 'pending', open: 1, trouble: 0, merged: 2 }],
  ['none', [], [], { state: 'none', open: 0, trouble: 0, merged: 0 }],
  ['a failed check', [open(), failed], [], { state: 'trouble', open: 2, trouble: 1, merged: 0 }],
  ['a conflict', [open({ conflicts: true })], [merged], { state: 'trouble', open: 1, trouble: 1, merged: 1 }],
] as [string, OpenPull[], MergedPull[], object][])('sums up %s', (_, pulls, done, summary) =>
  expect(summarise(pulls, done)).toEqual(summary),
)
