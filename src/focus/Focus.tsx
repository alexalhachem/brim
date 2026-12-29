import { Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toggleTask } from '../data/actions'
import { duration } from '../data/dates'
import { byUrgency, dayPlan } from '../data/plan'
import { db, live, saveSettings } from '../data/store'
import { Choice, Field, SheetFrame, Stepper } from '../ui/parts'
import { chime, tick, unlockSound } from '../ui/sound'
import { close, useNow, useToday } from '../ui/ui'
import { advance, elapsed, finishIfOver, nextPhase, pause, resume, start, stop, timer, type Mode, type Timer } from './timer'

const PHASE = { focus: 'Focus', short: 'Short break', long: 'Long break' }

export function clock(ms: number) {
  const s = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${h ? pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${pad(s % 60)}`
}

export const shownTime = (t: Timer, now: number) =>
  clock(t.lengthMs === null ? elapsed(t, now) : Math.ceil((t.lengthMs - elapsed(t, now)) / 1000) * 1000)

/** Mounted once in the app, so a session ends on time whichever screen is open. */
export function useTimerEnd() {
  const running = !!timer.use()
  useEffect(() => {
    if (!running) return
    const check = () => { if (finishIfOver()) chime() }
    const id = setInterval(check, 500)
    document.addEventListener('visibilitychange', check)
    check()
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [running])
}

/** Keeps the screen on, because iOS will not let a web app ring from a locked phone. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (ended) void lock.release()
      } catch { /* Refused, for example in low power mode. The timer still works. */ }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => { ended = true; document.removeEventListener('visibilitychange', request); void lock?.release() }
  }, [on])
}

function Setup({ taskId }: { taskId?: string }) {
  const d = db.use()
  const today = useToday()
  const s = d.settings
  const [mode, setMode] = useState<Mode>('pomodoro')
  const [minutes, setMinutes] = useState(45)
  const plan = dayPlan(d, today, new Date())
  const [task, setTask] = useState(taskId ?? '')
  const options = [...new Set([...plan.tasks, ...live(d.tasks).filter((t) => !t.doneOn).sort(byUrgency(today))])]
  const min = (n: number) => `${n} min`
  const steps = (key: 'focus' | 'short' | 'long' | 'rounds', label: string, step: number, max: number) => (
    <Stepper label={label} value={s[key]} step={step} max={max} unit={key === 'rounds' ? undefined : min} onChange={(n) => saveSettings({ [key]: n })} />
  )
  const go = () => {
    unlockSound()
    start(mode, mode === 'open' ? null : mode === 'timer' ? Math.max(1, minutes) : s.focus, task || undefined)
  }
  return (
    <SheetFrame title="Focus" onSubmit={go}>
      <Field label="Working on">
        <select value={task} onChange={(e) => setTask(e.target.value)}>
          <option value="">Nothing specific</option>
          {options.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </Field>
      <Choice label="Timer type" value={mode} onChange={setMode}
        options={[{ value: 'pomodoro', label: 'Pomodoro' }, { value: 'timer', label: 'Timer' }, { value: 'open', label: 'Count up' }]} />
      {mode === 'pomodoro' && (
        <div className="steppers">{steps('focus', 'Focus', 5, 120)}{steps('short', 'Break', 1, 30)}{steps('long', 'Long break', 5, 60)}{steps('rounds', 'Rounds', 1, 12)}</div>
      )}
      {mode === 'timer' && <div className="steppers"><Stepper label="Length" value={minutes} max={240} unit={duration} onChange={(n) => setMinutes(n ?? 5)} /></div>}
      {mode === 'open' && <p className="hint">Runs until you stop it.</p>}
      <div className="sheet-foot"><button type="submit" className="button button-big">Start</button></div>
      <p className="hint">Keep the app open. An iPhone will not let it ring from a locked screen, so the display stays on while you focus.</p>
    </SheetFrame>
  )
}

/** One mark per sixtieth of the session. They light up as time passes. */
function Dial({ value }: { value: number }) {
  const angle = value * 360
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => (
        <line key={i} className={i * 6 < angle ? 'on' : ''} y1="-95" y2={i % 5 ? -88 : -84} transform={`rotate(${i * 6})`} />
      ))}
      <circle className="arc-sun" cy="-76" r="4" transform={`rotate(${angle})`} />
    </svg>
  )
}

function Running({ t }: { t: Timer }) {
  const d = db.use()
  const now = useNow(250).getTime()
  const today = useToday()
  const ref = useRef<HTMLDialogElement>(null)
  const task = d.tasks.find((x) => x.id === t.taskId && !x.deletedAt)
  const level = t.lengthMs === null ? Math.min(1, elapsed(t, now) / 3_600_000) : elapsed(t, now) / t.lengthMs
  const next = nextPhase(t, d.settings)
  useWakeLock(!t.pausedAt && !t.finished)
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal() }, [])
  const end = () => { stop(); close() }

  return (
    <dialog ref={ref} className="focus" aria-label="Focus session" onCancel={(e) => { e.preventDefault(); close() }}>
      <div className="sky" aria-hidden="true"><div className="sky-image" /></div>
      <header>
        <button type="button" className="icon-button" aria-label="Hide timer, keep it running" onClick={close}><X size={20} strokeWidth={1.8} /></button>
        <p>{t.mode === 'pomodoro' ? `${PHASE[t.phase]}, round ${t.round} of ${d.settings.rounds}` : t.finished ? 'Time is up' : ''}</p>
      </header>
      <div className="focus-main">
        <div className="dial">
          <Dial value={level} />
          <p className="focus-time" role="timer">{shownTime(t, now)}</p>
        </div>
        <p className="focus-task">{t.phase === 'focus' ? task?.title ?? 'Nothing specific' : 'Stand up. Look at something far away.'}</p>
      </div>
      <div className="focus-actions">
        {t.finished ? (
          t.mode === 'pomodoro'
            ? <button type="button" className="button button-big" onClick={() => { unlockSound(); advance() }}>{next.phase === 'focus' ? `Start round ${next.round}` : `Take ${duration(next.minutes)} off`}</button>
            : <button type="button" className="button button-big" onClick={() => { unlockSound(); start('timer', d.settings.focus, t.taskId) }}>Keep going, {duration(d.settings.focus)}</button>
        ) : (
          <button type="button" className="button button-big" onClick={t.pausedAt ? resume : pause}>
            {t.pausedAt ? <><Play size={20} />Resume</> : <><Pause size={20} />Pause</>}
          </button>
        )}
        <div>
          {task && !task.doneOn && <button type="button" className="text-button" onClick={() => { tick(); toggleTask(task, today); end() }}>Task done</button>}
          <button type="button" className="text-button" onClick={end}>{t.finished ? 'Stop here' : 'End session'}</button>
        </div>
      </div>
    </dialog>
  )
}

export function Focus({ taskId }: { taskId?: string }) {
  const t = timer.use()
  // Keeps the finished session on screen while it fades out, instead of flashing the setup.
  const [last, setLast] = useState(t)
  if (t && t !== last) setLast(t)
  const shown = t ?? last
  return shown ? <Running t={shown} /> : <Setup taskId={taskId} />
}
