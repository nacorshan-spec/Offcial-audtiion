import { useCallback, useEffect, useState } from 'react'
import { adminRequest, adminUpload } from '../lib/api.js'
import { useSiteConfig } from '../lib/site.js'
import {
  categoryLabel,
  formatDate,
  isoToManilaInput,
  manilaInputToIso,
  mediaUrl,
  statusLabel
} from '../lib/format.js'
import { ArticleBody, Empty, Loading } from '../components/ui.jsx'
import { RESOURCES, emptyForm } from './schema.js'

const IMAGE_TYPES = 'image/jpeg,image/png,image/webp'

function toFormValue(field, value) {
  if (field.type === 'datetime') return isoToManilaInput(value)
  if (field.type === 'checkbox') return Boolean(value)
  if (field.type === 'links' || field.type === 'gallery' || field.type === 'tracks') {
    return Array.isArray(value) ? value : []
  }
  if (value === null || value === undefined) return field.type === 'number' ? '' : ''
  return value
}

function toPayloadValue(field, value) {
  switch (field.type) {
    case 'datetime':
      return manilaInputToIso(value)
    case 'checkbox':
      return Boolean(value)
    case 'number':
      return value === '' || value === null ? null : Number(value)
    case 'relation':
      return value === '' || value === null ? null : value
    case 'links':
      return (value || [])
        .map((entry) => ({
          label: String(entry?.label || '').trim(),
          url: String(entry?.url || '').trim()
        }))
        .filter((entry) => entry.url)
    case 'tracks':
      return (value || [])
        .map((entry, index) => ({
          title: String(entry?.title || '').trim(),
          duration: String(entry?.duration || '').trim(),
          position: index + 1
        }))
        .filter((entry) => entry.title)
    case 'gallery':
      return (value || []).filter(Boolean)
    case 'date':
      return value ? String(value) : null
    default:
      return value === undefined || value === null ? '' : value
  }
}

function MediaField({ field, value, onChange, token, supabaseUrl, busy, setBusy, setError }) {
  const upload = async (file) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const result = await adminUpload(token, { file, bucket: field.bucket })
      onChange(`${result.bucket}/${result.path}`)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const preview = mediaUrl(value, supabaseUrl)

  return (
    <div className="ad-media-field">
      <div className="ad-media-field__preview">
        {preview ? <img src={preview} alt="" /> : <span>No file</span>}
      </div>
      <div className="ad-media-field__side">
        <input
          type="file"
          accept={IMAGE_TYPES}
          onChange={(event) => upload(event.target.files?.[0])}
          disabled={busy}
        />
        <p className="ad-hint">Bucket: {field.bucket} · JPG, PNG or WEBP</p>
        {value ? (
          <button type="button" className="ad-btn ad-btn--sm" onClick={() => onChange('')}>
            Remove file
          </button>
        ) : null}
      </div>
    </div>
  )
}

function GalleryField({ field, value, onChange, token, supabaseUrl, busy, setBusy, setError }) {
  const items = Array.isArray(value) ? value : []

  const upload = async (files) => {
    if (!files?.length) return
    setBusy(true)
    setError(null)
    try {
      const next = [...items]
      for (const file of Array.from(files)) {
        const result = await adminUpload(token, { file, bucket: field.bucket })
        next.push(`${result.bucket}/${result.path}`)
      }
      onChange(next)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="ad-gallery">
        {items.map((ref, index) => (
          <div key={`${ref}-${index}`} className="ad-gallery__item">
            {mediaUrl(ref, supabaseUrl) ? <img src={mediaUrl(ref, supabaseUrl)} alt="" /> : null}
            <button
              type="button"
              className="ad-gallery__remove"
              onClick={() => onChange(items.filter((_, i) => i !== index))}
              aria-label="Remove image"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <input
        type="file"
        accept={IMAGE_TYPES}
        multiple
        onChange={(event) => upload(event.target.files)}
        disabled={busy}
      />
      <p className="ad-hint">Bucket: {field.bucket} · multiple images allowed</p>
    </div>
  )
}

function LinksField({ value, onChange }) {
  const items = Array.isArray(value) ? value : []
  const update = (index, key, next) => {
    onChange(items.map((entry, i) => (i === index ? { ...entry, [key]: next } : entry)))
  }
  return (
    <div className="ad-rows">
      {items.map((entry, index) => (
        <div key={index} className="ad-rows__row">
          <input
            type="text"
            placeholder="Label (Spotify)"
            value={entry?.label || ''}
            onChange={(event) => update(index, 'label', event.target.value)}
          />
          <input
            type="url"
            placeholder="https://"
            value={entry?.url || ''}
            onChange={(event) => update(index, 'url', event.target.value)}
          />
          <button
            type="button"
            className="ad-btn ad-btn--sm"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="ad-btn ad-btn--sm" onClick={() => onChange([...items, { label: '', url: '' }])}>
        Add link
      </button>
    </div>
  )
}

function TracksField({ value, onChange }) {
  const items = Array.isArray(value) ? value : []
  const update = (index, key, next) => {
    onChange(items.map((entry, i) => (i === index ? { ...entry, [key]: next } : entry)))
  }
  return (
    <div className="ad-rows">
      {items.map((entry, index) => (
        <div key={index} className="ad-rows__row">
          <span className="ad-rows__index">{String(index + 1).padStart(2, '0')}</span>
          <input
            type="text"
            placeholder="Track title"
            value={entry?.title || ''}
            onChange={(event) => update(index, 'title', event.target.value)}
          />
          <input
            type="text"
            placeholder="3:24"
            value={entry?.duration || ''}
            onChange={(event) => update(index, 'duration', event.target.value)}
          />
          <button
            type="button"
            className="ad-btn ad-btn--sm"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="ad-btn ad-btn--sm" onClick={() => onChange([...items, { title: '', duration: '' }])}>
        Add track
      </button>
    </div>
  )
}

export default function ResourcePanel({ resourceKey, token, lookups, onChanged }) {
  const resource = RESOURCES[resourceKey]
  const site = useSiteConfig()
  const supabaseUrl = site?.supabaseUrl
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [query, setQuery] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    adminRequest(token, `/api/admin/${resource.api}`)
      .then((payload) => {
        setItems(payload?.items || [])
        setError(null)
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [token, resource.api])

  useEffect(() => {
    load()
  }, [load])

  const startCreate = () => {
    setNotice(null)
    setForm({ ...emptyForm(resource), __mode: 'create' })
  }

  const startEdit = (item) => {
    setNotice(null)
    const next = { __mode: 'edit', id: item.id }
    for (const field of resource.fields) next[field.name] = toFormValue(field, item[field.name])
    setForm(next)
  }

  const setValue = (name, value) => setForm((previous) => ({ ...previous, [name]: value }))

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const payload = {}
      for (const field of resource.fields) {
        payload[field.name] = toPayloadValue(field, form[field.name])
      }
      if (form.__mode === 'create') {
        await adminRequest(token, `/api/admin/${resource.api}`, { method: 'POST', body: payload })
        setNotice(`${resource.singular} created in Supabase.`)
      } else {
        await adminRequest(token, `/api/admin/${resource.api}/${form.id}`, { method: 'PATCH', body: payload })
        setNotice(`${resource.singular} updated.`)
      }
      setForm(null)
      load()
      onChanged?.()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (item, status) => {
    setError(null)
    try {
      await adminRequest(token, `/api/admin/${resource.api}/${item.id}`, {
        method: 'PATCH',
        body: { status }
      })
      setNotice(status === 'published' ? 'Published. Live content refreshed.' : `Moved to ${status}.`)
      load()
      onChanged?.()
    } catch (statusError) {
      setError(statusError.message)
    }
  }

  const remove = async (item) => {
    const label = item[resource.titleField] || 'this record'
    if (!window.confirm(`Delete “${label}” permanently? This cannot be undone.`)) return
    setError(null)
    try {
      await adminRequest(token, `/api/admin/${resource.api}/${item.id}`, { method: 'DELETE' })
      setNotice('Record deleted.')
      load()
      onChanged?.()
    } catch (removeError) {
      setError(removeError.message)
    }
  }

  const filtered = query.trim()
    ? items.filter((item) =>
        String(item[resource.titleField] || '')
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      )
    : items

  const renderField = (field) => {
    const value = form[field.name]
    if (field.type === 'media') {
      return (
        <MediaField
          field={field}
          value={value}
          onChange={(next) => setValue(field.name, next)}
          token={token}
          supabaseUrl={supabaseUrl}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
        />
      )
    }
    if (field.type === 'gallery') {
      return (
        <GalleryField
          field={field}
          value={value}
          onChange={(next) => setValue(field.name, next)}
          token={token}
          supabaseUrl={supabaseUrl}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
        />
      )
    }
    if (field.type === 'links') {
      return <LinksField value={value} onChange={(next) => setValue(field.name, next)} />
    }
    if (field.type === 'tracks') {
      return <TracksField value={value} onChange={(next) => setValue(field.name, next)} />
    }
    if (field.type === 'select') {
      return (
        <select value={value ?? ''} onChange={(event) => setValue(field.name, event.target.value)}>
          {!field.required ? <option value="">—</option> : null}
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )
    }
    if (field.type === 'relation') {
      const source = lookups?.[field.source] || []
      return (
        <select value={value ?? ''} onChange={(event) => setValue(field.name, event.target.value)}>
          <option value="">—</option>
          {source.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name || option.title || option.id}
            </option>
          ))}
        </select>
      )
    }
    if (field.type === 'checkbox') {
      return (
        <label className="ad-check">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => setValue(field.name, event.target.checked)}
          />
          <span>{field.label}</span>
        </label>
      )
    }
    if (field.type === 'textarea' || field.type === 'content') {
      return (
        <textarea
          rows={field.type === 'content' ? 10 : field.rows || 4}
          value={value ?? ''}
          onChange={(event) => setValue(field.name, event.target.value)}
        />
      )
    }
    if (field.type === 'date') {
      return (
        <input
          type="date"
          value={value ? String(value).slice(0, 10) : ''}
          onChange={(event) => setValue(field.name, event.target.value)}
        />
      )
    }
    if (field.type === 'datetime') {
      return (
        <input
          type="datetime-local"
          value={value || ''}
          onChange={(event) => setValue(field.name, event.target.value)}
        />
      )
    }
    if (field.type === 'number') {
      return (
        <input
          type="number"
          value={value ?? ''}
          onChange={(event) => setValue(field.name, event.target.value)}
        />
      )
    }
    return (
      <input
        type="text"
        value={value ?? ''}
        onChange={(event) => setValue(field.name, event.target.value)}
        required={field.required}
      />
    )
  }

  return (
    <section className="ad-panel">
      <header className="ad-panel__head">
        <div>
          <h1 className="ad-panel__title">{resource.label}</h1>
          <p className="ad-panel__sub">
            {resource.site} · saved to the shared Supabase project
          </p>
        </div>
        <div className="ad-panel__tools">
          <input
            type="search"
            placeholder="Search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="ad-search"
          />
          <button type="button" className="ad-btn ad-btn--solid" onClick={startCreate}>
            New {resource.singular.toLowerCase()}
          </button>
        </div>
      </header>

      {notice ? <p className="ad-notice">{notice}</p> : null}
      {error ? <p className="ad-error">{error}</p> : null}

      {form ? (
        <form className="ad-editor" onSubmit={save}>
          <div className="ad-editor__head">
            <h2>
              {form.__mode === 'create' ? `New ${resource.singular.toLowerCase()}` : `Edit ${resource.singular.toLowerCase()}`}
            </h2>
            <button type="button" className="ad-btn ad-btn--sm" onClick={() => setForm(null)}>
              Close
            </button>
          </div>
          <div className="ad-grid">
            {resource.fields.map((field) => (
              <div
                key={field.name}
                className={`ad-field ${field.type === 'content' || field.type === 'gallery' || field.type === 'media' || field.type === 'links' || field.type === 'tracks' ? 'ad-field--wide' : ''}`}
              >
                {field.type === 'checkbox' ? null : (
                  <span className="ad-field__label">
                    {field.label}
                    {field.required ? <em> *</em> : null}
                  </span>
                )}
                {renderField(field)}
                {field.help ? <p className="ad-hint">{field.help}</p> : null}
              </div>
            ))}
          </div>
          <div className="ad-editor__foot">
            <button type="submit" className="ad-btn ad-btn--solid" disabled={busy}>
              {busy ? 'Saving…' : 'Save to Supabase'}
            </button>
            <button type="button" className="ad-btn" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {loading ? <Loading label="Loading records" /> : null}
      {!loading && filtered.length === 0 ? (
        <Empty label="No records yet" text="Create the first record — it is written straight to the shared Supabase database." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>{resource.singular}</th>
                {resource.subtitleFields?.map((field) => (
                  <th key={field}>{field.replace(/_/g, ' ')}</th>
                ))}
                {resource.statusAware ? <th>Status</th> : null}
                <th>Updated</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item[resource.titleField] || '—'}</strong>
                    {item.slug ? <span className="ad-table__slug">/{item.slug}</span> : null}
                  </td>
                  {resource.subtitleFields?.map((field) => (
                    <td key={field}>
                      {field === 'category'
                        ? categoryLabel(item[field])
                        : field === 'status'
                          ? statusLabel(item[field])
                          : item[field] || '—'}
                    </td>
                  ))}
                  {resource.statusAware ? (
                    <td>
                      <span className={`ad-badge ad-badge--${item.status || 'draft'}`}>
                        {statusLabel(item.status || 'draft')}
                      </span>
                      {item.scheduled_for && item.status === 'scheduled' ? (
                        <span className="ad-table__slug">{formatDate(item.scheduled_for, 'datetime')}</span>
                      ) : null}
                    </td>
                  ) : null}
                  <td className="ad-table__muted">{formatDate(item.updated_at || item.created_at, 'datetime')}</td>
                  <td className="ad-table__actions">
                    <button type="button" className="ad-btn ad-btn--sm" onClick={() => startEdit(item)}>
                      Edit
                    </button>
                    {resource.statusAware ? (
                      <>
                        <button type="button" className="ad-btn ad-btn--sm" onClick={() => setPreview(item)}>
                          Preview
                        </button>
                        {item.status === 'published' ? (
                          <button type="button" className="ad-btn ad-btn--sm" onClick={() => setStatus(item, 'draft')}>
                            Unpublish
                          </button>
                        ) : (
                          <button type="button" className="ad-btn ad-btn--sm" onClick={() => setStatus(item, 'published')}>
                            Publish
                          </button>
                        )}
                        {item.status !== 'archived' ? (
                          <button type="button" className="ad-btn ad-btn--sm" onClick={() => setStatus(item, 'archived')}>
                            Archive
                          </button>
                        ) : null}
                      </>
                    ) : null}
                    <button type="button" className="ad-btn ad-btn--sm ad-btn--danger" onClick={() => remove(item)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {preview ? (
        <div className="ad-modal" role="dialog" aria-modal="true">
          <div className="ad-modal__card">
            <div className="ad-modal__head">
              <span className="ad-badge">Preview · not public yet</span>
              <button type="button" className="ad-btn ad-btn--sm" onClick={() => setPreview(null)}>
                Close
              </button>
            </div>
            <p className="ad-modal__kicker">
              {categoryLabel(preview.category)} · {formatDate(preview.published_at || preview.scheduled_for, 'datetime')}
            </p>
            <h2 className="ad-modal__title">{preview.title}</h2>
            {mediaUrl(preview.poster_path || preview.hero_image_path, supabaseUrl) ? (
              <img
                className="ad-modal__poster"
                src={mediaUrl(preview.poster_path || preview.hero_image_path, supabaseUrl)}
                alt=""
              />
            ) : null}
            {preview.excerpt ? <p className="ad-modal__excerpt">{preview.excerpt}</p> : null}
            <ArticleBody content={preview.content} />
          </div>
        </div>
      ) : null}
    </section>
  )
}
