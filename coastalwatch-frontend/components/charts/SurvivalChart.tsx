'use client'

import {
  Chart as ChartJS, ArcElement, Tooltip, Legend,
} from 'chart.js'
import { Doughnut } from 'react-chartjs-2'
import type { SurvivalRateData } from '@/lib/types'

ChartJS.register(ArcElement, Tooltip, Legend)

interface Props {
  data: SurvivalRateData
}

const centerTextPlugin = {
  id: 'centerText',
  afterDraw(chart: any) {
    const { ctx, chartArea } = chart
    if (!chartArea) return
    const { width, height, left, top } = chartArea
    const rate = chart.data.datasets[0]?._survivalRate
    const cx = left + width / 2
    const cy = top + height / 2
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 22px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#0f172a'
    ctx.fillText(rate == null ? '—' : `${rate}%`, cx, cy - 6)
    ctx.font = '600 10px Inter, system-ui, sans-serif'
    ctx.fillStyle = '#64748b'
    ctx.fillText('SURVIVAL', cx, cy + 13)
    ctx.restore()
  },
}

export default function SurvivalChart({ data }: Props) {
  const chartData = {
    labels: ['Alive', 'Dead'],
    datasets: [{
      data: [data.alive_count, data.dead_count],
      backgroundColor: ['#16a34a', '#ef4444'],
      borderWidth: 3,
      borderColor: '#ffffff',
      hoverOffset: 6,
      _survivalRate: data.survival_rate,
    } as any],
  }

  return (
    <div className="relative h-full w-full">
      <Doughnut
        data={chartData}
        plugins={[centerTextPlugin]}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout: '70%',
          layout: { padding: 4 },
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                usePointStyle: true,
                pointStyle: 'circle',
                boxWidth: 8,
                padding: 16,
                font: { size: 12, weight: 500 },
                color: '#334155',
              },
            },
            tooltip: {
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#e2e8f0',
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: (ctx) => ` ${ctx.label}: ${Number(ctx.parsed).toLocaleString()} (${data.total > 0 ? Math.round((ctx.parsed / data.total) * 1000) / 10 : 0}%)`,
              },
            },
          },
        }}
      />
    </div>
  )
}
