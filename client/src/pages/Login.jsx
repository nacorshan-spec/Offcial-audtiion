import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Button, Field, InfoNotice } from '../components/ui'
import { AuthShell } from '../components/AuthShell'

export default function Login() {
  const { login, authenticated, admin, providers, configured, ready } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const oauthError = params.get('error')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [needsVerification, setNeedsVerification] = useState(false)
  const [busy, setBusy] = useState(false)

  // A valid session should never land on /login again — this is what breaks loops.
  useEffect(() => {
    if (ready && authenticated) {
      navigate(next || (admin ? '/admin' : '/dashboard'), { replace: true })
    }
  }, [ready, authenticated, admin, next, navigate])

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNeedsVerification(false)
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    try {
      const data = await login(email.trim(), password)
      const target = next || (data?.admin ? '/admin' : '/dashboard')
      navigate(target, { replace: true })
    } catch (problem) {
      if (problem?.data?.needsVerification) {
        setNeedsVerification(true)
      } else {
        setError(problem.message || 'Sign-in failed. Check your details and try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Sign in"
      description="Welcome back. Continue your applications or review the calls you saved."
      asideNote="Applicant accounts are free. Administrative access is limited to the single authorized administrator account."
      foot={
        <p className="small muted">
          New here? <Link className="linkbtn" to="/register">Create an applicant account</Link>
        </p>
      }
    >
      {configured === false && (
        <InfoNotice tone="warn" title="Authentication is not configured">
          Supabase credentials are missing on the server. Sign-in becomes available as soon as the
          project keys are saved in Settings.
        </InfoNotice>
      )}

      {oauthError && (
        <InfoNotice tone="warn" title="Social sign-in unavailable">
          {oauthError === 'provider_not_configured'
            ? 'That provider is not configured on this Supabase project yet. Use email and password.'
            : 'The social sign-in attempt did not complete. Try again or use email and password.'}
        </InfoNotice>
      )}

      {needsVerification && (
        <InfoNotice tone="info" title="Confirm your email first">
          Your address has not been confirmed yet. Open the verification email, then sign in again.
        </InfoNotice>
      )}

      <form className="stack stack--16" onSubmit={submit} noValidate>
        <Field label="Email" htmlFor="login-email" required>
          <input
            id="login-email"
            className="input"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field label="Password" htmlFor="login-password" required>
          <input
            id="login-password"
            className="input"
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
          />
        </Field>

        {error && <p className="field__error">{error}</p>}

        <div className="form-actions">
          <Button type="submit" size="lg" block loading={busy}>
            Sign in
          </Button>
        </div>
      </form>

      <p className="small muted">
        <Link className="linkbtn" to="/forgot-password">Forgot your password?</Link>
      </p>

      {providers?.google && (
        <div className="socialrow">
          <a className="socialbtn" href="/api/auth/oauth/google">
            <span className="socialbtn__glyph" aria-hidden="true">G</span>
            Continue with Google
          </a>
        </div>
      )}
    </AuthShell>
  )
}
