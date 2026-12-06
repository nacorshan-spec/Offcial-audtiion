import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { get } from '../lib/api'
import { Button, EmptyState, ErrorNotice, Field, SkeletonCard } from '../components/ui'
import { PageHeader } from '../components/Layout'
import { AuditionCard } from '../components/AuditionCard'

const STATES = [
  { value: '', label: 'Any status' },
  { value: 'open', label: 'Open now' },
  { value: 'upcoming', label: 'Opening soon' },
  { value: 'closed', label: 'Closed' }
]

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'deadline', label: 'Closing soonest' },
  { value: 'featured', label: 'Featured first' }
]

export default function Auditions() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') || '')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const category = params.get('category') || ''
  const country = params.get('country') || ''
  const agency = params.get('agency') || ''
  const state = params.get('state') || ''
  const sort = params.get('sort') || 'newest'
  const key = params.toString()

  // Debounce the free-text search into the URL so filters stay shareable.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params)
      if (search.trim()) next.set('q', search.trim())
      else next.delete('q')
      if (next.toString() !== params.toString()) setParams(next, { replace: true })
    }, 350)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    get(`/auditions${key ? `?${key}` : ''}`)
      .then((payload) => {
        if (alive) setData(payload)
      })
      .catch((problem) => {
        if (alive) setError(problem.message || 'The audition directory could not load.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [key])

  function update(name, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  const categories = data?.categories || []
  const countries = data?.countries || []
  const agencies = data?.agencies || []
  const auditions = data?.auditions || []
  const activeFilters = ['q', 'category', 'country', 'agency', 'state'].filter((name) => params.get(name))

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Open auditions"
        description="Every published open call in one place. Filter by discipline, country or agency to find the stage that fits your talent."
      />

      <section className="section section--tight">
        <div className="container">
          <div className="filterbar">
            <div className="filters">
              <Field label="Search" htmlFor="audition-search">
                <input
                  id="audition-search"
                  className="input"
                  type="search"
                  placeholder="Title, agency, city…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </Field>

              <Field label="Category" htmlFor="filter-category">
                <select
                  id="filter-category"
                  className="input input--select"
                  value={category}
                  onChange={(event) => update('category', event.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Country" htmlFor="filter-country">
                <select
                  id="filter-country"
                  className="input input--select"
                  value={country}
                  onChange={(event) => update('country', event.target.value)}
                >
                  <option value="">All countries</option>
                  {countries.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Agency" htmlFor="filter-agency">
                <select
                  id="filter-agency"
                  className="input input--select"
                  value={agency}
                  onChange={(event) => update('agency', event.target.value)}
                >
                  <option value="">All agencies</option>
                  {agencies.map((item) => (
                    <option key={item.id || item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Status" htmlFor="filter-state">
                <select
                  id="filter-state"
                  className="input input--select"
                  value={state}
                  onChange={(event) => update('state', event.target.value)}
                >
                  {STATES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Sort" htmlFor="filter-sort">
                <select
                  id="filter-sort"
                  className="input input--select"
                  value={sort}
                  onChange={(event) => update('sort', event.target.value)}
                >
                  {SORTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>

              {activeFilters.length > 0 && (
                <div className="filters__actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearch('')
                      setParams(new URLSearchParams(), { replace: true })
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="resultbar">
            <p className="small muted">
              {loading && !data
                ? 'Loading auditions…'
                : `${data?.total ?? auditions.length} audition${(data?.total ?? auditions.length) === 1 ? '' : 's'}`}
              {activeFilters.length > 0 && ' matching your filters'}
            </p>
          </div>

          {error && <ErrorNotice onRetry={() => setParams(new URLSearchParams(params), { replace: true })}>{error}</ErrorNotice>}

          {loading && !data ? (
            <div className="grid grid--3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : auditions.length ? (
            <div className="grid grid--3">
              {auditions.map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          ) : (
            !error && (
              <EmptyState
                title="No auditions match these filters"
                description="Try widening the category or country, or clear the filters to see every open call."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('')
                      setParams(new URLSearchParams(), { replace: true })
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            )
          )}
        </div>
      </section>
    </>
  )
}
