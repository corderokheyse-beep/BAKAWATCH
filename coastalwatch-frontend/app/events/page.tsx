'use client'

export const dynamic = 'force-dynamic'

import React, { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { fetchOpenEvents, fetchAllEvents, fetchSites, fetchPastEvents, fetchMyRegistrations, fetchMyAttendance, confirmEventAttendance, undoEventAttendance, fetchSpecies } from '@/lib/mangrove-api'
import { useAuth } from '@/lib/auth-context'
import api from '@/lib/api'
import SidebarLayout from '@/components/layout/SidebarLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import Badge from '@/components/ui/Badge'
import PageHeroBanner from '@/components/ui/PageHeroBanner'
import { formatDate } from '@/lib/utils'
import { getZonation } from '@/lib/mangrove-zonation'
import type { PlantingEvent, RestorationSite, MangroveSpecies, SeedlingAvailability } from '@/lib/types'
import EventScheduleConditionHint from '@/components/events/EventScheduleConditionHint'
import { Calendar, MapPin, Users, CheckCircle2, TreePine, Loader2, Clock, Plus, X, Pencil, Trash2, Building2, Eye, CheckCircle, XCircle, RefreshCw, Search, UserCheck, Send, User, Mail, Phone, Leaf, AlertTriangle } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

function CalendarChip({ dateStr }: { dateStr: string }) {
  try {
    const d = parseISO(dateStr.replace(' ', 'T'))
    return (
      <div className="flex flex-col items-center justify-center w-12 h-14 bg-gradient-to-b from-primary-500 to-primary-700 rounded-xl shadow-sm text-white shrink-0 transition-transform duration-200 group-hover:scale-105">
        <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80 leading-none">{format(d, 'MMM')}</span>
        <span className="text-xl font-extrabold leading-tight">{format(d, 'd')}</span>
        <span className="text-[9px] opacity-70 leading-none">{format(d, 'EEE')}</span>
      </div>
    )
  } catch { return null }
}

function CapacityBar({ remaining, max }: { remaining: number; max: number }) {
  const used = max - remaining
  const pct  = max > 0 ? Math.round((used / max) * 100) : 0
  const isFull = remaining <= 0
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-gray-500 flex items-center gap-1">
          <Users className="w-3 h-3" />
          {isFull ? 'Full' : `${remaining} spots left`}
        </span>
        <span className="text-xs font-semibold text-gray-600">{used}/{max}</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
        <div
          className={cn('h-1.5 rounded-full transition-all duration-500',
            isFull ? 'bg-red-400' : pct >= 75 ? 'bg-amber-400' : 'bg-primary-500')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

type EventForm = {
  name: string
  description: string          // composed on submit (species + zonation + notes)
  restoration_site_id: string
  scheduled_at: string
  location_name: string
  max_volunteers: string
  status: string
  target_species: string[]     // selected scientific names
  notes: string                // Additional Notes (editable)
}

const emptyForm = (): EventForm => ({
  name: '', description: '', restoration_site_id: '',
  scheduled_at: '', location_name: '', max_volunteers: '30', status: 'upcoming',
  target_species: [], notes: '',
})

const EVENT_STATUSES = ['upcoming', 'on-going', 'completed', 'cancelled'] as const

// Quick capacity presets for the Max Volunteers field.
const CAPACITY_PRESETS = [20, 30, 50, 100] as const

// Quick-add reminder chips for Additional Notes.
const QUICK_NOTES = [
  'Wear Aqua Shoes',
  'Wear Long Sleeves/Jacket',
  'Bring Hat',
  'Bring Work Gloves',
  'Bring Bamboo Stakes',
] as const

export default function EventsPage() {
  return (
    <Suspense fallback={null}>
      <EventsPageInner />
    </Suspense>
  )
}

function EventsPageInner() {
  const { user, loading: authLoading } = useAuth()
  const router      = useRouter()
  const searchParams = useSearchParams()
  const [events, setEvents]           = useState<PlantingEvent[]>([])
  const [pastEvents, setPastEvents]   = useState<PlantingEvent[]>([])
  const [sites, setSites]             = useState<RestorationSite[]>([])
  const [loading, setLoading]         = useState(true)
  const [eventsLoadError, setEventsLoadError] = useState('')
  const [registering, setRegistering] = useState<number | null>(null)
  const [registered, setRegistered]   = useState<Set<number>>(new Set())
  const [pendingReg, setPendingReg]   = useState<Set<number>>(new Set())
  const [attendance, setAttendance] = useState<Set<number>>(new Set())
  const [attendanceBusy, setAttendanceBusy] = useState<number | null>(null)
  const [detailEvent, setDetailEvent] = useState<PlantingEvent | null>(null)
  const [eventToDelete, setEventToDelete] = useState<PlantingEvent | null>(null)
  const [deleteConfirmationValue, setDeleteConfirmationValue] = useState('')
  const [deletingEvent, setDeletingEvent] = useState(false)

  // Create/Edit modal
  const [modal, setModal]             = useState(false)
  const [editingEvent, setEditingEvent] = useState<PlantingEvent | null>(null)
  const [form, setForm]               = useState<EventForm>(emptyForm())
  const [submitting, setSubmitting]   = useState(false)
  // Create-event modal extras
  const [speciesOptions, setSpeciesOptions] = useState<MangroveSpecies[]>([])
  const [seedlingAvailability, setSeedlingAvailability] = useState<SeedlingAvailability[]>([])
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [siteSearch, setSiteSearch]   = useState('')
  const [siteDropdownOpen, setSiteDropdownOpen] = useState(false)
  const [confirmCreate, setConfirmCreate] = useState(false)

  const canManage = user && (user.role === 'menro' || user.role === 'staff' || user.role === 'admin')
  const canConfirm = user?.role === 'field_worker'
  const canRegister = user?.role === 'volunteer' || user?.role === 'user' || user?.role === 'public'

  // Plantation event requests (menro/staff/admin)
  type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
  interface EventRequest {
    id: number; organization_name: string; contact_person: string
    contact_email: string; contact_phone?: string; event_name: string
    description?: string; preferred_date: string; preferred_location?: string
    preferred_restoration_site_id?: number
    expected_participants: number; seedlings_requested: number; seedling_quantities?: Record<string, number>; purpose?: string
    status: RequestStatus; admin_notes?: string
    reviewed_by?: number; reviewed_at?: string
    reviewer?: { id: number; name: string }
    planting_event?: {
      id: number
      restoration_site_id?: number
      status?: string
      seedling_allocations?: Array<{
        mangrove_species_id: number
        dispatched_quantity: number
        planted_quantity: number
        returned_quantity: number
      }>
    } | null
    created_at: string
  }

  // Read tab + request_id + event_id + registration_id from URL (set by notification click)
  const urlTab            = searchParams.get('tab')
  const urlRequestId      = searchParams.get('request_id')
  const urlEventId        = searchParams.get('event_id')
  const urlRegistrationId = searchParams.get('registration_id')

  const [activeTab, setActiveTab]         = useState<'events' | 'requests'>(
    urlTab === 'requests' ? 'requests' : 'events'
  )
  const [highlightedRegId, setHighlightedRegId] = useState<number | null>(
    urlRegistrationId ? Number(urlRegistrationId) : null
  )
  const [reviewingRegId, setReviewingRegId] = useState<number | null>(null)
  const [requests, setRequests]           = useState<{ data: EventRequest[]; total: number; last_page: number; current_page: number } | null>(null)
  const [reqLoading, setReqLoading]       = useState(false)
  const [reqPage, setReqPage]             = useState(1)
  const [reqStatusFilter, setReqStatusFilter] = useState('')
  const [reqSearch, setReqSearch]         = useState('')
  const [reviewModal, setReviewModal]     = useState<{ req: EventRequest; action: RequestStatus } | null>(null)
  const [reviewNote, setReviewNote]       = useState('')
  const [reviewing, setReviewing]         = useState<number | null>(null)
  const [dispatchModal, setDispatchModal] = useState<EventRequest | null>(null)
  const [dispatchQuantities, setDispatchQuantities] = useState<Record<string, string>>({})
  const [dispatchSiteStock, setDispatchSiteStock] = useState<Record<number, number>>({})
  const [loadingDispatchStock, setLoadingDispatchStock] = useState(false)
  const [dispatching, setDispatching] = useState<number | null>(null)
  // Pre-expand the request from the URL if provided
  const [expandedReqId, setExpandedReqId] = useState<number | null>(
    urlRequestId ? Number(urlRequestId) : null
  )
  const [pendingCount, setPendingCount]   = useState(0)

  // â”€â”€ Personal info registration modal (for request-sourced events) â”€â”€â”€â”€â”€â”€â”€â”€â”€
  interface PersonalInfoForm {
    full_name: string; email: string; phone: string; address: string
    organization: string; age: string; gender: string; motivation: string
    is_representative: boolean; group_size: string
  }
  const emptyPersonalForm = (): PersonalInfoForm => ({
    full_name: user?.name ?? '', email: user?.email ?? '',
    phone: user?.phone ?? '', address: '', organization: user?.organization ?? '', age: '', gender: '',
    motivation: '', is_representative: false, group_size: '1',
  })
  const [personalModal, setPersonalModal]   = useState<PlantingEvent | null>(null)
  const [personalForm, setPersonalForm]     = useState<PersonalInfoForm>(emptyPersonalForm())
  const [personalSubmitting, setPersonalSubmitting] = useState(false)
  const [personalSuccess, setPersonalSuccess]       = useState(false)
  const [personalRegistrationStatus, setPersonalRegistrationStatus] = useState<'confirmed' | 'pending_approval'>('confirmed')
  const [confirmJoin, setConfirmJoin]       = useState(false)
  const [confirmPrompt, setConfirmPrompt]   = useState<{
    title: string
    message: string
    confirmLabel: string
    tone?: 'primary' | 'danger'
    onConfirm: () => Promise<void> | void
  } | null>(null)
  const [confirmPromptBusy, setConfirmPromptBusy] = useState(false)
  // Cancel registration state
  const [cancelling, setCancelling] = useState<number | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) router.replace('/login')
  }, [authLoading, user]) // eslint-disable-line

  useEffect(() => {
    if (authLoading || !user) return
    // MENRO/staff/admin fetch ALL events (every status) so they can see and manage
    // everything they've created. Volunteers/public only see open future events.
    const eventsFetch = canManage ? fetchAllEvents() : fetchOpenEvents()
    eventsFetch
      .then((evts) => {
        if (canManage) {
          // For managers, separate into active (not completed/cancelled) and past
          const active = (evts as PlantingEvent[]).filter(e =>
            !['completed', 'cancelled'].includes(e.status)
          )
          const historical = (evts as PlantingEvent[]).filter(e =>
            ['completed', 'cancelled'].includes(e.status)
          )
          setEvents(active)
          setPastEvents(historical)
        } else {
          setEvents(evts)
        }
      })
      .catch((err: any) => {
        setEventsLoadError(err?.response?.data?.message ?? 'Could not load events. Check your API connection and try again.')
      })
      .finally(() => setLoading(false))

    // History is optional: a history endpoint/database error must not hide the
    // active event list, which is the primary content on this page.
    fetchPastEvents()
      .then((past) => setPastEvents(current => {
        const byId = new Map([...current, ...past].map(event => [event.id, event]))
        return [...byId.values()].sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at))
      }))
      .catch(() => {})

    if (canManage) {
      fetchSites().then(setSites).catch(() => {})
      // Species list for the Target Mangrove Species multi-select.
      fetchSpecies().then(setSpeciesOptions).catch(() => {})
    }

    // Load the user's existing registrations to pre-populate button states
    if (canRegister) {
      fetchMyRegistrations()
        .then(regs => {
          const confirmedIds = new Set(regs.filter(r => r.registration_status === 'confirmed').map(r => r.planting_event_id))
          const pendingIds   = new Set(regs.filter(r => r.registration_status === 'pending_approval').map(r => r.planting_event_id))
          setRegistered(confirmedIds)
          setPendingReg(pendingIds)
        })
        .catch(() => {})
    }
    if (user?.role === 'field_worker') {
      fetchMyAttendance().then(rows => setAttendance(new Set(rows.map(r => r.planting_event_id)))).catch(() => {})
    }
  }, [authLoading, user]) // eslint-disable-line

  useEffect(() => {
    if (!canManage) return
    let active = true
    setAvailabilityLoading(true)
    api.get<SeedlingAvailability[]>('/seedlings/availability', {
      params: form.restoration_site_id ? { restoration_site_id: form.restoration_site_id } : undefined,
    })
      .then(({ data }) => { if (active) setSeedlingAvailability(Array.isArray(data) ? data : []) })
      .catch(() => {})
      .finally(() => { if (active) setAvailabilityLoading(false) })
    return () => { active = false }
  }, [canManage, form.restoration_site_id])

  function toggleAttendance(eventId: number) {
    const confirmed = attendance.has(eventId)
    const event = events.find(e => e.id === eventId)
    setConfirmPrompt({
      title: confirmed ? 'Cancel Your Attendance' : 'Confirm Your Attendance',
      message: confirmed
        ? `Do you want to cancel your attendance${event ? ` for “${event.name}”` : ''}? Your name will be removed from the attending list.`
        : `Please confirm that you will attend${event ? ` “${event.name}”` : ' this planting event'}. MENRO will be notified.`,
      confirmLabel: confirmed ? 'Yes, Cancel Attendance' : 'Yes, I Will Attend',
      tone: confirmed ? 'danger' : 'primary',
      onConfirm: async () => {
        setAttendanceBusy(eventId)
        try {
          if (confirmed) {
            await undoEventAttendance(eventId)
            setAttendance(prev => { const next = new Set(prev); next.delete(eventId); return next })
            toast.success('Attendance confirmation removed.')
          } else {
            await confirmEventAttendance(eventId)
            setAttendance(prev => new Set(prev).add(eventId))
            toast.success('Attendance confirmed. MENRO has been notified.')
          }
        } catch (err: any) { toast.error(err?.response?.data?.message ?? 'Could not update attendance.') }
        finally { setAttendanceBusy(null) }
      },
    })
  }

  // â”€â”€ Load pending count badge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (!canManage) return
    api.get('/event-requests/pending-count').then(r => setPendingCount(r.data.count)).catch(() => {})
  }, [canManage]) // eslint-disable-line

  // â”€â”€ Load requests â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const loadRequests = useCallback(async () => {
    setReqLoading(true)
    try {
      const { data } = await api.get('/event-requests', {
        params: { page: reqPage, status: reqStatusFilter || undefined, search: reqSearch || undefined, per_page: 15 },
      })
      setRequests(data)
    } catch { toast.error('Failed to load requests.') }
    finally { setReqLoading(false) }
  }, [reqPage, reqStatusFilter, reqSearch])

  useEffect(() => {
    if (activeTab === 'requests' && canManage) loadRequests()
  }, [activeTab, loadRequests, canManage]) // eslint-disable-line

  // After requests load, scroll the highlighted request into view
  useEffect(() => {
    if (!urlRequestId || !requests?.data?.length) return
    const id = Number(urlRequestId)
    const exists = requests.data.some(r => r.id === id)
    if (!exists) return
    // Small delay to let the DOM render the expanded row
    setTimeout(() => {
      const el = document.getElementById(`request-row-${id}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 300)
  }, [urlRequestId, requests]) // eslint-disable-line

  // Open event details modal automatically when navigated from an event notification
  useEffect(() => {
    if (!urlEventId) return
    const eventId = Number(urlEventId)
    const match = [...events, ...pastEvents].find(e => e.id === eventId)
    if (!match) return
    setActiveTab('events')
    setDetailEvent(match)
    if (urlRegistrationId) {
      const regId = Number(urlRegistrationId)
      setHighlightedRegId(regId)
      setTimeout(() => {
        const el = document.getElementById(`event-reg-${regId}`)
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 250)
    }
  }, [urlEventId, urlRegistrationId, events, pastEvents])

  // ── Confirm or Reject a participant registration (MENRO / Staff / Admin) ──
  const reviewParticipantRegistration = async (
    eventId: number,
    regId: number,
    status: 'confirmed' | 'rejected',
  ) => {
    setReviewingRegId(regId)
    try {
      const { data } = await api.patch(`/events/${eventId}/registrations/${regId}/review`, {
        status,
      })
      const updatedReg = data?.registration ?? {
        id: regId,
        registration_status: status,
        admin_notes: status === 'confirmed' ? 'Confirmed by MENRO' : 'Rejected by MENRO',
      }
      const patchEventRegistrations = (evt: PlantingEvent): PlantingEvent => {
        if (evt.id !== eventId) return evt
        const nextRegs = (evt.registrations ?? []).map(r =>
          r.id === regId ? { ...r, ...updatedReg, registration_status: status } : r
        )
        return { ...evt, registrations: nextRegs }
      }
      setEvents(prev => prev.map(patchEventRegistrations))
      setPastEvents(prev => prev.map(patchEventRegistrations))
      setDetailEvent(prev => (prev && prev.id === eventId ? patchEventRegistrations(prev) : prev))
      toast.success(
        status === 'confirmed'
          ? 'Participant confirmed to join the event!'
          : 'Participant registration rejected.'
      )
      if (canManage) {
        fetchAllEvents()
          .then(fresh => {
            const all = fresh as PlantingEvent[]
            setEvents(all.filter(e => !['completed', 'cancelled'].includes(e.status)))
            setPastEvents(all.filter(e => ['completed', 'cancelled'].includes(e.status)))
            setDetailEvent(prev => (prev ? all.find(e => e.id === prev.id) ?? prev : null))
          })
          .catch(() => {})
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? 'Failed to update participant status.')
    } finally {
      setReviewingRegId(null)
    }
  }

  // â”€â”€ Review a request â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const submitReview = async () => {
    if (!reviewModal) return
    setReviewing(reviewModal.req.id)
    try {
      await api.patch(`/event-requests/${reviewModal.req.id}/review`, {
        status: reviewModal.action,
        admin_notes: reviewNote || undefined,
      })
      toast.success(`Request ${reviewModal.action}.`)
      setReviewModal(null); setReviewNote('')
      loadRequests()
      api.get('/event-requests/pending-count').then(r => setPendingCount(r.data.count)).catch(() => {})
    } catch { toast.error('Review failed.') }
    finally { setReviewing(null) }
  }

  const openDispatchModal = async (req: EventRequest) => {
    const alreadyDispatched = new Map<number, number>()
    for (const allocation of req.planting_event?.seedling_allocations ?? []) {
      alreadyDispatched.set(
        allocation.mangrove_species_id,
        (alreadyDispatched.get(allocation.mangrove_species_id) ?? 0) + allocation.dispatched_quantity,
      )
    }
    const quantities = Object.fromEntries(
      Object.entries(req.seedling_quantities ?? {}).map(([speciesId, requested]) => [
        speciesId,
        String(Math.max(0, Number(requested) - (alreadyDispatched.get(Number(speciesId)) ?? 0))),
      ]),
    )
    setDispatchQuantities(quantities)
    setDispatchModal(req)
    setLoadingDispatchStock(true)
    try {
      const siteId = req.planting_event?.restoration_site_id ?? req.preferred_restoration_site_id
      const { data } = await api.get('/seedlings/availability', {
        params: siteId ? { restoration_site_id: siteId } : undefined,
      })
      const availabilityList = Array.isArray(data) ? data : []
      const stockMap: Record<number, number> = {}
      for (const speciesIdStr of Object.keys(req.seedling_quantities ?? {})) {
        const spId = Number(speciesIdStr)
        const sp = speciesOptions.find(item => item.id === spId)
        if (sp) {
          const speciesNames = new Set(
            [sp.scientific_name, sp.local_name]
              .filter((name): name is string => Boolean(name?.trim()))
              .map(name => name.trim().toLowerCase()),
          )
          const matches = availabilityList.filter(entry => speciesNames.has(entry.species_name.trim().toLowerCase()))
          stockMap[spId] = matches.reduce((sum, entry) => sum + Math.max(0, Number(siteId ? entry.eligible_remaining : entry.total_remaining) || 0), 0)
        }
      }
      setDispatchSiteStock(stockMap)
    } catch {
      // Non-blocking; server validates stock upon submission
    } finally {
      setLoadingDispatchStock(false)
    }
  }

  const submitDispatch = async () => {
    if (!dispatchModal) return
    const quantities = Object.fromEntries(
      Object.entries(dispatchQuantities)
        .filter(([, quantity]) => Number(quantity) > 0)
        .map(([speciesId, quantity]) => [speciesId, Number(quantity)]),
    )
    if (Object.keys(quantities).length === 0) {
      toast.error('Enter at least one species quantity to dispatch.')
      return
    }

    // Check for shortages against loaded site stock
    for (const [speciesId, qty] of Object.entries(quantities)) {
      const spId = Number(speciesId)
      const stock = dispatchSiteStock[spId]
      if (stock !== undefined && qty > stock) {
        const speciesItem = speciesOptions.find(item => item.id === spId)
        const name = speciesItem?.local_name || speciesItem?.scientific_name || `Species #${spId}`
        toast.error(`Cannot dispatch: ${name} has only ${stock.toLocaleString()} seedlings available at this site (shortage of ${(qty - stock).toLocaleString()}).`)
        return
      }
    }

    setDispatching(dispatchModal.id)
    try {
      const { data } = await api.post(`/event-requests/${dispatchModal.id}/dispatch`, { quantities })
      toast.success(data.message ?? 'Seedlings dispatched to the event.')
      setDispatchModal(null)
      await loadRequests()
    } catch (error: any) {
      const errors = error?.response?.data?.errors
      toast.error(errors ? Object.values(errors).flat().join(' ') : error?.response?.data?.message ?? 'Could not dispatch seedlings.')
    } finally {
      setDispatching(null)
    }
  }

  const returnDispatch = async (req: EventRequest) => {
    if (!confirm(`Return all unused dispatched seedlings from "${req.event_name}" to inventory?`)) return
    setDispatching(req.id)
    try {
      const { data } = await api.post(`/event-requests/${req.id}/return`)
      toast.success(data.message ?? 'Unused seedlings returned.')
      await loadRequests()
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? 'Could not return seedlings.')
    } finally {
      setDispatching(null)
    }
  }

  const hasDispatchRemaining = (req: EventRequest) => Object.entries(req.seedling_quantities ?? {}).some(([speciesId, requested]) => {
    const dispatched = (req.planting_event?.seedling_allocations ?? [])
      .filter(allocation => allocation.mangrove_species_id === Number(speciesId))
      .reduce((sum, allocation) => sum + allocation.dispatched_quantity, 0)
    return dispatched < Number(requested)
  })

  const hasUnusedDispatch = (req: EventRequest) => ['completed', 'cancelled'].includes(req.planting_event?.status ?? '')
    && (req.planting_event?.seedling_allocations ?? [])
      .some(allocation => allocation.dispatched_quantity > allocation.planted_quantity + allocation.returned_quantity)

  // ── Registration ──────────────────────────────────────────────────────────
  const handleRegister = async (event: PlantingEvent) => {
    setPersonalForm(emptyPersonalForm())
    setPersonalSuccess(false)
    setConfirmJoin(false)
    setPersonalModal(event)
  }

  // ── Step 1: Validate personal info and open confirmation modal ─────────────
  const submitPersonalRegistration = () => {
    if (!personalModal) return
    if (!personalForm.full_name.trim() || !personalForm.email.trim() ||
        !personalForm.phone.trim() || !personalForm.address.trim() || !personalForm.age.trim()) {
      toast.error('Please fill in all required fields.')
      return
    }
    if (personalForm.is_representative && (!personalForm.group_size || Number(personalForm.group_size) < 2)) {
      toast.error('Please enter at least 2 participants when joining on behalf of a group.')
      return
    }
    setConfirmJoin(true)
  }

  // ── Step 2: Persist personal info registration after modal confirmation ────
  const confirmPersonalRegistration = async () => {
    if (!personalModal) return
    setPersonalSubmitting(true)
    try {
      const endpoint = user
        ? `/events/${personalModal.id}/register`
        : `/events/${personalModal.id}/register-public`
      const response = await api.post(endpoint, {
        full_name:    personalForm.full_name,
        email:        personalForm.email,
        phone:        personalForm.phone,
        address:      personalForm.address,
        organization: personalForm.organization || undefined,
        age:          personalForm.age ? Number(personalForm.age) : undefined,
        gender:       personalForm.gender || undefined,
        group_size:   personalForm.is_representative ? Number(personalForm.group_size) : 1,
        motivation:   personalForm.motivation || undefined,
      })
      const status = response.data?.status === 'pending_approval' ? 'pending_approval' : 'confirmed'
      setPersonalRegistrationStatus(status)
      setConfirmJoin(false)
      setPersonalSuccess(true)
      if (status === 'pending_approval') setPendingReg(prev => new Set(prev).add(personalModal.id))
      else setRegistered(prev => new Set(prev).add(personalModal.id))
      fetchOpenEvents().then(setEvents).catch(() => {})
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? 'Registration failed.')
    } finally { setPersonalSubmitting(false) }
  }

  // ── Cancel registration ───────────────────────────────────────────────────
  const handleCancelRegistration = (eventId: number) => {
    const event = [...events, ...pastEvents].find(item => item.id === eventId)
    const scheduled = event ? new Date(event.scheduled_at.replace(' ', 'T')) : null
    if (!scheduled || scheduled.getTime() - Date.now() < 24 * 60 * 60 * 1000) {
      toast.error('Registration can only be cancelled at least one day before the event.')
      return
    }
    setConfirmPrompt({
      title: 'Cancel Event Registration',
      message: `Are you sure you want to cancel your registration${event ? ` for “${event.name}”` : ' for this event'}?`,
      confirmLabel: 'Yes, Cancel Registration',
      tone: 'danger',
      onConfirm: async () => {
        setCancelling(eventId)
        try {
          await api.delete(`/events/${eventId}/unregister`)
          setRegistered(prev => { const s = new Set(prev); s.delete(eventId); return s })
          setPendingReg(prev => { const s = new Set(prev); s.delete(eventId); return s })
          fetchOpenEvents().then(setEvents).catch(() => {})
          toast.success('Registration cancelled.')
        } catch (e: any) {
          toast.error(e?.response?.data?.message ?? 'Could not cancel registration.')
        } finally { setCancelling(null) }
      },
    })
  }

  const cancellationAllowed = (event: PlantingEvent) =>
    event.status !== 'on-going' && new Date(event.scheduled_at.replace(' ', 'T')).getTime() - Date.now() > 24 * 60 * 60 * 1000

  // ── Re-join (open modal again) ────────────────────────────────────────────
  const handleRejoin = (event: PlantingEvent) => {
    setPersonalForm(emptyPersonalForm())
    setPersonalSuccess(false)
    setConfirmJoin(false)
    setPersonalModal(event)
  }

  // â”€â”€ Create / Edit â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function openCreate() {
    setEditingEvent(null)
    setForm(emptyForm())
    setSiteSearch('')
    setSiteDropdownOpen(false)
    setConfirmCreate(false)
    setModal(true)
  }

  function openEdit(event: PlantingEvent) {
    setEditingEvent(event)
    setForm({
      name: event.name,
      description: event.description ?? '',
      restoration_site_id: event.restoration_site_id?.toString() ?? '',
      scheduled_at: event.scheduled_at.replace(' ', 'T').slice(0, 16),
      location_name: event.location_name ?? '',
      max_volunteers: event.max_volunteers.toString(),
      status: event.status,
      target_species: [],
      notes: event.description ?? '',
    })
    setSiteSearch(sites.find(s => s.id === event.restoration_site_id)?.name ?? '')
    setConfirmCreate(false)
    setModal(true)
  }

  // Toggle a species in the multi-select; its zonation shows/hides automatically.
  function toggleTargetSpecies(scientificName: string) {
    setForm(f => ({
      ...f,
      target_species: f.target_species.includes(scientificName)
        ? f.target_species.filter(s => s !== scientificName)
        : [...f.target_species, scientificName],
    }))
  }

  // Append a quick-add reminder to the Additional Notes (comma-joined, no dupes).
  function toggleQuickNote(note: string) {
    setForm(f => {
      const parts = f.notes.split(',').map(s => s.trim()).filter(Boolean)
      const has = parts.includes(note)
      const next = has ? parts.filter(p => p !== note) : [...parts, note]
      return { ...f, notes: next.join(', ') }
    })
  }

  // Compose the stored description from species + zonation + notes (the backend
  // keeps a single description column; the modal splits it into clean fields).
  function composeDescription(f: EventForm): string {
    const lines: string[] = []
    if (f.target_species.length) {
      lines.push('Target species: ' + f.target_species.join(', '))
      const zonations = Array.from(new Set(
        f.target_species.map(s => getZonation(s)?.zone).filter(Boolean) as string[]
      ))
      if (zonations.length) lines.push('Zonation: ' + zonations.join(', '))
    }
    if (f.notes.trim()) lines.push(f.notes.trim())
    return lines.join('\n')
  }

  // Validate the shared required fields (used before confirm & before save).
  function validateEventForm(): boolean {
    if (!form.name.trim()) { toast.error('Event title is required'); return false }
    if (!form.restoration_site_id) { toast.error('Please select a restoration site'); return false }
    if (!editingEvent && form.target_species.length === 0) {
      toast.error('Select at least one target mangrove species'); return false
    }
    if (!form.scheduled_at) { toast.error('Please set a date and time'); return false }
    if (!form.max_volunteers || Number(form.max_volunteers) < 1) { toast.error('Max volunteers must be at least 1'); return false }
    return true
  }

  // Step 1: clicking "Create Event" validates then opens the confirmation.
  function submitForm() {
    if (!validateEventForm()) return
    if (editingEvent) { void saveEvent() } // edits save directly (no confirm step)
    else setConfirmCreate(true)
  }

  // Step 2: actually persist the event (after confirmation for new events).
  async function saveEvent() {
    setSubmitting(true)
    const payload = {
      name: form.name,
      description: composeDescription(form) || undefined,
      restoration_site_id: Number(form.restoration_site_id),
      scheduled_at: form.scheduled_at,
      location_name: form.location_name || undefined,
      max_volunteers: Number(form.max_volunteers),
      status: form.status,
    }

    try {
      if (editingEvent) {
        const { data } = await api.put(`/events/${editingEvent.id}`, payload)
        setEvents(prev => prev.map(e => e.id === editingEvent.id ? { ...e, ...data } : e))
        toast.success('Event updated')
      } else {
        await api.post('/events', payload)
        // Re-fetch to get remaining_capacity computed
        const fresh = canManage ? await fetchAllEvents() : await fetchOpenEvents()
        setEvents(
          canManage
            ? (fresh as PlantingEvent[]).filter(e => !['completed', 'cancelled'].includes(e.status))
            : fresh
        )
        toast.success('Event created')
      }
      setConfirmCreate(false)
      setModal(false)
    } catch (e: any) {
      const msg = e?.response?.data?.message ?? Object.values(e?.response?.data?.errors ?? {}).flat().join(' ') ?? 'Failed to save event'
      toast.error(msg)
    } finally { setSubmitting(false) }
  }

  function cancelEvent(id: number) {
    const event = events.find(e => e.id === id)
    setConfirmPrompt({
      title: 'Cancel Planting Event',
      message: `Are you sure you want to cancel${event ? ` “${event.name}”` : ' this event'}? Registered participants will be notified.`,
      confirmLabel: 'Yes, Cancel Event',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await api.put(`/events/${id}`, { status: 'cancelled' })
          setEvents(prev => prev.filter(e => e.id !== id))
          toast.success('Event cancelled')
        } catch { toast.error('Failed to cancel event') }
      },
    })
  }

  const confirmDeleteEvent = async () => {
    if (!eventToDelete || deleteConfirmationValue.trim() !== eventToDelete.name) return

    setDeletingEvent(true)
    try {
      const { data } = await api.delete(`/events/${eventToDelete.id}`)
      const deletedRequestIds: number[] = data.deleted_request_ids ?? []
      setEvents(prev => prev.filter(event => event.id !== eventToDelete.id))
      setPastEvents(prev => prev.filter(event => event.id !== eventToDelete.id))
      setDetailEvent(prev => prev?.id === eventToDelete.id ? null : prev)
      setRegistered(prev => { const next = new Set(prev); next.delete(eventToDelete.id); return next })
      setPendingReg(prev => { const next = new Set(prev); next.delete(eventToDelete.id); return next })
      setAttendance(prev => { const next = new Set(prev); next.delete(eventToDelete.id); return next })
      setRequests(prev => prev ? {
        ...prev,
        data: prev.data.filter(request => !deletedRequestIds.includes(request.id)),
        total: Math.max(0, prev.total - deletedRequestIds.length),
      } : prev)
      setExpandedReqId(prev => prev !== null && deletedRequestIds.includes(prev) ? null : prev)
      if (activeTab === 'requests') {
        loadRequests()
        api.get('/event-requests/pending-count')
          .then(r => setPendingCount(r.data.count))
          .catch(() => toast.error('Event deleted, but the pending request count could not be refreshed.'))
      }

      toast.success(
        data.media_cleanup_failed
          ? 'Event deleted. Some associated photos could not be removed from image storage.'
          : 'Event and linked request deleted. Participants were notified; inventory history was retained.'
      )
      setEventToDelete(null)
      setDeleteConfirmationValue('')
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? 'Could not delete the event.')
    } finally {
      setDeletingEvent(false)
    }
  }

  if (loading) return <SidebarLayout><LoadingSpinner /></SidebarLayout>

  return (
    <SidebarLayout>
      <div className="page-container space-y-5">

        <PageHeroBanner
          badge="PLANTING EVENTS"
          badgeIcon={Calendar}
          watermarkIcon={Calendar}
          title="Planting Events"
          subtitle={events.length > 0
            ? `${events.length} upcoming mangrove planting event${events.length !== 1 ? 's' : ''} in Gloria.`
            : 'Upcoming mangrove planting activities across Gloria, Oriental Mindoro.'}
          pills={[
            { icon: Calendar, label: `${events.length} upcoming` },
            { icon: Clock, label: `${pastEvents.length} past` },
          ]}
          actions={(
            <>
              {user && !canManage && user.role !== 'field_worker' && (
                <Link
                  href="/events/request"
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-400/20 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-amber-400/30"
                >
                  <Building2 className="w-4 h-4" />
                  Request Event
                </Link>
              )}
              {canManage && (
                <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-50">
                  <Plus className="w-4 h-4" />
                  New Event
                </button>
              )}
            </>
          )}
        />

        {/* Tab bar — only for menro/staff */}
        {canManage && (
          <div className="flex gap-1 bg-gray-100/80 p-1 rounded-2xl mb-6 w-fit border border-gray-200/60">
            <button onClick={() => setActiveTab('events')}
              className={cn('flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150',
                activeTab === 'events' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-white/50')}>
              <Calendar className="w-4 h-4" /> Events
            </button>
            <button onClick={() => setActiveTab('requests')}
              className={cn('flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150',
                activeTab === 'requests' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-white/50')}>
              <Building2 className="w-4 h-4" />
              Event Requests
              {pendingCount > 0 && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {pendingCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* â”€â”€ Events tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'events' ? (
          <div className="space-y-8">
            {/* â”€â”€ Upcoming Events â”€â”€ */}
            {events.length === 0 ? (
              <div className="text-center py-12 reveal">
                <div className="w-16 h-16 rounded-3xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-8 h-8 text-gray-400 animate-float" />
                </div>
                <p className="text-base font-semibold text-gray-600 mb-1">{eventsLoadError ? 'Events could not be loaded' : 'No open events'}</p>
                <p className="text-sm text-gray-400 mb-4">{eventsLoadError || 'Check back soon for upcoming planting activities'}</p>
                {canManage && (
                  <button onClick={openCreate} className="btn-primary">
                    <Plus className="w-4 h-4" /> Create First Event
                  </button>
                )}
              </div>
            ) : (
              <div className="reveal">
                {/* Section header — mirrors the "Past Events" divider below */}
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-primary-600 uppercase tracking-widest">
                    <Calendar className="w-3.5 h-3.5" />
                    Upcoming Events
                  </div>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 stagger">
                {events.map(event => {
                  const isFull       = (event.remaining_capacity ?? 0) <= 0
                  const isRegistered = registered.has(event.id)
                  return (
                    <div key={event.id}
                      className="group bg-white rounded-2xl shadow-card border border-gray-100 p-5 flex flex-col
                                 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_rgba(0,0,0,0.10)] hover:border-gray-200">
                      <div className="flex items-start gap-4 mb-4">
                        <CalendarChip dateStr={event.scheduled_at} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="font-semibold text-gray-900 text-sm leading-snug group-hover:text-primary-700 transition-colors">{event.name}</h2>
                              {event.is_from_request && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full mt-1">
                                  <Building2 className="w-2.5 h-2.5" /> Community Request
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Badge label={event.status} type="status" />
                              {canManage && (
                                <>
                                  <button onClick={() => openEdit(event)}
                                    className="p-1 rounded-lg text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-colors">
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  {event.status !== 'cancelled' && event.status !== 'completed' && (
                                    <button
                                      onClick={() => cancelEvent(event.id)}
                                      title="Cancel event"
                                      aria-label={`Cancel ${event.name}`}
                                      className="p-1 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 transition-colors">
                                      <XCircle className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => { setEventToDelete(event); setDeleteConfirmationValue('') }}
                                    title="Permanently delete event"
                                    aria-label={`Permanently delete ${event.name}`}
                                    className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          {event.site?.name && (
                            <div className="flex items-center gap-1 mt-1">
                              <TreePine className="w-3 h-3 text-gray-400 shrink-0" />
                              <span className="text-xs text-gray-500 truncate">{event.site.name}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {event.description && (
                        <p className="text-xs text-gray-500 leading-relaxed mb-4 line-clamp-2">{event.description}</p>
                      )}

                      <div className="space-y-1.5 mb-4">
                        <div className="flex items-center gap-2 text-xs text-gray-600">
                          <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          {formatDate(event.scheduled_at)}
                        </div>
                        {event.location_name && (
                          <div className="flex items-center gap-2 text-xs text-gray-600">
                            <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            {event.location_name}
                          </div>
                        )}
                      </div>

                      <div className="mb-4">
                        <CapacityBar remaining={event.remaining_capacity ?? 0} max={event.max_volunteers} />
                      </div>
                      {canManage && (() => {
                        const totalRegs = event.registrations?.length ?? 0
                        const pendingRegs = (event.registrations ?? []).filter(
                          r => r.registration_status === 'pending_approval' || (r.registration_status === 'confirmed' && !r.admin_notes)
                        ).length
                        return (
                          <button
                            onClick={() => setDetailEvent(event)}
                            className="mb-4 w-full min-h-10 px-3 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 flex items-center justify-center gap-2 flex-wrap"
                          >
                            <span>View Event Details & Participants ({totalRegs})</span>
                            {pendingRegs > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                {pendingRegs} Pending Confirmation
                              </span>
                            )}
                          </button>
                        )
                      })()}
                      {canManage && <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-800"><strong>{event.attendance_confirmations_count ?? 0} Bantay Bakawan confirmed</strong>{(event.attendance_confirmations?.length ?? 0) > 0 && <p className="mt-1 text-emerald-700">{event.attendance_confirmations?.map(row => row.user.name).join(', ')}</p>}</div>}

                      {canRegister && (
                        <div className="space-y-2">
                        <button onClick={() => setDetailEvent(event)} className="w-full min-h-10 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 transition hover:bg-gray-50">View Details</button>
                        {isRegistered ? (
                          <div className="space-y-2">
                            <div className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-green-50 text-green-700 text-sm font-semibold border border-green-200">
                              <CheckCircle2 className="w-4 h-4" /> Approved — You're In!
                            </div>
                            <button
                              onClick={() => handleCancelRegistration(event.id)}
                              disabled={cancelling === event.id || !cancellationAllowed(event)}
                              title={!cancellationAllowed(event) ? 'Cancellation closes one day before the event' : 'Cancel registration'}
                              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50 transition-colors disabled:cursor-not-allowed disabled:opacity-40">
                              {cancelling === event.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                              Cancel Registration
                            </button>
                          </div>
                        ) : pendingReg.has(event.id) ? (
                          <div className="space-y-2">
                            <div className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-amber-50 text-amber-700 text-sm font-semibold border border-amber-200">
                              <Clock className="w-4 h-4" /> Pending MENRO Approval
                            </div>
                            <button
                              onClick={() => handleCancelRegistration(event.id)}
                              disabled={cancelling === event.id || !cancellationAllowed(event)}
                              title={!cancellationAllowed(event) ? 'Cancellation closes one day before the event' : 'Withdraw registration'}
                              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-gray-500 border border-gray-200 hover:bg-gray-50 transition-colors disabled:cursor-not-allowed disabled:opacity-40">
                              {cancelling === event.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                              Withdraw Request
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRegister(event)}
                            disabled={registering === event.id || isFull}
                            className={cn(
                              'w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150',
                              isFull ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'btn-primary',
                            )}
                          >
                            {registering === event.id && <Loader2 className="w-4 h-4 animate-spin" />}
                            {isFull ? 'Event Full' : registering === event.id ? 'Registering…' : 'Register to Join'}
                          </button>
                        )}
                        </div>
                      )}

                      {canConfirm && (
                        <div className="mt-auto pt-3 space-y-2.5">
                          {attendance.has(event.id) && (
                            <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold border border-emerald-200">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>You Are Attending This Event</span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setDetailEvent(event)}
                              className="min-h-11 px-4 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              View Details
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleAttendance(event.id)}
                              disabled={attendanceBusy === event.id}
                              className={cn(
                                'min-h-11 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50',
                                attendance.has(event.id)
                                  ? 'bg-white text-red-600 border border-red-200 hover:bg-red-50'
                                  : 'btn-primary'
                              )}
                            >
                              {attendanceBusy === event.id
                                ? <Loader2 className="w-4 h-4 animate-spin" />
                                : attendance.has(event.id)
                                  ? <X className="w-4 h-4" />
                                  : <CheckCircle2 className="w-4 h-4" />}
                              <span>{attendance.has(event.id) ? 'Cancel Attendance' : 'I Will Attend'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Public / non-registered users can join community-requested events */}
                      {!canRegister && !canConfirm && !canManage && event.is_from_request && !isFull && (
                        isRegistered ? (
                          <div className="space-y-2">
                            <div className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-green-50 text-green-700 text-sm font-semibold border border-green-200">
                              <CheckCircle2 className="w-4 h-4" /> Approved — You're In!
                            </div>
                            <button
                              onClick={() => handleCancelRegistration(event.id)}
                              disabled={cancelling === event.id}
                              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50 transition-colors">
                              {cancelling === event.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                              Cancel Registration
                            </button>
                          </div>
                        ) : pendingReg.has(event.id) ? (
                          <div className="space-y-2">
                            <div className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-amber-50 text-amber-700 text-sm font-semibold border border-amber-200">
                              <Clock className="w-4 h-4" /> Pending MENRO Approval
                            </div>
                            <button
                              onClick={() => handleCancelRegistration(event.id)}
                              disabled={cancelling === event.id}
                              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-gray-500 border border-gray-200 hover:bg-gray-50 transition-colors">
                              {cancelling === event.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                              Withdraw Request
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRegister(event)}
                            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold btn-primary"
                          >
                            <UserCheck className="w-4 h-4" /> Register to Join
                          </button>
                        )
                      )}
                    </div>
                  )
                })}
                </div>
              </div>
            )}

            {/* â”€â”€ Past Events / History â”€â”€ */}
            {pastEvents.length > 0 && (
              <div className="reveal">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex-1 h-px bg-gray-200" />
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest">
                    <Clock className="w-3.5 h-3.5" />
                    Past Events
                  </div>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pastEvents.map(event => (
                    <div key={event.id}
                      className="bg-gray-50 rounded-2xl border border-gray-200 p-5 opacity-80">
                      <div className="flex items-start gap-4 mb-3">
                        {/* Greyed-out calendar chip for past events */}
                        <div className="flex flex-col items-center justify-center w-12 h-14 bg-gray-300 rounded-xl shrink-0">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 leading-none">
                            {(() => { try { return format(parseISO(event.scheduled_at.replace(' ', 'T')), 'MMM') } catch { return '' } })()}
                          </span>
                          <span className="text-xl font-extrabold text-gray-600 leading-tight">
                            {(() => { try { return format(parseISO(event.scheduled_at.replace(' ', 'T')), 'd') } catch { return '' } })()}
                          </span>
                          <span className="text-[9px] text-gray-400 leading-none">
                            {(() => { try { return format(parseISO(event.scheduled_at.replace(' ', 'T')), 'EEE') } catch { return '' } })()}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="font-semibold text-gray-600 text-sm leading-snug">{event.name}</h2>
                              {event.is_from_request && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-full mt-1">
                                  <Building2 className="w-2.5 h-2.5" /> Community Request
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <Badge label={event.status === 'open' ? 'completed' : event.status} type="status" />
                              {canManage && (
                                <button
                                  onClick={() => { setEventToDelete(event); setDeleteConfirmationValue('') }}
                                  title="Permanently delete event"
                                  aria-label={`Permanently delete ${event.name}`}
                                  className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          {event.site?.name && (
                            <div className="flex items-center gap-1 mt-1">
                              <TreePine className="w-3 h-3 text-gray-400 shrink-0" />
                              <span className="text-xs text-gray-400 truncate">{event.site.name}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1 mb-3">
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {formatDate(event.scheduled_at)}
                        </div>
                        {event.location_name && (
                          <div className="flex items-center gap-2 text-xs text-gray-400">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {event.location_name}
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          {event.max_volunteers - (event.remaining_capacity ?? 0)} / {event.max_volunteers} participants
                        </div>
                      </div>

                      {canManage && (
                        <button
                          onClick={() => setDetailEvent(event)}
                          className="mb-2 w-full min-h-10 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
                        >
                          View Event Details & Participants ({event.registrations?.length ?? event.registrations_count ?? 0})
                        </button>
                      )}
                      {canConfirm && event.can_report_accomplishment ? (
                        event.report_submitted
                          ? <Link href={`/events/${event.id}/accomplishment`} className="w-full min-h-11 flex items-center justify-center rounded-xl bg-green-50 text-green-700 border border-green-200 text-sm font-semibold">Report Submitted · View Report</Link>
                          : <Link href={`/events/${event.id}/accomplishment`} className="btn-primary w-full min-h-11 justify-center">Report Accomplishment</Link>
                      ) : <div className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-gray-200 text-gray-400 text-xs font-semibold cursor-not-allowed select-none"><Clock className="w-3.5 h-3.5" /> Event Ended</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* â”€â”€ Requests tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'requests' && canManage && (
          <div className="space-y-4 animate-fade-in">

            {/* Filters */}
            <div className="flex flex-wrap gap-3 items-end">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input className="input pl-9 w-56" placeholder="Search org, event, or contact…"
                  value={reqSearch}
                  onChange={e => { setReqSearch(e.target.value); setReqPage(1) }} />
              </div>

              {/* Status filter pills */}
              <div className="flex gap-1.5">
                {(['', 'pending', 'approved', 'rejected', 'cancelled'] as const).map(s => (
                  <button key={s}
                    onClick={() => { setReqStatusFilter(s); setReqPage(1) }}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-semibold border transition-all',
                      reqStatusFilter === s
                        ? s === 'pending'   ? 'bg-amber-500 text-white border-amber-500'
                          : s === 'approved'  ? 'bg-green-600 text-white border-green-600'
                          : s === 'rejected'  ? 'bg-red-500 text-white border-red-500'
                          : s === 'cancelled' ? 'bg-gray-600 text-white border-gray-600'
                          : 'bg-primary-600 text-white border-primary-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    )}>
                    {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>

              <button onClick={loadRequests} disabled={reqLoading}
                className="btn-secondary gap-2 ml-auto text-sm">
                <RefreshCw className={cn('w-3.5 h-3.5', reqLoading && 'animate-spin')} />
                Refresh
              </button>
            </div>

            {/* Table */}
            {reqLoading ? (
              <div className="flex justify-center py-12"><LoadingSpinner /></div>
            ) : (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100">
                      {['Organization', 'Event Name', 'Preferred Date', 'Participants', 'Status', 'Submitted', 'Actions'].map(h => (
                        <th key={h} className="table-header">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {!requests?.data?.length ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-gray-400 text-sm">
                          No requests found.
                        </td>
                      </tr>
                    ) : requests.data.map(req => (
                      <React.Fragment key={req.id}>
                        <tr
                          id={`request-row-${req.id}`}
                          className={cn(
                            'transition-colors',
                            urlRequestId && Number(urlRequestId) === req.id
                              ? 'bg-amber-50/80 hover:bg-amber-50'
                              : 'hover:bg-gray-50/70'
                          )}
                        >
                          <td className="table-cell">
                            <div>
                              <p className="font-semibold text-gray-800 truncate max-w-[160px]">{req.organization_name}</p>
                              <p className="text-xs text-gray-400 truncate">{req.contact_person}</p>
                            </div>
                          </td>
                          <td className="table-cell font-medium text-gray-700 max-w-[160px]">
                            <span className="block truncate" title={req.event_name}>{req.event_name}</span>
                          </td>
                          <td className="table-cell text-gray-500 whitespace-nowrap tabular-nums">
                            {req.preferred_date ? new Date(req.preferred_date).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                          </td>
                          <td className="table-cell text-gray-500 tabular-nums text-center">
                            {req.expected_participants.toLocaleString()}
                          </td>
                          <td className="table-cell">
                            <span className={cn(
                              'inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full',
                              req.status === 'pending'  ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                              req.status === 'approved' ? 'bg-green-50 text-green-700 border border-green-200' :
                                                          'bg-red-50 text-red-700 border border-red-200'
                            )}>
                              <span className={cn('w-1.5 h-1.5 rounded-full',
                                req.status === 'pending' ? 'bg-amber-400' :
                                req.status === 'approved' ? 'bg-green-500' : 'bg-red-500'
                              )} />
                              {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                            </span>
                          </td>
                          <td className="table-cell text-gray-400 whitespace-nowrap tabular-nums text-xs">
                            {req.created_at.split('T')[0]}
                          </td>
                          <td className="table-cell">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setExpandedReqId(expandedReqId === req.id ? null : req.id)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="View details">
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {req.status === 'approved' && req.planting_event && hasDispatchRemaining(req) && (
                                <button
                                  onClick={() => openDispatchModal(req)}
                                  disabled={dispatching === req.id}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                                  title="Dispatch requested seedlings">
                                  <Send className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {req.status === 'approved' && hasUnusedDispatch(req) && (
                                <button
                                  onClick={() => returnDispatch(req)}
                                  disabled={dispatching === req.id}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-blue-700 hover:bg-blue-50 transition-colors disabled:opacity-50"
                                  title="Return unused seedlings">
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {req.status !== 'approved' && (
                                <button
                                  onClick={() => { setReviewModal({ req, action: 'approved' }); setReviewNote('') }}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-green-600 hover:bg-green-50 transition-colors"
                                  title="Approve">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {req.status !== 'rejected' && (
                                <button
                                  onClick={() => { setReviewModal({ req, action: 'rejected' }); setReviewNote('') }}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Reject">
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {req.status !== 'pending' && (
                                <button
                                  onClick={() => { setReviewModal({ req, action: 'pending' }); setReviewNote('') }}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                                  title="Set to Pending">
                                  <Clock className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Expanded detail row */}
                        {expandedReqId === req.id && (
                          <tr key={`${req.id}-detail`} className="bg-gray-50/80">
                            <td colSpan={7} className="px-6 py-5">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                                {/* Contact info */}
                                <div className="space-y-2">
                                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Contact Information</p>
                                  <div className="bg-white rounded-xl border border-gray-100 p-3 space-y-1.5 text-sm">
                                    <div className="flex items-center gap-2 text-gray-700">
                                      <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      <span className="font-semibold">{req.organization_name}</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-600">
                                      <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      {req.contact_person}
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-600">
                                      <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      <a href={`mailto:${req.contact_email}`} className="text-primary-600 hover:underline">{req.contact_email}</a>
                                    </div>
                                    {req.contact_phone && (
                                      <div className="flex items-center gap-2 text-gray-600">
                                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                        {req.contact_phone}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Event details */}
                                <div className="space-y-2">
                                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Event Details</p>
                                  <div className="bg-white rounded-xl border border-gray-100 p-3 space-y-1.5 text-sm">
                                    <div className="flex items-center gap-2 text-gray-700">
                                      <TreePine className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      <span className="font-semibold">{req.event_name}</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-600">
                                      <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      {req.preferred_date ? new Date(req.preferred_date).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                                    </div>
                                    {req.preferred_location && (
                                      <div className="flex items-center gap-2 text-gray-600">
                                        <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                        {req.preferred_location}
                                      </div>
                                    )}
                                    <div className="flex items-center gap-2 text-gray-600">
                                      <Users className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      {req.expected_participants.toLocaleString()} expected participants
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-600">
                                      <TreePine className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                      {req.seedlings_requested.toLocaleString()} seedlings requested
                                    </div>
                                    <div className="mt-2 border-t border-gray-100 pt-2">
                                      <p className="text-xs font-semibold text-gray-600">Requested by species</p>
                                      {Object.entries(req.seedling_quantities ?? {}).map(([speciesId, quantity]) => {
                                        const speciesItem = speciesOptions.find(item => item.id === Number(speciesId))
                                        const allocations = (req.planting_event?.seedling_allocations ?? [])
                                          .filter(allocation => allocation.mangrove_species_id === Number(speciesId))
                                        const dispatched = allocations.reduce((sum, allocation) => sum + allocation.dispatched_quantity, 0)
                                        const planted = allocations.reduce((sum, allocation) => sum + allocation.planted_quantity, 0)
                                        const returned = allocations.reduce((sum, allocation) => sum + allocation.returned_quantity, 0)
                                        return <p key={speciesId} className="mt-1 text-xs text-gray-600">
                                          {speciesItem?.local_name || speciesItem?.scientific_name || `Species #${speciesId}`}: {Number(quantity).toLocaleString()} requested · {dispatched.toLocaleString()} dispatched · {planted.toLocaleString()} planted · {returned.toLocaleString()} returned
                                        </p>
                                      })}
                                    </div>
                                  </div>
                                </div>

                                {/* Description & purpose */}
                                {(req.description || req.purpose) && (
                                  <div className="md:col-span-2 space-y-2">
                                    {req.description && (
                                      <div>
                                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Description</p>
                                        <p className="text-sm text-gray-600 bg-white rounded-xl border border-gray-100 p-3 leading-relaxed">{req.description}</p>
                                      </div>
                                    )}
                                    {req.purpose && (
                                      <div>
                                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Purpose / Objectives</p>
                                        <p className="text-sm text-gray-600 bg-white rounded-xl border border-gray-100 p-3 leading-relaxed">{req.purpose}</p>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Admin notes if reviewed */}
                                {req.admin_notes && (
                                  <div className="md:col-span-2">
                                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Admin Notes</p>
                                    <p className="text-sm text-gray-600 bg-amber-50 border border-amber-100 rounded-xl p-3">{req.admin_notes}</p>
                                  </div>
                                )}

                                {/* Quick action buttons */}
                                <div className="md:col-span-2 flex gap-3 pt-1">
                                  {req.status !== 'approved' && (
                                    <button onClick={() => { setReviewModal({ req, action: 'approved' }); setReviewNote('') }}
                                      className="btn-primary gap-2 text-sm">
                                      <CheckCircle className="w-4 h-4" /> Approve
                                    </button>
                                  )}
                                  {req.status !== 'rejected' && (
                                    <button onClick={() => { setReviewModal({ req, action: 'rejected' }); setReviewNote('') }}
                                      className="btn-danger gap-2 text-sm">
                                      <XCircle className="w-4 h-4" /> Reject
                                    </button>
                                  )}
                                  {req.status !== 'pending' && (
                                    <button onClick={() => { setReviewModal({ req, action: 'pending' }); setReviewNote('') }}
                                      className="btn-secondary gap-2 text-sm">
                                      <Clock className="w-4 h-4" /> Set Pending
                                    </button>
                                  )}
                                  <a href={`mailto:${req.contact_email}`}
                                    className="btn-secondary gap-2 text-sm ml-auto">
                                    <Mail className="w-4 h-4" /> Email {req.contact_person.split(' ')[0]}
                                  </a>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            {/* Pagination */}
            {requests && requests.last_page > 1 && (
              <div className="flex items-center justify-between text-sm">
                <p className="text-gray-400">
                  Page {requests.current_page} of {requests.last_page} · {requests.total} requests
                </p>
                <div className="flex gap-2">
                  <button disabled={reqPage <= 1} onClick={() => setReqPage(p => p - 1)}
                    className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40">â† Prev</button>
                  <button disabled={reqPage >= requests.last_page} onClick={() => setReqPage(p => p + 1)}
                    className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40">Next â†’</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* â”€â”€ Personal Info Registration Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {personalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto animate-scale-in">

            {/* Header */}
            <div className="px-5 py-4 border-b border-gray-100 bg-amber-50 rounded-t-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <UserCheck className="w-4 h-4 text-amber-600" />
                    <h3 className="font-bold text-sm text-amber-800">Participant Registration</h3>
                  </div>
                  <p className="text-xs text-amber-700 line-clamp-1">"{personalModal.name}"</p>
                  <p className="text-xs text-amber-600 mt-0.5">
                    Your registration will be reviewed. You'll be notified at the email you provide.
                  </p>
                </div>
                <button onClick={() => { setPersonalModal(null); setPersonalSuccess(false) }}
                  className="p-1.5 rounded-lg hover:bg-amber-100 transition-colors shrink-0">
                  <X className="w-4 h-4 text-amber-600" />
                </button>
              </div>
            </div>

            {personalSuccess ? (
              /* Success state */
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center mx-auto">
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
                <div>
                  <h4 className="font-bold text-gray-900">Registration Submitted!</h4>
                  <p className="text-sm text-gray-500 mt-1">
                    {personalRegistrationStatus === 'pending_approval' ? <>Your registration is <strong>pending approval</strong>. The event organizer will review your application and notify you at <strong>{personalForm.email}</strong>.</> : <>Your place is confirmed for this event. We have recorded your details and notified MENRO.</>}
                  </p>
                </div>
                <button onClick={() => { setPersonalModal(null); setPersonalSuccess(false) }}
                  className="btn-primary w-full">Done</button>
              </div>
            ) : (
              /* Form */
              <div className="p-5 space-y-4">
                <p className="text-xs text-gray-500 bg-gray-50 rounded-xl p-3 border border-gray-100">
                  Please provide your participant details. MENRO can view these details when reviewing event registrations. Fields marked <span className="text-red-500">*</span> are required.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="label">Full Name <span className="text-red-500">*</span></label>
                    <input className="input" placeholder="e.g. Juan dela Cruz"
                      value={personalForm.full_name}
                      onChange={e => setPersonalForm(f => ({ ...f, full_name: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Email Address <span className="text-red-500">*</span></label>
                    <input type="email" className="input" placeholder="you@email.com"
                      value={personalForm.email}
                      onChange={e => setPersonalForm(f => ({ ...f, email: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Phone Number <span className="text-red-500">*</span></label>
                    <input className="input" placeholder="09XX-XXX-XXXX"
                      value={personalForm.phone}
                      onChange={e => setPersonalForm(f => ({ ...f, phone: e.target.value }))} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Home Address <span className="text-red-500">*</span></label>
                    <input className="input" placeholder="Barangay, Municipality, Province"
                      value={personalForm.address}
                      onChange={e => setPersonalForm(f => ({ ...f, address: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Age <span className="text-red-500">*</span></label>
                    <input type="number" min={10} max={120} className="input" placeholder="e.g. 25"
                      value={personalForm.age}
                      onChange={e => setPersonalForm(f => ({ ...f, age: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Gender</label>
                    <select className="input" value={personalForm.gender}
                      onChange={e => setPersonalForm(f => ({ ...f, gender: e.target.value }))}>
                      <option value="">Prefer not to say</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Organization / Affiliation</label>
                    <input className="input" placeholder="e.g. School, NGO, Company, Government Office"
                      value={personalForm.organization}
                      onChange={e => setPersonalForm(f => ({ ...f, organization: e.target.value }))} />
                  </div>

                  {/* Representative option */}
                  <div className="sm:col-span-2">
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input type="checkbox" className="mt-0.5 rounded text-primary-600 w-4 h-4 shrink-0"
                        checked={personalForm.is_representative}
                        onChange={e => setPersonalForm(f => ({
                          ...f,
                          is_representative: e.target.checked,
                          group_size: e.target.checked
                            ? (Number(f.group_size) >= 2 ? f.group_size : '2')
                            : '1',
                        }))} />
                      <div>
                        <span className="text-sm font-semibold text-gray-800">I am a representative joining on behalf of a group or organization</span>
                        <p className="text-xs text-gray-400 mt-0.5">Check this if you are requesting to bring multiple people from your organization.</p>
                      </div>
                    </label>
                  </div>

                  {personalForm.is_representative && (
                    <div className="sm:col-span-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <label className="label text-amber-800">Number of People Joining (including yourself) <span className="text-red-500">*</span></label>
                      <input type="number" min={2} max={500} className="input" placeholder="e.g. 15"
                        value={personalForm.group_size}
                        onChange={e => setPersonalForm(f => ({ ...f, group_size: e.target.value }))} />
                      <p className="text-xs text-amber-600 mt-1.5">MENRO will review and confirm the number of slots available for your group.</p>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="label">Why do you want to join?</label>
                    <textarea className="input resize-none" rows={3}
                      placeholder="Share your motivation for joining this planting event…"
                      value={personalForm.motivation}
                      onChange={e => setPersonalForm(f => ({ ...f, motivation: e.target.value }))} />
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button onClick={() => { setPersonalModal(null); setConfirmJoin(false) }} className="btn-secondary flex-1">Cancel</button>
                  <button onClick={submitPersonalRegistration} disabled={personalSubmitting}
                    className="btn-primary flex-1 gap-2">
                    <Send className="w-4 h-4" />
                    {personalSubmitting ? 'Submitting…' : 'Register to Join'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Confirm Participant Registration Modal ─────────────────────────── */}
      {personalModal && confirmJoin && !personalSuccess && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" aria-labelledby="confirm-join-title" className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-100 bg-emerald-50/70 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="confirm-join-title" className="text-sm font-bold text-emerald-950">Confirm Event Registration</h2>
                  <p className="text-xs text-emerald-700">Confirm that you want to join “{personalModal.name}”?</p>
                </div>
              </div>
              <button onClick={() => setConfirmJoin(false)} disabled={personalSubmitting} className="p-1.5 rounded-lg hover:bg-emerald-100/70 transition-colors">
                <X className="w-4 h-4 text-emerald-700" />
              </button>
            </div>
            <div className="p-6 space-y-2.5 text-sm">
              {(() => {
                const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
                  <div className="flex gap-3">
                    <span className="w-32 shrink-0 text-gray-400 font-medium text-xs uppercase tracking-wide pt-0.5">{k}</span>
                    <span className="text-gray-800 font-medium min-w-0 break-words">{v}</span>
                  </div>
                )
                return (
                  <>
                    <Row k="Event" v={personalModal.name} />
                    <Row k="Date & Time" v={formatDate(personalModal.scheduled_at)} />
                    <Row k="Full Name" v={personalForm.full_name} />
                    <Row k="Email" v={personalForm.email} />
                    <Row k="Phone" v={personalForm.phone} />
                    <Row k="Address" v={personalForm.address} />
                    <Row k="Age" v={`${personalForm.age} yrs old`} />
                    {personalForm.organization && <Row k="Organization" v={personalForm.organization} />}
                    <Row
                      k="Participants"
                      v={personalForm.is_representative
                        ? `Group of ${personalForm.group_size} people`
                        : 'Individual (1 person)'}
                    />
                  </>
                )
              })()}
            </div>
            <div className="flex gap-3 p-6 pt-0">
              <button onClick={() => setConfirmJoin(false)} disabled={personalSubmitting} className="btn-secondary flex-1">
                Back to Edit
              </button>
              <button onClick={confirmPersonalRegistration} disabled={personalSubmitting} className="btn-primary flex-1 gap-2">
                {personalSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {personalSubmitting ? 'Submitting…' : 'Confirm & Join'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Generic Confirmation Modal (Cancel Registration / Attendance / Delete Event) ── */}
      {confirmPrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-scale-in">
            <div className={cn(
              'px-6 py-4 border-b flex items-center justify-between',
              confirmPrompt.tone === 'danger' ? 'bg-red-50 border-red-100' : 'bg-emerald-50 border-emerald-100'
            )}>
              <h3 className={cn(
                'font-bold text-sm',
                confirmPrompt.tone === 'danger' ? 'text-red-900' : 'text-emerald-900'
              )}>
                {confirmPrompt.title}
              </h3>
              <button
                onClick={() => !confirmPromptBusy && setConfirmPrompt(null)}
                disabled={confirmPromptBusy}
                className="p-1.5 rounded-lg hover:bg-black/5 transition-colors"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-gray-600 leading-relaxed">{confirmPrompt.message}</p>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setConfirmPrompt(null)}
                  disabled={confirmPromptBusy}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    setConfirmPromptBusy(true)
                    try {
                      await confirmPrompt.onConfirm()
                      setConfirmPrompt(null)
                    } finally {
                      setConfirmPromptBusy(false)
                    }
                  }}
                  disabled={confirmPromptBusy}
                  className={cn('flex-1', confirmPrompt.tone === 'danger' ? 'btn-danger' : 'btn-primary')}
                >
                  {confirmPromptBusy ? 'Processing…' : confirmPrompt.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* â”€â”€ Review Request Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {eventToDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-event-title"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-red-100 bg-red-50">
              <h2 id="delete-event-title" className="font-bold text-red-900">Permanently delete this event?</h2>
              <p className="text-sm text-red-800 mt-1 font-semibold">{eventToDelete.name}</p>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-sm text-gray-700">
                This removes the event and its linked request from every account, along with registrations,
                attendance confirmations, and event accomplishment records. This cannot be undone.
              </p>
              <p className="text-sm text-gray-600">
                Any unused dispatched seedlings will be returned. Existing inventory movement history,
                including planted quantities, will be kept.
              </p>
              <label htmlFor="delete-event-confirmation" className="block text-xs font-bold text-gray-700">
                Type the event name to confirm
              </label>
              <input
                id="delete-event-confirmation"
                autoComplete="off"
                value={deleteConfirmationValue}
                onChange={event => setDeleteConfirmationValue(event.target.value)}
                disabled={deletingEvent}
                className="input w-full"
                placeholder={eventToDelete.name}
              />
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setEventToDelete(null); setDeleteConfirmationValue('') }}
                  disabled={deletingEvent}
                  className="btn-secondary flex-1"
                >
                  Keep Event
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteEvent}
                  disabled={deletingEvent || deleteConfirmationValue.trim() !== eventToDelete.name}
                  className="btn-danger flex-1"
                >
                  {deletingEvent ? 'Deleting…' : 'Permanently Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-scale-in">
            {/* Header */}
            <div className={cn(
              'px-5 py-4 rounded-t-2xl border-b',
              reviewModal.action === 'approved' ? 'bg-green-50 border-green-200' :
              reviewModal.action === 'rejected' ? 'bg-red-50 border-red-200' :
                                                  'bg-amber-50 border-amber-200'
            )}>
              <div className="flex items-center gap-2">
                {reviewModal.action === 'approved' ? <CheckCircle className="w-5 h-5 text-green-600" /> :
                 reviewModal.action === 'rejected' ? <XCircle className="w-5 h-5 text-red-600" /> :
                                                     <Clock className="w-5 h-5 text-amber-600" />}
                <h3 className={cn('font-bold text-sm',
                  reviewModal.action === 'approved' ? 'text-green-800' :
                  reviewModal.action === 'rejected' ? 'text-red-800' : 'text-amber-800')}>
                  {reviewModal.action === 'approved' ? 'Approve Request' :
                   reviewModal.action === 'rejected' ? 'Reject Request' : 'Set to Pending'}
                </h3>
              </div>
              <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                "{reviewModal.req.organization_name}" — {reviewModal.req.event_name}
              </p>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="label">
                  Admin Notes
                  <span className="text-gray-400 font-normal normal-case ml-1">(optional)</span>
                </label>
                <textarea
                  className="input resize-none"
                  rows={3}
                  placeholder={
                    reviewModal.action === 'approved'
                      ? 'e.g. Approved. Please coordinate with MENRO office for site assignment.'
                      : reviewModal.action === 'rejected'
                      ? 'e.g. Rejected due to scheduling conflict. Please resubmit for a later date.'
                      : 'Add a note for this request…'
                  }
                  value={reviewNote}
                  onChange={e => setReviewNote(e.target.value)}
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={submitReview}
                  disabled={reviewing !== null}
                  className={cn('flex-1',
                    reviewModal.action === 'approved' ? 'btn-primary' :
                    reviewModal.action === 'rejected' ? 'btn-danger' : 'btn-secondary')}>
                  {reviewing !== null ? 'Submitting…' :
                   reviewModal.action === 'approved' ? 'Confirm Approval' :
                   reviewModal.action === 'rejected' ? 'Confirm Rejection' : 'Set to Pending'}
                </button>
                <button onClick={() => { setReviewModal(null); setReviewNote('') }}
                  className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {dispatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <header className="border-b border-emerald-100 bg-emerald-50 px-5 py-4">
              <h2 className="font-bold text-emerald-900">Dispatch seedlings</h2>
              <p className="mt-1 text-sm text-gray-600">{dispatchModal.event_name} · confirm quantity by species</p>
            </header>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto p-5">
              {Object.entries(dispatchModal.seedling_quantities ?? {}).map(([speciesId, requested]) => {
                const dispatched = (dispatchModal.planting_event?.seedling_allocations ?? [])
                  .filter(allocation => allocation.mangrove_species_id === Number(speciesId))
                  .reduce((sum, allocation) => sum + allocation.dispatched_quantity, 0)
                const remaining = Math.max(0, Number(requested) - dispatched)
                const speciesItem = speciesOptions.find(item => item.id === Number(speciesId))
                const stock = dispatchSiteStock[Number(speciesId)]
                const toDispatch = Number(dispatchQuantities[speciesId] ?? '0')
                const hasShortage = stock !== undefined && toDispatch > stock

                return <div key={speciesId} className={cn('rounded-xl border p-3 text-sm', hasShortage ? 'border-red-300 bg-red-50/50' : 'border-gray-200')}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-gray-800">{speciesItem?.local_name || speciesItem?.scientific_name || `Species #${speciesId}`}</span>
                    <span className={cn('text-xs font-medium', stock !== undefined && stock < 1 ? 'text-red-600' : 'text-emerald-700')}>
                      {loadingDispatchStock ? 'Checking stock…' : stock !== undefined ? `${stock.toLocaleString()} available at site` : ''}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    Requested: {Number(requested).toLocaleString()} · Dispatched so far: {dispatched.toLocaleString()} · Undispatched: {remaining.toLocaleString()}
                  </div>
                  <label className="mt-2 block">
                    <span className="text-xs font-medium text-gray-700">Dispatch quantity:</span>
                    <input type="number" min={0} max={remaining} step={1} className={cn('input mt-1', hasShortage && 'border-red-400 focus:border-red-400')}
                      value={dispatchQuantities[speciesId] ?? '0'}
                      onChange={event => setDispatchQuantities(current => ({ ...current, [speciesId]: event.target.value }))}
                      disabled={remaining < 1} />
                  </label>
                  {hasShortage && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Stock shortage: cannot dispatch {toDispatch.toLocaleString()} seedlings because only {stock.toLocaleString()} are available at this site.
                    </p>
                  )}
                </div>
              })}
            </div>
            <footer className="flex gap-3 border-t border-gray-100 p-5">
              {(() => {
                const anyShortage = Object.entries(dispatchQuantities).some(([spId, qty]) => {
                  const stock = dispatchSiteStock[Number(spId)]
                  return stock !== undefined && Number(qty) > stock
                })
                return (
                  <button onClick={submitDispatch} disabled={dispatching === dispatchModal.id || anyShortage} className="btn-primary flex-1 justify-center disabled:opacity-50">
                    {dispatching === dispatchModal.id ? 'Dispatching…' : 'Confirm dispatch'}
                  </button>
                )
              })()}
              <button onClick={() => setDispatchModal(null)} disabled={dispatching === dispatchModal.id} className="btn-secondary">Cancel</button>
            </footer>
          </section>
        </div>
      )}

      {/* â”€â”€ Create / Edit Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <h2 className="text-base font-bold text-gray-900">
                {editingEvent ? 'Edit Event' : 'Create Planting Event'}
              </h2>
              <button onClick={() => setModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* 1. Event Title */}
              <div>
                <label className="label">Event Title *</label>
                <input className="input" placeholder="e.g. Caminawit Mangrove Planting Day"
                  value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>

              {/* 2. Restoration Site — searchable dropdown */}
              <div className="relative">
                <label className="label">Restoration Site *</label>
                {(() => {
                  const selectedSite = sites.find(s => String(s.id) === form.restoration_site_id)
                  const q = siteSearch.trim().toLowerCase()
                  const matches = sites.filter(s =>
                    !q || s.name.toLowerCase().includes(q) || (s.barangay ?? '').toLowerCase().includes(q))
                  return (
                    <>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          className="input pl-9"
                          placeholder="Search restoration site…"
                          value={siteDropdownOpen ? siteSearch : (selectedSite ? `${selectedSite.name} — ${selectedSite.barangay ?? ''}` : siteSearch)}
                          onFocus={() => { setSiteDropdownOpen(true); setSiteSearch('') }}
                          onChange={e => { setSiteSearch(e.target.value); setSiteDropdownOpen(true) }}
                        />
                        {selectedSite && !siteDropdownOpen && (
                          <button type="button" onClick={() => { setForm(f => ({ ...f, restoration_site_id: '' })); setSiteSearch('') }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {siteDropdownOpen && (
                        <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                          {matches.length === 0 ? (
                            <p className="px-3 py-2 text-sm text-gray-400">No sites found</p>
                          ) : matches.map(s => (
                            <button key={s.id} type="button"
                              onClick={() => { setForm(f => ({ ...f, restoration_site_id: String(s.id) })); setSiteDropdownOpen(false); setSiteSearch('') }}
                              className={cn('w-full text-left px-3 py-2 hover:bg-primary-50 flex items-center justify-between gap-2',
                                String(s.id) === form.restoration_site_id && 'bg-primary-50')}>
                              <span className="min-w-0">
                                <span className="text-sm font-medium text-gray-800 block truncate">{s.name}</span>
                                <span className="text-xs text-gray-400">{s.barangay ? `Brgy. ${s.barangay}` : '—'}</span>
                              </span>
                              <Badge label={s.status} type="status" />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>

              {/* 3. Target Mangrove Species — inventory-constrained multi-select */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="label mb-0">Target Mangrove Species *</label>
                  {availabilityLoading && (
                    <span className="text-[11px] text-gray-400">Checking inventory…</span>
                  )}
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 p-1.5 space-y-0.5">
                  {speciesOptions.length === 0 ? (
                    <p className="px-2 py-1.5 text-sm text-gray-400">Loading species…</p>
                  ) : speciesOptions.map(sp => {
                    const checked = form.target_species.includes(sp.scientific_name)
                    const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
                    const spNames = new Set([sp.scientific_name, sp.local_name, ...(sp.local_name?.split(/[\/,;|]+/) ?? [])].filter(Boolean).map(x => norm(String(x))))
                    const stock = seedlingAvailability.length > 0
                      ? seedlingAvailability
                          .filter(entry =>
                            entry.mangrove_species_ids?.includes(sp.id)
                            || [entry.species_name, ...(entry.species_name.split(/[\/,;|]+/))].some(n => spNames.has(norm(n)))
                          )
                          .reduce((sum, entry) => sum + Math.max(0, Number(form.restoration_site_id ? entry.eligible_remaining : entry.total_remaining) || 0), 0)
                      : null
                    const outOfStock = stock !== null && stock < 1
                    const disabled = outOfStock && !checked && !editingEvent
                    return (
                      <label key={sp.id}
                        className={cn('flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-sm',
                          disabled
                            ? 'bg-gray-50 text-gray-400 cursor-not-allowed opacity-65'
                            : checked
                              ? 'bg-primary-50 text-primary-800 cursor-pointer'
                              : 'hover:bg-gray-50 text-gray-700 cursor-pointer')}>
                        <span className="flex items-center gap-2 min-w-0">
                          <input type="checkbox" checked={checked} disabled={disabled}
                            onChange={() => toggleTargetSpecies(sp.scientific_name)}
                            className="rounded text-primary-600 w-4 h-4 shrink-0" />
                          <span className="min-w-0 truncate">
                            <span className="italic">{sp.scientific_name}</span>
                            {sp.local_name && <span className="text-gray-400 not-italic"> — {sp.local_name}</span>}
                          </span>
                        </span>
                        {stock !== null && (
                          <span className={cn('shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                            stock > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
                            {stock > 0 ? `${stock.toLocaleString()} left` : 'Out of stock'}
                          </span>
                        )}
                      </label>
                    )
                  })}
                </div>
              </div>

              {/* 4. Automatic Zonation Information — from selected species */}
              {form.target_species.length > 0 && (
                <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-3">
                  <p className="text-xs font-bold text-teal-800 mb-2 flex items-center gap-1.5">
                    <Leaf className="w-3.5 h-3.5" /> Selected Species &amp; Recommended Zonation
                  </p>
                  <div className="space-y-1">
                    {form.target_species.map(name => {
                      const z = getZonation(name)
                      const sp = speciesOptions.find(s => s.scientific_name === name)
                      return (
                        <div key={name} className="flex items-center justify-between gap-3 text-xs">
                          <span className="italic text-gray-700 truncate">
                            {name}{sp?.local_name ? <span className="not-italic text-gray-400"> — {sp.local_name}</span> : null}
                          </span>
                          <span className="shrink-0 inline-flex items-center rounded-full bg-white border border-teal-200 text-teal-700 px-2 py-0.5 font-medium">
                            {z ? z.zone : '—'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* 5. Schedule and Capacity */}
              <div className="pt-1">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Schedule and Capacity</p>
                <div className="space-y-4">
                  <div>
                    <label className="label">Date &amp; Time *</label>
                    <input className="input" type="datetime-local"
                      value={form.scheduled_at} onChange={e => setForm(f => ({ ...f, scheduled_at: e.target.value }))} />
                    <EventScheduleConditionHint dateStr={form.scheduled_at} />
                  </div>
                  <div>
                    <label className="label">Max Number of Volunteers *</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {CAPACITY_PRESETS.map(n => (
                        <button key={n} type="button"
                          onClick={() => setForm(f => ({ ...f, max_volunteers: String(n) }))}
                          className={cn('px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors',
                            Number(form.max_volunteers) === n
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300')}>
                          {n}
                        </button>
                      ))}
                      <input className="input w-28 ml-1" type="number" min={1} step={1} placeholder="Custom"
                        value={form.max_volunteers} onChange={e => setForm(f => ({ ...f, max_volunteers: e.target.value }))} />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">Pick a preset or enter a custom capacity.</p>
                  </div>
                </div>
              </div>

              {/* 6. Additional Notes + Quick Add */}
              <div>
                <label className="label">Additional Notes</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_NOTES.map(note => {
                    const active = form.notes.split(',').map(s => s.trim()).includes(note)
                    return (
                      <button key={note} type="button" onClick={() => toggleQuickNote(note)}
                        className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                          active ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300')}>
                        {active ? <CheckCircle className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        {note}
                      </button>
                    )
                  })}
                </div>
                <textarea className="input resize-none" rows={3}
                  placeholder="Other reminders or instructions (optional)…"
                  value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>

              {/* 7. Status */}
              <div>
                <label className="label">Status</label>
                <select className="input" value={form.status}
                  onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                  {EVENT_STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                </select>
              </div>
            </div>

            <div className="flex gap-3 p-6 pt-0">
              <button onClick={() => setModal(false)} className="btn-secondary flex-1">Cancel</button>
              <button onClick={submitForm} disabled={submitting} className="btn-primary flex-1">
                {submitting ? 'Saving…' : editingEvent ? 'Update Event' : 'Create Event'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Planting Event dialog (new events only) ─────────────────── */}
      {confirmCreate && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <h2 className="text-base font-bold text-gray-900">Confirm Planting Event</h2>
              <button onClick={() => setConfirmCreate(false)} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="p-6 space-y-2.5 text-sm">
              {(() => {
                const site = sites.find(s => String(s.id) === form.restoration_site_id)
                const zonations = Array.from(new Set(
                  form.target_species.map(s => getZonation(s)?.zone).filter(Boolean) as string[]
                ))
                let whenStr = form.scheduled_at
                try { whenStr = format(parseISO(form.scheduled_at), 'MMMM d, yyyy — h:mm a') } catch {}
                const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
                  <div className="flex gap-3">
                    <span className="w-36 shrink-0 text-gray-400 font-medium">{k}</span>
                    <span className="text-gray-800 min-w-0">{v}</span>
                  </div>
                )
                return (
                  <>
                    <Row k="Event Title" v={form.name} />
                    <Row k="Restoration Site" v={site ? `${site.name}${site.barangay ? ` (Brgy. ${site.barangay})` : ''}` : '—'} />
                    <Row k="Target Species" v={<span className="italic">{form.target_species.join(', ') || '—'}</span>} />
                    <Row k="Zonation" v={zonations.join(', ') || '—'} />
                    <Row k="Date & Time" v={whenStr} />
                    <Row k="Volunteer Capacity" v={form.max_volunteers} />
                    <Row k="Additional Notes" v={form.notes.trim() || '—'} />
                    <Row k="Status" v={form.status.charAt(0).toUpperCase() + form.status.slice(1)} />
                  </>
                )
              })()}
            </div>
            <div className="flex gap-3 p-6 pt-0">
              <button onClick={() => setConfirmCreate(false)} disabled={submitting} className="btn-secondary flex-1">
                Back to Edit
              </button>
              <button onClick={() => saveEvent()} disabled={submitting} className="btn-primary flex-1">
                {submitting ? 'Creating…' : 'Confirm & Create Event'}
              </button>
            </div>
          </div>
        </div>
      )}
      {detailEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm p-4 flex items-center justify-center animate-fade-in"
          onClick={() => { setDetailEvent(null); setHighlightedRegId(null) }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-detail-title"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-in"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-950 to-teal-900 text-white">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Planting Event Details
                </p>
                <h2 id="event-detail-title" className="text-lg font-bold leading-snug mt-0.5">
                  {detailEvent.name}
                </h2>
              </div>
              <button
                onClick={() => { setDetailEvent(null); setHighlightedRegId(null) }}
                aria-label="Close details"
                className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {detailEvent.description && (
                <div className="rounded-xl bg-gray-50 border border-gray-100 p-3.5 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {detailEvent.description}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <p className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">Date & Time</p>
                  <p className="text-gray-800 font-semibold mt-1">{formatDate(detailEvent.scheduled_at)}</p>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <p className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">Site & Location</p>
                  <p className="text-gray-800 font-semibold mt-1">
                    {detailEvent.site?.name ?? 'Restoration Site'}
                    {detailEvent.location_name ? ` · ${detailEvent.location_name}` : ''}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <p className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">Remaining Spots</p>
                  <p className="text-gray-800 font-semibold mt-1">
                    {detailEvent.remaining_capacity ?? detailEvent.max_volunteers} of {detailEvent.max_volunteers} available
                  </p>
                </div>
              </div>

              {canManage && (() => {
                const regs = detailEvent.registrations ?? []
                const pendingCount = regs.filter(
                  r => r.registration_status === 'pending_approval' || (r.registration_status === 'confirmed' && !r.admin_notes)
                ).length
                const confirmedCount = regs.filter(
                  r => r.registration_status === 'confirmed' && !!r.admin_notes
                ).length
                return (
                  <div className="border-t border-gray-100 pt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-gray-900">
                          Participant Join Requests & Registrations ({regs.length})
                        </h3>
                        <p className="text-xs text-gray-500">
                          Review participant details and confirm them to join this planting event.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs">
                        {pendingCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3" /> {pendingCount} Awaiting Confirmation
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> {confirmedCount} Confirmed
                        </span>
                      </div>
                    </div>

                    {regs.length > 0 ? (
                      <div className="space-y-3">
                        {regs.map(reg => {
                          const isConfirmedByMenro = reg.registration_status === 'confirmed' && !!reg.admin_notes
                          const isRejected = reg.registration_status === 'rejected'
                          const isPending = !isConfirmedByMenro && !isRejected
                          const isHighlighted = highlightedRegId === reg.id
                          const isBusy = reviewingRegId === reg.id

                          return (
                            <div
                              key={reg.id}
                              id={`event-reg-${reg.id}`}
                              className={cn(
                                'rounded-xl border p-4 text-xs transition-all space-y-3',
                                isHighlighted
                                  ? 'border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/30'
                                  : isPending
                                  ? 'border-amber-200 bg-amber-50/20'
                                  : isConfirmedByMenro
                                  ? 'border-emerald-200 bg-emerald-50/20'
                                  : 'border-gray-200 bg-gray-50'
                              )}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-sm font-bold text-gray-900">
                                      {reg.full_name ?? 'Participant'}
                                    </p>
                                    {(reg.group_size ?? 1) > 1 ? (
                                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                        Group of {reg.group_size}
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600">
                                        Individual
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-gray-500 mt-0.5">
                                    {reg.age ? `${reg.age} yrs old` : ''}
                                    {reg.age && reg.gender ? ' · ' : ''}
                                    {reg.gender ? reg.gender : ''}
                                  </p>
                                </div>

                                {/* Status Badge */}
                                {isConfirmedByMenro ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed to Join
                                  </span>
                                ) : isRejected ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-700 border border-red-200">
                                    <XCircle className="w-3.5 h-3.5" /> Rejected
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                    <Clock className="w-3.5 h-3.5" /> Awaiting Confirmation
                                  </span>
                                )}
                              </div>

                              {/* Contact & Personal Details Grid */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-600 bg-white/80 rounded-lg p-3 border border-gray-100">
                                <p className="flex items-center gap-1.5">
                                  <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                  <span className="truncate">{reg.email ?? 'No email provided'}</span>
                                </p>
                                <p className="flex items-center gap-1.5">
                                  <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                  <span>{reg.phone || 'No phone provided'}</span>
                                </p>
                                {reg.address && (
                                  <p className="flex items-center gap-1.5 sm:col-span-2">
                                    <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                    <span>{reg.address}</span>
                                  </p>
                                )}
                                {reg.organization && (
                                  <p className="flex items-center gap-1.5 sm:col-span-2">
                                    <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                    <span>Organization: <strong className="text-gray-800">{reg.organization}</strong></span>
                                  </p>
                                )}
                                {reg.motivation && (
                                  <p className="sm:col-span-2 text-gray-600 italic border-t border-gray-100 pt-1.5 mt-0.5">
                                    “{reg.motivation}”
                                  </p>
                                )}
                              </div>

                              {/* MENRO Action Buttons */}
                              <div className="flex items-center justify-end gap-2 pt-1">
                                {!isConfirmedByMenro && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => reviewParticipantRegistration(detailEvent.id, reg.id, 'confirmed')}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50"
                                  >
                                    {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                    Confirm Participant to Join
                                  </button>
                                )}
                                {!isRejected && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => reviewParticipantRegistration(detailEvent.id, reg.id, 'rejected')}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-red-200 text-red-600 bg-white hover:bg-red-50 transition-colors disabled:opacity-50"
                                  >
                                    {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                    {isConfirmedByMenro ? 'Revoke / Reject' : 'Reject'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-xs text-gray-500">
                        No participant registrations yet.
                      </p>
                    )}
                  </div>
                )
              })()}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-end gap-2">
              {canConfirm && (
                <div className="flex flex-wrap items-center gap-2">
                  {attendance.has(detailEvent.id) && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      You Are Attending
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleAttendance(detailEvent.id)}
                    disabled={attendanceBusy === detailEvent.id}
                    className={cn(
                      'min-h-10 px-5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors',
                      attendance.has(detailEvent.id)
                        ? 'bg-white text-red-600 border border-red-200 hover:bg-red-50'
                        : 'btn-primary'
                    )}
                  >
                    {attendanceBusy === detailEvent.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : attendance.has(detailEvent.id)
                        ? <X className="w-4 h-4" />
                        : <CheckCircle2 className="w-4 h-4" />}
                    {attendance.has(detailEvent.id) ? 'Cancel Attendance' : 'I Will Attend'}
                  </button>
                </div>
              )}
              {canRegister && !registered.has(detailEvent.id) && !pendingReg.has(detailEvent.id) && (detailEvent.remaining_capacity ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => handleRegister(detailEvent)}
                  disabled={registering === detailEvent.id}
                  className="btn-primary min-h-10 px-5 justify-center"
                >
                  {registering === detailEvent.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                  Register to Join
                </button>
              )}
              <button
                onClick={() => { setDetailEvent(null); setHighlightedRegId(null) }}
                className={canConfirm || canRegister ? 'btn-secondary min-h-10 px-5 justify-center' : 'btn-primary min-h-10 px-6 justify-center'}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </SidebarLayout>
  )
}
