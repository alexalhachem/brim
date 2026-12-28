import { useEffect, useRef } from 'react'

const POINTS = 28

/**
 * The one signature element: a level that rises behind the screen as the day (or a focus session) fills.
 * It springs to its new height and the surface ripples, then it goes completely still and stops using the CPU.
 */
export function Level({ value, full = false }: { value: number; full?: boolean }) {
  const path = useRef<SVGPathElement>(null)
  const state = useRef({ y: value, v: 0, wave: 0, frame: 0 })

  useEffect(() => {
    const s = state.current
    const draw = (t: number) => {
      const top = 100 - s.y * 100
      let d = `M0 100`
      for (let i = 0; i <= POINTS; i++) {
        const x = i / POINTS
        const y = top + s.wave * (Math.sin(x * 7 + t * 5.2) * 0.65 + Math.sin(x * 12 - t * 3.7) * 0.35)
        d += `L${(x * 100).toFixed(2)} ${y.toFixed(3)}`
      }
      path.current?.setAttribute('d', `${d}L100 100Z`)
    }
    cancelAnimationFrame(s.frame)
    const jump = Math.abs(value - s.y)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || jump < 0.0005) {
      s.y = value
      s.wave = 0
      s.v = 0
      draw(0)
      return
    }
    // Small steps, like a running timer, glide without a ripple.
    if (jump > 0.02) s.wave = Math.min(1.8, 0.7 + jump * 4)
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      s.v += ((value - s.y) * 60 - s.v * 12) * dt
      s.y += s.v * dt
      s.wave *= Math.exp(-1.9 * dt)
      const still = Math.abs(value - s.y) < 0.0004 && Math.abs(s.v) < 0.001 && s.wave < 0.02
      if (still) {
        s.y = value
        s.wave = 0
        s.v = 0
      }
      draw(now / 1000)
      if (!still) s.frame = requestAnimationFrame(step)
    }
    s.frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(s.frame)
  }, [value])

  return (
    <svg className={full ? 'level level-full' : 'level'} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path ref={path} />
    </svg>
  )
}
