import { useCallback, useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { adminRequest, request } from '../lib/api.js'
import { RESOURCES } from './schema.js'
import ResourcePanel from './ResourcePanel.jsx'
import {
  ActivityPanel,
  MediaPanel,
  OverviewPanel,
  SchedulePanel,
  SettingsPanel,
  SetupNotice,
  UsersPanel
} from './panels.jsx'
import './admin.css'

const NAV = [
  { section: 'Overview', items: [{ to: '/admin', label: 'Overview', end: true }] },
  {
    section: 'K Official',
    items: [
      { to: '/admin/official-content', label: 'K Official Content' },
      { to: '/admin/artists', label: 'Artists' },
      { to: '/admin/groups', label: 'Groups' },
      { to: '/admin/memberships', label: 'Memberships' },
      { to: '/admin/discography', label: 'Discography' },
      { to: '/admin/releases', label: 'Music Releases' },
      { to: '/admin/events', label: 'Events' },
      { to: '/admin/merchandise', label: 'Merchandise' }
    ]
  },
  {
    section: 'K— Updates',
    items: [
      { to: '/admin/updates-content', label: 'K— Updates Content' },
      { to: '/admin/announcements', label: 'Announcements' },
      { to: '/admin/news', label: 'News Management' }
    ]
  },
  {
    section: 'Shared',
    items: [
      { to: '/admin/media', label: 'Media Library' },
      { to: '/admin/schedule', label: 'Publishing Schedule' },
      { to: '/admin/settings', label: 'Website Settings' },
      { to: '/admin/social', label: 'Social Links' },
      { to: '/admin/navigation', label: 'Navigation' },
      { to: '/admin/users', label: 'User Management' },
      { to: '/admin/activity', label: 'Activity Logs' }
    ]
  }
]

function Gate({ children }) {
  return (
    <div className="ad-gate">
      <div className="ad-gate__card">{children}</div>
    </div>
  )
}

function Login({ config, signIn }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [linkBusy, setLinkBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const sendSetupLink = async () => {
    setLinkBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await request('/api/auth/password-reset', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() || config?.adminEmail })
      })
      setNotice(
        result?.message ||
          'If that address belongs to the administrator, a password setup email is on its way.'
      )
    } catch (linkError) {
      setError(linkError.message)
    } finally {
      setLinkBusy(false)
    }
  }
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (signInError) {
      setError(signInError?.message || 'Sign in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Gate>
      <span className="ad-wordmark">K—</span>
      <h1 className="ad-gate__title">Administrator sign in</h1>
      <p className="ad-gate__text">
        One dashboard for K Official and K— Updates. Only the authorised administrator account can
        manage content.
      </p>
      <form onSubmit={submit} className="ad-form">
        <label className="ad-field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="ad-field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error ? <p className="ad-error">{error}</p> : null}
        {notice ? <p className="ad-hint">{notice}</p> : null}
        <button type="submit" className="ad-btn ad-btn--solid" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <button type="button" className="ad-linkbtn" onClick={sendSetupLink} disabled={linkBusy}>
        {linkBusy ? 'Sending…' : 'Email me a password setup link'}
      </button>
      <p className="ad-gate__note">
        Administrator: {config?.adminEmail || 'nacorshan@gmail.com'} · Authentication by Supabase Auth
      </p>
    </Gate>
  )
}

function Denied({ email, adminEmail, signOut }) {
  return (
    <Gate>
      <h1 className="ad-gate__title">Administrator access only</h1>
      <p className="ad-gate__text">
        {email ? `${email} is signed in but is not the authorised administrator.` : 'This account is not authorised.'}
      </p>
      <p className="ad-gate__note">Authorised administrator: {adminEmail || 'nacorshan@gmail.com'}</p>
      <button type="button" className="ad-btn" onClick={signOut}>
        Sign out
      </button>
    </Gate>
  )
}

export default function AdminApp() {
  const { session, ready, signIn, signOut, config } = useAuth()
  const token = session?.access_token
  const [gate, setGate] = useState({ loading: true, isAdmin: false, error: null, info: null })
  const [lookups, setLookups] = useState({ artists: [], groups: [], discography: [] })
  const [version, setVersion] = useState(0)

  const refresh = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    let alive = true
    if (!token) {
      setGate({ loading: false, isAdmin: false, error: null, info: null })
      return () => {
        alive = false
      }
    }
    setGate((previous) => ({ ...previous, loading: true, error: null }))
    adminRequest(token, '/api/admin/session')
      .then((info) => {
        if (alive) setGate({ loading: false, isAdmin: Boolean(info?.isAdmin), error: null, info })
      })
      .catch((error) => {
        if (alive) setGate({ loading: false, isAdmin: false, error, info: null })
      })
    return () => {
      alive = false
    }
  }, [token, version])

  useEffect(() => {
    if (!gate.isAdmin || !token) return undefined
    let alive = true
    Promise.all(
      ['artists', 'groups', 'discography'].map((key) =>
        adminRequest(token, `/api/admin/${key}`)
          .then((payload) => ({ key, items: payload?.items || [] }))
          .catch(() => ({ key, items: [] }))
      )
    ).then((results) => {
      if (!alive) return
      const next = {}
      for (const result of results) next[result.key] = result.items
      setLookups(next)
    })
    return () => {
      alive = false
    }
  }, [gate.isAdmin, token, version])

  if (!ready || gate.loading) {
    return (
      <Gate>
        <p className="ad-gate__text">Checking administrator access…</p>
      </Gate>
    )
  }

  if (config && (!config.configured || !config.supabaseUrl)) {
    return <SetupNotice config={config} />
  }

  if (!session) return <Login config={config} signIn={signIn} />

  if (!gate.isAdmin) {
    return (
      <Denied
        email={session.user?.email}
        adminEmail={gate.info?.adminEmail || config?.adminEmail}
        signOut={signOut}
      />
    )
  }

  const panel = (key) => (
    <ResourcePanel
      key={key}
      resourceKey={key}
      token={token}
      lookups={lookups}
      onChanged={refresh}
    />
  )

  return (
    <div className="ad-shell">
      <aside className="ad-side">
        <div className="ad-side__brand">
          <span className="ad-wordmark">K—</span>
          <span className="ad-side__label">Administration</span>
        </div>
        <nav className="ad-side__nav">
          {NAV.map((group) => (
            <div key={group.section} className="ad-side__group">
              <p className="ad-side__section">{group.section}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `ad-link ${isActive ? 'is-active' : ''}`.trim()}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="ad-side__foot">
          <span className="ad-side__email">{session.user?.email}</span>
          <div className="ad-side__actions">
            <a href="/" className="ad-mini">
              K Official
            </a>
            <a href="/updates" className="ad-mini">
              K— Updates
            </a>
          </div>
          <button type="button" className="ad-btn ad-btn--sm" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="ad-main">
        <Routes>
          <Route index element={<OverviewPanel token={token} />} />
          <Route
            path="official-content"
            element={<SettingsPanel token={token} groupKey="official" />}
          />
          <Route
            path="updates-content"
            element={<SettingsPanel token={token} groupKey="updates" />}
          />
          <Route path="settings" element={<SettingsPanel token={token} groupKey="official" all />} />
          <Route path="artists" element={panel('artists')} />
          <Route path="groups" element={panel('groups')} />
          <Route path="memberships" element={panel('memberships')} />
          <Route path="discography" element={panel('discography')} />
          <Route path="releases" element={panel('releases')} />
          <Route path="events" element={panel('events')} />
          <Route path="merchandise" element={panel('merchandise')} />
          <Route path="announcements" element={panel('announcements')} />
          <Route path="news" element={panel('news')} />
          <Route path="social" element={panel('social')} />
          <Route path="navigation" element={panel('navigation')} />
          <Route path="media" element={<MediaPanel token={token} />} />
          <Route path="schedule" element={<SchedulePanel token={token} />} />
          <Route path="users" element={<UsersPanel token={token} />} />
          <Route path="activity" element={<ActivityPanel token={token} />} />
          <Route path="*" element={<OverviewPanel token={token} />} />
        </Routes>
      </main>
    </div>
  )
}
