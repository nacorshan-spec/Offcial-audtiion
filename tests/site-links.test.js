import test from 'node:test'
import assert from 'node:assert/strict'

import { config, projectRefFromUrl, EXPECTED_SUPABASE_PROJECT } from '../server/lib/config.js'

// K Official and K— Updates are two separate public domains. Each site must
// link to the other using its own absolute address, never an internal route.
test('K— Updates link resolves to the exact published K— Updates domain', () => {
  assert.equal(config.updatesUrl, 'https://ke-pulse-hub.base44.app')
})

test('K Official link resolves to the exact published K Official domain', () => {
  assert.equal(config.officialUrl, 'https://k-entertainment.base44.app')
})

test('cross-site links are absolute external URLs, not internal routes', () => {
  for (const url of [config.officialUrl, config.updatesUrl]) {
    assert.match(url, /^https:\/\//)
    assert.doesNotMatch(url, /^\//)
  }
})

// Both websites must read from the same Supabase project.
test('Supabase project ref is derived from the project URL', () => {
  assert.equal(projectRefFromUrl('https://nlfzqowahwlmczjhumjm.supabase.co'), 'nlfzqowahwlmczjhumjm')
  assert.equal(projectRefFromUrl('https://nlfzqowahwlmczjhumjm.supabase.co/'), 'nlfzqowahwlmczjhumjm')
  assert.equal(projectRefFromUrl('https://other-project.supabase.co'), 'other-project')
  assert.equal(projectRefFromUrl(''), '')
})

test('the expected shared project is the K Entertainment project', () => {
  assert.equal(EXPECTED_SUPABASE_PROJECT, 'nlfzqowahwlmczjhumjm')
})
