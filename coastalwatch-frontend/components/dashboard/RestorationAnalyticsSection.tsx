'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Activity as ActivityIcon, ArrowRight, BarChart2, CheckCircle, MapPin, PieChart, Sprout, TreePine } from 'lucide-react'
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase tracking-widest">
            <ActivityIcon className="w-3 h-3" /> Restoration Analytics
          </span>
          <h3 className="text-xl font-bold text-gray-900 mt-1.5">Overall mangrove health</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            Aggregated across all registered, non-deleted sites. Tree counts come from plantation records;
            survival uses the latest monitoring record for each cohort.
          </p>
        </div>
        <Link
          href="/analytics"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#165336] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#12422b] transition-colors shrink-0"
        >
          View site analytics <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Reference-inspired KPI row with circular soft-green icon badges on the left */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <OverviewMetric
          icon={MapPin}
          label="Restoration sites"
          value={data.total_sites.toLocaleString()}
          detail="Registered"
        />
        <OverviewMetric
          icon={TreePine}
          label="Plantation records"
          value={data.plantation_records.toLocaleString()}
          detail="Trees logged"
        />
        <OverviewMetric
          icon={Sprout}
          label="Recorded planted area"
          value={`${(data.protected_area_ha ?? data.planted_hectares).toLocaleString(undefined, { maximumFractionDigits: 1 })} ha`}
          detail="Protected area"
        />
        <OverviewMetric
          icon={ActivityIcon}
          label="Overall survival"
          value={data.survival_rate == null ? '—' : `${data.survival_rate}%`}
          detail="Healthy"
        />
        <OverviewMetric
          icon={CheckCircle}
          label="Monitoring coverage"
          value={data.monitoring_coverage == null ? '—' : `${data.monitoring_coverage}%`}
          detail={`${data.monitored_records.toLocaleString()} monitored`}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          icon={ActivityIcon}
          title="Planting activity"
          subtitle="Plantation records by month · last 12 months"
          actionHref="/analytics"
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
          icon={PieChart}
          title="Latest monitoring outcomes"
          subtitle="Most recent recorded status for each plantation"
          actionHref="/analytics"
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
                <div className="space-y-2.5 min-w-[200px]">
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
          icon={BarChart2}
          title="Plantation records by site"
          subtitle="Recorded trees at each registered site"
          actionHref="/analytics"
        >
          <div className="h-64">
            {data.trees_by_site.length > 0 ? (
              <DashboardBarChart
                labels={data.trees_by_site.map(site => site.name)}
                data={data.trees_by_site.map(site => site.tree_count)}
                label="Plantation records"
                horizontal
                variant="emerald"
              />
            ) : (
              <AnalyticsChartEmpty message="No restoration sites are registered" />
            )}
          </div>
        </ChartCard>

        <ChartCard
          icon={Sprout}
          title="Species distribution"
          subtitle="Plantation records grouped by mangrove species"
          actionHref="/analytics"
        >
          <div className="h-64">
            {data.species_distribution.length > 0 ? (
              <DashboardBarChart
                labels={data.species_distribution.map(species => species.species_name)}
                data={data.species_distribution.map(species => species.count)}
                label="Plantation records"
                horizontal
                variant="teal"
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
  icon: Icon,
  title,
  subtitle,
  actionHref,
  children,
}: {
  icon: LucideIcon
  title: string
  subtitle: string
  actionHref?: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-emerald-100/80 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#144d32] to-[#1c6442] px-4 py-3 text-white">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="w-4 h-4 text-emerald-200 shrink-0" />
          <p className="text-sm font-bold truncate">{title}</p>
        </div>
        {actionHref && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
          >
            View Details <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>
      <div className="p-5">
        <p className="text-xs text-gray-400 mb-3">{subtitle}</p>
        {children}
      </div>
    </div>
  )
}

function OverviewMetric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-white via-white to-emerald-50/40 rounded-2xl border border-emerald-100/90 shadow-sm p-4 min-w-0 hover:shadow-md transition-shadow">
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-full bg-emerald-100/80 border border-emerald-200/70 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-[#165336]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-gray-500 truncate">{label}</p>
          <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums leading-tight">{value}</p>
            <span className="text-[11px] font-semibold text-emerald-700 truncate">{detail}</span>
          </div>
        </div>
      </div>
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
    <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50/40 px-3 py-2 border border-emerald-100/70">
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', color)} />
        <span className="text-xs font-medium text-gray-700 truncate">{label}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-bold text-gray-900 tabular-nums">{value.toLocaleString()}</span>
        <span className="text-[10px] font-semibold text-emerald-700 tabular-nums w-10 text-right">{pct}%</span>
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
