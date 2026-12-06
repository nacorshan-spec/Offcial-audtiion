import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { Link } from 'react-router-dom'

export const cx = (...parts) => parts.filter(Boolean).join(' ')

/* --------------------------------- button -------------------------------- */

export function Button({
  to,
  href,
  variant = 'solid',
  size = 'md',
  block = false,
  loading = false,
  children,
  className,
  ...rest
}) {
  const classes = cx('btn', `btn--${variant}`, size !== 'md' && `btn--${size}`, block && 'btn--block', className)
  const content = (
    <>
      {loading && <span className="btn__spinner" aria-hidden="true" />}
      <span className={loading ? 'btn__label btn__label--busy' : 'btn__label'}>{children}</span>
    </>
  )

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" className={classes} disabled={loading || rest.disabled} {...rest}>
      {content}
    </button>
  )
}

/* --------------------------------- fields -------------------------------- */

export function Field({ label, hint, error, required, children, htmlFor, className }) {
  return (
    <div className={cx('field', error && 'field--error', className)}>
      {label && (
        <label className="field__label" htmlFor={htmlFor}>
          {label}
          {required && <span className="field__required" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="field__error" role="alert">{error}</p>
      ) : hint ? (
        <p className="field__hint">{hint}</p>
      ) : null}
    </div>
  )
}

export function Input({ className, ...rest }) {
  return <input className={cx('input', className)} {...rest} />
}

export function Textarea({ className, rows = 4, ...rest }) {
  return <textarea className={cx('input', 'input--area', className)} rows={rows} {...rest} />
}

export function Select({ className, children, ...rest }) {
  return (
    <div className="select">
      <select className={cx('input', 'input--select', className)} {...rest}>
        {children}
      </select>
      <span className="select__chevron" aria-hidden="true" />
    </div>
  )
}

/* --------------------------------- pills --------------------------------- */

const STATUS_TONE = {
  submitted: 'neutral',
  under_review: 'info',
  shortlisted: 'accent',
  accepted: 'success',
  rejected: 'danger',
  open: 'success',
  upcoming: 'info',
  closed: 'neutral',
  published: 'success',
  draft: 'neutral',
  archived: 'neutral',
  admin: 'accent',
  applicant: 'neutral'
}

export function StatusPill({ status, label, tone }) {
  const resolved = tone || STATUS_TONE[status] || 'neutral'
  return (
    <span className={cx('pill', `pill--${resolved}`)} data-status={status}>
      <span className="pill__dot" aria-hidden="true" />
      {label || String(status || '').replace(/_/g, ' ')}
    </span>
  )
}

export function Tag({ children }) {
  return <span className="tag">{children}</span>
}

/* -------------------------------- feedback ------------------------------- */

export function Spinner({ label = 'Loading' }) {
  return (
    <span className="spinner" role="status" aria-label={label}>
      <span className="spinner__ring" aria-hidden="true" />
    </span>
  )
}

export function Skeleton({ height = 16, width = '100%', radius = 2, className }) {
  return (
    <span
      className={cx('skeleton', className)}
      style={{ height, width, borderRadius: radius }}
      aria-hidden="true"
    />
  )
}

export function SkeletonCard() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <Skeleton height={180} radius={0} />
      <div className="card__body">
        <Skeleton height={10} width="30%" />
        <Skeleton height={20} width="85%" />
        <Skeleton height={12} width="60%" />
      </div>
    </div>
  )
}

export function EmptyState({ title, description, action, icon = '◇' }) {
  return (
    <div className="empty">
      <span className="empty__icon" aria-hidden="true">{icon}</span>
      <h3 className="empty__title">{title}</h3>
      {description && <p className="empty__text">{description}</p>}
      {action}
    </div>
  )
}

export function ErrorNotice({ children, onRetry }) {
  if (!children) return null
  return (
    <div className="notice notice--error" role="alert">
      <div>
        <strong>Something needs your attention</strong>
        <p>{children}</p>
      </div>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

export function InfoNotice({ title, children, tone = 'info' }) {
  return (
    <div className={cx('notice', `notice--${tone}`)}>
      <div>
        {title && <strong>{title}</strong>}
        {children}
      </div>
    </div>
  )
}

/* --------------------------------- toasts -------------------------------- */

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((toast) => toast.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const push = useCallback(
    (message, tone = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((list) => [...list, { id, message, tone }])
      const timer = setTimeout(() => dismiss(id), 5000)
      timers.current.set(id, timer)
      return id
    },
    [dismiss]
  )

  useEffect(() => () => timers.current.forEach((timer) => clearTimeout(timer)), [])

  const value = useMemo(
    () => ({
      push,
      success: (message) => push(message, 'success'),
      error: (message) => push(message, 'error'),
      info: (message) => push(message, 'info')
    }),
    [push]
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div key={toast.id} className={cx('toast', `toast--${toast.tone}`)} role="status">
            <span className="toast__mark" aria-hidden="true" />
            <p>{toast.message}</p>
            <button className="toast__close" onClick={() => dismiss(toast.id)} aria-label="Dismiss">
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}

/* --------------------------------- modal --------------------------------- */

export function Modal({ open, onClose, title, description, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className={cx('modal__panel', wide && 'modal__panel--wide')} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal__head">
          <div>
            <h2 className="modal__title">{title}</h2>
            {description && <p className="modal__desc">{description}</p>}
          </div>
          <button className="modal__close" onClick={onClose} aria-label="Close dialog">×</button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', tone = 'danger', onConfirm, onCancel, busy }) {
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onCancel}
      title={title}
      description={message}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={tone} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </>
      }
    />
  )
}

/* -------------------------------- headings ------------------------------- */

export function SectionHeading({ eyebrow, title, description, action, align = 'left' }) {
  return (
    <div className={cx('section-heading', align === 'center' && 'section-heading--center')}>
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="section-title">{title}</h2>
        {description && <p className="section-desc">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Stat({ label, value, hint, tone }) {
  return (
    <div className={cx('stat', tone && `stat--${tone}`)}>
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value ?? '—'}</p>
      {hint && <p className="stat__hint">{hint}</p>}
    </div>
  )
}
