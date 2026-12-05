import { config } from './config.js'
import { getAdminClient } from './supabase.js'

const tokenCache = new Map()
const TOKEN_TTL_MS = 30_000

export function isAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === config.adminEmail
}

/**
 * Verifies a Supabase access token server-side and returns the user.
 * The administrator identity is decided here — never in the browser.
 */
export async function verifyToken(token) {
  if (!token) return null
  const cached = tokenCache.get(token)
  if (cached && cached.expiresAt > Date.now()) return cached.user

  const db = getAdminClient()
  if (!db) return null

  try {
    const { data, error } = await db.auth.getUser(token)
    if (error || !data?.user) return null
    const user = { id: data.user.id, email: String(data.user.email || '').toLowerCase() }
    tokenCache.set(token, { user, expiresAt: Date.now() + TOKEN_TTL_MS })
    if (tokenCache.size > 200) {
      for (const [key, value] of tokenCache) {
        if (value.expiresAt <= Date.now()) tokenCache.delete(key)
      }
    }
    return user
  } catch {
    return null
  }
}

function bearer(req) {
  const header = req.headers.authorization || ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

/** Express guard: only nacorshan@gmail.com may pass. */
export async function requireAdmin(req, res, next) {
  const user = await verifyToken(bearer(req))
  if (!user) {
    return res.status(401).json({ error: 'Sign in with the authorized administrator account.' })
  }
  if (!isAdminEmail(user.email)) {
    return res.status(403).json({ error: 'This account is not authorized for administration.' })
  }
  req.admin = user
  next()
}

/** Soft check used by /api/admin/session so the UI can show the right state. */
export async function readSession(req) {
  const user = await verifyToken(bearer(req))
  if (!user) return { authenticated: false, authorized: false, email: null }
  return { authenticated: true, authorized: isAdminEmail(user.email), email: user.email }
}

export async function logActivity(req, action, entityType, entityId, details = {}) {
  const db = getAdminClient()
  if (!db) return
  try {
    await db.from('activity_logs').insert({
      actor_email: req?.admin?.email || config.adminEmail,
      action,
      entity_type: entityType || null,
      entity_id: entityId ? String(entityId) : null,
      details
    })
  } catch {
    /* activity logging must never break a request */
  }
}
