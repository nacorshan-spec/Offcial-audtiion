import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from '../lib/api.js'
import { useSiteConfig } from '../lib/site.js'
import {
  categoryLabel,
  formatDate,
  mediaUrl,
  statusLabel,
  truncate
} from '../lib/format.js'
import {
  ArticleBody,
  Empty,
  ErrorState,
  Loading,
  Media,
  PageHead,
  SectionHead,
  Tag,
  linkList,
  trackList
} from '../components/ui.jsx'

function useOfficial() {
  return useApi('/api/official')
}

function Data({ state, children, emptyLabel, emptyText }) {
  if (state.loading && !state.data) return <Loading />
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!state.data) return <Loading />
  const hasContent = children(state.data)
  if (hasContent === false) return <Empty label={emptyLabel} text={emptyText} />
  return null
}

function ArtistTile({ artist, supabaseUrl }) {
  return (
    <Link to={`/artists/${artist.slug}`} className="tile">
      <Media
        src={mediaUrl(artist.profile_image_path, supabaseUrl)}
        alt={artist.name}
        ratio="portrait"
        zoom
        label="Artist"
      />
      <p className="tile__name">{artist.name}</p>
      <p className="tile__meta">
        {artist.group_name || statusLabel(artist.status) || 'Solo artist'}
      </p>
    </Link>
  )
}

function ReleaseRow({ release, supabaseUrl, showTracklist = false }) {
  const tracks = trackList(release.tracklist)
  const links = linkList(release.platform_links)
  return (
    <article className="row">
      <div className="row__date">{formatDate(release.release_date)}</div>
      <div>
        <p className="row__title">{release.title}</p>
        <p className="row__excerpt">
          {release.artist_name || release.group_name || 'K Entertainment'}
          {release.description ? ` — ${truncate(release.description, 150)}` : ''}
        </p>
        {showTracklist && tracks.length ? (
          <details className="mt-2">
            <summary className="text-xs text-muted" style={{ cursor: 'pointer' }}>
              Tracklist ({tracks.length})
            </summary>
            <ol className="mt-1" style={{ listStyle: 'none', padding: 0 }}>
              {tracks.map((track, index) => (
                <li key={`${track.title}-${index}`} className="text-sm" style={{ padding: '4px 0' }}>
                  {String(index + 1).padStart(2, '0')} · {track.title}
                  {track.duration ? <span className="text-muted"> — {track.duration}</span> : null}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </div>
      <div className="row__aside">
        {links.length ? (
          <div className="stack--sm" style={{ justifyItems: 'end' }}>
            {links.slice(0, 3).map((link) => (
              <a
                key={`${link.label}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                className="section-link"
              >
                {link.label} ↗
              </a>
            ))}
          </div>
        ) : (
          statusLabel(release.release_type) || 'Release'
        )}
      </div>
    </article>
  )
}

function EventCard({ event, supabaseUrl }) {
  return (
    <article className="tile">
      <Media
        src={mediaUrl(event.poster_path, supabaseUrl)}
        alt={event.title}
        ratio="poster"
        zoom
        label="Event"
      />
      <p className="tile__meta mt-2">{formatDate(event.starts_at, 'long')}</p>
      <p className="tile__name">{event.title}</p>
      <p className="tile__body">
        {event.location || 'Venue to be announced'}
        {event.status ? ` · ${statusLabel(event.status)}` : ''}
      </p>
    </article>
  )
}

export function OfficialHome() {
  const state = useOfficial()
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero__grid">
            <div>
              <span className="eyebrow">K Entertainment · Official</span>
              <h1 className="display">
                {state.data?.settings?.hero_title || 'K Official'}
              </h1>
              <p className="lede mt-3">
                {state.data?.settings?.hero_subtitle ||
                  'The official home of K Entertainment. Artists, groups, discography, releases and activities — published here first.'}
              </p>
              <div className="btn-row mt-4">
                <Link to="/artists" className="btn">
                  Artists
                </Link>
                <Link to="/releases" className="btn btn--ghost">
                  Latest releases
                </Link>
              </div>
            </div>
            <div className="hero__meta">
              <div>
                <span className="uppercase text-xs text-muted">Latest release</span>
                <p className="mt-1">
                  {state.data?.releases?.[0] ? (
                    <>
                      <strong>{state.data.releases[0].title}</strong>
                      <br />
                      <span className="text-sm text-muted">
                        {formatDate(state.data.releases[0].release_date, 'long')}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">To be announced</span>
                  )}
                </p>
              </div>
              <div>
                <span className="uppercase text-xs text-muted">Official updates</span>
                <p className="mt-1">
                  <strong>{state.data?.announcements?.length || 0}</strong> published
                  announcements
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SectionHead
            title="Artists"
            count={state.data?.artists?.length}
            to="/artists"
          />
          <Data state={state} emptyLabel="No artists published yet">
            {({ artists }) =>
              artists.length ? (
                <div className="grid grid--4">
                  {artists.slice(0, 8).map((artist) => (
                    <ArtistTile key={artist.id} artist={artist} supabaseUrl={supabaseUrl} />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>

      <section className="section section--alt">
        <div className="wrap">
          <SectionHead title="Latest releases" to="/releases" />
          <Data state={state} emptyLabel="No releases published yet">
            {({ releases }) =>
              releases.length ? (
                <div className="rows">
                  {releases.slice(0, 5).map((release) => (
                    <ReleaseRow key={release.id} release={release} supabaseUrl={supabaseUrl} />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SectionHead
            title="Official news"
            to="/news"
            linkLabel="All news"
          />
          <Data state={state} emptyLabel="No official announcements yet">
            {({ announcements }) =>
              announcements.length ? (
                <div className="rows">
                  {announcements.slice(0, 4).map((item) => (
                    <Link key={item.id} to={`/updates/${item.slug}`} className="row">
                      <div className="row__date">{formatDate(item.published_at)}</div>
                      <div>
                        <p className="row__title">{item.title}</p>
                        <p className="row__excerpt">
                          {item.excerpt || truncate(item.content, 160)}
                        </p>
                      </div>
                      <div className="row__aside">{categoryLabel(item.category)}</div>
                    </Link>
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>

      <section className="section section--alt">
        <div className="wrap">
          <SectionHead title="Activities" to="/activities" />
          <Data state={state} emptyLabel="No activities announced yet">
            {({ events }) =>
              events.length ? (
                <div className="grid grid--3">
                  {events.slice(0, 3).map((event) => (
                    <EventCard key={event.id} event={event} supabaseUrl={supabaseUrl} />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function OfficialAbout() {
  const state = useOfficial()
  const settings = state.data?.settings || {}

  return (
    <>
      <PageHead
        eyebrow="Company"
        title="About K Entertainment"
        lede={settings.about_intro || 'An entertainment company built around artists, music and long-term creative direction.'}
      />
      <section className="section">
        <div className="wrap">
          <div className="grid grid--split">
            <div>
              <h2 className="section-title mb-3">The company</h2>
              {settings.about_body ? (
                <ArticleBody content={settings.about_body} />
              ) : (
                <p className="prose">
                  K Entertainment is an entertainment company representing recording artists and
                  groups. This website is the official source for artist profiles, discography,
                  releases, activities and company announcements.
                </p>
              )}
            </div>
            <div>
              <dl className="deflist">
                <div className="deflist__row">
                  <dt>Artists</dt>
                  <dd>{state.data?.artists?.length ?? '—'}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Groups</dt>
                  <dd>{state.data?.groups?.length ?? '—'}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Discography</dt>
                  <dd>{state.data?.discography?.length ?? '—'}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Releases</dt>
                  <dd>{state.data?.releases?.length ?? '—'}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Official updates</dt>
                  <dd>{state.data?.announcements?.length ?? '—'}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function ArtistsPage() {
  const state = useOfficial()
  const config = useSiteConfig()
  return (
    <>
      <PageHead eyebrow="Roster" title="Artists" lede="Recording artists represented by K Entertainment." />
      <section className="section">
        <div className="wrap">
          <Data state={state} emptyLabel="No artists published yet" emptyText="Artist profiles appear here once the administrator publishes them.">
            {({ artists }) =>
              artists.length ? (
                <div className="grid grid--4">
                  {artists.map((artist) => (
                    <ArtistTile key={artist.id} artist={artist} supabaseUrl={config?.supabaseUrl} />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function ArtistDetail() {
  const { slug } = useParams()
  const state = useApi(`/api/artists/${slug}`)
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  if (state.loading && !state.data) return <Loading />
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />

  const artist = state.data?.artist
  if (!artist) return <Empty label="Artist not found" />
  const socials = linkList(artist.socials)
  const gallery = Array.isArray(artist.gallery) ? artist.gallery : []

  return (
    <article className="section">
      <div className="wrap">
        <div className="grid grid--split">
          <div>
            <Media
              src={mediaUrl(artist.profile_image_path, supabaseUrl)}
              alt={artist.name}
              ratio="portrait"
              label="Artist portrait"
            />
          </div>
          <div>
            <span className="eyebrow">{artist.group_name || 'Artist'}</span>
            <h1 className="display display--sm">{artist.name}</h1>
            <dl className="deflist mt-4">
              {artist.position ? (
                <div className="deflist__row">
                  <dt>Position</dt>
                  <dd>{artist.position}</dd>
                </div>
              ) : null}
              {artist.group_name ? (
                <div className="deflist__row">
                  <dt>Group</dt>
                  <dd>
                    <Link to="/groups" className="section-link">
                      {artist.group_name}
                    </Link>
                  </dd>
                </div>
              ) : null}
              {artist.debut_date ? (
                <div className="deflist__row">
                  <dt>Debut</dt>
                  <dd>{formatDate(artist.debut_date, 'long')}</dd>
                </div>
              ) : null}
              {artist.status ? (
                <div className="deflist__row">
                  <dt>Official status</dt>
                  <dd>{statusLabel(artist.status)}</dd>
                </div>
              ) : null}
              {socials.length ? (
                <div className="deflist__row">
                  <dt>Social</dt>
                  <dd className="stack--sm">
                    {socials.map((link) => (
                      <a
                        key={`${link.label}-${link.url}`}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="section-link"
                      >
                        {link.label} ↗
                      </a>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
            {artist.bio ? (
              <div className="mt-4">
                <ArticleBody content={artist.bio} />
              </div>
            ) : null}
          </div>
        </div>

        {gallery.length ? (
          <div className="mt-4">
            <SectionHead title="Gallery" />
            <div className="gallery">
              {gallery.map((ref, index) => (
                <div className="gallery__item" key={`${ref}-${index}`}>
                  <img src={mediaUrl(ref, supabaseUrl) || ''} alt={`${artist.name} ${index + 1}`} loading="lazy" />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {state.data?.releases?.length ? (
          <div className="mt-4">
            <SectionHead title="Releases" />
            <div className="rows">
              {state.data.releases.map((release) => (
                <ReleaseRow key={release.id} release={release} supabaseUrl={supabaseUrl} showTracklist />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </article>
  )
}

export function GroupsPage() {
  const state = useOfficial()
  const config = useSiteConfig()
  return (
    <>
      <PageHead eyebrow="Roster" title="Groups" lede="Groups and units under K Entertainment." />
      <section className="section">
        <div className="wrap">
          <Data state={state} emptyLabel="No groups published yet">
            {({ groups }) =>
              groups.length ? (
                <div className="grid grid--3">
                  {groups.map((group) => (
                    <Link key={group.id} to={`/groups/${group.slug}`} className="tile">
                      <Media
                        src={mediaUrl(group.logo_path, config?.supabaseUrl)}
                        alt={group.name}
                        ratio="square"
                        zoom
                        label="Group"
                      />
                      <p className="tile__name">{group.name}</p>
                      <p className="tile__meta">
                        {group.member_count ? `${group.member_count} members` : 'Group'}
                        {group.debut_date ? ` · Debut ${formatDate(group.debut_date)}` : ''}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function GroupDetail() {
  const { slug } = useParams()
  const state = useApi(`/api/groups/${slug}`)
  const config = useSiteConfig()
  const supabaseUrl = config?.supabaseUrl

  if (state.loading && !state.data) return <Loading />
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />

  const group = state.data?.group
  if (!group) return <Empty label="Group not found" />
  const socials = linkList(group.socials)
  const gallery = Array.isArray(group.gallery) ? group.gallery : []

  return (
    <article className="section">
      <div className="wrap">
        <div className="grid grid--split">
          <div>
            <Media
              src={mediaUrl(group.logo_path, supabaseUrl)}
              alt={group.name}
              ratio="square"
              label="Group profile"
            />
          </div>
          <div>
            <span className="eyebrow">Group</span>
            <h1 className="display display--sm">{group.name}</h1>
            <dl className="deflist mt-4">
              {group.debut_date ? (
                <div className="deflist__row">
                  <dt>Debut</dt>
                  <dd>{formatDate(group.debut_date, 'long')}</dd>
                </div>
              ) : null}
              {group.debut_info ? (
                <div className="deflist__row">
                  <dt>Debut release</dt>
                  <dd>{group.debut_info}</dd>
                </div>
              ) : null}
              <div className="deflist__row">
                <dt>Members</dt>
                <dd>{state.data?.members?.length || 0}</dd>
              </div>
              {socials.length ? (
                <div className="deflist__row">
                  <dt>Official links</dt>
                  <dd className="stack--sm">
                    {socials.map((link) => (
                      <a
                        key={`${link.label}-${link.url}`}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="section-link"
                      >
                        {link.label} ↗
                      </a>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
            {group.profile ? (
              <div className="mt-4">
                <ArticleBody content={group.profile} />
              </div>
            ) : null}
          </div>
        </div>

        {state.data?.members?.length ? (
          <div className="mt-4">
            <SectionHead title="Members" count={state.data.members.length} />
            <div className="grid grid--4">
              {state.data.members.map((member) => (
                <ArtistTile key={member.id} artist={{ ...member, group_name: group.name }} supabaseUrl={supabaseUrl} />
              ))}
            </div>
          </div>
        ) : null}

        {state.data?.releases?.length ? (
          <div className="mt-4">
            <SectionHead title="Discography" />
            <div className="rows">
              {state.data.releases.map((release) => (
                <ReleaseRow key={release.id} release={release} supabaseUrl={supabaseUrl} showTracklist />
              ))}
            </div>
          </div>
        ) : null}

        {gallery.length ? (
          <div className="mt-4">
            <SectionHead title="Gallery" />
            <div className="gallery">
              {gallery.map((ref, index) => (
                <div className="gallery__item" key={`${ref}-${index}`}>
                  <img src={mediaUrl(ref, supabaseUrl) || ''} alt={`${group.name} ${index + 1}`} loading="lazy" />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </article>
  )
}

export function DiscographyPage() {
  const state = useOfficial()
  const config = useSiteConfig()
  const [type, setType] = useState('all')

  const items = state.data?.discography || []
  const types = useMemo(() => {
    const set = new Set(items.map((item) => item.release_type).filter(Boolean))
    return ['all', ...Array.from(set)]
  }, [items])

  const visible = type === 'all' ? items : items.filter((item) => item.release_type === type)

  return (
    <>
      <PageHead eyebrow="Catalogue" title="Discography" lede="Every release in the K Entertainment catalogue." />
      <section className="section">
        <div className="wrap">
          {types.length > 1 ? (
            <div className="filters">
              {types.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`filter ${type === option ? 'is-active' : ''}`.trim()}
                  onClick={() => setType(option)}
                >
                  {option === 'all' ? 'All' : statusLabel(option)}
                </button>
              ))}
            </div>
          ) : null}
          <Data state={state} emptyLabel="The discography is being prepared">
            {() =>
              visible.length ? (
                <div className="grid grid--4">
                  {visible.map((item) => (
                    <article className="tile" key={item.id}>
                      <Media
                        src={mediaUrl(item.cover_path, config?.supabaseUrl)}
                        alt={item.title}
                        ratio="square"
                        zoom
                        label="Artwork"
                      />
                      <p className="tile__meta mt-2">{statusLabel(item.release_type) || 'Release'}</p>
                      <p className="tile__name">{item.title}</p>
                      <p className="tile__body">
                        {item.artist_name || item.group_name || 'K Entertainment'}
                        {item.release_date ? ` · ${formatDate(item.release_date)}` : ''}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function ReleasesPage() {
  const state = useOfficial()
  const config = useSiteConfig()
  return (
    <>
      <PageHead eyebrow="Music" title="Releases" lede="Singles, albums and EPs with official music platform links." />
      <section className="section">
        <div className="wrap">
          <Data state={state} emptyLabel="No releases published yet">
            {({ releases }) =>
              releases.length ? (
                <div className="rows">
                  {releases.map((release) => (
                    <ReleaseRow
                      key={release.id}
                      release={release}
                      supabaseUrl={config?.supabaseUrl}
                      showTracklist
                    />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function ActivitiesPage() {
  const state = useOfficial()
  const config = useSiteConfig()
  const events = state.data?.events || []
  const now = Date.now()
  const upcoming = events
    .filter((event) => new Date(event.starts_at).getTime() >= now)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
  const past = events.filter((event) => new Date(event.starts_at).getTime() < now)

  return (
    <>
      <PageHead eyebrow="Schedule" title="Activities" lede="Events, appearances and official schedules." />
      <section className="section">
        <div className="wrap">
          <SectionHead title="Upcoming" count={upcoming.length} />
          <Data state={state} emptyLabel="No upcoming activities">
            {() =>
              upcoming.length ? (
                <div className="grid grid--3">
                  {upcoming.map((event) => (
                    <EventCard key={event.id} event={event} supabaseUrl={config?.supabaseUrl} />
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
      {past.length ? (
        <section className="section section--alt">
          <div className="wrap">
            <SectionHead title="Past activities" count={past.length} />
            <div className="rows">
              {past.map((event) => (
                <article className="row" key={event.id}>
                  <div className="row__date">{formatDate(event.starts_at)}</div>
                  <div>
                    <p className="row__title">{event.title}</p>
                    <p className="row__excerpt">
                      {event.description ? truncate(event.description, 150) : event.location || ''}
                    </p>
                  </div>
                  <div className="row__aside">{event.location || statusLabel(event.status)}</div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}

export function MerchandisePage() {
  const state = useOfficial()
  const config = useSiteConfig()
  return (
    <>
      <PageHead eyebrow="Store" title="Merchandise" lede="Official merchandise and where to purchase it." />
      <section className="section">
        <div className="wrap">
          <Data state={state} emptyLabel="No merchandise listed yet">
            {({ merchandise }) =>
              merchandise.length ? (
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
                        {item.price ? `${item.currency || 'PHP'} ${Number(item.price).toLocaleString()}` : statusLabel(item.status)}
                      </p>
                      <p className="tile__name">{item.name}</p>
                      <p className="tile__body">{truncate(item.description, 110)}</p>
                      {item.external_url ? (
                        <a
                          className="section-link mt-2"
                          style={{ display: 'inline-block' }}
                          href={item.external_url}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          Official store ↗
                        </a>
                      ) : null}
                    </article>
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>
    </>
  )
}

export function OfficialNewsPage() {
  const state = useOfficial()
  const announcements = state.data?.announcements || []
  const news = state.data?.news || []

  return (
    <>
      <PageHead
        eyebrow="Newsroom"
        title="Official News"
        lede="Company announcements published by K— Updates and shared with K Official."
      >
        <p className="mt-3">
          <Link to="/updates" className="btn btn--ghost btn--sm">
            Open K— Updates ↗
          </Link>
        </p>
      </PageHead>
      <section className="section">
        <div className="wrap">
          <SectionHead title="Announcements" count={announcements.length} to="/updates/announcements" linkLabel="On K— Updates" />
          <Data state={state} emptyLabel="No announcements published yet">
            {() =>
              announcements.length ? (
                <div className="rows">
                  {announcements.map((item) => (
                    <Link key={item.id} to={`/updates/${item.slug}`} className="row">
                      <div className="row__date">{formatDate(item.published_at)}</div>
                      <div>
                        <p className="row__title">{item.title}</p>
                        <p className="row__excerpt">{item.excerpt || truncate(item.content, 170)}</p>
                      </div>
                      <div className="row__aside">{categoryLabel(item.category)}</div>
                    </Link>
                  ))}
                </div>
              ) : (
                false
              )
            }
          </Data>
        </div>
      </section>

      {news.length ? (
        <section className="section section--alt">
          <div className="wrap">
            <SectionHead title="News articles" count={news.length} />
            <div className="rows">
              {news.map((item) => (
                <Link key={item.id} to={`/updates/${item.slug}`} className="row">
                  <div className="row__date">{formatDate(item.published_at)}</div>
                  <div>
                    <p className="row__title">{item.title}</p>
                    <p className="row__excerpt">{item.excerpt || truncate(item.content, 170)}</p>
                  </div>
                  <div className="row__aside">{categoryLabel(item.category)}</div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}

export function ContactPage() {
  const state = useOfficial()
  const settings = state.data?.settings || {}
  const socials = state.data?.socials || []

  return (
    <>
      <PageHead eyebrow="Contact" title="Contact" lede="Official contact channels for K Entertainment." />
      <section className="section">
        <div className="wrap">
          <div className="grid grid--split">
            <div>
              <dl className="deflist">
                <div className="deflist__row">
                  <dt>General enquiries</dt>
                  <dd>
                    {settings.contact_email ? (
                      <a href={`mailto:${settings.contact_email}`} className="section-link">
                        {settings.contact_email}
                      </a>
                    ) : (
                      <span className="text-muted">Published by the administrator</span>
                    )}
                  </dd>
                </div>
                <div className="deflist__row">
                  <dt>Telephone</dt>
                  <dd>{settings.contact_phone || <span className="text-muted">—</span>}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Address</dt>
                  <dd>{settings.company_address || <span className="text-muted">—</span>}</dd>
                </div>
                <div className="deflist__row">
                  <dt>Official updates</dt>
                  <dd>
                    <Link to="/updates" className="section-link">
                      K— Updates ↗
                    </Link>
                  </dd>
                </div>
              </dl>
            </div>
            <div>
              <h2 className="section-title mb-3">Official channels</h2>
              {socials.length ? (
                <div className="stack--sm">
                  {socials.map((social) => (
                    <a
                      key={social.id}
                      href={social.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="row"
                      style={{ display: 'flex', justifyContent: 'space-between' }}
                    >
                      <span>{social.label || social.platform}</span>
                      <span className="text-muted text-xs">Open ↗</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="prose">
                  Official social channels are managed by the administrator and appear here once
                  added.
                </p>
              )}
              <div className="notice mt-3">
                <strong>Media &amp; partnership enquiries</strong> are handled only through the
                official contact channels listed on this page.
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
