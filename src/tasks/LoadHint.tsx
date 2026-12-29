import { duration, relativeDay } from '../data/dates'
import { dayLoad } from '../data/plan'
import { db } from '../data/store'
import { useNow, useToday } from '../ui/ui'

/** Says how full a day already is, at the moment you are about to add to it. */
export function LoadHint({ date, except }: { date: string; except?: string }) {
  const d = db.use()
  const today = useToday()
  const now = useNow()
  const { tasks, planned, inClass } = dayLoad(d, date, date === today ? now.getHours() * 60 + now.getMinutes() : 0, except)
  if (!tasks && !inClass) return null
  const day = relativeDay(date, today)
  const holds = [inClass && `${duration(inClass)} of class`, tasks && `${tasks} ${tasks === 1 ? 'task' : 'tasks'}${planned ? ` (${duration(planned)})` : ''}`]
  return <p className="hint">{day[0].toUpperCase() + day.slice(1)} already has {holds.filter(Boolean).join(' and ')}.</p>
}
