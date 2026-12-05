/**
 * Setup, status and administrator-account routes.
 *
 * These endpoints report state only (booleans, bucket names, table names).
 * No key, token or password value is ever returned or logged.
 */

import express from 'express'
import { config, canWrite, isConfigured, missingEnvironment, keySummary, STORAGE_BUCKETS, supabaseProjectRef, EXPECTED_SUPABASE_PROJECT } from '../lib/config.js'
import { getAdminClient } from '../lib/supabase.js'
import { requireAdmin } from '../lib/auth.js'
import { ensureAdminAccount, readAdminState, sendAdminPasswordEmail, isAuthorizedAdmin } from '../lib/admin-account.js'
import { runSelfTest, TABLES } from '../lib/selftest.js'

const router = express.Router()

// Very small in-memory throttle: enough to stop repeated email sending or
// bootstrap hammering without adding a dependency.
const lastCall = new Map()
function throttled(key, windowMs) {
  const now = Date.now()
  const previous = lastCall.get(key) || 0
  if (now - previous < windowMs) return true
  lastCall.set(key, now)
  return false
}

function originOf(req) {
  const configured = process.env.PUBLIC_APP_URL || process.env.APP_URL
  if (configured) return String(configured).replace(/\/+$/, '')
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https'
  return `${proto}://${req.get('host')}`
}

async function schemaState() {
  const db = getAdminClient()
  if (!db) return { checked: false, applied: false, missingTables: TABLES }
  // Probed concurrently with a real (limit 1) row request: the previous
  // `head: true` count returned no error for absent tables, so the status screen
  // reported "applied" while admin bootstrap still hit PGRST205 (table not found).
  const results = await Promise.all(
    TABLES.map(async (table) => {
      try {
        const { error, status } = await db.from(table).select('id').limit(1)
        return error || (typeof status === 'number' && status >= 400) ? table : null
      } catch {
        return table
      }
    })
  )
  const missingTables = results.filter(Boolean)
  return { checked: true, applied: missingTables.length === 0, missingTables }
}

async function bucketState() {
  const db = getAdminClient()
  if (!db) return { checked: false, present: [], missing: STORAGE_BUCKETS }
  let result
  try {
    result = await db.storage.listBuckets()
  } catch (error) {
    return { checked: false, present: [], missing: STORAGE_BUCKETS, error: error.message }
  }
  const { data, error } = result
  if (error) return { checked: false, present: [], missing: STORAGE_BUCKETS, error: error.message }
  const present = (data || []).map((bucket) => bucket.name)
  return { checked: true, present, missing: STORAGE_BUCKETS.filter((name) => !present.includes(name)) }
}

/**
 * Probes run against a database that may be unreachable. Each one is bounded
 * and falls back to a degraded-but-valid shape so the setup screen always
 * renders a readiness report instead of hanging or returning a 500.
 */
const PROBE_TIMEOUT_MS = 4000

async function probe(run, fallback) {
  let timer
  try {
    return await Promise.race([
      Promise.resolve()
        .then(run)
        .catch(() => fallback),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(fallback), PROBE_TIMEOUT_MS)
      })
    ])
  } catch {
    return fallback
  } finally {
    clearTimeout(timer)
  }
}

/** Public, non-sensitive readiness report used by the dashboard setup screen. */
router.get('/setup/status', async (req, res) => {
  const [schema, buckets, admin] = await Promise.all([
    probe(schemaState, { checked: false, applied: false, missingTables: TABLES }),
    probe(bucketState, { checked: false, present: [], missing: STORAGE_BUCKETS }),
    probe(readAdminState, {
      email: config.adminEmail,
      exists: false,
      emailConfirmed: false,
      signedIn: false,
      profileRole: null,
      error: 'Database unreachable'
    })
  ])
  res.json({
    configured: isConfigured(),
    writable: canWrite(),
    missing: missingEnvironment(),
    keys: keySummary(),
    adminEmail: config.adminEmail,
    timezone: config.timezone,
    supabase: {
      // Both websites must share this one project.
      projectRef: supabaseProjectRef,
      expectedProjectRef: EXPECTED_SUPABASE_PROJECT,
      matchesExpected: supabaseProjectRef === EXPECTED_SUPABASE_PROJECT,
      urlConfigured: Boolean(config.supabaseUrl)
    },
    sites: {
      official: config.officialUrl,
      updates: config.updatesUrl
    },
    schema,
    buckets: {
      expected: STORAGE_BUCKETS,
      present: buckets.present,
      missing: buckets.missing,
      checked: buckets.checked
    },
    admin: {
      exists: admin.exists,
      emailConfirmed: admin.emailConfirmed,
      signedIn: admin.signedIn,
      role: admin.profileRole
    }
  })
})

/**
 * Creates the single authorized administrator account if it is missing and
 * guarantees its admin role. Idempotent and restricted to config.adminEmail.
 */
router.post('/setup/bootstrap-admin', async (req, res) => {
  if (!canWrite()) {
    return res.status(503).json({ error: 'Supabase secret key is not configured', missing: missingEnvironment() })
  }
  if (throttled('bootstrap', 15_000)) {
    return res.status(429).json({ error: 'Just ran. Try again in a few seconds.' })
  }
  const result = await ensureAdminAccount()
  res.json({
    email: result.email,
    exists: result.exists,
    created: result.created,
    emailConfirmed: result.emailConfirmed,
    role: result.profileRole,
    error: result.error
  })
})

/**
 * Sends the Supabase password-setup / recovery email to the administrator.
 * Any other address receives the same generic answer and no email is sent, so
 * this cannot be used to discover which accounts exist.
 */
router.post('/auth/password-reset', async (req, res) => {
  const email = String(req.body?.email || config.adminEmail).trim().toLowerCase()
  const generic = {
    ok: true,
    message: 'If that address belongs to the administrator, a password setup email is on its way.'
  }
  if (!isConfigured()) {
    return res.status(503).json({ error: 'Supabase is not configured yet', missing: missingEnvironment() })
  }
  if (throttled(`reset:${email}`, 60_000)) {
    return res.status(429).json({ error: 'Please wait a minute before requesting another email.' })
  }
  if (!isAuthorizedAdmin(email)) return res.json(generic)

  const result = await sendAdminPasswordEmail(`${originOf(req)}/admin`)
  if (!result.sent) {
    // Do not leak provider internals, but make the failure actionable.
    return res.status(502).json({
      error:
        'Supabase did not accept the password email request. Check that Authentication → Email is enabled and the Site URL is set in Supabase.',
      detail: result.error
    })
  }
  res.json(generic)
})

/** Full integration test — administrator only. Creates and removes its own rows. */
router.post('/admin/selftest', requireAdmin, async (req, res, next) => {
  try {
    const report = await runSelfTest()
    // Always 200: the report itself carries pass/fail per step so the dashboard
    // can show exactly which integration failed.
    res.json(report)
  } catch (error) {
    next(error)
  }
})

/** Administrator-facing diagnostics (same data as setup status, plus counts). */
router.get('/admin/diagnostics', requireAdmin, async (req, res, next) => {
  try {
    const [schema, buckets, admin] = await Promise.all([schemaState(), bucketState(), readAdminState()])
    let counts = null
    const db = getAdminClient()
    if (db && schema.applied) {
      counts = {}
      for (const table of ['artists', 'groups', 'announcements', 'news_articles', 'media_assets']) {
        const { count } = await db.from(table).select('id', { count: 'exact', head: true })
        counts[table] = count || 0
      }
    }
    res.json({
      configured: isConfigured(),
      writable: canWrite(),
      missing: missingEnvironment(),
      keys: keySummary(),
      supabaseUrl: config.supabaseUrl,
      timezone: config.timezone,
      schema,
      buckets: { expected: STORAGE_BUCKETS, present: buckets.present, missing: buckets.missing },
      admin: { email: admin.email, exists: admin.exists, emailConfirmed: admin.emailConfirmed, role: admin.profileRole },
      counts,
      serverTime: new Date().toISOString()
    })
  } catch (error) {
    next(error)
  }
})

export default router
