import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { KundenAuswahl } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { Abfrage, Feld, Knopf } from '../komponenten/ui'
import { ok, useKunden, useVorlagen } from '../lib/api'
import { fehlertext } from '../lib/fehler'
import { heute } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Kunde } from '../lib/typen'

export function OfferteNeu() {
  const [params] = useSearchParams()
  const kunden = useKunden()
  const vorlagen = useVorlagen()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [gewaehlt, setGewaehlt] = useState<Kunde | null>(null)
  const [auswahl, setAuswahl] = useState(false)
  const [objekt, setObjekt] = useState('')
  const [datum, setDatum] = useState(heute)
  const [vorlage, setVorlage] = useState<string | null>(null)
  const kunde = gewaehlt ?? kunden.data?.find((k) => k.id === params.get('kunde')) ?? null

  const erstellen = useMutation({
    mutationFn: () =>
      ok<string>(supabase.rpc('offerte_erstellen', { p_kunde: kunde!.id, p_objekt: objekt.trim(), p_datum: datum, p_vorlage: vorlage })),
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: ['offerten'] })
      navigate(`/offerten/${id}`, { replace: true })
    },
  })

  const option = 'flex min-h-16 flex-col justify-center rounded-xl border border-linie bg-white px-4 py-3 has-checked:border-violett has-checked:bg-violett-hell has-checked:ring-1 has-checked:ring-violett has-focus-visible:outline-2'
  return (
    <Seite titel="Neue Offerte" zurueck="/offerten">
      <form className="max-w-2xl space-y-6" onSubmit={(e) => { e.preventDefault(); erstellen.mutate() }}>
        <div>
          <span className="mb-1 block text-sm font-medium">Kunde</span>
          <button type="button" onClick={() => setAuswahl(true)} className="karte flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-violett-hell">
            <Users size={20} className="shrink-0 text-violett" aria-hidden />
            {kunde ? (
              <span className="min-w-0">
                <span className="block truncate font-medium">{kunde.name_firma}</span>
                <span className="block text-sm text-grau">{kunde.kundennr}, Preise für {kunde.kundentyp}</span>
              </span>
            ) : <span className="text-grau">Kunde wählen</span>}
          </button>
        </div>
        <Feld label="Objekt">
          <textarea className="eingabe" rows={2} placeholder="z.B. Berchtoldstrasse 49, 3012 Bern, EG – 2.5 Zimmerwohnung" value={objekt} onChange={(e) => setObjekt(e.target.value)} />
        </Feld>
        <Feld label="Datum" className="max-w-52">
          <input type="date" className="eingabe" required value={datum} onChange={(e) => setDatum(e.target.value)} />
        </Feld>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Vorlage</legend>
          <Abfrage q={vorlagen}>
            {(liste) => (
              <div className="grid gap-3 sm:grid-cols-2">
                {liste.map((v) => (
                  <label key={v.id} className={option}>
                    <input type="radio" name="vorlage" className="sr-only" checked={vorlage === v.id} onChange={() => setVorlage(v.id)} />
                    <span className="font-semibold">{v.name}</span>
                    <span className="text-sm text-grau">{v.raeume.join(', ')}</span>
                  </label>
                ))}
                <label className={option}>
                  <input type="radio" name="vorlage" className="sr-only" checked={vorlage === null} onChange={() => setVorlage(null)} />
                  <span className="font-semibold">Ohne Vorlage</span>
                  <span className="text-sm text-grau">Räume selbst zusammenstellen</span>
                </label>
              </div>
            )}
          </Abfrage>
        </fieldset>
        {erstellen.error && <p role="alert" className="text-rot">{fehlertext(erstellen.error)}</p>}
        <Knopf type="submit" className="w-full sm:w-auto" disabled={!kunde} laedt={erstellen.isPending}>Offerte erstellen</Knopf>
      </form>
      {auswahl && <KundenAuswahl onZu={() => setAuswahl(false)} onWahl={(k) => { setGewaehlt(k); setAuswahl(false) }} />}
    </Seite>
  )
}
