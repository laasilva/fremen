/** How long it has been since a time, in words. Both clocks are this machine's. */
export function duration(iso: string, now: number): string {
  const seconds = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
  return `${Math.floor(hours / 24)} days`
}

/** On a row of a list, where the minutes past an hour only take room. */
export const roughly = (iso: string, now: number) => duration(iso, now).replace(/ h \d+ min$/, ' h')

/** How long ago, on a row of a list: the one way a row says it. */
export const roughlyAgo = (iso: string, now: number) => `${roughly(iso, now)} ago`

const isDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** The date of a time, such as "1 Dec", or null when it is today. */
export function dateOf(iso: string, now: number): string | null {
  const [at, today] = [new Date(iso), new Date(now)]
  if (isDay(at, today)) return null
  return DAY.format(at) + (at.getFullYear() === today.getFullYear() ? '' : ` ${at.getFullYear()}`)
}

export const timeOf = (iso: string) => TIME.format(new Date(iso))

/** A time by the clock, with its date when it isn't today. */
export const clock = (iso: string, now: number) =>
  [dateOf(iso, now), timeOf(iso)].filter(Boolean).join(', ')

export const ago = (iso: string, now: number) => `${duration(iso, now)} ago`
