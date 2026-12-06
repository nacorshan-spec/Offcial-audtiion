import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config, isConfigured } from './lib/config.js'
import { getAdminClient } from './lib/supabase.js'
import { ensureProfile, isAdminEmail, normalizeEmail } from './lib/auth.js'
import authRoutes from './routes/auth.js'
import catalogRoutes from './routes/catalog.js'
import applicationRoutes from './routes/applications.js'
import adminRoutes from './routes/admin.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.join(here, '..', 'dist')

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', true)

app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))

app.use('/api', authRoutes)
app.use('/api', catalogRoutes)
app.use('/api', applicationRoutes)
app.use('/api/admin', adminRoutes)

app.get('/api/health', (req, res) => {
  res.json({ ok: true, configured: isConfigured(), brand: config.brand, time: new Date().toISOString() })
})

// Static build, then a client-side fallback so deep links never 404.
app.use(
  express.static(distDir, {
    index: false,
    setHeaders: (res, filePath) => {
      if (/\.(js|css|woff2?|png|jpe?g|webp|svg)$/.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      }
    }
  })
)

app.get(/^\/(?!api\/).*/, (req, res, next) => {
  res.sendFile(path.join(distDir, 'index.html'), (error) => {
    if (error) next(error)
  })
})

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  const status = error?.status || 500
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on our side. Please try again.' : error.message
  })
})

/**
 * Reconciles the administrator profile for yaizenowu@gmail.com when that auth
 * user already exists (e.g. it was created before this schema was applied).
 * Never creates an auth account and never grants admin to any other email.
 */
async function reconcileAdmin() {
  const db = getAdminClient()
  if (!db) return
  try {
    const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (error || !data?.users) return
    const match = data.users.find((user) => normalizeEmail(user.email) === config.adminEmail)
    if (!match) return
    await ensureProfile({ id: match.id, email: normalizeEmail(match.email) })
    console.log(`[auth] reconciled administrator profile for ${config.adminEmail}`)
  } catch (error) {
    console.warn('[auth] admin reconcile skipped:', error?.message || error)
  }
}

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`K-GLOBAL AUDITION listening on 0.0.0.0:${config.port}`)
  if (!isConfigured()) {
    console.warn('[config] Supabase credentials are incomplete — the site will show a setup notice.')
  }
  reconcileAdmin()
})

const shutdown = () => server.close(() => process.exit(0))
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

export { app, isAdminEmail }
