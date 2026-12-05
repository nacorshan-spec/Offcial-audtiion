import { useEffect, useState } from 'react'
import { apiGet } from './api'

let cachedConfig = null

/** Public runtime config (site URLs, storage base URL, admin email). */
export function useSiteConfig() {
  const [config, setConfig] = useState(cachedConfig)

  useEffect(() => {
    if (cachedConfig) return
    let alive = true
    apiGet('/api/config')
      .then((payload) => {
        cachedConfig = payload
        if (alive) setConfig(payload)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return config
}

export function siteLinks(config) {
  return {
    // Both sites are separate public domains; the fallback must be the real
    // K Official address, never an internal route.
    official: config?.officialUrl || 'https://k-entertainment.base44.app',
    // The K— Updates link must resolve to the published K— Updates site from the
    // first paint, so it does not depend on the async /api/config response.
    updates: config?.updatesUrl || 'https://ke-pulse-hub.base44.app'
  }
}
