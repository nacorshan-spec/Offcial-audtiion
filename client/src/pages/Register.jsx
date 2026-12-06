import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Button, Field, InfoNotice } from '../components/ui'
import { AuthShell } from '../components/AuthShell'

export default function Register() {
  const { register, providers, configured } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const [pending, setPending] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setFields({})
    setPending('')

    const local = {}
    if (!fullName.trim()) local.full_name = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) local.email = 'Enter a valid email address.'
    if (password.length < 8) local.password = 'Use at least 8 characters.'
    if (password !== confirm) local.confirm = 'Passwords do not match.'
    if (Object.keys(local).length) {
      setFields(local)
      return
    }

    setBusy(true)
    try {
      const data = await register({ full_name: fullName.trim(), email: email.trim(), password })
      if (data?.authenticated) {
        navigate(data?.admin ? '/admin' : '/dashboard', { replace: true })
      } else {
        setPending(data?.message || 'Check your inbox to confirm your email address, then sign in.')
      }
    } catch (problem) {
      setError(problem.message || 'Registration failed. Try again.')
      if (problem?.data?.fields) setFields(problem.data.fields)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      description="One applicant account for every open call on the platform."
      asideNote="Every new account starts as an applicant. Roles cannot be chosen or changed from the browser."
      foot={
        <p className="small muted">
          Already registered? <Link className="linkbtn" to="/login">Sign in</Link>
        </p>
      }
    >
      {configured === false && (
        <InfoNotice tone="warn" title="Authentication is not configured">
          Supabase credentials are missing on the server, so registration is temporarily unavailable.
        </InfoNotice>
      )}

      {pending && (
        <InfoNotice tone="success" title="Confirm your email">
          {pending}
        </InfoNotice>
      )}

      <form className="stack stack--16" onSubmit={submit} noValidate>
        <Field label="Full name" htmlFor="register-name" required error={fields.full_name}>
          <input
            id="register-name"
            className="input"
            name="full_name"
            autoComplete="name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </Field>

        <Field label="Email" htmlFor="register-email" required error={fields.email}>
          <input
            id="register-email"
            className="input"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field
          label="Password"
          htmlFor="register-password"
          required
          hint="At least 8 characters."
          error={fields.password}
        >
          <input
            id="register-password"
            className="input"
            type="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>

        <Field label="Confirm password" htmlFor="register-confirm" required error={fields.confirm}>
          <input
            id="register-confirm"
            className="input"
            type="password"
            name="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>

        {error && <p className="field__error">{error}</p>}

        <div className="form-actions">
          <Button type="submit" size="lg" block loading={busy}>
            Create account
          </Button>
        </div>
      </form>

      <p className="small muted">
        By registering you agree that the materials you upload are your own and may be reviewed by
        the audition team.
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
