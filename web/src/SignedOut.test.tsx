import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { SignedOut } from './SignedOut.tsx'
import { UNSIGNED } from './signin.ts'

it("says the hub's own sentence, with the command set as one, and what opening it does", () => {
  const html = renderToStaticMarkup(<SignedOut />)
  expect(html.replace(/<[^>]+>/g, '')).toBe(`Fremen${UNSIGNED}It opens this page signed in. That opening works once, within a minute.`)
  expect(html).toContain('<code class="fr-mono">./fremen.sh open</code>')
  // Each of the quieter sentences is a piece of its own, which the style puts on its own line.
  expect(html).toContain('<span>It opens this page signed in.</span> <span>That opening works once, within a minute.</span>')
})

it("keeps the page's own measure, and leaves the panel's width to the panel", () => {
  const css = readFileSync(join(import.meta.dirname, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, name, body]) => ({ name: name!.trim(), body: body! }))
  const using = (token: string) => rules.filter((r) => r.body.includes(`var(${token})`)).map((r) => r.name)
  expect(using('--measure')).toEqual(['.fr-signed-out p'])
  // The panel that hangs from a key of the bar. The side panel's own width is the design's, in its bundle.
  expect(using('--panel-width')).toEqual(['.dropped'])
})
