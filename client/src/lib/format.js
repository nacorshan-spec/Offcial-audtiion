export const MANILA = 'Asia/Manila'

const dateFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA,
  year: 'numeric',
  month: 'short',
  day: '2-digit'
})

const longDateFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA,
  year: 'numeric',
  month: 'long',
  day: 'numeric'
})

const dateTimeFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA,
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
})

export function formatDate(value, style = 'short') {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (style === 'long') return longDateFmt.format(date)
  if (style === 'datetime') return dateTimeFmt.format(date)
  return dateFmt.format(date)
}

/** YYYY-MM-DD for compact list rows. */
export function formatDayMonth(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
  const [year, month, day] = parts.split('-')
  return { year, month, day }
}

/** Asia/Manila wall clock for <input type="datetime-local">. */
export function isoToManilaInput(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return shifted.toISOString().slice(0, 16)
}

/** Manila wall clock -> UTC ISO. Manila is a fixed UTC+8 offset (no DST). */
export function manilaInputToIso(local) {
  if (!local) return null
  const value = String(local).trim()
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(value)) {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  const withSeconds = value.length === 16 ? `${value}:00` : value
  const parsed = new Date(`${withSeconds}+08:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function relativeTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  const minutes = Math.round(diff / 60000)
  if (Math.abs(minutes) < 60) return minutes <= 0 ? 'just now' : `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return `${hours} hr${Math.abs(hours) === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return `${days} day${Math.abs(days) === 1 ? '' : 's'} ago`
  return formatDate(value)
}

const BUCKETS = new Set([
  'official-brand-assets',
  'artist-profiles',
  'artist-galleries',
  'group-profiles',
  'group-galleries',
  'album-artworks',
  'release-media',
  'announcement-images',
  'news-images',
  'event-posters',
  'merchandise-images',
  'user-avatars'
])

/**
 * Content records store compact Supabase Storage references ("bucket/path"),
 * so the same file always resolves to the project's public object URL.
 */
export function mediaUrl(ref, supabaseUrl) {
  if (!ref) return null
  const value = String(ref).trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value)) return value
  const [bucket, ...rest] = value.split('/')
  if (!BUCKETS.has(bucket) || rest.length === 0) return null
  if (!supabaseUrl) return null
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${bucket}/${rest.join('/')}`
}

export function categoryLabel(category) {
  const map = {
    announcement: 'Announcement',
    'artist-update': 'Artist Update',
    'group-update': 'Group Update',
    'music-release': 'Music Release',
    event: 'Event',
    merchandise: 'Merchandise',
    notice: 'Official Notice',
    news: 'News',
    release: 'Release'
  }
  return map[category] || (category ? String(category).replace(/-/g, ' ') : 'Update')
}

export function statusLabel(status) {
  const map = {
    draft: 'Draft',
    scheduled: 'Scheduled',
    published: 'Published',
    archived: 'Archived',
    available: 'Available',
    preorder: 'Pre-order',
    'sold-out': 'Sold out',
    'coming-soon': 'Coming soon',
    upcoming: 'Upcoming',
    ongoing: 'Ongoing',
    completed: 'Completed',
    cancelled: 'Cancelled',
    active: 'Active',
    inactive: 'Inactive',
    trainee: 'Trainee',
    former: 'Former',
    disbanded: 'Disbanded'
  }
  return map[status] || status || ''
}

export function truncate(value, length = 180) {
  if (!value) return ''
  const text = String(value).replace(/\s+/g, ' ').trim()
  if (text.length <= length) return text
  return `${text.slice(0, length).trimEnd()}…`
}

export function sortByDate(list, field = 'published_at') {
  return [...(list || [])].sort((a, b) => {
    const left = new Date(a?.[field] || 0).getTime()
    const right = new Date(b?.[field] || 0).getTime()
    return right - left
  })
}
