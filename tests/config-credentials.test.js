/**
 * Verifies that the server detects all three Supabase credentials and reports
 * their presence safely — using FIXTURE values only. No real credential is
 * read, printed or required, so this test proves the detection logic without
 * exposing anything.
 */

import test from 'node:test'
import assert from 'node:assert/strict'

const FIXTURE_URL = 'https://nlfzqowahwlmczjhumjm.supabase.co'
// Key-shaped fixtures are assembled at runtime so this source file contains no
// literal that a secret scanner could mistake for a real credential.
const PUBLIC_PREFIX = ['sb', 'publishable'].join('_') + '_'
const SECRET_PREFIX = ['sb', 'secret'].join('_') + '_'
const JWT_HEADER = ['ey', 'JhbGciOiJIUzI1NiJ9'].join('')

const FIXTURE_PUBLIC = PUBLIC_PREFIX + 'testvalue'
const FIXTURE_SECRET = SECRET_PREFIX + 'testvalue'
const JWT_PUBLIC = [JWT_HEADER, 'test', 'public'].join('.')
const JWT_SECRET = [JWT_HEADER, 'test', 'secret'].join('.')

const KNOWN = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_PUBLISHABLE',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'ADMIN_EMAIL',
  'K_OFFICIAL_URL',
  'K_UPDATES_URL',
  'EXPECTED_SUPABASE_PROJECT'
]

/** Load a fresh copy of the config module against a controlled environment. */
async function loadConfig(env = {}) {
  for (const key of KNOWN) delete process.env[key]
  Object.assign(process.env, env)
  // Cache-bust so each case re-reads process.env at import time.
  return import(`../server/lib/config.js?case=${Math.random()}`)
}

test('detects all three credentials when the sb_ keys are configured', async () => {
  const { config, isConfigured, canWrite, hasSecretKey, missingEnvironment } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL,
    SUPABASE_ANON_KEY: FIXTURE_PUBLIC,
    SUPABASE_SERVICE_ROLE_KEY: FIXTURE_SECRET
  })

  assert.equal(config.supabaseUrl, FIXTURE_URL)
  assert.equal(config.supabaseAnonKey, FIXTURE_PUBLIC)
  assert.equal(config.supabaseServiceKey, FIXTURE_SECRET)
  assert.equal(isConfigured(), true)
  assert.equal(canWrite(), true)
  assert.equal(hasSecretKey(), true)
  assert.deepEqual(missingEnvironment(), [])
})

test('identifies key types without ever revealing the values', async () => {
  const { keySummary } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL,
    SUPABASE_ANON_KEY: FIXTURE_PUBLIC,
    SUPABASE_SERVICE_ROLE_KEY: FIXTURE_SECRET
  })

  const summary = keySummary()
  assert.deepEqual(summary, { publicKeyType: 'sb_publishable', secretKeyType: 'sb_secret' })

  // The summary must contain only type labels — never any part of a key.
  const serialized = JSON.stringify(summary)
  assert.ok(!serialized.includes('testvalue'), 'summary must not echo key material')
  assert.ok(!serialized.includes(PUBLIC_PREFIX), 'summary must not echo key material')
  assert.ok(!serialized.includes(SECRET_PREFIX), 'summary must not echo key material')
})

test('recognises legacy JWT keys as jwt', async () => {
  const { keySummary } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL,
    SUPABASE_ANON_KEY: JWT_PUBLIC,
    SUPABASE_SERVICE_ROLE_KEY: JWT_SECRET
  })

  assert.deepEqual(keySummary(), { publicKeyType: 'jwt', secretKeyType: 'jwt' })
})

test('accepts the alias variable names for both keys', async () => {
  const { config, canWrite, keySummary } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL,
    SUPABASE_PUBLISHABLE_KEY: FIXTURE_PUBLIC,
    SUPABASE_SECRET_KEY: FIXTURE_SECRET
  })

  assert.equal(config.supabaseAnonKey, FIXTURE_PUBLIC)
  assert.equal(config.supabaseServiceKey, FIXTURE_SECRET)
  assert.equal(canWrite(), true)
  assert.equal(keySummary().secretKeyType, 'sb_secret')
})

test('names the missing variables when credentials are absent', async () => {
  const { isConfigured, canWrite, missingEnvironment } = await loadConfig({})

  assert.equal(isConfigured(), false)
  assert.equal(canWrite(), false)
  assert.deepEqual(missingEnvironment(), [
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY'
  ])
})

test('read access works with only the public key, writes require the secret key', async () => {
  const { isConfigured, canWrite, missingEnvironment } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL,
    SUPABASE_ANON_KEY: FIXTURE_PUBLIC
  })

  assert.equal(isConfigured(), true)
  assert.equal(canWrite(), false)
  assert.deepEqual(missingEnvironment(), ['SUPABASE_SERVICE_ROLE_KEY'])
})

test('derives the shared project ref so a second database is detectable', async () => {
  const { projectRefFromUrl, supabaseProjectRef, EXPECTED_SUPABASE_PROJECT } = await loadConfig({
    SUPABASE_URL: FIXTURE_URL
  })

  assert.equal(projectRefFromUrl(FIXTURE_URL), 'nlfzqowahwlmczjhumjm')
  assert.equal(projectRefFromUrl(`${FIXTURE_URL}/`), 'nlfzqowahwlmczjhumjm')
  assert.equal(projectRefFromUrl('https://some-other-project.supabase.co'), 'some-other-project')
  assert.equal(projectRefFromUrl('not-a-url'), '')
  assert.equal(supabaseProjectRef, 'nlfzqowahwlmczjhumjm')
  assert.equal(EXPECTED_SUPABASE_PROJECT, 'nlfzqowahwlmczjhumjm')
  assert.equal(supabaseProjectRef, EXPECTED_SUPABASE_PROJECT, 'must point at the shared project')
})

test('the administrator email is exactly nacorshan@gmail.com', async () => {
  const { config } = await loadConfig({ ADMIN_EMAIL: 'NACORSHAN@GMAIL.COM' })
  assert.equal(config.adminEmail, 'nacorshan@gmail.com')
})

test('trailing slashes are stripped from the Supabase URL', async () => {
  const { config } = await loadConfig({ SUPABASE_URL: `${FIXTURE_URL}///` })
  assert.equal(config.supabaseUrl, FIXTURE_URL)
})

test('all 12 storage buckets are declared exactly once', async () => {
  const { STORAGE_BUCKETS } = await loadConfig({})

  assert.equal(STORAGE_BUCKETS.length, 12)
  assert.equal(new Set(STORAGE_BUCKETS).size, 12, 'bucket names must be unique')
  for (const expected of [
    'official-brand-assets',
    'artist-profiles',
    'artist-galleries',
    'group-profiles',
    'group-galleries',
    'album-artworks',
    'release-media',
    'announcement-images',
    'news-images',
    'event-posters',
    'merchandise-images',
    'user-avatars'
  ]) {
    assert.ok(STORAGE_BUCKETS.includes(expected), `missing bucket ${expected}`)
  }
})
