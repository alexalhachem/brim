/** Reads dates, lengths and repeats at the end of what was typed: "Essay by Friday 45 min". */
import { addDays, parseDate, toDateString, weekday } from './dates'

export type Words = {
  /** What is left once the understood words are taken off. */
  title: string
  date?: string
  /** True after "due" or "by", false after "on", unknown otherwise. */
  isDeadline?: boolean
  minutes?: number
  /** The weekdays it repeats on, and the last day. */
  days?: number[]
  until?: string
}

const DAY = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?'
const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const atEnd = (pattern: string) => new RegExp(`^(.*?\\S)[\\s,]+(?:${pattern})[.,]?$`, 'i')
// The lead has to be tried with the date, or "by" would stay behind in the title.
const dated = (pattern: string) => atEnd(`(?:(due|by|until|on)\\s+)?(?:${pattern})`)

const HOURS = atEnd('(\\d{1,2}(?:[.,]\\d)?)\\s?(?:h|hrs?|hours?)(?:\\s?(\\d{1,2})(?:\\s?(?:m|mins?|minutes?))?)?')
const MINUTES = atEnd('(\\d{1,3})(?:m|\\s?(?:mins?|minutes?))')
const EVERY = atEnd(`(?:every\\s+(day|week|weekday|weekend|(?:${DAY})(?:(?:\\s*,\\s*|\\s+and\\s+|\\s+)(?:${DAY}))*)|(daily|weekly))`)
const NEAR = dated('(today|tonight|tomorrow|tmrw|next week)')
const IN = atEnd('in\\s+(\\d{1,2}|a)\\s+(day|week)s?')
const WEEKDAY = dated(`(?:(this|next)\\s+)?(${DAY})`)
const DAY_ONLY = atEnd('(due|by|until|on)\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)')
const DAY_MONTH = dated(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})(?:\\s+(\\d{4}))?`)
const MONTH_DAY = dated(`(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`)

/** "Read about the sun" and "Food for Friday" are names, not dates. */
const BELONGS_TO_TITLE = /(?:^|\s)(?:the|an?|of|and|or|my|your|our|to|with|for|from|about|in|at|every|each|last|due|by|until|on)$/i

const lead = (word?: string) => (word ? word.toLowerCase() !== 'on' : undefined)

function calendarDate(day: string, month: string, year: string | undefined, today: string) {
  const index = MONTHS.indexOf(month.slice(0, 3).toLowerCase())
  const make = (y: number) => {
    const d = new Date(y, index, Number(day), 12)
    return d.getMonth() === index && d.getDate() === Number(day) ? toDateString(d) : undefined
  }
  if (year) return make(Number(year))
  const thisYear = parseDate(today).getFullYear()
  const date = make(thisYear)
  return date && date < today ? make(thisYear + 1) : date
}

/** The next such weekday after today, or the one in the following calendar week. */
function nextWeekday(name: string, today: string, following: boolean) {
  const target = DAYS.indexOf(name.slice(0, 3).toLowerCase())
  const now = weekday(today)
  return addDays(today, following ? 7 - now + target : (target - now + 6) % 7 + 1)
}

/** The next day of the month with this number: "until the 15th". */
function dayOfMonth(day: number, today: string) {
  if (day < 1 || day > 31) return
  for (let n = 0; n < 62; n++) if (Number(addDays(today, n).slice(8)) === day) return addDays(today, n)
}

function repeatDays(words: string, today: string) {
  if (/^(day|daily)$/i.test(words)) return [0, 1, 2, 3, 4, 5, 6]
  if (/^weekday$/i.test(words)) return [0, 1, 2, 3, 4]
  if (/^weekend$/i.test(words)) return [5, 6]
  if (/^week/i.test(words)) return [weekday(today)]
  const named = words.toLowerCase().split(/[\s,]+/).map((w) => DAYS.indexOf(w.slice(0, 3))).filter((i) => i >= 0)
  return [...new Set(named)].sort()
}

export function readWords(text: string, today: string): Words | undefined {
  const found: Words = { title: text.trim() }
  const take = (rest: string, w: Omit<Words, 'title'>) => {
    Object.assign(found, w)
    found.title = rest.replace(/[\s,]+$/, '')
    return true
  }

  const step = () => {
    const t = found.title
    let m: RegExpMatchArray | null
    if (found.minutes === undefined) {
      if ((m = t.match(HOURS)) && !BELONGS_TO_TITLE.test(m[1])) return take(m[1], { minutes: Math.round(Number(m[2].replace(',', '.')) * 60) + Number(m[3] ?? 0) })
      if ((m = t.match(MINUTES)) && !BELONGS_TO_TITLE.test(m[1]) && Number(m[2])) return take(m[1], { minutes: Number(m[2]) })
    }
    if (found.days) return false
    // "every weekday until 15 Jan": the date read before was the end of it, not a deadline.
    if ((!found.date || found.isDeadline) && (m = t.match(EVERY))) return take(m[1], { days: repeatDays(m[2] ?? m[3], today), until: found.date, date: undefined, isDeadline: undefined })
    if (found.date) return false
    if ((m = t.match(IN))) return take(m[1], { date: addDays(today, (m[2] === 'a' ? 1 : Number(m[2])) * (/week/i.test(m[3]) ? 7 : 1)) })
    if ((m = t.match(NEAR)) && !BELONGS_TO_TITLE.test(m[1])) {
      const word = m[3].toLowerCase()
      const date = word === 'next week' ? nextWeekday('mon', today, true) : word.startsWith('to') && word !== 'tomorrow' ? today : addDays(today, 1)
      return take(m[1], { date, isDeadline: lead(m[2]) })
    }
    if ((m = t.match(DAY_ONLY)) && !BELONGS_TO_TITLE.test(m[1])) {
      const date = dayOfMonth(Number(m[3]), today)
      if (date) return take(m[1], { date, isDeadline: lead(m[2]) })
    }
    const c = t.match(DAY_MONTH) ?? undefined
    if (c && !BELONGS_TO_TITLE.test(c[1])) {
      const date = calendarDate(c[3], c[4], c[5], today)
      if (date) return take(c[1], { date, isDeadline: lead(c[2]) })
    }
    if ((m = t.match(MONTH_DAY)) && !BELONGS_TO_TITLE.test(m[1])) {
      const date = calendarDate(m[4], m[3], m[5], today)
      if (date) return take(m[1], { date, isDeadline: lead(m[2]) })
    }
    if ((m = t.match(WEEKDAY)) && !BELONGS_TO_TITLE.test(m[1])) return take(m[1], { date: nextWeekday(m[4], today, m[3]?.toLowerCase() === 'next'), isDeadline: lead(m[2]) })
    return false
  }
  while (step());
  return found.date || found.minutes || found.days ? found : undefined
}
