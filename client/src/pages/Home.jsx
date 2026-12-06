import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, ErrorNotice, InfoNotice, SectionHeading, SkeletonCard, Tag } from '../components/ui'
import { AuditionCard } from '../components/AuditionCard'
import { categoryLabel, formatDate } from '../lib/format'

const DEFAULT_FAQ = [
  {
    q: 'Who can apply to a K-GLOBAL AUDITION open call?',
    a: 'Anyone who meets the requirements listed on the individual audition page. Each posting states its own age, gender, nationality and category requirements, so read the details before you apply.'
  },
  {
    q: 'Do I need professional training or an agency?',
    a: 'No. Open calls are designed for undiscovered talent. Training and experience help, but we review every application on its own merits.'
  },
  {
    q: 'What should I upload with my application?',
    a: 'A clear profile photo and a recent audition video are the strongest materials. You can also attach supporting files such as a portfolio or a second performance clip.'
  },
  {
    q: 'Can I apply to more than one audition?',
    a: 'Yes. You may apply to as many open auditions as you like, but only once per audition.'
  },
  {
    q: 'How will I know if my application moves forward?',
    a: 'Your applicant dashboard tracks each application through Submitted, Under Review, Shortlisted, Accepted and Rejected. Update notifications appear there first.'
  },
  {
    q: 'Is my personal information private?',
    a: 'Yes. Your application files are stored privately and are visible only to you and the authorized review team.'
  }
]

function text(settings, key, fallback) {
  const value = settings?.[key]
  if (typeof value === 'string' && value.trim()) return value
  return fallback
}

function parseFaq(settings) {
  const raw = settings?.faq
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length) return parsed
    } catch {
      return DEFAULT_FAQ
    }
  }
  return DEFAULT_FAQ
}

function Faq({ items }) {
  const [open, setOpen] = useState(0)
  return (
    <div className="faq">
      {items.map((item, index) => {
        const isOpen = open === index
        return (
          <div key={`${item.q}-${index}`} className={isOpen ? 'faq__item faq__item--open' : 'faq__item'}>
            <button
              type="button"
              className="faq__q"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? -1 : index)}
            >
              <span>{item.q}</span>
              <span className="faq__icon" aria-hidden="true">
                {isOpen ? '−' : '+'}
              </span>
            </button>
            {isOpen && <p className="faq__a">{item.a}</p>}
          </div>
        )
      })}
    </div>
  )
}

const STEPS = [
  {
    title: 'Create your profile',
    text: 'Register with your email, confirm your address, and complete the profile details our review team needs.'
  },
  {
    title: 'Find your open call',
    text: 'Filter auditions by category, country, agency or deadline to find the stages that match your talent.'
  },
  {
    title: 'Submit your materials',
    text: 'Upload a profile photo and an audition video, add an introduction, and submit your application.'
  },
  {
    title: 'Track the decision',
    text: 'Follow each application from submitted to shortlisted, accepted or rejected in your dashboard.'
  }
]

export default function Home() {
  const { authenticated, admin } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    get('/home')
      .then((payload) => alive && setData(payload))
      .catch((problem) => alive && setError(problem.message || 'The homepage could not load.'))
    return () => {
      alive = false
    }
  }, [])

  const settings = data?.settings || {}
  const faq = parseFaq(settings)
  const featured = data?.featured || []
  const latest = data?.latest || []
  const upcoming = data?.upcoming || []
  const agencies = data?.agencies || []
  const announcements = data?.announcements || []
  const categories = data?.categories || []

  return (
    <>
      <section className="hero">
        <div className="hero__backdrop" aria-hidden="true" />
        <div className="hero__grain" aria-hidden="true" />
        <div className="hero__inner">
          <p className="hero__eyebrow">
            {text(settings, 'hero_eyebrow', 'K-GLOBAL AUDITION · INTERNATIONAL OPEN CALLS')}
          </p>
          <h1 className="hero__title">
            {text(settings, 'hero_title', 'YOUR TALENT. YOUR MOMENT. YOUR GLOBAL STAGE.')}
          </h1>
          <p className="hero__sub">
            {text(
              settings,
              'hero_subtitle',
              'Discover opportunities, showcase your talent, and take your first step toward the global entertainment industry.'
            )}
          </p>
          <div className="hero__actions">
            <Button to="/auditions" size="lg" variant="light">
              Explore Auditions
            </Button>
            <Button to={authenticated ? '/auditions' : '/register'} size="lg" variant="outline-light">
              Apply Now
            </Button>
          </div>
          <div className="hero__meta">
            <div>
              <p className="hero__metric-value">{data ? data.openCount ?? 0 : '—'}</p>
              <p className="hero__metric-label">Open auditions</p>
            </div>
            <div>
              <p className="hero__metric-value">{data ? (data.countries || []).length : '—'}</p>
              <p className="hero__metric-label">Countries</p>
            </div>
            <div>
              <p className="hero__metric-value">{data ? categories.length || 8 : '—'}</p>
              <p className="hero__metric-label">Categories</p>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <section className="section section--tight">
          <div className="container">
            <ErrorNotice onRetry={() => window.location.reload()}>{error}</ErrorNotice>
          </div>
        </section>
      )}

      {data?.setupRequired && (
        <section className="section section--tight">
          <div className="container">
            <InfoNotice title="Database setup required" tone="warn">
              The K-GLOBAL AUDITION schema has not been applied to the connected Supabase project yet.
              Once it is applied, auditions, agencies and announcements will appear here automatically.
            </InfoNotice>
          </div>
        </section>
      )}

      {/* Featured */}
      <section className="section">
        <div className="container">
          <SectionHeading
            eyebrow="Featured"
            title="Stages worth preparing for"
            description="Hand-picked open calls from agencies actively looking for new talent."
            action={
              <Button to="/auditions" variant="ghost">
                All auditions →
              </Button>
            }
          />
          {!data ? (
            <div className="grid grid--3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : featured.length ? (
            <div className="grid grid--3">
              {featured.map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <span className="empty__icon" aria-hidden="true">◇</span>
              <h3 className="empty__title">No featured auditions yet</h3>
              <p className="empty__text">
                Featured open calls appear here as soon as they are published and marked as featured.
              </p>
              <Button to="/auditions" variant="outline">Browse the directory</Button>
            </div>
          )}
        </div>
      </section>

      {/* Categories */}
      <section className="section section--paper">
        <div className="container">
          <SectionHeading
            eyebrow="Categories"
            title="Every kind of talent"
            description="Choose the discipline that fits you best, then filter the directory to match."
          />
          <div className="categorygrid">
            {(categories.length ? categories : Object.keys(categoryLabel('')).length ? [] : []).map(
              (category, index) => (
                <Link
                  key={category.value}
                  to={`/auditions?category=${category.value}`}
                  className="categorytile"
                >
                  <span className="categorytile__index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="categorytile__name">{category.label}</span>
                  <span className="categorytile__desc">Open calls in {category.label.toLowerCase()}</span>
                </Link>
              )
            )}
            {!categories.length && (
              <>
                {[
                  'Vocal',
                  'Dance',
                  'Rap',
                  'Acting',
                  'Modeling',
                  'Songwriting',
                  'Music Production',
                  'Other Talents'
                ].map((label, index) => (
                  <Link
                    key={label}
                    to={`/auditions?category=${label.toLowerCase().replace(/\s+/g, '')}`}
                    className="categorytile"
                  >
                    <span className="categorytile__index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="categorytile__name">{label}</span>
                    <span className="categorytile__desc">Open calls in {label.toLowerCase()}</span>
                  </Link>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Latest */}
      <section className="section">
        <div className="container">
          <SectionHeading
            eyebrow="Latest"
            title="Newly announced"
            description="The most recent open calls added to the platform."
            action={<Button to="/auditions?sort=newest" variant="ghost">View newest →</Button>}
          />
          {!data ? (
            <div className="grid grid--3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : latest.length ? (
            <div className="grid grid--3">
              {latest.slice(0, 6).map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <span className="empty__icon" aria-hidden="true">◇</span>
              <h3 className="empty__title">The directory is being prepared</h3>
              <p className="empty__text">
                Published auditions will be listed here. Administrators can create the first open call
                from the dashboard.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <section className="section section--tight">
          <div className="container">
            <SectionHeading
              eyebrow="Upcoming"
              title="Opening soon"
              description="Applications for these auditions are not open yet. Prepare your materials in advance."
            />
            <div className="grid grid--3">
              {upcoming.map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Agencies */}
      <section className="section section--paper">
        <div className="container">
          <SectionHeading
            eyebrow="Agencies"
            title="Who is listening"
            description="Agencies and labels that publish open calls through K-GLOBAL AUDITION."
            action={<Button to="/agencies" variant="ghost">Agency directory →</Button>}
          />
          {agencies.length ? (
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
                    {[agency.country, agency.description?.slice(0, 60)].filter(Boolean).join(' · ')}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">
              <span className="empty__icon" aria-hidden="true">◇</span>
              <h3 className="empty__title">Agency listings coming soon</h3>
              <p className="empty__text">
                Agency profiles published by the administrator will be shown here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* How to apply */}
      <section className="section section--dark">
        <div className="container">
          <SectionHeading
            eyebrow="How to apply"
            title="Four steps from profile to decision"
            description="A single account tracks every application you submit."
          />
          <div className="steps">
            {STEPS.map((step, index) => (
              <div key={step.title} className="step">
                <span className="step__num">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="step__title">{step.title}</h3>
                <p className="step__text">{step.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-32">
            <Button to={authenticated ? '/dashboard' : '/register'} variant="light" size="lg">
              {authenticated ? 'Go to your dashboard' : 'Create your account'}
            </Button>
          </div>
        </div>
      </section>

      {/* About */}
      <section className="section">
        <div className="container">
          <div className="split">
            <div className="split__media" aria-hidden="true">
              <span className="hero__initial">K</span>
            </div>
            <div className="split__body">
              <p className="eyebrow">About</p>
              <h2 className="section-title">
                {text(settings, 'about_title', 'A transparent route into the industry')}
              </h2>
              <p className="lede">
                {text(
                  settings,
                  'about_body',
                  'K-GLOBAL AUDITION is an independent international audition platform. We publish open calls from agencies and labels, give every applicant a private way to submit materials, and keep the review process visible from start to finish.'
                )}
              </p>
              <p className="muted">
                We are an independent platform. We do not claim affiliation with, or partnership
                with, any entertainment company, and we never charge applicants for a place in a
                lineup.
              </p>
              <div className="mt-32">
                <Button to="/about" variant="outline">Read more about us</Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Announcements */}
      {announcements.length > 0 && (
        <section className="section section--paper">
          <div className="container">
            <SectionHeading
              eyebrow="Announcements"
              title="Latest notices"
              action={<Button to="/announcements" variant="ghost">All announcements →</Button>}
            />
            <div className="grid grid--2">
              {announcements.map((item) => (
                <Link key={item.id} to={`/announcements/${item.slug}`} className="card card--flat">
                  <div className="card__body">
                    <p className="card__meta">
                      <Tag>{item.category || 'Notice'}</Tag>
                      <span className="small muted">
                        {formatDate(item.published_at || item.created_at)}
                      </span>
                    </p>
                    <h3 className="card__title">{item.title}</h3>
                    {item.excerpt && <p className="card__text">{item.excerpt}</p>}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="section">
        <div className="container container--narrow">
          <SectionHeading eyebrow="FAQ" title="Questions before you apply" align="center" />
          <Faq items={faq} />
        </div>
      </section>

      {/* CTA */}
      <section className="ctaband">
        <div className="ctaband__inner">
          <div>
            <h2 className="section-title">Ready for your global stage?</h2>
            <p className="section-desc">
              Create a free applicant account, upload your materials, and apply to open calls today.
            </p>
          </div>
          <div className="row">
            <Button to={admin ? '/admin' : authenticated ? '/dashboard' : '/register'} variant="light" size="lg">
              {admin ? 'Open admin dashboard' : authenticated ? 'My dashboard' : 'Get started'}
            </Button>
            <Button to="/auditions" variant="outline-light" size="lg">
              Browse auditions
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}
