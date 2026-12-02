import { expect, it } from 'vitest'
import type { MergedPull, OpenPull } from '../../server/events.ts'
import { keepVisit, readVisit, since } from './visit.ts'

const APP = 'example-org/example-app'
const open = (number: number) => ({ repository: APP, number }) as OpenPull
const merged = (number: number, mergedAt: string) => ({ repository: APP, number, mergedAt }) as MergedPull

it('says what merged, opened and left since the last visit', () => {
  const last = { at: '2030-01-02T10:00:00Z', open: [1, 2, 3].map((n) => `${APP}#${n}`) }
  const now = since(last, [open(1), open(4)], [
    merged(2, '2030-01-02T11:00:00Z'),
    merged(9, '2030-01-02T09:00:00Z'),
  ])
  expect(now).toEqual({ at: last.at, opened: [`${APP}#4`], merged: [`${APP}#2`], gone: [`${APP}#3`] })
})

it('keeps only references and a time in the browser, and survives a broken record', () => {
  const items = new Map<string, string>()
  const storage = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  } as unknown as Storage
  expect(readVisit(storage)).toBeNull()
  keepVisit(storage, [{ ...open(1), title: 'A title' }], '2030-01-01T00:00:00Z')
  expect([...items.values()].join()).not.toContain('A title')
  expect(readVisit(storage)).toEqual({ at: '2030-01-01T00:00:00Z', open: [`${APP}#1`] })
  items.set('fremen.lastVisit', '{')
  expect(readVisit(storage)).toBeNull()
})
