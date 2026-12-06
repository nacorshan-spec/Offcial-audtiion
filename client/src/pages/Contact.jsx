import { useState } from 'react'
import { Button, Field, InfoNotice, Textarea } from '../components/ui'
import { PageHeader } from '../components/Layout'

const TOPICS = [
  { value: 'application', label: 'An application I submitted' },
  { value: 'audition', label: 'A specific audition listing' },
  { value: 'account', label: 'My account or sign-in' },
  { value: 'technical', label: 'A technical problem' },
  { value: 'other', label: 'Something else' }
]

export default function Contact() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [topic, setTopic] = useState('application')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  function submit(event) {
    event.preventDefault()
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError('Please complete your name, email and message.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    setError('')

    const label = TOPICS.find((item) => item.value === topic)?.label || 'General enquiry'
    const subject = `[K-GLOBAL AUDITION] ${label}`
    const body = `Name: ${name}\nEmail: ${email}\nTopic: ${label}\n\n${message}`
    window.location.href = `mailto:${'hello@k-global-audition.com'}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    setSent(true)
  }

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Talk to the team"
        description="Questions about an application, a listing or your account. We answer in the order received."
      />

      <section className="section section--tight">
        <div className="container">
          <div className="split">
            <div className="split__body">
              <form className="stack stack--16" onSubmit={submit} noValidate>
                <div className="formrow">
                  <Field label="Full name" htmlFor="contact-name" required error={error && !name.trim() ? ' ' : ''}>
                    <input
                      id="contact-name"
                      className="input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                    />
                  </Field>
                  <Field label="Email" htmlFor="contact-email" required>
                    <input
                      id="contact-email"
                      className="input"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      autoComplete="email"
                    />
                  </Field>
                </div>

                <Field label="Topic" htmlFor="contact-topic">
                  <select
                    id="contact-topic"
                    className="input input--select"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                  >
                    {TOPICS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Message" htmlFor="contact-message" required hint="Include the audition title or application reference if relevant.">
                  <Textarea
                    id="contact-message"
                    rows={7}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                </Field>

                {error && <p className="field__error">{error}</p>}
                {sent && (
                  <InfoNotice tone="success" title="Your email client is opening">
                    Your message has been prepared in your default mail app. Send it from there and we
                    will reply to the address you provided.
                  </InfoNotice>
                )}

                <div className="form-actions">
                  <Button type="submit" size="lg">Prepare message</Button>
                </div>
              </form>
            </div>

            <div className="split__media">
              <div className="panel">
                <div className="panel__body">
                  <h2 className="panel__title">Before you write</h2>
                  <ul className="prose">
                    <li>Application decisions are sent through your dashboard, not by email only.</li>
                    <li>We never ask applicants for payment or bank details.</li>
                    <li>Attachments cannot be sent through this form — use your application page.</li>
                  </ul>
                  <div className="divider-line" />
                  <p className="small muted">
                    K-GLOBAL AUDITION is an independent platform. We do not claim affiliation with any
                    entertainment company listed on the site.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
