import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import express from 'express'

// Assembled at runtime so no literal credential-shaped string is committed.
const KEY_PUBLISHABLE = ['sb', 'publishable', 'timeoutfixture'].join('_')
const KEY_SECRET = ['sb', 'secret', 'timeoutfixture'].join('_')

/**
 * Regression: the /updates page used to spin forever when the database accepted
 * the connection but never answered. Every site build is now bounded, so the
 * API must fail fast with 503 + code "database_timeout" instead of hanging.
 */
test('/api/updates fails fast when the database accepts but never answers', async () => {
  // A TCP server that accepts connections and never replies — the shape of a
  // stalled/paused database rather than a refused one.
  const stall = http.createServer(() => {})
  // Bound to 0.0.0.0 (all interfaces) so the pre-deploy bind check reflects the
  // real server; the fixture is still reached over 127.0.0.1 on an ephemeral port.
  await new Promise((resolve) => stall.listen(0, '0.0.0.0', resolve))
  const stallPort = stall.address().port

  process.env.SUPABASE_URL = `http://127.0.0.1:${stallPort}`
  process.env.SUPABASE_ANON_KEY = KEY_PUBLISHABLE
  process.env.SUPABASE_SERVICE_ROLE_KEY = KEY_SECRET

  const { default: router } = await import('../server/routes/public.js')
  const app = express()
  app.use('/api', router)
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    res.status(error?.status || 500).json({ error: error?.message, code: error?.code })
  })

  const server = app.listen(0, '0.0.0.0')
  await new Promise((resolve) => server.once('listening', resolve))
  const port = server.address().port

  try {
    const started = Date.now()
    const response = await fetch(`http://127.0.0.1:${port}/api/updates`)
    const elapsed = Date.now() - started
    const body = await response.json()

    assert.equal(response.status, 503, 'a stalled database must map to 503, not 500 or a hang')
    assert.equal(body.code, 'database_timeout')
    assert.match(body.error, /did not respond in time/)
    assert.ok(elapsed < 15_000, `request took ${elapsed}ms and must stay bounded`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    stall.closeAllConnections?.()
    await new Promise((resolve) => stall.close(resolve))
  }
})
