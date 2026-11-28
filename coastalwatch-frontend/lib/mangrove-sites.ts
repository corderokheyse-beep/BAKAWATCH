import type { RestorationSite, SiteType } from '@/lib/types'

export const SITE_TYPE_OPTIONS: {
  value: SiteType
  label: string
}[] = [
  { value: 'protected_area', label: 'Mangrove Protected Area' },
  { value: 'planting_site', label: 'Mangrove Planting Site' },
  { value: 'identified_mangrove_area', label: 'Identified Mangrove Area' },
]

export const SITE_TYPE_CONFIG: Record<SiteType, {
  label: string
  marker: string
  ringColor: string
  ringPattern: string
  badgeBg: string
  badgeText: string
  border: string
}> = {
  protected_area: {
    label: 'Mangrove Protected Area',
    marker: '🛡️',
    ringColor: '#7c3aed',
    ringPattern: '5 3',
    badgeBg: '#ede9fe',
    badgeText: '#5b21b6',
    border: '#c4b5fd',
  },
  planting_site: {
    label: 'Mangrove Planting Site',
    marker: '🌱',
    ringColor: '#16a34a',
    ringPattern: '',
    badgeBg: '#dcfce7',
    badgeText: '#15803d',
    border: '#86efac',
  },
  identified_mangrove_area: {
    label: 'Identified Mangrove Area',
    marker: '🌳',
    ringColor: '#0891b2',
    ringPattern: '2 3',
    badgeBg: '#cffafe',
    badgeText: '#0e7490',
    border: '#67e8f9',
  },
}

export const DISPLAYED_MANGROVE_SITES: {
  barangay: string
  name: string
  site_type: SiteType
}[] = [
  { barangay: 'Balete', name: 'Brgy. Balete Mangrove Protected Area', site_type: 'protected_area' },
  { barangay: 'Sta. Theresa', name: 'Brgy. Sta. Theresa Mangrove Protected Area', site_type: 'protected_area' },
  { barangay: 'Tambong', name: 'Brgy. Tambong Mangrove Planting Site', site_type: 'planting_site' },
  { barangay: 'Agsalin', name: 'Brgy. Agsalin Mangrove Planting Site', site_type: 'planting_site' },
  { barangay: 'Maragooc', name: 'Brgy. Maragooc Identified Mangrove Area', site_type: 'identified_mangrove_area' },
  { barangay: 'Guimbonan', name: 'Brgy. Guimbonan Identified Mangrove Area', site_type: 'identified_mangrove_area' },
]

export function getDisplayedMangroveSites(sites: RestorationSite[]): RestorationSite[] {
  return DISPLAYED_MANGROVE_SITES.flatMap((displaySite) => {
    const match = sites.find(site =>
      site.barangay?.trim().toLowerCase() === displaySite.barangay.toLowerCase()
    ) ?? sites.find(site => site.name === displaySite.name)

    return match
      ? [{ ...match, name: displaySite.name, barangay: displaySite.barangay, site_type: displaySite.site_type }]
      : []
  })
}
