import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, patch } from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  InfoNotice,
  Skeleton,
  Stat,
  StatusPill,
  Tag,
  useToast
} from '../components/ui'
import { PageHeader } from '../components/Layout'
import { categoryLabel, formatDate, formatDateTime, initials, statusLabel } from '../lib/format'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'applications', label: 'My applications' },
  { id: 'profile', label: 'Profile' }
]

function ProfileForm({ user, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    country: user?.country || '',
    city: user?.city || '',
    date_of_birth: user?.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
    nationality: user?.nationality || '',
    gender: user?.gender || '',
    bio: user?.bio || ''
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function update(name, value) {
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await patch('/auth/profile', form)
      onSaved?.(data.user)
      toast.success('Profile updated')
    } catch (problem) {
      setError(problem.message || 'Your profile could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="stack stack--16" onSubmit={submit} noValidate>
      <div className="formrow">
        <Field label="Full name" htmlFor="profile-name">
          <input
            id="profile-name"
            className="input"
            value={form.full_name}
            onChange={(event) => update('full_name', event.target.value)}
          />
        </Field>
        <Field label="Phone" htmlFor="profile-phone">
          <input
            id="profile-phone"
            className="input"
            type="tel"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
          />
        </Field>
      </div>

      <div className="formrow formrow--3">
        <Field label="Date of birth" htmlFor="profile-dob">
          <input
            id="profile-dob"
            className="input"
            type="date"
            value={form.date_of_birth}
            onChange={(event) => update('date_of_birth', event.target.value)}
          />
        </Field>
        <Field label="Nationality" htmlFor="profile-nationality">
          <input
            id="profile-nationality"
            className="input"
            value={form.nationality}
            onChange={(event) => update('nationality', event.target.value)}
          />
        </Field>
        <Field label="Gender" htmlFor="profile-gender">
          <select
            id="profile-gender"
            className="input input--select"
            value={form.gender}
            onChange={(event) => update('gender', event.target.value)}
          >
            <option value="">Prefer not to say</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="nonbinary">Non-binary</option>
          </select>
        </Field>
      </div>

      <div className="formrow">
        <Field label="Country" htmlFor="profile-country">
          <input
            id="profile-country"
            className="input"
            value={form.country}
            onChange={(event) => update('country', event.target.value)}
          />
        </Field>
        <Field label="City" htmlFor="profile-city">
          <input
            id="profile-city"
            className="input"
            value={form.city}
            onChange={(event) => update('city', event.target.value)}
          />
        </Field>
      </div>

      <Field label="About you" htmlFor="profile-bio" hint="Optional. Shown only to the review team.">
        <textarea
          id="profile-bio"
          className="input input--area"
          rows={4}
          value={form.bio}
          onChange={(event) => update('bio', event.target.value)}
        />
      </Field>

      {error && <p className="field__error">{error}</p>}

      <div className="form-actions">
        <Button type="submit" loading={busy}>Save profile</Button>
      </div>
    </form>
  )
}

export default function Dashboard() {
  const { user, refresh } = useAuth()
  const [tab, setTab] = useState('overview')
  const [applications, setApplications] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    get('/applications/mine')
      .then((payload) => alive && setApplications(payload.applications || []))
      .catch((problem) => alive && setError(problem.message || 'Your applications could not load.'))
    return () => {
      alive = false
    }
  }, [])

  const counts = (applications || []).reduce(
    (accumulator, item) => {
      accumulator.total += 1
      accumulator[item.status] = (accumulator[item.status] || 0) + 1
      return accumulator
    },
    { total: 0 }
  )

  return (
    <>
      <PageHeader
        eyebrow="Applicant"
        title={`Welcome back${user?.full_name ? `, ${user.full_name.split(' ')[0]}` : ''}`}
        description="Track every application, keep your profile current, and watch for announcements."
      >
        <div className="row">
          <Button to="/auditions" variant="outline">Browse auditions</Button>
        </div>
      </PageHeader>

      <section className="section section--tight">
        <div className="container">
          <div className="tabs">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'tab tab--active' : 'tab'}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && <ErrorNotice onRetry={() => window.location.reload()}>{error}</ErrorNotice>}

          {tab === 'overview' && (
            <div className="stack stack--24">
              <div className="statgrid">
                <Stat label="Applications" value={counts.total} hint="All submissions" />
                <Stat label="Under review" value={counts.under_review || 0} hint="Being assessed" />
                <Stat label="Shortlisted" value={counts.shortlisted || 0} hint="Moved forward" tone="accent" />
                <Stat label="Decisions" value={(counts.accepted || 0) + (counts.rejected || 0)} hint="Accepted or rejected" />
              </div>

              <div className="panel">
                <div className="panel__head">
                  <h2 className="panel__title">Latest activity</h2>
                  <div className="panel__actions">
                    <Button variant="ghost" size="sm" onClick={() => setTab('applications')}>
                      View all
                    </Button>
                  </div>
                </div>
                <div className="panel__body panel__body--flush">
                  {!applications ? (
                    <div className="panel__body">
                      <Skeleton height={120} />
                    </div>
                  ) : applications.length ? (
                    <div className="tablewrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Audition</th>
                            <th>Category</th>
                            <th>Status</th>
                            <th>Submitted</th>
                          </tr>
                        </thead>
                        <tbody>
                          {applications.slice(0, 5).map((item) => (
                            <tr key={item.id}>
                              <td>
                                <p className="table__title">{item.audition_title}</p>
                                <p className="table__sub">{item.agency_name || 'Open call'}</p>
                              </td>
                              <td>{categoryLabel(item.audition_category || item.category)}</td>
                              <td>
                                <StatusPill status={item.status} label={statusLabel(item.status)} />
                              </td>
                              <td>{formatDate(item.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="panel__body">
                      <EmptyState
                        title="No applications yet"
                        description="Find an open call that matches your talent and submit your first application."
                        action={<Button to="/auditions">Browse auditions</Button>}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'applications' && (
            <div className="panel">
              <div className="panel__head">
                <h2 className="panel__title">My applications</h2>
                <div className="panel__actions">
                  <Button to="/auditions" size="sm" variant="outline">Apply to more</Button>
                </div>
              </div>
              <div className="panel__body panel__body--flush">
                {!applications ? (
                  <div className="panel__body">
                    <Skeleton height={160} />
                  </div>
                ) : applications.length ? (
                  <div className="tablewrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Audition</th>
                          <th>Category</th>
                          <th>Status</th>
                          <th>Deadline</th>
                          <th>Submitted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {applications.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <p className="table__title">
                                <Link to={`/auditions/${item.audition_slug}`}>{item.audition_title}</Link>
                              </p>
                              <p className="table__sub">{item.agency_name || 'Open call'}</p>
                            </td>
                            <td>{categoryLabel(item.audition_category || item.category)}</td>
                            <td>
                              <StatusPill status={item.status} label={statusLabel(item.status)} />
                            </td>
                            <td>{item.audition_deadline ? formatDate(item.audition_deadline) : 'Rolling'}</td>
                            <td>{formatDateTime(item.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="panel__body">
                    <EmptyState
                      title="Nothing submitted yet"
                      description="Your applications and their review status will appear here."
                      action={<Button to="/auditions">Find an audition</Button>}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="split">
              <div className="split__body">
                <div className="panel">
                  <div className="panel__head">
                    <h2 className="panel__title">Profile details</h2>
                  </div>
                  <div className="panel__body">
                    <ProfileForm
                      user={user}
                      onSaved={() => {
                        refresh()
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="split__media">
                <div className="panel">
                  <div className="panel__body center">
                    <div className="avatar avatar--lg">{initials(user?.full_name, user?.email)}</div>
                    <p className="panel__title mt-8">{user?.full_name || 'Applicant'}</p>
                    <p className="small muted">{user?.email}</p>
                    <Tag>{user?.role === 'admin' ? 'Administrator' : 'Applicant'}</Tag>
                    <div className="divider-line" />
                    <InfoNotice tone="info" title="Privacy">
                      Your profile, files and application details are visible only to you and the
                      authorized review team.
                    </InfoNotice>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
