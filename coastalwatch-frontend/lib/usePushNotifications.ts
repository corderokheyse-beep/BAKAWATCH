import { useEffect } from 'react'
import toast from 'react-hot-toast'
import { requestAndRegisterToken, subscribeForegroundMessages } from './firebase-messaging'
import type { User } from './types'

export function usePushNotifications(user: User | null, token: string | null): void {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!user || !token) return

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? ''
    requestAndRegisterToken(apiBaseUrl, token)

    const unsubscribe = subscribeForegroundMessages((title, body) => {
      toast(body ? `${title}: ${body}` : title, { icon: '🔔' })
    })

    return () => {
      unsubscribe()
    }
  }, [user, token])
}
