import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

interface Auth {
  /** undefined = wird noch geprüft */
  session: Session | null | undefined
  passwortNeu: boolean
  passwortGesetzt: () => void
  abmelden: () => void
}

const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const a = useContext(AuthContext)
  if (!a) throw new Error('AuthProvider fehlt')
  return a
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [passwortNeu, setPasswortNeu] = useState(false)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ereignis, s) => {
      setSession(s)
      if (ereignis === 'PASSWORD_RECOVERY') setPasswortNeu(true)
      if (ereignis === 'SIGNED_OUT') queryClient.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  return (
    <AuthContext
      value={{
        session, passwortNeu,
        passwortGesetzt: () => setPasswortNeu(false),
        // Nur dieses Gerät abmelden; klappt auch ohne Verbindung
        abmelden: () => void supabase.auth.signOut({ scope: 'local' }),
      }}
    >
      {children}
    </AuthContext>
  )
}
