/** Reads dates, lengths and repeats at the end of what was typed: "Essay by Friday 45 min". */
import { addDays, parseDate, toDateString, weekday } from './dates'

export type Words = {
  /** What is left once the understood words are taken off. */
  title: string
  date?: string
  /** True after "due" or "by", false after "on", unknown otherwise. */
  isDeadline?: boolean
  minutes?: number
  weekly?: boolean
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
const EVERY = atEnd(`every\\s+(week|${DAY})`)
const NEAR = dated('(today|tonight|tomorrow|tmrw|next week)')
const IN = atEnd('in\\s+(\\d{1,2}|a)\\s+(day|week)s?')
const WEEKDAY = dated(`(?:(this|next)\\s+)?(${DAY})`)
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
    if (found.date || found.weekly) return false
    if ((m = t.match(EVERY))) return take(m[1], { weekly: true, date: /week/i.test(m[2]) ? undefined : nextWeekday(m[2], today, false) })
    if ((m = t.match(IN))) return take(m[1], { date: addDays(today, (m[2] === 'a' ? 1 : Number(m[2])) * (/week/i.test(m[3]) ? 7 : 1)) })
    if ((m = t.match(NEAR)) && !BELONGS_TO_TITLE.test(m[1])) {
      const word = m[3].toLowerCase()
      const date = word === 'next week' ? nextWeekday('mon', today, true) : word.startsWith('to') && word !== 'tomorrow' ? today : addDays(today, 1)
      return take(m[1], { date, isDeadline: lead(m[2]) })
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
  return found.date || found.minutes || found.weekly ? found : undefined
}
