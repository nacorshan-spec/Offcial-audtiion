/**
 * Runtime configuration for the K Entertainment platform.
 * Values come from the branch environment (Settings → Env Vars).
 * The app starts without them and shows a setup notice instead of failing.
 */

const clean = (value) => String(value ?? '').trim()

export const config = {
  port: Number(process.env.PORT || 3000),
  supabaseUrl: clean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL).replace(/\/+$/, ''),
  // Public key: either the legacy anon key or the newer sb_publishable_... key.
  supabaseAnonKey: clean(
    process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ),
  // Secret key: service_role JWT or the newer sb_secret_... key. Server only.
  supabaseServiceKey: clean(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_KEY
  ),
  adminEmail: clean(process.env.ADMIN_EMAIL || 'nacorshan@gmail.com').toLowerCase(),
  // K Official and K— Updates are two separate public domains. Each site links
  // to the other with its own absolute address, never an internal route.
  officialUrl: clean(process.env.K_OFFICIAL_URL) || 'https://k-entertainment.base44.app',
  // The K— Updates link on K Official must resolve to the exact published
  // K— Updates URL. Override with K_UPDATES_URL if it ever moves.
  updatesUrl: clean(process.env.K_UPDATES_URL) || 'https://ke-pulse-hub.base44.app',
  timezone: 'Asia/Manila',
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 8 * 1024 * 1024),
  allowedMime: ['image/jpeg', 'image/png', 'image/webp']
}

/**
 * Both websites must read from ONE Supabase project. The ref is derived from
 * SUPABASE_URL so a URL pointing at a different project is detectable at
 * runtime instead of silently splitting content into two databases.
 */
export function projectRefFromUrl(url) {
  const match = /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i.exec(clean(url))
  return match ? match[1] : ''
}

export const EXPECTED_SUPABASE_PROJECT =
  clean(process.env.EXPECTED_SUPABASE_PROJECT) || 'nlfzqowahwlmczjhumjm'

export const supabaseProjectRef = projectRefFromUrl(config.supabaseUrl)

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

/** True when the server holds a Supabase secret/service key (sb_secret_… or service_role). */
export function hasSecretKey() {
  return Boolean(config.supabaseServiceKey)
}

/** Names only — never values — so the admin screen can explain what is missing. */
export function missingEnvironment() {
  const missing = []
  if (!config.supabaseUrl) missing.push('SUPABASE_URL')
  if (!config.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY')
  if (!config.supabaseServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY')
  return missing
}

/**
 * A short, non-reversible description of the keys in use so the admin screen can
 * confirm the right key types are loaded without ever printing the values.
 */
export function keySummary() {
  const kind = (value) => {
    if (!value) return 'missing'
    if (value.startsWith('sb_publishable_')) return 'sb_publishable'
    if (value.startsWith('sb_secret_')) return 'sb_secret'
    if (value.startsWith('eyJ')) return 'jwt'
    return 'unknown'
  }
  return {
    publicKeyType: kind(config.supabaseAnonKey),
    secretKeyType: kind(config.supabaseServiceKey)
  }
}
