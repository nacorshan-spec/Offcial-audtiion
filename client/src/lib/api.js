import { useCallback, useEffect, useState } from 'react'

const CACHE_TTL_MS = 20_000
const REQUEST_TIMEOUT_MS = 15_000
const cache = new Map()

export function clearApiCache() {
  cache.clear()
}

async function request(path, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
      ...options
    })
  } catch (error) {
    clearTimeout(timer)
    if (error?.name === 'AbortError') {
      const timeout = new Error('The server took too long to respond. Please try again.')
      timeout.status = 504
      throw timeout
    }
    throw error
  }
  clearTimeout(timer)
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { error: text }
  }
  if (!response.ok) {
    const error = new Error(body?.error || `Request failed (${response.status})`)
    error.status = response.status
    error.body = body
    throw error
  }
  return body
}

export function apiGet(path, { force = false } = {}) {
  const hit = cache.get(path)
  if (!force && hit && hit.expiresAt > Date.now()) return hit.promise
  const promise = request(path)
  cache.set(path, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => cache.delete(path))
  return promise
}

/** Shared loader so both websites never fire duplicate requests for the same data. */
export function useApi(path) {
  const [state, setState] = useState(() => {
    const hit = cache.get(path)
    return { data: null, error: null, loading: true, fromCache: Boolean(hit) }
  })

  const load = useCallback(
    (force) => {
      let alive = true
      setState((prev) => ({ ...prev, loading: true, error: null }))
      apiGet(path, { force })
        .then((data) => {
          if (alive) setState({ data, error: null, loading: false, fromCache: false })
        })
        .catch((error) => {
          if (alive) setState({ data: null, error, loading: false, fromCache: false })
        })
      return () => {
        alive = false
      }
    },
    [path]
  )

  useEffect(() => {
    const cancel = load(false)
    return cancel
  }, [load])

  return { ...state, reload: () => load(true) }
}

export async function adminRequest(token, path, options = {}) {
  const { method = 'GET', body } = options
  return request(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
}

export async function adminUpload(token, { file, bucket, onProgress }) {
  const form = new FormData()
  form.append('bucket', bucket)
  form.append('file', file)

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/admin/upload')
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let body = null
      try {
        body = JSON.parse(xhr.responseText || 'null')
      } catch {
        body = { error: xhr.responseText }
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body)
      else reject(new Error(body?.error || `Upload failed (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('Upload failed — network error'))
    xhr.send(form)
  })
}

export { request }
