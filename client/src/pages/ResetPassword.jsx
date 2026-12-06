import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { patch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, Field, InfoNotice } from '../components/ui'
import { AuthShell } from '../components/AuthShell'

export default function ResetPassword() {
  const { authenticated, ready } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await patch('/auth/password', { password })
      navigate('/dashboard', { replace: true })
    } catch (problem) {
      setError(problem.message || 'The password could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  if (ready && !authenticated) {
    return (
      <AuthShell
        title="Reset link expired"
        description="Open the newest reset link from your inbox, or request a fresh one."
        foot={
          <p className="small muted">
            <Link className="linkbtn" to="/forgot-password">Request a new link</Link>
          </p>
        }
      >
        <InfoNotice tone="warn" title="No active reset session">
          For security, reset links work once and expire quickly. Request a new link to continue.
        </InfoNotice>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Choose a new password"
      description="Pick something you have not used on this account before."
      foot={
        <p className="small muted">
          <Link className="linkbtn" to="/dashboard">Back to your dashboard</Link>
        </p>
      }
    >
      <form className="stack stack--16" onSubmit={submit} noValidate>
        <Field label="New password" htmlFor="reset-password" required hint="At least 8 characters.">
          <input
            id="reset-password"
            className="input"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>

        <Field label="Confirm new password" htmlFor="reset-confirm" required>
          <input
            id="reset-confirm"
            className="input"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>

        {error && <p className="field__error">{error}</p>}

        <div className="form-actions">
          <Button type="submit" size="lg" block loading={busy}>
            Update password
          </Button>
        </div>
      </form>
    </AuthShell>
  )
}
