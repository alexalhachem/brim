import { moveToTomorrow, removeWithUndo, skip, toggleHabit, toggleStar, toggleTask } from '../data/actions'
import { addDays } from '../data/dates'
import { byUrgency, dayPlan, MAX_PRIORITIES, openTasks, waitsWithExam } from '../data/plan'
import { db, put } from '../data/store'
import { LoadHint } from '../tasks/LoadHint'
import { taskMeta } from '../tasks/TaskRow'
import { Check, SheetFrame } from '../ui/parts'
import { tick } from '../ui/sound'
import { close, useNow, useToday } from '../ui/ui'

/** The day closes only once every open task has an answer. That is the discipline: decide, never ignore. */
export function CloseDay() {
  const d = db.use()
  const now = useNow()
  const today = useToday()
  const tomorrow = addDays(today, 1)
  // A minimum day hides the rest, but closing still asks about it.
  const full = { ...d, days: d.days.filter((x) => x.id !== today) }
  const p = dayPlan(full, today, now)
  const candidates = openTasks(d, today).filter((t) => !p.tasks.some((x) => x.id === t.id) && !waitsWithExam(d, t, tomorrow)).sort(byUrgency(tomorrow)).slice(0, 12)
  const picked = candidates.filter((t) => t.star === tomorrow).length

  const finish = () => {
    put('days', { id: today, closed: true })
    close()
    window.scrollTo({ top: 0 })
  }

  return (
    <SheetFrame title="Close the day">
      {!!p.tasks.length && (
        <section>
          <h3>Decide on what is left</h3>
          <ul className="decide">
            {p.tasks.map((t) => (
              <li key={t.id}>
                <span className="row-title">{t.title}</span>
                <span className="row-meta">{taskMeta(d, t, today)}</span>
                <div>
                  <button type="button" onClick={() => { tick(); toggleTask(t, today) }}>Done</button>
                  <button type="button" onClick={() => moveToTomorrow(t, today)}>Tomorrow</button>
                  {t.repeat
                    ? <button type="button" onClick={() => skip(t, today)}>Skip</button>
                    : <button type="button" onClick={() => removeWithUndo('tasks', t.id, `"${t.title}"`)}>Delete</button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!p.habits.length && (
        <section>
          <h3>Did you do these?</h3>
          <ul className="rows">
            {p.habits.map((h) => (
              <li key={h.id} className="row">
                <Check done={false} label={h.title} onClick={() => toggleHabit(h.id, today)} />
                <span className="row-main"><span className="row-title">{h.title}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!candidates.length && (
        <section>
          <h3>Tomorrow's priorities</h3>
          <p className="hint">{picked ? `${picked} of ${MAX_PRIORITIES} picked.` : `Pick up to ${MAX_PRIORITIES}. They come first tomorrow.`}</p>
          <LoadHint date={tomorrow} />
          <ul className="rows">
            {candidates.map((t) => (
              <li key={t.id} className="row">
                <Check done={t.star === tomorrow} label={`${t.title}, priority tomorrow`} onClick={() => toggleStar(t, tomorrow)} />
                <span className="row-main"><span className="row-title">{t.title}</span><span className="row-meta">{taskMeta(d, t, today)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="sheet-foot">
        <button type="button" className="button button-big" disabled={!!p.tasks.length} onClick={finish}>Close the day</button>
        {!!p.tasks.length && <p className="hint">{p.tasks.length === 1 ? 'One task still needs' : `${p.tasks.length} tasks still need`} a decision.</p>}
      </div>
    </SheetFrame>
  )
}
