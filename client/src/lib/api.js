const BASE = '/api'

function parse(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function request(path, options = {}) {
  const isForm = options.body instanceof FormData
  const headers = isForm ? {} : { 'Content-Type': 'application/json' }
  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: { ...headers, ...(options.headers || {}) }
    })
  } catch {
    const error = new Error('Network unavailable. Check your connection and try again.')
    error.offline = true
    throw error
  }

  const data = parse(await response.text())

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}

export const get = (path) => request(path)
export const post = (path, body) =>
  request(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) })
export const put = (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) })
export const patch = (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) })
export const del = (path) => request(path, { method: 'DELETE' })

/** Multipart upload with real progress events (fetch cannot report upload progress). */
export function uploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE}${path}`)
    xhr.withCredentials = true
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return
      onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      const data = parse(xhr.responseText)
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data)
      } else {
        const error = new Error(data?.error || `Upload failed (${xhr.status})`)
        error.status = xhr.status
        error.data = data
        reject(error)
      }
    }
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'))
    xhr.send(formData)
  })
}
