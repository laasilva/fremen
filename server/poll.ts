/** Runs a read now and then again `everyMs` after each one ends, so two never overlap. */
export function poll(read: () => Promise<void>, everyMs: number): () => void {
  let timer: NodeJS.Timeout | undefined
  let stopped = false
  const run = async () => {
    await read()
    if (!stopped) timer = setTimeout(run, everyMs)
  }
  void run()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
