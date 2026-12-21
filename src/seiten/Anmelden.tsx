import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Wortmarke } from '../komponenten/Layout'
import { Feld, Knopf } from '../komponenten/ui'
import { ok } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fehlertext } from '../lib/fehler'
import { supabase } from '../lib/supabase'

function Rahmen({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 text-violett"><Wortmarke /></div>
      <div className="karte p-5 sm:p-6">
        <h1 className="mb-5 text-2xl font-bold">{titel}</h1>
        {children}
      </div>
    </main>
  )
}

export function NichtKonfiguriert() {
  return (
    <Rahmen titel="Supabase verbinden">
      <p>
        Die Zugangsdaten zum Supabase-Projekt fehlen. Kopiere <code>.env.example</code> nach <code>.env.local</code>,
        trage <code>VITE_SUPABASE_URL</code> und <code>VITE_SUPABASE_ANON_KEY</code> ein und starte die App neu.
      </p>
    </Rahmen>
  )
}

type Modus = 'login' | 'neu' | 'vergessen'
const TITEL = { login: 'Anmelden', neu: 'Konto erstellen', vergessen: 'Passwort zurücksetzen' }

export function Anmelden() {
  const [modus, setModus] = useState<Modus>('login')
  const [email, setEmail] = useState('')
  const [passwort, setPasswort] = useState('')
  const [hinweis, setHinweis] = useState<string | null>(null)

  const senden = useMutation({
    mutationFn: async () => {
      if (modus === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: passwort })
        if (error) throw error
      } else if (modus === 'neu') {
        const { data, error } = await supabase.auth.signUp({ email, password: passwort, options: { emailRedirectTo: location.origin } })
        if (error) throw error
        if (!data.session) setHinweis(`Wir haben eine Bestätigungsmail an ${email} geschickt. Bitte den Link darin öffnen.`)
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin })
        if (error) throw error
        setHinweis('Falls es ein Konto mit dieser E-Mail gibt, ist ein Link zum Zurücksetzen unterwegs.')
      }
    },
  })
  const wechseln = (m: Modus) => {
    setModus(m)
    setHinweis(null)
    senden.reset()
  }
  const absenden = (e: FormEvent) => {
    e.preventDefault()
    senden.mutate()
  }

  return (
    <Rahmen titel={TITEL[modus]}>
      {hinweis ? <p role="status">{hinweis}</p> : (
        <form onSubmit={absenden} className="space-y-4">
          <Feld label="E-Mail">
            <input className="eingabe" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} />
          </Feld>
          {modus !== 'vergessen' && (
            <Feld label="Passwort" hinweis={modus === 'neu' ? 'Mindestens 8 Zeichen' : undefined}>
              <input
                className="eingabe" type="password" required minLength={modus === 'neu' ? 8 : undefined}
                autoComplete={modus === 'neu' ? 'new-password' : 'current-password'}
                value={passwort} onChange={(e) => setPasswort(e.target.value)}
              />
            </Feld>
          )}
          {senden.error && <p role="alert" className="text-rot">{fehlertext(senden.error)}</p>}
          <Knopf type="submit" className="w-full" laedt={senden.isPending}>
            {modus === 'vergessen' ? 'Link senden' : TITEL[modus]}
          </Knopf>
        </form>
      )}
      <div className="mt-4 flex flex-wrap justify-between gap-x-2 border-t border-linie pt-2">
        {modus === 'login' ? (
          <>
            <Knopf variante="still" className="px-1!" onClick={() => wechseln('neu')}>Konto erstellen</Knopf>
            <Knopf variante="still" className="px-1!" onClick={() => wechseln('vergessen')}>Passwort vergessen?</Knopf>
          </>
        ) : <Knopf variante="still" className="px-1!" onClick={() => wechseln('login')}>Zurück zur Anmeldung</Knopf>}
      </div>
    </Rahmen>
  )
}

export function PasswortSetzen() {
  const { passwortGesetzt } = useAuth()
  const [passwort, setPasswort] = useState('')
  const senden = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({ password: passwort })
      if (error) throw error
    },
    onSuccess: passwortGesetzt,
  })
  return (
    <Rahmen titel="Neues Passwort setzen">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); senden.mutate() }}>
        <Feld label="Neues Passwort" hinweis="Mindestens 8 Zeichen">
          <input className="eingabe" type="password" required minLength={8} autoComplete="new-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
        </Feld>
        {senden.error && <p role="alert" className="text-rot">{fehlertext(senden.error)}</p>}
        <Knopf type="submit" className="w-full" laedt={senden.isPending}>Passwort speichern</Knopf>
      </form>
    </Rahmen>
  )
}

export function FirmaEinrichten() {
  const { abmelden } = useAuth()
  const queryClient = useQueryClient()
  const [name, setName] = useState('Fiman GmbH')
  const [beispiele, setBeispiele] = useState(true)
  const einladungen = useQuery({
    queryKey: ['meine_einladungen'],
    queryFn: () => ok<{ id: string; firmenname: string }[]>(supabase.rpc('meine_einladungen')),
  })
  const fertig = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['mitglied'] }) }
  const einrichten = useMutation({
    mutationFn: () => ok(supabase.rpc('firma_einrichten', { p_name: name, p_beispielkunden: beispiele })), ...fertig,
  })
  const annehmen = useMutation({
    mutationFn: (id: string) => ok(supabase.rpc('einladung_annehmen', { p_id: id })), ...fertig,
  })
  const fehler = einrichten.error ?? annehmen.error ?? einladungen.error
  const eingeladen = !!einladungen.data?.length

  return (
    <Rahmen titel={eingeladen ? 'Firma wählen' : 'Firma einrichten'}>
      {einladungen.data?.map((e) => (
        <div key={e.id} className="mb-5 space-y-3 rounded-lg bg-gold-hell p-4">
          <p>Du bist eingeladen, bei <strong>{e.firmenname}</strong> mitzuarbeiten.</p>
          <Knopf laedt={annehmen.isPending} onClick={() => annehmen.mutate(e.id)}>Einladung annehmen</Knopf>
        </div>
      ))}
      {eingeladen && <h2 className="mb-3 font-semibold">Oder eine eigene Firma einrichten</h2>}
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); einrichten.mutate() }}>
        <Feld label="Firmenname">
          <input className="eingabe" required pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} />
        </Feld>
        <p className="text-grau">Der Leistungskatalog und die Vorlagen für 2.5, 3.5 und 4.5 Zimmer werden angelegt.</p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-violett" checked={beispiele} onChange={(e) => setBeispiele(e.target.checked)} />
          Drei Beispielkunden anlegen
        </label>
        {fehler && <p role="alert" className="text-rot">{fehlertext(fehler)}</p>}
        <Knopf type="submit" variante={eingeladen ? 'sekundaer' : 'primaer'} className="w-full" laedt={einrichten.isPending}>Firma einrichten</Knopf>
      </form>
      <Knopf variante="still" className="mt-3 px-1!" onClick={abmelden}>Abmelden</Knopf>
    </Rahmen>
  )
}
