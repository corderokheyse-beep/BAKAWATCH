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
}

export default function SurvivalOutcomeChart({ alive, dead, unmonitored }: Props) {
  return (
    <Doughnut
      data={{
        labels: ['Alive', 'Dead', 'Not yet monitored'],
        datasets: [{
          data: [alive, dead, unmonitored],
          backgroundColor: ['#16a34a', '#ef4444', '#d1d5db'],
          borderColor: '#ffffff',
          borderWidth: 3,
          hoverOffset: 5,
        }],
      }}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: context => `${context.label}: ${Number(context.raw).toLocaleString()}`,
            },
          },
        },
      }}
    />
  )
}
