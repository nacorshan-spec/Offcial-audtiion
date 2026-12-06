/**
 * Authentication + authorization.
 *
 * The administrator identity is decided here, on the server, from the verified
 * Supabase user email. The browser never supplies a role and cannot promote
 * itself: RLS policies in supabase/audition_schema.sql enforce the same rule in
 * Postgres, and a trigger blocks client-side role changes.
 */
import { config } from './config.js'
import { getAdminClient, getAnonClient } from './supabase.js'
import { readTokens, setSession, sameOrigin } from './session.js'

const tokenCache = new Map()
const TOKEN_TTL_MS = 30_000

export function isAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === config.adminEmail
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

/** Verifies a Supabase access token server-side and returns the user. */
export async function verifyToken(token) {
  if (!token) return null
  const cached = tokenCache.get(token)
  if (cached && cached.expiresAt > Date.now()) return cached.user

  const db = getAdminClient()
  if (!db) return null

  try {
    const { data, error } = await db.auth.getUser(token)
    if (error || !data?.user) return null
    const user = { id: data.user.id, email: normalizeEmail(data.user.email) }
    tokenCache.set(token, { user, expiresAt: Date.now() + TOKEN_TTL_MS })
    if (tokenCache.size > 300) {
      for (const [key, value] of tokenCache) {
        if (value.expiresAt <= Date.now()) tokenCache.delete(key)
      }
    }
    return user
  } catch {
    return null
  }
}

/**
 * Guarantees the profile row exists and that its role matches the server-side
 * decision. An existing account is reconciled, never duplicated.
 */
export async function ensureProfile(user) {
  const db = getAdminClient()
  if (!db || !user?.id) return null
  const role = isAdminEmail(user.email) ? 'admin' : 'applicant'

  const { data: existing, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (error) return null

  if (!existing) {
    const { data } = await db
      .from('profiles')
      .upsert(
        { id: user.id, email: normalizeEmail(user.email), role, full_name: '' },
        { onConflict: 'id' }
      )
      .select()
      .maybeSingle()
    return data || { id: user.id, email: normalizeEmail(user.email), role }
  }

  if (existing.role !== role || existing.email !== normalizeEmail(user.email)) {
    const { data } = await db
      .from('profiles')
      .update({ role, email: normalizeEmail(user.email) })
      .eq('id', user.id)
      .select()
      .maybeSingle()
    return data || { ...existing, role }
  }

  return existing
}

/**
 * Resolves the request identity. Expired access tokens are transparently
 * refreshed with the refresh cookie, so a returning visitor stays signed in.
 */
export async function resolveSession(req, res) {
  const { accessToken, refreshToken } = readTokens(req)
  let user = await verifyToken(accessToken)

  if (!user && refreshToken) {
    const anon = getAnonClient()
    if (anon) {
      try {
        const { data } = await anon.auth.refreshSession({ refresh_token: refreshToken })
        if (data?.session?.access_token && data?.user) {
          user = { id: data.user.id, email: normalizeEmail(data.user.email) }
          if (res) setSession(req, res, data.session)
        }
      } catch {
        /* fall through to anonymous */
      }
    }
  }

  if (!user) return { authenticated: false, user: null, profile: null, admin: false }

  const profile = await ensureProfile(user)
  return {
    authenticated: true,
    user,
    profile,
    admin: isAdminEmail(user.email)
  }
}

function unauthorized(res) {
  return res.status(401).json({ error: 'Please sign in to continue.', code: 'unauthenticated' })
}

/** Any signed-in user. */
export async function requireUser(req, res, next) {
  if (!sameOrigin(req)) {
    return res.status(403).json({ error: 'Request origin not allowed.', code: 'bad_origin' })
  }
  const session = await resolveSession(req, res)
  if (!session.authenticated) return unauthorized(res)
  req.session = session
  req.user = session.user
  req.profile = session.profile
  next()
}

/** Only the single authorized administrator. */
export async function requireAdmin(req, res, next) {
  if (!sameOrigin(req)) {
    return res.status(403).json({ error: 'Request origin not allowed.', code: 'bad_origin' })
  }
  const session = await resolveSession(req, res)
  if (!session.authenticated) return unauthorized(res)
  if (!session.admin) {
    return res
      .status(403)
      .json({ error: 'This account is not authorized for administration.', code: 'forbidden' })
  }
  req.session = session
  req.user = session.user
  req.profile = session.profile
  req.admin = session.user
  next()
}

export function publicUser(session) {
  if (!session?.authenticated) return null
  const profile = session.profile || {}
  return {
    id: session.user.id,
    email: session.user.email,
    full_name: profile.full_name || '',
    role: session.admin ? 'admin' : 'applicant',
    phone: profile.phone || '',
    country: profile.country || '',
    city: profile.city || '',
    date_of_birth: profile.date_of_birth || '',
    nationality: profile.nationality || '',
    gender: profile.gender || '',
    avatar_url: profile.avatar_url || '',
    bio: profile.bio || ''
  }
}
