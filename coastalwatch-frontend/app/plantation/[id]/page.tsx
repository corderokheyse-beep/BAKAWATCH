'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import nextDynamic from 'next/dynamic'
import SidebarLayout from '@/components/layout/SidebarLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import Badge from '@/components/ui/Badge'
import { useAuth } from '@/lib/auth-context'
import { fetchMyPlantationRecords, fetchSites, fetchSpecies } from '@/lib/mangrove-api'
import api from '@/lib/api'
import type { PlantationRecord, MonitoringRecord, RestorationSite, MangroveSpecies } from '@/lib/types'
import { formatDate } from '@/lib/utils'
import {
  TreePine, MapPin, CalendarDays, Leaf, Activity,
  ChevronLeft, ChevronRight, AlertTriangle, CheckCircle2, ImageOff,
  Pencil, Trash2, User as UserIcon, Compass, RefreshCw, X, Loader2, Camera,
} from 'lucide-react'
import toast from 'react-hot-toast'

const MapView = nextDynamic(() => import('@/components/map/MapView'), { ssr: false })

export default function PlantationRecordDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router  = useRouter()
  const { user, loading: authLoading } = useAuth()

  const [record, setRecord]         = useState<PlantationRecord | null>(null)
  const [monitoring, setMonitoring] = useState<MonitoringRecord[]>([])
  const [loading, setLoading]       = useState(true)
  const [notFound, setNotFound]     = useState(false)
  const [editOpen, setEditOpen]     = useState(false)
  const [saving, setSaving]         = useState(false)
  const [deleting, setDeleting]     = useState(false)
  const [sites, setSites]           = useState<RestorationSite[]>([])
  const [species, setSpecies]       = useState<MangroveSpecies[]>([])
  const [selectedMonitoring, setSelectedMonitoring] = useState<MonitoringRecord | null>(null)
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string; date?: string } | null>(null)
  const [editForm, setEditForm]     = useState({
    restoration_site_id: '',
    species_name: '',
    seedlings_planted: '1',
    date_planted: '',
    seedling_source: '',
    status: 'active',
    latitude: '',
    longitude: '',
    is_replacement: false,
  })

  useEffect(() => {
    if (authLoading) return
    if (!user) { router.replace('/login'); return }
  }, [authLoading, user, router])

  useEffect(() => {
    if (authLoading || !user) return

    const recordId = Number(id)

    // Step 1: find the plantation record from the user's own list
    fetchMyPlantationRecords()
      .then(list => {
        const rec = list.find(r => r.id === recordId) ?? null
        if (!rec) { setNotFound(true); setLoading(false); return }
        setRecord(rec)
        setEditForm({
          restoration_site_id: String(rec.restoration_site_id ?? ''),
          species_name: rec.species_name ?? '',
          seedlings_planted: String(rec.seedlings_planted ?? 1),
          date_planted: rec.date_planted?.slice(0, 10) ?? '',
          seedling_source: rec.seedling_source ?? 'Nursery',
          status: rec.status ?? 'active',
          latitude: String(rec.latitude ?? ''),
          longitude: String(rec.longitude ?? ''),
          is_replacement: Boolean(rec.is_replacement),
        })
        if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === '1') {
          setEditOpen(true)
        }

        // Step 2: fetch all monitoring records for the site, then filter to this plantation record
        api.get(`/sites/${rec.restoration_site_id}/monitoring-records`)
          .then(res => {
            const all: MonitoringRecord[] = res.data?.data ?? res.data ?? []
            // Filter to only records that belong to this plantation record
            const mine = all.filter(m => m.plantation_record_id === recordId)
            setMonitoring(mine)
          })
          .catch(() => setMonitoring([]))
          .finally(() => setLoading(false))
      })
      .catch(() => {
        setNotFound(true)
        setLoading(false)
      })
  }, [authLoading, user, id]) // eslint-disable-line

  if (authLoading || loading) return (
    <SidebarLayout>
      <div className="flex items-center justify-center min-h-[60vh]">
        <LoadingSpinner />
      </div>
    </SidebarLayout>
  )

  if (notFound || !record) {
    return (
      <SidebarLayout>
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
          <TreePine className="w-12 h-12 text-gray-300 mx-auto" />
          <h2 className="text-lg font-bold text-gray-900">Record not found</h2>
          <p className="text-sm text-gray-500">
            This plantation record doesn't exist or you don't have access to it.
          </p>
          <button onClick={() => router.back()} className="btn-secondary mt-2">Go back</button>
        </div>
      </SidebarLayout>
    )
  }

  const sortedMonitoring = [...monitoring].sort((a, b) => {
    const diff = new Date(b.monitoring_date).getTime() - new Date(a.monitoring_date).getTime()
    return diff !== 0 ? diff : b.id - a.id
  })

  const initialSeedlings = Math.max(1, record.seedlings_planted ?? 1)
  const latestCheck = sortedMonitoring[0] ?? null
  const hasLatestCounts = Boolean(latestCheck && (latestCheck.survived_count != null || latestCheck.dead_count != null))
  const survivingSeedlings = latestCheck
    ? (hasLatestCounts
        ? Math.min(initialSeedlings, Math.max(0, latestCheck.survived_count ?? 0))
        : (latestCheck.survival_status === 'alive' ? initialSeedlings : 0))
    : initialSeedlings
  const deadSeedlings = latestCheck
    ? (hasLatestCounts
        ? Math.min(initialSeedlings, Math.max(0, latestCheck.dead_count ?? 0))
        : (latestCheck.survival_status === 'dead' ? initialSeedlings : 0))
    : 0
  const survivalRatePct = Math.round((survivingSeedlings / initialSeedlings) * 1000) / 10
  const mortalityRatePct = Math.round((deadSeedlings / initialSeedlings) * 1000) / 10

  const canModify = Boolean(user && (user.id === record.submitted_by || ['menro', 'admin', 'staff'].includes(user.role)))

  const openEditModal = () => {
    if (!sites.length) fetchSites().then(setSites).catch(() => {})
    if (!species.length) fetchSpecies().then(setSpecies).catch(() => {})
    setEditForm({
      restoration_site_id: String(record.restoration_site_id ?? ''),
      species_name: record.species_name ?? '',
      seedlings_planted: String(record.seedlings_planted ?? 1),
      date_planted: record.date_planted?.slice(0, 10) ?? '',
      seedling_source: record.seedling_source ?? 'Nursery',
      status: record.status ?? 'active',
      latitude: String(record.latitude ?? ''),
      longitude: String(record.longitude ?? ''),
      is_replacement: Boolean(record.is_replacement),
    })
    setEditOpen(true)
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedSeedlings = Number(editForm.seedlings_planted)
    if (!Number.isInteger(parsedSeedlings) || parsedSeedlings < 1) {
      toast.error('Number of Seedlings Planted must be a positive whole number.')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.put<PlantationRecord>(`/plantation-records/${record.id}`, {
        restoration_site_id: Number(editForm.restoration_site_id),
        species_name: editForm.species_name,
        seedlings_planted: parsedSeedlings,
        date_planted: editForm.date_planted,
        seedling_source: editForm.seedling_source,
        status: editForm.status,
        latitude: Number(editForm.latitude),
        longitude: Number(editForm.longitude),
        is_replacement: editForm.is_replacement,
      })
      setRecord(data)
      setEditOpen(false)
      toast.success('Plantation record updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to update plantation record')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(`Delete plantation record for "${record.species_name}"?`)) return
    setDeleting(true)
    try {
      await api.delete(`/plantation-records/${record.id}`)
      toast.success('Plantation record deleted')
      router.push('/plantation')
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to delete plantation record')
      setDeleting(false)
    }
  }

  return (
    <SidebarLayout>
      <div className="page-container space-y-5">

        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors group"
        >
          <ChevronLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
          Back to Dashboard
        </button>

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="page-title italic">{record.species_name}</h1>
            {record.site && (
              <p className="text-sm text-gray-500 mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary-400 shrink-0" />
                {record.site.name}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge label={record.status} type="status" />
            {canModify && (
              <>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn-danger text-xs py-1.5 px-3"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {/* Two-column layout: summary (left) + monitoring history (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

        {/* Left column: photo + details */}
        <div className="space-y-5 lg:sticky lg:top-6">

        {/* Photo */}
        {record.image_url ? (
          <div className="rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
            <img
              src={record.image_url}
              alt={record.species_name}
              className="w-full max-h-72 object-cover"
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 flex flex-col items-center justify-center h-36 text-gray-300 gap-2">
            <ImageOff className="w-8 h-8" />
            <p className="text-xs text-gray-400">No photo attached</p>
          </div>
        )}

        {/* Details */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-50">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Planting Details</p>
          </div>
          <div className="divide-y divide-gray-50">

            <div className="px-5 py-3.5 flex items-center gap-3">
              <CalendarDays className="w-4 h-4 text-primary-400 shrink-0" />
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Date Planted</p>
                <p className="text-sm font-semibold text-gray-800">{formatDate(record.date_planted)}</p>
              </div>
            </div>

            <div className="px-5 py-3.5 flex items-center gap-3">
              <MapPin className="w-4 h-4 text-primary-400 shrink-0" />
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">GPS Coordinates</p>
                <p className="text-sm font-semibold text-gray-800 font-mono">
                  {record.latitude?.toFixed(6)}, {record.longitude?.toFixed(6)}
                </p>
                <div className="flex flex-wrap gap-2 mt-1 text-[11px] text-gray-500">
                  {record.gps_source && (
                    <span className="inline-flex items-center gap-1">
                      <Compass className="w-3 h-3" /> Source: <strong className="uppercase">{record.gps_source}</strong>
                    </span>
                  )}
                  {record.gps_accuracy_m != null && (
                    <span>Accuracy: ±{Math.round(record.gps_accuracy_m)} m</span>
                  )}
                  {record.location_verified != null && (
                    <span className={record.location_verified ? 'text-green-700 font-medium' : 'text-amber-700'}>
                      {record.location_verified ? '· Verified GPS' : '· Unverified GPS'}
                    </span>
                  )}
                </div>
                {record.geo_mismatch && (
                  <p className="text-xs text-amber-600 flex items-center gap-1 mt-1">
                    <AlertTriangle className="w-3 h-3" /> Outside site boundary — flagged for review
                  </p>
                )}
                {record.geo_override_reason && (
                  <p className="text-xs text-gray-600 mt-1">
                    <strong>Override reason:</strong> {record.geo_override_reason}
                  </p>
                )}
              </div>
            </div>

            {record.seedling_source && (
              <div className="px-5 py-3.5 flex items-center gap-3">
                <Leaf className="w-4 h-4 text-green-500 shrink-0" />
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Seedling Source</p>
                  <p className="text-sm font-semibold text-gray-800">{record.seedling_source}</p>
                </div>
              </div>
            )}

            {record.submitter?.name && (
              <div className="px-5 py-3.5 flex items-center gap-3">
                <UserIcon className="w-4 h-4 text-primary-400 shrink-0" />
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Submitted By</p>
                  <p className="text-sm font-semibold text-gray-800">{record.submitter.name}</p>
                </div>
              </div>
            )}

            <div className="px-5 py-3.5 flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-teal-500 shrink-0" />
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Planting Type</p>
                <p className="text-sm font-semibold text-gray-800">
                  {record.is_replacement ? 'Replacement Planting' : 'New Planting'}
                </p>
              </div>
            </div>

            {record.mortality_date && (
              <div className="px-5 py-3.5 flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Mortality Date</p>
                  <p className="text-sm font-semibold text-red-700">{formatDate(record.mortality_date)}</p>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Leaflet Map Pin */}
        {record.latitude != null && record.longitude != null && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-50 flex items-center justify-between">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Plantation Location Pin</p>
              <span className="text-[11px] font-mono text-gray-500">
                {record.latitude.toFixed(5)}, {record.longitude.toFixed(5)}
              </span>
            </div>
            <MapView
              height="240px"
              center={[record.latitude, record.longitude]}
              zoom={15}
              marker={{ lat: record.latitude, lng: record.longitude }}
              markerColor="#16a34a"
            />
          </div>
        )}

        </div>{/* === end left column === */}

        {/* Right column: survival summary + monitoring history */}
        <div className="space-y-5">

        {/* Cohort Survival & Mortality Baseline Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-gray-900">Seedling Survival Summary</p>
            <span className="text-xs text-gray-400">
              {latestCheck ? `Latest check: ${formatDate(latestCheck.monitoring_date)}` : 'Baseline (not yet monitored)'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-[11px] font-semibold text-gray-500">Initial Planted</p>
              <p className="text-lg font-bold text-gray-900 tabular-nums">{initialSeedlings.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-[11px] font-semibold text-emerald-700">Surviving</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">{survivingSeedlings.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3">
              <p className="text-[11px] font-semibold text-red-600">Dead</p>
              <p className="text-lg font-bold text-red-600 tabular-nums">{deadSeedlings.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-teal-50 p-3">
              <p className="text-[11px] font-semibold text-teal-700">Survival Rate</p>
              <p className="text-lg font-bold text-teal-700 tabular-nums">{survivalRatePct}%</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-[11px] font-semibold text-amber-700">Mortality Rate</p>
              <p className="text-lg font-bold text-amber-700 tabular-nums">{mortalityRatePct}%</p>
            </div>
          </div>
        </div>

        {/* Monitoring history */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-500" />
              <p className="text-sm font-bold text-gray-900">Monitoring History</p>
            </div>
            <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full">
              {monitoring.length} check{monitoring.length !== 1 ? 's' : ''}
            </span>
          </div>

          {sortedMonitoring.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Activity className="w-10 h-10 text-gray-200 mx-auto mb-3" />
              <p className="text-sm font-semibold text-gray-600 mb-1">No monitoring checks yet</p>
              <p className="text-xs text-gray-400 mb-4">
                Record a survival check to start tracking this tree's growth
              </p>
              <Link href={`/monitoring/new?plantationId=${record.id}`} className="btn-primary text-sm inline-flex gap-2">
                <Activity className="w-4 h-4" /> Log First Check
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {sortedMonitoring.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMonitoring(m)}
                  className="w-full text-left px-5 py-4 flex items-start gap-3 hover:bg-emerald-50/50 transition-colors group cursor-pointer"
                >
                  {/* Timeline dot */}
                  <div className="flex flex-col items-center shrink-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center
                      ${m.survival_status === 'alive' ? 'bg-green-50' : 'bg-red-50'}`}>
                      {m.survival_status === 'alive'
                        ? <CheckCircle2 className="w-4 h-4 text-green-600" />
                        : <AlertTriangle className="w-4 h-4 text-red-500" />}
                    </div>
                    {idx < sortedMonitoring.length - 1 && (
                      <div className="w-0.5 h-full min-h-[16px] bg-gray-100 mt-1" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 pb-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold capitalize px-2 py-0.5 rounded-full
                          ${m.survival_status === 'alive'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'}`}>
                          {m.survival_status}
                        </span>
                        <span className="text-xs text-gray-500 capitalize bg-gray-100 px-2 py-0.5 rounded-full">
                          {m.growth_stage}
                        </span>
                        {m.before_photo_url && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                            <Camera className="w-3 h-3" /> Photo
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary-600 group-hover:translate-x-0.5 transition-transform shrink-0">
                        View details <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-gray-500 mb-1">
                      {m.height_cm != null && (
                        <span>Height: <strong className="text-gray-700">{m.height_cm} cm</strong></span>
                      )}
                      {m.diameter_cm != null && (
                        <span>Diameter: <strong className="text-gray-700">{m.diameter_cm} cm</strong></span>
                      )}
                      {m.survived_count != null && (
                        <span>Survived: <strong className="text-green-700">{m.survived_count}</strong></span>
                      )}
                      {m.dead_count != null && (
                        <span>Dead: <strong className="text-red-600">{m.dead_count}</strong></span>
                      )}
                    </div>

                    {m.disease_observation && (
                      <p className="text-xs text-amber-600 flex items-center gap-1 mb-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {m.disease_observation}
                      </p>
                    )}

                    <p className="text-xs text-gray-400">
                      {formatDate(m.monitoring_date)}
                      {m.submitter?.name ? ` · Monitored by ${m.submitter.name}` : ''}
                    </p>
                  </div>

                  {m.before_photo_url && (
                    <img
                      src={m.before_photo_url}
                      alt={`Monitoring check ${formatDate(m.monitoring_date)}`}
                      className="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Before & After Photo Comparison Gallery */}
        {(record.image_url || sortedMonitoring.some(m => m.before_photo_url)) && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-primary-600" />
                <p className="text-sm font-bold text-gray-900">Before &amp; After Photo Comparison</p>
              </div>
              <span className="text-xs text-gray-400">Click any photo to enlarge</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Before: Original planting photo */}
              <div className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
                <div className="px-3 py-2 bg-gray-100/80 border-b border-gray-200 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-gray-600">Before · Initial Planting</span>
                  <span className="text-[11px] text-gray-500">{formatDate(record.date_planted)}</span>
                </div>
                {record.image_url ? (
                  <button
                    type="button"
                    onClick={() => setLightboxImage({
                      url: record.image_url!,
                      title: `${record.species_name} — Initial Planting`,
                      date: formatDate(record.date_planted),
                    })}
                    className="w-full block group cursor-zoom-in"
                  >
                    <img
                      src={record.image_url}
                      alt="Initial plantation photo"
                      className="w-full h-44 object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  </button>
                ) : (
                  <div className="h-44 flex flex-col items-center justify-center text-gray-400 gap-1.5 px-4 text-center">
                    <ImageOff className="w-6 h-6 text-gray-300" />
                    <p className="text-xs">No initial planting photo uploaded</p>
                  </div>
                )}
              </div>

              {/* After: Latest monitoring photo(s) */}
              {(() => {
                const photos = sortedMonitoring.filter(m => Boolean(m.before_photo_url))
                const latestPhotoCheck = photos[0] ?? null
                return (
                  <div className="rounded-xl border border-emerald-200 overflow-hidden bg-emerald-50/30">
                    <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">After · Latest Monitoring</span>
                      <span className="text-[11px] text-emerald-700">
                        {latestPhotoCheck ? formatDate(latestPhotoCheck.monitoring_date) : 'No photo yet'}
                      </span>
                    </div>
                    {latestPhotoCheck?.before_photo_url ? (
                      <button
                        type="button"
                        onClick={() => setLightboxImage({
                          url: latestPhotoCheck.before_photo_url!,
                          title: `${record.species_name} — Monitoring Check`,
                          date: formatDate(latestPhotoCheck.monitoring_date),
                        })}
                        className="w-full block group cursor-zoom-in"
                      >
                        <img
                          src={latestPhotoCheck.before_photo_url}
                          alt={`Monitoring photo ${formatDate(latestPhotoCheck.monitoring_date)}`}
                          className="w-full h-44 object-cover group-hover:scale-[1.02] transition-transform"
                        />
                      </button>
                    ) : (
                      <div className="h-44 flex flex-col items-center justify-center text-gray-400 gap-1.5 px-4 text-center">
                        <ImageOff className="w-6 h-6 text-gray-300" />
                        <p className="text-xs">No monitoring photos uploaded yet</p>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            {sortedMonitoring.filter(m => m.before_photo_url).length > 1 && (
              <div className="pt-2 border-t border-gray-100">
                <p className="text-xs font-semibold text-gray-600 mb-2">All Monitoring Check Photos</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {sortedMonitoring.filter(m => m.before_photo_url).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLightboxImage({
                        url: m.before_photo_url!,
                        title: `${record.species_name} — Monitoring Check`,
                        date: formatDate(m.monitoring_date),
                      })}
                      className="rounded-lg overflow-hidden border border-gray-200 text-left group cursor-zoom-in"
                    >
                      <img
                        src={m.before_photo_url!}
                        alt={`Monitoring ${formatDate(m.monitoring_date)}`}
                        className="w-full h-24 object-cover group-hover:scale-105 transition-transform"
                      />
                      <p className="px-2 py-1 text-[10px] font-medium text-gray-600 bg-gray-50 truncate">
                        {formatDate(m.monitoring_date)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3">
          <Link
            href={`/monitoring/new?plantationId=${record.id}`}
            className="btn-primary flex-1 justify-center gap-2 text-sm"
          >
            <Activity className="w-4 h-4" /> Log Monitoring Check
          </Link>
          <Link
            href="/field/dashboard"
            className="btn-secondary text-sm"
          >
            Back to Dashboard
          </Link>
        </div>

        </div>{/* === end right column === */}
        </div>{/* === end grid === */}

        {/* Edit Plantation Record Modal */}
        {editOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <form onSubmit={handleSaveEdit} className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <h2 className="font-bold text-gray-900">Edit Plantation Record</h2>
                <button type="button" onClick={() => setEditOpen(false)} className="p-1.5 rounded-lg hover:bg-gray-100">
                  <X className="w-4 h-4 text-gray-500" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="label">Mangrove Species *</label>
                  <select className="input" value={editForm.species_name}
                    onChange={e => setEditForm(f => ({ ...f, species_name: e.target.value }))} required>
                    <option value="">Select species</option>
                    {species.map(sp => (
                      <option key={sp.id} value={sp.scientific_name}>
                        {sp.scientific_name}{sp.local_name ? ` — ${sp.local_name}` : ''}
                      </option>
                    ))}
                    {editForm.species_name && !species.some(s => s.scientific_name === editForm.species_name) && (
                      <option value={editForm.species_name}>{editForm.species_name}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="label">Restoration Site *</label>
                  <select className="input" value={editForm.restoration_site_id}
                    onChange={e => setEditForm(f => ({ ...f, restoration_site_id: e.target.value }))} required>
                    <option value="">Select site</option>
                    {sites.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                    {record.site && !sites.some(s => String(s.id) === editForm.restoration_site_id) && (
                      <option value={record.site.id}>{record.site.name}</option>
                    )}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Number of Seedlings Planted *</label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      className="input"
                      value={editForm.seedlings_planted}
                      onChange={e => setEditForm(f => ({ ...f, seedlings_planted: e.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Date Planted *</label>
                    <input type="date" className="input" value={editForm.date_planted}
                      onChange={e => setEditForm(f => ({ ...f, date_planted: e.target.value }))} required />
                  </div>
                </div>
                <div>
                  <label className="label">Seedling Source</label>
                  <select className="input" value={editForm.seedling_source}
                    onChange={e => setEditForm(f => ({ ...f, seedling_source: e.target.value }))}>
                    <option value="Nursery">Nursery</option>
                    <option value="PENRO">PENRO</option>
                    <option value="Provincial">Provincial</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="label">Latitude *</label>
                    <input type="number" step="any" className="input" value={editForm.latitude}
                      onChange={e => setEditForm(f => ({ ...f, latitude: e.target.value }))} required />
                  </div>
                  <div>
                    <label className="label">Longitude *</label>
                    <input type="number" step="any" className="input" value={editForm.longitude}
                      onChange={e => setEditForm(f => ({ ...f, longitude: e.target.value }))} required />
                  </div>
                  <div>
                    <label className="label">Status</label>
                    <select className="input" value={editForm.status}
                      onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}>
                      <option value="active">Active</option>
                      <option value="flagged">Flagged</option>
                      <option value="dead">Dead</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" checked={editForm.is_replacement}
                    onChange={e => setEditForm(f => ({ ...f, is_replacement: e.target.checked }))} />
                  Mark as replacement planting
                </label>
              </div>
              <div className="flex gap-3 p-6 pt-0">
                <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Monitoring Record Full Details Modal */}
        {selectedMonitoring && (() => {
          const m = selectedMonitoring
          const hasCounts = m.survived_count != null || m.dead_count != null
          const survived = hasCounts
            ? Math.min(initialSeedlings, Math.max(0, m.survived_count ?? 0))
            : (m.survival_status === 'alive' ? initialSeedlings : 0)
          const dead = hasCounts
            ? Math.min(initialSeedlings, Math.max(0, m.dead_count ?? 0))
            : (m.survival_status === 'dead' ? initialSeedlings : 0)
          const sRate = Math.round((survived / initialSeedlings) * 1000) / 10
          const mRate = Math.round((dead / initialSeedlings) * 1000) / 10
          const recordedTime = m.created_at
            ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : null

          return (
            <div
              className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setSelectedMonitoring(null)}
            >
              <div
                className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
                  <div>
                    <h2 className="font-bold text-gray-900">Monitoring Check Details</h2>
                    <p className="text-xs text-gray-400">
                      {formatDate(m.monitoring_date)}{recordedTime ? ` · Recorded at ${recordedTime}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMonitoring(null)}
                    aria-label="Close monitoring details"
                    className="p-1.5 rounded-lg hover:bg-gray-100"
                  >
                    <X className="w-4 h-4 text-gray-500" />
                  </button>
                </div>

                <div className="p-6 space-y-5">
                  {/* Metadata grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-[11px] font-semibold uppercase text-gray-400">Plantation Site &amp; Location</p>
                      <p className="font-semibold text-gray-900 mt-0.5">{record.site?.name ?? '—'}</p>
                      <p className="text-xs font-mono text-gray-500 mt-0.5">
                        {m.latitude.toFixed(5)}, {m.longitude.toFixed(5)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-[11px] font-semibold uppercase text-gray-400">Monitored By &amp; Stage</p>
                      <p className="font-semibold text-gray-900 mt-0.5">{m.submitter?.name ?? 'Field Personnel'}</p>
                      <p className="text-xs text-gray-500 capitalize mt-0.5">
                        Stage: <strong className="text-gray-700">{m.growth_stage}</strong> · Status: <strong className={m.survival_status === 'alive' ? 'text-emerald-700' : 'text-red-600'}>{m.survival_status}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Survival & mortality metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-[11px] font-semibold text-gray-500">Initial</p>
                      <p className="text-base font-bold text-gray-900 tabular-nums">{initialSeedlings.toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-[11px] font-semibold text-emerald-700">Surviving</p>
                      <p className="text-base font-bold text-emerald-700 tabular-nums">{survived.toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="text-[11px] font-semibold text-red-600">Dead</p>
                      <p className="text-base font-bold text-red-600 tabular-nums">{dead.toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-teal-50 p-3">
                      <p className="text-[11px] font-semibold text-teal-700">Survival Rate</p>
                      <p className="text-base font-bold text-teal-700 tabular-nums">{sRate}%</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-[11px] font-semibold text-amber-700">Mortality Rate</p>
                      <p className="text-base font-bold text-amber-700 tabular-nums">{mRate}%</p>
                    </div>
                  </div>

                  {/* Measurements & observations */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-gray-100 p-3">
                      <p className="text-[11px] font-semibold uppercase text-gray-400">Height</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5">{m.height_cm} cm</p>
                    </div>
                    <div className="rounded-xl border border-gray-100 p-3">
                      <p className="text-[11px] font-semibold uppercase text-gray-400">Stem Diameter</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5">{m.diameter_cm} cm</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-100 p-3.5">
                    <p className="text-[11px] font-semibold uppercase text-gray-400 mb-1">Observations &amp; Condition</p>
                    <p className="text-sm text-gray-700 leading-relaxed">
                      {m.disease_observation?.trim() || 'No disease, pest damage, or adverse condition recorded.'}
                    </p>
                  </div>

                  {/* Before & After Comparison inside modal */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                      Before &amp; After Photo Documentation (Click to Enlarge)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
                        <div className="px-3 py-1.5 bg-gray-100 border-b border-gray-200 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-gray-600">Before · Planting</span>
                          <span className="text-gray-500">{formatDate(record.date_planted)}</span>
                        </div>
                        {record.image_url ? (
                          <button
                            type="button"
                            onClick={() => setLightboxImage({
                              url: record.image_url!,
                              title: `${record.species_name} — Initial Planting`,
                              date: formatDate(record.date_planted),
                            })}
                            className="w-full block cursor-zoom-in"
                          >
                            <img src={record.image_url} alt="Before planting" className="w-full h-44 object-cover" />
                          </button>
                        ) : (
                          <div className="h-44 flex flex-col items-center justify-center text-gray-400 gap-1 text-xs">
                            <ImageOff className="w-5 h-5 text-gray-300" />
                            No initial planting photo
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-emerald-200 overflow-hidden bg-emerald-50/30">
                        <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-emerald-700">After · This Check</span>
                          <span className="text-emerald-700">{formatDate(m.monitoring_date)}</span>
                        </div>
                        {m.before_photo_url ? (
                          <button
                            type="button"
                            onClick={() => setLightboxImage({
                              url: m.before_photo_url!,
                              title: `${record.species_name} — Monitoring Check`,
                              date: formatDate(m.monitoring_date),
                            })}
                            className="w-full block cursor-zoom-in"
                          >
                            <img src={m.before_photo_url} alt="Monitoring check" className="w-full h-44 object-cover" />
                          </button>
                        ) : (
                          <div className="h-44 flex flex-col items-center justify-center text-gray-400 gap-1 text-xs">
                            <ImageOff className="w-5 h-5 text-gray-300" />
                            No photograph uploaded for this check
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-gray-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedMonitoring(null)}
                    className="btn-primary text-sm px-5"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )
        })()}

        {/* Full-Size Photo Lightbox */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-[1100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
          >
            <div className="relative max-w-4xl w-full" onClick={e => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close photo preview"
                className="absolute -top-10 right-0 text-white/80 hover:text-white inline-flex items-center gap-1 text-sm font-semibold"
              >
                <X className="w-5 h-5" /> Close
              </button>
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="w-full max-h-[80vh] object-contain rounded-2xl bg-black"
              />
              <div className="mt-2 flex items-center justify-between text-xs text-white/80 px-1">
                <span className="font-semibold">{lightboxImage.title}</span>
                {lightboxImage.date && <span>{lightboxImage.date}</span>}
              </div>
            </div>
          </div>
        )}

      </div>
    </SidebarLayout>
  )
}
