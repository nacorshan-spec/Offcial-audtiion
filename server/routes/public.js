import express from 'express'
import { readClient } from '../lib/supabase.js'
import { config, isConfigured, missingEnvironment } from '../lib/config.js'

const router = express.Router()

const cache = new Map()
const TTL_MS = 20_000

/**
 * A database that accepts the connection but never answers must not leave the
 * page loading forever. Every site build is bounded; on timeout the request
 * fails fast with 503 so the client can render its error state and offer retry.
 */
const BUILD_TIMEOUT_MS = 9_000

class TimeoutError extends Error {
  constructor(message) {
    super(message)
    this.status = 503
    this.code = 'database_timeout'
  }
}

function withTimeout(promise, ms, message) {
  let timer
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(message)), ms)
  })
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer))
}

async function cached(key, builder) {
  const hit = cache.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.value
  const value = await builder()
  cache.set(key, { value, expiresAt: Date.now() + TTL_MS })
  if (cache.size > 60) {
    for (const [k, v] of cache) if (v.expiresAt <= Date.now()) cache.delete(k)
  }
  return value
}

export function invalidatePublicCache() {
  cache.clear()
}

const PUBLISHED = { announcements: 'status', news: 'status' }

async function rows(db, table, apply) {
  if (!db) return []
  let query = db.from(table).select('*')
  if (apply) query = apply(query)
  const { data, error } = await query
  if (error) {
    // A missing table means the schema has not been applied yet.
    if (error.code === '42P01' || error.code === 'PGRST205') return []
    throw new Error(`${table}: ${error.message}`)
  }
  return data || []
}

const settingsMap = (list) => Object.fromEntries((list || []).map((row) => [row.key, row.value || {}]))

async function buildSite(db, site) {
  const isOfficial = site === 'official'
  const [
    settings,
    socials,
    artists,
    groups,
    memberships,
    discography,
    releases,
    events,
    announcements,
    news,
    merchandise
  ] = await Promise.all([
    rows(db, 'site_settings'),
    rows(db, 'social_links', (q) => q.eq('is_visible', true).in('site', ['both', site]).order('sort_order')),
    rows(db, 'artists', (q) => q.eq('is_published', true).order('sort_order').order('created_at', { ascending: false })),
    rows(db, 'groups', (q) => q.eq('is_published', true).order('sort_order').order('created_at', { ascending: false })),
    rows(db, 'artist_memberships'),
    rows(db, 'discography', (q) => q.eq('is_published', true).order('release_date', { ascending: false })),
    rows(db, 'releases', (q) => q.eq('is_published', true).order('release_date', { ascending: false }).limit(60)),
    rows(db, 'events', (q) => q.eq('is_published', true).order('starts_at', { ascending: false }).limit(60)),
    rows(db, 'announcements', (q) => {
      let query = q.eq('status', 'published').order('published_at', { ascending: false }).limit(isOfficial ? 6 : 120)
      if (isOfficial) query = query.eq('show_on_official', true)
      return query
    }),
    rows(db, 'news_articles', (q) => {
      let query = q.eq('status', 'published').order('published_at', { ascending: false }).limit(isOfficial ? 4 : 60)
      if (isOfficial) query = query.eq('show_on_official', true)
      return query
    }),
    rows(db, 'merchandise', (q) => q.eq('is_published', true).order('sort_order'))
  ])

  const settingsAll = settingsMap(settings)
  const groupById = new Map(groups.map((g) => [g.id, g]))
  const artistById = new Map(artists.map((a) => [a.id, a]))

  const decorate = (item) => ({
    ...item,
    group_name: item.group_id ? groupById.get(item.group_id)?.name || null : null,
    artist_name: item.artist_id ? artistById.get(item.artist_id)?.name || null : null
  })

  return {
    configured: isConfigured(),
    site,
    timezone: config.timezone,
    settings: {
      ...(settingsAll[site] || {}),
      official: settingsAll.official || {},
      updates: settingsAll.updates || {}
    },
    socials,
    artists: artists.map((a) => ({
      ...a,
      group_name: a.group_id ? groupById.get(a.group_id)?.name || null : null,
      member_count: memberships.filter((m) => m.artist_id === a.id).length
    })),
    groups: groups.map((g) => ({
      ...g,
      members: artists
        .filter((a) => a.group_id === g.id)
        .map((a) => ({ id: a.id, name: a.name, slug: a.slug, profile_image_path: a.profile_image_path, position: a.position })),
      member_count: artists.filter((a) => a.group_id === g.id).length
    })),
    memberships,
    discography: discography.map(decorate),
    releases: releases.map(decorate),
    events,
    announcements: announcements.map(decorate),
    news: news.map(decorate),
    merchandise
  }
}

router.get('/config', (req, res) => {
  res.json({
    configured: isConfigured(),
    missing: missingEnvironment(),
    adminEmail: config.adminEmail,
    timezone: config.timezone,
    officialUrl: config.officialUrl,
    updatesUrl: config.updatesUrl,
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: config.supabaseAnonKey
  })
})

router.get('/health', async (req, res) => {
  const db = readClient()
  let database = 'not_configured'
  if (db) {
    try {
      const { error } = await db.from('site_settings').select('key').limit(1)
      database = error ? `error:${error.code || 'unknown'}` : 'ok'
    } catch (error) {
      database = `error:${error.message}`
    }
  }
  res.json({ ok: true, service: 'k-entertainment', database, configured: isConfigured() })
})

router.get('/official', async (req, res, next) => {
  try {
    const payload = await cached('official', () =>
      withTimeout(buildSite(readClient(), 'official'), BUILD_TIMEOUT_MS, 'The database did not respond in time.')
    )
    res.json(payload)
  } catch (error) {
    next(error)
  }
})

router.get('/updates', async (req, res, next) => {
  try {
    const payload = await cached('updates', () =>
      withTimeout(buildSite(readClient(), 'updates'), BUILD_TIMEOUT_MS, 'The database did not respond in time.')
    )
    res.json(payload)
  } catch (error) {
    next(error)
  }
})

router.get('/artists/:slug', async (req, res, next) => {
  try {
    const db = readClient()
    const [artist] = await rows(db, 'artists', (q) => q.eq('slug', req.params.slug).limit(1))
    if (!artist) return res.status(404).json({ error: 'Artist not found' })
    const [groups, releases, memberships] = await Promise.all([
      rows(db, 'groups', (q) => q.eq('is_published', true)),
      rows(db, 'releases', (q) => q.eq('artist_id', artist.id).eq('is_published', true).order('release_date', { ascending: false })),
      rows(db, 'artist_memberships', (q) => q.eq('artist_id', artist.id))
    ])
    res.json({
      artist,
      group: groups.find((g) => g.id === artist.group_id) || null,
      releases,
      memberships
    })
  } catch (error) {
    next(error)
  }
})

router.get('/groups/:slug', async (req, res, next) => {
  try {
    const db = readClient()
    const [group] = await rows(db, 'groups', (q) => q.eq('slug', req.params.slug).limit(1))
    if (!group) return res.status(404).json({ error: 'Group not found' })
    const [artists, releases] = await Promise.all([
      rows(db, 'artists', (q) => q.eq('group_id', group.id).eq('is_published', true).order('sort_order')),
      rows(db, 'releases', (q) => q.eq('group_id', group.id).eq('is_published', true).order('release_date', { ascending: false }))
    ])
    res.json({ group, members: artists, releases })
  } catch (error) {
    next(error)
  }
})

router.get('/articles/:slug', async (req, res, next) => {
  try {
    const db = readClient()
    const [announcement] = await rows(db, 'announcements', (q) =>
      q.eq('slug', req.params.slug).eq('status', 'published').limit(1)
    )
    if (announcement) {
      const related = await rows(db, 'announcements', (q) =>
        q.eq('status', 'published').eq('category', announcement.category).neq('id', announcement.id).limit(4)
      )
      return res.json({ kind: 'announcement', article: announcement, related })
    }
    const [article] = await rows(db, 'news_articles', (q) =>
      q.eq('slug', req.params.slug).eq('status', 'published').limit(1)
    )
    if (!article) return res.status(404).json({ error: 'Article not found' })
    res.json({ kind: 'news', article, related: [] })
  } catch (error) {
    next(error)
  }
})

export default router
