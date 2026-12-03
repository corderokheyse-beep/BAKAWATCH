'use client'

export const dynamic = 'force-dynamic'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import nextDynamic from 'next/dynamic'
import SidebarLayout from '@/components/layout/SidebarLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import PageHeroBanner from '@/components/ui/PageHeroBanner'
import api from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { cn } from '@/lib/utils'
import { Upload, X, Leaf, HelpCircle, Loader2, ChevronDown, ChevronUp, AlertTriangle, CheckCircle2, MapPin, Sparkles, Camera } from 'lucide-react'
import PhotoCapture from '@/components/ui/PhotoCapture'

const LocationPicker = nextDynamic(() => import('@/components/map/LocationPicker'), {
  ssr: false,
  loading: () => <LoadingSpinner />,
})

const schema = z.object({
  title:         z.string().min(5, 'Title must be at least 5 characters'),
  description:   z.string().min(20, 'Description must be at least 20 characters'),
  category:      z.enum(['damage', 'restoration', 'wildlife', 'pollution', 'other']),
  threat_type:   z.enum(['damaged_tree', 'illegal_cutting', 'disease_pest', 'pollution', 'coastal_erosion', 'storm_damage', 'other'], { message: 'Please select a threat type' }),
  location_name: z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface MLPrediction {
  species: string
  probability: number
}

interface MLResult {
  species: string
  predicted_species?: string
  local_name: string
  family: string
  description: string
  confidence: number
  condition: string
  needs_verification?: boolean
  all_predictions: MLPrediction[]
}

interface SelectedPhoto {
  file: File
  preview: string
}

// Confidence tier styling
function confidenceTier(pct: number): { label: string; color: string; bg: string; border: string } {
  if (pct >= 80) return { label: 'High confidence',   color: 'text-green-700',  bg: 'bg-green-50',  border: 'border-green-300' }
  if (pct >= 60) return { label: 'Medium confidence', color: 'text-amber-700',  bg: 'bg-amber-50',  border: 'border-amber-300' }
  return           { label: 'Low confidence',    color: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-300' }
}

export default function NewReportPage() {
  const { user } = useAuth()
  const router   = useRouter()

  const [lat, setLat]               = useState<number | null>(null)
  const [lng, setLng]               = useState<number | null>(null)
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedPhoto[]>([])
  const selectedPhotosRef = useRef<SelectedPhoto[]>([])
  const analysisRequest = useRef(0)
  const [mlResult, setMlResult]     = useState<MLResult | null>(null)
  const [mlLoading, setMlLoading]   = useState(false)
  const [mlRetrying, setMlRetrying] = useState(false)
  const [mlError, setMlError]       = useState(false)
  const [mlErrorDetail, setMlErrorDetail] = useState<string | null>(null)
  const [showAllPredictions, setShowAllPredictions] = useState(false)
  const [showMlModal, setShowMlModal] = useState(false)
  // Manual species selection — the reporter can confirm/override the AI guess.
  const [speciesOptions, setSpeciesOptions] = useState<{ scientific_name: string; local_name?: string | null }[]>([])
  const [manualSpecies, setManualSpecies]   = useState<string>('')

  // Load the managed species list for the manual override dropdown.
  useEffect(() => {
    api.get('/species')
      .then(({ data }) => {
        const list = (data?.data ?? data ?? []) as any[]
        setSpeciesOptions(list.map(s => ({ scientific_name: s.scientific_name, local_name: s.local_name })))
      })
      .catch(() => {})
  }, [])

  // Wake up the ML service as soon as the page loads so it's ready when user uploads
  useEffect(() => {
    api.get('/reports/analyze-image/ping').catch(() => {
      // Ignore errors — this is just a wake-up ping, not a real request
    })
  }, [])

  useEffect(() => () => {
    selectedPhotosRef.current.forEach(photo => URL.revokeObjectURL(photo.preview))
  }, [])

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { category: 'other', location_name: '' },
  })

  // Redirect unauthenticated users after render, not during
  useEffect(() => {
    if (!user) router.push('/login')
  }, [user, router])

  if (!user) return null

  // -- Image selection + instant ML species detection ----------------------------
  async function analyzePhotos(files: File[]) {
    if (!files.length) return
    const requestId = ++analysisRequest.current
    setMlResult(null)
    setMlError(false)
    setMlErrorDetail(null)
    setShowAllPredictions(false)
    setManualSpecies('')

    setMlLoading(true)
    setMlRetrying(false)
    try {
      const form = new FormData()
      if (files.length === 1) {
        form.append('image', files[0])
      } else {
        files.slice(0, 5).forEach(f => form.append('images[]', f))
      }

      // Helper to call the analyze endpoint
      const callAnalyze = () => api.post('/reports/analyze-image', form, {
        timeout: 120000,
      })

      let response
      try {
        response = await callAnalyze()
      } catch (firstErr: any) {
        // 503 = ML service cold-starting on Render free tier — wait and retry twice
        if (firstErr?.response?.status === 503) {
          setMlRetrying(true)
          // Wait 20s for the ML service to fully wake up
          await new Promise(resolve => setTimeout(resolve, 20000))
          if (requestId !== analysisRequest.current) return
          try {
            response = await callAnalyze()
          } catch (secondErr: any) {
            if (secondErr?.response?.status === 503) {
              // Wait another 15s and try one final time
              await new Promise(resolve => setTimeout(resolve, 15000))
              if (requestId !== analysisRequest.current) return
              response = await callAnalyze()
            } else {
              throw secondErr
            }
          }
          setMlRetrying(false)
        } else {
          throw firstErr
        }
      }

      const data = response.data
      const result: MLResult = {
        species:            data.species            ?? 'Unknown',
        predicted_species:  data.predicted_species  ?? data.species ?? 'Unknown',
        local_name:         data.local_name         ?? '',
        family:             data.family             ?? '',
        description:        data.description        ?? '',
        confidence:         data.confidence         ?? 0,
        condition:          data.condition          ?? 'Unknown',
        needs_verification: data.needs_verification ?? false,
        all_predictions:    data.all_predictions    ?? [],
      }
      if (requestId !== analysisRequest.current) return
      setMlResult(result)
      setShowMlModal(true)
      // Pre-select the AI's confident guess; leave blank when uncertain so the
      // reporter is nudged to choose manually.
      if (!result.needs_verification && result.confidence >= 60) {
        setManualSpecies(result.predicted_species ?? '')
      }
    } catch (err: any) {
      if (requestId === analysisRequest.current) {
        const resData = err?.response?.data
        const validationMsg = resData?.errors
          ? (Object.values(resData.errors).flat()[0] as string | undefined)
          : undefined
        setMlErrorDetail(validationMsg ?? (err?.response?.status === 422 ? resData?.message ?? null : null))
        setMlError(true)
      }
    } finally {
      if (requestId === analysisRequest.current) setMlLoading(false)
    }
  }

  function addPhotos(files: File[]) {
    const current = selectedPhotosRef.current
    if (current.length + files.length > 5) {
      toast.error(`You can add up to 5 photos. ${5 - current.length} slot(s) remain.`)
      return
    }
    if (files.some(file => file.size > 10 * 1024 * 1024)) {
      toast.error('Each image must be under 10MB.')
      return
    }
    const added = files.map(file => ({ file, preview: URL.createObjectURL(file) }))
    const next = [...current, ...added]
    selectedPhotosRef.current = next
    setSelectedPhotos(next)
    if (next.length) void analyzePhotos(next.map(p => p.file))
  }

  function removePhoto(index: number) {
    const current = selectedPhotosRef.current
    const removed = current[index]
    if (!removed) return
    URL.revokeObjectURL(removed.preview)
    const next = current.filter((_, photoIndex) => photoIndex !== index)
    selectedPhotosRef.current = next
    setSelectedPhotos(next)
    if (next.length) {
      void analyzePhotos(next.map(p => p.file))
    } else {
      analysisRequest.current++
      setMlResult(null)
      setMlLoading(false)
      setMlError(false)
      setShowAllPredictions(false)
      setShowMlModal(false)
      setManualSpecies('')
    }
  }

  function clearPhotos() {
    selectedPhotosRef.current.forEach(photo => URL.revokeObjectURL(photo.preview))
    selectedPhotosRef.current = []
    setSelectedPhotos([])
    analysisRequest.current++
    setMlResult(null)
    setMlLoading(false)
    setMlError(false)
    setShowAllPredictions(false)
    setShowMlModal(false)
    setManualSpecies('')
  }

  function handleImage(file: File) {
    addPhotos([file])
  }

  // -- Form submit ----------------------------------------------------------------
  async function onSubmit(data: FormData) {
    if (lat == null || lng == null) { toast.error('Wait for GPS or pin a location on the map'); return }

    try {
      const formData = new FormData()
      Object.entries(data).forEach(([k, v]) => v && formData.append(k, String(v)))
      formData.append('latitude',  String(lat))
      formData.append('longitude', String(lng))
      selectedPhotos.forEach(photo => formData.append('photos[]', photo.file))
      // Reuse already-completed ML analysis or skip blocking ML if /analyze-image failed/is still running.
      if (mlResult) {
        formData.append('ml_analysis', JSON.stringify(mlResult))
      } else if (mlError || mlLoading) {
        formData.append('skip_ml', '1')
      }
      // The reporter's confirmed/overridden species (human-verified).
      if (manualSpecies) formData.append('human_verified_species', manualSpecies)

      await api.post('/reports', formData)
      toast.success('Report submitted successfully!')
      router.push('/reports')
    } catch (err: any) {
      // Surface the specific validation reason (e.g. photo type/size) instead of a generic message.
      const data = err.response?.data
      const fieldError = data?.errors ? Object.values(data.errors).flat()[0] as string : null
      toast.error(fieldError ?? data?.message ?? 'Submission failed')
    }
  }

  const tier = mlResult ? confidenceTier(mlResult.confidence) : null

  return (
    <SidebarLayout>
      <div className="page-container space-y-5">
        <PageHeroBanner
          badge="THREAT & FIELD REPORT"
          badgeIcon={AlertTriangle}
          watermarkIcon={AlertTriangle}
          title="Submit a Report"
          subtitle="Report mangrove threats, damage, or observations in the field. Upload a photo for automatic AI species detection."
          pills={[
            { icon: Sparkles, label: 'AI Species Detection' },
            { icon: MapPin, label: 'GPS Auto-Tagging' },
            { icon: Camera, label: 'Live Camera & Upload' },
          ]}
        />

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">

          {/* === Left column: details + photo & species detection ============= */}
          <div className="space-y-5">

          {/* -- Report Details -------------------------------------------------- */}
          <div className="card space-y-4">
            <h2 className="font-semibold text-gray-800">Report Details</h2>

            <div>
              <label className="label">Title *</label>
              <input {...register('title')} className="input"
                placeholder="Brief description of what you observed" />
              {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>}
            </div>

            <div>
              <label className="label">Category *</label>
              <select {...register('category')} className="input">
                <option value="damage">Damage</option>
                <option value="restoration">Restoration</option>
                <option value="wildlife">Wildlife</option>
                <option value="pollution">Pollution</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="label">Threat Type *</label>
              <select {...register('threat_type')} className="input">
                <option value="">Select threat type</option>
                <option value="damaged_tree">Damaged mangrove tree</option>
                <option value="illegal_cutting">Illegal cutting</option>
                <option value="disease_pest">Disease or pest infestation</option>
                <option value="pollution">Pollution impact</option>
                <option value="coastal_erosion">Coastal erosion</option>
                <option value="storm_damage">Storm / typhoon damage</option>
                <option value="other">Other environmental threat</option>
              </select>
              {errors.threat_type && <p className="text-red-500 text-xs mt-1">{errors.threat_type.message}</p>}
            </div>

            <div>
              <label className="label">Description *</label>
              <textarea {...register('description')} rows={4} className="input resize-none"
                placeholder="Describe what you observed in detail…" />
              {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description.message}</p>}
            </div>

            <div>
              <label className="label">Landmark / Barangay (optional)</label>
              <input
                {...register('location_name')}
                className="input"
                placeholder="e.g. Near Sitio Mangga shoreline, Brgy. Agsalin, Gloria"
              />
            </div>
          </div>

          {/* -- Photo + AI Species Detection (under Landmark / Barangay) ------ */}
          <div className="card space-y-4">
            <div>
              <h2 className="font-semibold text-gray-800">Photo & Species Detection</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Upload clear photos of the mangrove leaves, flowers, or trunk. The system will analyze
                the species across 13 Philippine mangrove species.
              </p>
            </div>

            {/* PhotoCapture: live camera or file upload */}
            <PhotoCapture
              onPhoto={handleImage}
              onPhotos={addPhotos}
              onClear={clearPhotos}
              preview={selectedPhotos[0]?.preview}
              multiple
              hint="Upload up to 5 images — JPG, PNG, WebP, or HEIC, max 10MB each. Uploading multiple angles improves accuracy."
              maxMB={10}
            />
            {selectedPhotos.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-600 mb-1.5">
                  {selectedPhotos.length} of 5 photos selected
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {selectedPhotos.map((photo, index) => (
                    <div key={`${photo.file.name}-${index}`} className="relative h-14 rounded-lg overflow-hidden bg-gray-100">
                      <img src={photo.preview} alt={`Selected report photo ${index + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-0.5 left-0.5 rounded bg-black/65 px-1 py-0.5 text-[9px] font-semibold text-white leading-none">
                        {index === 0 ? 'Primary' : `#${index + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        aria-label={`Remove photo ${index + 1}`}
                        className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 text-red-600 shadow"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Loading state */}
            {mlLoading && (
              <div className="flex items-center gap-3 p-4 bg-primary-50 rounded-xl border border-primary-200">
                <Loader2 className="w-5 h-5 text-primary-500 animate-spin shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-primary-800">
                    {mlRetrying ? 'Waking up analysis service…' : 'Analyzing species…'}
                  </p>
                  <p className="text-xs text-primary-600">
                    {mlRetrying ? 'Service is starting up, please wait…' : 'Analyzing the image…'}
                  </p>
                </div>
              </div>
            )}

                {/* Compact species summary bar — opens full result modal */}
                {mlResult && tier && (
                  <div className={cn('rounded-xl border p-3 flex items-center justify-between gap-3', tier.bg, tier.border)}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-white/70')}>
                        <Leaf className={cn('w-4 h-4', tier.color)} />
                      </div>
                      <div className="min-w-0">
                        <p className={cn('text-xs font-bold italic truncate', tier.color)}>
                          {manualSpecies || mlResult.species}
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">
                          {mlResult.confidence.toFixed(1)}% · {manualSpecies ? 'Species confirmed' : 'Needs confirmation'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMlModal(true)}
                      className="btn-secondary !py-1.5 !px-3 text-xs shrink-0"
                    >
                      View / Edit
                    </button>
                  </div>
                )}

                {/* ML unavailable */}
                {mlError && (
                  <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-500">
                    <HelpCircle className="w-4 h-4 shrink-0 text-gray-400 mt-0.5" />
                    <div>
                      <p>Species detection unavailable — the report will still be submitted normally.</p>
                      {mlErrorDetail && (
                        <p className="mt-0.5 text-amber-700 font-medium">{mlErrorDetail}</p>
                      )}
                    </div>
                  </div>
                )}

          </div>

          </div>{/* === end left column === */}

          {/* === Right column: expanded Location map ========================== */}
          <div className="h-full">
            <div className="card space-y-3 h-full flex flex-col">
              <h2 className="font-semibold text-gray-800">Location *</h2>
              <LocationPicker
                latitude={lat}
                longitude={lng}
                mapHeight="620px"
                onChange={(la, lo) => { setLat(la); setLng(lo) }}
              />
            </div>
          </div>{/* === end right column === */}
          </div>{/* === end grid === */}

          {/* -- Bottom action bar ---------------------------------------------- */}
          <div className="mt-4 card flex flex-col sm:flex-row-reverse items-center sm:justify-start gap-3">
            <button type="submit" disabled={isSubmitting} className="btn-primary w-full sm:w-52">
              {isSubmitting ? 'Submitting…' : 'Submit Report'}
            </button>
            <button type="button" onClick={() => router.back()} className="btn-secondary w-full sm:w-40">
              Cancel
            </button>
          </div>
        </form>
      </div>

      {/* === Species Analysis Result Modal ==================================== */}
      {showMlModal && mlResult && tier && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowMlModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary-600" />
                <h3 className="font-semibold text-gray-800 text-sm">AI Species Detection Result</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMlModal(false)}
                aria-label="Close species detection modal"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 space-y-4">
              {/* Primary species card */}
              <div className={cn('rounded-xl border-2 overflow-hidden', tier.bg, tier.border)}>
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', tier.bg)}>
                        <Leaf className={cn('w-5 h-5', tier.color)} />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                          Species Analysis
                        </p>
                        <p className={cn('text-base font-bold italic leading-tight', tier.color)}>
                          {mlResult.species}
                        </p>
                        {mlResult.local_name && (
                          <p className="text-xs text-gray-500 font-medium mt-0.5">
                            &ldquo;{mlResult.local_name}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={cn(
                        'inline-block text-xs font-bold px-2.5 py-1 rounded-full',
                        tier.color,
                        tier.bg,
                        'border',
                        tier.border,
                      )}>
                        {mlResult.confidence.toFixed(1)}%
                      </span>
                      <p className={cn('text-[10px] mt-0.5', tier.color)}>{tier.label}</p>
                    </div>
                  </div>

                  {/* Species details grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white/70 rounded-lg p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-0.5">Family</p>
                      <p className="text-xs font-semibold text-gray-700">
                        {mlResult.family || '—'}
                      </p>
                    </div>
                    <div className="bg-white/70 rounded-lg p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-0.5">Local Name</p>
                      <p className="text-xs font-semibold text-gray-700">
                        {mlResult.local_name || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Ecological description */}
                  {mlResult.description && (
                    <p className="text-xs text-gray-600 leading-relaxed bg-white/60 rounded-lg p-2.5">
                      {mlResult.description}
                    </p>
                  )}
                </div>

                {/* All predictions toggle */}
                {mlResult.all_predictions.length > 1 && (
                  <div className="border-t border-white/50">
                    <button
                      type="button"
                      onClick={() => setShowAllPredictions(v => !v)}
                      className={cn(
                        'w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold transition-colors',
                        tier.color, 'hover:bg-white/30'
                      )}
                    >
                      <span>All species probabilities</span>
                      {showAllPredictions
                        ? <ChevronUp className="w-3.5 h-3.5" />
                        : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {showAllPredictions && (
                      <div className="px-4 pb-3 space-y-1.5">
                        {mlResult.all_predictions.map((p, i) => (
                          <div key={p.species} className="flex items-center gap-2">
                            <span className={cn(
                              'text-[10px] font-bold w-4 text-right shrink-0',
                              i === 0 ? tier.color : 'text-gray-400'
                            )}>
                              {i + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-0.5">
                                <span className={cn(
                                  'text-xs truncate',
                                  i === 0 ? cn('font-bold italic', tier.color) : 'text-gray-500 italic'
                                )}>
                                  {p.species}
                                </span>
                                <span className={cn(
                                  'text-[10px] font-bold ml-2 shrink-0',
                                  i === 0 ? tier.color : 'text-gray-400'
                                )}>
                                  {p.probability.toFixed(1)}%
                                </span>
                              </div>
                              <div className="w-full bg-white/50 rounded-full h-1 overflow-hidden">
                                <div
                                  className={cn('h-1 rounded-full transition-all', i === 0 ? 'bg-current' : 'bg-gray-300')}
                                  style={{ width: `${p.probability}%`, color: 'inherit' }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="px-4 py-2 border-t border-white/40">
                  <p className="text-[10px] text-gray-400">
                    Species identification is a guide only. Results are saved with your report for admin review.
                  </p>
                </div>
              </div>

              {/* Low-confidence warning */}
              {mlResult.needs_verification && (
                <div className="flex items-start gap-2.5 p-3 bg-orange-50 rounded-xl border border-orange-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-orange-500 mt-0.5" />
                  <div className="text-xs text-orange-800">
                    <p className="font-semibold">Species could not be identified with confidence.</p>
                    <p className="mt-0.5 text-orange-700">
                      Its best guess was <span className="italic">{mlResult.predicted_species}</span> ({mlResult.confidence.toFixed(1)}%).
                      Please select the correct species below, or leave it for MENRO to verify.
                    </p>
                  </div>
                </div>
              )}

              {/* Manual species selection */}
              <div className={cn(
                'rounded-xl border p-3.5 space-y-2',
                manualSpecies ? 'bg-green-50 border-green-200' : 'bg-white border-gray-200'
              )}>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">
                  <Leaf className="w-3.5 h-3.5 text-primary-500" />
                  Confirm Species
                  {manualSpecies && <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />}
                </label>
                <select
                  value={manualSpecies}
                  onChange={e => setManualSpecies(e.target.value)}
                  className="input w-full text-sm"
                >
                  <option value="">— Not sure / let MENRO verify —</option>
                  {speciesOptions.map(s => (
                    <option key={s.scientific_name} value={s.scientific_name}>
                      {s.scientific_name}{s.local_name ? ` (${s.local_name})` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-400">
                  Your selection is saved as the reporter-confirmed species. MENRO still reviews it.
                </p>
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-5 py-3.5 border-t border-gray-100 flex justify-end sticky bottom-0 bg-white rounded-b-2xl">
              <button
                type="button"
                onClick={() => setShowMlModal(false)}
                className="btn-primary !py-2 !px-5 text-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarLayout>
  )
}
