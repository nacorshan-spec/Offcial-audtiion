import { Link } from 'react-router-dom'
import { StatusPill } from './ui'
import { categoryLabel, deadlineLabel } from '../lib/format'

/** Editorial audition card, shared by the homepage and the directory. */
export function AuditionCard({ audition, showState = true }) {
  const initial = (audition.title || 'A').trim().charAt(0).toUpperCase()

  return (
    <Link to={`/auditions/${audition.slug}`} className="card">
      <div className="card__media">
        {audition.cover_image_url ? (
          <img
            src={audition.cover_image_url}
            alt={`${audition.title} cover`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="card__media card__media--placeholder" aria-hidden="true">
            <span>{initial}</span>
          </div>
        )}
        <span className="card__badge">{categoryLabel(audition.category)}</span>
        {audition.featured && <span className="card__badge card__badge--right">Featured</span>}
      </div>

      <div className="card__body">
        <p className="card__meta">
          {[audition.agency_name || 'Open call', audition.country].filter(Boolean).join(' · ')}
        </p>
        <h3 className="card__title">{audition.title}</h3>
        {audition.description && <p className="card__text">{audition.description.slice(0, 130)}</p>}
        <div className="card__foot">
          <span className="small muted">{deadlineLabel(audition)}</span>
          {showState && audition.state && (
            <StatusPill
              status={audition.state}
              label={
                audition.state === 'open'
                  ? 'Open'
                  : audition.state === 'upcoming'
                    ? 'Upcoming'
                    : 'Closed'
              }
            />
          )}
        </div>
      </div>
    </Link>
  )
}

export default AuditionCard
