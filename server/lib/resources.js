/**
 * Declarative resource definitions shared by the admin API.
 * One whitelist per table: no request body can ever write a column
 * that is not listed here.
 */

export function slugify(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

const ORDER_NEWEST = [{ column: 'created_at', ascending: false }]

export const RESOURCES = {
  artists: {
    table: 'artists',
    label: 'Artist',
    fields: ['name', 'slug', 'bio', 'profile_image_path', 'group_id', 'debut_date', 'position', 'socials', 'gallery', 'status', 'is_published', 'sort_order'],
    required: ['name'],
    slugFrom: 'name',
    buckets: ['artist-profiles', 'artist-galleries'],
    order: [{ column: 'sort_order', ascending: true }, ...ORDER_NEWEST]
  },
  groups: {
    table: 'groups',
    label: 'Group',
    fields: ['name', 'slug', 'profile', 'logo_path', 'debut_date', 'debut_info', 'socials', 'gallery', 'status', 'is_published', 'sort_order'],
    required: ['name'],
    slugFrom: 'name',
    buckets: ['group-profiles', 'group-galleries'],
    order: [{ column: 'sort_order', ascending: true }, ...ORDER_NEWEST]
  },
  memberships: {
    table: 'artist_memberships',
    label: 'Membership',
    fields: ['artist_id', 'group_id', 'position', 'joined_at', 'left_at', 'is_current'],
    required: ['artist_id', 'group_id'],
    buckets: [],
    order: ORDER_NEWEST
  },
  discography: {
    table: 'discography',
    label: 'Discography entry',
    fields: ['title', 'slug', 'artist_id', 'group_id', 'release_type', 'release_date', 'cover_path', 'description', 'is_published'],
    required: ['title'],
    slugFrom: 'title',
    buckets: ['album-artworks'],
    order: [{ column: 'release_date', ascending: false }, ...ORDER_NEWEST]
  },
  releases: {
    table: 'releases',
    label: 'Release',
    fields: ['title', 'slug', 'discography_id', 'artist_id', 'group_id', 'cover_path', 'release_date', 'description', 'platform_links', 'tracklist', 'is_published'],
    required: ['title'],
    slugFrom: 'title',
    buckets: ['album-artworks', 'release-media'],
    order: [{ column: 'release_date', ascending: false }, ...ORDER_NEWEST]
  },
  events: {
    table: 'events',
    label: 'Event',
    fields: ['title', 'slug', 'description', 'starts_at', 'ends_at', 'location', 'poster_path', 'status', 'is_published'],
    required: ['title', 'starts_at'],
    slugFrom: 'title',
    buckets: ['event-posters'],
    order: [{ column: 'starts_at', ascending: false }]
  },
  announcements: {
    table: 'announcements',
    label: 'Announcement',
    fields: ['title', 'slug', 'category', 'excerpt', 'content', 'poster_path', 'images', 'status', 'published_at', 'scheduled_for', 'show_on_official', 'is_pinned', 'author_email'],
    required: ['title'],
    slugFrom: 'title',
    buckets: ['announcement-images'],
    statusAware: true,
    order: ORDER_NEWEST
  },
  news: {
    table: 'news_articles',
    label: 'News article',
    fields: ['title', 'slug', 'category', 'excerpt', 'content', 'hero_image_path', 'status', 'published_at', 'scheduled_for', 'show_on_official', 'author_email'],
    required: ['title'],
    slugFrom: 'title',
    buckets: ['news-images'],
    statusAware: true,
    order: ORDER_NEWEST
  },
  merchandise: {
    table: 'merchandise',
    label: 'Merchandise',
    fields: ['name', 'slug', 'description', 'price', 'currency', 'image_path', 'gallery', 'status', 'external_url', 'is_published', 'sort_order'],
    required: ['name'],
    slugFrom: 'name',
    buckets: ['merchandise-images'],
    order: [{ column: 'sort_order', ascending: true }, ...ORDER_NEWEST]
  },
  social: {
    table: 'social_links',
    label: 'Social link',
    fields: ['site', 'platform', 'label', 'url', 'sort_order', 'is_visible'],
    required: ['platform', 'url'],
    buckets: [],
    order: [{ column: 'sort_order', ascending: true }]
  },
  navigation: {
    table: 'navigation_items',
    label: 'Navigation item',
    fields: ['site', 'label', 'href', 'sort_order', 'is_visible'],
    required: ['label', 'href'],
    buckets: [],
    order: [{ column: 'sort_order', ascending: true }]
  },
  notifications: {
    table: 'notifications',
    label: 'Notification',
    fields: ['title', 'body', 'level', 'target_email', 'is_read'],
    required: ['title'],
    buckets: [],
    order: ORDER_NEWEST
  }
}

/** Columns that may hold a storage path, used to protect in-use files. */
export const ASSET_REFERENCES = [
  { table: 'artists', columns: ['profile_image_path'], listColumns: ['gallery'] },
  { table: 'groups', columns: ['logo_path'], listColumns: ['gallery'] },
  { table: 'discography', columns: ['cover_path'] },
  { table: 'releases', columns: ['cover_path'] },
  { table: 'events', columns: ['poster_path'] },
  { table: 'announcements', columns: ['poster_path'], listColumns: ['images'] },
  { table: 'news_articles', columns: ['hero_image_path'] },
  { table: 'merchandise', columns: ['image_path'], listColumns: ['gallery'] }
]

export function pickFields(resource, body) {
  const out = {}
  for (const field of resource.fields) {
    if (body && Object.prototype.hasOwnProperty.call(body, field)) {
      out[field] = body[field] === '' ? null : body[field]
    }
  }
  return out
}

export function validate(resource, payload, { partial = false } = {}) {
  const errors = []
  for (const field of resource.required || []) {
    if (partial && !Object.prototype.hasOwnProperty.call(payload, field)) continue
    const value = payload[field]
    if (value === undefined || value === null || String(value).trim() === '') {
      errors.push(`${field} is required`)
    }
  }
  if (payload.status === 'scheduled' && !payload.scheduled_for) {
    errors.push('scheduled_for is required when the status is scheduled')
  }
  if (payload.price !== undefined && payload.price !== null && Number.isNaN(Number(payload.price))) {
    errors.push('price must be a number')
  }
  return errors
}

/** Publication timestamps are always computed on the server. */
export function applyStatusRules(payload, existing = {}) {
  if (!('status' in payload) && !('published_at' in payload)) return payload
  const next = { ...payload }
  const status = next.status || existing.status

  if (status === 'published' && !next.published_at && !existing.published_at) {
    next.published_at = new Date().toISOString()
  }
  if (status === 'scheduled' && !next.published_at) {
    next.published_at = null
  }
  if (status === 'draft' && next.published_at === undefined) {
    next.published_at = null
  }
  return next
}
