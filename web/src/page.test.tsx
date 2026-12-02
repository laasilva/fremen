import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { HubPage } from './App.tsx'
import { ago } from './ago.ts'

const at = '2030-01-01T10:00:00.000Z'
const later = (s: number) => Date.parse(at) + s * 1000

it.each([
  [-2, '0 s ago'],
  [59, '59 s ago'],
  [60, '1 min ago'],
  [3 * 3600 + 120, '3 h 2 min ago'],
])('%i seconds later reads "%s"', (s, text) => expect(ago(at, later(s))).toBe(text))

it('shows each source and how fresh it is, and says when the stream is lost', () => {
  const hub = {
    startedAt: at,
    sentAt: at,
    sources: [
      { id: 'sessions' as const, name: 'Sessions', covers: '1 workspace folder', lastReadAt: null },
    ],
  }
  const html = renderToStaticMarkup(<HubPage hub={hub} connected={false} now={later(90)} />)
  expect(html).toContain('Not connected')
  expect(html).toContain('Last update 1 min ago')
  expect(html).toContain('Not read yet')
})
