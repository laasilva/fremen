import { useEffect, useState } from 'react'
import { onSignedOut, tokenIn, UNSIGNED } from './signin.ts'

/** All the page shows a browser that isn't signed in: how to open the hub, and nothing of it. */
export const SignedOut = () => (
  <main className="fr fr-signed-out">
    <h1 className="fr-wordmark">Fremen</h1>
    <p>{UNSIGNED}</p>
    <p className="quiet">It opens this page signed in. Each code works once, for a minute.</p>
  </main>
)

/** The page, or the sentence when the hub doesn't take this browser's sign-in. */
export function Gate({ children }: { children: React.ReactNode }) {
  const [out, setOut] = useState(() => tokenIn() === null)
  useEffect(() => onSignedOut(() => setOut(true)), [])
  return out ? <SignedOut /> : children
}
