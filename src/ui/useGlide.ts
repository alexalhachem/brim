import { useLayoutEffect, useRef, type RefObject } from 'react'

const MOVERS = '.now-slot, .gauge, .page > section, .page > footer, .rows > li, .habits > li'

/** When something is finished or added, everything else glides to its new place instead of jumping. */
export function useGlide(): RefObject<HTMLElement | null> {
  const page = useRef<HTMLElement>(null)
  const places = useRef(new WeakMap<HTMLElement, number>())
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    page.current?.querySelectorAll<HTMLElement>(MOVERS).forEach((el) => {
      const before = places.current.get(el)
      const now = el.offsetTop
      places.current.set(el, now)
      if (still || before === undefined || Math.abs(before - now) < 1) return
      el.animate([{ transform: `translateY(${before - now}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.16,1,.3,1)' })
    })
  })
  return page
}
