'use client'

import {
  Chart as ChartJS, CategoryScale, LinearScale,
  PointElement, LineElement, Title, Tooltip, Legend, Filler,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import type { GrowthTrendPoint } from '@/lib/types'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

interface Props {
  data: GrowthTrendPoint[]
}

function formatMonthLabel(ym: string): string {
  const parsed = new Date(`${ym}-01T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return ym
  return parsed.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

export default function GrowthTrendChart({ data }: Props) {
  const maxVal = Math.max(...data.map(d => d.avg_height ?? 0), 0)
  const chartData = {
    labels: data.map(d => formatMonthLabel(d.month)),
    datasets: [{
      label: 'Avg Height (cm)',
      data: data.map(d => d.avg_height),
      borderColor: '#0d9488',
      backgroundColor: 'rgba(13, 148, 136, 0.14)',
      borderWidth: 2.5,
      fill: true,
      tension: 0.35,
      pointBackgroundColor: '#0d9488',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      pointRadius: data.length <= 2 ? 6 : 4,
      pointHoverRadius: 7,
    }],
  }

  return (
    <div className="relative h-full w-full">
      <Line
        data={chartData}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 8, right: 8 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              mode: 'index',
              intersect: false,
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#e2e8f0',
              padding: 10,
              cornerRadius: 10,
              displayColors: false,
              callbacks: {
                label: ctx => `Avg. Height: ${ctx.parsed.y} cm`,
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              suggestedMax: maxVal > 0 ? Math.ceil(maxVal * 1.15) : 50,
              title: { display: true, text: 'Height (cm)', font: { size: 11 }, color: '#64748b' },
              ticks: { font: { size: 11 }, color: '#64748b' },
              grid: { color: '#eef2f1' },
              border: { display: false },
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { font: { size: 11 }, color: '#475569' },
            },
          },
        }}
      />
    </div>
  )
}
