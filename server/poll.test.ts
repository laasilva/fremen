import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { poll, slowerOnceRead } from './poll.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('asks again at the quick pace until an answer comes, and after one that failed', async () => {
  let readAt: Date | null = null
  // Two failures, an answer, a failure, an answer.
  const answers = [false, false, true, false, true, true]
  const asked: number[] = []
  const start = Date.now()
  const stop = poll(
    async () => {
      asked.push((Date.now() - start) / 1000)
      if (answers[asked.length - 1]) readAt = new Date()
    },
    slowerOnceRead(() => readAt, 120_000, 5),
  )
  await vi.advanceTimersByTimeAsync(2_000_000)
  stop()
  expect(asked).toEqual([0, 120, 240, 840, 960, 1560])
})

it('keeps one pace when it is given one, and stops', async () => {
  let asked = 0
  const stop = poll(async () => void asked++, 1000)
  await vi.advanceTimersByTimeAsync(2500)
  stop()
  await vi.advanceTimersByTimeAsync(5000)
  expect(asked).toBe(3)
})
