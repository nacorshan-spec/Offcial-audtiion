import express from 'express'
import { config, isConfigured } from '../lib/config.js'
import { getAdminClient, getAnonClient } from '../lib/supabase.js'
import {
  ensureProfile,
  isAdminEmail,
  normalizeEmail,
  publicUser,
  resolveSession,
  verifyToken
} from '../lib/auth.js'
import { clearSession, setSession } from '../lib/session.js'
import { validatePassword } from '../lib/domain.js'

const router = express.Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function originOf(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim()
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
  return `${proto}://${host}`
}

/** Live provider discovery from the Supabase project itself. */
let providerCache = { at: 0, data: null }
async function readProviders() {
  const fallback = { email: true, google: false, apple: false, discord: false, tiktok: false }
  if (!config.supabaseUrl) return fallback
  if (providerCache.data && Date.now() - providerCache.at < 60_000) return providerCache.data
  try {
    const key = config.supabaseAnonKey || config.supabaseServiceKey
    const response = await fetch(`${config.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    })
    if (!response.ok) return fallback
    const json = await response.json()
    const external = json?.external || {}
    const data = {
      email: external.email !== false,
      google: Boolean(external.google),
      apple: Boolean(external.apple),
      discord: Boolean(external.discord),
      tiktok: Boolean(external.tiktok)
    }
    providerCache = { at: Date.now(), data }
    return data
  } catch {
    return fallback
  }
}

function sessionPayload(session) {
  return {
    authenticated: Boolean(session?.authenticated),
    user: publicUser(session),
    admin: Boolean(session?.admin)
  }
}

router.get('/config', async (req, res) => {
  res.json({
    configured: isConfigured(),
    brand: config.brand,
    providers: await readProviders()
  })
})

router.get('/auth/providers', async (req, res) => {
  res.json({ providers: await readProviders(), configured: isConfigured() })
})

/** Single source of truth for the client. Never loops, never guesses. */
router.get('/auth/session', async (req, res) => {
  const session = await resolveSession(req, res)
  res.json({
    ...sessionPayload(session),
    providers: await readProviders(),
    configured: isConfigured()
  })
})

/**
 * Starts a real OAuth handshake with Supabase for a provider that the project
 * itself reports as enabled. Nothing is faked: if the provider is not
 * configured in Supabase, the visitor is returned to /login with a notice.
 */
router.get('/auth/oauth/:provider', async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase()
  const providers = await readProviders()

  if (!['google', 'apple', 'discord'].includes(provider) || !providers[provider]) {
    return res.redirect(
      `/login?error=${encodeURIComponent(
        `${provider} sign-in is not enabled for this project yet.`
      )}`
    )
  }
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return res.redirect(`/login?error=${encodeURIComponent('Supabase is not configured yet.')}`)
  }

  const target = new URL(`${config.supabaseUrl}/auth/v1/authorize`)
  target.searchParams.set('provider', provider)
  target.searchParams.set('redirect_to', `${originOf(req)}/auth/callback`)
  target.searchParams.set('apikey', config.supabaseAnonKey)
  res.redirect(target.toString())
})

router.post('/auth/register', async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const password = String(req.body?.password || '')
  const fullName = String(req.body?.full_name || '').trim().slice(0, 120)

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' })
  const passwordError = validatePassword(password)
  if (passwordError) return res.status(400).json({ error: passwordError })

  const anon = getAnonClient()
  if (!anon) return res.status(503).json({ error: 'Authentication is not configured yet.' })

  const { data, error } = await anon.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${originOf(req)}/auth/callback`
    }
  })

  if (error) return res.status(400).json({ error: error.message })

  if (data?.session && data?.user) {
    setSession(req, res, data.session)
    const user = { id: data.user.id, email: normalizeEmail(data.user.email) }
    const profile = await ensureProfile(user)
    const session = {
      authenticated: true,
      user,
      profile,
      admin: isAdminEmail(user.email)
    }
    return res.json({
      ...sessionPayload(session),
      needsVerification: false,
      providers: await readProviders()
    })
  }

  // Email confirmation is enabled on this Supabase project.
  return res.json({
    authenticated: false,
    needsVerification: true,
    email,
    message: 'Check your inbox to confirm your email address, then sign in.',
    providers: await readProviders()
  })
})

router.post('/auth/login', async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const password = String(req.body?.password || '')
  if (!email || !password) {
    return res.status(400).json({ error: 'Enter your email and password.' })
  }

  const anon = getAnonClient()
  if (!anon) return res.status(503).json({ error: 'Authentication is not configured yet.' })

  const { data, error } = await anon.auth.signInWithPassword({ email, password })
  if (error) {
    const message = String(error.message || '')
    if (/confirm/i.test(message)) {
      return res.status(403).json({
        error: 'Confirm your email address before signing in. Check your inbox for the verification link.',
        code: 'email_not_confirmed'
      })
    }
    if (/invalid/i.test(message) || /credentials/i.test(message)) {
      return res.status(401).json({ error: 'Email or password is incorrect.', code: 'invalid_credentials' })
    }
    return res.status(400).json({ error: message || 'Unable to sign in.' })
  }

  setSession(req, res, data.session)
  const user = { id: data.user.id, email: normalizeEmail(data.user.email) }
  const profile = await ensureProfile(user)
  res.json({
    ...sessionPayload({ authenticated: true, user, profile, admin: isAdminEmail(user.email) }),
    providers: await readProviders()
  })
})

router.post('/auth/logout', async (req, res) => {
  clearSession(req, res)
  res.json({ ok: true, authenticated: false })
})

router.post('/auth/forgot-password', async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' })
  const anon = getAnonClient()
  if (!anon) return res.status(503).json({ error: 'Authentication is not configured yet.' })
  try {
    await anon.auth.resetPasswordForEmail(email, {
      redirectTo: `${originOf(req)}/auth/reset`
    })
  } catch {
    /* Never reveal whether the address exists. */
  }
  res.json({
    ok: true,
    message: 'If that address has an account, a password reset link is on its way.'
  })
})

/** Handles both the OTP link and the token fragment from the email redirect. */
router.post('/auth/verify', async (req, res) => {
  const { token_hash: tokenHash, type, access_token: accessToken, refresh_token: refreshToken } =
    req.body || {}

  if (accessToken && refreshToken) {
    const user = await verifyToken(accessToken)
    if (!user) return res.status(400).json({ error: 'This link has expired. Request a new one.' })
    setSession(req, res, { access_token: accessToken, refresh_token: refreshToken })
    const profile = await ensureProfile(user)
    return res.json(
      sessionPayload({ authenticated: true, user, profile, admin: isAdminEmail(user.email) })
    )
  }

  if (!tokenHash) return res.status(400).json({ error: 'This link is missing its token.' })

  const anon = getAnonClient()
  if (!anon) return res.status(503).json({ error: 'Authentication is not configured yet.' })

  const { data, error } = await anon.auth.verifyOtp({
    token_hash: tokenHash,
    type: type || 'email'
  })
  if (error) return res.status(400).json({ error: error.message })
  if (!data?.session) return res.status(400).json({ error: 'Could not establish a session.' })

  setSession(req, res, data.session)
  const user = { id: data.user.id, email: normalizeEmail(data.user.email) }
  const profile = await ensureProfile(user)
  res.json(sessionPayload({ authenticated: true, user, profile, admin: isAdminEmail(user.email) }))
})

/** Set a new password for the signed-in user (also used after a reset link). */
router.patch('/auth/password', async (req, res) => {
  const session = await resolveSession(req, res)
  if (!session.authenticated) return res.status(401).json({ error: 'Sign in to continue.' })

  const password = String(req.body?.password || '')
  const passwordError = validatePassword(password)
  if (passwordError) return res.status(400).json({ error: passwordError })

  const db = getAdminClient()
  if (!db) return res.status(503).json({ error: 'Authentication is not configured yet.' })

  const { error } = await db.auth.admin.updateUserById(session.user.id, { password })
  if (error) return res.status(400).json({ error: error.message })

  res.json({ ok: true, message: 'Your password has been updated.' })
})

const PROFILE_FIELDS = [
  'full_name',
  'phone',
  'country',
  'city',
  'date_of_birth',
  'nationality',
  'gender',
  'avatar_url',
  'bio'
]

router.patch('/auth/profile', async (req, res) => {
  const session = await resolveSession(req, res)
  if (!session.authenticated) return res.status(401).json({ error: 'Sign in to continue.' })

  const db = getAdminClient()
  if (!db) return res.status(503).json({ error: 'Database is not configured yet.' })

  const patch = {}
  for (const field of PROFILE_FIELDS) {
    if (req.body?.[field] === undefined) continue
    const raw = req.body[field]
    patch[field] = raw === '' ? null : String(raw).slice(0, 2000)
  }
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to update.' })

  // role is deliberately absent from PROFILE_FIELDS: it can never be set here.
  const { data, error } = await db
    .from('profiles')
    .update(patch)
    .eq('id', session.user.id)
    .select()
    .maybeSingle()

  if (error) return res.status(400).json({ error: error.message })

  res.json({
    ok: true,
    user: publicUser({
      authenticated: true,
      user: session.user,
      profile: data || session.profile,
      admin: session.admin
    })
  })
})

export default router
