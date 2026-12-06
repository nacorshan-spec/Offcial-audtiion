/**
 * Pure domain helpers — no I/O, so they can be unit tested directly.
 */

export const CATEGORIES = [
  { value: 'vocal', label: 'Vocal' },
  { value: 'dance', label: 'Dance' },
  { value: 'rap', label: 'Rap' },
  { value: 'acting', label: 'Acting' },
  { value: 'modeling', label: 'Modeling' },
  { value: 'songwriting', label: 'Songwriting' },
  { value: 'production', label: 'Music Production' },
  { value: 'other', label: 'Other Talents' }
]

export const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'accepted', 'rejected']

export const STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  rejected: 'Rejected'
}

export function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Today in UTC as YYYY-MM-DD, matching how `date` columns are stored. */
export function todayISO(now = new Date()) {
  return now.toISOString().slice(0, 10)
}

/**
 * open      — published, opened, deadline not passed
 * upcoming  — published but the opening date is still in the future
 * expired   — published, deadline has passed (identified automatically)
 * draft     — not published yet
 */
export function auditionState(audition, now = new Date()) {
  if (!audition) return 'draft'
  if (audition.status && audition.status !== 'published') return 'draft'
  const today = todayISO(now)
  if (audition.opens_at && String(audition.opens_at).slice(0, 10) > today) return 'upcoming'
  if (audition.deadline && String(audition.deadline).slice(0, 10) < today) return 'expired'
  return 'open'
}

export function isExpired(audition, now = new Date()) {
  return auditionState(audition, now) === 'expired'
}

export function withState(audition, now = new Date()) {
  if (!audition) return null
  return { ...audition, state: auditionState(audition, now) }
}

export function cleanFilters(query = {}) {
  const oneOf = (value, allowed, fallback = 'all') => {
    const clean = String(value || '').trim().toLowerCase()
    return allowed.includes(clean) ? clean : fallback
  }
  return {
    q: String(query.q || '').trim().slice(0, 120),
    category: oneOf(query.category, CATEGORIES.map((c) => c.value)),
    country: String(query.country || '').trim().slice(0, 80),
    agency: String(query.agency || '').trim().slice(0, 80),
    status: oneOf(query.status, ['all', 'open', 'upcoming', 'expired']),
    sort: oneOf(query.sort, ['newest', 'deadline', 'title'], 'newest')
  }
}

/** Applies the same filters in memory (used for cached public reads). */
export function applyFilters(rows, filters, now = new Date()) {
  const list = (rows || []).map((row) => withState(row, now))
  const q = filters.q.toLowerCase()
  return list.filter((row) => {
    if (filters.category !== 'all' && row.category !== filters.category) return false
    if (filters.country && String(row.country || '').toLowerCase() !== filters.country.toLowerCase())
      return false
    if (filters.agency && String(row.agency_name || row.agency_id || '').toLowerCase() !== filters.agency.toLowerCase())
      return false
    if (filters.status !== 'all' && row.state !== filters.status) return false
    if (q) {
      const haystack = [row.title, row.agency_name, row.description, row.category, row.country, row.city]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}

export function sortAuditions(rows, sort = 'newest') {
  const list = [...rows]
  if (sort === 'deadline') {
    return list.sort((a, b) => String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')))
  }
  if (sort === 'title') return list.sort((a, b) => String(a.title).localeCompare(String(b.title)))
  return list.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateApplication(input = {}) {
  const errors = {}
  const value = {}
  const text = (key, max = 4000) => String(input[key] ?? '').trim().slice(0, max)

  value.full_name = text('full_name', 120)
  if (value.full_name.length < 2) errors.full_name = 'Enter your full legal name.'

  value.email = text('email', 160).toLowerCase()
  if (!EMAIL_RE.test(value.email)) errors.email = 'Enter a valid email address.'

  value.phone = text('phone', 40)
  if (value.phone.replace(/[^\d]/g, '').length < 6) errors.phone = 'Enter a reachable phone number.'

  value.date_of_birth = text('date_of_birth', 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date_of_birth)) {
    errors.date_of_birth = 'Enter your date of birth.'
  } else {
    const born = new Date(`${value.date_of_birth}T00:00:00Z`)
    const age = (Date.now() - born.getTime()) / (365.25 * 24 * 3600 * 1000)
    if (Number.isNaN(age) || age < 5 || age > 90) errors.date_of_birth = 'Check your date of birth.'
  }

  value.nationality = text('nationality', 80)
  if (!value.nationality) errors.nationality = 'Enter your nationality.'

  value.country = text('country', 80)
  if (!value.country) errors.country = 'Enter your country of residence.'

  value.city = text('city', 80)
  value.gender = text('gender', 40)
  value.category = text('category', 40)
  if (value.category && !CATEGORIES.some((c) => c.value === value.category)) {
    errors.category = 'Choose a valid category.'
  }

  value.introduction = text('introduction', 2000)
  if (value.introduction.length < 30) {
    errors.introduction = 'Write at least 30 characters about yourself.'
  }

  value.experience = text('experience', 2000)

  const consent = input.consent === true || input.consent === 'true' || input.consent === 'on'
  if (!consent) errors.consent = 'Confirm that the information you provided is accurate.'

  return { ok: Object.keys(errors).length === 0, errors, value }
}

export function validatePassword(password) {
  const value = String(password || '')
  if (value.length < 8) return 'Use at least 8 characters.'
  if (!/[a-zA-Z]/.test(value) || !/[0-9]/.test(value)) return 'Include both letters and numbers.'
  return ''
}

export function fileExtension(name, fallback = 'bin') {
  const match = /\.([a-z0-9]{1,8})$/i.exec(String(name || ''))
  return match ? match[1].toLowerCase() : fallback
}

export function humanFileSize(bytes) {
  const size = Number(bytes || 0)
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
