import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const konfiguriert = Boolean(url && key)

// Ohne Konfiguration zeigt App.tsx eine Anleitung; der Platzhalter verhindert nur den Absturz beim Laden.
export const supabase = createClient(url || 'http://localhost:54321', key || 'fehlt', {
  // Wiederholt wird in react-query bzw. im DokumentSpeicher, nicht zusätzlich hier
  db: { retry: false, timeout: 20_000 },
})
