'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import SidebarLayout from '@/components/layout/SidebarLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import LocationPicker from '@/components/map/LocationPicker'
import { useAuth } from '@/lib/auth-context'
import { fetchPastEvents, fetchSpecies } from '@/lib/mangrove-api'
import type { MangroveSpecies, PlantingEvent } from '@/lib/types'
import api from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { readJpegGps } from '@/lib/exif-gps'
import { X, AlertTriangle, Award, MapPin, CalendarDays, Users, Camera, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

const MAX_BYTES = 10 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

export default function EventAccomplishmentPage() {
  const { user, loading: authLoading } = useAuth()
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const eventId = Number(params.id)
  const [event, setEvent] = useState<PlantingEvent | null>(null)
  const [species, setSpecies] = useState<MangroveSpecies[]>([])
  const [dispatch, setDispatch] = useState<{
    dispatch_required: boolean
    allocations: Array<{
      mangrove_species_id: number
      species_name: string
      local_name: string | null
      dispatched_quantity: number
      planted_quantity: number
      returned_quantity: number
      remaining_quantity: number
    }>
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [existing, setExisting] = useState<any>(null)
  const [speciesRows, setSpeciesRows] = useState<Array<{ mangrove_species_id: string; seedlings_planted: string }>>([
    { mangrove_species_id: '', seedlings_planted: '0' },
  ])
  const [plantingQuantities, setPlantingQuantities] = useState<Record<number, string>>({})
  const [volunteers, setVolunteers] = useState('0')
  const [remarks, setRemarks] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([])
  const [photoGps, setPhotoGps] = useState<({ lat: number; lng: number } | null)[]>([])
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null)
  const [hasExifGps, setHasExifGps] = useState(false)
  const [locating, setLocating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const today = useMemo(() => new Date().toLocaleDateString('en-CA'), [])

  useEffect(() => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      position => setCoordinates(current => current ?? {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      }),
      () => {},
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    )
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user || user.role !== 'field_worker') { router.replace('/login'); return }
    Promise.all([
      fetchPastEvents(),
      fetchSpecies(),
      api.get(`/events/${eventId}/accomplishments/mine`).catch(() => ({ data: null })),
      api.get(`/events/${eventId}/seedling-dispatch`),
    ])
      .then(([past, speciesList, mine, dispatchResult]) => {
        const found = past.find(e => e.id === eventId)
        if (!found || !found.can_report_accomplishment) { toast.error('This event is not assigned to your site.'); router.replace('/events'); return }
        const validExisting = mine.data && typeof mine.data === 'object' && 'id' in mine.data ? mine.data : null
        setEvent(found); setSpecies(speciesList); setExisting(validExisting); setDispatch(dispatchResult.data)
      })
      .catch(() => toast.error('Could not load event report details.'))
      .finally(() => setLoading(false))
  }, [authLoading, user, eventId, router])

  useEffect(() => {
    const previews = photos.map(file => URL.createObjectURL(file))
    setPhotoPreviews(previews)
    return () => previews.forEach(URL.revokeObjectURL)
  }, [photos])

  async function choosePhotos(list: FileList | null) {
    if (!list) return
    const selected = Array.from(list)
    if (selected.length < 1 || selected.length > 5) { toast.error('Choose between 1 and 5 photos.'); return }
    if (selected.some(file => !IMAGE_TYPES.includes(file.type) || file.size > MAX_BYTES)) { toast.error('Photos must be JPEG, PNG, WebP, or HEIC and 10 MB or smaller.'); return }
    setPhotos(selected)
    const gps = await Promise.all(selected.map(readJpegGps))
    const firstGps = gps.find((item): item is { lat: number; lng: number } => Boolean(item))
    setPhotoGps(gps)
    setHasExifGps(Boolean(firstGps))
    if (firstGps) setCoordinates(firstGps)
    else {
      setCoordinates(null)
      navigator.geolocation?.getCurrentPosition(
        position => setCoordinates({ lat: position.coords.latitude, lng: position.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      )
    }
  }

  function removePhoto(index: number) {
    const remainingPhotos = photos.filter((_, i) => i !== index)
    const remainingGps = photoGps.filter((_, i) => i !== index)
    const firstGps = remainingGps.find((item): item is { lat: number; lng: number } => Boolean(item))
    setPhotos(remainingPhotos)
    setPhotoGps(remainingGps)
    setHasExifGps(Boolean(firstGps))
    setCoordinates(firstGps ?? null)
    if (!firstGps && remainingPhotos.length > 0) {
      navigator.geolocation?.getCurrentPosition(
        position => setCoordinates({ lat: position.coords.latitude, lng: position.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      )
    }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      toast.error('Location services are not available in this browser.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      position => {
        setCoordinates({ lat: position.coords.latitude, lng: position.coords.longitude })
        setLocating(false)
        toast.success('Current location pinned on the map.')
      },
      () => {
        setLocating(false)
        toast.error('Could not read your location. Check browser location permissions and try again.')
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  const dispatchedPlantings = (dispatch?.allocations ?? []).map(item => ({
      mangrove_species_id: item.mangrove_species_id,
      seedlings_planted: Number.parseInt(plantingQuantities[item.mangrove_species_id] ?? '0', 10) || 0,
  }))
  const totalDispatchedPlantings = dispatchedPlantings.reduce((sum, item) => sum + item.seedlings_planted, 0)
  const totalCustomPlantings = speciesRows.reduce((sum, r) => sum + (Number.parseInt(r.seedlings_planted || '0', 10) || 0), 0)

  async function submit() {
    const validCustom = speciesRows.every(r => r.mangrove_species_id && /^\d+$/.test(r.seedlings_planted))
    const customIds = speciesRows.map(r => r.mangrove_species_id).filter(Boolean)
    if (!dispatch?.dispatch_required && customIds.length !== new Set(customIds).size) {
      toast.error('Each species can only be listed once.'); return
    }
    if (!event || (dispatch?.dispatch_required ? dispatchedPlantings.length === 0 : (speciesRows.length === 0 || !validCustom))
      || photos.length < 1 || !/^\d+$/.test(volunteers)) {
      toast.error('Select at least one species, add 1–5 photos, and enter whole number counts.'); return
    }
    if (dispatch?.dispatch_required && dispatchedPlantings.some((item, index) => item.seedlings_planted > dispatch.allocations[index].remaining_quantity)) {
      toast.error('Planted quantities cannot exceed the seedlings dispatched to this event.'); return
    }
    if (!confirm('Are you sure you want to submit this accomplishment report?')) return
    setSubmitting(true)
    const body = new FormData()
    if (dispatch?.dispatch_required) {
      dispatchedPlantings.forEach((item, index) => {
        body.append(`plantings[${index}][mangrove_species_id]`, String(item.mangrove_species_id))
        body.append(`plantings[${index}][seedlings_planted]`, String(item.seedlings_planted))
      })
    } else {
      speciesRows.forEach((row, index) => {
        body.append(`plantings[${index}][mangrove_species_id]`, row.mangrove_species_id)
        body.append(`plantings[${index}][seedlings_planted]`, row.seedlings_planted)
      })
    }
    body.append('volunteers_present', volunteers)
    body.append('remarks', remarks)
    photos.forEach((file, index) => body.append(`photos[${index}]`, file))
    if (coordinates) { body.append('latitude', String(coordinates.lat)); body.append('longitude', String(coordinates.lng)) }
    try {
      await api.post(`/events/${event.id}/accomplishments`, body, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Day 0 accomplishment report submitted.')
      router.replace('/events')
    } catch (err: any) {
      const errors = err?.response?.data?.errors
      const firstError = errors && typeof errors === 'object'
        ? Object.values(errors).flat().find((v): v is string => typeof v === 'string' && v.length > 0)
        : undefined
      toast.error(firstError ?? err?.response?.data?.message ?? 'Could not submit the report.')
    }
    finally { setSubmitting(false) }
  }

  if (loading) return <SidebarLayout><LoadingSpinner /></SidebarLayout>
  if (!event) return <SidebarLayout><div className="p-6">Event not found.</div></SidebarLayout>
  return <SidebarLayout title="Event Accomplishment Report" subtitle="Document event outcomes, photos, and Day 0 planting baseline">
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      {existing && existing.id ? (
        <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-7 space-y-5">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <Award className="w-3.5 h-3.5" /> Event Accomplishment Report
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 leading-snug">{event.name}</h2>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-gray-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                {existing.site?.name ?? event.site?.name ?? 'Gloria, Oriental Mindoro'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-emerald-600 shrink-0" />
                {formatDate(existing.submitted_at ?? event.scheduled_at)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                Documented by <strong className="text-gray-800">{existing.user?.name ?? 'Bantay Bakawan'}</strong>
              </span>
            </div>
          </div>

          {existing.remarks && (
            <p className="text-sm sm:text-base text-gray-700 leading-relaxed">{existing.remarks}</p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3">
              <p className="text-gray-500 font-semibold">Seedlings Planted</p>
              <p className="text-base font-bold text-emerald-800 mt-0.5">
                {existing.plantings?.length
                  ? existing.plantings.reduce((s: number, it: any) => s + (Number(it.seedlings_planted) || 0), 0).toLocaleString()
                  : (existing.seedlings_planted ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3">
              <p className="text-gray-500 font-semibold">Volunteers Present</p>
              <p className="text-base font-bold text-blue-800 mt-0.5">{existing.volunteers_present ?? 0}</p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-gray-50 border border-gray-200 p-3">
              <p className="text-gray-500 font-semibold">Species</p>
              <p className="text-xs font-bold text-gray-800 mt-0.5 truncate">
                {existing.plantings?.length
                  ? existing.plantings.map((it: any) => it.species_name).join(', ')
                  : (existing.species_name || '—')}
              </p>
            </div>
          </div>

          {(existing.photos ?? []).length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(existing.photos ?? []).map((photo: any, i: number) => (
                <a
                  key={i}
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-2xl overflow-hidden border border-gray-200 hover:opacity-95 transition-opacity"
                >
                  <img
                    src={photo.url}
                    alt={`Accomplishment photo ${i + 1}`}
                    className="w-full h-56 object-cover"
                  />
                </a>
              ))}
            </div>
          )}
        </section>
      ) : <>
        <section className="card space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm font-semibold">Event Title<input readOnly value={event.name} className="input mt-1 bg-gray-50" /></label>
            <label className="block text-sm font-semibold">Location / Site<input readOnly value={event.site?.name ?? 'Gloria, Oriental Mindoro'} className="input mt-1 bg-gray-50" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm font-semibold">Event Date<input readOnly value={formatDate(event.scheduled_at)} className="input mt-1 bg-gray-50" /></label>
            <label className="block text-sm font-semibold">Report Submission Date<input readOnly value={today} className="input mt-1 bg-gray-50" /></label>
          </div>
          {dispatch?.dispatch_required ? <div className="space-y-3">
            <p className="text-sm font-semibold">Dispatched seedlings planted by species</p>
            {dispatch.allocations.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">MENRO has not dispatched seedlings to this event yet.</p>}
            {dispatch.allocations.map(item => <label key={item.mangrove_species_id} className="block text-sm font-medium">
              {item.local_name || item.species_name} <span className="font-normal text-gray-500">({item.species_name}) · {item.remaining_quantity} remaining from dispatch</span>
              <input className="input mt-1 min-h-11" type="number" min="0" max={item.remaining_quantity} step="1"
                value={plantingQuantities[item.mangrove_species_id] ?? '0'}
                onChange={e => setPlantingQuantities(current => ({ ...current, [item.mangrove_species_id]: e.target.value }))} />
            </label>)}
            <p className="text-xs text-gray-500">Total reported planted: {totalDispatchedPlantings.toLocaleString()}</p>
          </div> : <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Mangrove Species Planted *</span>
              <button
                type="button"
                onClick={() => setSpeciesRows(rows => [...rows, { mangrove_species_id: '', seedlings_planted: '0' }])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-800 bg-primary-50 hover:bg-primary-100 border border-primary-200 rounded-lg px-2.5 py-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Species
              </button>
            </div>
            <div className="space-y-2.5">
              {speciesRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2.5 items-end p-3 rounded-xl bg-gray-50/80 border border-gray-200/80">
                  <label className="block text-xs font-semibold text-gray-600">
                    Species #{idx + 1} *
                    <select
                      className="input mt-1 bg-white"
                      value={row.mangrove_species_id}
                      onChange={e => setSpeciesRows(rows => rows.map((r, i) => i === idx ? { ...r, mangrove_species_id: e.target.value } : r))}
                    >
                      <option value="">Select species</option>
                      {species.map(item => (
                        <option
                          key={item.id}
                          value={item.id}
                          disabled={speciesRows.some((other, oi) => oi !== idx && other.mangrove_species_id === String(item.id))}
                        >
                          {item.local_name || item.scientific_name} ({item.scientific_name})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-gray-600">
                    Seedlings Planted *
                    <input
                      className="input mt-1 min-h-11 bg-white"
                      type="number"
                      min="0"
                      step="1"
                      value={row.seedlings_planted}
                      onChange={e => setSpeciesRows(rows => rows.map((r, i) => i === idx ? { ...r, seedlings_planted: e.target.value } : r))}
                    />
                  </label>
                  {speciesRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSpeciesRows(rows => rows.filter((_, i) => i !== idx))}
                      aria-label={`Remove species row ${idx + 1}`}
                      className="h-11 px-3 rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500">
              Total Seedlings Planted across {speciesRows.length} species: <strong className="text-gray-800">{totalCustomPlantings.toLocaleString()}</strong>
            </p>
          </div>}
          <label className="block text-sm font-semibold">Volunteers / Participants Present *<input className="input mt-1 min-h-11" type="number" min="0" step="1" value={volunteers} onChange={e => setVolunteers(e.target.value)} /></label>

          <label className="block text-sm font-semibold">
            Activity Description / Remarks
            <textarea
              className="input mt-1 min-h-28"
              maxLength={5000}
              value={remarks}
              onChange={e => setRemarks(e.target.value)}
              placeholder="Describe what was accomplished (e.g. Installed IEC tarps, coastal cleanup, site condition, weather...)"
            />
          </label>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">Documentation Photos (1–5) *</label>
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 p-5 cursor-pointer transition-colors">
              <Camera className="w-6 h-6 text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-800">Click to upload 1–5 documentation photos</span>
              <span className="text-xs text-gray-500">JPEG, PNG, WebP, or HEIC · Max 10 MB each</span>
              <input className="hidden" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={e => void choosePhotos(e.target.files)} />
            </label>
            <p className="text-xs text-gray-500">{photos.length} photo(s) selected.</p>
          </div>

          {photos.length > 0 && <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{photos.map((file, index) => <div key={`${file.name}-${file.lastModified}`} className="relative"><img src={photoPreviews[index]} alt={file.name} className="rounded-xl aspect-video w-full object-cover border border-gray-200" /><button type="button" onClick={() => removePhoto(index)} aria-label={`Remove ${file.name}`} className="absolute right-2 top-2 h-8 w-8 rounded-full bg-white/95 text-gray-700 shadow flex items-center justify-center"><X className="w-4 h-4" /></button></div>)}</div>}
          {!hasExifGps && photos.length > 0 && <div className="space-y-2"><p className="text-sm text-amber-800 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" /> GPS location missing. Tap the map to pin the spot or use current location.</p><button type="button" className="btn-secondary min-h-11" onClick={useCurrentLocation} disabled={locating}>{locating ? 'Finding current location…' : 'Use current location'}</button><LocationPicker latitude={coordinates?.lat ?? null} longitude={coordinates?.lng ?? null} onChange={(lat, lng) => setCoordinates({ lat, lng })} /></div>}
        </section>
        <button onClick={submit} disabled={submitting || Boolean(dispatch?.dispatch_required && dispatch.allocations.length === 0)} className="btn-primary min-h-12 w-full justify-center">{submitting ? 'Submitting…' : 'Submit Accomplishment Report'}</button>
      </>}
    </main>
  </SidebarLayout>
}
