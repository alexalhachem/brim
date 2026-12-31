import { Play, Settings, Timer } from 'lucide-react'
import { useState } from 'react'
import { putOff, toggleHabit, toggleTask } from '../data/actions'
import { addDays, duration, longDate, toMinutes } from '../data/dates'
import { byUrgency, canWait, classesOn, dayPlan, focusedOn, openTasks } from '../data/plan'
import { db, live, put } from '../data/store'
import type { DB, Habit } from '../data/types'
import { habitMeta } from '../habits/Habits'
import { taskMeta, TaskRow } from '../tasks/TaskRow'
import { Arc } from '../ui/Arc'
import { Check, DoneButton } from '../ui/parts'
import { Swipe } from '../ui/Swipe'
import { useGlide } from '../ui/useGlide'
import { open, useNow, useToday } from '../ui/ui'
import { Flow } from './Flow'
import { start } from '../focus/timer'
import { unlockSound } from '../ui/sound'

export function Today() {
  const d = db.use()
  const now = useNow()
  const today = useToday()
  const p = dayPlan(d, today, now)
  const course = (id: string) => d.courses.find((c) => c.id === id)?.name ?? 'Class'
  const total = p.done + p.left
  // The timetable keeps the whole day. Here, a class that is over or already in the headline only takes up space.
  const classes = p.classes.filter((c) => toMinutes(c.end) > p.minute && !(p.next?.type === 'class' && p.next.slot === c))
  const waiting = p.overloaded ? canWait(d, p, today) : []
  const page = useGlide()
  const [inSafari, setInSafari] = useState(needsInstall)
  const isNew = !live(d.tasks).length && !live(d.habits).length && !live(d.classes).length

  const classNow = p.next?.type === 'class' ? p.next.slot.courseId : undefined
  const nextTask = p.next?.type === 'task' ? p.next.task : undefined
  const nextHabit = p.next?.type === 'habit' ? p.next.habit : undefined
  const tasks = p.tasks.filter((t) => t !== nextTask)
  const habits = p.habits.filter((h) => h !== nextHabit)

  const habitRow = (h: Habit, done: boolean) => (
    <li key={h.id} className={done ? 'row row-done' : 'row'}>
      <Check done={done} label={h.title} onClick={() => toggleHabit(h.id, today)} />
      <button type="button" className="row-main" onClick={() => open({ type: 'habit', id: h.id })}>
        <span className="row-title">{h.title}</span>
        {!done && <span className="row-meta">{habitMeta(d, h, today)}</span>}
      </button>
    </li>
  )

  const begin = (taskId: string, minutes: number) => {
    unlockSound()
    start('timer', minutes, taskId)
    open({ type: 'focus' })
  }

  return (
    <main className="page today" ref={page}>
      <header className="today-head">
        <p>{longDate(today)}</p>
        <button type="button" className="icon-button" aria-label="Focus timer" onClick={() => open({ type: 'focus' })}><Timer size={20} strokeWidth={1.7} /></button>
        <button type="button" className="icon-button" aria-label="Settings" onClick={() => open({ type: 'settings' })}><Settings size={20} strokeWidth={1.7} /></button>
      </header>

      <div className="gauge">
        <Arc value={p.closed ? 1 : p.level} stops={p.closed ? 0 : total} label={`${p.done} of ${total} done today`} />
        {p.closed ? (
          <div className="gauge-text"><p className="gauge-word">Day closed</p><p>{closedSummary(p.done, focusedOn(d, today))}</p></div>
        ) : total > 0 ? (
          <div className="gauge-text"><p className="gauge-number" key={p.done}>{p.done}<span>/{total}</span></p><p>{p.left ? 'done today' : 'all done today'}</p></div>
        ) : (
          <div className="gauge-text"><p className="gauge-word">{greeting(now)}</p></div>
        )}
      </div>

      {!isNew && <Flow />}

      <div className="now-slot">
      <Swipe label="Tomorrow" off={p.closed || !nextTask} onSwipe={() => nextTask && putOff([nextTask], today)}>
      <div className="now panel" key={p.closed ? 'closed' : nextTask?.id ?? nextHabit?.id ?? (p.next?.type === 'class' ? p.next.slot.id : 'none')}>
        {p.closed ? (
          <>
            <h1>Nothing more to do</h1>
            <p className="now-meta">{tomorrowLine(d, today)}</p>
            <div className="now-actions"><button type="button" className="button button-quiet" onClick={() => put('days', { id: today, closed: false })}>Reopen today</button></div>
          </>
        ) : p.next?.type === 'class' ? (
          <>
            <h1><button type="button" onClick={() => open({ type: 'course', id: classNow! })}>{course(classNow!)}</button></h1>
            <p className="now-meta">
              {[p.next.slot.room, p.next.running ? `${duration(p.next.minutes)} left` : p.next.minutes ? `starts in ${duration(p.next.minutes)}` : 'starts now'].filter(Boolean).join(', ')}
            </p>
            <div className="now-actions">
              <button type="button" className="button button-quiet" onClick={() => open({ type: 'task', preset: { areaId: 'uni', kind: 'homework', courseId: classNow } })}>Add homework</button>
            </div>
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
        ) : nextHabit ? (
          <>
            <h1><button type="button" onClick={() => open({ type: 'habit', id: nextHabit.id })}>{nextHabit.title}</button></h1>
            <p className="now-meta">Habit, {habitMeta(d, nextHabit, today)}</p>
            <div className="now-actions"><DoneButton onDone={() => toggleHabit(nextHabit.id, today)} /></div>
          </>
        ) : isNew && inSafari ? (
          <>
            <h1>First, add Brim to your Home Screen</h1>
            <p className="now-meta">Tap Share, then Add to Home Screen, and open it from its icon. What you enter here in Safari does not move over.</p>
            <div className="now-actions"><button type="button" className="button button-quiet" onClick={() => setInSafari(false)}>Continue in Safari</button></div>
          </>
        ) : isNew ? (
          <>
            <h1>Set up your week</h1>
            <p className="now-meta">Enter your classes once. After that, this screen tells you what to do next, every day.</p>
            <div className="now-actions">
              <button type="button" className="button" onClick={() => open({ type: 'course-form' })}>Add a course</button>
              <button type="button" className="button button-quiet" onClick={() => open({ type: 'task', preset: { plan: today } })}>Add a task</button>
            </div>
            <button type="button" className="text-button" onClick={() => open({ type: 'habit' })}>Or start with a habit</button>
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
      </Swipe>
      </div>

      {!p.closed && p.overloaded && (
        <div className="notice panel">
          <p>You have planned {duration(p.planned)}, but only {duration(p.free)} is free before 22:00.{!waiting.length && ' All of it is due or a priority, so something has to give.'}</p>
          {!!waiting.length && <button type="button" className="button button-quiet" onClick={() => putOff(waiting, today)}>{waiting.length === 1 ? `Move "${waiting[0].title}" to tomorrow` : `Move ${waiting.length} tasks to tomorrow`}</button>}
        </div>
      )}

      {!!classes.length && !p.closed && (
        <section>
          <h2>Classes</h2>
          <ul className="tiles">
            {classes.map((c) => (
              <li key={c.id}>
                <button type="button" className="tile" onClick={() => open({ type: 'course', id: c.courseId })}>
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
      {!p.closed && !!habits.length && <section><h2>Habits</h2><ul className="rows">{habits.map((h) => habitRow(h, false))}</ul></section>}
      {!p.closed && !p.minimum && !!p.comingUp.length && <section><h2>Coming up</h2><ul className="rows">{p.comingUp.map((t) => <TaskRow key={t.id} task={t} today={today} />)}</ul></section>}
      {!!p.done && (
        <section>
          <h2>Done</h2>
          <ul className="rows">
            {p.doneTasks.map((t) => <TaskRow key={t.id} task={t} today={today} />)}
            {p.doneHabits.map((h) => habitRow(h, true))}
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

/** On an iPhone, Safari and the Home Screen icon keep separate data, so say so before anything is typed in. */
const needsInstall = () =>
  import.meta.env.MODE !== 'demo' && /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches

function tomorrowLine(d: DB, today: string) {
  const tomorrow = addDays(today, 1)
  const first = classesOn(d, tomorrow)[0]
  const name = first && d.courses.find((c) => c.id === first.courseId)?.name
  const priority = openTasks(d, today).filter((t) => t.star === tomorrow).sort(byUrgency(tomorrow))[0]
  if (first && priority) return `Tomorrow: ${name ?? 'class'} at ${first.start}, and ${priority.title} comes first.`
  if (first) return `Tomorrow starts with ${name ?? 'a class'} at ${first.start}.`
  if (priority) return `Tomorrow starts with ${priority.title}.`
  return 'The rest can wait until tomorrow.'
}

const greeting = (now: Date) => (now.getHours() < 5 ? 'Good night' : now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening')

function closedSummary(done: number, focused: number) {
  const things = done ? `${done} ${done === 1 ? 'thing' : 'things'} done.` : 'Rested.'
  return [things, focused && `${duration(focused)} focused.`].filter(Boolean).join(' ')
}
