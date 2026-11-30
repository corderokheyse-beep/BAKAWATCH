'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow,
  CloudSun, ChevronDown, ChevronUp, Droplets, Info, RefreshCw,
  Sun, Thermometer, Wind, Waves, ArrowUp, ArrowDown,
} from 'lucide-react'
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip,
  type ChartOptions, type Plugin,
} from 'chart.js'
import { Line } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

// ── Marine / Coastal types & helpers ──────────────────────────────────────────
interface WaveEvent { time: string; height: number; type: 'peak' | 'trough' }
interface MarineState {
  currentWaveHeight: number
  currentCurrentVelocity: number
  trend: 'increasing' | 'decreasing' | 'steady'
  nextPeak:    WaveEvent | null
  nextTrough:  WaveEvent | null
  todayEvents: WaveEvent[]
  fetchedAt:   Date
  chartLabels:   string[]
  chartHeights:  number[]
  chartNowIndex: number
  allEvents:     WaveEvent[]
}

function fmtTideTime(isoHour: string): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(isoHour + ':00+08:00'))
}

function tideCountdown(from: Date, isoHour: string): string {
  const to = new Date(isoHour + ':00+08:00')
  const diffMs = to.getTime() - from.getTime()
  if (diffMs <= 0) return 'now'
  const totalMin = Math.round(diffMs / 60_000)
  const hrs  = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  if (hrs === 0) return `${mins} min`
  if (mins === 0) return `${hrs} hr`
  return `${hrs} hr ${mins} min`
}

function detectWaveExtremes(times: string[], heights: number[]): WaveEvent[] {
  const events: WaveEvent[] = []
  for (let i = 1; i < heights.length - 1; i++) {
    const prev = heights[i - 1], cur = heights[i], next = heights[i + 1]
    if (cur > prev && cur > next) events.push({ time: times[i], height: cur, type: 'peak' })
    else if (cur < prev && cur < next) events.push({ time: times[i], height: cur, type: 'trough' })
  }
  return events
}

function seaConditionLabel(waveH: number): string {
  if (waveH < 0.1) return 'Calm'
  if (waveH < 0.5) return 'Slight'
  if (waveH < 1.25) return 'Moderate'
  if (waveH < 2.5) return 'Rough'
  return 'Very Rough'
}

function parseTideResponse(raw: {
  hourly: { time: string[]; wave_height: number[]; ocean_current_velocity: number[] }
}): MarineState {
  const { time, wave_height, ocean_current_velocity } = raw.hourly
  const now = new Date()
  const nowHour = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  }).format(now).replace(' ', 'T').slice(0, 13)

  let currentIndex = 0
  for (let i = 0; i < time.length; i++) {
    if (time[i].startsWith(nowHour)) { currentIndex = i; break }
  }

  const currentWaveHeight      = wave_height[currentIndex] ?? 0
  const prevWaveHeight         = wave_height[Math.max(0, currentIndex - 1)] ?? currentWaveHeight
  const currentCurrentVelocity = ocean_current_velocity[currentIndex] ?? 0
  const trend: MarineState['trend'] =
    currentWaveHeight > prevWaveHeight + 0.05 ? 'increasing'
    : currentWaveHeight < prevWaveHeight - 0.05 ? 'decreasing' : 'steady'

  const allEvents   = detectWaveExtremes(time, wave_height)
  const todayStr    = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
  const todayEvents  = allEvents.filter(e => e.time.startsWith(todayStr))
  const nowMs        = now.getTime()
  const futureEvents = allEvents.filter(e => new Date(e.time + ':00+08:00').getTime() > nowMs)
  const nextPeak     = futureEvents.find(e => e.type === 'peak')   ?? null
  const nextTrough   = futureEvents.find(e => e.type === 'trough') ?? null

  const chartStart    = Math.max(0, currentIndex - 2)
  const chartEnd      = Math.min(time.length - 1, chartStart + 23)
  const slicedTime    = time.slice(chartStart, chartEnd + 1)
  const slicedHeights = wave_height.slice(chartStart, chartEnd + 1)
  const chartLabels   = slicedTime.map(t => {
    const h = parseInt(t.slice(11, 13), 10)
    return h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`
  })

  return {
    currentWaveHeight, currentCurrentVelocity, trend, nextPeak, nextTrough,
    todayEvents, fetchedAt: now,
    chartLabels, chartHeights: slicedHeights,
    chartNowIndex: currentIndex - chartStart, allEvents,
  }
}

// ── WaveChart ─────────────────────────────────────────────────────────────────
interface WaveChartProps { labels: string[]; heights: number[]; nowIndex: number; events: WaveEvent[] }

function makeNowLinePlugin(heights: number[]): Plugin<'line'> {
  return {
    id: 'nowLine',
    afterDraw(chart, _args, opts: Record<string, unknown>) {
      const { ctx, chartArea, scales } = chart
      const nowIdx = (opts.nowIndex as number) ?? 0
      const events = (opts.events as WaveEvent[]) ?? []
      const labels = (opts.labels as string[]) ?? []
      const x = scales.x.getPixelForValue(nowIdx)
      if (x >= chartArea.left && x <= chartArea.right) {
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(x, chartArea.top)
        ctx.lineTo(x, chartArea.bottom)
        ctx.strokeStyle = '#ef4444'
        ctx.lineWidth   = 1.5
        ctx.setLineDash([4, 3])
        ctx.stroke()
        ctx.restore()
      }
      events.forEach(ev => {
        const h = parseInt(ev.time.slice(11, 13), 10)
        const lbl = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`
        const sliceIdx = labels.indexOf(lbl)
        if (sliceIdx < 0) return
        const ex = scales.x.getPixelForValue(sliceIdx)
        const ey = scales.y.getPixelForValue(heights[sliceIdx] ?? ev.height)
        if (!ex || !ey) return
        if (ex < chartArea.left || ex > chartArea.right) return
        if (ey < chartArea.top  || ey > chartArea.bottom) return
        const isPeak = ev.type === 'peak'
        ctx.save()
        ctx.beginPath()
        ctx.arc(ex, ey, 4, 0, Math.PI * 2)
        ctx.fillStyle   = isPeak ? '#3b82f6' : '#ef4444'
        ctx.strokeStyle = '#fff'
        ctx.lineWidth   = 1.5
        ctx.fill()
        ctx.stroke()
        const timeStr = new Intl.DateTimeFormat('en-PH', {
          timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true,
        }).format(new Date(ev.time + ':00+08:00'))
        ctx.fillStyle = isPeak ? '#1d4ed8' : '#dc2626'
        ctx.font      = 'bold 9px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        const textW    = ctx.measureText(timeStr).width
        const clampedX = Math.min(Math.max(ex, chartArea.left + textW / 2 + 2), chartArea.right - textW / 2 - 2)
        const labelY   = isPeak
          ? Math.max(chartArea.top + 10, ey - 10)
          : Math.min(chartArea.bottom - 4, ey + 16)
        ctx.fillText(timeStr, clampedX, labelY)
        ctx.restore()
      })
    },
  }
}

function WaveChart({ labels, heights, nowIndex, events }: WaveChartProps) {
  const plugin = makeNowLinePlugin(heights)
  const maxH   = Math.max(...heights, 0.5)
  const data = {
    labels,
    datasets: [{
      data: heights, fill: true, tension: 0.4,
      borderColor: '#3b82f6', borderWidth: 2,
      backgroundColor: (ctx: { chart: ChartJS }) => {
        const { chartArea } = ctx.chart
        if (!chartArea) return 'rgba(59,130,246,0.25)'
        const grad = ctx.chart.ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
        grad.addColorStop(0,   'rgba(59,130,246,0.45)')
        grad.addColorStop(0.6, 'rgba(96,165,250,0.25)')
        grad.addColorStop(1,   'rgba(186,230,253,0.05)')
        return grad
      },
      pointRadius: 0, pointHoverRadius: 0,
    }],
  }
  const options: ChartOptions<'line'> = {
    responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${(ctx.parsed.y as number).toFixed(2)} m` } } },
    scales: {
      x: { ticks: { font: { size: 8 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 8, color: '#9ca3af' }, grid: { display: false }, border: { display: false } },
      y: { min: 0, max: Math.ceil(maxH * 10 + 2) / 10, ticks: { font: { size: 9 }, callback: v => `${(v as number).toFixed(1)} m`, color: '#9ca3af', count: 4 }, grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false } },
    },
  }
  ;(options as Record<string, unknown>).plugins = { ...(options.plugins as object), nowLine: { nowIndex, events, labels } }
  return (
    <div className="mt-3 rounded-xl bg-white/80 border border-blue-100 px-3 pt-3 pb-2">
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">
        24-Hour Wave Height · Gloria, Oriental Mindoro
      </p>
      <div className="relative h-32">
        <Line data={data} options={options} plugins={[plugin]} />
      </div>
      <div className="flex items-center gap-4 mt-1.5 text-[10px] text-gray-400">
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-red-400 rounded" /> Now</span>
        <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-blue-500" /> Peak</span>
        <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-red-400" /> Trough</span>
      </div>
    </div>
  )
}

// ── Coastal Conditions (collapsed inline panel) ───────────────────────────────
function CoastalPanel() {
  const [marine, setMarine]   = useState<MarineState | null>(null)
  const [error, setError]     = useState('')
  const [tideLoading, setTideLoading] = useState(true)
  const [refreshing, setRefreshing]   = useState(false)
  const [showChart, setShowChart]     = useState(false)
  const nowRef = useRef(new Date())

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    else setTideLoading(true)
    setError('')
    nowRef.current = new Date()
    try {
      const res = await fetch('/api/tides', { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error ?? `HTTP ${res.status}`) }
      setMarine(parseTideResponse(await res.json()))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setTideLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const t = setInterval(() => void load(true), 30 * 60 * 1000)
    return () => clearInterval(t)
  }, [load])

  if (tideLoading) return <div className="h-6 w-32 animate-pulse rounded bg-sky-100/80" />

  if (error) return (
    <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
      <Info className="h-3 w-3" /> Coastal data unavailable
    </span>
  )

  if (!marine) return null

  const condLabel = seaConditionLabel(marine.currentWaveHeight)
  const condColor =
    marine.currentWaveHeight < 0.5 ? 'text-green-700 bg-green-50 border-green-200'
    : marine.currentWaveHeight < 1.25 ? 'text-amber-700 bg-amber-50 border-amber-200'
    : 'text-red-700 bg-red-50 border-red-200'

  return (
    <div className="mt-2 border-t border-sky-100 pt-2">
      {/* Compact summary row */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-1.5">
          <Waves className="h-3.5 w-3.5 text-blue-500 shrink-0" />
          <span className="text-xs font-semibold text-gray-700">Coastal</span>
        </div>

        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${condColor}`}>
          {condLabel} · {marine.currentWaveHeight.toFixed(2)} m
        </span>

        <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
          marine.trend === 'increasing' ? 'text-blue-600' : marine.trend === 'decreasing' ? 'text-green-600' : 'text-gray-500'
        }`}>
          {marine.trend === 'increasing'
            ? <><ArrowUp className="h-3 w-3" />Building</>
            : marine.trend === 'decreasing'
              ? <><ArrowDown className="h-3 w-3" />Calming</>
              : 'Steady'}
        </span>

        <span className="text-[11px] text-gray-500">
          Current {marine.currentCurrentVelocity.toFixed(1)} km/h
        </span>

        {marine.nextTrough && (
          <span className="text-[11px] text-gray-500">
            Calmer in <span className="font-semibold text-gray-700">{tideCountdown(nowRef.current, marine.nextTrough.time)}</span>
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowChart(v => !v)}
            className="inline-flex h-6 items-center gap-0.5 rounded-md px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 transition"
          >
            {showChart ? <><ChevronUp className="h-3 w-3" />Hide chart</> : <><ChevronDown className="h-3 w-3" />Wave chart</>}
          </button>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex h-6 items-center gap-0.5 rounded-md border border-sky-100 bg-white px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Expandable wave chart */}
      {showChart && (
        <>
          <WaveChart
            labels={marine.chartLabels}
            heights={marine.chartHeights}
            nowIndex={marine.chartNowIndex}
            events={marine.allEvents}
          />
          <p className="mt-1 text-[10px] text-gray-400">
            Wave data · Open-Meteo Marine API (ECMWF). For planning only — not for navigation.
          </p>
        </>
      )}
    </div>
  )
}

// ── Weather types ─────────────────────────────────────────────────────────────
interface CurrentWeather {
  time: string
  temperature_2m: number
  relative_humidity_2m: number
  apparent_temperature: number
  is_day: number
  precipitation: number
  weather_code: number
  wind_speed_10m: number
  wind_direction_10m: number
}

interface HourlyWeather {
  time: string
  temperature: number | null
  precipitation_probability: number | null
  precipitation: number | null
  weather_code: number | null
}

interface DailyWeather {
  date: string
  weather_code: number | null
  temperature_max: number | null
  temperature_min: number | null
  precipitation_probability_max: number | null
}

interface WeatherForecast {
  location: string
  timezone: string
  fetched_at: string
  current: CurrentWeather
  hourly: HourlyWeather[]
  daily: DailyWeather[]
}

interface OpenMeteoResponse {
  timezone: string
  current: CurrentWeather
  hourly: {
    time: string[]
    temperature_2m: number[]
    precipitation_probability: number[]
    precipitation: number[]
    weather_code: number[]
  }
  daily: {
    time: string[]
    weather_code: number[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: number[]
  }
}

function normalizeForecast(data: OpenMeteoResponse): WeatherForecast {
  const currentHour = `${data.current.time.slice(0, 13)}:00`
  const hourly = data.hourly.time
    .map((time, index) => ({ time, index }))
    .filter(({ time }) => time >= currentHour)
    .slice(0, 6)
    .map(({ time, index }) => ({
      time,
      temperature: data.hourly.temperature_2m[index] ?? null,
      precipitation_probability: data.hourly.precipitation_probability[index] ?? null,
      precipitation: data.hourly.precipitation[index] ?? null,
      weather_code: data.hourly.weather_code[index] ?? null,
    }))

  const daily = data.daily.time.map((date, index) => ({
    date,
    weather_code: data.daily.weather_code[index] ?? null,
    temperature_max: data.daily.temperature_2m_max[index] ?? null,
    temperature_min: data.daily.temperature_2m_min[index] ?? null,
    precipitation_probability_max: data.daily.precipitation_probability_max[index] ?? null,
  }))

  if (hourly.length === 0 || daily.length === 0) {
    throw new Error('The forecast provider returned incomplete weather data.')
  }

  return {
    location: 'Gloria, Oriental Mindoro',
    timezone: data.timezone || 'Asia/Manila',
    fetched_at: new Date().toISOString(),
    current: data.current,
    hourly,
    daily,
  }
}

function weatherDescription(code: number): string {
  if (code === 0) return 'Clear sky'
  if (code === 1) return 'Mainly clear'
  if (code === 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code === 45 || code === 48) return 'Fog'
  if ([51, 53, 55].includes(code)) return 'Drizzle'
  if ([56, 57].includes(code)) return 'Freezing drizzle'
  if ([61, 63, 65].includes(code)) return 'Rain'
  if ([66, 67].includes(code)) return 'Freezing rain'
  if ([71, 73, 75, 77].includes(code)) return 'Snow'
  if ([80, 81, 82].includes(code)) return 'Rain showers'
  if ([85, 86].includes(code)) return 'Snow showers'
  if (code === 95) return 'Thunderstorm'
  if ([96, 99].includes(code)) return 'Thunderstorm with hail'
  return 'Conditions unavailable'
}

function WeatherIcon({ code, isDay = true, className = 'h-5 w-5' }: {
  code: number | null | undefined
  isDay?: boolean
  className?: string
}) {
  if (code == null) return <Cloud className={className} />
  if (code === 0) return isDay ? <Sun className={className} /> : <Cloud className={className} />
  if (code <= 2) return <CloudSun className={className} />
  if (code === 3) return <Cloud className={className} />
  if (code === 45 || code === 48) return <CloudFog className={className} />
  if (code <= 57) return <CloudDrizzle className={className} />
  if (code <= 67 || (code >= 80 && code <= 82)) return <CloudRain className={className} />
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return <CloudSnow className={className} />
  if (code >= 95) return <CloudLightning className={className} />
  return <Cloud className={className} />
}

function formatForecastTime(value: string, timezone: string, options: Intl.DateTimeFormatOptions): string {
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+08:00` : value
  return new Intl.DateTimeFormat('en-PH', { timeZone: timezone, ...options }).format(new Date(timestamp))
}

// ── WeatherForecastCard (compact widget with expand) ──────────────────────────
export default function WeatherForecastCard() {
  const [forecast, setForecast] = useState<WeatherForecast | null>(null)
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const loadForecast = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/weather', { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body?.error ?? `HTTP ${response.status}`)
      }
      setForecast(normalizeForecast(await response.json() as OpenMeteoResponse))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    void loadForecast()
    const timer = window.setInterval(() => void loadForecast(true), 30 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [loadForecast])

  return (
    <section className="rounded-xl border border-sky-100 bg-white px-4 py-3 shadow-sm">
      {/* ── Compact header row ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">

        {/* Icon + label */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-600">
            <CloudSun className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-bold text-gray-700">Weather</span>
          <span className="text-[11px] text-gray-400">Gloria, Or. Mindoro</span>
        </div>

        {/* Loading skeleton */}
        {loading && <div className="h-5 w-28 animate-pulse rounded bg-sky-100" />}

        {/* Error chip */}
        {!loading && error && (
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
            <Info className="h-3 w-3" /> Unavailable
          </span>
        )}

        {/* Current conditions inline */}
        {!loading && !error && forecast && (
          <>
            <div className="flex items-center gap-2">
              <WeatherIcon
                code={forecast.current.weather_code}
                isDay={forecast.current.is_day === 1}
                className="h-5 w-5 text-sky-500 shrink-0"
              />
              <span className="text-sm font-bold text-gray-900">
                {Math.round(forecast.current.temperature_2m)}°C
              </span>
              <span className="text-xs text-gray-500 hidden sm:inline">
                {weatherDescription(forecast.current.weather_code)}
              </span>
            </div>

            {/* Quick stat pills */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                <Droplets className="h-3 w-3 text-sky-400" />{forecast.current.relative_humidity_2m}%
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                <Wind className="h-3 w-3 text-teal-500" />{Math.round(forecast.current.wind_speed_10m)} km/h
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                <Thermometer className="h-3 w-3 text-orange-400" />Feels {Math.round(forecast.current.apparent_temperature)}°
              </span>
            </div>

            {/* 5-day mini strip */}
            <div className="flex items-center gap-1 ml-auto">
              {forecast.daily.slice(0, 5).map((day, i) => (
                <div key={day.date} className="flex flex-col items-center px-1.5 py-1 rounded-lg bg-sky-50/60 min-w-[36px]">
                  <span className="text-[9px] font-semibold text-gray-400">
                    {i === 0 ? 'Today' : formatForecastTime(day.date, forecast.timezone, { weekday: 'short' })}
                  </span>
                  <WeatherIcon code={day.weather_code} className="h-3.5 w-3.5 text-sky-500 my-0.5" />
                  <span className="text-[10px] font-bold text-gray-700 leading-none">
                    {day.temperature_max != null ? `${Math.round(day.temperature_max)}°` : '—'}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Expand toggle + refresh */}
        <div className="flex items-center gap-1 shrink-0">
          {forecast && (
            <button
              type="button"
              onClick={() => setExpanded(v => !v)}
              aria-expanded={expanded}
              className="inline-flex h-7 items-center gap-0.5 rounded-lg px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 transition"
            >
              {expanded ? <><ChevronUp className="h-3.5 w-3.5" />Less</> : <><ChevronDown className="h-3.5 w-3.5" />Details</>}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadForecast(true)}
            disabled={loading || refreshing}
            aria-label="Refresh weather"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-100 bg-white px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Expanded details ───────────────────────────────────────────── */}
      {expanded && forecast && (
        <div id="weather-details" className="mt-3 space-y-3 border-t border-sky-100 pt-3">

          {/* Current detail pills */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <p className="flex items-center gap-1.5 rounded-lg bg-sky-50/70 px-3 py-2 text-xs text-gray-600">
              <Thermometer className="h-3.5 w-3.5 shrink-0 text-orange-500" />
              Feels {Math.round(forecast.current.apparent_temperature)}°C
            </p>
            <p className="flex items-center gap-1.5 rounded-lg bg-sky-50/70 px-3 py-2 text-xs text-gray-600">
              <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-500" />
              Humidity {forecast.current.relative_humidity_2m}%
            </p>
            <p className="flex items-center gap-1.5 rounded-lg bg-sky-50/70 px-3 py-2 text-xs text-gray-600">
              <Wind className="h-3.5 w-3.5 shrink-0 text-teal-600" />
              Wind {Math.round(forecast.current.wind_speed_10m)} km/h
            </p>
            <p className="flex items-center gap-1.5 rounded-lg bg-sky-50/70 px-3 py-2 text-xs text-gray-600">
              <CloudRain className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              Rain {forecast.current.precipitation} mm
            </p>
          </div>

          {/* Hourly */}
          <div className="rounded-xl bg-sky-50/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2">Next 6 hours</p>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {forecast.hourly.map(hour => (
                <div key={hour.time} className="rounded-lg bg-white px-1.5 py-2 text-center border border-sky-100/60">
                  <p className="text-[10px] font-medium text-gray-500">
                    {formatForecastTime(hour.time, forecast.timezone, { hour: 'numeric' })}
                  </p>
                  <WeatherIcon code={hour.weather_code} className="mx-auto my-1 h-4 w-4 text-sky-500" />
                  <p className="text-xs font-bold text-gray-800">
                    {hour.temperature == null ? '—' : `${Math.round(hour.temperature)}°`}
                  </p>
                  <p className="text-[10px] text-blue-600">
                    {hour.precipitation_probability == null ? '—' : `${hour.precipitation_probability}%`}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10px] text-gray-400">
            Weather · Open-Meteo. Estimates only.{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="font-semibold text-sky-600 hover:underline">Open-Meteo</a>
          </p>
        </div>
      )}

      {/* ── Coastal Conditions inline panel ───────────────────────────── */}
      <CoastalPanel />
    </section>
  )
}
