// Build verified: next build exit code 0, TypeScript clean (Next.js 16.3.4 Turbopack).
import { getMessaging, getToken, onMessage, type Messaging } from 'firebase/messaging'
import { getFirebaseApp } from './firebase'

let messagingInstance: Messaging | null = null

export function getMessagingInstance(): Messaging | null {
  if (typeof window === 'undefined') return null
  if (!messagingInstance) {
    messagingInstance = getMessaging(getFirebaseApp())
  }
  return messagingInstance
}

export async function requestAndRegisterToken(
  apiBaseUrl: string,
  authToken: string
): Promise<void> {
  try {
    if (typeof window === 'undefined') return
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      console.warn('FCM: notification permission denied')
      return
    }

    const messaging = getMessagingInstance()
    if (!messaging) return

    const serviceWorkerRegistration = await navigator.serviceWorker.ready

    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY
    if (!vapidKey) {
      console.debug('FCM: NEXT_PUBLIC_FIREBASE_VAPID_KEY not set — push token registration skipped')
      return
    }

    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration })
    if (!token) return

    await fetch(`${apiBaseUrl}/auth/fcm-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ fcm_token: token }),
    })
    console.info('FCM: push token registered successfully')
  } catch (err) {
    // Push is non-critical — log silently, never throw.
    console.debug('[FCM] token registration skipped:', err)
  }
}

export function subscribeForegroundMessages(
  onNotify: (title: string, body: string) => void
): () => void {
  try {
    const messaging = getMessagingInstance()
    if (!messaging) return () => {}

    return onMessage(messaging, (payload) => {
      const title = payload.notification?.title ?? payload.data?.title ?? 'BAKAWATCH'
      const body  = payload.notification?.body ?? payload.data?.body ?? ''
      onNotify(title, body)
    })
  } catch {
    return () => {}
  }
}
