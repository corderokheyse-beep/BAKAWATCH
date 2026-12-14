'use client'

import {
  Chart as ChartJS, CategoryScale, LinearScale,
  BarElement, Tooltip, Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

type BarVariant = 'teal' | 'emerald' | 'blue'

const PALETTE: Record<BarVariant, { bg: string; hover: string }> = {
  teal: { bg: 'rgba(13, 148, 136, 0.88)', hover: 'rgba(13, 148, 136, 1)' },
  emerald: { bg: 'rgba(22, 163, 74, 0.88)', hover: 'rgba(21, 128, 61, 1)' },
  blue: { bg: 'rgba(37, 99, 235, 0.85)', hover: 'rgba(29, 78, 216, 1)' },
}

interface Props {
  labels: string[]
  data: number[]
  label?: string
  horizontal?: boolean
  variant?: BarVariant
  unitSuffix?: string
  showValueLabels?: boolean
}

const horizontalValueLabelPlugin = {
  id: 'horizontalBarValueLabel',
  afterDatasetsDraw(chart: any) {
    const { ctx } = chart
    const isHorizontal = chart.options?.indexAxis === 'y'
    const enabled = chart.data.datasets[0]?._showValueLabels
    const suffix = chart.data.datasets[0]?._unitSuffix ?? ''
    if (!isHorizontal || !enabled) return
    const meta = chart.getDatasetMeta(0)
    if (!meta?.data?.length) return
    ctx.save()
    ctx.font = '700 11px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#1e293b'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    meta.data.forEach((bar: any, idx: number) => {
      const val = chart.data.datasets[0]?.data?.[idx]
      if (val == null) return
      ctx.fillText(`${Number(val).toLocaleString()}${suffix}`, bar.x + 6, bar.y)
    })
    ctx.restore()
  },
}

export default function DashboardBarChart({
  labels,
  data,
  label = 'Count',
  horizontal = false,
  variant = 'emerald',
  unitSuffix = '',
  showValueLabels = true,
}: Props) {
  const colors = PALETTE[variant]
  const maxVal = Math.max(...data, 0)

  return (
    <Bar
      data={{
        labels,
        datasets: [{
          label,
          data,
          backgroundColor: colors.bg,
          hoverBackgroundColor: colors.hover,
          borderRadius: 6,
          borderSkipped: false,
          maxBarThickness: horizontal ? 22 : 36,
          _showValueLabels: showValueLabels,
          _unitSuffix: unitSuffix,
        } as any],
      }}
      plugins={[horizontalValueLabelPlugin]}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? 'y' : 'x',
        layout: horizontal && showValueLabels ? { padding: { right: 44 } } : undefined,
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
              label: ctx => `${label}: ${Number(ctx.raw).toLocaleString()}${unitSuffix}`,
            },
          },
        },
        scales: horizontal
          ? {
              x: {
                beginAtZero: true,
                suggestedMax: maxVal > 0 ? Math.ceil(maxVal * 1.15) : 10,
                grid: { color: '#eef2f1' },
                border: { display: false },
                ticks: {
                  font: { size: 11 },
                  color: '#64748b',
                  precision: 0,
                  callback: v => `${v}${unitSuffix}`,
                },
              },
              y: {
                grid: { display: false },
                border: { display: false },
                ticks: { font: { size: 11, weight: 500 }, color: '#334155' },
              },
            }
          : {
              x: {
                grid: { display: false },
                border: { display: false },
                ticks: { font: { size: 11 }, color: '#64748b' },
              },
              y: {
                beginAtZero: true,
                grid: { color: '#eef2f1' },
                border: { display: false },
                ticks: {
                  font: { size: 11 },
                  color: '#64748b',
                  precision: 0,
                  callback: v => `${v}${unitSuffix}`,
                },
              },
            },
      }}
    />
  )
}
