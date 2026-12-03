'use client'

import { useEffect } from 'react'

/**
 * Prevents pinch-to-zoom and double-tap zoom across mobile pages
 * while preserving multi-touch zoom inside Leaflet map containers.
 */
export default function MobileViewportGuard() {
  useEffect(() => {
    const isInsideMap = (target: EventTarget | null): boolean =>
      target instanceof Element && Boolean(target.closest('.leaflet-container'))

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1 && !isInsideMap(e.target)) {
        e.preventDefault()
      }
    }

    const onGesture = (e: Event) => {
      if (!isInsideMap(e.target)) {
        e.preventDefault()
      }
    }

    let lastTouchEnd = 0
    const onTouchEnd = (e: TouchEvent) => {
      if (isInsideMap(e.target)) return
      const now = Date.now()
      if (now - lastTouchEnd <= 300) {
        e.preventDefault()
      }
      lastTouchEnd = now
    }

    document.addEventListener('touchmove', onTouchMove, { passive: false })
    document.addEventListener('touchend', onTouchEnd, { passive: false })
    document.addEventListener('gesturestart', onGesture, { passive: false })
    document.addEventListener('gesturechange', onGesture, { passive: false })

    return () => {
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('gesturestart', onGesture)
      document.removeEventListener('gesturechange', onGesture)
    }
  }, [])

  return null
}
