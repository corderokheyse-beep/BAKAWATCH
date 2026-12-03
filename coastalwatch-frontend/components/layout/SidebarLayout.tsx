'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { cn } from '@/lib/utils'
import { getNavLinks, roleLabel } from '@/lib/nav-links'
import NotificationBell from '@/components/layout/NotificationBell'
import AnnouncementBanner from '@/components/ui/AnnouncementBanner'
import BakawatchLogo from '@/components/ui/BakawatchLogo'
import { LogOut, Menu, Shield, ChevronRight, X, Settings } from 'lucide-react'

interface SidebarLayoutProps {
  children: React.ReactNode
  title?: string
  subtitle?: string
}

const ROUTE_HEADERS: Array<{ prefix: string; title: string; subtitle: string }> = [
  { prefix: '/menro/dashboard',    title: 'MENRO Dashboard',          subtitle: 'Restoration overview, reports & events' },
  { prefix: '/field/dashboard',    title: 'Bantay Bakawan Dashboard', subtitle: 'Field monitoring, plantings & alerts' },
  { prefix: '/staff/dashboard',    title: 'Staff Dashboard',          subtitle: 'Operations & community coordination' },
  { prefix: '/denr/dashboard',     title: 'DENR Oversight',           subtitle: 'Mangrove compliance & analytics' },
  { prefix: '/evaluator/dashboard',title: 'Evaluator Dashboard',      subtitle: 'Scientific verification & survival metrics' },
  { prefix: '/volunteer/dashboard',title: 'Volunteer Dashboard',      subtitle: 'Events, reports & coastal impact' },
  { prefix: '/volunteer/joined-events', title: 'Joined Events',       subtitle: 'Your registered planting activities' },
  { prefix: '/volunteer/requests', title: 'My Event Requests',        subtitle: 'Track your submitted planting requests' },
  { prefix: '/dashboard',          title: 'Dashboard',                subtitle: 'Mangrove monitoring & activity overview' },
  { prefix: '/admin/users',        title: 'User Management',          subtitle: 'Manage platform accounts & roles' },
  { prefix: '/admin/backup',       title: 'Backup & Recovery',        subtitle: 'Database snapshots & system restore' },
  { prefix: '/admin/logs',         title: 'System Logs',              subtitle: 'Audit trail across user actions' },
  { prefix: '/admin/settings',     title: 'System Settings',          subtitle: 'Platform identity, timezone & security' },
  { prefix: '/admin/reports',      title: 'System Reports',           subtitle: 'Administrative summaries & exports' },
  { prefix: '/admin/threat-reports', title: 'Threat Reports',         subtitle: 'Review & resolve field threat cases' },
  { prefix: '/admin',              title: 'Super Admin Dashboard',    subtitle: 'System health, users & analytics' },
  { prefix: '/reports/mangrove',   title: 'Generate Report',          subtitle: 'Official MENRO & DENR documentation' },
  { prefix: '/reports/new',        title: 'Report Threat',            subtitle: 'Submit field observation & species photo' },
  { prefix: '/reports/',           title: 'Report Details',           subtitle: 'Threat timeline, species & monitoring updates' },
  { prefix: '/reports',            title: 'Reports',                  subtitle: 'Submitted mangrove & threat reports' },
  { prefix: '/monitoring/new',     title: 'Monitor Growth',           subtitle: 'Log survival & growth check-ins' },
  { prefix: '/monitoring',         title: 'Monitoring Records',       subtitle: 'Field survival & height tracking' },
  { prefix: '/plantation/new',     title: 'New Plantation Record',    subtitle: 'Log newly planted mangrove seedlings' },
  { prefix: '/plantation/',        title: 'Plantation Record',        subtitle: 'Planting details, location & monitoring' },
  { prefix: '/plantation',         title: 'Plantation Records',       subtitle: 'Manage & inspect planted mangrove cohorts' },
  { prefix: '/ecosystem/new',      title: 'Ecosystem Record',         subtitle: 'Log salinity, pH & tidal conditions' },
  { prefix: '/events/request',     title: 'Request Planting Event',   subtitle: 'Propose a community mangrove event' },
  { prefix: '/events',             title: 'Planting Events',          subtitle: 'Schedules, capacity & registrations' },
  { prefix: '/seedlings',          title: 'Seedling Inventory',       subtitle: 'Track nursery stock & dispatches' },
  { prefix: '/sites/new',          title: 'New Restoration Site',     subtitle: 'Register a coastal mangrove site' },
  { prefix: '/sites/',             title: 'Site Details',             subtitle: 'Site profile, species & field records' },
  { prefix: '/sites',              title: 'Restoration Sites',        subtitle: 'Gloria coastal mangrove sites' },
  { prefix: '/map',                title: 'Live Map',                 subtitle: 'Interactive coastal sites & threat pins' },
  { prefix: '/analytics',          title: 'Analytics',                subtitle: 'Survival rates, plantings & trends' },
  { prefix: '/articles',           title: 'Tips & Guides',            subtitle: 'Mangrove restoration & field guides' },
  { prefix: '/announcements',      title: 'Announcements',            subtitle: 'Official advisories & updates' },
  { prefix: '/projects',           title: 'Restoration Projects',     subtitle: 'Ongoing mangrove restoration initiatives' },
  { prefix: '/profile',            title: 'Profile & Settings',       subtitle: 'Personal details, contact number & password' },
]

function resolveHeaderMeta(pathname: string, title?: string, subtitle?: string) {
  const match = ROUTE_HEADERS.find(r => pathname === r.prefix || pathname.startsWith(r.prefix))
  return {
    title: title || match?.title || 'BAKAWATCH',
    subtitle: subtitle || match?.subtitle || 'MENRO Gloria · Mangrove Monitoring System',
  }
}

// ── Active-link resolver (shared by sidebar and bottom nav) ──────────────────
function useActiveHref(navLinks: ReturnType<typeof getNavLinks>): string | null {
  const pathname  = usePathname()
  const searchParams = useSearchParams()

  const matches = (href: string): boolean => {
    const [base, query] = href.split('?')
    if (pathname !== base && !pathname.startsWith(base + '/')) return false
    if (query) {
      const lp = new URLSearchParams(query)
      for (const [k, v] of lp.entries()) if (searchParams.get(k) !== v) return false
    } else if (searchParams.has('tab')) {
      return false
    }
    return true
  }

  let winner: string | null = null
  let winnerScore = -1
  for (const { href } of navLinks) {
    if (!matches(href)) continue
    const [base, query] = href.split('?')
    const score = (pathname === base ? 100000 : 0) + base.length * 2 + (query ? 1 : 0)
    if (score > winnerScore) { winnerScore = score; winner = href }
  }
  return winner
}

// ── Desktop / mobile-overlay sidebar nav links ───────────────────────────────
function NavLinks({
  navLinks,
  onClose,
}: {
  navLinks: ReturnType<typeof getNavLinks>
  onClose: () => void
}) {
  const activeHref = useActiveHref(navLinks)

  return (
    <nav className="space-y-0.5">
      {navLinks.map(({ href, label, icon: Icon }) => {
        const active = href === activeHref
        return (
          <Link
            key={href}
            href={href}
            onClick={onClose}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
              active
                ? 'bg-white text-[#1a4731] font-semibold shadow-sm'
                : 'text-white/80 hover:text-white hover:bg-white/15 hover:translate-x-0.5',
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
            {active && <ChevronRight className="w-3.5 h-3.5 ml-auto text-[#1a4731]/50" />}
          </Link>
        )
      })}
    </nav>
  )
}

// ── Mobile fixed bottom navigation bar ───────────────────────────────────────
function MobileBottomNav({ navLinks }: { navLinks: ReturnType<typeof getNavLinks> }) {
  const activeHref = useActiveHref(navLinks)
  // Show at most 5 items so each tab is comfortably tappable
  const visible = navLinks.slice(0, 5)

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#1a4731] border-t border-white/10 flex items-stretch"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Mobile navigation"
    >
      {visible.map(({ href, label, icon: Icon }) => {
        const active = href === activeHref
        // Report Threat center FAB — raised green button
        if (href === '/reports/new') {
          return (
            <Link
              key={href}
              href={href}
              className="flex-1 flex flex-col items-center justify-center relative -mt-4"
              aria-label="Report Threat"
            >
              <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center shadow-lg shadow-green-900/40 border-4 border-[#1a4731]">
                <Icon className="w-5 h-5 text-white" />
              </div>
              <span className={`text-[10px] font-semibold mt-0.5 ${active ? 'text-white' : 'text-white/50'}`}>
                {label}
              </span>
            </Link>
          )
        }

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-1 relative transition-all duration-150 rounded-xl',
              active ? 'text-white' : 'text-white/60 hover:text-white hover:bg-white/10',
            )}
          >
            {/* Top indicator pill when active */}
            {active && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-white rounded-full" />
            )}
            <div className={cn(
              'w-9 h-7 flex items-center justify-center rounded-xl transition-all duration-150',
              active ? 'bg-white/20' : '',
            )}>
              <Icon className={cn('w-5 h-5', active ? 'text-white' : 'text-white/50')} />
            </div>
            <span className={cn(
              'text-[10px] font-medium truncate max-w-[56px] text-center leading-none',
              active ? 'text-white font-semibold' : 'text-white/50',
            )}>
              {label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

// ── Sidebar content (shared between desktop & mobile overlay) ─────────────────
function SidebarContent({
  navLinks,
  user,
  onClose,
  onLogout,
}: {
  navLinks: ReturnType<typeof getNavLinks>
  user: ReturnType<typeof useAuth>['user']
  onClose: () => void
  onLogout: () => void
}) {
  const pathname = usePathname()
  const isProfileActive = pathname === '/profile' || pathname.startsWith('/profile/')

  return (
    <div className="flex flex-col h-full">
      {/* Nav links */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest px-2 mb-3">Navigation</p>
        <Suspense fallback={<div className="h-8" />}>
          <NavLinks navLinks={navLinks} onClose={onClose} />
        </Suspense>
      </div>

      {/* User / sign-out */}
      <div className="px-3 py-4 border-t border-white/10">
        {user ? (
          <>
            <Link
              href="/profile"
              onClick={onClose}
              className="flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-white/10 transition-colors mb-2"
            >
              <div className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center text-xs font-bold shrink-0">
                {user.name?.[0]?.toUpperCase() ?? '?'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                <p className="text-[10px] text-white/50 truncate">{roleLabel[user.role ?? ''] ?? user.role}</p>
              </div>
            </Link>
            <Link
              href="/profile"
              onClick={onClose}
              aria-current={isProfileActive ? 'page' : undefined}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all duration-150 mb-1',
                isProfileActive
                  ? 'bg-white text-[#1a4731] font-semibold shadow-sm'
                  : 'text-white/80 hover:text-white hover:bg-white/15 hover:translate-x-0.5',
              )}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Profile &amp; Settings</span>
              {isProfileActive && <ChevronRight className="w-3.5 h-3.5 ml-auto text-[#1a4731]/50" />}
            </Link>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white/75 hover:text-white hover:bg-white/15 hover:translate-x-0.5 transition-all duration-150"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </>
        ) : (
          <Link
            href="/login"
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white/70 hover:text-white hover:bg-white/10 transition-all duration-150"
          >
            <Shield className="w-4 h-4" />
            <span>Sign in</span>
          </Link>
        )}
      </div>
    </div>
  )
}

// ── Main layout ───────────────────────────────────────────────────────────────
export default function SidebarLayout({ children, title, subtitle }: SidebarLayoutProps) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const navLinks = getNavLinks(user?.role)
  const pathname = usePathname()
  const headerMeta = resolveHeaderMeta(pathname, title, subtitle)

  async function handleLogout() {
    await logout()
    router.push('/')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f3f7f4]">

      {/* ── Desktop sidebar ── */}
      <aside
        className="hidden md:flex flex-col w-56 shrink-0 bg-gradient-to-b from-[#163f2b] to-[#0f2d1e] shadow-xl overflow-hidden"
        aria-label="Main navigation"
      >
        <SidebarContent
          navLinks={navLinks}
          user={user}
          onClose={() => {}}
          onLogout={() => setConfirmLogoutOpen(true)}
        />
      </aside>

      {/* ── Mobile full-screen overlay sidebar (hamburger) ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          id="mobile-nav"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative flex flex-col w-64 bg-[#1a4731] h-full shadow-2xl"
            aria-label="Mobile navigation"
          >
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <BakawatchLogo size={28} />
                <span className="text-white font-black text-sm tracking-wide">BAKAWATCH</span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <SidebarContent
              navLinks={navLinks}
              user={user}
              onClose={() => setMobileOpen(false)}
              onLogout={() => { setMobileOpen(false); setConfirmLogoutOpen(true) }}
            />
          </aside>
        </div>
      )}

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Uniform Top Bar */}
        <header className="bg-gradient-to-r from-white via-white to-emerald-50/40 border-b border-emerald-950/[0.08] shadow-[0_1px_3px_rgba(6,78,59,0.05)] px-4 sm:px-6 h-16 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="md:hidden p-2 rounded-xl hover:bg-gray-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
            >
              <Menu className="w-5 h-5 text-gray-700" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-block w-1.5 h-5 rounded-full bg-gradient-to-b from-primary-500 to-forest-700" aria-hidden="true" />
                <h1 className="text-base font-bold text-gray-900 leading-tight truncate">{headerMeta.title}</h1>
              </div>
              <p className="text-xs text-gray-500 leading-tight truncate sm:pl-3.5">{headerMeta.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {user ? (
              <>
                <NotificationBell />
                <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-gradient-to-b from-primary-50 to-emerald-100/70 text-primary-800 border border-primary-200/80 shadow-sm">
                  {roleLabel[user.role ?? ''] ?? user.role}
                </span>
                <div className="icon-3d w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-forest-700 text-white flex items-center justify-center text-xs font-bold">
                  <span className="relative z-10">{user.name?.[0]?.toUpperCase() ?? '?'}</span>
                </div>
              </>
            ) : (
              <Link
                href="/login"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 px-3 py-1.5 rounded-lg border border-primary-200 hover:bg-primary-50 transition-colors"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        {/* Page content — pb-16 on mobile so content clears the bottom nav bar */}
        <main id="main-content" className="flex-1 overflow-y-auto pb-16 md:pb-0" tabIndex={-1}>
          <AnnouncementBanner />
          {children}
        </main>
      </div>

      {/* ── Mobile fixed bottom navigation bar ── */}
      <Suspense fallback={null}>
        <MobileBottomNav navLinks={navLinks} />
      </Suspense>

      {/* ── Logout Confirmation Modal ── */}
      {confirmLogoutOpen && (
        <div
          className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmLogoutOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-sm p-6 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900">Sign out of BAKAWATCH?</h2>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  You will be signed out of your account and returned to the home page.
                </p>
              </div>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(false)}
                className="btn-secondary flex-1 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => { setConfirmLogoutOpen(false); void handleLogout() }}
                className="btn-primary flex-1 text-sm"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
