import { X } from 'lucide-react'
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { close, toasts } from './ui'

export function Check({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="12.25" />
        <path d="M8.5 14.5l3.8 3.8 7.4-8.2" pathLength="1" />
      </svg>
    </button>
  )
}

/** A full-height sheet on the phone and a centred panel on a computer. Fields sit at the top, clear of the keyboard. */
export function SheetFrame({ title, action, onSubmit, children, wide }: {
  title: string
  action?: string
  onSubmit?: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    document.documentElement.classList.add('locked')
    return () => document.documentElement.classList.remove('locked')
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit?.()
  }
  return (
    <dialog
      ref={ref}
      className={wide ? 'sheet sheet-wide' : 'sheet'}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <form onSubmit={submit} noValidate>
        <header className="sheet-head">
          <button type="button" className="icon-button" aria-label="Close" onClick={close}><X size={22} /></button>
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
