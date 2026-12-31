/** A day runs until 4 am, so finishing something at 1 am still counts for the evening before. */
export const DAY_ENDS_AT = 4

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const pad = (n: number) => String(n).padStart(2, '0')

export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function dayOf(now: Date) {
  const d = new Date(now)
  d.setHours(d.getHours() - DAY_ENDS_AT)
  return toDateString(d)
}

/** Noon avoids daylight-saving edges. */
export const parseDate = (s: string) => new Date(`${s}T12:00:00`)

export function addDays(s: string, n: number) {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateString(d)
}

export const daysBetween = (from: string, to: string) =>
  Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000)

/** 0 = Monday ... 6 = Sunday */
export const weekday = (s: string) => (parseDate(s).getDay() + 6) % 7

/** The first of these weekdays from `from` on, that day included. */
export function firstOn(days: number[], from: string) {
  for (let n = 0; n < 7; n++) if (days.includes(weekday(addDays(from, n)))) return addDays(from, n)
  return from
}

/** "every day", "every weekday", "every Thursday", "every Mon, Wed and Fri" */
export function daysLabel(days: number[]) {
  const key = [...days].sort().join('')
  if (key === '0123456') return 'every day'
  if (key === '01234') return 'every weekday'
  if (key === '56') return 'every weekend'
  if (days.length === 1) return `every ${DAY_NAMES[days[0]]}`
  const names = [...days].sort().map((i) => DAY_NAMES[i].slice(0, 3))
  return `every ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

export const longDate = (s: string) =>
  parseDate(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export const minuteOf = (d: Date) => d.getHours() * 60 + d.getMinutes()

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const duration = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? (m ? `${h}\u00a0h\u00a0${m}\u00a0min` : `${h}\u00a0h`) : `${m}\u00a0min`
}

export function relativeDay(date: string, today: string) {
  const n = daysBetween(today, date)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  if (n > 1 && n < 7) return DAY_NAMES[weekday(date)].slice(0, 3)
  return parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function dueLabel(due: string, today: string) {
  const n = daysBetween(today, due)
  if (n < 0) return n === -1 ? '1 day late' : `${-n} days late`
  return `due ${relativeDay(due, today)}`
}
