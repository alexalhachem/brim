import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { DAY_NAMES } from '../data/dates'
import { tick } from './sound'
import { close, toasts } from './ui'

const TICK_MS = 420

/**
 * Lets a tick be seen before the finished item moves away. If the screen changes in between, it still counts.
 * Returns whether it is ticking, and the function that starts it.
 */
export function useTick(finish: () => void): [boolean, () => void] {
  const [ticking, setTicking] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(finish)
  useEffect(() => { latest.current = finish })
  useEffect(() => () => {
    if (timer.current === undefined) return
    clearTimeout(timer.current)
    timer.current = undefined
    latest.current()
  }, [])
  const begin = () => {
    if (timer.current !== undefined) return
    tick()
    setTicking(true)
    timer.current = setTimeout(() => {
      timer.current = undefined
      setTicking(false)
      latest.current()
    }, TICK_MS)
  }
  return [ticking, begin]
}

export function Check({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  const [ticking, begin] = useTick(onClick)
  return (
    <button type="button" className="check" role="checkbox" aria-checked={done || ticking} aria-label={label} onClick={done ? onClick : begin}>
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="12.5" />
        <path d="M8.5 14.5l3.8 3.8 7.4-8.2" pathLength="1" />
      </svg>
    </button>
  )
}

export function DoneButton({ onDone }: { onDone: () => void }) {
  const [ticking, begin] = useTick(onDone)
  return (
    <button type="button" className={ticking ? 'button done-button ticking' : 'button done-button'} onClick={begin}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19.2 7" pathLength="1" /></svg>Done
    </button>
  )
}

/** A full-height sheet on the phone and a centred panel on a computer. Fields sit at the top, clear of the keyboard. */
export function SheetFrame({ title, action, onSubmit, children, still }: {
  title: string
  action?: string
  onSubmit?: () => void
  children: ReactNode
  still?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    document.documentElement.classList.add('locked')
    return () => document.documentElement.classList.remove('locked')
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ref.current?.inert) onSubmit?.()
  }
  // Pull the top of the sheet down to close it, as in other iPhone apps.
  const drag = useRef<{ y: number; at: number } | null>(null)
  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return
    drag.current = { y: e.clientY, at: e.timeStamp }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (drag.current && ref.current) ref.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)`
  }
  const onUp = (e: PointerEvent<HTMLElement>) => {
    const el = ref.current
    if (!drag.current || !el) return
    const moved = e.clientY - drag.current.y
    const speed = moved / Math.max(1, e.timeStamp - drag.current.at)
    drag.current = null
    if (e.type === 'pointerup' && (moved > 140 || (moved > 24 && speed > 0.5))) return close()
    if (moved > 0) el.animate([{ transform: el.style.transform }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' })
    el.style.transform = ''
  }
  return (
    <dialog
      ref={ref}
      className={still ? 'sheet still' : 'sheet'}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <form onSubmit={submit} noValidate>
        <header className="sheet-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}><X size={20} strokeWidth={1.8} /></button>
          <h2>{title}</h2>
          {action ? <button type="submit" className="button button-small">{action}</button> : <span />}
        </header>
        <div className="sheet-body">{children}</div>
      </form>
      <Toast />
    </dialog>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

export function DayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className="days">
      {DAY_NAMES.map((name, i) => (
        <button type="button" key={name} aria-label={name} aria-pressed={value.includes(i)}
          onClick={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort())}>{name.slice(0, 3)}</button>
      ))}
    </div>
  )
}

/** A date that may be empty, and then says so. */
export function DateInput({ value, none, onChange }: { value?: string; none: string; onChange: (v: string | undefined) => void }) {
  return (
    <span className="date" data-none={none}>
      <input type="date" value={value ?? ''} data-empty={value ? undefined : ''} onChange={(e) => onChange(e.target.value || undefined)} />
    </span>
  )
}

/** Changes a number with taps, so the keyboard never has to open. */
export function Stepper({ label, value, step = 5, min = step, max = 600, unit, empty, onChange }: {
  label: string
  value?: number
  step?: number
  min?: number
  max?: number
  unit?: (n: number) => string
  /** Shown when nothing is set. Going below the minimum then clears the value. */
  empty?: string
  onChange: (n: number | undefined) => void
}) {
  const down = () => {
    if (value === undefined) return
    const next = (Math.ceil(value / step) - 1) * step
    onChange(next < min ? (empty ? undefined : min) : next)
  }
  const up = () => onChange(value === undefined ? min : Math.min(max, (Math.floor(value / step) + 1) * step))
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <button type="button" aria-label={`Less, ${label}`} disabled={value === undefined || (!empty && value <= min)} onClick={down}><Minus size={18} strokeWidth={1.8} /></button>
      <output>{value === undefined ? empty : unit ? unit(value) : value}</output>
      <button type="button" aria-label={`More, ${label}`} disabled={value !== undefined && value >= max} onClick={up}><Plus size={18} strokeWidth={1.8} /></button>
    </div>
  )
}

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

export function Empty({ children, action, onAction }: { children: ReactNode; action: string; onAction: () => void }) {
  return (
    <div className="empty">
      <p>{children}</p>
      <button type="button" className="button button-quiet" onClick={onAction}>{action}</button>
    </div>
  )
}

/** Shown inside the open sheet, because everything outside a modal dialog cannot be tapped. */
export function Toast() {
  const message = toasts.use()
  if (!message) return null
  return (
    <div className="toast" role="status" key={message.text}>
      <span>{message.text}</span>
      {message.action && <button type="button" onClick={() => { message.action!.run(); toasts.set(null) }}>{message.action.label}</button>}
    </div>
  )
}
