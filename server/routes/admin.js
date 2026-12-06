import express from 'express'
import multer from 'multer'
import { config } from '../lib/config.js'
import { getAdminClient } from '../lib/supabase.js'
import { requireAdmin } from '../lib/auth.js'
import { fileExtension, slugify } from '../lib/domain.js'
import { hydrateApplication, isPublicBucket, uploadFile } from '../lib/storage.js'

const router = express.Router()
router.use(requireAdmin)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 }
})

const fail = (res, message, status = 400) => res.status(status).json({ error: message })

function pick(body, fields) {
  const out = {}
  for (const field of fields) {
    if (body?.[field] === undefined) continue
    const raw = body[field]
    out[field] = raw === '' || raw === null ? null : raw
  }
  return out
}

function num(value) {
  if (value === '' || value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

async function uniqueSlug(db, table, base, ignoreId = null) {
  const root = slugify(base) || `item-${Date.now()}`
  let candidate = root
  for (let attempt = 1; attempt < 40; attempt += 1) {
    let query = db.from(table).select('id').eq('slug', candidate)
    if (ignoreId) query = query.neq('id', ignoreId)
    const { data } = await query.maybeSingle()
    if (!data) return candidate
    candidate = `${root}-${attempt + 1}`
  }
  return `${root}-${Date.now()}`
}

router.get('/stats', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ setupRequired: true, stats: null })

  const count = async (table, apply) => {
    let query = db.from(table).select('id', { count: 'exact', head: true })
    if (apply) query = apply(query)
    const { count: value } = await query
    return value || 0
  }

  const [auditions, agencies, announcements, applications, profiles] = await Promise.all([
    db.from('auditions').select('*').order('created_at', { ascending: false }).limit(500),
    count('agencies'),
    count('announcements'),
    db
      .from('applications')
      .select('*,auditions(title,slug)')
      .order('created_at', { ascending: false })
      .limit(500),
    db.from('profiles').select('id,email,full_name,role,created_at').order('created_at', { ascending: false }).limit(10)
  ])

  if (auditions.error) return res.json({ setupRequired: true, stats: null })

  const auditionRows = auditions.data || []
  const applicationRows = applications.data || []
  const today = new Date().toISOString().slice(0, 10)
  const byStatus = (status) => applicationRows.filter((row) => row.status === status).length

  res.json({
    setupRequired: false,
    stats: {
      users: profiles.data?.length ? undefined : undefined,
      totalUsers: (profiles.data || []).length,
      totalAuditions: auditionRows.length,
      activeAuditions: auditionRows.filter(
        (row) => row.status === 'published' && (!row.deadline || String(row.deadline).slice(0, 10) >= today)
      ).length,
      expiredAuditions: auditionRows.filter(
        (row) => row.deadline && String(row.deadline).slice(0, 10) < today
      ).length,
      totalApplications: applicationRows.length,
      pending: byStatus('submitted'),
      underReview: byStatus('under_review'),
      shortlisted: byStatus('shortlisted'),
      accepted: byStatus('accepted'),
      rejected: byStatus('rejected'),
      agencies: agencies,
      announcements: announcements,
      recentRegistrations: profiles.data || [],
      recentApplications: applicationRows.slice(0, 8)
    }
  })
})

/* ------------------------------- auditions ------------------------------ */

router.get('/auditions', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ auditions: [] })
  const { data, error } = await db.from('auditions').select('*').order('created_at', { ascending: false })
  if (error) return res.json({ auditions: [], setupRequired: true })
  res.json({ auditions: data || [] })
})

const AUDITION_FIELDS = [
  'title',
  'agency_id',
  'agency_name',
  'description',
  'cover_image_url',
  'category',
  'country',
  'city',
  'mode',
  'opens_at',
  'deadline',
  'age_min',
  'age_max',
  'gender_requirement',
  'nationality_requirement',
  'required_documents',
  'instructions',
  'status',
  'featured'
]

function auditionPatch(body) {
  const patch = pick(body, AUDITION_FIELDS)
  if (patch.age_min !== undefined) patch.age_min = num(patch.age_min)
  if (patch.age_max !== undefined) patch.age_max = num(patch.age_max)
  if (patch.featured !== undefined) patch.featured = Boolean(patch.featured)
  if (patch.agency_id === '') patch.agency_id = null
  return patch
}

router.post('/auditions', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = auditionPatch(req.body)
  if (!patch.title) return fail(res, 'An audition title is required.')
  patch.slug = await uniqueSlug(db, 'auditions', patch.title)
  patch.status = patch.status || 'draft'

  const { data, error } = await db.from('auditions').insert(patch).select().maybeSingle()
  if (error) return fail(res, error.message)
  res.status(201).json({ audition: data })
})

router.put('/auditions/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = auditionPatch(req.body)
  if (patch.title) patch.slug = await uniqueSlug(db, 'auditions', patch.title, req.params.id)
  if (!Object.keys(patch).length) return fail(res, 'Nothing to update.')

  const { data, error } = await db
    .from('auditions')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  if (!data) return fail(res, 'Audition not found.', 404)
  res.json({ audition: data })
})

router.patch('/auditions/:id/flags', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = {}
  if (req.body?.status !== undefined) patch.status = String(req.body.status)
  if (req.body?.featured !== undefined) patch.featured = Boolean(req.body.featured)
  if (!Object.keys(patch).length) return fail(res, 'Nothing to update.')

  const { data, error } = await db
    .from('auditions')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  res.json({ audition: data })
})

router.delete('/auditions/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const { error } = await db.from('auditions').delete().eq('id', req.params.id)
  if (error) {
    return fail(res, 'This audition has applications attached, so it cannot be deleted. Unpublish it instead.', 409)
  }
  res.json({ ok: true })
})

/* ------------------------------ applications ---------------------------- */

const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'accepted', 'rejected']

router.get('/applications', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ applications: [] })

  const status = String(req.query.status || '').trim()
  const search = String(req.query.q || '').trim().toLowerCase()

  let query = db
    .from('applications')
    .select('*,auditions(title,slug,category,agency_name)')
    .order('created_at', { ascending: false })
    .limit(300)

  if (APPLICATION_STATUSES.includes(status)) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return res.json({ applications: [], setupRequired: true })

  let rows = data || []
  if (search) {
    rows = rows.filter((row) =>
      [row.full_name, row.email, row.country, row.category, row.auditions?.title]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search)
    )
  }

  res.json({ applications: rows, statuses: APPLICATION_STATUSES })
})

router.get('/applications/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const { data, error } = await db
    .from('applications')
    .select('*,auditions(title,slug,category,agency_name,deadline)')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !data) return fail(res, 'Application not found.', 404)

  const { data: notes } = await db
    .from('application_notes')
    .select('*')
    .eq('application_id', req.params.id)
    .order('created_at', { ascending: false })

  res.json({ application: await hydrateApplication(data), notes: notes || [] })
})

router.patch('/applications/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = {}
  if (req.body?.status !== undefined) {
    if (!APPLICATION_STATUSES.includes(req.body.status)) return fail(res, 'Unknown application status.')
    patch.status = req.body.status
  }
  if (req.body?.internal_note !== undefined) {
    patch.internal_note = String(req.body.internal_note || '').slice(0, 4000)
  }
  if (!Object.keys(patch).length) return fail(res, 'Nothing to update.')
  patch.reviewed_at = new Date().toISOString()
  patch.reviewed_by = req.user.email

  const { data, error } = await db
    .from('applications')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  res.json({ application: data })
})

router.post('/applications/:id/notes', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const note = String(req.body?.note || '').trim()
  if (!note) return fail(res, 'Write a note before saving.')

  const { data, error } = await db
    .from('application_notes')
    .insert({
      application_id: req.params.id,
      author_email: req.user.email,
      note: note.slice(0, 4000)
    })
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  res.status(201).json({ note: data })
})

/* -------------------------------- agencies ------------------------------ */

router.get('/agencies', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ agencies: [] })
  const { data, error } = await db.from('agencies').select('*').order('name')
  if (error) return res.json({ agencies: [], setupRequired: true })
  res.json({ agencies: data || [] })
})

const AGENCY_FIELDS = ['name', 'logo_url', 'description', 'country', 'website', 'status', 'featured']

router.post('/agencies', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = pick(req.body, AGENCY_FIELDS)
  if (!patch.name) return fail(res, 'An agency name is required.')
  patch.slug = await uniqueSlug(db, 'agencies', patch.name)
  patch.status = patch.status || 'published'
  if (patch.featured !== undefined) patch.featured = Boolean(patch.featured)

  const { data, error } = await db.from('agencies').insert(patch).select().maybeSingle()
  if (error) return fail(res, error.message)
  res.status(201).json({ agency: data })
})

router.put('/agencies/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = pick(req.body, AGENCY_FIELDS)
  if (patch.name) patch.slug = await uniqueSlug(db, 'agencies', patch.name, req.params.id)
  if (patch.featured !== undefined) patch.featured = Boolean(patch.featured)
  if (!Object.keys(patch).length) return fail(res, 'Nothing to update.')

  const { data, error } = await db
    .from('agencies')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  res.json({ agency: data })
})

router.delete('/agencies/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)
  const { error } = await db.from('agencies').delete().eq('id', req.params.id)
  if (error) return fail(res, error.message)
  res.json({ ok: true })
})

/* ----------------------------- announcements ---------------------------- */

router.get('/announcements', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ announcements: [] })
  const { data, error } = await db
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return res.json({ announcements: [], setupRequired: true })
  res.json({ announcements: data || [] })
})

const ANNOUNCEMENT_FIELDS = [
  'title',
  'category',
  'excerpt',
  'content',
  'cover_image_url',
  'status',
  'featured',
  'scheduled_for',
  'published_at'
]

router.post('/announcements', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = pick(req.body, ANNOUNCEMENT_FIELDS)
  if (!patch.title) return fail(res, 'An announcement title is required.')
  patch.slug = await uniqueSlug(db, 'announcements', patch.title)
  patch.status = patch.status || 'draft'
  if (patch.featured !== undefined) patch.featured = Boolean(patch.featured)
  if (patch.status === 'published' && !patch.published_at) {
    patch.published_at = patch.scheduled_for || new Date().toISOString()
  }

  const { data, error } = await db.from('announcements').insert(patch).select().maybeSingle()
  if (error) return fail(res, error.message)
  res.status(201).json({ announcement: data })
})

router.put('/announcements/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const patch = pick(req.body, ANNOUNCEMENT_FIELDS)
  if (patch.title) patch.slug = await uniqueSlug(db, 'announcements', patch.title, req.params.id)
  if (patch.featured !== undefined) patch.featured = Boolean(patch.featured)
  if (patch.status === 'published' && !patch.published_at) {
    patch.published_at = patch.scheduled_for || new Date().toISOString()
  }
  if (!Object.keys(patch).length) return fail(res, 'Nothing to update.')

  const { data, error } = await db
    .from('announcements')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .maybeSingle()

  if (error) return fail(res, error.message)
  res.json({ announcement: data })
})

router.delete('/announcements/:id', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)
  const { error } = await db.from('announcements').delete().eq('id', req.params.id)
  if (error) return fail(res, error.message)
  res.json({ ok: true })
})

/* ------------------------------- settings ------------------------------- */

router.get('/settings', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ settings: {} })
  const { data, error } = await db.from('website_settings').select('key,value')
  if (error) return res.json({ settings: {}, setupRequired: true })
  const settings = {}
  for (const row of data || []) settings[row.key] = row.value
  res.json({ settings })
})

router.put('/settings', async (req, res) => {
  const db = getAdminClient()
  if (!db) return fail(res, 'The database is not configured yet.', 503)

  const entries = Object.entries(req.body?.settings || {})
  if (!entries.length) return fail(res, 'Nothing to update.')

  const rows = entries.map(([key, value]) => ({
    key: String(key).slice(0, 120),
    value: value === null || value === undefined ? null : String(value).slice(0, 8000),
    updated_at: new Date().toISOString()
  }))

  const { error } = await db.from('website_settings').upsert(rows, { onConflict: 'key' })
  if (error) return fail(res, error.message)
  res.json({ ok: true })
})

/* -------------------------------- uploads ------------------------------- */

router.post('/upload', upload.single('file'), async (req, res) => {
  const file = req.file
  if (!file) return fail(res, 'Choose a file to upload.')

  const bucket = String(req.body?.bucket || 'audition-banners')
  if (!isPublicBucket(bucket)) return fail(res, 'Unknown upload target.', 400)

  const allowed = [...config.allowedImageMime, ...config.allowedDocMime]
  if (!allowed.includes(file.mimetype)) {
    return fail(res, 'Upload a JPG, PNG, WEBP or PDF file.', 415)
  }

  const ext = fileExtension(file.originalname, 'bin')
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  try {
    const stored = await uploadFile({
      bucket,
      path,
      buffer: file.buffer,
      contentType: file.mimetype
    })
    res.status(201).json({ url: stored.url, path: stored.path, bucket })
  } catch (error) {
    fail(res, error.message || 'Upload failed.', 502)
  }
})

/* --------------------------------- users -------------------------------- */

router.get('/users', async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ users: [] })

  const { data, error } = await db
    .from('profiles')
    .select('id,email,full_name,role,country,city,created_at')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) return res.json({ users: [], setupRequired: true })
  res.json({ users: data || [] })
})

export default router
