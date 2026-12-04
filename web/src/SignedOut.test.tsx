import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { SignedOut } from './SignedOut.tsx'
import { UNSIGNED } from './signin.ts'

it("says the hub's own sentence, with the command set as one, and what opening it does", () => {
  const html = renderToStaticMarkup(<SignedOut />)
  expect(html.replace(/<[^>]+>/g, '')).toBe(`Fremen${UNSIGNED}It opens this page signed in. That opening works once, within a minute.`)
  expect(html).toContain('<code class="fr-mono">./fremen.sh open</code>')
})
