import { config } from './config.js'
import { getAdminClient } from './supabase.js'

export function isPublicBucket(bucket) {
  return config.publicBuckets.includes(bucket)
}

export async function uploadFile({ bucket, path, buffer, contentType }) {
  const db = getAdminClient()
  if (!db) throw Object.assign(new Error('File storage is not configured yet.'), { status: 503 })
  const { error } = await db.storage.from(bucket).upload(path, buffer, {
    contentType,
    upsert: true
  })
  if (error) throw Object.assign(new Error(error.message), { status: 502 })
  if (isPublicBucket(bucket)) {
    const { data } = db.storage.from(bucket).getPublicUrl(path)
    return { path, url: data?.publicUrl || '' }
  }
  return { path, url: '' }
}

export async function removeFile(bucket, path) {
  const db = getAdminClient()
  if (!db || !path) return
  try {
    await db.storage.from(bucket).remove([path])
  } catch {
    /* cleanup must never break a request */
  }
}

/**
 * Turns a stored private path into a short-lived signed URL. Values that are
 * already absolute URLs (applicant-supplied links) pass through untouched.
 */
export async function signPath(path, expiresIn = 3600) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  const db = getAdminClient()
  if (!db) return ''
  const { data, error } = await db.storage
    .from(config.privateBucket)
    .createSignedUrl(path, expiresIn)
  if (error || !data) return ''
  return data.signedUrl
}

export async function hydrateApplication(application) {
  if (!application) return null
  const extra = Array.isArray(application.extra_files) ? application.extra_files : []
  return {
    ...application,
    profile_photo_url: await signPath(application.profile_photo_url),
    audition_video_url: await signPath(application.audition_video_url),
    extra_files: await Promise.all(
      extra.map(async (file) => ({
        ...file,
        url: await signPath(file?.path || file?.url || '')
      }))
    )
  }
}
