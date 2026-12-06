import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, Spinner } from '../components/ui'
import { AuthShell } from '../components/AuthShell'

/**
 * Landing point for Supabase email links (confirmation and recovery).
 * Supabase returns the session in the URL fragment, so it is exchanged once
 * server-side for an httpOnly cookie session before any redirect happens.
 */
export default function AuthCallback() {
  const { apply, refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('Verifying your link…')
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current) return
    handled.current = true

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const query = new URLSearchParams(window.location.search)
    const accessToken = hash.get('access_token') || query.get('access_token')
    const refreshToken = hash.get('refresh_token') || query.get('refresh_token')
    const tokenHash = query.get('token_hash')
    const type = hash.get('type') || query.get('type') || 'email'

    // Never leave tokens sitting in the address bar.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)

    async function finish() {
      if (accessToken && refreshToken) {
        const data = await post('/auth/verify', {
          access_token: accessToken,
          refresh_token: refreshToken,
          type
        })
        apply(data)
        setMessage('Signed in. Taking you to your dashboard…')
        navigate(type === 'recovery' ? '/reset-password' : '/dashboard', { replace: true })
        return
      }

      if (tokenHash) {
        const data = await post('/auth/verify', { token_hash: tokenHash, type })
        apply(data)
        setMessage('Email confirmed. Taking you to your dashboard…')
        navigate(type === 'recovery' ? '/reset-password' : '/dashboard', { replace: true })
        return
      }

      // No tokens in the URL: maybe the cookie session is already valid.
      const session = await refresh()
      if (session?.authenticated) {
        navigate('/dashboard', { replace: true })
        return
      }
      setError('This link is missing its verification token. Request a new email and try again.')
    }

    finish().catch((problem) => {
      setError(problem?.message || 'This link could not be verified. It may have expired.')
    })
  }, [apply, refresh, navigate])

  return (
    <AuthShell title={error ? 'Link could not be verified' : 'One moment'} description={error || message}>
      {error ? (
        <div className="stack stack--16">
          <p className="small muted">
            Confirmation and reset links expire after a short time. Request a fresh one and open it
            in the same browser.
          </p>
          <div className="row">
            <Button to="/login" variant="outline">Back to sign in</Button>
            <Button to="/forgot-password" variant="ghost">Request a new link</Button>
          </div>
        </div>
      ) : (
        <div className="row">
          <Spinner />
          <span className="small muted">Checking your session…</span>
        </div>
      )}

      <p className="small muted">
        Having trouble? <Link className="linkbtn" to="/contact">Contact the team</Link>
      </p>
    </AuthShell>
  )
}
