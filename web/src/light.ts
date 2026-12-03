import type { Options } from './options.ts'

/** One of the two lights of the look, or the computer's for as long as it is followed. Returns its end. */
export function follow(light: Options['light'], page: HTMLElement = document.documentElement): () => void {
  const computer = window.matchMedia('(prefers-color-scheme: light)')
  const set = () => {
    const day = light === 'computer' ? computer.matches : light === 'day'
    page.dataset.theme = day ? 'day' : 'night'
    // The browser's own parts, such as scroll bars.
    page.style.colorScheme = day ? 'light' : 'dark'
  }
  set()
  if (light !== 'computer') return () => {}
  computer.addEventListener('change', set)
  return () => computer.removeEventListener('change', set)
}

/** Read when something is about to move, so a change on the computer holds at once. */
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
