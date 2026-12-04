'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Activity as ActivityIcon, ArrowUpRight, CheckCircle, MapPin, TreePine } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const DashboardBarChart = dynamic(() => import('@/components/charts/DashboardBarChart'), { ssr: false })
const SurvivalOutcomeChart = dynamic(() => import('@/components/charts/SurvivalOutcomeChart'), { ssr: false })

export interface RestorationAnalyticsData {
  total_sites: number
  plantation_records: number
  planted_hectares: number
  protected_area_ha?: number
  monitored_records: number
  survival_rate: number | null
  monitoring_coverage: number | null
  survival_outcomes: { alive: number; dead: number; unmonitored: number }
  planting_trend: { month: string; count: number }[]
  trees_by_site: { name: string; tree_count: number }[]
  species_distribution: { species_name: string; count: number }[]
}

export default function RestorationAnalyticsSection({ data }: { data: RestorationAnalyticsData }) {
  const outcomes = data.survival_outcomes
  const hasPlantingTrend = data.planting_trend.some(point => point.count > 0)
  const monthLabels = data.planting_trend.map(point => {
    const date = new Date(`${point.month}-01T00:00:00`)
    return Number.isNaN(date.getTime())
      ? point.month
      : date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
  })

  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[11px] font-bold text-primary-600 uppercase tracking-widest">Restoration analytics</p>
          <h3 className="text-xl font-bold text-gray-900 mt-1">Overall mangrove health</h3>
          <p className="text-xs text-gray-500 mt-1">
            Aggregated across all registered, non-deleted sites. Tree counts come from plantation records;
            survival uses the latest monitoring record for each tree. The configured survival formula is not an official MENRO/DENR figure.
          </p>
        </div>
        <Link href="/analytics"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700 shrink-0">
          View site analytics <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <OverviewMetric
          icon={MapPin}
          label="Restoration sites"
          value={data.total_sites.toLocaleString()}
          detail="Registered sites"
          color="text-blue-600"
          background="bg-blue-50"
        />
        <OverviewMetric
          icon={TreePine}
          label="Plantation records"
          value={data.plantation_records.toLocaleString()}
          detail="Trees logged across sites"
          color="text-green-600"
          background="bg-green-50"
        />
        <OverviewMetric
          icon={TreePine}
          label="Recorded planted area"
          value={`${(data.protected_area_ha ?? data.planted_hectares).toLocaleString(undefined, { maximumFractionDigits: 1 })} ha`}
          detail="Sum of site protected / planted hectares"
          color="text-teal-600"
          background="bg-teal-50"
        />
        <OverviewMetric
          icon={ActivityIcon}
          label="Overall survival"
          value={data.survival_rate == null ? '—' : `${data.survival_rate}%`}
          detail="Configured calculation"
          color="text-emerald-600"
          background="bg-emerald-50"
        />
        <OverviewMetric
          icon={CheckCircle}
          label="Monitoring coverage"
          value={data.monitoring_coverage == null ? '—' : `${data.monitoring_coverage}%`}
          detail={`${data.monitored_records.toLocaleString()} trees monitored`}
          color="text-violet-600"
          background="bg-violet-50"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="card">
          <div className="mb-3">
            <p className="section-title">Planting activity</p>
            <p className="text-xs text-gray-400 mt-0.5">Plantation records by month · last 12 months</p>
          </div>
          <div className="h-64">
            {hasPlantingTrend ? (
              <DashboardBarChart
                labels={monthLabels}
                data={data.planting_trend.map(point => point.count)}
                label="Plantation records"
              />
            ) : (
              <AnalyticsChartEmpty message="No plantation records in the last 12 months" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="mb-3">
            <p className="section-title">Latest monitoring outcomes</p>
            <p className="text-xs text-gray-400 mt-0.5">Most recent recorded status for each plantation</p>
          </div>
          <div className="flex items-center justify-center gap-6 flex-wrap">
            {data.plantation_records > 0 ? (
              <>
                <div className="w-48 h-48 shrink-0">
                  <SurvivalOutcomeChart
                    alive={outcomes.alive}
                    dead={outcomes.dead}
                    unmonitored={outcomes.unmonitored}
                  />
                </div>
                <div className="space-y-3">
                  <OutcomeLegend color="bg-green-600" label="Alive" value={outcomes.alive} />
                  <OutcomeLegend color="bg-red-500" label="Dead" value={outcomes.dead} />
                  <OutcomeLegend color="bg-gray-300" label="Not yet monitored" value={outcomes.unmonitored} />
                </div>
              </>
            ) : (
              <AnalyticsChartEmpty message="No plantation records available yet" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="mb-3">
            <p className="section-title">Plantation records by site</p>
            <p className="text-xs text-gray-400 mt-0.5">Recorded trees at each registered site</p>
          </div>
          <div className="h-64">
            {data.trees_by_site.length > 0 ? (
              <DashboardBarChart
                labels={data.trees_by_site.map(site => site.name)}
                data={data.trees_by_site.map(site => site.tree_count)}
                label="Plantation records"
                horizontal
              />
            ) : (
              <AnalyticsChartEmpty message="No restoration sites are registered" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="mb-3">
            <p className="section-title">Species distribution</p>
            <p className="text-xs text-gray-400 mt-0.5">Plantation records grouped by mangrove species</p>
          </div>
          <div className="h-64">
            {data.species_distribution.length > 0 ? (
              <DashboardBarChart
                labels={data.species_distribution.map(species => species.species_name)}
                data={data.species_distribution.map(species => species.count)}
                label="Plantation records"
                horizontal
              />
            ) : (
              <AnalyticsChartEmpty message="No species data is recorded yet" />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function OverviewMetric({
  icon: Icon,
  label,
  value,
  detail,
  color,
  background,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
  color: string
  background: string
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 min-w-0">
      <div className={cn('inline-flex p-2 rounded-xl', background)}>
        <Icon className={cn('w-4 h-4', color)} />
      </div>
      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mt-3">{label}</p>
      <p className="text-xl font-bold text-gray-900 tabular-nums mt-1 truncate">{value}</p>
      <p className="text-[10px] text-gray-400 mt-1 truncate">{detail}</p>
    </div>
  )
}

function OutcomeLegend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 min-w-36">
      <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', color)} />
      <span className="text-xs text-gray-600">{label}</span>
      <span className="text-xs font-bold text-gray-900 tabular-nums ml-auto">{value.toLocaleString()}</span>
    </div>
  )
}

function AnalyticsChartEmpty({ message }: { message: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-2 text-center px-4">
      <ActivityIcon className="w-7 h-7 opacity-30" />
      <p className="text-sm">{message}</p>
    </div>
  )
}
