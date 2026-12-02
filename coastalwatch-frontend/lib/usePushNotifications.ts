import { useEffect, useRef } from 'react'
import toast from 'react-hot-toast'
import { requestAndRegisterToken, subscribeForegroundMessages } from './firebase-messaging'
import type { User } from './types'

export function usePushNotifications(user: User | null, token: string | null): void {
  const registered = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!user || !token) return

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? ''

    // Register token on every mount (catches SW updates that invalidate old token)
    // The API endpoint is idempotent — sending the same token twice is safe
    requestAndRegisterToken(apiBaseUrl, token)
    registered.current = true

    // Re-register when the service worker updates (new SW = new push subscription)
    const handleSWUpdate = () => {
      requestAndRegisterToken(apiBaseUrl, token)
    }
    navigator.serviceWorker?.addEventListener('controllerchange', handleSWUpdate)

    const unsubscribe = subscribeForegroundMessages((title, body, url = '/') => {
      toast.success(body ? `${title}: ${body}` : title)

      // Also show a native OS/Desktop/Mobile notification when permission is granted
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const opts: NotificationOptions = {
          body: body || 'You have a new BAKAWATCH notification.',
          icon: '/images/bakawatch-logo.png',
          badge: '/images/pwa-192.png',
          tag: `bakawatch-fg-${Date.now()}`,
          data: { url },
        }
        if (navigator.serviceWorker?.ready) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(title, opts))
            .catch(() => {
              try {
                const n = new Notification(title, opts)
                n.onclick = () => { window.focus(); if (url && url !== '/') window.location.href = url }
              } catch {}
            })
        } else {
          try {
            const n = new Notification(title, opts)
            n.onclick = () => { window.focus(); if (url && url !== '/') window.location.href = url }
          } catch {}
        }
      }
    })

    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', handleSWUpdate)
      unsubscribe()
    }
  }, [user, token])
}
