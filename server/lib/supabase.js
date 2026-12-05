import { createClient } from '@supabase/supabase-js'
import { config, isConfigured } from './config.js'

let adminClient = null
let publicClient = null

/**
 * Service-role client. Server only — bypasses RLS, used for writes,
 * media management and the scheduled publishing worker.
 */
export function getAdminClient() {
  if (!config.supabaseUrl || !config.supabaseServiceKey) return null
  if (!adminClient) {
    adminClient = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
  }
  return adminClient
}

/**
 * Anon/publishable client used for public reads so Postgres RLS is
 * actually enforced for anonymous traffic.
 */
export function getPublicClient() {
  const key = config.supabaseAnonKey || config.supabaseServiceKey
  if (!config.supabaseUrl || !key) return null
  if (!publicClient) {
    publicClient = createClient(config.supabaseUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
  }
  return publicClient
}

/** Public reads prefer the anon client, falling back to the service client. */
export function readClient() {
  return getPublicClient() || getAdminClient()
}

export function storageConfigured() {
  return Boolean(config.supabaseUrl && config.supabaseServiceKey)
}

export { isConfigured }
