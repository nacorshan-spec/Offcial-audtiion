import express from 'express'
import { getAdminClient, readClient } from '../lib/supabase.js'
import { applyFilters, CATEGORIES, cleanFilters, sortAuditions, withState } from '../lib/domain.js'

const router = express.Router()

const SETUP_HINT =
  'The K-GLOBAL AUDITION schema has not been applied to this Supabase project yet.'

function settingsToObject(rows) {
  const out = {}
  for (const row of rows || []) out[row.key] = row.value
  return out
}

async function loadSettings() {
  const db = readClient()
  if (!db) return { settings: {}, error: SETUP_HINT }
  const { data, error } = await db.from('website_settings').select('key,value')
  if (error) return { settings: {}, error: SETUP_HINT }
  return { settings: settingsToObject(data), error: null }
}

/** Everything the homepage needs in one request. */
router.get('/home', async (req, res) => {
  const db = readClient()
  if (!db) return res.json({ setupRequired: true, error: SETUP_HINT, settings: {} })

  const [settingsResult, auditionsResult, agenciesResult, announcementsResult] = await Promise.all([
    loadSettings(),
    db.from('auditions').select('*').eq('status', 'published').order('created_at', { ascending: false }).limit(60),
    db.from('agencies').select('*').eq('status', 'published').order('featured', { ascending: false }).limit(8),
    db
      .from('announcements')
      .select('*')
      .eq('status', 'published')
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(4)
  ])

  if (auditionsResult.error) {
    return res.json({ setupRequired: true, error: SETUP_HINT, settings: settingsResult.settings })
  }

  const all = (auditionsResult.data || []).map((row) => withState(row))
  const open = all.filter((row) => row.state === 'open')

  res.json({
    setupRequired: false,
    settings: settingsResult.settings,
    categories: CATEGORIES,
    featured: all.filter((row) => row.featured && row.state === 'open').slice(0, 3),
    latest: all.slice(0, 6),
    upcoming: all.filter((row) => row.state === 'upcoming').slice(0, 3),
    openCount: open.length,
    countries: [...new Set(all.map((row) => row.country).filter(Boolean))].sort(),
    agencies: agenciesResult.data || [],
    announcements: (announcementsResult.data || []).filter(
      (row) => !row.published_at || new Date(row.published_at) <= new Date()
    )
  })
})

router.get('/auditions', async (req, res) => {
  const db = readClient()
  if (!db) return res.json({ auditions: [], setupRequired: true, error: SETUP_HINT })

  const { data, error } = await db
    .from('auditions')
    .select('*')
    .eq('status', 'published')
    .order('created_at', { ascending: false })

  if (error) return res.json({ auditions: [], setupRequired: true, error: SETUP_HINT })

  const filters = cleanFilters(req.query)
  const filtered = sortAuditions(applyFilters(data || [], filters), filters.sort)

  res.json({
    auditions: filtered,
    total: filtered.length,
    filters,
    categories: CATEGORIES,
    countries: [...new Set((data || []).map((row) => row.country).filter(Boolean))].sort(),
    agencies: [
      ...new Set((data || []).map((row) => row.agency_name).filter(Boolean))
    ].sort()
  })
})

router.get('/auditions/:slug', async (req, res) => {
  const db = readClient()
  if (!db) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })

  const { data, error } = await db
    .from('auditions')
    .select('*')
    .eq('slug', req.params.slug)
    .eq('status', 'published')
    .maybeSingle()

  if (error) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })
  if (!data) return res.status(404).json({ error: 'This audition could not be found.' })

  const audition = withState(data)

  // View counting is best-effort and must never delay the response.
  const admin = getAdminClient()
  if (admin) {
    admin
      .from('auditions')
      .update({ views: (data.views || 0) + 1 })
      .eq('id', data.id)
      .then(() => {})
      .catch(() => {})
  }

  const { data: related } = await db
    .from('auditions')
    .select('*')
    .eq('status', 'published')
    .eq('category', data.category)
    .neq('id', data.id)
    .limit(3)

  res.json({
    audition,
    related: (related || []).map((row) => withState(row))
  })
})

router.get('/agencies', async (req, res) => {
  const db = readClient()
  if (!db) return res.json({ agencies: [], setupRequired: true, error: SETUP_HINT })

  const { data, error } = await db
    .from('agencies')
    .select('*')
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('name')

  if (error) return res.json({ agencies: [], setupRequired: true, error: SETUP_HINT })

  const { data: auditions } = await db
    .from('auditions')
    .select('id,agency_id,agency_name,status,deadline,opens_at,title,slug')
    .eq('status', 'published')

  const counts = new Map()
  for (const row of auditions || []) {
    const key = row.agency_id || row.agency_name
    if (!key) continue
    const state = withState(row).state
    if (state !== 'open') continue
    counts.set(key, (counts.get(key) || 0) + 1)
  }

  res.json({
    agencies: (data || []).map((row) => ({
      ...row,
      open_auditions: counts.get(row.id) || counts.get(row.name) || 0
    }))
  })
})

router.get('/agencies/:slug', async (req, res) => {
  const db = readClient()
  if (!db) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })

  const { data, error } = await db
    .from('agencies')
    .select('*')
    .eq('slug', req.params.slug)
    .eq('status', 'published')
    .maybeSingle()

  if (error) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })
  if (!data) return res.status(404).json({ error: 'This agency could not be found.' })

  const { data: auditions } = await db
    .from('auditions')
    .select('*')
    .eq('status', 'published')
    .or(`agency_id.eq.${data.id},agency_name.eq.${data.name}`)

  res.json({ agency: data, auditions: (auditions || []).map((row) => withState(row)) })
})

router.get('/announcements', async (req, res) => {
  const db = readClient()
  if (!db) return res.json({ announcements: [], setupRequired: true, error: SETUP_HINT })

  const { data, error } = await db
    .from('announcements')
    .select('*')
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('published_at', { ascending: false, nullsFirst: false })

  if (error) return res.json({ announcements: [], setupRequired: true, error: SETUP_HINT })

  res.json({
    announcements: (data || []).filter(
      (row) => !row.published_at || new Date(row.published_at) <= new Date()
    )
  })
})

router.get('/announcements/:slug', async (req, res) => {
  const db = readClient()
  if (!db) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })

  const { data, error } = await db
    .from('announcements')
    .select('*')
    .eq('slug', req.params.slug)
    .eq('status', 'published')
    .maybeSingle()

  if (error) return res.status(503).json({ error: SETUP_HINT, setupRequired: true })
  if (!data) return res.status(404).json({ error: 'This announcement could not be found.' })
  res.json({ announcement: data })
})

router.get('/settings', async (req, res) => {
  const { settings, error } = await loadSettings()
  res.json({ settings, setupRequired: Boolean(error), error })
})

export default router
