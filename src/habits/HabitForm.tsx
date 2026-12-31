import { useState } from 'react'
import { removeWithUndo, toggleHabit } from '../data/actions'
import { addDays, DAY_NAMES, daysLabel, weekday } from '../data/dates'
import { habitDone } from '../data/plan'
import { db, put } from '../data/store'
import type { Habit } from '../data/types'
import { NewKind } from '../tasks/NewKind'
import { DayPicker, Field, SheetFrame } from '../ui/parts'
import { tick } from '../ui/sound'
import { close, useToday } from '../ui/ui'

export function HabitForm({ id, preset, still }: { id?: string; preset?: Partial<Habit>; still?: boolean }) {
  const d = db.use()
  const today = useToday()
  const old = d.habits.find((h) => h.id === id)
  const [h, setH] = useState<Partial<Habit>>(() => old ?? { days: [0, 1, 2, 3, 4, 5, 6], startedOn: today, ...preset })
  const [error, setError] = useState('')
  const set = (p: Partial<Habit>) => { setH((x) => ({ ...x, ...p })); setError('') }
  const days = h.days ?? []
  const save = () => {
    if (!h.title?.trim()) return setError('Give it a name first.')
    if (!days.length) return setError('Pick at least one day.')
    put('habits', { ...h, title: h.title.trim() })
    close()
  }
  return (
    <SheetFrame title={old ? 'Habit' : 'New'} action="Save" onSubmit={save} still={still}>
      {!old && <NewKind kind="habit" title={h.title} />}
      <Field label={old ? 'Name' : 'What do you want to keep up?'}><input autoFocus={!old} value={h.title ?? ''} enterKeyHint="done" onChange={(e) => set({ title: e.target.value })} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="field">
        <span className="field-label">Repeats on</span>
        <DayPicker value={days} onChange={(days) => set({ days })} />
        {!!days.length && <p className="hint">{capital(daysLabel(days))}, without an end. For something that ends, add a task instead.</p>}
      </div>
      {old && <LastDays habit={old} today={today} />}
      {old && <div className="sheet-foot"><button type="button" className="text-button" onClick={() => { removeWithUndo('habits', old.id, `"${old.title}"`); close() }}>Delete habit</button></div>}
    </SheetFrame>
  )
}

/** The days it was on, newest first, to correct one that was forgotten. */
function LastDays({ habit, today }: { habit: Habit; today: string }) {
  const d = db.use()
  return (
    <section>
      <h3>Last 7 days</h3>
      <p className="hint">Forgot to tick it off? Correct it here.</p>
      <ul className="rows rows-plain">
        {[0, 1, 2, 3, 4, 5, 6].map((ago) => {
          const date = addDays(today, -ago)
          const done = habitDone(d, habit.id, date)
          if (!done && !habit.days.includes(weekday(date))) return null
          return (
            <li key={date} className="row">
              <label className="switch">{['Today', 'Yesterday'][ago] ?? DAY_NAMES[weekday(date)]}
                <input type="checkbox" checked={done} onChange={() => { if (!done) tick(); toggleHabit(habit.id, date) }} />
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
