'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Eye, EyeOff, Loader2, Lock, Mail, ArrowLeft,
  Leaf, BarChart2, ClipboardList, AlertCircle, ShieldAlert, LogIn, Sun, Moon,
} from 'lucide-react'
import BakawatchLogo from '@/components/ui/BakawatchLogo'
import { useAuth } from '@/lib/auth-context'
import { firebaseErrorMessage } from '@/lib/firebase-auth'

const IS_DEV = process.env.NODE_ENV !== 'production'

export default function LoginPage() {
  const router = useRouter()
  const { login: authLogin, loginWithGoogle } = useAuth()
  const [loading, setLoading]             = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [email, setEmail]                 = useState('')
  const [password, setPassword]           = useState('')
  const [showPw, setShowPw]               = useState(false)
  const [error, setError]                 = useState('')
  const [lockedOut, setLockedOut]         = useState(false)
  const [attemptsLeft, setAttemptsLeft]   = useState<number | null>(null)

  function redirectByRole(role: string) {
    toast.success('Welcome back!')
    const dest =
      role === 'admin'        ? '/admin' :
      role === 'staff'        ? '/staff/dashboard' :
      role === 'menro'        ? '/menro/dashboard' :
      role === 'field_worker' ? '/field/dashboard' :
      role === 'volunteer'    ? '/volunteer/dashboard' :
      role === 'denr'         ? '/denr/dashboard' :
      role === 'evaluator'    ? '/evaluator/dashboard' :
      '/dashboard'
    router.push(dest)
  }

  async function handleGoogleSignIn() {
    setError('')
    setGoogleLoading(true)
    try {
      await loginWithGoogle()
      let role = 'user'
      try { role = JSON.parse(localStorage.getItem('cw_user') ?? '{}')?.role ?? 'user' } catch {}
      redirectByRole(role)
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        // dismissed — not an error
      } else {
        setError(err?.response?.data?.message ?? firebaseErrorMessage(err))
      }
    } finally {
      setGoogleLoading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLockedOut(false)
    if (!email || !password) { setError('Please enter your email and password.'); return }
    setLoading(true)
    try {
      await authLogin(email, password)
      let role = 'user'
      try { role = JSON.parse(localStorage.getItem('cw_user') ?? '{}')?.role ?? 'user' } catch {}
      redirectByRole(role)
    } catch (err: any) {
      const resp = err.response?.data
      if (err?.response) {
        if (resp?.locked_out) { setLockedOut(true); setAttemptsLeft(0) }
        setError(resp?.message ?? 'Login failed.')
      } else {
        setError(firebaseErrorMessage(err))
      }
    } finally {
      setLoading(false)
    }
  }

  /* ─── Shared form markup (used in both mobile and desktop cards) ─── */
  function FormBody({ idPrefix }: { idPrefix: string }) {
    return (
      <>
        {/* Lockout alert */}
        {lockedOut && (
          <div role="alert" className="mb-4 flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-800">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <div>
              <p className="font-bold text-xs">Account temporarily locked</p>
              <p className="mt-0.5 text-xs text-red-700">{error}</p>
            </div>
          </div>
        )}

        {/* General error */}
        {error && !lockedOut && (
          <div role="alert" aria-live="assertive" className="mb-4 flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-100 rounded-2xl text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" aria-hidden="true" />
            <div>
              <span className="text-xs">{error}</span>
              {attemptsLeft !== null && attemptsLeft > 0 && (
                <p className="text-xs text-red-500 mt-0.5">{attemptsLeft} attempt{attemptsLeft !== 1 ? 's' : ''} remaining.</p>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate method="post" action="#">
          {/* Email */}
          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest" htmlFor={`${idPrefix}-email`}>
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
              <input
                id={`${idPrefix}-email`}
                type="email"
                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                placeholder="you@menrogloria.gov.ph"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
                required
                disabled={lockedOut}
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest" htmlFor={`${idPrefix}-password`}>
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
              <input
                id={`${idPrefix}-password`}
                type={showPw ? 'text' : 'password'}
                className="w-full pl-10 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={lockedOut}
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPw(p => !p)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
            <div className="flex justify-end mt-1.5">
              <Link href="/forgot-password" className="text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline">
                Forgot password?
              </Link>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || lockedOut}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-primary-700 to-[#145a32] hover:from-primary-800 hover:to-[#0e3d22] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl text-sm transition-all duration-200 shadow-md shadow-primary-500/25"
            aria-busy={loading}
          >
            {loading
              ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Signing in…</>
              : <><LogIn className="w-4 h-4" aria-hidden="true" /> Sign in to BAKAWATCH</>
            }
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-4">
          <div className="flex-1 h-px bg-gray-100" />
          <span className="text-[11px] text-gray-400 font-medium">or continue with</span>
          <div className="flex-1 h-px bg-gray-100" />
        </div>

        {/* Google */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading || lockedOut}
          className="w-full flex items-center justify-center gap-3 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed text-gray-700 font-semibold py-2.5 rounded-xl text-sm transition-all duration-200 shadow-sm"
          aria-busy={googleLoading}
        >
          {googleLoading
            ? <Loader2 className="w-4 h-4 animate-spin text-gray-500" aria-hidden="true" />
            : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
            )
          }
          {googleLoading ? 'Signing in with Google…' : 'Sign in with Google'}
        </button>

        {/* Dev quick-fill */}
        {IS_DEV && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 text-center mb-3 flex items-center justify-center gap-1.5">
              <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded text-[10px] font-bold uppercase tracking-wide">Dev Only</span>
              Quick fill
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Super Admin',    email: 'admin@menrogloria.gov.ph',       pw: 'Admin@1234' },
                { label: 'MENRO Admin',    email: 'menro@menrogloria.gov.ph',       pw: 'Menro@1234' },
                { label: 'Bantay Bakawan', email: 'fieldworker@menrogloria.gov.ph', pw: 'Field@1234' },
                { label: 'Participant',    email: 'volunteer@menrogloria.gov.ph',   pw: 'Volunteer@1234' },
              ].map(u => (
                <button
                  key={u.label}
                  type="button"
                  disabled={loading}
                  onClick={async (ev) => {
                    ev.preventDefault(); ev.stopPropagation()
                    setError(''); setLockedOut(false)
                    setEmail(u.email); setPassword(u.pw); setLoading(true)
                    try {
                      await authLogin(u.email, u.pw)
                      let role = 'user'
                      try { role = JSON.parse(localStorage.getItem('cw_user') ?? '{}')?.role ?? 'user' } catch {}
                      redirectByRole(role)
                    } catch (err: any) {
                      setError(err?.response ? (err.response.data?.message ?? 'Login failed.') : firebaseErrorMessage(err))
                      setLoading(false)
                    }
                  }}
                  className="text-xs py-1.5 px-3 rounded-lg border border-gray-200 bg-white hover:bg-primary-50 hover:border-primary-200 hover:text-primary-700 text-gray-600 font-medium transition-all duration-150 disabled:opacity-50"
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {/* ══════════════════════════════════════════════════════
          MOBILE layout  (< md)
          Mangrove photo bg + brand at top + white card at bottom
      ══════════════════════════════════════════════════════ */}
      <div className="md:hidden flex flex-col min-h-screen relative overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0">
          <Image src="/images/mangroove.jpg" alt="" fill className="object-cover object-center" priority />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(10,46,26,0.92) 0%, rgba(13,58,33,0.85) 45%, rgba(255,255,255,0) 100%)' }} />
        </div>

        {/* Top brand */}
        <div className="relative z-10 flex flex-col items-center pt-14 pb-6 px-6 text-center">
          <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center mb-4 shadow-xl">
            <BakawatchLogo size={56} />
          </div>
          <p className="text-white font-black text-3xl tracking-widest leading-none" style={{ textShadow: '0 2px 12px rgba(0,0,0,0.4)' }}>BAKAWATCH</p>
          <p className="text-white/70 text-xs mt-2 tracking-wide">MENRO Gloria · Oriental Mindoro</p>
          <p className="text-white/50 text-[11px] mt-1">Mangrove Monitoring &amp; Restoration System</p>
        </div>

        {/* White card rising from bottom */}
        <div className="relative z-10 flex-1 bg-white rounded-t-[2rem] mt-4 px-6 pt-8 pb-6 shadow-[0_-8px_40px_rgba(0,0,0,0.18)]">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest text-center mb-6">Sign in to your account</p>

          <FormBody idPrefix="m" />

          <p className="text-center text-xs text-gray-400 mt-5">
            Need an account?{' '}
            <Link href="/register" className="text-primary-600 font-semibold hover:underline">Register here</Link>
          </p>
          <div className="mt-4 text-center">
            <Link href="/" className="inline-flex items-center gap-1.5 text-gray-400 hover:text-primary-600 text-xs font-medium transition-colors group">
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" /> Back to Home
            </Link>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════
          DESKTOP layout  (≥ md)
          Full-bleed mangrove photo, hero text left, frosted card right
      ══════════════════════════════════════════════════════ */}
      <div className="hidden md:block relative min-h-screen w-full overflow-hidden">

        {/* Full-bleed background photo */}
        <div className="absolute inset-0">
          <Image
            src="/images/mangroove.jpg"
            alt=""
            fill
            sizes="100vw"
            className="object-cover object-center"
            priority
          />
          {/* Left-half dark gradient so text is readable; right side stays clear */}
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to right, rgba(10,38,22,0.82) 0%, rgba(10,38,22,0.60) 40%, rgba(10,38,22,0.10) 65%, transparent 100%)' }}
          />
        </div>

        {/* ── Top-left brand row ── */}
        <div className="absolute top-6 left-6 z-20 flex items-center gap-3">
          <BakawatchLogo size={40} />
          <div>
            <p className="text-white font-black text-base leading-none tracking-widest">BAKAWATCH</p>
            <p className="text-white/70 text-xs mt-0.5 leading-none">MENRO Gloria A. Oriental Mindoro</p>
          </div>
        </div>

        {/* ── Top-right decorative dark/light toggle ── */}
        <div className="absolute top-6 right-6 z-20" aria-hidden="true">
          <div className="relative flex items-center gap-1 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-1.5 py-1.5 shadow-lg">
            {/* sliding pill behind sun */}
            <div className="absolute left-1.5 top-1.5 w-7 h-7 rounded-full bg-white/25 transition-transform" />
            <div className="relative z-10 w-7 h-7 flex items-center justify-center">
              <Sun className="w-4 h-4 text-yellow-200" />
            </div>
            <div className="relative z-10 w-7 h-7 flex items-center justify-center">
              <Moon className="w-4 h-4 text-white/50" />
            </div>
          </div>
        </div>

        {/* ── Center-left hero text ── */}
        <div className="absolute top-1/2 -translate-y-1/2 left-[10%] z-10 max-w-[500px]">
          <h1 className="text-5xl font-extrabold text-white leading-tight mb-4 drop-shadow-lg">
            Mangrove Monitoring &amp;<br />
            <span className="text-green-400">Restoration</span> System
          </h1>
          <p className="text-white/80 italic text-base mb-6 drop-shadow">
            Together for healthier mangroves, a greener tomorrow.
          </p>
          {/* Feature chips */}
          <div className="flex flex-wrap gap-2">
            {[
              { icon: Leaf,          label: 'Plantation Recording' },
              { icon: BarChart2,     label: 'Survival & Analytics' },
              { icon: ClipboardList, label: 'MENRO & DENR Reporting' },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-2 bg-black/30 backdrop-blur-sm border border-white/15 rounded-full px-4 py-2 text-white text-sm font-medium"
              >
                <Icon className="w-4 h-4 text-green-300 shrink-0" aria-hidden="true" />
                {label}
              </div>
            ))}
          </div>
        </div>

        {/* ── Bottom-left cursive tagline ── */}
        <div className="absolute bottom-8 left-8 z-10" aria-hidden="true">
          <p className="text-white italic text-lg font-light drop-shadow" style={{ fontFamily: 'Georgia, serif' }}>
            Healthy Mangroves. A Resilient <span className="text-green-400">Tomorrow.</span>
          </p>
        </div>

        {/* ── Right-side frosted glass card ── */}
        <div className="absolute top-1/2 -translate-y-1/2 right-8 md:right-16 z-20 w-[380px]">
          <div className="bg-white/90 backdrop-blur-md rounded-3xl shadow-2xl border border-white/40 p-8">

            {/* Card header */}
            <div className="flex items-center gap-3 mb-6 pb-5 border-b border-gray-200/70">
              <BakawatchLogo size={36} />
              <div>
                <p className="text-sm font-black text-primary-800 tracking-wide leading-none">BAKAWATCH</p>
                <p className="text-[11px] text-gray-500 mt-0.5 leading-none">Sign in to your account</p>
              </div>
            </div>

            <FormBody idPrefix="d" />

            {/* Bottom nav row */}
            <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-100">
              <Link href="/" className="inline-flex items-center gap-1.5 text-gray-400 hover:text-primary-700 text-xs font-medium transition-colors group">
                <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" aria-hidden="true" />
                Back to Home
              </Link>
              <p className="text-xs text-gray-400">
                No account?{' '}
                <Link href="/register" className="text-primary-600 font-semibold hover:underline">Register</Link>
              </p>
            </div>

          </div>
        </div>

      </div>{/* end desktop */}
    </>
  )
}
