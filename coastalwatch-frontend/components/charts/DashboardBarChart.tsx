'use client'

import {
  Chart as ChartJS, CategoryScale, LinearScale,
  BarElement, Tooltip, Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

interface Props {
  labels: string[]
  data: number[]
  label?: string
  horizontal?: boolean
}

// Teal gradient-style bars, rounded tops — matches the Summary Reports mock.
export default function DashboardBarChart({ labels, data, label = 'Count', horizontal = false }: Props) {
  return (
    <Bar
      data={{
        labels,
        datasets: [{
          label,
          data,
          backgroundColor: 'rgba(13,148,136,0.85)',
          hoverBackgroundColor: 'rgba(13,148,136,1)',
          borderRadius: 6,
          maxBarThickness: 44,
        }],
      }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? 'y' : 'x',
        plugins: { legend: { display: false } },
        scales: horizontal
          ? {
              x: {
                beginAtZero: true,
                grid: { color: '#f1f5f4' },
                border: { display: false },
                ticks: { font: { size: 10 }, color: '#9ca3af', precision: 0 },
              },
              y: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#6b7280' } },
            }
          : {
              x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#9ca3af' } },
              y: {
                beginAtZero: true,
                grid: { color: '#f1f5f4' },
                border: { display: false },
                ticks: { font: { size: 10 }, color: '#9ca3af', precision: 0 },
              },
            },
      }}
    />
  )
}
