import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageUp, Trash2, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Seite } from '../komponenten/Layout'
import { Abfrage, Bestaetigung, Feld, IconKnopf, Knopf, useMeldung, ZahlFeld } from '../komponenten/ui'
import { ok, useEinstellungen, useMitglied } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fehlertext } from '../lib/fehler'
import { ibanGueltig } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Einstellungen as Werte, Mitglied } from '../lib/typen'

export function Einstellungen() {
  const einstellungen = useEinstellungen()
  const { session } = useAuth()
  const inhaber = useMitglied(session?.user.id).data?.rolle === 'inhaber'
  return (
    <Seite titel="Einstellungen">
      <Abfrage q={einstellungen}>{(e) => <Formular start={e} inhaber={inhaber} />}</Abfrage>
      <Team inhaber={inhaber} userId={session!.user.id} />
    </Seite>
  )
}

function Block({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section className="karte p-4 sm:p-5">
      <h2 className="mb-4 text-lg font-semibold">{titel}</h2>
      <div className="grid grid-cols-6 gap-4">{children}</div>
    </section>
  )
}

/** Verkleinert das Logo im Browser, damit es in der Datenbank und im PDF klein bleibt. */
async function logoLesen(datei: File): Promise<string> {
  const url = URL.createObjectURL(datei)
  try {
    const bild = new Image()
    bild.src = url
    await bild.decode()
    const faktor = Math.min(1, 800 / Math.max(bild.width, bild.height, 1))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(bild.width * faktor))
    c.height = Math.max(1, Math.round(bild.height * faktor))
    c.getContext('2d')!.drawImage(bild, 0, 0, c.width, c.height)
    const daten = c.toDataURL('image/png')
    if (daten.length > 1_500_000) throw new Error('zu gross')
    return daten
  } finally {
    URL.revokeObjectURL(url)
  }
}

function Formular({ start, inhaber }: { start: Werte; inhaber: boolean }) {
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const [w, setW] = useState(start)
  const setze = (teil: Partial<Werte>) => setW((alt) => ({ ...alt, ...teil }))
  const speichern = useMutation({
    mutationFn: () => {
      const { firma_id, ...werte } = w
      return ok<Werte>(supabase.from('einstellungen').update(werte).eq('firma_id', firma_id).select().single())
    },
    onSuccess: (neu) => {
      queryClient.setQueryData(['einstellungen'], neu)
      void queryClient.invalidateQueries({ queryKey: ['offerten'] })
      melden('Einstellungen gespeichert')
    },
  })
  const text = (k: 'firmenname' | 'strasse' | 'plz' | 'ort' | 'telefon' | 'email' | 'website' | 'mwst_nr' | 'iban' | 'einleitungstext' | 'schlusstext_offerte' | 'schlusstext_rechnung' | 'grussformel') => ({
    className: 'eingabe', value: w[k], onChange: (e: { target: { value: string } }) => setze({ [k]: e.target.value }),
  })
  const ganzeZahl = (k: 'zahlungsfrist_tage' | 'offerte_gueltig_tage') => ({
    className: 'eingabe', type: 'number', min: 0, max: 365, step: 1, required: true, inputMode: 'numeric' as const,
    value: Number.isNaN(w[k]) ? '' : w[k], onChange: (e: { target: { valueAsNumber: number } }) => setze({ [k]: e.target.valueAsNumber }),
  })
  const ibanFehler = w.iban.trim() && !ibanGueltig(w.iban) ? 'Das ist keine gültige Schweizer IBAN.' : null

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ibanFehler) speichern.mutate() }}>
      {!inhaber && <p className="mb-4 text-grau">Nur die Inhaberin oder der Inhaber des Firmenkontos kann diese Angaben ändern.</p>}
      <fieldset disabled={!inhaber} className="space-y-5">
        <Block titel="Firma">
          <div className="col-span-6 flex flex-wrap items-center gap-4">
            {w.logo
              ? <img src={w.logo} alt="Logo" className="h-20 max-w-56 rounded-lg border border-linie object-contain p-2" />
              : <span className="grid h-20 w-40 place-items-center rounded-lg border border-dashed border-linie text-grau">Kein Logo</span>}
            {inhaber && (
              <div className="flex gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-linie px-4 font-semibold hover:bg-violett-hell has-focus-visible:outline-2">
                  <ImageUp size={20} aria-hidden />Logo wählen
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={async (e) => {
                    const datei = e.target.files?.[0]
                    e.target.value = ''
                    if (!datei) return
                    try {
                      setze({ logo: await logoLesen(datei) })
                    } catch {
                      melden('Dieses Bild kann nicht verwendet werden. Bitte PNG oder JPG wählen.', 'fehler')
                    }
                  }} />
                </label>
                {w.logo && <IconKnopf icon={Trash2} label="Logo entfernen" onClick={() => setze({ logo: null })} />}
              </div>
            )}
          </div>
          <Feld className="col-span-6" label="Firmenname"><input {...text('firmenname')} required pattern=".*\S.*" /></Feld>
          <Feld className="col-span-6 md:col-span-3" label="Strasse, Nr."><input {...text('strasse')} /></Feld>
          <Feld className="col-span-2 md:col-span-1" label="PLZ"><input {...text('plz')} inputMode="numeric" /></Feld>
          <Feld className="col-span-4 md:col-span-2" label="Ort"><input {...text('ort')} /></Feld>
          <Feld className="col-span-6 md:col-span-2" label="Telefon"><input {...text('telefon')} type="tel" /></Feld>
          <Feld className="col-span-6 md:col-span-2" label="E-Mail"><input {...text('email')} type="email" /></Feld>
          <Feld className="col-span-6 md:col-span-2" label="Website"><input {...text('website')} /></Feld>
          <Feld className="col-span-6 md:col-span-3" label="MWST-Nr."><input {...text('mwst_nr')} placeholder="CHE-000.000.000 MWST" /></Feld>
          <Feld className="col-span-6 md:col-span-3" label="IBAN" fehler={ibanFehler}><input {...text('iban')} aria-invalid={!!ibanFehler} placeholder="CH00 0000 0000 0000 0000 0" /></Feld>
        </Block>
        <Block titel="MwSt und Fristen">
          <Feld className="col-span-6 sm:col-span-2" label="MwSt-Satz in %" hinweis="Gilt sofort für alle Entwürfe">
            <ZahlFeld wert={w.mwst_satz} onWert={(n) => setze({ mwst_satz: n ?? 0 })} />
          </Feld>
          <Feld className="col-span-6 sm:col-span-2" label="Offerte gültig (Tage)"><input {...ganzeZahl('offerte_gueltig_tage')} /></Feld>
          <Feld className="col-span-6 sm:col-span-2" label="Zahlungsfrist (Tage)"><input {...ganzeZahl('zahlungsfrist_tage')} /></Feld>
          <label className="col-span-6 flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-violett" checked={w.mwst_rundung_5rp} onChange={(e) => setze({ mwst_rundung_5rp: e.target.checked })} />
            MwSt auf 5 Rappen runden
          </label>
        </Block>
        <Block titel="Texte">
          <Feld className="col-span-6" label="Einleitungstext"><textarea {...text('einleitungstext')} rows={2} /></Feld>
          <Feld className="col-span-6" label="Schlusstext Offerte"><textarea {...text('schlusstext_offerte')} rows={2} /></Feld>
          <Feld className="col-span-6" label="Schlusstext Rechnung"><textarea {...text('schlusstext_rechnung')} rows={2} /></Feld>
          <Feld className="col-span-6" label="Grussformel"><input {...text('grussformel')} /></Feld>
        </Block>
      </fieldset>
      {speichern.error && <p role="alert" className="mt-4 text-rot">{fehlertext(speichern.error)}</p>}
      {inhaber && <Knopf type="submit" className="mt-5 w-full sm:w-auto" laedt={speichern.isPending}>Einstellungen speichern</Knopf>}
    </form>
  )
}

function Team({ inhaber, userId }: { inhaber: boolean; userId: string }) {
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const [email, setEmail] = useState('')
  const [entfernen, setEntfernen] = useState<Mitglied | null>(null)
  const team = useQuery({
    queryKey: ['team'],
    queryFn: async () => ({
      mitglieder: await ok<Mitglied[]>(supabase.from('mitglieder').select('*').order('erstellt_am')),
      einladungen: await ok<{ id: string; email: string }[]>(supabase.from('einladungen').select('id, email').order('email')),
    }),
  })
  const aktion = useMutation({
    mutationFn: (f: () => Promise<unknown>) => f(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team'] }),
    onError: (e) => melden(fehlertext(e, { '23505': 'Diese Person ist bereits eingeladen.' }), 'fehler'),
    onSettled: () => setEntfernen(null),
  })
  return (
    <section className="karte mt-8 p-4 sm:p-5">
      <h2 className="mb-2 text-lg font-semibold">Team</h2>
      <Abfrage q={team}>
        {({ mitglieder, einladungen }) => (
          <ul className="divide-y divide-linie">
            {mitglieder.map((m) => (
              <li key={m.user_id} className="flex min-h-13 items-center gap-3">
                <span className="min-w-0 flex-1 break-words">{m.email}</span>
                <span className="text-sm text-grau">{m.rolle === 'inhaber' ? 'Inhaber/in' : 'Mitarbeiter/in'}</span>
                {inhaber && m.user_id !== userId && <IconKnopf icon={Trash2} label={`${m.email} entfernen`} onClick={() => setEntfernen(m)} />}
              </li>
            ))}
            {einladungen.map((e) => (
              <li key={e.id} className="flex min-h-13 items-center gap-3">
                <span className="min-w-0 flex-1 break-words">{e.email}</span>
                <span className="text-sm text-grau">eingeladen</span>
                {inhaber && <IconKnopf icon={Trash2} label={`Einladung an ${e.email} zurückziehen`} onClick={() => aktion.mutate(() => ok(supabase.from('einladungen').delete().eq('id', e.id)))} />}
              </li>
            ))}
          </ul>
        )}
      </Abfrage>
      {inhaber && (
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault()
          aktion.mutate(() => ok(supabase.from('einladungen').insert({ email: email.trim().toLowerCase() })), { onSuccess: () => setEmail('') })
        }}>
          <Feld className="min-w-60 flex-1" label="Person einladen" hinweis="Es wird keine E-Mail verschickt. Die Person erstellt mit dieser Adresse ein Konto und kann dann beitreten.">
            <input type="email" required className="eingabe" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Feld>
          <Knopf type="submit" variante="sekundaer" icon={UserPlus} laedt={aktion.isPending}>Einladen</Knopf>
        </form>
      )}
      {entfernen && (
        <Bestaetigung titel="Person entfernen?" ja="Entfernen" gefahr laedt={aktion.isPending} onZu={() => setEntfernen(null)}
          onJa={() => aktion.mutate(() => ok(supabase.from('mitglieder').delete().eq('user_id', entfernen.user_id)))}>
          {entfernen.email} verliert den Zugriff auf alle Daten der Firma.
        </Bestaetigung>
      )}
    </section>
  )
}
