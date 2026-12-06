import express from 'express'
import multer from 'multer'
import { config } from '../lib/config.js'
import { getAdminClient } from '../lib/supabase.js'
import { requireUser, resolveSession, isAdminEmail } from '../lib/auth.js'
import { fileExtension, validateApplication } from '../lib/domain.js'
import { hydrateApplication, uploadFile } from '../lib/storage.js'

const router = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 5 }
})

const fields = upload.fields([
  { name: 'profile_photo', maxCount: 1 },
  { name: 'audition_video', maxCount: 1 },
  { name: 'extra_files', maxCount: 3 }
])

function badRequest(res, message, status = 400, extra = {}) {
  return res.status(status).json({ error: message, ...extra })
}

function checkMime(file, allowed, label) {
  if (!file) return ''
  if (!allowed.includes(file.mimetype)) {
    return `${label} must be one of: ${allowed.map((m) => m.split('/')[1].toUpperCase()).join(', ')}.`
  }
  if (file.size > config.maxUploadBytes) {
    return `${label} is larger than ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB.`
  }
  return ''
}

async function storePrivate(userId, file, prefix) {
  const ext = fileExtension(file.originalname, 'bin')
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  await uploadFile({
    bucket: config.privateBucket,
    path,
    buffer: file.buffer,
    contentType: file.mimetype
  })
  return path
}

/** Submit an application. One per applicant per audition, enforced by the DB too. */
router.post('/applications', requireUser, (req, res, next) => {
  fields(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return badRequest(res, `Each file must be ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB or smaller.`, 413)
      }
      return badRequest(res, error.message || 'Upload failed.')
    }
    next()
  })
}, async (req, res) => {
  const db = getAdminClient()
  if (!db) return badRequest(res, 'The database is not configured yet.', 503)

  const auditionId = String(req.body?.audition_id || '')
  if (!auditionId) return badRequest(res, 'Choose an audition before submitting.')

  const { data: audition, error: auditionError } = await db
    .from('auditions')
    .select('*')
    .eq('id', auditionId)
    .maybeSingle()

  if (auditionError) {
    return badRequest(res, 'The audition database is not ready yet.', 503)
  }
  if (!audition || audition.status !== 'published') {
    return badRequest(res, 'This audition is not accepting applications.', 404)
  }
  const today = new Date().toISOString().slice(0, 10)
  if (audition.deadline && String(audition.deadline).slice(0, 10) < today) {
    return badRequest(res, 'The deadline for this audition has passed.', 409, { code: 'expired' })
  }

  const { ok, errors, value } = validateApplication(req.body)
  if (!ok) return badRequest(res, 'Please correct the highlighted fields.', 422, { fields: errors })

  const profilePhoto = req.files?.profile_photo?.[0]
  const auditionVideo = req.files?.audition_video?.[0]
  const extras = req.files?.extra_files || []

  const photoError = checkMime(profilePhoto, config.allowedImageMime, 'Profile photo')
  if (photoError) return badRequest(res, photoError, 422, { fields: { profile_photo: photoError } })

  const videoError = checkMime(
    auditionVideo,
    [...config.allowedVideoMime, ...config.allowedImageMime],
    'Audition video'
  )
  if (videoError) return badRequest(res, videoError, 422, { fields: { audition_video: videoError } })

  const extraAllowed = [...config.allowedImageMime, ...config.allowedVideoMime, ...config.allowedDocMime]
  for (const file of extras) {
    const extraError = checkMime(file, extraAllowed, 'Supporting file')
    if (extraError) return badRequest(res, extraError, 422, { fields: { extra_files: extraError } })
  }

  if (!profilePhoto && !value.introduction) {
    return badRequest(res, 'Add a profile photo or an introduction.', 422)
  }

  // Duplicate prevention: explicit check plus the unique constraint below.
  const { data: existing } = await db
    .from('applications')
    .select('id,status')
    .eq('audition_id', auditionId)
    .eq('applicant_id', req.user.id)
    .maybeSingle()

  if (existing) {
    return badRequest(res, 'You have already applied to this audition.', 409, {
      code: 'duplicate',
      applicationId: existing.id
    })
  }

  let photoPath = ''
  let videoPath = ''
  const extraFiles = []

  try {
    if (profilePhoto) photoPath = await storePrivate(req.user.id, profilePhoto, 'photo')
    if (auditionVideo) videoPath = await storePrivate(req.user.id, auditionVideo, 'video')
    for (const [index, file] of extras.entries()) {
      const path = await storePrivate(req.user.id, file, `extra-${index}`)
      extraFiles.push({
        path,
        name: String(file.originalname || '').slice(0, 160),
        size: file.size,
        type: file.mimetype
      })
    }

    const { data: created, error } = await db
      .from('applications')
      .insert({
        audition_id: auditionId,
        applicant_id: req.user.id,
        applicant_email: req.user.email,
        full_name: value.full_name,
        date_of_birth: value.date_of_birth,
        nationality: value.nationality,
        gender: value.gender || null,
        email: value.email,
        phone: value.phone,
        country: value.country,
        city: value.city || null,
        category: value.category || audition.category,
        introduction: value.introduction,
        experience: value.experience || null,
        profile_photo_url: photoPath || null,
        audition_video_url: videoPath || null,
        extra_files: extraFiles,
        status: 'submitted'
      })
      .select()
      .maybeSingle()

    if (error) {
      if (String(error.code) === '23505') {
        return badRequest(res, 'You have already applied to this audition.', 409, { code: 'duplicate' })
      }
      return badRequest(res, error.message, 400)
    }

    return res.status(201).json({
      ok: true,
      application: {
        id: created.id,
        status: created.status,
        audition: { id: audition.id, title: audition.title, slug: audition.slug }
      },
      message: 'Application submitted. Track its status in your dashboard.'
    })
  } catch (error) {
    return badRequest(res, error.message || 'We could not save your application. Please try again.', 502)
  }
})

/** The signed-in applicant's own applications only. */
router.get('/applications/mine', requireUser, async (req, res) => {
  const db = getAdminClient()
  if (!db) return res.json({ applications: [] })

  const { data, error } = await db
    .from('applications')
    .select('*,auditions(title,slug,deadline,category,agency_name,cover_image_url)')
    .eq('applicant_id', req.user.id)
    .order('created_at', { ascending: false })

  if (error) return res.json({ applications: [], setupRequired: true })

  const applications = await Promise.all(
    (data || []).map(async (row) => {
      const hydrated = await hydrateApplication(row)
      const audition = hydrated.auditions || null
      return {
        ...hydrated,
        auditions: undefined,
        audition_title: audition?.title || 'Audition',
        audition_slug: audition?.slug || '',
        audition_deadline: audition?.deadline || null,
        audition_category: audition?.category || row.category,
        agency_name: audition?.agency_name || ''
      }
    })
  )

  res.json({ applications })
})

router.get('/applications/:id', async (req, res) => {
  const session = await resolveSession(req, res)
  if (!session.authenticated) return badRequest(res, 'Sign in to continue.', 401)

  const db = getAdminClient()
  if (!db) return badRequest(res, 'The database is not configured yet.', 503)

  const { data, error } = await db
    .from('applications')
    .select('*,auditions(title,slug,deadline,category,agency_name)')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !data) return badRequest(res, 'Application not found.', 404)

  const admin = isAdminEmail(session.user.email)
  if (!admin && data.applicant_id !== session.user.id) {
    return badRequest(res, 'Application not found.', 404)
  }

  const application = await hydrateApplication(data)
  res.json({ application, admin })
})

export default router
