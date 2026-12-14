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

const BAR_COLORS = [
  'rgba(16, 185, 129, 0.88)',
  'rgba(13, 148, 136, 0.88)',
  'rgba(22, 163, 74, 0.85)',
  'rgba(5, 150, 105, 0.85)',
  'rgba(20, 184, 166, 0.85)',
  'rgba(52, 211, 153, 0.88)',
  'rgba(45, 212, 191, 0.85)',
]

export default function SpeciesChart({ data }: Props) {
  const sorted = [...data].sort((a, b) => b.count - a.count).slice(0, 8)
  const chartData = {
    labels: sorted.map(d => d.species_name),
    datasets: [{
      label: 'Count',
      data: sorted.map(d => d.count),
      backgroundColor: sorted.map((_, idx) => BAR_COLORS[idx % BAR_COLORS.length]),
      borderRadius: 6,
      borderSkipped: false,
      maxBarThickness: 22,
    }],
  }

  return (
    <div className="relative h-full w-full">
      <Bar
        data={chartData}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: 'y',
          layout: { padding: { top: 4, right: 8 } },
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
                afterLabel: (ctx) => {
                  const item = sorted[ctx.dataIndex]
                  return `${item?.percentage ?? 0}% of total`
                },
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              ticks: { precision: 0, font: { size: 11 }, color: '#64748b' },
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
