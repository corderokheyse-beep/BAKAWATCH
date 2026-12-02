'use client'

export const dynamic = 'force-dynamic'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import SidebarLayout from '@/components/layout/SidebarLayout'
import PageHeroBanner from '@/components/ui/PageHeroBanner'
import api from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { roleLabel } from '@/lib/nav-links'
import {
  User, Mail, Phone, Building2, Lock, MapPin,
  CheckCircle2, Clock, Globe, Save,
} from 'lucide-react'

const schema = z.object({
  name:                  z.string().min(2, 'Full name must be at least 2 characters'),
  phone:                 z.string().max(20, 'Contact number is too long').optional(),
  address:               z.string().max(255, 'Address is too long').optional(),
  organization:          z.string().max(255, 'Organization is too long').optional(),
  current_password:      z.string().optional(),
  password:              z.string().optional(),
  password_confirmation: z.string().optional(),
}).refine(d => !d.password || d.password.length >= 8, {
  message: 'New password must be at least 8 characters',
  path: ['password'],
}).refine(d => !d.password || Boolean(d.current_password?.trim()), {
  message: 'Current password is required to set a new password',
  path: ['current_password'],
}).refine(d => !d.password || d.password === d.password_confirmation, {
  message: 'Passwords do not match',
  path: ['password_confirmation'],
})

type FormData = z.infer<typeof schema>

export default function ProfilePage() {
  const { user, refreshUser, loading } = useAuth()
  const router = useRouter()

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  useEffect(() => {
    if (!loading && !user) router.push('/login')
    if (user) {
      reset({
        name: user.name ?? '',
        phone: user.phone ?? '',
        address: user.address ?? '',
        organization: user.organization ?? '',
        current_password: '',
        password: '',
        password_confirmation: '',
      })
    }
  }, [user, loading, reset, router])

  const watchedName = watch('name')
  const watchedPhone = watch('phone')
  const watchedAddress = watch('address')

  async function onSubmit(data: FormData) {
    const payload: Record<string, string | null> = {
      name: data.name.trim(),
      phone: data.phone?.trim() || null,
      address: data.address?.trim() || null,
      organization: data.organization?.trim() || null,
    }
    if (data.password) {
      payload.current_password = data.current_password ?? ''
      payload.password = data.password
      payload.password_confirmation = data.password_confirmation ?? ''
    }
    try {
      await api.put('/auth/profile', payload)
      await refreshUser()
      reset({
        ...data,
        current_password: '',
        password: '',
        password_confirmation: '',
      })
      toast.success(
        user?.role === 'field_worker'
          ? 'Settings saved! Your contact details on the landing page are now updated.'
          : 'Profile settings updated!',
      )
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Update failed')
    }
  }

  if (!user) return null

  const isBantayBakawan = user.role === 'field_worker'

  return (
    <SidebarLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <PageHeroBanner
          badge="Account Settings"
          badgeIcon={User}
          title="Profile & Contact Settings"
          subtitle="Manage your full name, address, contact details, and account password."
          watermarkIcon={User}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main form */}
          <div className="lg:col-span-2 card">
            <div className="flex items-center gap-4 pb-5 mb-5 border-b border-gray-100">
              <div className="w-14 h-14 rounded-2xl bg-primary-600 text-white flex items-center justify-center text-xl font-bold shrink-0">
                {user.name?.[0]?.toUpperCase() ?? '?'}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-lg truncate">{user.name}</p>
                <p className="text-gray-500 text-sm truncate">{user.email}</p>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-700 mt-1">
                  {roleLabel[user.role] ?? user.role}
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="label flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-gray-400" /> Full Name *
                </label>
                <input {...register('name')} className="input" placeholder="e.g. Marlon Catipon" />
                {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-gray-400" /> Contact Number
                  </label>
                  <input {...register('phone')} className="input" placeholder="e.g. 0997 875 5433" />
                  {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone.message}</p>}
                  {isBantayBakawan && (
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Shown publicly in the Bantay Bakawan directory on the landing page.
                    </p>
                  )}
                </div>

                <div>
                  <label className="label flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-gray-400" /> Organization
                  </label>
                  <input {...register('organization')} className="input" placeholder="e.g. MENRO Gloria, Bantay Bakawan" />
                  {errors.organization && <p className="text-red-500 text-xs mt-1">{errors.organization.message}</p>}
                </div>
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" /> Address / Barangay
                </label>
                <input
                  {...register('address')}
                  className="input"
                  placeholder="e.g. Brgy. Agsalin, Gloria, Oriental Mindoro"
                />
                {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address.message}</p>}
              </div>

              <div className="border-t border-gray-100 pt-4 mt-4">
                <p className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-gray-500" /> Change Password
                  <span className="text-xs font-normal text-gray-400">(leave blank to keep current)</span>
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="label">Current Password</label>
                    <input
                      {...register('current_password')}
                      type="password"
                      className="input"
                      placeholder="Required only when setting a new password"
                    />
                    {errors.current_password && (
                      <p className="text-red-500 text-xs mt-1">{errors.current_password.message}</p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="label">New Password</label>
                      <input {...register('password')} type="password" className="input" placeholder="Min. 8 characters" />
                      {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
                    </div>
                    <div>
                      <label className="label">Confirm New Password</label>
                      <input {...register('password_confirmation')} type="password" className="input" />
                      {errors.password_confirmation && (
                        <p className="text-red-500 text-xs mt-1">{errors.password_confirmation.message}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full py-2.5 flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                {isSubmitting ? 'Saving changes…' : 'Save Settings'}
              </button>
            </form>
          </div>

          {/* Right column: Account status + Landing Page preview for Bantay Bakawan */}
          <div className="space-y-4">
            {isBantayBakawan && (
              <div className="card bg-emerald-50/70 border border-emerald-200">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm mb-2">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  Landing Page Directory Preview
                </div>
                <p className="text-xs text-emerald-700 leading-relaxed mb-3">
                  Changes to your name, contact number, or address update immediately in the public Contact section on the main landing page.
                </p>
                <div className="rounded-2xl bg-white border border-emerald-100 p-3.5 space-y-2">
                  <p className="text-sm font-bold text-gray-900 truncate">
                    {watchedName?.trim() || user.name}
                  </p>
                  <p className="text-xs text-primary-700 truncate">
                    {watchedAddress?.trim() || user.address || 'Gloria Coastal Sites'}
                  </p>
                  <div className="inline-flex items-center gap-1.5 bg-primary-50 text-primary-700 font-semibold text-xs px-2.5 py-1 rounded-lg border border-primary-200">
                    <Phone className="w-3.5 h-3.5" />
                    {watchedPhone?.trim() || user.phone || 'No contact number set'}
                  </div>
                </div>
              </div>
            )}

            <div className="card bg-gray-50">
              <h3 className="font-semibold text-gray-800 mb-3 text-sm">Account Info</h3>
              <div className="space-y-2.5 text-xs text-gray-600">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  {user.email_verified_at ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Email verified</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Email not verified yet</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SidebarLayout>
  )
}
