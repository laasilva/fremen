import type { IncomingMessage } from 'node:http'

/** All that a request without a browser's sign-in gets of the hub. */
export const UNSIGNED = 'Run ./fremen.sh open on the computer that runs the hub.'

/** What a request gets while the hub is still reading its sign-in, as it starts. The page tries again. */
export const STARTING = 'Fremen is starting: try again in a moment.'

/**
 * The one wall around the token in the page's storage: only the page's own files run, and nothing it
 * fetches leaves the hub. `default-src 'self'` covers scripts, styles and fetches alike, with no inline
 * script and no eval, and no other source is named, so none can be loosened on its own.
 */
export const POLICY = "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

/** The token a request carries in `Authorization: Bearer`, which another page can't add. */
export function tokenOf(request: IncomingMessage): string | null {
  const said = request.headers.authorization
  const m = said ? /^Bearer ([A-Za-z0-9_-]{1,128})$/.exec(said) : null
  return m?.[1] ?? null
}

/**
 * Why a request that would change something is refused, or null. On top of a signed-in token, it must be
 * a POST of JSON from the hub's own page, said by both its Origin and the browser's own mark.
 */
export function refusedAct(request: IncomingMessage, origins: string[]): string | null {
  if (request.method !== 'POST') return 'An act is a POST.'
  if (!/^application\/json(;|$)/.test(request.headers['content-type'] ?? '')) return 'An act sends JSON.'
  const origin = request.headers.origin
  if (!origin || !origins.includes(origin.toLowerCase())) return "An act comes from the hub's own page."
  if (request.headers['sec-fetch-site'] !== 'same-origin') return "An act comes from the hub's own page."
  return null
}

/** Reads a small JSON body, or null when it is too long or not JSON. */
export function bodyOf(request: IncomingMessage, longest = 1024): Promise<unknown> {
  return new Promise((resolve) => {
    let heard = ''
    request.on('data', (d) => {
      heard += d
      if (heard.length > longest) {
        resolve(null)
        request.destroy()
      }
    })
    request.on('end', () => {
      try {
        resolve(JSON.parse(heard))
      } catch {
        resolve(null)
      }
    })
    request.on('error', () => resolve(null))
  })
}
