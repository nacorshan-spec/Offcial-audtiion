import { useState } from 'react'
import { Link } from 'react-router-dom'
import { post } from '../lib/api'
import { Button, Field, InfoNotice } from '../components/ui'
import { AuthShell } from '../components/AuthShell'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSent('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter the email address on your account.')
      return
    }
    setBusy(true)
    try {
      const data = await post('/auth/forgot-password', { email: email.trim() })
      setSent(data?.message || 'If that address has an account, a reset link is on its way.')
    } catch (problem) {
      setError(problem.message || 'The reset email could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      description="Enter the email on your account and we will send a secure reset link."
      foot={
        <p className="small muted">
          Remembered it? <Link className="linkbtn" to="/login">Back to sign in</Link>
        </p>
      }
    >
      {sent && (
        <InfoNotice tone="success" title="Check your inbox">
          {sent}
        </InfoNotice>
      )}

      <form className="stack stack--16" onSubmit={submit} noValidate>
        <Field label="Email" htmlFor="forgot-email" required>
          <input
            id="forgot-email"
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        {error && <p className="field__error">{error}</p>}

        <div className="form-actions">
          <Button type="submit" size="lg" block loading={busy}>
            Send reset link
          </Button>
        </div>
      </form>

      <p className="small muted">
        For security we always answer the same way, whether or not an account exists for that
        address.
      </p>
    </AuthShell>
  )
}
