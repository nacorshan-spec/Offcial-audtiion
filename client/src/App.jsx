import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { Layout } from './components/Layout'
import { Spinner } from './components/ui'
import Home from './pages/Home'
import Auditions from './pages/Auditions'
import { AuditionDetail } from './pages/AuditionDetail'
import { Agencies, AgencyDetail } from './pages/Agencies'
import { Announcements, AnnouncementDetail } from './pages/Announcements'
import About from './pages/About'
import Contact from './pages/Contact'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import AuthCallback from './pages/AuthCallback'
import Apply from './pages/Apply'
import Dashboard from './pages/Dashboard'
import Admin from './pages/Admin'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function Booting() {
  return (
    <div className="boot">
      <Spinner label="Loading K-GLOBAL AUDITION" />
    </div>
  )
}

/**
 * Route guard. `ready` is only true after the server has answered the session
 * request, so a refresh can never bounce an authenticated user back to /login.
 */
function Protected({ children, adminOnly = false }) {
  const { ready, authenticated, admin } = useAuth()
  const location = useLocation()

  if (!ready) return <Booting />
  if (!authenticated) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (adminOnly && !admin) return <Navigate to="/dashboard" replace />
  return children
}

function NotFound() {
  return (
    <section className="section">
      <div className="container center stack stack--16">
        <p className="eyebrow">404</p>
        <h1 className="h2">This page has moved on</h1>
        <p className="lead muted">
          The link you followed does not exist. Browse the current auditions or return to the
          homepage.
        </p>
        <div className="row row--center">
          <a className="btn" href="/auditions">Browse auditions</a>
          <a className="btn btn--ghost" href="/">Back to home</a>
        </div>
      </div>
    </section>
  )
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="auditions" element={<Auditions />} />
          <Route path="auditions/:slug" element={<AuditionDetail />} />
          <Route path="agencies" element={<Agencies />} />
          <Route path="agencies/:slug" element={<AgencyDetail />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="announcements/:slug" element={<AnnouncementDetail />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />

          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="auth/callback" element={<AuthCallback />} />

          <Route
            path="apply/:slug"
            element={
              <Protected>
                <Apply />
              </Protected>
            }
          />
          <Route
            path="dashboard"
            element={
              <Protected>
                <Dashboard />
              </Protected>
            }
          />
          <Route
            path="admin"
            element={
              <Protected adminOnly>
                <Admin />
              </Protected>
            }
          />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}
