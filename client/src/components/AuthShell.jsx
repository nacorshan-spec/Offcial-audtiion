import { Link } from 'react-router-dom'
import { Wordmark } from './Layout'

const POINTS = [
  'One account tracks every application you submit.',
  'Upload a profile photo and audition video once, reuse them anywhere.',
  'Follow each review status from submitted to decision.',
  'Your files stay private between you and the review team.'
]

/** Shared split layout for sign-in, registration and password recovery. */
export function AuthShell({ title, description, children, foot, asideNote }) {
  return (
    <section className="authwrap">
      <aside className="authwrap__aside">
        <Link to="/" className="authcard__brand">
          <Wordmark />
        </Link>
        <p className="eyebrow eyebrow--light">International open calls</p>
        <h2 className="section-title">Your talent. Your moment. Your global stage.</h2>
        <p className="authwrap__quote">
          A quiet, honest route from your first upload to a real decision.
        </p>
        <div className="authwrap__points">
          {POINTS.map((point) => (
            <p key={point} className="authwrap__point">
              {point}
            </p>
          ))}
        </div>
        {asideNote && <p className="authcard__aside-note">{asideNote}</p>}
      </aside>

      <div className="authwrap__main">
        <div className="authcard">
          <h1 className="authcard__title">{title}</h1>
          {description && <p className="authcard__desc">{description}</p>}
          {children}
          {foot && <div className="authcard__foot">{foot}</div>}
        </div>
      </div>
    </section>
  )
}

export default AuthShell
