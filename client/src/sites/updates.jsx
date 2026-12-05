import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useApi } from '../lib/api.js'
import { useSiteConfig } from '../lib/site.js'
import { categoryLabel, formatDate, mediaUrl, statusLabel, truncate } from '../lib/format.js'
import {
  ArticleBody,
  Empty,
  ErrorState,
  Loading,
  Media,
  PageHead,
  SectionHead
} from '../components/ui.jsx'

function useUpdates() {
  return useApi('/api/updates')
}

function kindOf(item) {
  return item?.kind || (item?.excerpt !== undefined && !item?.cover_path ? 'announcement' : 'announcement')
}

function EntryRow({ item, supabaseUrl, showThumb = true }) {
  const cover = mediaUrl(item.cover_path || item.poster_path, supabaseUrl)
  return (
    <Link to={`/updates/${item.slug}`} className="row">
      {showThumb && cover ? (
        <div className="row__thumb">
          <img src={cover} alt="" loading="lazy" />
        </div>
      ) : (
        <div className="row__date">{formatDate(item.published_at || item.starts_at)}</div>
      )}
      <div>
        <p className="row__kicker">
          {categoryLabel(item.category) || (item.starts_at ? 'Event' : 'Notice')}
          {item.is_pinned ? ' · Pinned' : ''}
        </p>
        <p className="row__title">{item.title}</p>
        <p className="row__excerpt">
          {item.excerpt || truncate(item.content || item.description, 170)}
        </p>
      </div>
      <div className="row__aside">{formatDate(item.published_at || item.starts_at)}</div>
    </Link>
  )
}

export function UpdatesHome() {
  const state = useUpdates()
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  const items = useMemo(() => {
    const announcements = (state.data?.announcements || []).map((item) => ({
      ...item,
      kind: 'announcement'
    }))
    const news = (state.data?.news || []).map((item) => ({ ...item, kind: 'news' }))
    return [...announcements, ...news].sort(
      (a, b) =>
        new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0)
    )
  }, [state.data])

  const lead = items[0]
  const rest = items.slice(1, 9)
  const events = (state.data?.events || []).slice(0, 3)

  return (
    <>
      <section className="hero hero--updates">
        <div className="wrap">
          <span className="eyebrow">K— Updates · Official newsroom</span>
          <h1 className="display">Latest News</h1>
          <p className="lede mt-3">
            Announcements, artist and group updates, music releases, events and official notices —
            published directly by K Entertainment.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {state.loading && !state.data ? <Loading /> : null}
          {state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
          {state.data && !items.length ? (
            <Empty
              label="No updates published yet"
              text="Announcements and news appear here automatically once they are published or their scheduled time arrives."
            />
          ) : null}

          {lead ? (
            <Link to={`/updates/${lead.slug}`} className="lead">
              <Media
                src={mediaUrl(lead.cover_path, supabaseUrl)}
                alt={lead.title}
                ratio="wide"
                label="Latest update"
              />
              <div>
                <p className="row__kicker">
                  {categoryLabel(lead.category)} · {formatDate(lead.published_at)}
                </p>
                <h2 className="lead__title">{lead.title}</h2>
                <p className="prose mt-2">{lead.excerpt || truncate(lead.content, 240)}</p>
                <span className="section-link mt-3" style={{ display: 'inline-block' }}>
                  Read the announcement →
                </span>
              </div>
            </Link>
          ) : null}

          {rest.length ? (
            <div className="rows mt-4">
              {rest.map((item) => (
                <EntryRow key={`${item.kind}-${item.id}`} item={item} supabaseUrl={supabaseUrl} />
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {events.length ? (
        <section className="section section--alt">
          <div className="wrap">
            <SectionHead title="Upcoming events" to="/updates/events" />
            <div className="grid grid--3">
              {events.map((event) => (
                <article className="tile" key={event.id}>
                  <Media
                    src={mediaUrl(event.poster_path, supabaseUrl)}
                    alt={event.title}
                    ratio="poster"
                    zoom
                    label="Event"
                  />
                  <p className="tile__meta mt-2">{formatDate(event.starts_at, 'long')}</p>
                  <p className="tile__name">{event.title}</p>
                  <p className="tile__body">{event.location || 'Venue to be announced'}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}

function FilteredUpdates({ category, title, eyebrow, lede }) {
  const state = useUpdates()
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  const items = useMemo(() => {
    const announcements = (state.data?.announcements || []).map((item) => ({ ...item, kind: 'announcement' }))
    const news = (state.data?.news || []).map((item) => ({ ...item, kind: 'news' }))
    const merged = [...announcements, ...news]
    if (!category) return merged
    return merged.filter((item) => item.category === category)
  }, [state.data, category])

  return (
    <>
      <PageHead eyebrow={eyebrow} title={title} lede={lede} />
      <section className="section">
        <div className="wrap">
          {state.loading && !state.data ? <Loading /> : null}
          {state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
          {state.data && !items.length ? (
            <Empty label={`No ${title.toLowerCase()} published yet`} />
          ) : null}
          {items.length ? (
            <div className="rows">
              {items.map((item) => (
                <EntryRow key={`${item.kind}-${item.id}`} item={item} supabaseUrl={supabaseUrl} />
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}

export function AnnouncementsPage() {
  return (
    <FilteredUpdates
      category="announcement"
      eyebrow="Official"
      title="Announcements"
      lede="Official company announcements from K Entertainment."
    />
  )
}

export function ArtistUpdatesPage() {
  return (
    <FilteredUpdates
      category="artist-update"
      eyebrow="Artists"
      title="Artist Updates"
      lede="Official updates about K Entertainment artists."
    />
  )
}

export function GroupUpdatesPage() {
  return (
    <FilteredUpdates
      category="group-update"
      eyebrow="Groups"
      title="Group Updates"
      lede="Official updates about K Entertainment groups."
    />
  )
}

export function NoticesPage() {
  return (
    <FilteredUpdates
      category="notice"
      eyebrow="Notices"
      title="Official Notices"
      lede="Operational notices, policy updates and important information."
    />
  )
}

export function UpdatesReleasesPage() {
  const state = useUpdates()
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl
  const releases = state.data?.releases || []

  return (
    <>
      <PageHead eyebrow="Music" title="Music Releases" lede="New music released by K Entertainment artists and groups." />
      <section className="section">
        <div className="wrap">
          {state.loading && !state.data ? <Loading /> : null}
          {state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
          {state.data && !releases.length ? <Empty label="No releases published yet" /> : null}
          {releases.length ? (
            <div className="rows">
              {releases.map((release) => (
                <article className="row" key={release.id}>
                  <div className="row__date">{formatDate(release.release_date)}</div>
                  <div>
                    <p className="row__kicker">
                      {statusLabel(release.release_type) || 'Release'}
                      {release.artist_name || release.group_name
                        ? ` · ${release.artist_name || release.group_name}`
                        : ''}
                    </p>
                    <p className="row__title">{release.title}</p>
                    <p className="row__excerpt">{truncate(release.description, 170)}</p>
                  </div>
                  <div className="row__aside">
                    {Array.isArray(release.platform_links) && release.platform_links[0] ? (
                      <a
                        className="section-link"
                        href={release.platform_links[0].url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        Listen ↗
                      </a>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}

export function UpdatesEventsPage() {
  const state = useUpdates()
  const config = useSiteConfig()
  const events = state.data?.events || []
  const upcoming = events.filter((event) => new Date(event.starts_at).getTime() >= Date.now())

  return (
    <>
      <PageHead eyebrow="Schedule" title="Events" lede="Official events, appearances and schedules." />
      <section className="section">
        <div className="wrap">
          {state.loading && !state.data ? <Loading /> : null}
          {state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
          {state.data && !upcoming.length ? <Empty label="No upcoming events" /> : null}
          {upcoming.length ? (
            <div className="grid grid--3">
              {upcoming.map((event) => (
                <article className="tile" key={event.id}>
                  <Media
                    src={mediaUrl(event.poster_path, config?.supabaseUrl)}
                    alt={event.title}
                    ratio="poster"
                    zoom
                    label="Event poster"
                  />
                  <p className="tile__meta mt-2">{formatDate(event.starts_at, 'long')}</p>
                  <p className="tile__name">{event.title}</p>
                  <p className="tile__body">{event.location || 'Venue to be announced'}</p>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}

export function UpdatesMerchandisePage() {
  const state = useUpdates()
  const config = useSiteConfig()
  const merchandise = state.data?.merchandise || []

  return (
    <>
      <PageHead
        eyebrow="Store"
        title="Merchandise Updates"
        lede="Official merchandise announcements and availability."
      />
      <section className="section">
        <div className="wrap">
          {state.loading && !state.data ? <Loading /> : null}
          {state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : null}
          {state.data && !merchandise.length ? <Empty label="No merchandise updates yet" /> : null}
          {merchandise.length ? (
            <div className="grid grid--4">
              {merchandise.map((item) => (
                <article className="tile" key={item.id}>
                  <Media
                    src={mediaUrl(item.image_path, config?.supabaseUrl)}
                    alt={item.name}
                    ratio="square"
                    zoom
                    label="Merchandise"
                  />
                  <p className="tile__meta mt-2">
                    {item.price
                      ? `${item.currency || 'PHP'} ${Number(item.price).toLocaleString()}`
                      : statusLabel(item.status)}
                  </p>
                  <p className="tile__name">{item.name}</p>
                  <p className="tile__body">{truncate(item.description, 110)}</p>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}

export function ArticlePage() {
  const { slug } = useParams()
  const state = useApi(`/api/articles/${slug}`)
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  if (state.loading && !state.data) return <Loading />
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />

  const article = state.data?.article
  if (!article) return <Empty label="This update could not be found" />
  const related = state.data?.related || []

  return (
    <article className="section">
      <div className="wrap wrap--narrow">
        <p className="row__kicker">
          {categoryLabel(article.category)} · {formatDate(article.published_at, 'datetime')}
          {article.artist_name || article.group_name
            ? ` · ${article.artist_name || article.group_name}`
            : ''}
        </p>
        <h1 className="display display--sm mt-2">{article.title}</h1>
        {article.excerpt ? <p className="lede mt-2">{article.excerpt}</p> : null}

        {article.cover_path ? (
          <div className="mt-4">
            <Media
              src={mediaUrl(article.cover_path, supabaseUrl)}
              alt={article.title}
              ratio="wide"
              label="Announcement poster"
            />
          </div>
        ) : null}

        <div className="mt-4">
          <ArticleBody content={article.content} />
        </div>

        {Array.isArray(article.images) && article.images.length ? (
          <div className="gallery mt-4">
            {article.images.map((ref, index) => (
              <div className="gallery__item" key={`${ref}-${index}`}>
                <img src={mediaUrl(ref, supabaseUrl) || ''} alt={`${article.title} ${index + 1}`} loading="lazy" />
              </div>
            ))}
          </div>
        ) : null}

        <div className="notice mt-4">
          <strong>Official source.</strong> This update was published by K Entertainment on K—
          Updates. Cross-posted to K Official when enabled by the administrator.
        </div>

        {related.length ? (
          <div className="mt-4">
            <SectionHead title="More from K— Updates" to="/updates" linkLabel="All updates" />
            <div className="rows">
              {related.map((item) => (
                <EntryRow key={item.id} item={item} supabaseUrl={supabaseUrl} showThumb={false} />
              ))}
            </div>
          </div>
        ) : null}

        <p className="mt-4">
          <Link to="/updates" className="btn btn--ghost btn--sm">
            ← Back to K— Updates
          </Link>
        </p>
      </div>
    </article>
  )
}

export function UpdatesArchivePage() {
  return (
    <FilteredUpdates
      eyebrow="Archive"
      title="All Updates"
      lede="Every published announcement and news article, newest first."
    />
  )
}

export { kindOf }
