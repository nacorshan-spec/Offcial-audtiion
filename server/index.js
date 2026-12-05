import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { config, isConfigured, missingEnvironment } from './lib/config.js'
import { getAdminClient } from './lib/supabase.js'
import { startScheduler } from './lib/schedule.js'
import publicRoutes from './routes/public.js'
import adminRoutes from './routes/admin.js'
import setupRoutes from './routes/setup.js'
import { ensureAdminAccount } from './lib/admin-account.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.join(__dirname, '..', 'dist')

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', true)
app.use(express.json({ limit: '2mb' }))

app.get('/api/ready', (req, res) => res.json({ ok: true }))
app.use('/api/admin', adminRoutes)
app.use('/api', setupRoutes)
app.use('/api', publicRoutes)

// Static build output, then SPA fallback so /updates/... and /admin/... deep links work.
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      index: false,
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else {
          res.setHeader('Cache-Control', 'public, max-age=300')
        }
      }
    })
  )
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'), (error) => {
      if (error) res.status(404).send('Not found')
    })
  })
} else {
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.status(503).type('text/plain').send('Client build missing. Run "npm run build" first.')
  })
}

app.use((req, res) => res.status(404).json({ error: 'Not found' }))

app.use((error, req, res, next) => {
  console.error('[k]', req.method, req.originalUrl, error?.message)
  if (res.headersSent) return next(error)
  const status = Number.isInteger(error?.status) ? error.status : 500
  res.status(status).json({ error: error?.message || 'Unexpected server error', code: error?.code })
})

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`K Entertainment platform listening on 0.0.0.0:${config.port}`)
  console.log(`Supabase configured: ${isConfigured()}`)
  if (!isConfigured()) {
    console.warn(`Missing environment: ${missingEnvironment().join(', ')}`)
  }
})

startScheduler({
  getDb: getAdminClient,
  intervalMs: 60_000,
  log: (message) => console.log(`[scheduler] ${message}`)
})

// Idempotent: creates the single authorized administrator account if it does not
// exist yet and guarantees its admin role. Never creates a duplicate and never
// sets or logs a password.
if (isConfigured()) {
  ensureAdminAccount()
    .then((result) => {
      if (result.error) console.warn(`[admin] ${result.error}`)
      else
        console.log(
          `[admin] ${result.email} exists=${result.exists} created=${result.created} role=${result.profileRole}`
        )
    })
    .catch((error) => console.warn(`[admin] ${error.message}`))
}

const shutdown = () => server.close(() => process.exit(0))
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
