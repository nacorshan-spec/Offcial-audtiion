/**
 * Real, server-side scheduled publishing.
 *
 * The worker runs inside the Node server (started at boot, every 60s) and
 * publishes anything whose scheduled_for has passed, in database time.
 * Publication therefore never depends on a visitor opening a website.
 * The same SQL is also exposed as public.publish_due_content() so pg_cron
 * can run it inside Postgres as a second, independent trigger.
 */

export const PUBLISHABLE_TABLES = [
  { table: 'announcements', label: 'Announcement', notifyTitle: 'Announcement published' },
  { table: 'news_articles', label: 'News article', notifyTitle: 'News article published' }
]

export const MANILA_OFFSET = '+08:00'

/** Convert an Asia/Manila wall-clock string (datetime-local) to a UTC ISO string. */
export function manilaToUtcIso(local) {
  if (!local) return null
  const trimmed = String(local).trim()
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = new Date(trimmed)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed
  const parsed = new Date(`${withSeconds}${MANILA_OFFSET}`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/** Manila wall clock used by the admin UI (YYYY-MM-DDTHH:mm). */
export function utcIsoToManilaInput(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const manila = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return manila.toISOString().slice(0, 16)
}

export function isDue(row, now = new Date()) {
  if (!row || row.status !== 'scheduled' || !row.scheduled_for) return false
  const due = new Date(row.scheduled_for)
  if (Number.isNaN(due.getTime())) return false
  return due.getTime() <= new Date(now).getTime()
}

/**
 * Publishes every due row in the shared database.
 * Accepts any supabase-like client so it can be unit tested without a network.
 */
export async function publishDueContent(db, { now = new Date(), method = 'worker', log = () => {} } = {}) {
  const nowIso = new Date(now).toISOString()
  const published = []
  const errors = []

  for (const { table, label, notifyTitle } of PUBLISHABLE_TABLES) {
    let rows = []
    try {
      const { data, error } = await db
        .from(table)
        .select('id,title,status,scheduled_for,published_at')
        .eq('status', 'scheduled')
        .lte('scheduled_for', nowIso)
      if (error) throw new Error(error.message || String(error))
      rows = data || []
    } catch (error) {
      errors.push({ table, stage: 'select', message: error.message })
      continue
    }

    for (const row of rows) {
      const publishedAt = row.scheduled_for || nowIso
      try {
        const { error: updateError } = await db
          .from(table)
          .update({ status: 'published', published_at: row.published_at || publishedAt })
          .eq('id', row.id)
        if (updateError) throw new Error(updateError.message || String(updateError))

        await db.from('publishing_log').insert({
          entity_type: table,
          entity_id: row.id,
          scheduled_for: row.scheduled_for,
          published_at: publishedAt,
          method
        })

        await db.from('notifications').insert({
          title: notifyTitle,
          body: `${label} “${row.title}” was published automatically (Asia/Manila schedule).`,
          level: 'success'
        })

        published.push({ table, id: row.id, title: row.title, publishedAt })
        log(`published ${table} ${row.id}`)
      } catch (error) {
        errors.push({ table, stage: 'update', id: row.id, message: error.message })
      }
    }
  }

  if (published.length) {
    try {
      await db.from('activity_logs').insert({
        actor_email: 'system:scheduler',
        action: 'scheduled-publish',
        entity_type: 'publishing',
        details: { published, method }
      })
    } catch {
      /* logging is best effort */
    }
  }

  return { published, errors, checkedAt: nowIso, method }
}

let timer = null

export function startScheduler({ getDb, intervalMs = 60_000, log = () => {} } = {}) {
  if (timer) return timer
  let running = false

  const tick = async () => {
    if (running) return
    const db = getDb()
    if (!db) return
    running = true
    try {
      const result = await publishDueContent(db, { log })
      if (result.errors.length) log(`scheduler errors: ${JSON.stringify(result.errors)}`)
    } catch (error) {
      log(`scheduler failed: ${error.message}`)
    } finally {
      running = false
    }
  }

  timer = setInterval(tick, intervalMs)
  if (typeof timer.unref === 'function') timer.unref()
  setTimeout(tick, 3_000)
  return timer
}

export function stopScheduler() {
  if (timer) clearInterval(timer)
  timer = null
}
