'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface HeroPill {
  icon: LucideIcon
  label: string
}

interface PageHeroBannerProps {
  badge: string
  badgeIcon: LucideIcon
  title: string
  subtitle: string
  watermarkIcon: LucideIcon
  pills?: HeroPill[]
  actions?: ReactNode
}

export default function PageHeroBanner({
  badge,
  badgeIcon: BadgeIcon,
  title,
  subtitle,
  watermarkIcon: WatermarkIcon,
  pills,
  actions,
}: PageHeroBannerProps) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-green-800 p-5 text-white shadow-lg sm:p-7 animate-slide-up">
      <div className="pointer-events-none absolute -right-10 -top-16 -z-10 h-64 w-64 rounded-full bg-lime-300/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-4 right-10 sm:right-20 -z-10 opacity-10">
        <WatermarkIcon className="h-44 w-44 sm:h-52 sm:w-52" />
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-green-100">
            <BadgeIcon className="h-3.5 w-3.5" />
            {badge}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-green-100/90">
            {subtitle}
          </p>
          {pills && pills.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2.5 text-xs font-medium text-green-50 sm:text-sm">
              {pills.map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/10 px-3 py-1.5 backdrop-blur-sm"
                >
                  <Icon className="h-4 w-4 shrink-0 text-emerald-200" />
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </section>
  )
}
