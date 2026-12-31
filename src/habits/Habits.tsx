import { toggleHabit } from '../data/actions'
import { daysLabel, weekday } from '../data/dates'
import { habitDone, habitRun } from '../data/plan'
import { db, live } from '../data/store'
import type { DB, Habit } from '../data/types'
import { Check, Empty } from '../ui/parts'
import { useGlide } from '../ui/useGlide'
import { open, useToday } from '../ui/ui'

export const habitMeta = (d: DB, h: Habit, today: string) => {
  const run = habitRun(d, h, today)
  return run > 1 ? `${run} in a row` : run ? 'started' : 'start today'
}

/** One habit, ticked off for today like a task. The number is how many times in a row it was done. */
function HabitRow({ d, habit, today, on }: { d: DB; habit: Habit; today: string; on: boolean }) {
  const run = habitRun(d, habit, today)
  return (
    <li className="row">
      {on && <Check done={habitDone(d, habit.id, today)} label={habit.title} onClick={() => toggleHabit(habit.id, today)} />}
      <button type="button" className={on ? 'row-main habit' : 'row-main habit habit-off'} onClick={() => open({ type: 'habit', id: habit.id })}>
        <span className="habit-name"><span className="row-title">{habit.title}</span><span className="row-meta">{daysLabel(habit.days)}</span></span>
        {run > 0 && <span className="habit-run"><b>{run}</b>in a row</span>}
      </button>
    </li>
  )
}

export function Habits() {
  const d = db.use()
  const today = useToday()
  const page = useGlide()
  const habits = live(d.habits)
  const isOn = (h: Habit) => h.days.includes(weekday(today)) || habitDone(d, h.id, today)
  const on = habits.filter(isOn)
  const off = habits.filter((h) => !isOn(h))
  return (
    <main className="page" ref={page}>
      <header className="page-head"><h1>Habits</h1></header>
      {!habits.length && (
        <Empty action="Add a habit" onAction={() => open({ type: 'habit' })}>
          What you want to keep doing for yourself, like reading, training or meditating. Tick it off each day and watch the count grow.
        </Empty>
      )}
      {!!on.length && <section><h2>Today</h2><ul className="rows">{on.map((h) => <HabitRow key={h.id} d={d} habit={h} today={today} on />)}</ul></section>}
      {!!off.length && <section><h2>Not today</h2><ul className="rows">{off.map((h) => <HabitRow key={h.id} d={d} habit={h} today={today} on={false} />)}</ul></section>}
      {!!habits.length && <p className="on-sky page-note">Missing one day is fine. Missing two in a row starts the count again.</p>}
    </main>
  )
}
