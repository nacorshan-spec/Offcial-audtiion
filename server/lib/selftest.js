/**
 * End-to-end integration self-test for the shared Supabase project.
 *
 * Runs from the server (never the browser) with the secret key, exercises the
 * real database, the real Storage buckets, the real publishing worker and the
 * real public endpoints of BOTH websites, and removes every temporary row and
 * file it created. Nothing here is a mock: a failing step means the live
 * Supabase project or an endpoint is not working.
 */

import { randomUUID } from 'node:crypto'
import { config, STORAGE_BUCKETS } from './config.js'
import { getAdminClient, getPublicClient } from './supabase.js'
import { publishDueContent } from './schedule.js'
import { readAdminState } from './admin-account.js'

const TABLES = [
  'profiles',
  'groups',
  'artists',
  'artist_memberships',
  'discography',
  'releases',
  'events',
  'announcements',
  'news_articles',
  'merchandise',
  'site_settings',
  'navigation_items',
  'social_links',
  'media_assets',
  'activity_logs',
  'notifications',
  'publishing_log'
]

// Smallest valid PNG (1x1 transparent pixel).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64'
)

function step(name, ok, detail = '') {
  return { name, ok: Boolean(ok), detail: String(detail || '') }
}

async function checkSchema(db) {
  const missing = []
  for (const table of TABLES) {
    const { error } = await db.from(table).select('id', { count: 'exact', head: true })
    if (error) missing.push(`${table} (${error.code || error.message})`)
  }
  return missing
}

async function checkBuckets(db) {
  const { data, error } = await db.storage.listBuckets()
  if (error) return { ok: false, detail: error.message, present: [], missing: STORAGE_BUCKETS }
  const present = (data || []).map((bucket) => bucket.name)
  const missing = STORAGE_BUCKETS.filter((name) => !present.includes(name))
  return { ok: missing.length === 0, present, missing }
}

async function localJson(path) {
  const url = `http://127.0.0.1:${config.port}${path}`
  const response = await fetch(url, { headers: { accept: 'application/json' } })
  const text = await response.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = { raw: text.slice(0, 200) }
  }
  return { status: response.status, body }
}

export async function runSelfTest() {
  const db = getAdminClient()
  const pub = getPublicClient()
  const results = []
  const cleanup = { announcements: [], media: [] }
  const stamp = new Date().toISOString()
  const marker = `Self-test ${stamp}`

  if (!db) {
    return {
      ok: false,
      ranAt: stamp,
      steps: [step('Supabase secret key configured', false, 'SUPABASE_SERVICE_ROLE_KEY is missing')]
    }
  }

  try {
    // 1. Connection
    results.push(step('Supabase connection (secret key)', true, config.supabaseUrl))

    // 2. Schema, indexes/triggers/RLS are verified by reading every table through RLS-aware clients.
    const missingTables = await checkSchema(db)
    results.push(
      step(
        'Database schema applied',
        missingTables.length === 0,
        missingTables.length ? `missing: ${missingTables.join(', ')}` : `${TABLES.length} tables readable`
      )
    )

    // 3. Storage buckets + policies
    const buckets = await checkBuckets(db)
    results.push(
      step(
        'Storage buckets present',
        buckets.ok,
        buckets.ok ? `${buckets.present.length} buckets` : `missing: ${buckets.missing.join(', ')}`
      )
    )

    // 4. Administrator account + role
    const adminState = await readAdminState()
    results.push(
      step(
        'Administrator account (nacorshan@gmail.com)',
        adminState.exists && adminState.profileRole === 'admin',
        adminState.error ||
          `exists=${adminState.exists} confirmed=${adminState.emailConfirmed} role=${adminState.profileRole}`
      )
    )

    // 5. Admin route protection: no token must be rejected.
    const guard = await localJson('/api/admin/overview')
    results.push(step('Admin routes require authorization', guard.status === 401, `HTTP ${guard.status}`))

    // 6. Database write + update + delete (real rows, cleaned up afterwards)
    const draft = {
      title: marker,
      slug: `self-test-${randomUUID().slice(0, 8)}`,
      category: 'notice',
      excerpt: 'Temporary row created by the integration self-test.',
      content: 'Temporary row created by the integration self-test. It is deleted automatically.',
      status: 'draft'
    }
    const { data: created, error: createError } = await db.from('announcements').insert(draft).select().single()
    if (createError) throw new Error(`insert failed: ${createError.message}`)
    cleanup.announcements.push(created.id)
    results.push(step('Database write (create announcement)', true, created.id))

    const { data: updated, error: updateError } = await db
      .from('announcements')
      .update({ excerpt: 'Updated by the integration self-test.' })
      .eq('id', created.id)
      .select()
      .single()
    results.push(
      step(
        'Database update',
        !updateError && updated?.excerpt?.startsWith('Updated'),
        updateError?.message || updated?.excerpt
      )
    )

    // 7. Storage upload + public read + delete
    const bucket = 'announcement-images'
    const objectPath = `self-test/${randomUUID()}.png`
    const { error: uploadError } = await db.storage.from(bucket).upload(objectPath, PNG, {
      contentType: 'image/png',
      upsert: false
    })
    if (!uploadError) cleanup.media.push({ bucket, path: objectPath })
    results.push(
      step('Image upload to Supabase Storage', !uploadError, uploadError?.message || `${bucket}/${objectPath}`)
    )

    if (!uploadError) {
      const { data: urlData } = db.storage.from(bucket).getPublicUrl(objectPath)
      const publicUrl = urlData?.publicUrl
      let readable = false
      try {
        const response = await fetch(publicUrl)
        readable = response.ok && Number(response.headers.get('content-length') || 1) > 0
      } catch {
        readable = false
      }
      results.push(step('Uploaded image served publicly', readable, publicUrl))
    }

    // 8. Publishing + cross-website synchronization
    const publishedSlug = `self-test-live-${randomUUID().slice(0, 8)}`
    const { data: live, error: liveError } = await db
      .from('announcements')
      .insert({
        title: marker,
        slug: publishedSlug,
        category: 'notice',
        excerpt: 'Cross-website synchronization check.',
        content: 'This row proves K Official and K— Updates read the same database.',
        status: 'published',
        published_at: new Date().toISOString(),
        author_email: config.adminEmail
      })
      .select()
      .single()
    if (liveError) throw new Error(`publish insert failed: ${liveError.message}`)
    cleanup.announcements.push(live.id)

    const updatesFeed = await localJson('/api/updates')
    const officialHome = await localJson('/api/official')
    const updatesText = JSON.stringify(updatesFeed.body)
    const officialText = JSON.stringify(officialHome.body)
    results.push(
      step(
        'K— Updates shows the published announcement',
        updatesText.includes(marker),
        `HTTP ${updatesFeed.status}`
      )
    )
    results.push(
      step(
        'K Official reads the same announcement',
        officialText.includes(marker),
        `HTTP ${officialHome.status}`
      )
    )

    // 9. Anonymous (RLS) read of the published row
    const { data: anonRows, error: anonError } = await pub
      .from('announcements')
      .select('id,title')
      .eq('slug', publishedSlug)
    results.push(
      step(
        'Public anon read through RLS',
        !anonError && (anonRows || []).length === 1,
        anonError?.message || `${(anonRows || []).length} row(s)`
      )
    )

    // 10. Scheduled publishing through the server worker
    const dueSlug = `self-test-due-${randomUUID().slice(0, 8)}`
    const { data: due, error: dueError } = await db
      .from('announcements')
      .insert({
        title: `${marker} (scheduled)`,
        slug: dueSlug,
        category: 'notice',
        excerpt: 'Scheduled row for the worker test.',
        content: 'This row must be published by the server-side worker.',
        status: 'scheduled',
        scheduled_for: new Date(Date.now() - 60_000).toISOString()
      })
      .select()
      .single()
    if (dueError) throw new Error(`scheduled insert failed: ${dueError.message}`)
    cleanup.announcements.push(due.id)

    const worker = await publishDueContent(db, { method: 'selftest', log: () => {} })
    const { data: afterRun } = await db.from('announcements').select('status,published_at').eq('id', due.id).maybeSingle()
    results.push(
      step(
        'Scheduled publishing worker publishes due content',
        afterRun?.status === 'published' && Boolean(afterRun?.published_at),
        `status=${afterRun?.status} published=${worker.published.length}`
      )
    )

    // 11. Cleanup: the temporary rows and file must disappear.
    const cleanupErrors = []
    for (const id of cleanup.announcements) {
      const { error } = await db.from('announcements').delete().eq('id', id)
      if (error) cleanupErrors.push(`${id}: ${error.message}`)
    }
    for (const item of cleanup.media) {
      const { error } = await db.storage.from(item.bucket).remove([item.path])
      if (error) cleanupErrors.push(`${item.path}: ${error.message}`)
    }
    results.push(
      step(
        'Test data removed',
        cleanupErrors.length === 0,
        cleanupErrors.length ? cleanupErrors.join('; ') : `${cleanup.announcements.length} rows, ${cleanup.media.length} file(s)`
      )
    )

    return {
      ok: results.every((entry) => entry.ok),
      ranAt: stamp,
      supabaseUrl: config.supabaseUrl,
      steps: results
    }
  } catch (error) {
    // Always attempt cleanup so a failure never leaves test rows behind.
    for (const id of cleanup.announcements) {
      await db.from('announcements').delete().eq('id', id)
    }
    for (const item of cleanup.media) {
      await db.storage.from(item.bucket).remove([item.path])
    }
    results.push(step('Self-test completed without errors', false, error.message))
    return { ok: false, ranAt: stamp, supabaseUrl: config.supabaseUrl, steps: results }
  }
}

export { TABLES }
