import express from 'express'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { requireAdmin, readSession, logActivity, isAdminEmail } from '../lib/auth.js'
import { getAdminClient } from '../lib/supabase.js'
import { RESOURCES, pickFields, validate, applyStatusRules, slugify, ASSET_REFERENCES } from '../lib/resources.js'
import { config, STORAGE_BUCKETS, canWrite, missingEnvironment } from '../lib/config.js'
import { publishDueContent, manilaToUtcIso } from '../lib/schedule.js'
import { invalidatePublicCache } from './public.js'

const router = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!config.allowedMime.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG and WEBP images are allowed'))
    }
    cb(null, true)
  }
})

const DATE_FIELDS = ['scheduled_for', 'published_at', 'starts_at', 'ends_at', 'debut_date', 'release_date', 'joined_at', 'left_at']

function normalizeDates(payload) {
  for (const field of DATE_FIELDS) {
    if (payload[field]) {
      const iso = manilaToUtcIso(payload[field])
      if (iso) payload[field] = iso
    }
  }
  return payload
}

async function uniqueSlug(db, table, base, currentId) {
  const root = slugify(base) || `item-${Date.now()}`
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`
    const { data } = await db.from(table).select('id').eq('slug', candidate).limit(1)
    if (!data || data.length === 0) return candidate
    if (currentId && data[0].id === currentId) return candidate
  }
  return `${root}-${Date.now()}`
}

function requireWritable(res) {
  if (!canWrite()) {
    res.status(503).json({
      error: 'The Supabase service role key is not configured, so changes cannot be saved.',
      missing: missingEnvironment()
    })
    return false
  }
  return true
}

// --- session / status (no admin guard on session) ---------------------
router.get('/session', async (req, res) => {
  const session = await readSession(req)
  res.json({ ...session, adminEmail: config.adminEmail, configured: canWrite() })
})

router.use(requireAdmin)

router.get('/status', async (req, res) => {
  const db = getAdminClient()
  let schema = 'unknown'
  if (db) {
    const { error } = await db.from('announcements').select('id').limit(1)
    schema = error ? (error.code || error.message) : 'ready'
  }
  res.json({
    configured: canWrite(),
    missing: missingEnvironment(),
    schema,
    adminEmail: config.adminEmail,
    timezone: config.timezone,
    buckets: STORAGE_BUCKETS,
    maxUploadBytes: config.maxUploadBytes
  })
})

// --- overview ---------------------------------------------------------
router.get('/overview', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  try {
    const counts = {}
    for (const table of ['artists', 'groups', 'discography', 'releases', 'events', 'announcements', 'news_articles', 'merchandise', 'media_assets']) {
      const { count } = await db.from(table).select('id', { count: 'exact', head: true })
      counts[table] = count || 0
    }
    const [drafts, scheduled, activity, notifications, publishing] = await Promise.all([
      db.from('announcements').select('id', { count: 'exact', head: true }).in('status', ['draft', 'scheduled']),
      db.from('announcements').select('id,title,status,scheduled_for,category').eq('status', 'scheduled').order('scheduled_for'),
      db.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(12),
      db.from('notifications').select('*').order('created_at', { ascending: false }).limit(6),
      db.from('publishing_log').select('*').order('created_at', { ascending: false }).limit(8)
    ])
    res.json({
      counts,
      pendingAnnouncements: drafts.count || 0,
      scheduled: scheduled.data || [],
      activity: activity.data || [],
      notifications: notifications.data || [],
      publishing: publishing.data || []
    })
  } catch (error) {
    next(error)
  }
})

// --- scheduled publishing --------------------------------------------
router.get('/schedule', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  try {
    const [announcements, news, log] = await Promise.all([
      db.from('announcements').select('id,title,category,status,scheduled_for,published_at').order('scheduled_for', { ascending: true }).limit(80),
      db.from('news_articles').select('id,title,category,status,scheduled_for,published_at').order('scheduled_for', { ascending: true }).limit(80),
      db.from('publishing_log').select('*').order('created_at', { ascending: false }).limit(30)
    ])
    res.json({
      announcements: announcements.data || [],
      news: news.data || [],
      log: log.data || [],
      timezone: config.timezone,
      serverTime: new Date().toISOString()
    })
  } catch (error) {
    next(error)
  }
})

router.post('/publish-due', async (req, res, next) => {
  if (!requireWritable(res)) return
  try {
    const result = await publishDueContent(getAdminClient(), { method: 'manual' })
    await logActivity(req, 'publish-due', 'publishing', null, { count: result.published.length })
    invalidatePublicCache()
    res.json(result)
  } catch (error) {
    next(error)
  }
})

// --- settings ---------------------------------------------------------
router.get('/settings', async (req, res, next) => {
  if (!requireWritable(res)) return
  try {
    const { data, error } = await getAdminClient().from('site_settings').select('*')
    if (error) throw new Error(error.message)
    res.json({ settings: Object.fromEntries((data || []).map((r) => [r.key, r.value || {}])) })
  } catch (error) {
    next(error)
  }
})

router.put('/settings/:key', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  const key = String(req.params.key)
  if (!['official', 'updates'].includes(key)) return res.status(400).json({ error: 'Unknown settings group' })
  try {
    const { data: existing } = await db.from('site_settings').select('value').eq('key', key).maybeSingle()
    const merged = { ...(existing?.value || {}), ...(req.body || {}) }
    const { data, error } = await db
      .from('site_settings')
      .upsert({ key, value: merged, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .select()
      .single()
    if (error) throw new Error(error.message)
    await logActivity(req, 'update-settings', 'site_settings', key)
    invalidatePublicCache()
    res.json({ setting: data })
  } catch (error) {
    next(error)
  }
})

// --- media library ----------------------------------------------------
router.get('/media', async (req, res, next) => {
  if (!requireWritable(res)) return
  try {
    let query = getAdminClient().from('media_assets').select('*').order('created_at', { ascending: false }).limit(300)
    if (req.query.bucket) query = query.eq('bucket', req.query.bucket)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    res.json({ media: data || [] })
  } catch (error) {
    next(error)
  }
})

router.post('/upload', (req, res) => {
  upload.single('file')(req, res, async (uploadError) => {
    if (uploadError) {
      const tooLarge = uploadError.code === 'LIMIT_FILE_SIZE'
      return res.status(400).json({
        error: tooLarge
          ? `Image is larger than ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB`
          : uploadError.message
      })
    }
    if (!requireWritable(res)) return
    const db = getAdminClient()
    const bucket = String(req.body.bucket || '')
    if (!STORAGE_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Unknown storage bucket' })
    }
    if (!req.file) return res.status(400).json({ error: 'No file received' })
    if (!config.allowedMime.includes(req.file.mimetype)) {
      return res.status(400).json({ error: 'Only JPG, PNG and WEBP images are allowed' })
    }

    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg'
    const now = new Date()
    const objectPath = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`

    try {
      const { error: storageError } = await db.storage.from(bucket).upload(objectPath, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '31536000',
        upsert: false
      })
      if (storageError) throw new Error(storageError.message)

      const { data: publicUrlData } = db.storage.from(bucket).getPublicUrl(objectPath)
      const publicUrl = publicUrlData?.publicUrl || null

      const { data: asset, error: dbError } = await db
        .from('media_assets')
        .insert({
          bucket,
          path: objectPath,
          public_url: publicUrl,
          mime_type: req.file.mimetype,
          size_bytes: req.file.size,
          uploaded_by: req.admin.email
        })
        .select()
        .single()
      if (dbError) throw new Error(dbError.message)

      await logActivity(req, 'upload-media', 'media_assets', asset.id, { bucket, path: objectPath })
      res.json({ asset, path: objectPath, bucket, publicUrl, url: publicUrl })
    } catch (error) {
      res.status(500).json({ error: `Upload failed: ${error.message}` })
    }
  })
})

async function assetInUse(db, bucket, path) {
  for (const ref of ASSET_REFERENCES) {
    const columns = [...(ref.columns || []), ...(ref.listColumns || [])]
    const { data, error } = await db.from(ref.table).select(['id', ...columns].join(',')).limit(2000)
    if (error) continue
    for (const row of data || []) {
      for (const column of ref.columns || []) {
        if (row[column] === path) return { table: ref.table, id: row.id, column }
      }
      for (const column of ref.listColumns || []) {
        const list = row[column]
        if (Array.isArray(list) && list.includes(path)) return { table: ref.table, id: row.id, column }
      }
    }
  }
  return null
}

router.delete('/media/:id', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  try {
    const { data: asset, error } = await db.from('media_assets').select('*').eq('id', req.params.id).maybeSingle()
    if (error) throw new Error(error.message)
    if (!asset) return res.status(404).json({ error: 'Media file not found' })

    const usage = await assetInUse(db, asset.bucket, asset.path)
    if (usage) {
      return res.status(409).json({
        error: `This image is still used by ${usage.table} (${usage.column}). Replace it there first.`
      })
    }

    const { error: removeError } = await db.storage.from(asset.bucket).remove([asset.path])
    if (removeError) throw new Error(removeError.message)
    await db.from('media_assets').delete().eq('id', asset.id)
    await logActivity(req, 'delete-media', 'media_assets', asset.id, { bucket: asset.bucket, path: asset.path })
    res.json({ deleted: true })
  } catch (error) {
    next(error)
  }
})

// --- user management --------------------------------------------------
router.get('/users', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  try {
    const { data, error } = await db.from('profiles').select('*').order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    let authUsers = []
    try {
      const { data: listed } = await db.auth.admin.listUsers({ page: 1, perPage: 100 })
      authUsers = (listed?.users || []).map((u) => ({
        id: u.id,
        email: u.email,
        last_sign_in_at: u.last_sign_in_at,
        created_at: u.created_at
      }))
    } catch {
      authUsers = []
    }
    res.json({ profiles: data || [], authUsers })
  } catch (error) {
    next(error)
  }
})

router.post('/users', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  const email = String(req.body.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ error: 'email is required' })
  const requestedRole = String(req.body.role || 'editor')
  const role = isAdminEmail(email) ? 'admin' : requestedRole === 'admin' ? 'editor' : requestedRole
  try {
    const { data: listed } = await db.auth.admin.listUsers({ page: 1, perPage: 200 })
    const user = (listed?.users || []).find((u) => String(u.email || '').toLowerCase() === email)
    if (!user) {
      return res.status(404).json({
        error: 'No Supabase account uses that email yet. Create the account in Supabase → Authentication → Users first.'
      })
    }
    const { data, error } = await db
      .from('profiles')
      .upsert(
        { id: user.id, email, full_name: req.body.full_name || null, role, is_active: true },
        { onConflict: 'id' }
      )
      .select()
      .single()
    if (error) throw new Error(error.message)
    await logActivity(req, 'upsert-user', 'profiles', user.id, { email, role })
    res.json({ profile: data })
  } catch (error) {
    next(error)
  }
})

router.patch('/users/:id', async (req, res, next) => {
  if (!requireWritable(res)) return
  const db = getAdminClient()
  try {
    const { data: existing } = await db.from('profiles').select('*').eq('id', req.params.id).maybeSingle()
    if (!existing) return res.status(404).json({ error: 'Profile not found' })
    const patch = {}
    if ('full_name' in req.body) patch.full_name = req.body.full_name || null
    if ('is_active' in req.body) patch.is_active = Boolean(req.body.is_active)
    if ('role' in req.body) {
      patch.role = isAdminEmail(existing.email) ? 'admin' : req.body.role === 'admin' ? 'editor' : req.body.role
    }
    const { data, error } = await db.from('profiles').update(patch).eq('id', req.params.id).select().single()
    if (error) throw new Error(error.message)
    await logActivity(req, 'update-user', 'profiles', req.params.id, patch)
    res.json({ profile: data })
  } catch (error) {
    next(error)
  }
})

router.get('/activity', async (req, res, next) => {
  if (!requireWritable(res)) return
  try {
    const { data, error } = await getAdminClient()
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw new Error(error.message)
    res.json({ activity: data || [] })
  } catch (error) {
    next(error)
  }
})

// --- generic resource CRUD -------------------------------------------
router.use('/:resource', (req, res, next) => {
  const resource = RESOURCES[req.params.resource]
  if (!resource) return res.status(404).json({ error: 'Unknown resource' })
  req.definition = resource
  next()
})

router.get('/:resource', async (req, res, next) => {
  if (!requireWritable(res)) return
  const resource = req.definition
  try {
    let query = getAdminClient().from(resource.table).select('*')
    for (const rule of resource.order || []) {
      query = query.order(rule.column, { ascending: rule.ascending !== false })
    }
    const limit = Math.min(Number(req.query.limit) || 300, 500)
    const { data, error } = await query.limit(limit)
    if (error) throw new Error(error.message)
    res.json({ items: data || [] })
  } catch (error) {
    next(error)
  }
})

router.post('/:resource', async (req, res, next) => {
  if (!requireWritable(res)) return
  const resource = req.definition
  const db = getAdminClient()
  try {
    const payload = normalizeDates(pickFields(resource, req.body))
    if (resource.slugFrom) {
      payload.slug = await uniqueSlug(db, resource.table, payload.slug || payload[resource.slugFrom])
    }
    if (resource.statusAware && !payload.status) payload.status = 'draft'
    if (resource.statusAware) payload.author_email = req.admin.email
    const errors = validate(resource, payload)
    if (errors.length) return res.status(400).json({ error: errors.join(', ') })
    const finalPayload = applyStatusRules(payload)

    const { data, error } = await db.from(resource.table).insert(finalPayload).select().single()
    if (error) throw new Error(error.message)
    await logActivity(req, `create-${req.params.resource}`, resource.table, data.id, { title: data.title || data.name })
    invalidatePublicCache()
    res.status(201).json({ item: data })
  } catch (error) {
    next(error)
  }
})

router.patch('/:resource/:id', async (req, res, next) => {
  if (!requireWritable(res)) return
  const resource = req.definition
  const db = getAdminClient()
  try {
    const { data: existing, error: readError } = await db.from(resource.table).select('*').eq('id', req.params.id).maybeSingle()
    if (readError) throw new Error(readError.message)
    if (!existing) return res.status(404).json({ error: `${resource.label} not found` })

    const payload = normalizeDates(pickFields(resource, req.body))
    if (resource.slugFrom && payload.slug) {
      payload.slug = await uniqueSlug(db, resource.table, payload.slug, existing.id)
    }
    const errors = validate(resource, payload, { partial: true })
    if (errors.length) return res.status(400).json({ error: errors.join(', ') })
    const finalPayload = applyStatusRules(payload, existing)
    if (resource.statusAware && !finalPayload.author_email) finalPayload.author_email = existing.author_email

    const { data, error } = await db.from(resource.table).update(finalPayload).eq('id', existing.id).select().single()
    if (error) throw new Error(error.message)

    if (finalPayload.status === 'published' && existing.status !== 'published') {
      await db.from('notifications').insert({
        title: `${resource.label} published`,
        body: `“${data.title || data.name}” is now live.`,
        level: 'success'
      })
    }
    await logActivity(req, `update-${req.params.resource}`, resource.table, existing.id, finalPayload)
    invalidatePublicCache()
    res.json({ item: data })
  } catch (error) {
    next(error)
  }
})

router.delete('/:resource/:id', async (req, res, next) => {
  if (!requireWritable(res)) return
  const resource = req.definition
  const db = getAdminClient()
  try {
    const { data: existing } = await db.from(resource.table).select('id,title,name').eq('id', req.params.id).maybeSingle()
    if (!existing) return res.status(404).json({ error: `${resource.label} not found` })
    const { error } = await db.from(resource.table).delete().eq('id', req.params.id)
    if (error) throw new Error(error.message)
    await logActivity(req, `delete-${req.params.resource}`, resource.table, existing.id, { title: existing.title || existing.name })
    invalidatePublicCache()
    res.json({ deleted: true })
  } catch (error) {
    next(error)
  }
})

export default router
