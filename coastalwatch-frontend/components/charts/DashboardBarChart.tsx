'use client'

import {
  Chart as ChartJS, CategoryScale, LinearScale,
  BarElement, Tooltip, Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

type BarVariant = 'teal' | 'emerald' | 'blue'

const PALETTE: Record<BarVariant, { bg: string; hover: string }> = {
  teal: { bg: 'rgba(13, 148, 136, 0.85)', hover: 'rgba(13, 148, 136, 1)' },
  emerald: { bg: 'rgba(22, 163, 74, 0.85)', hover: 'rgba(21, 128, 61, 1)' },
  blue: { bg: 'rgba(37, 99, 235, 0.82)', hover: 'rgba(29, 78, 216, 1)' },
}

interface Props {
  labels: string[]
  data: number[]
  label?: string
  horizontal?: boolean
  variant?: BarVariant
  unitSuffix?: string
}

export default function DashboardBarChart({
  labels,
  data,
  label = 'Count',
  horizontal = false,
  variant = 'teal',
  unitSuffix = '',
}: Props) {
  const colors = PALETTE[variant]

  return (
    <Bar
      data={{
        labels,
        datasets: [{
          label,
          data,
          backgroundColor: colors.bg,
          hoverBackgroundColor: colors.hover,
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: horizontal ? 24 : 38,
        }],
      }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? 'y' : 'x',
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
