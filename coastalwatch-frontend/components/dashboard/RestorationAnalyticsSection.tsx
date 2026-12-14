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
  const totalOutcomes = outcomes.alive + outcomes.dead + outcomes.unmonitored
  const hasPlantingTrend = data.planting_trend.some(point => point.count > 0)
  const monthLabels = data.planting_trend.map(point => {
    const date = new Date(`${point.month}-01T00:00:00`)
    return Number.isNaN(date.getTime())
      ? point.month
      : date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
  })

  return (
    <section className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-100 px-2.5 py-0.5 text-[10px] font-bold text-primary-700 uppercase tracking-widest">
            <ActivityIcon className="w-3 h-3" /> Restoration Analytics
          </span>
          <h3 className="text-xl font-bold text-gray-900 mt-1.5">Overall mangrove health</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            Aggregated across all registered, non-deleted sites. Tree counts come from plantation records;
            survival uses the latest monitoring record for each cohort. The configured survival formula is not an official MENRO/DENR figure.
          </p>
        </div>
        <Link
          href="/analytics"
          className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50/70 px-3.5 py-2 text-xs font-semibold text-primary-700 hover:bg-primary-100 transition-colors shrink-0"
        >
          View site analytics <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <OverviewMetric
          icon={MapPin}
          label="Restoration sites"
          value={data.total_sites.toLocaleString()}
          detail="Registered sites"
          color="text-blue-600"
          background="bg-blue-50"
          accentBar="bg-blue-500"
        />
        <OverviewMetric
          icon={TreePine}
          label="Plantation records"
          value={data.plantation_records.toLocaleString()}
          detail="Trees logged across sites"
          color="text-green-600"
          background="bg-green-50"
          accentBar="bg-green-500"
        />
        <OverviewMetric
          icon={TreePine}
          label="Recorded planted area"
          value={`${(data.protected_area_ha ?? data.planted_hectares).toLocaleString(undefined, { maximumFractionDigits: 1 })} ha`}
          detail="Sum of site protected / planted hectares"
          color="text-teal-600"
          background="bg-teal-50"
          accentBar="bg-teal-500"
        />
        <OverviewMetric
          icon={ActivityIcon}
          label="Overall survival"
          value={data.survival_rate == null ? '—' : `${data.survival_rate}%`}
          detail="Configured calculation"
          color="text-emerald-600"
          background="bg-emerald-50"
          accentBar="bg-emerald-500"
          progress={data.survival_rate}
        />
        <OverviewMetric
          icon={CheckCircle}
          label="Monitoring coverage"
          value={data.monitoring_coverage == null ? '—' : `${data.monitoring_coverage}%`}
          detail={`${data.monitored_records.toLocaleString()} trees monitored`}
          color="text-violet-600"
          background="bg-violet-50"
          accentBar="bg-violet-500"
          progress={data.monitoring_coverage}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Planting activity"
          subtitle="Plantation records by month · last 12 months"
          badge="12-Month Trend"
        >
          <div className="h-64">
            {hasPlantingTrend ? (
              <DashboardBarChart
                labels={monthLabels}
                data={data.planting_trend.map(point => point.count)}
                label="Plantation records"
                variant="emerald"
              />
            ) : (
              <AnalyticsChartEmpty message="No plantation records in the last 12 months" />
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Latest monitoring outcomes"
          subtitle="Most recent recorded status for each plantation"
          badge="Cohort Status"
        >
          <div className="h-64 flex items-center justify-center gap-8 flex-wrap">
            {data.plantation_records > 0 ? (
              <>
                <div className="w-48 h-48 shrink-0">
                  <SurvivalOutcomeChart
                    alive={outcomes.alive}
                    dead={outcomes.dead}
                    unmonitored={outcomes.unmonitored}
                    survivalRate={data.survival_rate}
                  />
                </div>
                <div className="space-y-3 min-w-[190px]">
                  <OutcomeLegend color="bg-green-600" label="Alive" value={outcomes.alive} total={totalOutcomes} />
                  <OutcomeLegend color="bg-red-500" label="Dead" value={outcomes.dead} total={totalOutcomes} />
                  <OutcomeLegend color="bg-slate-300" label="Not yet monitored" value={outcomes.unmonitored} total={totalOutcomes} />
                </div>
              </>
            ) : (
              <AnalyticsChartEmpty message="No plantation records available yet" />
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Plantation records by site"
          subtitle="Recorded trees at each registered site"
          badge="By Site"
        >
          <div className="h-64">
            {data.trees_by_site.length > 0 ? (
              <DashboardBarChart
                labels={data.trees_by_site.map(site => site.name)}
                data={data.trees_by_site.map(site => site.tree_count)}
                label="Plantation records"
                horizontal
                variant="teal"
              />
            ) : (
              <AnalyticsChartEmpty message="No restoration sites are registered" />
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Species distribution"
          subtitle="Plantation records grouped by mangrove species"
          badge="Species Mix"
        >
          <div className="h-64">
            {data.species_distribution.length > 0 ? (
              <DashboardBarChart
                labels={data.species_distribution.map(species => species.species_name)}
                data={data.species_distribution.map(species => species.count)}
                label="Plantation records"
                horizontal
                variant="blue"
              />
            ) : (
              <AnalyticsChartEmpty message="No species data is recorded yet" />
            )}
          </div>
        </ChartCard>
      </div>
    </section>
  )
}

function ChartCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string
  subtitle: string
  badge: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <p className="text-sm font-bold text-gray-900">{title}</p>
          <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>
        </div>
        <span className="inline-flex items-center rounded-full bg-gray-50 border border-gray-200/80 px-2.5 py-0.5 text-[10px] font-semibold text-gray-500 shrink-0">
          {badge}
        </span>
      </div>
      {children}
    </div>
  )
}

function OverviewMetric({
  icon: Icon,
  label,
  value,
  detail,
  color,
  background,
  accentBar,
  progress,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
  color: string
  background: string
  accentBar: string
  progress?: number | null
}) {
  return (
    <div className="relative overflow-hidden bg-white rounded-2xl border border-gray-100 shadow-sm p-4 min-w-0 hover:shadow-md transition-shadow">
      <div className={cn('absolute inset-x-0 top-0 h-1', accentBar)} />
      <div className="flex items-center justify-between gap-2 mt-1">
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide truncate">{label}</p>
        <div className={cn('inline-flex p-2 rounded-xl shrink-0', background)}>
          <Icon className={cn('w-4 h-4', color)} />
        </div>
      </div>
      <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-2 truncate">{value}</p>
      {progress != null && (
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
          <div
            className={cn('h-full rounded-full transition-all duration-700', accentBar)}
            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
          />
        </div>
      )}
      <p className="text-[11px] text-gray-400 mt-2 truncate">{detail}</p>
    </div>
  )
}

function OutcomeLegend({
  color,
  label,
  value,
  total,
}: {
  color: string
  label: string
  value: number
  total: number
}) {
  const pct = total > 0 ? Math.round((value / total) * 1000) / 10 : 0
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50/80 px-3 py-2 border border-gray-100">
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', color)} />
        <span className="text-xs font-medium text-gray-700 truncate">{label}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-bold text-gray-900 tabular-nums">{value.toLocaleString()}</span>
        <span className="text-[10px] font-semibold text-gray-400 tabular-nums w-10 text-right">{pct}%</span>
      </div>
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
