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

const latestCalloutPlugin = {
  id: 'latestGrowthCallout',
  afterDatasetsDraw(chart: any) {
    const { ctx, chartArea } = chart
    const meta = chart.getDatasetMeta(0)
    if (!meta?.data?.length || !chartArea) return
    const lastIdx = meta.data.length - 1
    const pt = meta.data[lastIdx]
    const rawVal = chart.data.datasets[0]?.data?.[lastIdx]
    if (!pt || rawVal == null) return

    const label = `${rawVal} cm`
    ctx.save()
    ctx.font = '700 11px Inter, system-ui, sans-serif'
    const textW = ctx.measureText(label).width
    const padX = 9
    const boxW = textW + padX * 2
    const boxH = 22
    const cx = Math.min(Math.max(pt.x, chartArea.left + boxW / 2 + 2), chartArea.right - boxW / 2 - 2)
    const boxX = cx - boxW / 2
    const boxY = Math.max(chartArea.top, pt.y - boxH - 10)

    // Rounded pill
    ctx.fillStyle = '#144d32'
    ctx.beginPath()
    ctx.roundRect(boxX, boxY, boxW, boxH, 7)
    ctx.fill()

    // Pointer triangle
    ctx.beginPath()
    ctx.moveTo(pt.x - 4, boxY + boxH)
    ctx.lineTo(pt.x + 4, boxY + boxH)
    ctx.lineTo(pt.x, boxY + boxH + 5)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, boxY + boxH / 2 + 0.5)
    ctx.restore()
  },
}

export default function GrowthTrendChart({ data }: Props) {
  const maxVal = Math.max(...data.map(d => d.avg_height ?? 0), 0)
  const chartData = {
    labels: data.map(d => formatMonthLabel(d.month)),
    datasets: [{
      label: 'Avg Height (cm)',
      data: data.map(d => d.avg_height),
      borderColor: '#16a34a',
      backgroundColor: (context: any) => {
        const { chart } = context
        const { ctx, chartArea } = chart
        if (!chartArea) return 'rgba(22, 163, 74, 0.14)'
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
        gradient.addColorStop(0, 'rgba(22, 163, 74, 0.25)')
        gradient.addColorStop(1, 'rgba(22, 163, 74, 0.02)')
        return gradient
      },
      borderWidth: 2.5,
      fill: true,
      tension: 0.35,
      pointBackgroundColor: '#16a34a',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      pointRadius: data.length <= 2 ? 6 : 4.5,
      pointHoverRadius: 7,
    }],
  }

  return (
    <div className="relative h-full w-full">
      <Line
        data={chartData}
        plugins={[latestCalloutPlugin]}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 28, right: 12 } },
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
              suggestedMax: maxVal > 0 ? Math.ceil(maxVal * 1.2) : 50,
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
