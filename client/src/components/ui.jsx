import { Link } from 'react-router-dom'

export function Media({ src, alt, ratio = 'portrait', zoom = false, label = 'No image', className = '' }) {
  return (
    <div className={`media media--${ratio} ${zoom ? 'media--zoom' : ''} ${className}`.trim()}>
      {src ? (
        <img src={src} alt={alt || ''} loading="lazy" decoding="async" />
      ) : (
        <div className="media__placeholder">{label}</div>
      )}
    </div>
  )
}

export function SectionHead({ title, count, to, linkLabel = 'View all' }) {
  return (
    <div className="section__head">
      <h2 className="section-title">
        {title}
        {typeof count === 'number' ? <span className="section-title__count">{count}</span> : null}
      </h2>
      {to ? (
        <Link to={to} className="section-link">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  )
}

export function PageHead({ eyebrow, title, lede, children }) {
  return (
    <section className="hero hero--compact">
      <div className="wrap">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1 className="display display--sm">{title}</h1>
        {lede ? <p className="lede mt-3">{lede}</p> : null}
        {children}
      </div>
    </section>
  )
}

export function Tag({ children, variant }) {
  const cls = variant ? `tag tag--${variant}` : 'tag'
  return <span className={cls}>{children}</span>
}

export function Loading({ label = 'Loading' }) {
  return (
    <div className="state">
      <span className="state__label">{label}</span>
      <div className="stack--sm mt-2">
        <div className="skeleton" style={{ width: '38%' }} />
        <div className="skeleton" style={{ width: '62%' }} />
        <div className="skeleton" style={{ width: '52%' }} />
      </div>
    </div>
  )
}

export function Empty({ label = 'Nothing published yet', text }) {
  return (
    <div className="state">
      <span className="state__label">{label}</span>
      {text ? <p className="state__text">{text}</p> : null}
    </div>
  )
}

export function ErrorState({ error, onRetry, label = 'Could not load content' }) {
  const missing = error?.status === 503 || /not configured/i.test(error?.message || '')
  return (
    <div className="state">
      <span className="state__label">{label}</span>
      <p className="state__text">
        {missing
          ? 'The shared Supabase project is not connected yet, so published content cannot be loaded.'
          : error?.message || 'Unexpected error.'}
      </p>
      {onRetry ? (
        <button type="button" className="btn btn--ghost btn--sm mt-2" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  )
}

/** Renders plain text (or simple HTML written by the administrator) as editorial prose. */
export function ArticleBody({ content }) {
  const value = String(content || '').trim()
  if (!value) return null
  const looksLikeHtml = /<(p|h2|h3|ul|ol|li|strong|em|blockquote|br|img|a)\b/i.test(value)
  if (looksLikeHtml) {
    const safe = value
      .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
      .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    return <div className="article__body" dangerouslySetInnerHTML={{ __html: safe }} />
  }
  const paragraphs = value.split(/\n{2,}/)
  return (
    <div className="article__body">
      {paragraphs.map((paragraph, index) => (
        <p key={index}>
          {paragraph.split('\n').map((line, lineIndex) => (
            <span key={lineIndex}>
              {line}
              {lineIndex < paragraph.split('\n').length - 1 ? <br /> : null}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}

export function linkList(value) {
  if (!value) return []
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (typeof entry === 'string') return { label: entry, url: entry }
        return {
          label: entry.label || entry.platform || entry.name || 'Link',
          url: entry.url || entry.href || ''
        }
      })
      .filter((entry) => entry.url)
  }
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([, url]) => typeof url === 'string' && url)
      .map(([key, url]) => ({ label: key, url }))
  }
  return []
}

export function trackList(value) {
  if (!value) return []
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      if (typeof entry === 'string') return { title: entry, duration: '' }
      return {
        title: entry.title || entry.name || `Track ${index + 1}`,
        duration: entry.duration || entry.length || ''
      }
    })
  }
  return []
}
