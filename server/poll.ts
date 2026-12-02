/**
 * Runs a read now and then again `everyMs` after each one ends, so two never overlap. A function is asked
 * for the wait after each read.
 */
export function poll(read: () => Promise<void>, everyMs: number | (() => number)): () => void {
  let timer: NodeJS.Timeout | undefined
  let stopped = false
  const run = async () => {
    await read()
    if (!stopped) timer = setTimeout(run, typeof everyMs === 'number' ? everyMs : everyMs())
  }
  void run()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

/** The wait for what is read less often: `times` as long after an answer, and no longer after a failure. */
export function slowerOnceRead(readAt: () => Date | null, everyMs: number, times: number): () => number {
  let before = readAt()?.getTime()
  return () => {
    const now = readAt()?.getTime()
    const answered = now !== before
    before = now
    return answered ? everyMs * times : everyMs
  }
}
