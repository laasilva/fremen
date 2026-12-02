import type { ReactNode } from 'react'

/** A section's heading. Its count comes with it, so that the sum is read before the list. */
export const Heading = ({ children, count }: { children: ReactNode; count?: string | number }) => (
  <div className="fr-section">
    <h3>{children}</h3>
    {count !== undefined && <b>{count}</b>}
  </div>
)
