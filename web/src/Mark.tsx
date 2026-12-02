/** The designer's marks, so a colour is never the only thing that says where an agent stands. */
const DRAWN = {
  trouble: (
    <>
      <path d="M8 2.2 14.3 13.5H1.7Z" />
      <path d="M8 6.5v3.4M8 11.6v.2" />
    </>
  ),
  pending: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M8 4.6V8l2.3 1.5" />
    </>
  ),
  merged: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="m5.2 8.2 2 2 3.6-4" />
    </>
  ),
  out: <path d="M6 3h7v7M13 3 4 12" />,
  caret: <path d="M6 3.5 10.5 8 6 12.5" />,
}

/** Decoration for the words beside it, which say the same. */
export const Mark = ({ of }: { of: keyof typeof DRAWN }) => (
  <svg className="fr-ic" data-mark={of} viewBox="0 0 16 16" aria-hidden="true">
    {DRAWN[of]}
  </svg>
)

/** Solid amber with its diamond is the owner's, and nothing else on the page is solid amber. */
export const ForYou = ({ text }: { text: string }) => (
  <span className="fr-you">
    <span className="diamond">◆</span> {text}
  </span>
)

/** A link to GitHub, as the arrow of a row. Its name says which one, for who hears the links in a list. */
export const Out = ({ url, title }: { url: string; title: string }) => (
  <a
    className="fr-row-out"
    href={url}
    target="_blank"
    rel="noreferrer"
    title="Open on GitHub"
    aria-label={`Open on GitHub: ${title}`}
  >
    <Mark of="out" />
  </a>
)
