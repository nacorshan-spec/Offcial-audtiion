import { createClient } from '@supabase/supabase-js'
import { config, isConfigured } from './config.js'

let adminClient = null
let publicClient = null

/**
 * supabase-js always constructs a Realtime client, which throws when the
 * runtime has no global WebSocket (Node < 22). This server only uses REST and
 * Storage and never opens a realtime channel, so on such a runtime we hand it
 * an inert transport instead of letting the process die on its first query.
 * On Node 22+ (including the deployment image) behaviour is unchanged.
 */
class InertWebSocket {
  constructor() {
    this.readyState = 3
  }
  close() {}
  send() {}
  addEventListener() {}
  removeEventListener() {}
}

function clientOptions() {
  const options = {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  }
  if (typeof globalThis.WebSocket === 'undefined') {
    options.realtime = { transport: InertWebSocket }
  }
  return options
}

/**
 * Service-role client. Server only — bypasses RLS, used for writes,
 * media management and the scheduled publishing worker.
 */
export function getAdminClient() {
  if (!config.supabaseUrl || !config.supabaseServiceKey) return null
  if (!adminClient) {
    adminClient = createClient(
      config.supabaseUrl,
      config.supabaseServiceKey,
      clientOptions()
    )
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
    publicClient = createClient(config.supabaseUrl, key, clientOptions())
  }
  return publicClient
}

/** Public reads prefer the anon client, falling back to the service client. */
export function readClient() {
  return getPublicClient() || getAdminClient()
}

/**
 * Dedicated anon client for the password/OAuth sign-in calls the server makes on
 * behalf of a visitor. Separate instance so a signed-in visitor's tokens are
 * never mixed into another request's session.
 */
let anonAuthClient = null
export function getAnonClient() {
  const key = config.supabaseAnonKey
  if (!config.supabaseUrl || !key) return null
  if (!anonAuthClient) {
    anonAuthClient = createClient(config.supabaseUrl, key, clientOptions())
  }
  return anonAuthClient
}

export function storageConfigured() {
  return Boolean(config.supabaseUrl && config.supabaseServiceKey)
}

export { isConfigured }
