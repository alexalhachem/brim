import { CalendarDays, ListChecks, Plus, Repeat, Sun } from 'lucide-react'
import { addDays, minuteOf } from './data/dates'
import { currentCourse, dayPlan } from './data/plan'
import { db, saveFailed } from './data/store'
import { Focus, shownTime, useTimerEnd } from './focus/Focus'
import { timer } from './focus/timer'
import { Habits } from './habits/Habits'
import { RoutineForm } from './habits/RoutineForm'
import { SettingsSheet } from './settings/Settings'
import { AreasForm } from './tasks/AreasForm'
import { TaskForm } from './tasks/TaskForm'
import { Tasks } from './tasks/Tasks'
import { CloseDay } from './today/CloseDay'
import { FlowSheet } from './today/Flow'
import { Today } from './today/Today'
import { Sky } from './sky/Sky'
import { skyAt } from './sky/sky'
import { Toast } from './ui/parts'
import { go, open, sheet, tab, useNow, useToday, type Tab } from './ui/ui'
import { Course } from './uni/Course'
import { ClassForm, CourseForm } from './uni/forms'
import { Revision } from './uni/Revision'
import { Uni } from './uni/Uni'

const TABS: { id: Tab; label: string; icon: typeof Sun }[] = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'uni', label: 'Uni', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: ListChecks },
  { id: 'habits', label: 'Habits', icon: Repeat },
]

/** The + button adds whatever fits the screen you are on. */
function add(current: Tab, today: string, closed: boolean) {
  if (current === 'habits') open({ type: 'routine' })
  else if (current === 'uni') open({ type: 'task', preset: { areaId: 'uni', kind: 'homework', courseId: currentCourse(db.get(), today, minuteOf(new Date())) } })
  // Once the day is closed, new tasks belong to tomorrow.
  else open({ type: 'task', preset: current === 'today' ? { plan: closed ? addDays(today, 1) : today } : undefined })
}

function OpenSheet() {
  const s = sheet.use()
  switch (s?.type) {
    case 'task': return <TaskForm key={s.id} id={s.id} preset={s.preset} />
    case 'routine': return <RoutineForm key={s.id} id={s.id} preset={s.preset} />
    case 'class': return <ClassForm key={s.id} id={s.id} day={s.day} courseId={s.courseId} />
    case 'course': return <Course key={s.id} id={s.id} />
    case 'course-form': return <CourseForm key={s.id} id={s.id} />
    case 'areas': return <AreasForm />
    case 'settings': return <SettingsSheet />
    case 'focus': return <Focus taskId={s.taskId} />
    case 'revision': return <Revision key={s.examId} examId={s.examId} draft={s.topics} />
    case 'flow': return <FlowSheet />
    case 'close-day': return <CloseDay />
    default: return null
  }
}

function TimerBar() {
  const t = timer.use()
  const now = useNow(500).getTime()
  const d = db.use()
  if (!t) return null
  const name = t.phase === 'focus' ? d.tasks.find((x) => x.id === t.taskId)?.title ?? 'Focus' : 'Break'
  return (
    <button type="button" className="timer-bar" onClick={() => open({ type: 'focus' })}>
      <span>{t.finished ? `${name}: time is up` : name}</span><span className="num">{shownTime(t, now)}</span>
    </button>
  )
}

export function App() {
  const d = db.use()
  const current = tab.use()
  const now = useNow()
  const today = useToday()
  const failed = saveFailed.use()
  const sheetOpen = !!sheet.use()
  useTimerEnd()
  const { closed } = dayPlan(d, today, now)
  // Closing the day lets the sun set.
  const sky = d.settings.sky !== 'auto' ? d.settings.sky : closed ? 'night' : skyAt(now)

  return (
    <>
      <Sky name={sky} calm={current !== 'today'} />
      {failed && <p className="save-failed" role="alert">Storage is full, so your last change is not saved. Save a backup in Settings.</p>}
      {current === 'today' && <Today />}
      {current === 'uni' && <Uni />}
      {current === 'tasks' && <Tasks />}
      {current === 'habits' && <Habits />}
      <div className="dock">
        <TimerBar />
        <nav aria-label="Main">
          <div className="tabs">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button type="button" key={id} className={`tab tab-${id}`} aria-label={label} aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}>
                <Icon size={21} strokeWidth={1.7} /><span>{label}</span>
              </button>
            ))}
          </div>
          {/* Outside the bar, so it stays in one place while the active tab changes width. */}
          <button type="button" className="add" aria-label="Add" onClick={() => add(current, today, closed)}><Plus size={22} strokeWidth={1.8} /></button>
        </nav>
      </div>
      <OpenSheet />
      {!sheetOpen && <Toast />}
    </>
  )
}
