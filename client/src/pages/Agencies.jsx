import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get } from '../lib/api'
import { Button, EmptyState, ErrorNotice, Skeleton, SkeletonCard, Tag } from '../components/ui'
import { PageHeader } from '../components/Layout'
import { AuditionCard } from '../components/AuditionCard'

export function Agencies() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    get('/agencies')
      .then((payload) => alive && setData(payload))
      .catch((problem) => alive && setError(problem.message || 'The agency directory could not load.'))
    return () => {
      alive = false
    }
  }, [])

  const agencies = data?.agencies || []

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Entertainment agencies"
        description="Agencies and labels that publish open calls through K-GLOBAL AUDITION. Each profile lists the auditions currently open."
      />

      <section className="section section--tight">
        <div className="container">
          {error && <ErrorNotice onRetry={() => window.location.reload()}>{error}</ErrorNotice>}

          {!data ? (
            <div className="agencygrid">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : agencies.length ? (
            <div className="agencygrid">
              {agencies.map((agency) => (
                <Link key={agency.id} to={`/agencies/${agency.slug}`} className="agencytile">
                  <div className="agencytile__logo">
                    {agency.logo_url ? (
                      <img src={agency.logo_url} alt={`${agency.name} logo`} loading="lazy" />
                    ) : (
                      <span aria-hidden="true">{(agency.name || 'A').charAt(0)}</span>
                    )}
                  </div>
                  <p className="agencytile__name">{agency.name}</p>
                  <p className="agencytile__meta">
                    {[agency.country, agency.description?.slice(0, 90)].filter(Boolean).join(' · ')}
                  </p>
                  <span className="tag">
                    {agency.open_auditions ?? 0} open audition{(agency.open_auditions ?? 0) === 1 ? '' : 's'}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No agency listings yet"
              description="Agency profiles published by the administrator will appear here with their open calls."
              action={<Button to="/auditions" variant="outline">Browse auditions</Button>}
            />
          )}

          <p className="small muted mt-32">
            Listings describe auditions published on this platform. K-GLOBAL AUDITION is an
            independent platform and does not claim partnerships with the companies listed.
          </p>
        </div>
      </section>
    </>
  )
}

export function AgencyDetail() {
  const { slug } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let alive = true
    setData(null)
    setError('')
    setNotFound(false)
    get(`/agencies/${slug}`)
      .then((payload) => alive && setData(payload))
      .catch((problem) => {
        if (!alive) return
        if (problem.status === 404) setNotFound(true)
        else setError(problem.message || 'This agency could not load.')
      })
    return () => {
      alive = false
    }
  }, [slug])

  if (notFound) {
    return (
      <section className="section">
        <div className="container container--narrow center">
          <h1 className="pageheader__title">Agency not found</h1>
          <p className="section-desc">This profile may have been unpublished.</p>
          <Button to="/agencies" variant="outline">Back to agencies</Button>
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

  if (!data) {
    return (
      <section className="section">
        <div className="container">
          <Skeleton height={200} />
        </div>
      </section>
    )
  }

  const agency = data.agency
  const auditions = data.auditions || []

  return (
    <>
      <section className="section section--tight">
        <div className="container">
          <div className="split">
            <div className="split__media" aria-hidden="true">
              {agency.logo_url ? (
                <img src={agency.logo_url} alt="" />
              ) : (
                <span className="hero__initial">{(agency.name || 'A').charAt(0)}</span>
              )}
            </div>
            <div className="split__body">
              <p className="eyebrow">Agency</p>
              <h1 className="pageheader__title">{agency.name}</h1>
              <p className="muted">{[agency.country, agency.city].filter(Boolean).join(' · ')}</p>
              {agency.description && <p className="lede">{agency.description}</p>}
              <div className="row mt-32">
                {agency.website_url && (
                  <Button href={agency.website_url} variant="outline" target="_blank" rel="noreferrer noopener">
                    Official website ↗
                  </Button>
                )}
                <Button to="/auditions" variant="ghost">All auditions</Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-heading">
            <p className="eyebrow">Open calls</p>
            <h2 className="section-title">Auditions from {agency.name}</h2>
          </div>
          {auditions.length ? (
            <div className="grid grid--3">
              {auditions.map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No auditions listed right now"
              description="This agency has no published open calls at the moment."
              action={<Button to="/auditions" variant="outline">Browse other auditions</Button>}
            />
          )}
          <div className="mt-32">
            <Tag>Independent listing</Tag>
          </div>
        </div>
      </section>
    </>
  )
}
