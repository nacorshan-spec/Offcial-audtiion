import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { initials } from '../lib/format'
import { Button, cx } from './ui'

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/auditions', label: 'Auditions' },
  { to: '/agencies', label: 'Agencies' },
  { to: '/about', label: 'About Us' },
  { to: '/announcements', label: 'Announcements' },
  { to: '/contact', label: 'Contact' }
]

export function Wordmark({ compact = false }) {
  return (
    <span className={cx('wordmark', compact && 'wordmark--compact')}>
      <span className="wordmark__monogram" aria-hidden="true">K</span>
      <span className="wordmark__text">
        <span className="wordmark__line1">K-GLOBAL</span>
        <span className="wordmark__line2">AUDITION</span>
      </span>
    </span>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' })
  }, [pathname])
  return null
}

export function Layout() {
  const { authenticated, admin, user, ready, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const isHome = location.pathname === '/'

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.body.classList.toggle('menu-open', open)
    return () => document.body.classList.remove('menu-open')
  }, [open])

  async function handleSignOut() {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <>
      <ScrollToTop />
      <a className="skip-link" href="#main">Skip to content</a>
      <header className={cx('header', isHome && 'header--over-hero')}>
        <div className="header__inner">
          <Link to="/" className="header__brand" aria-label="K-GLOBAL AUDITION home">
            <Wordmark />
          </Link>

          <nav className="header__nav" aria-label="Primary">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cx('navlink', isActive && 'navlink--active')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="header__actions">
            {ready && authenticated ? (
              <>
                <Link to={admin ? '/admin' : '/dashboard'} className="header__account">
                  <span className="avatar avatar--sm" aria-hidden="true">
                    {initials(user?.name, user?.email)}
                  </span>
                  <span className="header__account-text">
                    <span className="header__account-label">{admin ? 'Admin' : 'My account'}</span>
                    <span className="header__account-name">{user?.name || user?.email}</span>
                  </span>
                </Link>
                <button className="linkbtn" onClick={handleSignOut}>Sign out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="navlink navlink--login">Login</Link>
                <Button to="/register" size="sm" variant="solid">Register</Button>
              </>
            )}
          </div>

          <button
            className={cx('burger', open && 'burger--open')}
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            <span /><span /><span />
          </button>
        </div>

        <div id="mobile-menu" className={cx('mobilemenu', open && 'mobilemenu--open')}>
          <nav aria-label="Mobile">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cx('mobilemenu__link', isActive && 'is-active')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mobilemenu__auth">
            {ready && authenticated ? (
              <>
                <Button to={admin ? '/admin' : '/dashboard'} block>
                  {admin ? 'Admin dashboard' : 'My dashboard'}
                </Button>
                <Button variant="ghost" block onClick={handleSignOut}>Sign out</Button>
              </>
            ) : (
              <>
                <Button to="/login" variant="outline" block>Login</Button>
                <Button to="/register" block>Create account</Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <div className="footer__brand">
            <Wordmark />
            <p className="footer__tagline">
              Your talent. Your moment. Your global stage. A platform built to connect emerging
              artists with entertainment agencies around the world.
            </p>
            <Button to="/auditions" variant="outline-light" size="sm">Explore auditions</Button>
          </div>

          <div className="footer__cols">
            <div className="footer__col">
              <p className="footer__heading">Explore</p>
              <Link to="/auditions">Audition directory</Link>
              <Link to="/agencies">Agencies</Link>
              <Link to="/announcements">Announcements</Link>
              <Link to="/about">About us</Link>
            </div>
            <div className="footer__col">
              <p className="footer__heading">Applicants</p>
              <Link to="/register">Create account</Link>
              <Link to="/login">Sign in</Link>
              <Link to="/dashboard">My dashboard</Link>
              <Link to="/contact">Contact support</Link>
            </div>
            <div className="footer__col">
              <p className="footer__heading">Platform</p>
              <Link to="/about#how-to-apply">How to apply</Link>
              <Link to="/about#faq">FAQ</Link>
              <Link to="/contact">Partnerships</Link>
              <Link to="/admin">Administrator</Link>
            </div>
          </div>
        </div>

        <div className="footer__bottom">
          <p>© {new Date().getFullYear()} K-GLOBAL AUDITION. All rights reserved.</p>
          <p className="footer__disclaimer">
            An independent audition platform. Agency names and logos belong to their respective
            owners; listings do not imply official partnership unless stated.
          </p>
        </div>
      </footer>
    </>
  )
}

export function PageHeader({ eyebrow, title, description, children }) {
  return (
    <section className="pageheader">
      <div className="container">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="pageheader__title">{title}</h1>
        {description && <p className="pageheader__desc">{description}</p>}
        {children && <div className="pageheader__extra">{children}</div>}
      </div>
    </section>
  )
}
