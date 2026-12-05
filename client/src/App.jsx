import { useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { SiteShell } from './components/SiteShell.jsx'
import {
  ActivitiesPage,
  ArtistDetail,
  ArtistsPage,
  ContactPage,
  DiscographyPage,
  GroupDetail,
  GroupsPage,
  MerchandisePage,
  OfficialAbout,
  OfficialHome,
  OfficialNewsPage,
  ReleasesPage
} from './sites/official.jsx'
import {
  AnnouncementsPage,
  ArticlePage,
  ArtistUpdatesPage,
  GroupUpdatesPage,
  NoticesPage,
  UpdatesArchivePage,
  UpdatesEventsPage,
  UpdatesHome,
  UpdatesMerchandisePage,
  UpdatesReleasesPage
} from './sites/updates.jsx'
import AdminApp from './admin/AdminApp.jsx'

function useScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' })
  }, [pathname])
}

function OfficialLayout() {
  useScrollTop()
  return (
    <SiteShell site="official">
      <Outlet />
    </SiteShell>
  )
}

function UpdatesLayout() {
  useScrollTop()
  return (
    <SiteShell site="updates">
      <Outlet />
    </SiteShell>
  )
}

function NotFound() {
  return (
    <div className="section">
      <div className="wrap wrap--narrow">
        <span className="eyebrow">404</span>
        <h1 className="display display--sm">Page not found</h1>
        <p className="lede mt-2">
          The page you requested does not exist. Use the navigation above to continue.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<AdminApp />} />

      <Route element={<OfficialLayout />}>
        <Route path="/" element={<OfficialHome />} />
        <Route path="/about" element={<OfficialAbout />} />
        <Route path="/artists" element={<ArtistsPage />} />
        <Route path="/artists/:slug" element={<ArtistDetail />} />
        <Route path="/groups" element={<GroupsPage />} />
        <Route path="/groups/:slug" element={<GroupDetail />} />
        <Route path="/discography" element={<DiscographyPage />} />
        <Route path="/releases" element={<ReleasesPage />} />
        <Route path="/activities" element={<ActivitiesPage />} />
        <Route path="/merchandise" element={<MerchandisePage />} />
        <Route path="/news" element={<OfficialNewsPage />} />
        <Route path="/contact" element={<ContactPage />} />
      </Route>

      <Route element={<UpdatesLayout />}>
        <Route path="/updates" element={<UpdatesHome />} />
        <Route path="/updates/announcements" element={<AnnouncementsPage />} />
        <Route path="/updates/artist-updates" element={<ArtistUpdatesPage />} />
        <Route path="/updates/group-updates" element={<GroupUpdatesPage />} />
        <Route path="/updates/releases" element={<UpdatesReleasesPage />} />
        <Route path="/updates/events" element={<UpdatesEventsPage />} />
        <Route path="/updates/merchandise" element={<UpdatesMerchandisePage />} />
        <Route path="/updates/notices" element={<NoticesPage />} />
        <Route path="/updates/archive" element={<UpdatesArchivePage />} />
        <Route path="/updates/:slug" element={<ArticlePage />} />
      </Route>

      <Route
        path="*"
        element={
          <SiteShell site="official">
            <NotFound />
          </SiteShell>
        }
      />
      <Route path="/home" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
