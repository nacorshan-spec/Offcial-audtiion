import { useCallback, useEffect, useState } from 'react'
import { adminRequest, adminUpload } from '../lib/api.js'
import { useSiteConfig } from '../lib/site.js'
import { formatDate, mediaUrl, statusLabel, categoryLabel } from '../lib/format.js'
import { Empty, Loading } from '../components/ui.jsx'
import { SETTINGS_GROUPS, STORAGE_BUCKETS } from './schema.js'

function PanelHead({ title, sub, children }) {
  return (
    <header className="ad-panel__head">
      <div>
        <h1 className="ad-panel__title">{title}</h1>
        {sub ? <p className="ad-panel__sub">{sub}</p> : null}
      </div>
      {children ? <div className="ad-panel__tools">{children}</div> : null}
    </header>
  )
}

export function SetupNotice({ config }) {
  const missing = config?.missing?.length
    ? config.missing
    : ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']

  return (
    <div className="ad-gate">
      <div className="ad-gate__card ad-gate__card--wide">
        <span className="ad-wordmark">K—</span>
        <h1 className="ad-gate__title">Connect the shared Supabase project</h1>
        <p className="ad-gate__text">
          The dashboard is built and running, but the shared database and storage for K Official and
          K— Updates are not connected yet. Two steps finish the connection:
        </p>
        <ol className="ad-steps">
          <li>
            Add these environment variables in Settings → Env Vars for this branch:
            <ul className="ad-code-list">
              {missing.map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
            Use the Project URL, the publishable/anon key and the service-role key from your existing
            Supabase project. The service-role key stays on the server and is never sent to the
            browser.
          </li>
          <li>
            Run <code>supabase/schema.sql</code> once in the Supabase SQL Editor. It creates the shared
            tables, foreign keys, indexes, Row Level Security policies, storage buckets and the
            scheduled-publishing function — safely, without deleting existing data.
          </li>
        </ol>
        <p className="ad-gate__note">
          Administrator account: <strong>{config?.adminEmail || 'nacorshan@gmail.com'}</strong>
        </p>
      </div>
    </div>
  )
}

export function ConnectionPanel({ token }) {
  const [diag, setDiag] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState(null)

  const load = useCallback(() => {
    adminRequest(token, '/api/admin/diagnostics')
      .then((payload) => {
        setDiag(payload)
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const runTest = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await adminRequest(token, '/api/admin/selftest', { method: 'POST' })
      setReport(result)
    } catch (testError) {
      setError(testError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ad-card">
      <h2 className="ad-card__title">Supabase connection</h2>
      {error ? <p className="ad-error">{error}</p> : null}
      {diag ? (
        <ul className="ad-list ad-list--tight">
          <li>
            <span>Project</span>
            <span className="ad-list__meta">{diag.supabaseUrl || 'not configured'}</span>
          </li>
          <li>
            <span>Keys loaded</span>
            <span className="ad-list__meta">
              public {diag.keys?.publicKeyType || 'missing'} · secret {diag.keys?.secretKeyType || 'missing'}
            </span>
          </li>
          <li>
            <span>Schema</span>
            <span className="ad-list__meta">
              {diag.schema?.applied
                ? 'applied'
                : `missing ${diag.schema?.missingTables?.length || 0} table(s)`}
            </span>
          </li>
          <li>
            <span>Storage buckets</span>
            <span className="ad-list__meta">
              {diag.buckets?.missing?.length
                ? `missing ${diag.buckets.missing.length}`
                : `${diag.buckets?.present?.length || 0} ready`}
            </span>
          </li>
          <li>
            <span>Administrator</span>
            <span className="ad-list__meta">
              {diag.admin?.email} · {diag.admin?.exists ? 'account exists' : 'account missing'} ·{' '}
              {diag.admin?.role || 'no admin role'}
            </span>
          </li>
        </ul>
      ) : (
        <p className="ad-hint">Checking the shared Supabase project…</p>
      )}
      <div className="ad-row">
        <button type="button" className="ad-btn" onClick={load}>
          Refresh status
        </button>
        <button type="button" className="ad-btn ad-btn--solid" onClick={runTest} disabled={busy}>
          {busy ? 'Testing…' : 'Run integration test'}
        </button>
      </div>
      {report ? (
        <ul className="ad-list ad-list--tight">
          {report.steps.map((entry) => (
            <li key={entry.name}>
              <span>
                {entry.ok ? '✓' : '✗'} {entry.name}
              </span>
              <span className="ad-list__meta">{entry.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ad-hint">
          The integration test writes temporary rows and one test image, checks both websites, the
          scheduled worker and admin protection, then removes everything it created.
        </p>
      )}
    </div>
  )
}

export function OverviewPanel({ token }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    adminRequest(token, '/api/admin/overview')
      .then((payload) => {
        setData(payload)
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const counts = data?.counts || {}
  const tiles = [
    { label: 'Artists', value: counts.artists },
    { label: 'Groups', value: counts.groups },
    { label: 'Discography', value: counts.discography },
    { label: 'Music releases', value: counts.releases },
    { label: 'Events', value: counts.events },
    { label: 'Announcements', value: counts.announcements },
    { label: 'News articles', value: counts.news_articles },
    { label: 'Merchandise', value: counts.merchandise },
    { label: 'Media files', value: counts.media_assets }
  ]

  return (
    <section className="ad-panel">
      <PanelHead title="Overview" sub="One shared Supabase project powering both websites">
        <button type="button" className="ad-btn" onClick={load}>
          Refresh
        </button>
      </PanelHead>

      {loading ? <Loading label="Loading overview" /> : null}
      {error ? <p className="ad-error">{error}</p> : null}

      {data ? (
        <>
          <ConnectionPanel token={token} />

          <div className="ad-tiles">
            {tiles.map((tile) => (
              <div key={tile.label} className="ad-tile">
                <span className="ad-tile__value">{tile.value ?? 0}</span>
                <span className="ad-tile__label">{tile.label}</span>
              </div>
            ))}
          </div>

          <div className="ad-columns">
            <div className="ad-card">
              <h2 className="ad-card__title">Scheduled publication</h2>
              {data.scheduled?.length ? (
                <ul className="ad-list">
                  {data.scheduled.map((item) => (
                    <li key={item.id}>
                      <span>{item.title}</span>
                      <span className="ad-list__meta">{formatDate(item.scheduled_for, 'datetime')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ad-hint">Nothing scheduled. Announcements publish automatically at their Asia/Manila time.</p>
              )}
              <p className="ad-hint">{data.pendingAnnouncements ?? 0} draft or scheduled announcement(s) pending.</p>
            </div>

            <div className="ad-card">
              <h2 className="ad-card__title">Recent activity</h2>
              {data.activity?.length ? (
                <ul className="ad-list">
                  {data.activity.map((entry) => (
                    <li key={entry.id}>
                      <span>
                        {entry.action} · {entry.entity_type || 'content'}
                      </span>
                      <span className="ad-list__meta">{formatDate(entry.created_at, 'datetime')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ad-hint">No activity recorded yet.</p>
              )}
            </div>
          </div>

          <div className="ad-card">
            <h2 className="ad-card__title">Publishing log</h2>
            {data.publishing?.length ? (
              <ul className="ad-list">
                {data.publishing.map((entry) => (
                  <li key={entry.id}>
                    <span>
                      {entry.entity_type || 'content'} · {entry.method || 'worker'}
                    </span>
                    <span className="ad-list__meta">{formatDate(entry.created_at, 'datetime')}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ad-hint">The publishing worker runs every minute inside the server.</p>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}

export function SettingsPanel({ token, groupKey, all = false }) {
  const groups = all ? Object.keys(SETTINGS_GROUPS) : [groupKey]
  const [active, setActive] = useState(groupKey)
  const [values, setValues] = useState({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    adminRequest(token, '/api/admin/settings')
      .then((payload) => {
        setValues(payload?.settings || {})
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const group = SETTINGS_GROUPS[active]
  const current = values[active] || {}

  const setField = (name, value) =>
    setValues((previous) => ({ ...previous, [active]: { ...(previous[active] || {}), [name]: value } }))

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await adminRequest(token, `/api/admin/settings/${active}`, {
        method: 'PUT',
        body: values[active] || {}
      })
      setNotice(`${SETTINGS_GROUPS[active].label} saved to Supabase.`)
      load()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ad-panel">
      <PanelHead title="Website Settings" sub="Copy shown on K Official and K— Updates" />
      {all ? (
        <div className="ad-tabs">
          {groups.map((key) => (
            <button
              key={key}
              type="button"
              className={`ad-tab ${active === key ? 'is-active' : ''}`.trim()}
              onClick={() => setActive(key)}
            >
              {SETTINGS_GROUPS[key].label}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? <Loading label="Loading settings" /> : null}
      {notice ? <p className="ad-notice">{notice}</p> : null}
      {error ? <p className="ad-error">{error}</p> : null}

      {!loading ? (
        <form className="ad-editor" onSubmit={save}>
          <div className="ad-grid">
            {group.fields.map((field) => (
              <div
                key={field.name}
                className={`ad-field ${field.type === 'content' || field.type === 'textarea' ? 'ad-field--wide' : ''}`}
              >
                <span className="ad-field__label">{field.label}</span>
                {field.type === 'textarea' || field.type === 'content' ? (
                  <textarea
                    rows={field.type === 'content' ? 10 : field.rows || 3}
                    value={current[field.name] ?? ''}
                    onChange={(event) => setField(field.name, event.target.value)}
                  />
                ) : (
                  <input
                    type="text"
                    value={current[field.name] ?? ''}
                    onChange={(event) => setField(field.name, event.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="ad-editor__foot">
            <button type="submit" className="ad-btn ad-btn--solid" disabled={busy}>
              {busy ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  )
}

export function MediaPanel({ token }) {
  const site = useSiteConfig()
  const supabaseUrl = site?.supabaseUrl
  const [media, setMedia] = useState([])
  const [bucket, setBucket] = useState('')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    const query = filter ? `?bucket=${encodeURIComponent(filter)}` : ''
    adminRequest(token, `/api/admin/media${query}`)
      .then((payload) => {
        setMedia(payload?.media || [])
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token, filter])

  useEffect(() => {
    load()
  }, [load])

  const upload = async (files) => {
    if (!files?.length) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      let count = 0
      for (const file of Array.from(files)) {
        await adminUpload(token, { file, bucket: bucket || 'official-brand-assets' })
        count += 1
      }
      setNotice(`${count} file(s) uploaded to Supabase Storage.`)
      load()
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (asset) => {
    if (!window.confirm(`Delete ${asset.file_name || 'this file'} from Supabase Storage?`)) return
    setError(null)
    try {
      await adminRequest(token, `/api/admin/media/${asset.id}`, { method: 'DELETE' })
      setNotice('File removed from storage and the media library.')
      load()
    } catch (removeError) {
      setError(removeError.message)
    }
  }

  return (
    <section className="ad-panel">
      <PanelHead title="Media Library" sub="Every file lives in Supabase Storage">
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All buckets</option>
          {STORAGE_BUCKETS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </PanelHead>

      <div className="ad-upload">
        <select value={bucket} onChange={(event) => setBucket(event.target.value)}>
          {STORAGE_BUCKETS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(event) => upload(event.target.files)}
          disabled={busy}
        />
        <span className="ad-hint">JPG, PNG, WEBP · validated on the server before upload</span>
      </div>

      {notice ? <p className="ad-notice">{notice}</p> : null}
      {error ? <p className="ad-error">{error}</p> : null}
      {loading ? <Loading label="Loading media" /> : null}

      {!loading && media.length === 0 ? (
        <Empty label="No media yet" text="Upload images here or from any content editor." />
      ) : null}

      {!loading && media.length > 0 ? (
        <div className="ad-media-grid">
          {media.map((asset) => (
            <figure key={asset.id} className="ad-media-grid__item">
              {mediaUrl(`${asset.bucket}/${asset.path}`, supabaseUrl) ? (
                <img src={mediaUrl(`${asset.bucket}/${asset.path}`, supabaseUrl)} alt={asset.file_name || ''} />
              ) : (
                <div className="ad-media-grid__placeholder">{asset.file_name}</div>
              )}
              <figcaption>
                <span className="ad-media-grid__bucket">{asset.bucket}</span>
                <span className="ad-media-grid__name">{asset.file_name}</span>
                <button type="button" className="ad-btn ad-btn--sm ad-btn--danger" onClick={() => remove(asset)}>
                  Delete
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </section>
  )
}

export function SchedulePanel({ token }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    adminRequest(token, '/api/admin/schedule')
      .then((payload) => {
        setData(payload)
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const runNow = async () => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await adminRequest(token, '/api/admin/publish-due', { method: 'POST' })
      setNotice(`${result?.published?.length || 0} item(s) published by the server worker.`)
      load()
    } catch (runError) {
      setError(runError.message)
    } finally {
      setBusy(false)
    }
  }

  const rows = [
    ...(data?.announcements || []).map((item) => ({ ...item, kind: 'Announcement' })),
    ...(data?.news || []).map((item) => ({ ...item, kind: 'News' }))
  ].filter((item) => item.scheduled_for || item.status === 'published')

  return (
    <section className="ad-panel">
      <PanelHead
        title="Publishing Schedule"
        sub={`Server-side worker · ${data?.timezone || 'Asia/Manila'} · server time ${formatDate(data?.serverTime, 'datetime')}`}
      >
        <button type="button" className="ad-btn" onClick={load}>
          Refresh
        </button>
        <button type="button" className="ad-btn ad-btn--solid" onClick={runNow} disabled={busy}>
          {busy ? 'Publishing…' : 'Publish due now'}
        </button>
      </PanelHead>

      {notice ? <p className="ad-notice">{notice}</p> : null}
      {error ? <p className="ad-error">{error}</p> : null}
      {loading ? <Loading label="Loading schedule" /> : null}

      {!loading ? (
        <div className="ad-card">
          <h2 className="ad-card__title">Queue</h2>
          {rows.length === 0 ? (
            <p className="ad-hint">Nothing scheduled. Set “Schedule publication” on an announcement.</p>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Scheduled (Asia/Manila)</th>
                  <th>Published</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={`${item.kind}-${item.id}`}>
                    <td>{item.title}</td>
                    <td>
                      {item.kind} · {categoryLabel(item.category)}
                    </td>
                    <td>
                      <span className={`ad-badge ad-badge--${item.status}`}>{statusLabel(item.status)}</span>
                    </td>
                    <td>{item.scheduled_for ? formatDate(item.scheduled_for, 'datetime') : '—'}</td>
                    <td>{item.published_at ? formatDate(item.published_at, 'datetime') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {data?.log?.length ? (
        <div className="ad-card">
          <h2 className="ad-card__title">Publishing log</h2>
          <ul className="ad-list">
            {data.log.map((entry) => (
              <li key={entry.id}>
                <span>
                  {entry.entity_type} · {entry.method}
                </span>
                <span className="ad-list__meta">{formatDate(entry.created_at, 'datetime')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

export function UsersPanel({ token }) {
  const [data, setData] = useState({ profiles: [], authUsers: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [form, setForm] = useState({ email: '', password: '', display_name: '', role: 'editor' })

  const load = useCallback(() => {
    setLoading(true)
    adminRequest(token, '/api/admin/users')
      .then((payload) => {
        setData({ profiles: payload?.profiles || [], authUsers: payload?.authUsers || [] })
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const create = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)
    try {
      await adminRequest(token, '/api/admin/users', { method: 'POST', body: form })
      setNotice('Account created in Supabase Auth.')
      setForm({ email: '', password: '', display_name: '', role: 'editor' })
      load()
    } catch (createError) {
      setError(createError.message)
    }
  }

  return (
    <section className="ad-panel">
      <PanelHead title="User Management" sub="Only nacorshan@gmail.com holds administrator rights" />

      {notice ? <p className="ad-notice">{notice}</p> : null}
      {error ? <p className="ad-error">{error}</p> : null}
      {loading ? <Loading label="Loading users" /> : null}

      {!loading ? (
        <div className="ad-card">
          <h2 className="ad-card__title">Profiles</h2>
          {data.profiles.length === 0 ? (
            <p className="ad-hint">No profiles yet. The first administrator sign-in creates one.</p>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {data.profiles.map((profile) => (
                  <tr key={profile.id}>
                    <td>{profile.display_name || '—'}</td>
                    <td>{profile.email}</td>
                    <td>
                      <span className={`ad-badge ${profile.role === 'admin' ? 'ad-badge--published' : ''}`.trim()}>
                        {profile.role}
                      </span>
                    </td>
                    <td className="ad-table__muted">{formatDate(profile.created_at, 'datetime')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ad-hint">
            {data.authUsers?.length || 0} Supabase Auth account(s) available to this project.
          </p>
        </div>
      ) : null}

      <form className="ad-editor" onSubmit={create}>
        <h2 className="ad-card__title">Create an account</h2>
        <div className="ad-grid">
          <label className="ad-field">
            <span className="ad-field__label">Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </label>
          <label className="ad-field">
            <span className="ad-field__label">Temporary password</span>
            <input
              type="text"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              minLength={8}
              required
            />
          </label>
          <label className="ad-field">
            <span className="ad-field__label">Display name</span>
            <input
              type="text"
              value={form.display_name}
              onChange={(event) => setForm({ ...form, display_name: event.target.value })}
            />
          </label>
          <label className="ad-field">
            <span className="ad-field__label">Role</span>
            <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              <option value="editor">Editor</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        </div>
        <p className="ad-hint">
          Administrator privileges are granted only to nacorshan@gmail.com by the server, regardless of
          the role stored on a profile.
        </p>
        <div className="ad-editor__foot">
          <button type="submit" className="ad-btn ad-btn--solid">
            Create account
          </button>
        </div>
      </form>
    </section>
  )
}

export function ActivityPanel({ token }) {
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    adminRequest(token, '/api/admin/activity')
      .then((payload) => {
        if (alive) setActivity(payload?.activity || [])
      })
      .catch((loadError) => {
        if (alive) setError(loadError.message)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [token])

  return (
    <section className="ad-panel">
      <PanelHead title="Activity Logs" sub="Every administrative change is recorded" />
      {error ? <p className="ad-error">{error}</p> : null}
      {loading ? <Loading label="Loading activity" /> : null}
      {!loading && activity.length === 0 ? <Empty label="No activity yet" /> : null}
      {!loading && activity.length > 0 ? (
        <table className="ad-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Entity</th>
              <th>By</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {activity.map((entry) => (
              <tr key={entry.id}>
                <td>{entry.action}</td>
                <td>{entry.entity_type || '—'}</td>
                <td className="ad-table__muted">{entry.actor_email || '—'}</td>
                <td className="ad-table__muted">{formatDate(entry.created_at, 'datetime')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  )
}
