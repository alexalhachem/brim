import { Play, Settings, Timer } from 'lucide-react'
import { toggleRoutine, toggleTask } from '../data/actions'
import { duration, longDate, toMinutes } from '../data/dates'
import { closedRun, dayPlan } from '../data/plan'
import { db, live, put } from '../data/store'
import type { Routine } from '../data/types'
import { choreMeta, habitMeta } from '../habits/Habits'
import { taskMeta, TaskRow } from '../tasks/TaskRow'
import { Arc } from '../ui/Arc'
import { Check, DoneButton } from '../ui/parts'
import { open, useNow, useToday } from '../ui/ui'
import { start } from '../focus/timer'
import { unlockSound } from '../ui/sound'

export function Today() {
  const d = db.use()
  const now = useNow()
  const today = useToday()
  const p = dayPlan(d, today, now)
  const course = (id: string) => d.courses.find((c) => c.id === id)?.name ?? 'Class'
  const total = p.done + p.left
  const isNew = !live(d.tasks).length && !live(d.routines).length && !live(d.classes).length

  const nextTask = p.next?.type === 'task' ? p.next.task : undefined
  const nextRoutine = p.next?.type === 'routine' ? p.next.routine : undefined
  const tasks = p.tasks.filter((t) => t !== nextTask)
  const routines = p.routines.filter((r) => r !== nextRoutine)

  const routineRow = (r: Routine, done: boolean) => (
    <li key={r.id} className={done ? 'row row-done' : 'row'}>
      <Check done={done} label={r.title} onClick={() => toggleRoutine(r.id, today)} />
      <button type="button" className="row-main" onClick={() => open({ type: 'routine', id: r.id })}>
        <span className="row-title">{r.title}</span>
        {!done && <span className="row-meta">{r.type === 'habit' ? habitMeta(d, r, today) : choreMeta(d, r, today)}</span>}
      </button>
    </li>
  )

  const begin = (taskId: string, minutes: number) => {
    unlockSound()
    start('timer', minutes, taskId)
    open({ type: 'focus' })
  }

  return (
    <main className="page today">
      <header className="today-head">
        <p>{longDate(today)}</p>
        <button type="button" className="icon-button" aria-label="Focus timer" onClick={() => open({ type: 'focus' })}><Timer size={20} strokeWidth={1.7} /></button>
        <button type="button" className="icon-button" aria-label="Settings" onClick={() => open({ type: 'settings' })}><Settings size={20} strokeWidth={1.7} /></button>
      </header>

      <div className="gauge">
        <Arc value={p.closed ? 1 : p.level} label={`${p.done} of ${total} done today`} />
        {p.closed ? (
          <div className="gauge-text"><p className="gauge-word">Day closed</p><p>{closedSummary(p.done, closedRun(d, today))}</p></div>
        ) : total > 0 ? (
          <div className="gauge-text"><p className="gauge-number" key={p.done}>{p.done}<span>/{total}</span></p><p>{p.left ? 'done today' : 'all done today'}</p></div>
        ) : (
          <div className="gauge-text"><p className="gauge-word">{greeting(now)}</p></div>
        )}
      </div>

      <div className="now panel" key={p.closed ? 'closed' : nextTask?.id ?? nextRoutine?.id ?? (p.next?.type === 'class' ? p.next.slot.id : 'none')}>
        {p.closed ? (
          <>
            <h1>Nothing more to do</h1>
            <p className="now-meta">The rest can wait until tomorrow.</p>
            <div className="now-actions"><button type="button" className="button button-quiet" onClick={() => put('days', { id: today, closed: false })}>Reopen today</button></div>
          </>
        ) : p.next?.type === 'class' ? (
          <>
            <h1>{course(p.next.slot.courseId)}</h1>
            <p className="now-meta">
              {[p.next.slot.room, p.next.running ? `${duration(p.next.minutes)} left` : p.next.minutes ? `starts in ${duration(p.next.minutes)}` : 'starts now'].filter(Boolean).join(', ')}
            </p>
          </>
        ) : nextTask ? (
          <>
            <h1><button type="button" onClick={() => open({ type: 'task', id: nextTask.id })}>{nextTask.title}</button></h1>
            <p className="now-meta">{nextTask.firstStep ? `Start with: ${nextTask.firstStep}` : taskMeta(d, nextTask, today)}</p>
            <div className="now-actions">
              <DoneButton onDone={() => toggleTask(nextTask, today)} />
              <button type="button" className="button button-quiet" onClick={() => open({ type: 'focus', taskId: nextTask.id })}><Play size={17} strokeWidth={1.8} />Focus</button>
              <button type="button" className="round" aria-label="Just 5 min" onClick={() => begin(nextTask.id, 5)}><b>5</b>min</button>
            </div>
          </>
        ) : nextRoutine ? (
          <>
            <h1>{nextRoutine.title}</h1>
            <p className="now-meta">{nextRoutine.type === 'habit' ? habitMeta(d, nextRoutine, today) : choreMeta(d, nextRoutine, today)}</p>
            <div className="now-actions"><DoneButton onDone={() => toggleRoutine(nextRoutine.id, today)} /></div>
          </>
        ) : isNew ? (
          <>
            <h1>Set up your week</h1>
            <p className="now-meta">Enter your classes once. After that, this screen tells you what to do next, every day.</p>
            <div className="now-actions">
              <button type="button" className="button" onClick={() => open({ type: 'course' })}>Add a course</button>
              <button type="button" className="button button-quiet" onClick={() => open({ type: 'task', preset: { plan: today } })}>Add a task</button>
            </div>
            <button type="button" className="text-button" onClick={() => open({ type: 'routine' })}>Or start with a habit</button>
          </>
        ) : p.done ? (
          <>
            <h1>That was everything</h1>
            <p className="now-meta">Choose tomorrow's priorities and let the sun set.</p>
            <div className="now-actions"><button type="button" className="button" onClick={() => open({ type: 'close-day' })}>Close the day</button></div>
          </>
        ) : (
          <>
            <h1>Nothing set for today</h1>
            <p className="now-meta">Pull something forward, or take the day off on purpose.</p>
            <div className="now-actions"><button type="button" className="button" onClick={() => open({ type: 'task', preset: { plan: today } })}>Add a task</button></div>
          </>
        )}
      </div>

      {!p.closed && p.overloaded && (
        <p className="notice panel">You have planned {duration(p.planned)}, but only {duration(p.free)} is free before 22:00. Move something to tomorrow.</p>
      )}

      {!!p.classes.length && !p.closed && (
        <section>
          <h2>Classes</h2>
          <ul className="tiles">
            {p.classes.map((c) => (
              <li key={c.id}>
                <button type="button" className={toMinutes(c.end) <= p.minute ? 'tile tile-past' : 'tile'} onClick={() => open({ type: 'class', id: c.id })}>
                  <span className="tile-big">{c.start}</span>
                  <span className="row-title">{course(c.courseId)}</span>
                  <span className="row-meta">{[c.room, `until ${c.end}`].filter(Boolean).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!p.closed && !!tasks.length && <section><h2>{p.next?.type === 'class' ? 'To do' : 'Then'}</h2><ul className="rows">{tasks.map((t) => <TaskRow key={t.id} task={t} today={today} />)}</ul></section>}
      {!p.closed && !!routines.length && <section><h2>Habits and chores</h2><ul className="rows">{routines.map((r) => routineRow(r, false))}</ul></section>}
      {!p.closed && !p.minimum && !!p.comingUp.length && <section><h2>Coming up</h2><ul className="rows">{p.comingUp.map((t) => <TaskRow key={t.id} task={t} today={today} />)}</ul></section>}
      {!!p.done && (
        <section>
          <h2>Done</h2>
          <ul className="rows">
            {p.doneTasks.map((t) => <TaskRow key={t.id} task={t} today={today} />)}
            {p.doneRoutines.map((r) => routineRow(r, true))}
          </ul>
        </section>
      )}

      {!p.closed && !isNew && (
        <footer className="today-foot">
          {(p.left > 0 || !p.done) && <button type="button" className="button button-quiet" onClick={() => open({ type: 'close-day' })}>Close the day</button>}
          <button type="button" className="text-button" onClick={() => put('days', { id: today, minimum: !p.minimum })}>
            {p.minimum ? 'Back to the full day' : 'Rough day? Keep only the priorities'}
          </button>
        </footer>
      )}
    </main>
  )
}

const greeting = (now: Date) => (now.getHours() < 5 ? 'Good night' : now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening')

function closedSummary(done: number, run: number) {
  const things = done ? `${done} ${done === 1 ? 'thing' : 'things'} done.` : 'Rested.'
  return run > 1 ? `${things} ${run} days closed in a row.` : things
}
