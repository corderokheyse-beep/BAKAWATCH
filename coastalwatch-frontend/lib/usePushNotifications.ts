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

    const unsubscribe = subscribeForegroundMessages((title, body) => {
      toast(body ? `${title}: ${body}` : title, { icon: '🔔' })
    })

    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', handleSWUpdate)
      unsubscribe()
    }
  }, [user, token])
}
