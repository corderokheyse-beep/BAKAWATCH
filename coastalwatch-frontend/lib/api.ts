import axios from 'axios'
import Cookies from 'js-cookie'

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  // Render free tier can take up to 60s to wake from sleep on first request.
  // Using 65s timeout to handle cold starts gracefully.
  timeout: 65000,
})

api.interceptors.request.use((config) => {
  const token = Cookies.get('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  // Let the browser set multipart/form-data with its boundary for FormData payloads.
  if (config.data instanceof FormData && config.headers) {
    delete (config.headers as Record<string, unknown>)['Content-Type']
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      const config = err.config
      console.error(`[API timeout] ${String(config?.method ?? 'GET').toUpperCase()} ${config?.baseURL ?? ''}${config?.url ?? ''}`)
    }
    if (err.response?.status === 401) {
      Cookies.remove('token')
      try { localStorage.removeItem('cw_user') } catch {}
      // Only redirect if not already on an auth page
      if (
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/login') &&
        !window.location.pathname.startsWith('/register')
      ) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default api
