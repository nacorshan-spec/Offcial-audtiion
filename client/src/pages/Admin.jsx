import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, patch, post, put, del } from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  InfoNotice,
  Progress,
  Skeleton,
  Stat,
  StatusPill,
  Tag,
  useToast
} from '../components/ui'
import { PageHeader } from '../components/Layout'
import {
  APPLICATION_STATES,
  CATEGORY_LABELS,
  categoryLabel,
  formatDate,
  formatDateTime,
  statusLabel
} from '../lib/format'

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'auditions', label: 'Auditions' },
  { id: 'applications', label: 'Applicants' },
  { id: 'agencies', label: 'Agencies' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'settings', label: 'Website content' },
  { id: 'users', label: 'Users' }
]

const AUDITION_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' }
]

const ANNOUNCEMENT_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' }
]

const BUCKETS = [
  { value: 'audition-banners', label: 'Audition banner' },
  { value: 'agency-logos', label: 'Agency logo' },
  { value: 'announcement-images', label: 'Announcement image' },
  { value: 'site-assets', label: 'Site asset' }
]

const toLocalInput = (value) => (value ? String(value).slice(0, 16) : '')
const toIso = (value) => (value ? new Date(value).toISOString() : null)

/* ------------------------------- helpers -------------------------------- */

function useResource(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    get(path)
      .then((payload) => setData(payload))
      .catch((problem) => setError(problem.message || 'This section could not load.'))
      .finally(() => setLoading(false))
  }, [path])

  useEffect(() => {
    load()
  }, [load])

  return { data, error, loading, reload: load, setData }
}

function ImageUpload({ bucket, label, value, onChange, hint }) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')

  async function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    setBusy(true)
    setProgress(0)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('bucket', bucket)
      const payload = await post('/admin/upload', form, {
        onProgress: (value) => setProgress(value)
      })
      onChange(payload.url)
    } catch (problem) {
      setError(problem.message || 'The image could not be uploaded.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Field label={label} htmlFor={`upload-${bucket}-${label}`} hint={hint}>
      <div className="stack stack--8">
        <input
          id={`upload-${bucket}-${label}`}
          className="input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFile}
          disabled={busy}
        />
        {busy && <Progress value={progress} />}
        {value && (
          <div className="row row--between">
            <a className="small link" href={value} target="_blank" rel="noreferrer">
              View current image
            </a>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
              Clear
            </Button>
          </div>
        )}
        {error && <p className="field__error">{error}</p>}
      </div>
    </Field>
  )
}

function RowActions({ children }) {
  return <div className="row row--end">{children}</div>
}

/* -------------------------------- auditions ------------------------------ */

const EMPTY_AUDITION = {
  title: '',
  agency_id: '',
  agency_name: '',
  category: 'vocal',
  country: '',
  city: '',
  mode: 'online',
  description: '',
  cover_image_url: '',
  opens_at: '',
  deadline: '',
  age_min: '',
  age_max: '',
  gender_requirement: '',
  nationality_requirement: '',
  required_documents: '',
  instructions: '',
  status: 'draft',
  featured: false
}

function AuditionEditor({ row, agencies, onSaved, onCancel }) {
  const toast = useToast()
  const [form, setForm] = useState(() => ({
    ...EMPTY_AUDITION,
    ...(row
      ? {
          ...row,
          agency_id: row.agency_id || '',
          opens_at: toLocalInput(row.opens_at),
          deadline: toLocalInput(row.deadline),
          age_min: row.age_min ?? '',
          age_max: row.age_max ?? '',
          featured: Boolean(row.featured)
        }
      : {})
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const update = (name, value) => setForm((previous) => ({ ...previous, [name]: value }))

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!form.title.trim()) {
      setError('An audition title is required.')
      return
    }
    setBusy(true)
    const payload = {
      title: form.title.trim(),
      agency_id: form.agency_id || null,
      agency_name: form.agency_name || null,
      category: form.category,
      country: form.country || null,
      city: form.city || null,
      mode: form.mode,
      description: form.description || null,
      cover_image_url: form.cover_image_url || null,
      opens_at: toIso(form.opens_at),
      deadline: toIso(form.deadline),
      age_min: form.age_min === '' ? null : Number(form.age_min),
      age_max: form.age_max === '' ? null : Number(form.age_max),
      gender_requirement: form.gender_requirement || null,
      nationality_requirement: form.nationality_requirement || null,
      required_documents: form.required_documents || null,
      instructions: form.instructions || null,
      status: form.status,
      featured: Boolean(form.featured)
    }
    try {
      if (row) await put(`/admin/auditions/${row.id}`, payload)
      else await post('/admin/auditions', payload)
      toast.success(row ? 'Audition updated' : 'Audition created')
      onSaved()
    } catch (problem) {
      setError(problem.message || 'The audition could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <div className="panel__head">
        <h2 className="panel__title">{row ? 'Edit audition' : 'New audition'}</h2>
        <div className="panel__actions">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
      <div className="panel__body stack stack--16">
        <div className="formrow">
          <Field label="Audition title" htmlFor="a-title">
            <input
              id="a-title"
              className="input"
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              required
            />
          </Field>
          <Field label="Category" htmlFor="a-category">
            <select
              id="a-category"
              className="input input--select"
              value={form.category}
              onChange={(event) => update('category', event.target.value)}
            >
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="formrow formrow--3">
          <Field label="Agency" htmlFor="a-agency">
            <select
              id="a-agency"
              className="input input--select"
              value={form.agency_id}
              onChange={(event) => update('agency_id', event.target.value)}
            >
              <option value="">No agency listing</option>
              {agencies.map((agency) => (
                <option key={agency.id} value={agency.id}>{agency.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Country" htmlFor="a-country">
            <input
              id="a-country"
              className="input"
              value={form.country}
              onChange={(event) => update('country', event.target.value)}
            />
          </Field>
          <Field label="City" htmlFor="a-city">
            <input
              id="a-city"
              className="input"
              value={form.city}
              onChange={(event) => update('city', event.target.value)}
            />
          </Field>
        </div>

        <div className="formrow formrow--3">
          <Field label="Format" htmlFor="a-mode">
            <select
              id="a-mode"
              className="input input--select"
              value={form.mode}
              onChange={(event) => update('mode', event.target.value)}
            >
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </Field>
          <Field label="Applications open" htmlFor="a-opens">
            <input
              id="a-opens"
              className="input"
              type="datetime-local"
              value={form.opens_at}
              onChange={(event) => update('opens_at', event.target.value)}
            />
          </Field>
          <Field label="Deadline" htmlFor="a-deadline">
            <input
              id="a-deadline"
              className="input"
              type="datetime-local"
              value={form.deadline}
              onChange={(event) => update('deadline', event.target.value)}
            />
          </Field>
        </div>

        <div className="formrow formrow--3">
          <Field label="Minimum age" htmlFor="a-age-min">
            <input
              id="a-age-min"
              className="input"
              type="number"
              min="0"
              max="99"
              value={form.age_min}
              onChange={(event) => update('age_min', event.target.value)}
            />
          </Field>
          <Field label="Maximum age" htmlFor="a-age-max">
            <input
              id="a-age-max"
              className="input"
              type="number"
              min="0"
              max="99"
              value={form.age_max}
              onChange={(event) => update('age_max', event.target.value)}
            />
          </Field>
          <Field label="Gender requirement" htmlFor="a-gender">
            <input
              id="a-gender"
              className="input"
              value={form.gender_requirement}
              onChange={(event) => update('gender_requirement', event.target.value)}
              placeholder="Any gender"
            />
          </Field>
        </div>

        <div className="formrow">
          <Field label="Nationality requirement" htmlFor="a-nationality">
            <input
              id="a-nationality"
              className="input"
              value={form.nationality_requirement}
              onChange={(event) => update('nationality_requirement', event.target.value)}
              placeholder="Open to all nationalities"
            />
          </Field>
          <Field label="Status" htmlFor="a-status">
            <select
              id="a-status"
              className="input input--select"
              value={form.status}
              onChange={(event) => update('status', event.target.value)}
            >
              {AUDITION_STATUSES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </Field>
        </div>

        <ImageUpload
          bucket="audition-banners"
          label="Cover image"
          value={form.cover_image_url}
          onChange={(url) => update('cover_image_url', url)}
          hint="JPG, PNG or WEBP. Stored in Supabase Storage."
        />

        <Field label="Description" htmlFor="a-description">
          <textarea
            id="a-description"
            className="input input--area"
            rows={4}
            value={form.description || ''}
            onChange={(event) => update('description', event.target.value)}
          />
        </Field>

        <Field
          label="Required documents"
          htmlFor="a-documents"
          hint="One requirement per line."
        >
          <textarea
            id="a-documents"
            className="input input--area"
            rows={4}
            value={form.required_documents || ''}
            onChange={(event) => update('required_documents', event.target.value)}
          />
        </Field>

        <Field label="Audition instructions" htmlFor="a-instructions">
          <textarea
            id="a-instructions"
            className="input input--area"
            rows={5}
            value={form.instructions || ''}
            onChange={(event) => update('instructions', event.target.value)}
          />
        </Field>

        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(form.featured)}
            onChange={(event) => update('featured', event.target.checked)}
          />
          <span>Feature this audition on the homepage</span>
        </label>

        {error && <p className="field__error">{error}</p>}

        <div className="form-actions">
          <Button type="submit" loading={busy}>{row ? 'Save changes' : 'Create audition'}</Button>
        </div>
      </div>
    </form>
  )
}

function AuditionsSection() {
  const toast = useToast()
  const { data, error, loading, reload } = useResource('/admin/auditions')
  const agencies = useResource('/admin/agencies')
  const [editing, setEditing] = useState(null)
  const [creating, setCreating] = useState(false)
  const [confirmId, setConfirmId] = useState(null)

  const rows = data?.auditions || []

  async function toggleFlag(row, field) {
    try {
      await patch(`/admin/auditions/${row.id}/flags`, { [field]: !row[field] })
      toast.success('Audition updated')
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The audition could not be updated.')
    }
  }

  async function remove(row) {
    try {
      await del(`/admin/auditions/${row.id}`)
      toast.success('Audition deleted')
      setConfirmId(null)
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The audition could not be deleted.')
    }
  }

  return (
    <div className="stack stack--24">
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Auditions</h2>
          <div className="panel__actions">
            <Button size="sm" onClick={() => { setEditing(null); setCreating(true) }}>
              New audition
            </Button>
          </div>
        </div>
        <div className="panel__body panel__body--flush">
          {error && <div className="panel__body"><ErrorNotice onRetry={reload}>{error}</ErrorNotice></div>}
          {loading && <div className="panel__body"><Skeleton height={180} /></div>}
          {!loading && !error && rows.length === 0 && (
            <div className="panel__body">
              <EmptyState
                title="No auditions yet"
                description="Create the first open call. Drafts stay hidden from the public directory until published."
                action={<Button onClick={() => setCreating(true)}>Create audition</Button>}
              />
            </div>
          )}
          {!loading && rows.length > 0 && (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Deadline</th>
                    <th>Status</th>
                    <th>Featured</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="table__title">{row.title}</p>
                        <p className="table__sub">
                          {[row.city, row.country].filter(Boolean).join(', ') || 'Location open'}
                        </p>
                      </td>
                      <td>{categoryLabel(row.category)}</td>
                      <td>{row.deadline ? formatDate(row.deadline) : 'Rolling'}</td>
                      <td><StatusPill status={row.status} label={statusLabel(row.status)} /></td>
                      <td>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleFlag(row, 'featured')}
                        >
                          {row.featured ? 'Featured' : 'Not featured'}
                        </Button>
                      </td>
                      <td>
                        <RowActions>
                          <Button size="sm" variant="ghost" onClick={() => { setCreating(false); setEditing(row) }}>
                            Edit
                          </Button>
                          {confirmId === row.id ? (
                            <Button size="sm" variant="danger" onClick={() => remove(row)}>
                              Confirm delete
                            </Button>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setConfirmId(row.id)}>
                              Delete
                            </Button>
                          )}
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {(creating || editing) && (
        <AuditionEditor
          row={editing}
          agencies={agencies.data?.agencies || []}
          onCancel={() => { setEditing(null); setCreating(false) }}
          onSaved={() => { setEditing(null); setCreating(false); reload() }}
        />
      )}
    </div>
  )
}

/* ------------------------------- applications ---------------------------- */

function ApplicationDetail({ id, onClose, onChanged }) {
  const toast = useToast()
  const { data, error, loading, reload } = useResource(`/admin/applications/${id}`)
  const [note, setNote] = useState('')
  const [internal, setInternal] = useState('')
  const [busy, setBusy] = useState(false)

  const application = data?.application
  const notes = data?.notes || []

  useEffect(() => {
    if (application) setInternal(application.internal_note || '')
  }, [application])

  async function setStatus(status) {
    setBusy(true)
    try {
      await patch(`/admin/applications/${id}`, { status })
      toast.success(`Marked as ${statusLabel(status)}`)
      reload()
      onChanged?.()
    } catch (problem) {
      toast.error(problem.message || 'The status could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  async function saveInternal() {
    setBusy(true)
    try {
      await patch(`/admin/applications/${id}`, { internal_note: internal })
      toast.success('Internal note saved')
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The note could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function addNote(event) {
    event.preventDefault()
    if (!note.trim()) return
    setBusy(true)
    try {
      await post(`/admin/applications/${id}/notes`, { note })
      setNote('')
      toast.success('Review note added')
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The note could not be added.')
    } finally {
      setBusy(false)
    }
  }

  const files = application?.extra_files || []

  return (
    <div className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Applicant review</h2>
        <div className="panel__actions">
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
      </div>
      <div className="panel__body">
        {loading && <Skeleton height={200} />}
        {error && <ErrorNotice onRetry={reload}>{error}</ErrorNotice>}
        {application && (
          <div className="stack stack--24">
            <div className="split">
              <div className="split__body">
                <div className="kv">
                  <div className="kv__row"><span>Name</span><span>{application.full_name}</span></div>
                  <div className="kv__row"><span>Email</span><span>{application.email}</span></div>
                  <div className="kv__row"><span>Phone</span><span>{application.phone || '—'}</span></div>
                  <div className="kv__row"><span>Date of birth</span><span>{application.date_of_birth || '—'}</span></div>
                  <div className="kv__row"><span>Nationality</span><span>{application.nationality || '—'}</span></div>
                  <div className="kv__row"><span>Location</span><span>{[application.city, application.country].filter(Boolean).join(', ') || '—'}</span></div>
                  <div className="kv__row"><span>Category</span><span>{categoryLabel(application.category)}</span></div>
                  <div className="kv__row"><span>Audition</span><span>{application.auditions?.title || '—'}</span></div>
                  <div className="kv__row"><span>Submitted</span><span>{formatDateTime(application.created_at)}</span></div>
                  <div className="kv__row"><span>Status</span><span><StatusPill status={application.status} label={statusLabel(application.status)} /></span></div>
                </div>
              </div>
              <div className="split__media">
                <div className="sidecard">
                  <p className="sidecard__label">Files</p>
                  <div className="stack stack--8">
                    {application.profile_photo_url ? (
                      <a className="link small" href={application.profile_photo_url} target="_blank" rel="noreferrer">
                        Profile photo
                      </a>
                    ) : (
                      <span className="small muted">No profile photo</span>
                    )}
                    {application.audition_video_url ? (
                      <a className="link small" href={application.audition_video_url} target="_blank" rel="noreferrer">
                        Audition video
                      </a>
                    ) : (
                      <span className="small muted">No audition video</span>
                    )}
                    {files.map((file) => (
                      <a key={file.url || file.path} className="link small" href={file.url} target="_blank" rel="noreferrer">
                        {file.name || 'Additional file'}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <p className="sidecard__label">Introduction</p>
              <p className="small">{application.introduction || '—'}</p>
              <p className="sidecard__label mt-16">Experience</p>
              <p className="small">{application.experience || '—'}</p>
            </div>

            <div>
              <p className="sidecard__label">Decision</p>
              <div className="row mt-8">
                {APPLICATION_STATES.map((state) => (
                  <Button
                    key={state}
                    size="sm"
                    variant={application.status === state ? 'solid' : 'outline'}
                    onClick={() => setStatus(state)}
                    disabled={busy}
                  >
                    {statusLabel(state)}
                  </Button>
                ))}
              </div>
            </div>

            <Field label="Private internal note" htmlFor="app-internal" hint="Visible to administrators only.">
              <textarea
                id="app-internal"
                className="input input--area"
                rows={3}
                value={internal}
                onChange={(event) => setInternal(event.target.value)}
              />
            </Field>
            <div className="form-actions">
              <Button size="sm" variant="outline" onClick={saveInternal} disabled={busy}>
                Save internal note
              </Button>
            </div>

            <div>
              <p className="sidecard__label">Review notes</p>
              {notes.length === 0 && <p className="small muted mt-8">No notes recorded yet.</p>}
              <div className="stack stack--8 mt-8">
                {notes.map((item) => (
                  <div key={item.id} className="note">
                    <p className="small">{item.note}</p>
                    <p className="tiny muted">{item.author_email} · {formatDateTime(item.created_at)}</p>
                  </div>
                ))}
              </div>
              <form className="row mt-16" onSubmit={addNote}>
                <input
                  className="input"
                  placeholder="Add a review note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={busy}>Add note</Button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ApplicationsSection() {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const { data, error, loading, reload } = useResource(
    `/admin/applications?status=${encodeURIComponent(status)}&q=${encodeURIComponent(query)}`
  )

  const rows = data?.applications || []

  return (
    <div className="stack stack--24">
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Applicants</h2>
          <div className="panel__actions">
            <Tag>{rows.length} shown</Tag>
          </div>
        </div>
        <div className="panel__body">
          <form
            className="row row--wrap"
            onSubmit={(event) => {
              event.preventDefault()
              setQuery(search)
            }}
          >
            <input
              className="input"
              placeholder="Search name, email, country or audition"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select
              className="input input--select"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {APPLICATION_STATES.map((state) => (
                <option key={state} value={state}>{statusLabel(state)}</option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline">Search</Button>
          </form>
        </div>
        <div className="panel__body panel__body--flush">
          {loading && <div className="panel__body"><Skeleton height={160} /></div>}
          {error && <div className="panel__body"><ErrorNotice onRetry={reload}>{error}</ErrorNotice></div>}
          {!loading && !error && rows.length === 0 && (
            <div className="panel__body">
              <EmptyState
                title="No applications match"
                description="Applications appear here as soon as applicants submit them."
              />
            </div>
          )}
          {!loading && rows.length > 0 && (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Audition</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="table__title">{row.full_name}</p>
                        <p className="table__sub">{row.email}</p>
                      </td>
                      <td>
                        <p className="table__title">{row.auditions?.title || '—'}</p>
                        <p className="table__sub">{row.auditions?.agency_name || 'Open call'}</p>
                      </td>
                      <td>{categoryLabel(row.auditions?.category || row.category)}</td>
                      <td><StatusPill status={row.status} label={statusLabel(row.status)} /></td>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>
                        <RowActions>
                          <Button size="sm" variant="ghost" onClick={() => setOpenId(row.id)}>
                            Review
                          </Button>
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {openId && (
        <ApplicationDetail
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={reload}
        />
      )}
    </div>
  )
}

/* --------------------------------- agencies ------------------------------ */

const EMPTY_AGENCY = {
  name: '',
  logo_url: '',
  description: '',
  country: '',
  website: '',
  status: 'published',
  featured: false
}

function AgenciesSection() {
  const toast = useToast()
  const { data, error, loading, reload } = useResource('/admin/agencies')
  const [form, setForm] = useState(null)
  const [error2, setError2] = useState('')
  const [busy, setBusy] = useState(false)

  const rows = data?.agencies || []

  async function submit(event) {
    event.preventDefault()
    setError2('')
    if (!form.name.trim()) {
      setError2('An agency name is required.')
      return
    }
    setBusy(true)
    try {
      if (form.id) await put(`/admin/agencies/${form.id}`, form)
      else await post('/admin/agencies', form)
      toast.success(form.id ? 'Agency updated' : 'Agency created')
      setForm(null)
      reload()
    } catch (problem) {
      setError2(problem.message || 'The agency could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(row) {
    try {
      await del(`/admin/agencies/${row.id}`)
      toast.success('Agency deleted')
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The agency could not be deleted.')
    }
  }

  return (
    <div className="stack stack--24">
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Agency directory</h2>
          <div className="panel__actions">
            <Button size="sm" onClick={() => setForm({ ...EMPTY_AGENCY })}>New agency</Button>
          </div>
        </div>
        <div className="panel__body panel__body--flush">
          {loading && <div className="panel__body"><Skeleton height={140} /></div>}
          {error && <div className="panel__body"><ErrorNotice onRetry={reload}>{error}</ErrorNotice></div>}
          {!loading && !error && rows.length === 0 && (
            <div className="panel__body">
              <EmptyState
                title="No agencies listed"
                description="Add the agencies that publish open calls on the platform."
                action={<Button onClick={() => setForm({ ...EMPTY_AGENCY })}>Add agency</Button>}
              />
            </div>
          )}
          {!loading && rows.length > 0 && (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Country</th>
                    <th>Website</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td><p className="table__title">{row.name}</p></td>
                      <td>{row.country || '—'}</td>
                      <td>
                        {row.website ? (
                          <a className="link small" href={row.website} target="_blank" rel="noreferrer">
                            Visit
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td><StatusPill status={row.status} label={statusLabel(row.status)} /></td>
                      <td>
                        <RowActions>
                          <Button size="sm" variant="ghost" onClick={() => setForm({ ...row })}>Edit</Button>
                          <Button size="sm" variant="ghost" onClick={() => remove(row)}>Delete</Button>
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {form && (
        <form className="panel" onSubmit={submit} noValidate>
          <div className="panel__head">
            <h2 className="panel__title">{form.id ? 'Edit agency' : 'New agency'}</h2>
            <div className="panel__actions">
              <Button type="button" size="sm" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
            </div>
          </div>
          <div className="panel__body stack stack--16">
            <div className="formrow">
              <Field label="Agency name" htmlFor="ag-name">
                <input
                  id="ag-name"
                  className="input"
                  value={form.name || ''}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                />
              </Field>
              <Field label="Country" htmlFor="ag-country">
                <input
                  id="ag-country"
                  className="input"
                  value={form.country || ''}
                  onChange={(event) => setForm({ ...form, country: event.target.value })}
                />
              </Field>
            </div>
            <div className="formrow">
              <Field label="Official website" htmlFor="ag-website">
                <input
                  id="ag-website"
                  className="input"
                  type="url"
                  placeholder="https://"
                  value={form.website || ''}
                  onChange={(event) => setForm({ ...form, website: event.target.value })}
                />
              </Field>
              <Field label="Status" htmlFor="ag-status">
                <select
                  id="ag-status"
                  className="input input--select"
                  value={form.status || 'published'}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
            </div>
            <ImageUpload
              bucket="agency-logos"
              label="Agency logo"
              value={form.logo_url}
              onChange={(url) => setForm({ ...form, logo_url: url })}
            />
            <Field label="Description" htmlFor="ag-description">
              <textarea
                id="ag-description"
                className="input input--area"
                rows={4}
                value={form.description || ''}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            {error2 && <p className="field__error">{error2}</p>}
            <div className="form-actions">
              <Button type="submit" loading={busy}>{form.id ? 'Save changes' : 'Create agency'}</Button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}

/* ------------------------------- announcements --------------------------- */

const EMPTY_ANNOUNCEMENT = {
  title: '',
  category: 'general',
  excerpt: '',
  content: '',
  cover_image_url: '',
  status: 'draft',
  featured: false,
  scheduled_for: '',
  published_at: ''
}

function AnnouncementsSection() {
  const toast = useToast()
  const { data, error, loading, reload } = useResource('/admin/announcements')
  const [form, setForm] = useState(null)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState(null)

  const rows = data?.announcements || []

  function open(row) {
    setFormError('')
    setForm(
      row
        ? {
            ...row,
            scheduled_for: toLocalInput(row.scheduled_for),
            published_at: toLocalInput(row.published_at)
          }
        : { ...EMPTY_ANNOUNCEMENT }
    )
  }

  async function submit(event) {
    event.preventDefault()
    setFormError('')
    if (!form.title.trim()) {
      setFormError('An announcement title is required.')
      return
    }
    setBusy(true)
    const payload = {
      title: form.title.trim(),
      category: form.category || 'general',
      excerpt: form.excerpt || null,
      content: form.content || null,
      cover_image_url: form.cover_image_url || null,
      status: form.status,
      featured: Boolean(form.featured),
      scheduled_for: toIso(form.scheduled_for),
      published_at: toIso(form.published_at)
    }
    try {
      if (form.id) await put(`/admin/announcements/${form.id}`, payload)
      else await post('/admin/announcements', payload)
      toast.success(form.id ? 'Announcement updated' : 'Announcement created')
      setForm(null)
      reload()
    } catch (problem) {
      setFormError(problem.message || 'The announcement could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(row) {
    try {
      await del(`/admin/announcements/${row.id}`)
      toast.success('Announcement deleted')
      setConfirmId(null)
      reload()
    } catch (problem) {
      toast.error(problem.message || 'The announcement could not be deleted.')
    }
  }

  return (
    <div className="stack stack--24">
      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Announcements</h2>
          <div className="panel__actions">
            <Button size="sm" onClick={() => open(null)}>New announcement</Button>
          </div>
        </div>
        <div className="panel__body panel__body--flush">
          {loading && <div className="panel__body"><Skeleton height={140} /></div>}
          {error && <div className="panel__body"><ErrorNotice onRetry={reload}>{error}</ErrorNotice></div>}
          {!loading && !error && rows.length === 0 && (
            <div className="panel__body">
              <EmptyState
                title="No announcements"
                description="Publish updates about deadlines, callbacks and platform notices."
                action={<Button onClick={() => open(null)}>Write announcement</Button>}
              />
            </div>
          )}
          {!loading && rows.length > 0 && (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Published</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="table__title">{row.title}</p>
                        <p className="table__sub">{row.excerpt || '—'}</p>
                      </td>
                      <td>{row.category || 'general'}</td>
                      <td><StatusPill status={row.status} label={statusLabel(row.status)} /></td>
                      <td>{row.published_at ? formatDate(row.published_at) : '—'}</td>
                      <td>
                        <RowActions>
                          <Button size="sm" variant="ghost" onClick={() => open(row)}>Edit</Button>
                          {confirmId === row.id ? (
                            <Button size="sm" variant="danger" onClick={() => remove(row)}>Confirm</Button>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setConfirmId(row.id)}>Delete</Button>
                          )}
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {form && (
        <form className="panel" onSubmit={submit} noValidate>
          <div className="panel__head">
            <h2 className="panel__title">{form.id ? 'Edit announcement' : 'New announcement'}</h2>
            <div className="panel__actions">
              <Button type="button" size="sm" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
            </div>
          </div>
          <div className="panel__body stack stack--16">
            <div className="formrow">
              <Field label="Title" htmlFor="an-title">
                <input
                  id="an-title"
                  className="input"
                  value={form.title || ''}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  required
                />
              </Field>
              <Field label="Category" htmlFor="an-category">
                <select
                  id="an-category"
                  className="input input--select"
                  value={form.category || 'general'}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                >
                  <option value="general">General</option>
                  <option value="audition">Audition</option>
                  <option value="results">Results</option>
                  <option value="platform">Platform</option>
                </select>
              </Field>
            </div>
            <div className="formrow formrow--3">
              <Field label="Status" htmlFor="an-status">
                <select
                  id="an-status"
                  className="input input--select"
                  value={form.status || 'draft'}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  {ANNOUNCEMENT_STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Publish at" htmlFor="an-published" hint="Leave empty to publish immediately.">
                <input
                  id="an-published"
                  className="input"
                  type="datetime-local"
                  value={form.published_at || ''}
                  onChange={(event) => setForm({ ...form, published_at: event.target.value })}
                />
              </Field>
              <Field label="Schedule for" htmlFor="an-scheduled" hint="Used when status is Scheduled.">
                <input
                  id="an-scheduled"
                  className="input"
                  type="datetime-local"
                  value={form.scheduled_for || ''}
                  onChange={(event) => setForm({ ...form, scheduled_for: event.target.value })}
                />
              </Field>
            </div>
            <ImageUpload
              bucket="announcement-images"
              label="Cover image"
              value={form.cover_image_url}
              onChange={(url) => setForm({ ...form, cover_image_url: url })}
            />
            <Field label="Excerpt" htmlFor="an-excerpt">
              <textarea
                id="an-excerpt"
                className="input input--area"
                rows={2}
                value={form.excerpt || ''}
                onChange={(event) => setForm({ ...form, excerpt: event.target.value })}
              />
            </Field>
            <Field label="Content" htmlFor="an-content">
              <textarea
                id="an-content"
                className="input input--area"
                rows={8}
                value={form.content || ''}
                onChange={(event) => setForm({ ...form, content: event.target.value })}
              />
            </Field>
            <label className="check">
              <input
                type="checkbox"
                checked={Boolean(form.featured)}
                onChange={(event) => setForm({ ...form, featured: event.target.checked })}
              />
              <span>Feature this announcement</span>
            </label>
            {formError && <p className="field__error">{formError}</p>}
            <div className="form-actions">
              <Button type="submit" loading={busy}>{form.id ? 'Save changes' : 'Create announcement'}</Button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}

/* --------------------------------- settings ------------------------------ */

const SETTING_FIELDS = [
  { key: 'hero_eyebrow', label: 'Hero eyebrow', area: false },
  { key: 'hero_title', label: 'Hero headline', area: false },
  { key: 'hero_subtitle', label: 'Hero subtitle', area: true },
  { key: 'about_title', label: 'About heading', area: false },
  { key: 'about_body', label: 'About text', area: true },
  { key: 'contact_email', label: 'Contact email', area: false },
  { key: 'faq', label: 'FAQ entries', area: true, hint: 'One entry per line as Question | Answer.' }
]

function SettingsSection() {
  const toast = useToast()
  const { data, error, loading, reload } = useResource('/admin/settings')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (data?.settings) setForm({ ...data.settings })
  }, [data])

  async function submit(event) {
    event.preventDefault()
    setSaveError('')
    setBusy(true)
    try {
      await put('/admin/settings', { settings: form })
      toast.success('Website content saved')
      reload()
    } catch (problem) {
      setSaveError(problem.message || 'The content could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Website content</h2>
        <div className="panel__actions">
          <Tag>Homepage and about copy</Tag>
        </div>
      </div>
      <div className="panel__body">
        {loading && <Skeleton height={220} />}
        {error && <ErrorNotice onRetry={reload}>{error}</ErrorNotice>}
        {form && (
          <form className="stack stack--16" onSubmit={submit}>
            <InfoNotice tone="info" title="Live content">
              These values feed the public homepage and about page directly from Supabase.
            </InfoNotice>
            {SETTING_FIELDS.map((field) => (
              <Field key={field.key} label={field.label} htmlFor={`set-${field.key}`} hint={field.hint}>
                {field.area ? (
                  <textarea
                    id={`set-${field.key}`}
                    className="input input--area"
                    rows={field.key === 'faq' ? 6 : 3}
                    value={form[field.key] || ''}
                    onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                  />
                ) : (
                  <input
                    id={`set-${field.key}`}
                    className="input"
                    value={form[field.key] || ''}
                    onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                  />
                )}
              </Field>
            ))}
            {saveError && <p className="field__error">{saveError}</p>}
            <div className="form-actions">
              <Button type="submit" loading={busy}>Save content</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------- users -------------------------------- */

function UsersSection() {
  const { data, error, loading, reload } = useResource('/admin/users')
  const rows = data?.users || []

  return (
    <div className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Users</h2>
        <div className="panel__actions"><Tag>{rows.length} accounts</Tag></div>
      </div>
      <div className="panel__body panel__body--flush">
        {loading && <div className="panel__body"><Skeleton height={140} /></div>}
        {error && <div className="panel__body"><ErrorNotice onRetry={reload}>{error}</ErrorNotice></div>}
        {!loading && !error && rows.length === 0 && (
          <div className="panel__body">
            <EmptyState title="No accounts yet" description="Registered applicants appear here." />
          </div>
        )}
        {!loading && rows.length > 0 && (
          <div className="tablewrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Location</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><p className="table__title">{row.full_name || '—'}</p></td>
                    <td>{row.email}</td>
                    <td><Tag>{row.role === 'admin' ? 'Administrator' : 'Applicant'}</Tag></td>
                    <td>{[row.city, row.country].filter(Boolean).join(', ') || '—'}</td>
                    <td>{formatDate(row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

/* -------------------------------- overview ------------------------------- */

function OverviewSection({ onNavigate }) {
  const { data, error, loading, reload } = useResource('/admin/stats')
  const stats = data?.stats

  if (loading) return <Skeleton height={280} />
  if (error) return <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
  if (!stats) {
    return (
      <InfoNotice tone="warn" title="Database setup required">
        The Supabase schema has not been applied yet, so statistics are unavailable.
      </InfoNotice>
    )
  }

  return (
    <div className="stack stack--24">
      <div className="statgrid">
        <Stat label="Auditions" value={stats.totalAuditions} hint={`${stats.activeAuditions} active`} />
        <Stat label="Applications" value={stats.totalApplications} hint={`${stats.pending} new`} tone="accent" />
        <Stat label="Shortlisted" value={stats.shortlisted} hint={`${stats.underReview} under review`} />
        <Stat label="Accepted" value={stats.accepted} hint={`${stats.rejected} rejected`} />
      </div>

      <div className="statgrid">
        <Stat label="Agencies" value={stats.agencies} hint="Directory listings" />
        <Stat label="Announcements" value={stats.announcements} hint="All statuses" />
        <Stat label="Users" value={stats.totalUsers} hint="Registered accounts" />
        <Stat label="Expired" value={stats.expiredAuditions} hint="Past deadline" />
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Recent applications</h2>
          <div className="panel__actions">
            <Button size="sm" variant="ghost" onClick={() => onNavigate('applications')}>
              Review applicants
            </Button>
          </div>
        </div>
        <div className="panel__body panel__body--flush">
          {(stats.recentApplications || []).length === 0 ? (
            <div className="panel__body">
              <EmptyState title="No applications yet" description="Submissions will appear here." />
            </div>
          ) : (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Audition</th>
                    <th>Status</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentApplications.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="table__title">{row.full_name}</p>
                        <p className="table__sub">{row.email}</p>
                      </td>
                      <td>{row.auditions?.title || '—'}</td>
                      <td><StatusPill status={row.status} label={statusLabel(row.status)} /></td>
                      <td>{formatDateTime(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Recent registrations</h2>
          <div className="panel__actions">
            <Button size="sm" variant="ghost" onClick={() => onNavigate('users')}>All users</Button>
          </div>
        </div>
        <div className="panel__body panel__body--flush">
          {(stats.recentRegistrations || []).length === 0 ? (
            <div className="panel__body">
              <EmptyState title="No registrations yet" description="New applicants appear here." />
            </div>
          ) : (
            <div className="tablewrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentRegistrations.map((row) => (
                    <tr key={row.id}>
                      <td>{row.full_name || '—'}</td>
                      <td>{row.email}</td>
                      <td><Tag>{row.role === 'admin' ? 'Administrator' : 'Applicant'}</Tag></td>
                      <td>{formatDate(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------- shell -------------------------------- */

export default function Admin() {
  const { user } = useAuth()
  const [section, setSection] = useState('overview')

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="K-GLOBAL AUDITION control room"
        description={`Signed in as ${user?.email}. Only the authorized administrator can change content.`}
      >
        <div className="row">
          <Button to="/auditions" variant="outline">View public site</Button>
        </div>
      </PageHeader>

      <section className="section section--tight">
        <div className="container">
          <div className="dash">
            <aside className="dash__side">
              <nav className="dash__nav" aria-label="Admin sections">
                {SECTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={section === item.id ? 'dash__link dash__link--active' : 'dash__link'}
                    onClick={() => setSection(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
              <div className="dash__foot">
                <p className="tiny muted">
                  Every change is written to Supabase and reflected on the public website.
                </p>
                <Link className="link small" to="/">Back to site</Link>
              </div>
            </aside>

            <div className="dash__main">
              {section === 'overview' && <OverviewSection onNavigate={setSection} />}
              {section === 'auditions' && <AuditionsSection />}
              {section === 'applications' && <ApplicationsSection />}
              {section === 'agencies' && <AgenciesSection />}
              {section === 'announcements' && <AnnouncementsSection />}
              {section === 'settings' && <SettingsSection />}
              {section === 'users' && <UsersSection />}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
