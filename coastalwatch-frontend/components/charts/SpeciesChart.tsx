'use client'

import {
  Chart as ChartJS, CategoryScale, LinearScale,
  BarElement, Title, Tooltip, Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import type { SpeciesDistributionItem } from '@/lib/types'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend)

interface Props {
  data: SpeciesDistributionItem[]
}

const barValueLabelPlugin = {
  id: 'speciesBarValueLabel',
  afterDatasetsDraw(chart: any) {
    const { ctx } = chart
    const meta = chart.getDatasetMeta(0)
    const percentages: number[] = chart.data.datasets[0]?._percentages ?? []
    if (!meta?.data?.length) return
    ctx.save()
    ctx.font = '700 11px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#1e293b'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    meta.data.forEach((bar: any, idx: number) => {
      const pct = percentages[idx]
      if (pct == null) return
      ctx.fillText(`${pct}%`, bar.x + 6, bar.y)
    })
    ctx.restore()
  },
}

export default function SpeciesChart({ data }: Props) {
  const sorted = [...data].sort((a, b) => b.count - a.count).slice(0, 7)
  const maxPct = Math.max(...sorted.map(d => Number(d.percentage ?? 0)), 10)
  const chartData = {
    labels: sorted.map(d => d.species_name),
    datasets: [{
      label: 'Share (%)',
      data: sorted.map(d => Number(d.percentage ?? 0)),
      backgroundColor: sorted.map((_, idx) =>
        idx < 3 ? '#16a34a' : idx < 5 ? '#22c55e' : '#4ade80'
      ),
      hoverBackgroundColor: '#15803d',
      borderRadius: 6,
      borderSkipped: false,
      maxBarThickness: 22,
      _percentages: sorted.map(d => Number(d.percentage ?? 0)),
    } as any],
  }

  return (
    <div className="relative h-full w-full">
      <Bar
        data={chartData}
        plugins={[barValueLabelPlugin]}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: 'y',
          layout: { padding: { top: 4, right: 42 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#e2e8f0',
              padding: 10,
              cornerRadius: 10,
              displayColors: false,
              callbacks: {
                label: (ctx) => {
                  const item = sorted[ctx.dataIndex]
                  return `${item?.count?.toLocaleString() ?? 0} trees (${item?.percentage ?? 0}%)`
                },
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              suggestedMax: Math.min(100, Math.ceil((maxPct + 8) / 10) * 10),
              ticks: {
                font: { size: 11 },
                color: '#64748b',
                callback: v => `${v}%`,
              },
              grid: { color: '#eef2f1' },
              border: { display: false },
            },
            y: {
              grid: { display: false },
              border: { display: false },
              ticks: { font: { size: 11, style: 'italic' }, color: '#334155' },
            },
          },
        }}
      />
    </div>
  )
}
