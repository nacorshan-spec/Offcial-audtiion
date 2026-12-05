/** Admin form definitions. Field names mirror server/lib/resources.js exactly. */

export const STORAGE_BUCKETS = [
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
]

export const CATEGORY_OPTIONS = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'artist-update', label: 'Artist update' },
  { value: 'group-update', label: 'Group update' },
  { value: 'release', label: 'Music release' },
  { value: 'event', label: 'Event' },
  { value: 'merchandise', label: 'Merchandise' },
  { value: 'notice', label: 'Official notice' }
]

const PUBLISH_STATUS = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' }
]

const ARTIST_STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'hiatus', label: 'Hiatus' },
  { value: 'former', label: 'Former' },
  { value: 'trainee', label: 'Trainee' }
]

const RELEASE_TYPES = [
  { value: 'single', label: 'Single' },
  { value: 'album', label: 'Album' },
  { value: 'ep', label: 'EP' },
  { value: 'mini-album', label: 'Mini album' },
  { value: 'ost', label: 'OST' },
  { value: 'mixtape', label: 'Mixtape' }
]

const EVENT_STATUS = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'postponed', label: 'Postponed' }
]

const MERCH_STATUS = [
  { value: 'available', label: 'Available' },
  { value: 'preorder', label: 'Pre-order' },
  { value: 'sold-out', label: 'Sold out' },
  { value: 'archived', label: 'Archived' }
]

const SITE_OPTIONS = [
  { value: 'official', label: 'K Official' },
  { value: 'updates', label: 'K— Updates' },
  { value: 'both', label: 'Both websites' }
]

export const RESOURCES = {
  artists: {
    api: 'artists',
    label: 'Artists',
    singular: 'Artist',
    titleField: 'name',
    subtitleFields: ['position', 'status'],
    site: 'K Official',
    fields: [
      { name: 'name', label: 'Artist name', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text', help: 'Generated from the name when empty.' },
      { name: 'profile_image_path', label: 'Profile photo', type: 'media', bucket: 'artist-profiles' },
      { name: 'bio', label: 'Biography', type: 'content' },
      { name: 'group_id', label: 'Group affiliation', type: 'relation', source: 'groups' },
      { name: 'debut_date', label: 'Debut date', type: 'date' },
      { name: 'position', label: 'Position', type: 'text' },
      { name: 'socials', label: 'Social media links', type: 'links' },
      { name: 'gallery', label: 'Gallery', type: 'gallery', bucket: 'artist-galleries' },
      { name: 'status', label: 'Official status', type: 'select', options: ARTIST_STATUS },
      { name: 'is_published', label: 'Published on K Official', type: 'checkbox', default: true },
      { name: 'sort_order', label: 'Sort order', type: 'number' }
    ]
  },
  groups: {
    api: 'groups',
    label: 'Groups',
    singular: 'Group',
    titleField: 'name',
    subtitleFields: ['debut_info'],
    site: 'K Official',
    fields: [
      { name: 'name', label: 'Group name', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'logo_path', label: 'Group logo / profile', type: 'media', bucket: 'group-profiles' },
      { name: 'profile', label: 'Group profile', type: 'content' },
      { name: 'debut_date', label: 'Debut date', type: 'date' },
      { name: 'debut_info', label: 'Debut information', type: 'text' },
      { name: 'socials', label: 'Official links', type: 'links' },
      { name: 'gallery', label: 'Gallery', type: 'gallery', bucket: 'group-galleries' },
      { name: 'status', label: 'Official status', type: 'select', options: ARTIST_STATUS },
      { name: 'is_published', label: 'Published on K Official', type: 'checkbox', default: true },
      { name: 'sort_order', label: 'Sort order', type: 'number' }
    ]
  },
  memberships: {
    api: 'memberships',
    label: 'Memberships',
    singular: 'Membership',
    titleField: 'position',
    site: 'K Official',
    fields: [
      { name: 'artist_id', label: 'Artist', type: 'relation', source: 'artists', required: true },
      { name: 'group_id', label: 'Group', type: 'relation', source: 'groups', required: true },
      { name: 'position', label: 'Position in group', type: 'text' },
      { name: 'joined_at', label: 'Joined', type: 'date' },
      { name: 'left_at', label: 'Left', type: 'date' },
      { name: 'is_current', label: 'Current member', type: 'checkbox', default: true }
    ]
  },
  discography: {
    api: 'discography',
    label: 'Discography',
    singular: 'Discography entry',
    titleField: 'title',
    site: 'K Official',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'artist_id', label: 'Artist', type: 'relation', source: 'artists' },
      { name: 'group_id', label: 'Group', type: 'relation', source: 'groups' },
      { name: 'release_type', label: 'Release type', type: 'select', options: RELEASE_TYPES },
      { name: 'release_date', label: 'Release date', type: 'date' },
      { name: 'cover_path', label: 'Cover artwork', type: 'media', bucket: 'album-artworks' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'is_published', label: 'Published', type: 'checkbox', default: true }
    ]
  },
  releases: {
    api: 'releases',
    label: 'Music Releases',
    singular: 'Release',
    titleField: 'title',
    site: 'K Official',
    fields: [
      { name: 'title', label: 'Release title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'discography_id', label: 'Discography entry', type: 'relation', source: 'discography' },
      { name: 'artist_id', label: 'Artist', type: 'relation', source: 'artists' },
      { name: 'group_id', label: 'Group', type: 'relation', source: 'groups' },
      { name: 'cover_path', label: 'Cover artwork', type: 'media', bucket: 'album-artworks' },
      { name: 'release_date', label: 'Release date', type: 'date' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'platform_links', label: 'Music platform links', type: 'links', help: 'Spotify, Apple Music, YouTube Music…' },
      { name: 'tracklist', label: 'Tracklist', type: 'tracks' },
      { name: 'is_published', label: 'Published', type: 'checkbox', default: true }
    ]
  },
  events: {
    api: 'events',
    label: 'Events',
    singular: 'Event',
    titleField: 'title',
    site: 'K Official',
    fields: [
      { name: 'title', label: 'Event title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'description', label: 'Description', type: 'content' },
      { name: 'starts_at', label: 'Starts (Asia/Manila)', type: 'datetime', required: true },
      { name: 'ends_at', label: 'Ends (Asia/Manila)', type: 'datetime' },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'poster_path', label: 'Event poster', type: 'media', bucket: 'event-posters' },
      { name: 'status', label: 'Status', type: 'select', options: EVENT_STATUS },
      { name: 'is_published', label: 'Published', type: 'checkbox', default: true }
    ]
  },
  announcements: {
    api: 'announcements',
    label: 'Announcements',
    singular: 'Announcement',
    titleField: 'title',
    subtitleFields: ['category', 'status'],
    site: 'K— Updates',
    statusAware: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'category', label: 'Category', type: 'select', options: CATEGORY_OPTIONS, default: 'announcement' },
      { name: 'excerpt', label: 'Excerpt', type: 'textarea', rows: 2 },
      { name: 'content', label: 'Full content', type: 'content' },
      { name: 'poster_path', label: 'Announcement poster', type: 'media', bucket: 'announcement-images' },
      { name: 'images', label: 'Additional images', type: 'gallery', bucket: 'announcement-images' },
      { name: 'status', label: 'Publication status', type: 'select', options: PUBLISH_STATUS, default: 'draft' },
      { name: 'scheduled_for', label: 'Schedule publication (Asia/Manila)', type: 'datetime' },
      { name: 'published_at', label: 'Published at', type: 'datetime', help: 'Set automatically when published.' },
      { name: 'show_on_official', label: 'Show on K Official homepage', type: 'checkbox', default: true },
      { name: 'is_pinned', label: 'Pin to top of K— Updates', type: 'checkbox' }
    ]
  },
  news: {
    api: 'news',
    label: 'News Management',
    singular: 'News article',
    titleField: 'title',
    subtitleFields: ['category', 'status'],
    site: 'K— Updates',
    statusAware: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'category', label: 'Category', type: 'select', options: CATEGORY_OPTIONS, default: 'announcement' },
      { name: 'excerpt', label: 'Excerpt', type: 'textarea', rows: 2 },
      { name: 'content', label: 'Full content', type: 'content' },
      { name: 'hero_image_path', label: 'Hero image', type: 'media', bucket: 'news-images' },
      { name: 'status', label: 'Publication status', type: 'select', options: PUBLISH_STATUS, default: 'draft' },
      { name: 'scheduled_for', label: 'Schedule publication (Asia/Manila)', type: 'datetime' },
      { name: 'published_at', label: 'Published at', type: 'datetime' },
      { name: 'show_on_official', label: 'Show on K Official', type: 'checkbox', default: true }
    ]
  },
  merchandise: {
    api: 'merchandise',
    label: 'Merchandise',
    singular: 'Merchandise item',
    titleField: 'name',
    site: 'K Official',
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'price', label: 'Price', type: 'number' },
      { name: 'currency', label: 'Currency', type: 'text', default: 'PHP' },
      { name: 'image_path', label: 'Image', type: 'media', bucket: 'merchandise-images' },
      { name: 'gallery', label: 'Gallery', type: 'gallery', bucket: 'merchandise-images' },
      { name: 'status', label: 'Status', type: 'select', options: MERCH_STATUS },
      { name: 'external_url', label: 'Official store link', type: 'text' },
      { name: 'is_published', label: 'Published', type: 'checkbox', default: true },
      { name: 'sort_order', label: 'Sort order', type: 'number' }
    ]
  },
  social: {
    api: 'social',
    label: 'Social Links',
    singular: 'Social link',
    titleField: 'platform',
    site: 'Both',
    fields: [
      { name: 'site', label: 'Website', type: 'select', options: SITE_OPTIONS, default: 'both' },
      { name: 'platform', label: 'Platform', type: 'text', required: true },
      { name: 'label', label: 'Label', type: 'text' },
      { name: 'url', label: 'URL', type: 'text', required: true },
      { name: 'sort_order', label: 'Sort order', type: 'number' },
      { name: 'is_visible', label: 'Visible', type: 'checkbox', default: true }
    ]
  },
  navigation: {
    api: 'navigation',
    label: 'Navigation',
    singular: 'Navigation item',
    titleField: 'label',
    site: 'Both',
    fields: [
      { name: 'site', label: 'Website', type: 'select', options: SITE_OPTIONS, default: 'official' },
      { name: 'label', label: 'Label', type: 'text', required: true },
      { name: 'href', label: 'Link', type: 'text', required: true },
      { name: 'sort_order', label: 'Sort order', type: 'number' },
      { name: 'is_visible', label: 'Visible', type: 'checkbox', default: true }
    ]
  }
}

export const SETTINGS_GROUPS = {
  official: {
    label: 'K Official content',
    fields: [
      { name: 'hero_title', label: 'Homepage headline', type: 'text' },
      { name: 'hero_subtitle', label: 'Homepage introduction', type: 'textarea' },
      { name: 'about_intro', label: 'About introduction', type: 'textarea' },
      { name: 'about_body', label: 'About K Entertainment', type: 'content' },
      { name: 'contact_email', label: 'Contact email', type: 'text' },
      { name: 'contact_phone', label: 'Contact telephone', type: 'text' },
      { name: 'company_address', label: 'Company address', type: 'textarea', rows: 2 }
    ]
  },
  updates: {
    label: 'K— Updates content',
    fields: [
      { name: 'tagline', label: 'Newsroom tagline', type: 'text' },
      { name: 'intro', label: 'Newsroom introduction', type: 'textarea' }
    ]
  }
}

export function emptyForm(resource) {
  const out = {}
  for (const field of resource.fields) {
    if (field.type === 'checkbox') out[field.name] = field.default ?? false
    else if (field.type === 'links' || field.type === 'gallery' || field.type === 'tracks') out[field.name] = []
    else if (field.default !== undefined) out[field.name] = field.default
    else out[field.name] = ''
  }
  if (resource.statusAware && !out.status) out.status = 'draft'
  return out
}
