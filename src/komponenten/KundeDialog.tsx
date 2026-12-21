import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { ok, useKunden } from '../lib/api'
import { fehlertext } from '../lib/fehler'
import { supabase } from '../lib/supabase'
import { KUNDENTYPEN, type Kunde, type Kundentyp } from '../lib/typen'
import { Abfrage, Dialog, Feld, Knopf } from './ui'

const LEER = {
  name_firma: '', kontaktperson: '', strasse: '', plz: '', ort: '', telefon: '', email: '',
  kundentyp: 'Privat' as Kundentyp, notizen: '',
}

export function KundeDialog({ kunde, onZu, onGespeichert }: {
  kunde?: Kunde; onZu: () => void; onGespeichert: (k: Kunde) => void
}) {
  const queryClient = useQueryClient()
  const [werte, setWerte] = useState(() => {
    if (!kunde) return LEER
    const { id: _, kundennr: __, ...rest } = kunde
    return Object.fromEntries(Object.keys(LEER).map((k) => [k, rest[k as keyof typeof rest]])) as typeof LEER
  })
  const speichern = useMutation({
    mutationFn: () =>
      ok<Kunde>(
        kunde
          ? supabase.from('kunden').update(werte).eq('id', kunde.id).select().single()
          : supabase.from('kunden').insert(werte).select().single(),
      ),
    onSuccess: (k) => {
      void queryClient.invalidateQueries({ queryKey: ['kunden'] })
      void queryClient.invalidateQueries({ queryKey: ['offerten'] })
      onGespeichert(k)
    },
  })
  const feld = (name: keyof typeof LEER) => ({
    className: 'eingabe',
    value: werte[name],
    onChange: (e: { target: { value: string } }) => setWerte({ ...werte, [name]: e.target.value }),
  })

  return (
    <Dialog sperre titel={kunde ? 'Kunde bearbeiten' : 'Neuer Kunde'} onZu={onZu} fuss={
      <>
        <Knopf variante="sekundaer" onClick={onZu}>Abbrechen</Knopf>
        <Knopf type="submit" form="kunde" laedt={speichern.isPending}>Speichern</Knopf>
      </>
    }>
      <form id="kunde" className="grid grid-cols-6 gap-4" onSubmit={(e) => { e.preventDefault(); speichern.mutate() }}>
        <fieldset className="col-span-6">
          <legend className="mb-1 text-sm font-medium">Kundentyp</legend>
          <div className="grid grid-cols-3 gap-2">
            {KUNDENTYPEN.map((t) => (
              <label key={t} className="grid min-h-11 place-items-center rounded-lg border border-linie font-medium has-checked:border-violett has-checked:bg-violett-hell has-checked:text-violett has-focus-visible:outline-2">
                <input type="radio" name="kundentyp" className="sr-only" checked={werte.kundentyp === t} onChange={() => setWerte({ ...werte, kundentyp: t })} />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
        <Feld className="col-span-6" label={werte.kundentyp === 'Privat' ? 'Name' : 'Firma'}>
          <input {...feld('name_firma')} required pattern=".*\S.*" />
        </Feld>
        <Feld className="col-span-6" label="Kontaktperson"><input {...feld('kontaktperson')} /></Feld>
        <Feld className="col-span-6" label="Strasse, Nr."><input {...feld('strasse')} /></Feld>
        <Feld className="col-span-2" label="PLZ"><input {...feld('plz')} inputMode="numeric" /></Feld>
        <Feld className="col-span-4" label="Ort"><input {...feld('ort')} /></Feld>
        <Feld className="col-span-6 sm:col-span-3" label="Telefon"><input {...feld('telefon')} type="tel" /></Feld>
        <Feld className="col-span-6 sm:col-span-3" label="E-Mail"><input {...feld('email')} type="email" /></Feld>
        <Feld className="col-span-6" label="Notizen"><textarea {...feld('notizen')} rows={3} /></Feld>
        {speichern.error && <p role="alert" className="col-span-6 text-rot">{fehlertext(speichern.error)}</p>}
      </form>
    </Dialog>
  )
}

export function kundePasst(k: Kunde, suche: string) {
  const text = `${k.kundennr} ${k.name_firma} ${k.kontaktperson} ${k.strasse} ${k.plz} ${k.ort} ${k.telefon} ${k.email}`.toLowerCase()
  return suche.toLowerCase().split(/\s+/).every((w) => text.includes(w))
}

export function Suchfeld({ wert, onWert, label }: { wert: string; onWert: (s: string) => void; label: string }) {
  return (
    <div className="relative">
      <Search size={20} aria-hidden className="absolute top-3 left-3 text-grau" />
      <input type="search" aria-label={label} placeholder={label} className="eingabe pl-10" value={wert} onChange={(e) => onWert(e.target.value)} />
    </div>
  )
}

export function KundenAuswahl({ onZu, onWahl }: { onZu: () => void; onWahl: (k: Kunde) => void }) {
  const kunden = useKunden()
  const [suche, setSuche] = useState('')
  const [neu, setNeu] = useState(false)
  if (neu) return <KundeDialog onZu={() => setNeu(false)} onGespeichert={onWahl} />
  return (
    <Dialog titel="Kunde wählen" onZu={onZu} fuss={<Knopf variante="sekundaer" icon={Plus} onClick={() => setNeu(true)}>Neuer Kunde</Knopf>}>
      <Suchfeld wert={suche} onWert={setSuche} label="Kunde suchen" />
      <Abfrage q={kunden}>
        {(liste) => {
          const treffer = liste.filter((k) => kundePasst(k, suche))
          return treffer.length ? (
            <ul className="mt-2 divide-y divide-linie">
              {treffer.map((k) => (
                <li key={k.id}>
                  <button type="button" onClick={() => onWahl(k)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-violett-hell">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{k.name_firma}</span>
                      <span className="block truncate text-sm text-grau">{[k.kundennr, `${k.plz} ${k.ort}`.trim()].filter(Boolean).join(', ')}</span>
                    </span>
                    <span className="text-sm text-grau">{k.kundentyp}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="py-8 text-center text-grau">Kein Kunde gefunden.</p>
        }}
      </Abfrage>
    </Dialog>
  )
}
