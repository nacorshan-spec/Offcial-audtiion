import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isDue,
  manilaToUtcIso,
  publishDueContent,
  utcIsoToManilaInput
} from '../server/lib/schedule.js'
import { slugify } from '../server/lib/resources.js'

/** Minimal supabase-like client: no network, records every operation. */
function fakeDb(scheduledByTable = {}) {
  const calls = []
  return {
    calls,
    from(table) {
      const state = { table, op: 'select' }
      const builder = {
        select() {
          state.op = 'select'
          return builder
        },
        eq(column, value) {
          state[column] = value
          return builder
        },
        lte(column, value) {
          state.lte = [column, value]
          return builder
        },
        update(patch) {
          state.op = 'update'
          state.patch = patch
          return builder
        },
        insert(row) {
          calls.push({ ...state, op: 'insert', row })
          return Promise.resolve({ error: null })
        },
        then(resolve) {
          calls.push({ ...state })
          let data = null
          if (state.op === 'select') {
            // Apply the same filters the real database would apply.
            data = (scheduledByTable[table] || []).filter((row) => {
              if (state.status && row.status !== state.status) return false
              if (state.lte) {
                const [column, value] = state.lte
                if (!row[column] || new Date(row[column]).getTime() > new Date(value).getTime()) return false
              }
              return true
            })
          }
          return Promise.resolve({ data, error: null }).then(resolve)
        }
      }
      return builder
    }
  }
}

test('manila wall clock converts to UTC with the +08:00 offset', () => {
  assert.equal(manilaToUtcIso('2026-03-01T09:30'), '2026-03-01T01:30:00.000Z')
  assert.equal(manilaToUtcIso('2026-03-01T00:00'), '2026-02-28T16:00:00.000Z')
  assert.equal(manilaToUtcIso(''), null)
  assert.equal(manilaToUtcIso(null), null)
})

test('UTC timestamps render back into Manila wall clock for the admin form', () => {
  assert.equal(utcIsoToManilaInput('2026-03-01T01:30:00.000Z'), '2026-03-01T09:30')
  assert.equal(utcIsoToManilaInput(null), '')
})

test('a scheduled row is only due once its time has passed', () => {
  const now = new Date('2026-03-01T01:00:00.000Z')
  assert.equal(isDue({ status: 'scheduled', scheduled_for: '2026-03-01T00:59:00.000Z' }, now), true)
  assert.equal(isDue({ status: 'scheduled', scheduled_for: '2026-03-01T01:30:00.000Z' }, now), false)
  assert.equal(isDue({ status: 'draft', scheduled_for: '2026-03-01T00:00:00.000Z' }, now), false)
  assert.equal(isDue({ status: 'published', scheduled_for: null }, now), false)
})

test('the worker publishes only due announcements and logs the publication', async () => {
  const db = fakeDb({
    announcements: [
      { id: 'a1', title: 'Due announcement', status: 'scheduled', scheduled_for: '2026-03-01T00:30:00.000Z', published_at: null },
      { id: 'a2', title: 'Future announcement', status: 'scheduled', scheduled_for: '2026-03-02T00:30:00.000Z', published_at: null }
    ],
    news_articles: []
  })

  const result = await publishDueContent(db, { now: new Date('2026-03-01T01:00:00.000Z') })

  // The select is filtered by status=scheduled and scheduled_for <= now (database time).
  const select = db.calls.find((call) => call.table === 'announcements' && call.op === 'select')
  assert.equal(select.status, 'scheduled')
  assert.deepEqual(select.lte, ['scheduled_for', '2026-03-01T01:00:00.000Z'])

  assert.equal(result.published.length, 1)
  assert.equal(result.published[0].id, 'a1')
  assert.equal(result.published[0].publishedAt, '2026-03-01T00:30:00.000Z')

  const update = db.calls.find((call) => call.table === 'announcements' && call.op === 'update')
  assert.equal(update.id, 'a1')
  assert.equal(update.patch.status, 'published')

  const log = db.calls.find((call) => call.table === 'publishing_log')
  assert.equal(log.row.entity_type, 'announcements')
  assert.equal(log.row.method, 'worker')
  assert.ok(db.calls.some((call) => call.table === 'notifications'))
  assert.ok(db.calls.some((call) => call.table === 'activity_logs'))
})

test('the worker reports database errors instead of publishing', async () => {
  const db = {
    from() {
      return {
        select: () => ({
          eq: () => ({
            lte: () => Promise.resolve({ data: null, error: { message: 'connection refused' } })
          })
        })
      }
    }
  }
  const result = await publishDueContent(db, { now: new Date('2026-03-01T01:00:00.000Z') })
  assert.equal(result.published.length, 0)
  assert.equal(result.errors.length, 2)
  assert.equal(result.errors[0].message, 'connection refused')
})

test('slugs are generated for both websites', () => {
  assert.equal(slugify('K— Updates: Official Notice'), 'k-updates-official-notice')
  assert.equal(slugify('  Debut  Single  '), 'debut-single')
})
