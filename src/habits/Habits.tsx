import { toggleRoutine } from '../data/actions'
import { addDays, DAY_NAMES, weekday } from '../data/dates'
import { choreDueIn, habitRun, lastDone, routineDone } from '../data/plan'
import { db, live } from '../data/store'
import type { DB, Routine } from '../data/types'
import { Check, Empty } from '../ui/parts'
import { tick } from '../ui/sound'
import { useGlide } from '../ui/useGlide'
import { open, useToday } from '../ui/ui'

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

export function choreMeta(d: DB, r: Routine, today: string) {
  if (!lastDone(d, r.id)) return 'Not done yet'
  const n = choreDueIn(d, r, today)
  if (n < 0) return `${days(-n)} overdue`
  return n === 0 ? 'Due today' : `Due in ${days(n)}`
}

export const habitMeta = (d: DB, r: Routine, today: string) => {
  const run = habitRun(d, r, today)
  return run ? `${days(run)} running` : 'Start today'
}

function Week({ d, r, today }: { d: DB; r: Routine; today: string }) {
  return (
    <div className="habit-week">
      {[6, 5, 4, 3, 2, 1, 0].map((ago) => {
        const date = addDays(today, -ago)
        const name = DAY_NAMES[weekday(date)]
        const done = routineDone(d, r.id, date)
        return (
          <button type="button" key={date} aria-pressed={done} aria-label={`${r.title}, ${ago ? name : 'today'}`}
            className={`${r.days.includes(weekday(date)) ? '' : 'off'} ${ago ? '' : 'now-day'}`} onClick={() => { if (!done) tick(); toggleRoutine(r.id, date) }}>{name[0]}</button>
        )
      })}
    </div>
  )
}

export function Habits() {
  const d = db.use()
  const today = useToday()
  const page = useGlide()
  const all = live(d.routines)
  const habits = all.filter((r) => r.type === 'habit')
  const chores = all.filter((r) => r.type === 'chore').sort((a, b) => choreDueIn(d, a, today) - choreDueIn(d, b, today))
  return (
    <main className="page" ref={page}>
      <header className="page-head"><h1>Habits</h1></header>
      <section>
        <h2>Daily</h2>
        {habits.length ? (
          <ul className="habits">
            {habits.map((r) => (
              <li key={r.id} className="panel">
                <button type="button" className="habit-head" onClick={() => open({ type: 'routine', id: r.id })}>
                  <span className="row-title">{r.title}</span>
                  <span className="habit-run"><b>{habitRun(d, r, today)}</b>{habitRun(d, r, today) === 1 ? 'day' : 'days'}</span>
                </button>
                <Week d={d} r={r} today={today} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty action="Add a habit" onAction={() => open({ type: 'routine', preset: { type: 'habit' } })}>
            Meditation, reading, training. Missing one day is forgiven, missing two in a row ends the run.
          </Empty>
        )}
      </section>
      <section>
        <h2>Chores</h2>
        {chores.length ? (
          <ul className="rows">
            {chores.map((r) => {
              const done = routineDone(d, r.id, today)
              return (
                <li key={r.id} className={done ? 'row row-done' : 'row'}>
                  <Check done={done} label={r.title} onClick={() => toggleRoutine(r.id, today)} />
                  <button type="button" className="row-main" onClick={() => open({ type: 'routine', id: r.id })}>
                    <span className="row-title">{r.title}</span>
                    <span className={choreDueIn(d, r, today) < 0 ? 'row-meta late' : 'row-meta'}>{choreMeta(d, r, today)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty action="Add a chore" onAction={() => open({ type: 'routine', preset: { type: 'chore' } })}>
            Cleaning your room, laundry. A chore comes back a set number of days after you last did it.
          </Empty>
        )}
      </section>
    </main>
  )
}
