import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, ErrorNotice, Skeleton, StatusPill, Tag } from '../components/ui'
import { AuditionCard } from '../components/AuditionCard'
import { categoryLabel, formatDate, formatDateTime, deadlineLabel } from '../lib/format'

function Row({ label, value }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div className="sidecard__row">
      <span className="sidecard__label">{label}</span>
      <span className="sidecard__value">{value}</span>
    </div>
  )
}

export default function AuditionDetail() {
  const { slug } = useParams()
  const { authenticated } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    setNotFound(false)
    get(`/auditions/${slug}`)
      .then((payload) => {
        if (alive) setData(payload)
      })
      .catch((problem) => {
        if (!alive) return
        if (problem.status === 404) setNotFound(true)
        else setError(problem.message || 'This audition could not load.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [slug])

  if (loading) {
    return (
      <section className="section">
        <div className="container">
          <Skeleton height={320} />
          <div className="mt-32">
            <Skeleton height={220} />
          </div>
        </div>
      </section>
    )
  }

  if (notFound) {
    return (
      <section className="section">
        <div className="container container--narrow center">
          <p className="eyebrow">Not found</p>
          <h1 className="pageheader__title">This audition is no longer listed</h1>
          <p className="section-desc">
            The posting may have been unpublished or archived by the administrator.
          </p>
          <Button to="/auditions" variant="outline">Back to the directory</Button>
        </div>
      </section>
    )
  }

  if (error || !data?.audition) {
    return (
      <section className="section">
        <div className="container container--narrow">
          <ErrorNotice onRetry={() => window.location.reload()}>
            {error || 'This audition could not load.'}
          </ErrorNotice>
        </div>
      </section>
    )
  }

  const audition = data.audition
  const related = data.related || []
  const state = audition.state || 'open'
  const open = state === 'open'
  const documents = Array.isArray(audition.required_documents)
    ? audition.required_documents
    : typeof audition.required_documents === 'string' && audition.required_documents.trim()
      ? audition.required_documents.split('\n').filter(Boolean)
      : []

  return (
    <>
      <section className="detail">
        <div className="container">
          <p className="eyebrow">
            <Link to="/auditions" className="linkbtn">Directory</Link> · {categoryLabel(audition.category)}
          </p>
          <div className="detail__grid">
            <div>
              <div className="detail__cover">
                {audition.cover_image_url ? (
                  <img src={audition.cover_image_url} alt={`${audition.title} cover`} />
                ) : (
                  <div className="card__media--placeholder">
                    <span className="hero__initial">{(audition.title || 'A').charAt(0)}</span>
                  </div>
                )}
              </div>

              <div className="detail__section">
                <div className="row row--between">
                  <h1 className="detail__title">{audition.title}</h1>
                  <StatusPill
                    status={state}
                    label={state === 'open' ? 'Open' : state === 'upcoming' ? 'Upcoming' : 'Closed'}
                  />
                </div>
                <p className="muted">
                  {[audition.agency_name, audition.city, audition.country].filter(Boolean).join(' · ')}
                </p>
                {audition.description && <p className="lede">{audition.description}</p>}
              </div>

              <div className="detail__section">
                <h2 className="detail__title">Requirements</h2>
                <div className="kv">
                  <Row label="Category" value={categoryLabel(audition.category)} />
                  <Row label="Format" value={audition.mode === 'online' ? 'Online audition' : audition.mode === 'offline' ? 'In-person audition' : null} />
                  <Row
                    label="Age"
                    value={
                      audition.age_min || audition.age_max
                        ? `${audition.age_min ?? 'Any'} – ${audition.age_max ?? 'Any'}`
                        : 'Open to all ages'
                    }
                  />
                  <Row label="Gender" value={audition.gender_requirement} />
                  <Row label="Nationality" value={audition.nationality_requirement} />
                  <Row label="Opens" value={audition.opens_at ? formatDateTime(audition.opens_at) : null} />
                  <Row label="Deadline" value={audition.deadline ? formatDateTime(audition.deadline) : 'Rolling'} />
                </div>
              </div>

              {documents.length > 0 && (
                <div className="detail__section">
                  <h2 className="detail__title">Required documents</h2>
                  <ul className="prose">
                    {documents.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {audition.instructions && (
                <div className="detail__section">
                  <h2 className="detail__title">Audition instructions</h2>
                  <div className="prose">
                    {String(audition.instructions)
                      .split(/\n{2,}/)
                      .filter(Boolean)
                      .map((paragraph) => (
                        <p key={paragraph.slice(0, 40)}>{paragraph}</p>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <aside>
              <div className="sidecard">
                <p className="sidecard__label">Application status</p>
                <p className="sidecard__value">{deadlineLabel(audition)}</p>

                <Row label="Deadline" value={audition.deadline ? formatDate(audition.deadline) : 'Rolling'} />
                <Row label="Agency" value={audition.agency_name} />
                <Row label="Location" value={[audition.city, audition.country].filter(Boolean).join(', ')} />
                <Row label="Format" value={audition.mode === 'online' ? 'Online' : audition.mode === 'offline' ? 'In person' : null} />

                <div className="sidecard__cta">
                  {open ? (
                    <Button
                      to={authenticated ? `/apply/${audition.slug}` : `/login?next=${encodeURIComponent(`/apply/${audition.slug}`)}`}
                      block
                      size="lg"
                    >
                      {authenticated ? 'Apply now' : 'Sign in to apply'}
                    </Button>
                  ) : (
                    <Button block size="lg" disabled>
                      {state === 'upcoming' ? 'Applications not open yet' : 'Applications closed'}
                    </Button>
                  )}
                </div>

                <p className="sidecard__note">
                  {open
                    ? 'Your application and uploaded files stay private between you and the review team.'
                    : state === 'upcoming'
                      ? 'Save this page and return once the opening date passes.'
                      : 'This posting is closed. Browse the directory for open calls.'}
                </p>

                {audition.category && (
                  <div className="mt-8">
                    <Tag>{categoryLabel(audition.category)}</Tag>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section section--paper">
          <div className="container">
            <div className="section-heading">
              <p className="eyebrow">Related</p>
              <h2 className="section-title">Other open calls</h2>
            </div>
            <div className="grid grid--3">
              {related.map((item) => (
                <AuditionCard key={item.id} audition={item} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
