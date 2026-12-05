import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const AuthContext = createContext({
  config: null,
  session: null,
  ready: false,
  client: null,
  signIn: async () => {},
  signOut: async () => {}
})

let supabaseClient = null

export function AuthProvider({ children }) {
  const [config, setConfig] = useState(null)
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    let unsubscribe = () => {}
    let readyTimer = null

    fetch('/api/config')
      .then((response) => response.json())
      .then((payload) => {
        if (!alive) return
        setConfig(payload)
        if (payload.supabaseUrl && payload.supabaseAnonKey) {
          supabaseClient = createClient(payload.supabaseUrl, payload.supabaseAnonKey, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: false,
              storageKey: 'k-entertainment-admin'
            }
          })
          supabaseClient.auth
            .getSession()
            .then(({ data }) => {
              if (!alive) return
              setSession(data.session || null)
              setReady(true)
            })
            .catch(() => {
              if (alive) setReady(true)
            })
          // Never leave the administrator gate stuck on "checking" if the session
          // lookup stalls: the sign-in form must always become reachable.
          readyTimer = setTimeout(() => {
            if (alive) setReady(true)
          }, 4000)
          const { data: listener } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
            setSession(nextSession || null)
          })
          unsubscribe = () => listener?.subscription?.unsubscribe?.()
        } else {
          setReady(true)
        }
      })
      .catch(() => {
        if (alive) setReady(true)
      })

    return () => {
      alive = false
      if (readyTimer) clearTimeout(readyTimer)
      unsubscribe()
    }
  }, [])

  const value = useMemo(
    () => ({
      config,
      session,
      ready,
      client: supabaseClient,
      token: session?.access_token || null,
      signIn: async (email, password) => {
        if (!supabaseClient) throw new Error('Supabase Auth is not configured yet.')
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message)
        return data
      },
      signOut: async () => {
        if (supabaseClient) await supabaseClient.auth.signOut()
        setSession(null)
      }
    }),
    [config, session, ready]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
