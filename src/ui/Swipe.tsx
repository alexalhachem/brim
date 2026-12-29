import { useRef, type PointerEvent, type ReactNode } from 'react'

const ARMED = 92

/** Lets something be pulled left with a finger. Scrolling up and down stays with the page. */
export function Swipe({ label, onSwipe, off, children }: { label: string; onSwipe: () => void; off?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const pulled = useRef(0)
  const wasPulled = useRef(false)

  const show = (x: number) => {
    pulled.current = x
    if (body.current) body.current.style.transform = x ? `translateX(${-x}px)` : ''
    box.current?.style.setProperty('--pull', String(Math.min(1, x / ARMED)))
    box.current?.toggleAttribute('data-armed', x >= ARMED)
  }
  const onDown = (e: PointerEvent) => {
    wasPulled.current = false
    if (!off && e.pointerType !== 'mouse' && e.isPrimary) start.current = { x: e.clientX, y: e.clientY }
  }
  const onMove = (e: PointerEvent) => {
    if (!start.current) return
    const x = start.current.x - e.clientX
    if (!wasPulled.current) {
      const y = Math.abs(start.current.y - e.clientY)
      if (y > 10 || x < -10) return void (start.current = null)
      if (x < 10 || x < y) return
      wasPulled.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    // Past the point where it counts, it moves less, so the hand can feel the limit.
    show(x < ARMED ? Math.max(0, x) : ARMED + (x - ARMED) * 0.35)
  }
  const onUp = (e: PointerEvent) => {
    if (!start.current) return
    start.current = null
    const x = pulled.current
    if (!x || !body.current) return
    const going = e.type === 'pointerup' && x >= ARMED
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const move = body.current.animate(
      going ? [{ transform: `translateX(${-x}px)` }, { transform: 'translateX(-110%)', opacity: 0 }] : [{ transform: `translateX(${-x}px)` }, { transform: 'none' }],
      { duration: still ? 1 : going ? 220 : 380, easing: going ? 'cubic-bezier(.4,0,.8,.4)' : 'cubic-bezier(.16,1,.3,1)', fill: going ? 'forwards' : 'none' },
    )
    show(0)
    if (going) move.onfinish = () => { onSwipe(); move.cancel() }
  }
  return (
    <div ref={box} className="swipe" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClickCapture={(e) => { if (wasPulled.current) { e.stopPropagation(); e.preventDefault(); wasPulled.current = false } }}>
      <span className="swipe-label" aria-hidden="true">{label}</span>
      <div ref={body} className="swipe-body">{children}</div>
    </div>
  )
}
