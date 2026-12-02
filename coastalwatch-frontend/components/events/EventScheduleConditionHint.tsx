'use client'

import { useEffect, useState } from 'react'
import { CloudSun, Waves, Info } from 'lucide-react'

interface WeatherPayload {
  daily?: {
    time?: string[]
    weather_code?: number[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
    precipitation_probability_max?: number[]
  }
}

interface MarinePayload {
  hourly?: {
    time?: string[]
    wave_height?: number[]
    ocean_current_velocity?: number[]
  }
}

function wmoDescription(code?: number): string {
  if (code == null) return 'Forecast'
  if (code === 0) return 'Clear sky'
  if (code <= 3) return 'Partly cloudy'
  if (code <= 48) return 'Cloudy / Fog'
  if (code <= 67) return 'Rain showers'
  if (code <= 82) return 'Heavy rain'
  return 'Thunderstorm'
}

/**
 * Estimates semi-diurnal high/low tide windows for a given YYYY-MM-DD date
 * along Gloria's eastern Mindoro coast (approximate ~12h25m lunar cycle).
 */
function estimateTideWindows(dateOnly: string): { high1: string; low1: string; high2: string; low2: string } {
  const refMs = Date.UTC(2026, 0, 1, 0, 0, 0)
  const targetMs = Date.parse(`${dateOnly}T00:00:00Z`)
  const days = Number.isFinite(targetMs) ? (targetMs - refMs) / 86_400_000 : 0
  // Lunar tide shifts ~50 minutes later each day
  const shiftMin = Math.round(((days * 50) % 745 + 745) % 745)
  const fmt = (totalMin: number) => {
    const m = ((totalMin % 1440) + 1440) % 1440
    const hh = Math.floor(m / 60)
    const mm = m % 60
    const period = hh >= 12 ? 'PM' : 'AM'
    const h12 = hh % 12 === 0 ? 12 : hh % 12
    return `${h12}:${String(mm).padStart(2, '0')} ${period}`
  }
  const h1 = shiftMin
  const l1 = h1 + 372
  const h2 = h1 + 745
  const l2 = h2 + 372
  return { high1: fmt(h1), low1: fmt(l1), high2: fmt(h2), low2: fmt(l2) }
}

export default function EventScheduleConditionHint({ dateStr }: { dateStr: string }) {
  const [weather, setWeather] = useState<WeatherPayload | null>(null)
  const [marine, setMarine] = useState<MarinePayload | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/weather').then(r => (r.ok ? r.json() : null)).then(d => { if (active && d) setWeather(d) }).catch(() => {})
    fetch('/api/tides').then(r => (r.ok ? r.json() : null)).then(d => { if (active && d) setMarine(d) }).catch(() => {})
    return () => { active = false }
  }, [])

  const dateOnly = dateStr ? dateStr.slice(0, 10) : ''
  if (!dateOnly) return null

  const dailyIdx = weather?.daily?.time?.indexOf(dateOnly) ?? -1
  const hasForecast = dailyIdx >= 0
  const maxTemp = hasForecast ? weather?.daily?.temperature_2m_max?.[dailyIdx] : null
  const minTemp = hasForecast ? weather?.daily?.temperature_2m_min?.[dailyIdx] : null
  const rainProb = hasForecast ? weather?.daily?.precipitation_probability_max?.[dailyIdx] : null
  const wCode = hasForecast ? weather?.daily?.weather_code?.[dailyIdx] : undefined

  const marineIdx = marine?.hourly?.time?.findIndex(t => t.startsWith(dateOnly)) ?? -1
  const waveHeight = marineIdx >= 0 ? marine?.hourly?.wave_height?.[marineIdx] : null

  const tides = estimateTideWindows(dateOnly)

  return (
    <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 font-bold text-sky-900">
          <CloudSun className="w-4 h-4 text-sky-600" />
          Weather &amp; Tide Outlook ({dateOnly})
        </span>
        {waveHeight != null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800 border border-sky-200">
            <Waves className="w-3 h-3 text-sky-600" /> Wave ~{waveHeight.toFixed(2)} m
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="rounded-lg bg-white/80 border border-sky-100 px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">Daily Weather</p>
          {hasForecast ? (
            <p className="mt-0.5 text-gray-800 font-medium">
              {wmoDescription(wCode)} · {minTemp != null && maxTemp != null ? `${Math.round(minTemp)}–${Math.round(maxTemp)}°C` : '—'}
              {rainProb != null ? ` · ${rainProb}% rain` : ''}
            </p>
          ) : (
            <p className="mt-0.5 text-gray-500 flex items-center gap-1">
              <Info className="w-3 h-3 shrink-0" /> Live forecast available within 5 days of event.
            </p>
          )}
        </div>

        <div className="rounded-lg bg-white/80 border border-sky-100 px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">Estimated Tide Windows</p>
          <p className="mt-0.5 text-gray-800">
            <span className="font-semibold text-emerald-700">Low (Best for planting):</span> {tides.low1}, {tides.low2}
          </p>
          <p className="text-gray-600">
            <span className="font-semibold text-sky-700">High:</span> {tides.high1}, {tides.high2}
          </p>
        </div>
      </div>
    </div>
  )
}
