import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useSiteConfig, siteLinks } from '../lib/site.js'

const OFFICIAL_NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About' },
  { to: '/artists', label: 'Artists' },
  { to: '/groups', label: 'Groups' },
  { to: '/discography', label: 'Discography' },
  { to: '/releases', label: 'Releases' },
  { to: '/activities', label: 'Activities' },
  { to: '/merchandise', label: 'Merchandise' },
  { to: '/news', label: 'Official News' },
  { to: '/contact', label: 'Contact' }
]

const UPDATES_NAV = [
  { to: '/updates', label: 'Latest News', end: true },
  { to: '/updates/announcements', label: 'Announcements' },
  { to: '/updates/artist-updates', label: 'Artist Updates' },
  { to: '/updates/group-updates', label: 'Group Updates' },
  { to: '/updates/music-releases', label: 'Music Releases' },
  { to: '/updates/events', label: 'Events' },
  { to: '/updates/merchandise', label: 'Merchandise' },
  { to: '/updates/notices', label: 'Official Notices' }
]

const isExternalHref = (href) => /^https?:\/\//i.test(String(href || ''))

/**
 * Cross-site link. The arrow only marks an external destination and is hidden
 * from assistive technology, so the accessible name stays exactly the site
 * name ("K— Updates") instead of "K— Updates ↗".
 */
function SisterLink({ href, label }) {
  return (
    <a href={href}>
      {label}
      <span aria-hidden="true">{isExternalHref(href) ? ' ↗' : ''}</span>
    </a>
  )
}

export function SiteShell({ site = 'official', children }) {
  const config = useSiteConfig()
  const links = siteLinks(config)
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const isOfficial = site === 'official'
  const nav = isOfficial ? OFFICIAL_NAV : UPDATES_NAV
  const home = isOfficial ? '/' : '/updates'
  const sister = isOfficial ? links.updates : links.official
  const sisterLabel = isOfficial ? 'K— Updates' : 'K Official'

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  const wordmark = (
    <>
      <span className="wordmark__mark">{isOfficial ? 'K' : 'K—'}</span>{' '}
      <span className="wordmark__name">{isOfficial ? 'Official' : 'Updates'}</span>
    </>
  )

  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <div className="site-header__top">
            <Link to={home} className={`wordmark ${isOfficial ? '' : 'wordmark--updates'}`} aria-label={isOfficial ? 'K Official home' : 'K— Updates home'}>
              {wordmark}
            </Link>
            <div className="site-header__aside">
              <SisterLink href={sister} label={sisterLabel} />
              <Link to="/admin">Admin</Link>
            </div>
          </div>

          <nav className="site-nav" aria-label={isOfficial ? 'K Official' : 'K— Updates'}>
            <ul className="site-nav__list">
              {nav.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`.trim()}
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="nav-toggle"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((value) => !value)}
            >
              {open ? 'Close' : 'Menu'}
            </button>
          </nav>

          <div id="mobile-nav" className={`mobile-nav ${open ? 'is-open' : ''}`}>
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? 'is-active' : undefined)}
              >
                {item.label}
              </NavLink>
            ))}
            <SisterLink href={sister} label={sisterLabel} />
          </div>
        </div>
      </header>

      <main className="page">{children}</main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="footer__grid">
            <div className="footer__brand">
              <span className="wordmark">
                {wordmark}
              </span>
              <p className="text-sm mt-3" style={{ color: '#a8a49e', maxWidth: '34ch' }}>
                {isOfficial
                  ? 'K Entertainment — artists, groups, releases and official activities.'
                  : 'Official announcements, artist and group updates, releases, events and notices from K Entertainment.'}
              </p>
            </div>

            <div>
              <p className="footer__label">K Official</p>
              <div className="footer__links">
                <Link to="/about">About K Entertainment</Link>
                <Link to="/artists">Artists</Link>
                <Link to="/groups">Groups</Link>
                <Link to="/discography">Discography</Link>
                <Link to="/releases">Releases</Link>
                <Link to="/activities">Activities</Link>
              </div>
            </div>

            <div>
              <p className="footer__label">K— Updates</p>
              <div className="footer__links">
                <Link to="/updates">Latest News</Link>
                <Link to="/updates/announcements">Announcements</Link>
                <Link to="/updates/music-releases">Music Releases</Link>
                <Link to="/updates/events">Events</Link>
                <Link to="/updates/notices">Official Notices</Link>
                <SisterLink href={sister} label={sisterLabel} />
              </div>
            </div>
          </div>

          <div className="footer__note">
            <span>© {new Date().getFullYear()} K Entertainment. All rights reserved.</span>
            <span>
              <Link to="/contact">Contact</Link> · <Link to="/admin">Administrator</Link> · Asia/Manila
            </span>
          </div>
        </div>
      </footer>
    </>
  )
}
