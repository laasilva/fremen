import { useEffect, useState } from 'react'
import { onSignedOut, tokenIn, UNSIGNED } from './signin.ts'

const COMMAND = './fremen.sh open'
const [before, after] = UNSIGNED.split(COMMAND)

/**
 * All the page shows a browser that isn't signed in: how to open the hub, and nothing of it. The hub's own
 * sentence, with the command set as one.
 */
export const SignedOut = () => (
  <main className="fr fr-signed-out">
    <h1 className="fr-wordmark">Fremen</h1>
    <p>
      {before}
      <code className="fr-mono">{COMMAND}</code>
      {after}
    </p>
    <p className="quiet">
      <span>It opens this page signed in.</span> <span>That opening works once, within a minute.</span>
    </p>
  </main>
)

/** The page, or the sentence when the hub doesn't take this browser's sign-in. */
export function Gate({ children }: { children: React.ReactNode }) {
  const [out, setOut] = useState(() => tokenIn() === null)
  useEffect(() => onSignedOut(() => setOut(true)), [])
  return out ? <SignedOut /> : children
}
