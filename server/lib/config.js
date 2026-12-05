/**
 * Runtime configuration for the K Entertainment platform.
 * Values come from the branch environment (Settings → Env Vars).
 * The app starts without them and shows a setup notice instead of failing.
 */

const clean = (value) => String(value ?? '').trim()

export const config = {
  port: Number(process.env.PORT || 3000),
  supabaseUrl: clean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL).replace(/\/+$/, ''),
  supabaseAnonKey: clean(
    process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY
  ),
  supabaseServiceKey: clean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  adminEmail: clean(process.env.ADMIN_EMAIL || 'nacorshan@gmail.com').toLowerCase(),
  officialUrl: clean(process.env.K_OFFICIAL_URL) || '/',
  updatesUrl: clean(process.env.K_UPDATES_URL) || '/updates',
  timezone: 'Asia/Manila',
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 8 * 1024 * 1024),
  allowedMime: ['image/jpeg', 'image/png', 'image/webp']
}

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

/** Read access to the shared Supabase project. */
export function isConfigured() {
  return Boolean(config.supabaseUrl && (config.supabaseServiceKey || config.supabaseAnonKey))
}

/** Write access (server-side only, never sent to the browser). */
export function canWrite() {
  return Boolean(config.supabaseUrl && config.supabaseServiceKey)
}

/** Names only — never values — so the admin screen can explain what is missing. */
export function missingEnvironment() {
  const missing = []
  if (!config.supabaseUrl) missing.push('SUPABASE_URL')
  if (!config.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY')
  if (!config.supabaseServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY')
  return missing
}
