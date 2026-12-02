/** The two lights of the look. The page follows the computer until the owner has decided on a switch. */
export function followTheComputer(page: HTMLElement = document.documentElement): void {
  const day = window.matchMedia('(prefers-color-scheme: light)')
  const set = () => {
    page.dataset.theme = day.matches ? 'day' : 'night'
    // The browser's own parts, such as scroll bars.
    page.style.colorScheme = day.matches ? 'light' : 'dark'
  }
  set()
  day.addEventListener('change', set)
}

/** Read when something is about to move, so a change on the computer holds at once. */
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
