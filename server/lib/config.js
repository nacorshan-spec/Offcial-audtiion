/**
 * Runtime configuration for K-GLOBAL AUDITION.
 * Values come from the branch environment (Settings → Env Vars).
 * The app starts without them and shows a setup notice instead of crashing.
 */

const clean = (value) => String(value ?? '').trim()

export const config = {
  port: Number(process.env.PORT || 3000),
  supabaseUrl: clean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL).replace(/\/+$/, ''),
  // Public key: either the legacy anon key or the newer sb_publishable_… key.
  supabaseAnonKey: clean(
    process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ),
  // Secret key: service_role JWT or the newer sb_secret_… key. Server only.
  supabaseServiceKey: clean(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_KEY
  ),
  /**
   * The one and only administrator. Role assignment is decided server-side and
   * mirrored in the database trigger; nothing else can grant admin.
   */
  adminEmail: clean(process.env.ADMIN_EMAIL || 'yaizenowu@gmail.com').toLowerCase(),

  brand: 'K-GLOBAL AUDITION',
  timezone: 'Asia/Manila',

  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 25 * 1024 * 1024),
  allowedImageMime: ['image/jpeg', 'image/png', 'image/webp'],
  allowedVideoMime: ['video/mp4', 'video/webm', 'video/quicktime'],
  allowedDocMime: ['application/pdf'],

  publicBuckets: ['audition-covers', 'agency-logos', 'announcement-images', 'profile-photos'],
  privateBucket: 'application-files',

  sessionCookie: 'kga_session',
  refreshCookie: 'kga_refresh',
  sessionMaxAge: 60 * 60 * 24 * 30
}

export function projectRefFromUrl(url) {
  const match = /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i.exec(clean(url))
  return match ? match[1] : ''
}

export const EXPECTED_SUPABASE_PROJECT =
  clean(process.env.EXPECTED_SUPABASE_PROJECT) || 'nlfzqowahwlmczjhumjm'

export const supabaseProjectRef = projectRefFromUrl(config.supabaseUrl)

/** Read access to the shared Supabase project. */
export function isConfigured() {
  return Boolean(config.supabaseUrl && (config.supabaseServiceKey || config.supabaseAnonKey))
}

/** Write access (server-side only, never sent to the browser). */
export function canWrite() {
  return Boolean(config.supabaseUrl && config.supabaseServiceKey)
}

export function hasSecretKey() {
  return Boolean(config.supabaseServiceKey)
}

/** Names only — never values. */
export function missingEnvironment() {
  const missing = []
  if (!config.supabaseUrl) missing.push('SUPABASE_URL')
  if (!config.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY')
  if (!config.supabaseServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY')
  return missing
}

/** Non-reversible description of the key types in use. */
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
