/** The designer's marks, so a colour is never the only thing that says where an agent stands. */
const DRAWN = {
  trouble: (
    <>
      <path d="M8 2.2 14.3 13H1.7Z" />
      <path d="M8 6.4v3.2M8 11.3v.2" />
    </>
  ),
  pending: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M8 4.6V8l2.3 1.6" />
    </>
  ),
  merged: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M5.2 8.2l1.9 1.9 3.7-4" />
    </>
  ),
}

/** Decoration for the words beside it, which say the same. */
export const Mark = ({ of }: { of: keyof typeof DRAWN }) => (
  <svg className="mark" data-mark={of} viewBox="0 0 16 16" aria-hidden="true">
    {DRAWN[of]}
  </svg>
)
