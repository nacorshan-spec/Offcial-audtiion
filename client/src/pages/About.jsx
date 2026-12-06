import { useEffect, useState } from 'react'
import { get } from '../lib/api'
import { Button } from '../components/ui'
import { PageHeader } from '../components/Layout'

const PILLARS = [
  {
    title: 'Transparent open calls',
    text: 'Every audition on the platform lists its category, location, requirements and deadline up front. Nothing is hidden behind an application fee or a waiting list.'
  },
  {
    title: 'Private applicant materials',
    text: 'Applications, videos and documents are stored privately. Only you and the authorized review team can open them.'
  },
  {
    title: 'A visible review trail',
    text: 'Each application moves through Submitted, Under Review, Shortlisted, Accepted or Rejected, and you can follow every change in your dashboard.'
  },
  {
    title: 'No false affiliations',
    text: 'We publish auditions; we do not pretend to be an entertainment company. Agency names appear only as the source of a listing, never as a claimed partnership.'
  }
]

export default function About() {
  const [settings, setSettings] = useState(null)

  useEffect(() => {
    let alive = true
    get('/home')
      .then((payload) => alive && setSettings(payload?.settings || {}))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const title = settings?.about_title || 'A transparent route into the industry'
  const body =
    settings?.about_body ||
    'K-GLOBAL AUDITION is an independent international audition platform. We publish open calls from agencies and labels, give every applicant a private way to submit materials, and keep the review process visible from start to finish.'

  return (
    <>
      <PageHeader eyebrow="About us" title={title} description={body} />

      <section className="section section--tight">
        <div className="container">
          <div className="grid grid--2">
            {PILLARS.map((pillar) => (
              <div key={pillar.title} className="panel">
                <div className="panel__body">
                  <h2 className="panel__title">{pillar.title}</h2>
                  <p className="muted">{pillar.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--dark">
        <div className="container container--narrow">
          <p className="eyebrow eyebrow--light">Our standard</p>
          <h2 className="section-title">Talent first, always</h2>
          <p className="lede">
            Auditions should be about the work. We keep the interface quiet, the requirements
            explicit and the process honest, so that what you are judged on is your performance —
            not how well you navigate a website.
          </p>
          <p className="muted">
            K-GLOBAL AUDITION is not affiliated with, endorsed by, or partnered with any
            entertainment company. Brand names shown on audition listings belong to their
            respective owners and are used only to identify the source of a published open call.
          </p>
          <div className="mt-32">
            <Button to="/auditions" variant="light" size="lg">Explore auditions</Button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container container--narrow">
          <div className="section-heading section-heading--center">
            <p className="eyebrow">Get started</p>
            <h2 className="section-title">One account, every application</h2>
            <p className="section-desc">
              Register once and track all of your submissions, statuses and announcements in one
              dashboard.
            </p>
          </div>
          <div className="row center">
            <Button to="/register" size="lg">Create your account</Button>
            <Button to="/contact" variant="outline" size="lg">Contact the team</Button>
          </div>
        </div>
      </section>
    </>
  )
}
