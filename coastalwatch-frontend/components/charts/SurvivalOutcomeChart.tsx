'use client'

import {
  ArcElement,
  Chart as ChartJS,
  Tooltip,
} from 'chart.js'
import { Doughnut } from 'react-chartjs-2'

ChartJS.register(ArcElement, Tooltip)

interface Props {
  alive: number
  dead: number
  unmonitored: number
  survivalRate?: number | null
}

const centerOutcomePlugin = {
  id: 'centerOutcomeText',
  afterDraw(chart: any) {
    const { ctx, chartArea } = chart
    if (!chartArea) return
    const { width, height, left, top } = chartArea
    const rate = chart.data.datasets[0]?._survivalLabel
    if (!rate) return
    const cx = left + width / 2
    const cy = top + height / 2
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 20px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#0f172a'
    ctx.fillText(rate, cx, cy - 6)
    ctx.font = '600 10px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#64748b'
    ctx.fillText('SURVIVAL', cx, cy + 12)
    ctx.restore()
  },
}

export default function SurvivalOutcomeChart({ alive, dead, unmonitored, survivalRate }: Props) {
  const total = alive + dead + unmonitored
  const computedRate = survivalRate != null
    ? `${survivalRate}%`
    : total > 0
      ? `${Math.round((alive / total) * 1000) / 10}%`
      : '—'

  return (
    <Doughnut
      data={{
        labels: ['Alive', 'Dead', 'Not yet monitored'],
        datasets: [{
          data: [alive, dead, unmonitored],
          backgroundColor: ['#16a34a', '#ef4444', '#cbd5e1'],
          borderColor: '#ffffff',
          borderWidth: 3,
          hoverOffset: 6,
          _survivalLabel: computedRate,
        } as any],
      }}
      plugins={[centerOutcomePlugin]}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 10,
            callbacks: {
              label: context => {
                const raw = Number(context.raw)
                const pct = total > 0 ? ((raw / total) * 100).toFixed(1) : '0.0'
                return `${context.label}: ${raw.toLocaleString()} (${pct}%)`
              },
            },
          },
        },
      }}
    />
  )
}
