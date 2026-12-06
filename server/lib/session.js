/**
 * Stateless cookie sessions.
 *
 * The browser never talks to Supabase Auth directly. The server holds the
 * tokens in HttpOnly cookies and verifies them on every request, which is what
 * removes the old redirect loop: there is exactly one source of truth for
 * "am I signed in", and a refresh simply re-verifies the same cookie.
 */
import { config } from './config.js'

export function parseCookies(header = '') {
  const out = {}
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const key = part.slice(0, index).trim()
    if (!key) continue
    out[key] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return out
}

function isSecure(req) {
  const forwarded = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim()
  return Boolean(req?.secure || forwarded === 'https')
}

function serialize(name, value, maxAge, secure) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

export function readTokens(req) {
  const cookies = parseCookies(req?.headers?.cookie)
  const header = String(req?.headers?.authorization || '')
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  return {
    accessToken: bearer || cookies[config.sessionCookie] || '',
    refreshToken: cookies[config.refreshCookie] || '',
    viaCookie: !bearer && Boolean(cookies[config.sessionCookie])
  }
}

export function setSession(req, res, session) {
  if (!res || !session?.access_token) return
  const secure = isSecure(req)
  res.setHeader('Set-Cookie', [
    serialize(config.sessionCookie, session.access_token, config.sessionMaxAge, secure),
    serialize(config.refreshCookie, session.refresh_token || '', config.sessionMaxAge, secure)
  ])
}

export function clearSession(req, res) {
  const secure = isSecure(req)
  res.setHeader('Set-Cookie', [
    serialize(config.sessionCookie, '', 0, secure),
    serialize(config.refreshCookie, '', 0, secure)
  ])
}

/**
 * Cookie-authenticated mutating requests must come from this origin. Bearer
 * requests (programmatic/API use) are exempt because they cannot be replayed by
 * a browser without the token.
 */
export function sameOrigin(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true
  const origin = req.headers?.origin
  if (!origin) return true
  try {
    const host = String(req.headers?.host || '')
    return new URL(origin).host === host
  } catch {
    return false
  }
}
