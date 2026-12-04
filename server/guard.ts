import type { IncomingMessage } from 'node:http'

/** The names the hub answers to, each with its port. A list, so another can be added on purpose. */
export const ownHosts = (port: number) => [`127.0.0.1:${port}`, `localhost:${port}`]

/**
 * Any web page a person opens can try to reach a local server, so a request is answered only when
 * it names this server and doesn't come from another page. Returns why it is refused, or null.
 */
export function refusal(request: IncomingMessage, own: string[]): string | null {
  const { host, origin } = request.headers

  // A name that merely resolves to 127.0.0.1 (DNS rebinding) arrives with its own Host.
  if (!host || !own.includes(host.toLowerCase())) return 'This host name is not the hub.'
  if (origin !== undefined && !own.some((h) => origin.toLowerCase() === `http://${h}`))
    return 'Another origin may not read the hub.'

  // Some requests from another page carry no Origin, such as an image or a script. Browsers mark
  // those here. Another port on this machine counts as "same-site". Following a link is allowed.
  const site = request.headers['sec-fetch-site']
  const followsLink =
    request.headers['sec-fetch-mode'] === 'navigate' &&
    request.headers['sec-fetch-dest'] === 'document'
  if ((site === 'cross-site' || site === 'same-site') && !followsLink)
    return 'Another page may not load the hub.'

  return null
}
