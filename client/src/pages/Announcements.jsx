import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get } from '../lib/api'
import { Button, EmptyState, ErrorNotice, Skeleton, Tag } from '../components/ui'
import { PageHeader } from '../components/Layout'
import { formatDate, formatDateTime } from '../lib/format'

export function Announcements() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState('All')

  useEffect(() => {
    let alive = true
    get('/announcements')
      .then((payload) => alive && setData(payload))
      .catch((problem) => alive && setError(problem.message || 'Announcements could not load.'))
    return () => {
      alive = false
    }
  }, [])

  const announcements = data?.announcements || []
  const categories = ['All', ...Array.from(new Set(announcements.map((item) => item.category).filter(Boolean)))]
  const visible = active === 'All' ? announcements : announcements.filter((item) => item.category === active)

  return (
    <>
      <PageHeader
        eyebrow="Newsroom"
        title="Announcements"
        description="Official notices about auditions, schedules and platform updates."
      />

      <section className="section section--tight">
        <div className="container">
          {error && <ErrorNotice onRetry={() => window.location.reload()}>{error}</ErrorNotice>}

          {categories.length > 1 && (
            <div className="tabs">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={active === category ? 'tab tab--active' : 'tab'}
                  onClick={() => setActive(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          )}

          {!data ? (
            <div className="stack stack--16">
              <Skeleton height={120} />
              <Skeleton height={120} />
            </div>
          ) : visible.length ? (
            <div className="stack stack--16">
              {visible.map((item) => (
                <article key={item.id} className="card card--flat">
                  <div className="card__body">
                    <p className="card__meta">
                      <Tag>{item.category || 'Notice'}</Tag>
                      <span className="small muted">
                        {formatDate(item.published_at || item.created_at)}
                      </span>
                      {item.featured && <Tag>Featured</Tag>}
                    </p>
                    <h2 className="card__title">
                      <Link to={`/announcements/${item.slug}`}>{item.title}</Link>
                    </h2>
                    {item.excerpt && <p className="card__text">{item.excerpt}</p>}
                    <div className="card__foot">
                      <Link className="linkbtn" to={`/announcements/${item.slug}`}>
                        Read announcement →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No announcements yet"
              description="Published notices will be listed here as soon as the administrator posts them."
              action={<Button to="/auditions" variant="outline">Browse auditions</Button>}
            />
          )}
        </div>
      </section>
    </>
  )
}

export function AnnouncementDetail() {
  const { slug } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let alive = true
    setData(null)
    setError('')
    setNotFound(false)
    get(`/announcements/${slug}`)
      .then((payload) => alive && setData(payload))
      .catch((problem) => {
        if (!alive) return
        if (problem.status === 404) setNotFound(true)
        else setError(problem.message || 'This announcement could not load.')
      })
    return () => {
      alive = false
    }
  }, [slug])

  if (notFound) {
    return (
      <section className="section">
        <div className="container container--narrow center">
          <h1 className="pageheader__title">Announcement not found</h1>
          <p className="section-desc">It may have been unpublished or archived.</p>
          <Button to="/announcements" variant="outline">All announcements</Button>
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="section">
        <div className="container container--narrow">
          <ErrorNotice onRetry={() => window.location.reload()}>{error}</ErrorNotice>
        </div>
      </section>
    )
  }

  if (!data?.announcement) {
    return (
      <section className="section">
        <div className="container container--narrow">
          <Skeleton height={260} />
        </div>
      </section>
    )
  }

  const item = data.announcement
  const paragraphs = String(item.content || item.excerpt || '')
    .split(/\n{2,}/)
    .filter(Boolean)

  return (
    <article className="section">
      <div className="container container--narrow">
        <p className="eyebrow">
          <Link to="/announcements" className="linkbtn">Announcements</Link>
          {item.category ? ` · ${item.category}` : ''}
        </p>
        <h1 className="pageheader__title">{item.title}</h1>
        <p className="small muted">
          {formatDateTime(item.published_at || item.created_at)}
        </p>

        {item.image_url && (
          <div className="detail__cover mt-32">
            <img src={item.image_url} alt="" />
          </div>
        )}

        <div className="prose mt-32">
          {paragraphs.length ? (
            paragraphs.map((paragraph) => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)
          ) : (
            <p className="muted">No further details were provided.</p>
          )}
        </div>

        <div className="mt-32">
          <Button to="/auditions" variant="outline">Browse open auditions</Button>
        </div>
      </div>
    </article>
  )
}
