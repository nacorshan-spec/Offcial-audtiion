/**
 * Server-side administrator bootstrap.
 *
 * Only config.adminEmail (nacorshan@gmail.com) is ever touched here, so this
 * module can never grant privileges to any other account. It uses the Supabase
 * Admin API with the server-only secret key.
 *
 * Flow:
 *  1. Look the account up (never creates a duplicate).
 *  2. Create it once with email_confirm so it can receive a reset/invite email.
 *  3. Make sure the profiles row carries role = 'admin'.
 *  4. The owner sets their own password through the Supabase recovery email —
 *     no password is ever created, stored or logged by this app.
 */

import { config } from './config.js'
import { getAdminClient, getPublicClient } from './supabase.js'

const PAGE_SIZE = 200

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

export function isAuthorizedAdmin(email) {
  return normalizeEmail(email) === config.adminEmail
}

/** Supabase Admin API listUsers is paged; walk it until the page is short. */
export async function listAllUsers(db) {
  const users = []
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE_SIZE })
    if (error) throw new Error(error.message)
    const batch = data?.users || []
    users.push(...batch)
    if (batch.length < PAGE_SIZE) break
  }
  return users
}

export async function findUserByEmail(db, email) {
  const target = normalizeEmail(email)
  const users = await listAllUsers(db)
  return users.find((user) => normalizeEmail(user.email) === target) || null
}

async function ensureAdminProfile(db, user) {
  const { data: existing, error: readError } = await db
    .from('profiles')
    .select('id,role')
    .eq('id', user.id)
    .maybeSingle()
  if (readError) return { ok: false, reason: readError.message }

  if (existing && existing.role === 'admin') return { ok: true, created: false }

  const { error } = await db
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: config.adminEmail,
        display_name: 'K Entertainment Administrator',
        role: 'admin',
        is_active: true
      },
      { onConflict: 'id' }
    )
  if (error) return { ok: false, reason: error.message }
  return { ok: true, created: !existing }
}

/**
 * Idempotent: creates the single authorized admin account if it is missing and
 * guarantees its admin role. Safe to call on every boot.
 */
export async function ensureAdminAccount() {
  const db = getAdminClient()
  const result = {
    email: config.adminEmail,
    configured: Boolean(db),
    exists: false,
    created: false,
    emailConfirmed: false,
    signedIn: false,
    profileRole: null,
    error: null
  }
  if (!db) {
    result.error = 'Supabase secret key is not configured'
    return result
  }

  try {
    let user = await findUserByEmail(db, config.adminEmail)

    if (!user) {
      const { data, error } = await db.auth.admin.createUser({
        email: config.adminEmail,
        email_confirm: true,
        user_metadata: { role: 'admin', display_name: 'K Entertainment Administrator' }
      })
      if (error) {
        // A racing boot may have created it between the lookup and the insert.
        user = await findUserByEmail(db, config.adminEmail)
        if (!user) throw new Error(error.message)
      } else {
        user = data?.user || (await findUserByEmail(db, config.adminEmail))
        result.created = Boolean(user)
      }
    }

    result.exists = Boolean(user)
    result.emailConfirmed = Boolean(user?.email_confirmed_at || user?.confirmed_at)
    result.signedIn = Boolean(user?.last_sign_in_at)

    const profile = await ensureAdminProfile(db, user)
    if (profile.ok) result.profileRole = 'admin'
    else result.error = `profiles: ${profile.reason}`

    return result
  } catch (error) {
    result.error = error.message
    return result
  }
}

/**
 * Sends the Supabase recovery ("set your password") email to the authorized
 * administrator only. Any other address is silently ignored by the caller so
 * the endpoint cannot be used to probe for accounts.
 */
export async function sendAdminPasswordEmail(redirectTo) {
  const db = getPublicClient()
  if (!db) return { sent: false, error: 'Supabase public key is not configured' }
  try {
    const { error } = await db.auth.resetPasswordForEmail(config.adminEmail, {
      redirectTo
    })
    if (error) return { sent: false, error: error.message }
    return { sent: true }
  } catch (error) {
    return { sent: false, error: error.message }
  }
}

/** Reads the administrator's Auth + profile state for the status screens. */
export async function readAdminState() {
  const db = getAdminClient()
  const state = {
    email: config.adminEmail,
    exists: false,
    emailConfirmed: false,
    signedIn: false,
    profileRole: null,
    error: null
  }
  if (!db) {
    state.error = 'Supabase secret key is not configured'
    return state
  }
  try {
    const user = await findUserByEmail(db, config.adminEmail)
    state.exists = Boolean(user)
    state.emailConfirmed = Boolean(user?.email_confirmed_at || user?.confirmed_at)
    state.signedIn = Boolean(user?.last_sign_in_at)
    const { data } = await db.from('profiles').select('role').eq('email', config.adminEmail).maybeSingle()
    state.profileRole = data?.role || null
    return state
  } catch (error) {
    state.error = error.message
    return state
  }
}
