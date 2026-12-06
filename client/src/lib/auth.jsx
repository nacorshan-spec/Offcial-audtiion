import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { get, patch, post } from './api'

const AuthContext = createContext(null)

const EMPTY = {
  ready: false,
  authenticated: false,
  user: null,
  admin: false,
  providers: null,
  configured: true
}

/**
 * Server-verified auth state.
 *
 * There is no client-side Supabase session to fall out of sync, and the session
 * is fetched exactly once on boot. `ready` gates every protected route, so a
 * refresh re-verifies the same cookie instead of bouncing to /login.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState(EMPTY)

  const apply = useCallback((payload) => {
    setState((previous) => ({
      ready: true,
      authenticated: Boolean(payload?.authenticated),
      user: payload?.user || null,
      admin: Boolean(payload?.admin),
      providers: payload?.providers || previous.providers,
      configured: payload?.configured ?? previous.configured
    }))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const data = await get('/auth/session')
      apply(data)
      return data
    } catch {
      setState((previous) => ({ ...previous, ready: true, authenticated: false, user: null, admin: false }))
      return null
    }
  }, [apply])

  useEffect(() => {
    refresh()
  }, [refresh])

  const login = useCallback(
    async (email, password) => {
      const data = await post('/auth/login', { email, password })
      apply(data)
      return data
    },
    [apply]
  )

  const register = useCallback(
    async (payload) => {
      const data = await post('/auth/register', payload)
      apply(data)
      return data
    },
    [apply]
  )

  const logout = useCallback(async () => {
    try {
      await post('/auth/logout', {})
    } finally {
      setState((previous) => ({ ...previous, authenticated: false, user: null, admin: false }))
    }
  }, [])

  const updateProfile = useCallback(
    async (payload) => {
      const data = await patch('/auth/profile', payload)
      setState((previous) => ({ ...previous, user: data.user }))
      return data
    },
    []
  )

  const value = useMemo(
    () => ({ ...state, login, register, logout, refresh, updateProfile, apply }),
    [state, login, register, logout, refresh, updateProfile, apply]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
