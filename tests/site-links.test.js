import test from 'node:test'
import assert from 'node:assert/strict'

import { config } from '../server/lib/config.js'

// The K— Updates link in the K Official header must point at the exact
// published K— Updates address, not an internal route.
test('K— Updates link resolves to the exact published K— Updates URL', () => {
  assert.equal(config.updatesUrl, 'https://ke-pulse-hub.base44.app')
})

// K Official stays reachable inside the rebuilt site so the newsroom can
// always return to it.
test('K Official link stays internal to the rebuilt site', () => {
  assert.equal(config.officialUrl, '/')
})
