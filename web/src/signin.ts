/**
 * The page's sign-in. The token is kept in this origin's storage, which no other port and no other page can
 * read, and sent in a header, which no other page can add. The content policy keeps every other script off.
 */
export { UNSIGNED } from '../../server/signin/gate.ts'

const KEY = 'fremen.token'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Fetch = typeof fetch

const gone = new Set<() => void>()
/** Called when the hub no longer takes this browser's token: it was forgotten, or never was. */
export function onSignedOut(then: () => void): () => void {
  gone.add(then)
  return () => gone.delete(then)
}
const signedOut = (store: Store) => {
  store.removeItem(KEY)
  for (const then of gone) then()
}

export const tokenIn = (store: Store = localStorage) => store.getItem(KEY)

/**
 * Takes the one-time code `./fremen.sh` put in the address, and wipes it from the address and from this
 * history entry at once, before anything is fetched. After the "#", or in the query when a system's
 * opener drops what follows a "#".
 */
export function takeCode(where: Pick<Location, 'hash' | 'search' | 'pathname'> = location, past: Pick<History, 'replaceState'> = history): string | null {
  const hash = /^#open=([A-Za-z0-9_-]{1,64})$/.exec(where.hash)?.[1] ?? null
  const query = new URLSearchParams(where.search).get('open')
  if (where.hash.startsWith('#open=') || query !== null) past.replaceState(null, '', where.pathname)
  return hash ?? (query && /^[A-Za-z0-9_-]{1,64}$/.test(query) ? query : null)
}

/** Spends the code for a token and keeps it. A spent or late code keeps whatever token was there. */
export async function signIn(code: string, store: Store = localStorage, get: Fetch = fetch): Promise<boolean> {
  try {
    const answer = await get('/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    if (!answer.ok) return false
    const { token } = (await answer.json()) as { token?: unknown }
    if (typeof token !== 'string') return false
    store.setItem(KEY, token)
    return true
  } catch {
    return false
  }
}

/** The code first, out of the address; then the sign-in. Nothing else is fetched before. */
export async function begin(where?: Pick<Location, 'hash' | 'search' | 'pathname'>, past?: Pick<History, 'replaceState'>, store: Store = localStorage, get: Fetch = fetch): Promise<boolean> {
  const code = takeCode(where, past)
  if (code) await signIn(code, store, get)
  return tokenIn(store) !== null
}

/** A fetch of the hub with this browser's token. A 401 means it is signed out, and the page says so. */
export async function ask(path: string, init: RequestInit = {}, store: Store = localStorage, get: Fetch = fetch): Promise<Response> {
  const token = tokenIn(store)
  const answer = await get(path, { ...init, headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } })
  if (answer.status === 401) signedOut(store)
  return answer
}

/**
 * Follows the hub's stream of events with the token, as `EventSource` can't send one. It reconnects after
 * an error or an end, waiting longer each time up to five seconds, so a page lives through a restart. On a
 * 401 it stops for good.
 */
export function follow(
  path: string,
  heard: (event: string, data: string) => void,
  state: (open: boolean) => void,
  store: Store = localStorage,
  get: Fetch = fetch,
  later: (then: () => void, ms: number) => unknown = setTimeout,
): () => void {
  let stopped = false
  let wait = 500
  let controller: AbortController | null = null
  const go = async () => {
    controller = new AbortController()
    try {
      // Asked for as `EventSource` asks, so that nothing between waits for the end of a stream that has none.
      const answer = await ask(path, { signal: controller.signal, cache: 'no-store', headers: { Accept: 'text/event-stream' } }, store, get)
      if (answer.status === 401) return state(false)
      if (!answer.ok || !answer.body) throw new Error('No stream.')
      state(true)
      wait = 500
      const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader()
      let text = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        text += value
        let end: number
        while ((end = text.indexOf('\n\n')) >= 0) {
          const block = text.slice(0, end)
          text = text.slice(end + 2)
          const event = /^event: (.*)$/m.exec(block)?.[1]
          const data = /^data: (.*)$/m.exec(block)?.[1]
          if (event && data !== undefined) heard(event, data)
        }
      }
    } catch {
      // Gone: the hub stopped, or the network between. It is tried again below.
    }
    if (stopped) return
    state(false)
    later(() => void (stopped || go()), wait)
    wait = Math.min(wait * 2, 5000)
  }
  void go()
  return () => {
    stopped = true
    controller?.abort()
  }
}
