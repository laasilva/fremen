/** What the server sends to the page. Types only, so the page can import them too. */

export type Source = {
  id: 'configuration' | 'sessions' | 'github'
  name: string
  /** What the configuration asks this source to cover, in words. */
  covers: string
  /** ISO time of the last successful read, or null when it has never been read. */
  lastReadAt: string | null
}

export type HubState = {
  startedAt: string
  /** When the server sent this state, so the page can tell a live stream from a stale one. */
  sentAt: string
  sources: Source[]
}

export type ServerEvents = { hub: HubState }
