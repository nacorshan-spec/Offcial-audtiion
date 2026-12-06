export const CATEGORY_LABELS = {
  vocal: 'Vocal',
  dance: 'Dance',
  rap: 'Rap',
  acting: 'Acting',
  modeling: 'Modeling',
  songwriting: 'Songwriting',
  production: 'Music Production',
  other: 'Other Talents'
}

export const STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  rejected: 'Rejected'
}

export const APPLICATION_STATES = ['submitted', 'under_review', 'shortlisted', 'accepted', 'rejected']

export function formatDate(value, options = {}) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options
  })
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

/** Days remaining, negative when the deadline has passed. */
export function daysLeft(deadline) {
  if (!deadline) return null
  const end = new Date(`${String(deadline).slice(0, 10)}T23:59:59`)
  if (Number.isNaN(end.getTime())) return null
  const diff = end.getTime() - Date.now()
  return Math.ceil(diff / 86_400_000)
}

export function deadlineLabel(audition) {
  const days = daysLeft(audition?.deadline)
  if (days === null) return 'Rolling'
  if (days < 0) return 'Closed'
  if (days === 0) return 'Closes today'
  if (days === 1) return '1 day left'
  if (days <= 30) return `${days} days left`
  return formatDate(audition.deadline)
}

export function categoryLabel(value) {
  return CATEGORY_LABELS[value] || value || 'Open Call'
}

export function statusLabel(value) {
  return STATUS_LABELS[value] || value || 'Submitted'
}

export function initials(name, email) {
  const source = String(name || email || '?').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export function toDateTimeLocal(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16)
}

export function slugPreview(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
