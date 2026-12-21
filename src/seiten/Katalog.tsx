import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Suchfeld } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { Abfrage, Dialog, Feld, Knopf, Leer, useMeldung, ZahlFeld } from '../komponenten/ui'
import { ok, useLeistungen } from '../lib/api'
import { fehlertext } from '../lib/fehler'
import { formatCHF } from '../lib/format'
import { supabase } from '../lib/supabase'
import { EINHEITEN, type Einheit, type Leistung } from '../lib/typen'

const SPALTEN = 'md:grid-cols-[4rem_1fr_5rem_6.5rem_6.5rem_6.5rem]'

export function Katalog() {
  const leistungen = useLeistungen()
  const [suche, setSuche] = useState('')
  const [inaktive, setInaktive] = useState(false)
  const [offen, setOffen] = useState<Leistung | 'neu' | null>(null)
  const woerter = suche.toLowerCase().split(/\s+/)

  return (
    <Seite titel="Leistungskatalog" aktionen={<Knopf icon={Plus} onClick={() => setOffen('neu')}>Neue Leistung</Knopf>}>
      <div className="mb-4 grid gap-2 md:grid-cols-[1fr_auto] md:items-center md:gap-4">
        <Suchfeld wert={suche} onWert={setSuche} label="Code oder Beschreibung suchen" />
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-violett" checked={inaktive} onChange={(e) => setInaktive(e.target.checked)} />
          Inaktive anzeigen
        </label>
      </div>
      <Abfrage q={leistungen}>
        {(liste) => {
          const treffer = liste.filter((l) => (inaktive || l.aktiv) && woerter.every((w) => `${l.code ?? ''} ${l.beschreibung}`.toLowerCase().includes(w)))
          return (
            <>
              {treffer.length ? (
                <div className="karte overflow-hidden">
                  <div aria-hidden className={`hidden gap-4 border-b border-linie px-4 py-2 text-sm text-grau md:grid ${SPALTEN}`}>
                    <span>Code</span><span>Beschreibung</span><span>Einheit</span>
                    <span className="text-right">Privat</span><span className="text-right">Firma</span><span className="text-right">Verwaltung</span>
                  </div>
                  <ul className="divide-y divide-linie">
                    {treffer.map((l) => (
                      <li key={l.id}>
                        <button type="button" onClick={() => setOffen(l)} className={`grid w-full grid-cols-3 gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-violett-hell/60 md:items-center ${SPALTEN} ${l.aktiv ? '' : 'text-grau'}`}>
                          <span className="hidden text-grau md:block">{l.code}</span>
                          <span className="col-span-3 font-medium md:col-span-1">
                            {l.beschreibung}{!l.aktiv && ' (inaktiv)'}
                            <span className="block text-sm font-normal text-grau md:hidden">{[l.code, l.einheit].filter(Boolean).join(', ')}</span>
                          </span>
                          <span className="hidden text-grau md:block">{l.einheit}</span>
                          {([['Privat', l.preis_privat], ['Firma', l.preis_firma], ['Verwaltung', l.preis_verwaltung]] as const).map(([n, p]) => (
                            <span key={n} className="md:text-right">
                              <span className="block text-xs text-grau md:sr-only">{n}</span>{formatCHF(p)}
                            </span>
                          ))}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <Leer>{liste.length ? 'Keine Leistung passt zur Suche.' : 'Noch keine Leistungen erfasst.'}</Leer>}
              {offen && <LeistungDialog leistung={offen === 'neu' ? undefined : offen} vorschlag={naechsterCode(liste)} onZu={() => setOffen(null)} />}
            </>
          )
        }}
      </Abfrage>
    </Seite>
  )
}

function naechsterCode(liste: Leistung[]) {
  const max = Math.max(0, ...liste.map((l) => Number(/^L-(\d+)$/.exec(l.code ?? '')?.[1] ?? 0)))
  return `L-${String(max + 1).padStart(2, '0')}`
}

function LeistungDialog({ leistung, vorschlag, onZu }: { leistung?: Leistung; vorschlag: string; onZu: () => void }) {
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const [w, setW] = useState<{
    code: string; beschreibung: string; einheit: Einheit; aktiv: boolean
    preis_privat: number | null; preis_firma: number | null; preis_verwaltung: number | null
  }>(() => leistung
    ? { ...leistung, code: leistung.code ?? '' }
    : { code: vorschlag, beschreibung: '', einheit: 'm²', aktiv: true, preis_privat: null, preis_firma: null, preis_verwaltung: null })

  const fertig = (text: string) => () => {
    void queryClient.invalidateQueries({ queryKey: ['leistungen'] })
    melden(text)
    onZu()
  }
  const speichern = useMutation({
    mutationFn: () => {
      const privat = w.preis_privat ?? 0
      const zeile = {
        code: w.code.trim() || null, beschreibung: w.beschreibung.trim(), einheit: w.einheit, aktiv: w.aktiv,
        preis_privat: privat, preis_firma: w.preis_firma ?? privat, preis_verwaltung: w.preis_verwaltung ?? privat,
      }
      return ok(leistung ? supabase.from('leistungen').update(zeile).eq('id', leistung.id) : supabase.from('leistungen').insert(zeile))
    },
    onSuccess: fertig('Leistung gespeichert'),
  })
  const loeschen = useMutation({
    mutationFn: () => ok(supabase.from('leistungen').delete().eq('id', leistung!.id)),
    onSuccess: fertig('Leistung gelöscht'),
  })
  const [frage, setFrage] = useState(false)
  const fehler = speichern.error
    ? fehlertext(speichern.error, { '23505': 'Diesen Code gibt es bereits.' })
    : loeschen.error && fehlertext(loeschen.error, { '23503': 'Die Leistung wird in einer Vorlage verwendet. Setze sie stattdessen auf inaktiv.' })

  const platzhalter = w.preis_privat === null ? undefined : formatCHF(w.preis_privat)
  return (
    <Dialog sperre titel={leistung ? 'Leistung bearbeiten' : 'Neue Leistung'} onZu={onZu} fuss={
      <>
        {leistung && (
          <Knopf variante={frage ? 'gefahr' : 'still'} icon={Trash2} laedt={loeschen.isPending} className={`mr-auto ${frage ? '' : 'text-rot!'}`}
            onClick={() => (frage ? loeschen.mutate() : setFrage(true))}>
            {frage ? 'Wirklich löschen' : 'Löschen'}
          </Knopf>
        )}
        <Knopf type="submit" form="leistung" laedt={speichern.isPending}>Speichern</Knopf>
      </>
    }>
      <form id="leistung" className="grid grid-cols-6 gap-4" onSubmit={(e) => { e.preventDefault(); speichern.mutate() }}>
        <Feld className="col-span-6" label="Beschreibung">
          <textarea className="eingabe" rows={2} required value={w.beschreibung} onChange={(e) => setW({ ...w, beschreibung: e.target.value })} />
        </Feld>
        <Feld className="col-span-3" label="Code"><input className="eingabe" value={w.code} onChange={(e) => setW({ ...w, code: e.target.value })} /></Feld>
        <Feld className="col-span-3" label="Einheit">
          <select className="eingabe" value={w.einheit} onChange={(e) => setW({ ...w, einheit: e.target.value as Einheit })}>
            {EINHEITEN.map((e) => <option key={e} value={e}>{e || 'keine'}</option>)}
          </select>
        </Feld>
        {([['preis_privat', 'Privat'], ['preis_firma', 'Firma'], ['preis_verwaltung', 'Verwaltung']] as const).map(([k, n]) => (
          <Feld key={k} className="col-span-2" label={n}>
            <ZahlFeld wert={w[k]} format={formatCHF} placeholder={k === 'preis_privat' ? '0.00' : platzhalter} required={k === 'preis_privat'} onWert={(n) => setW({ ...w, [k]: n })} />
          </Feld>
        ))}
        <p className="col-span-6 -mt-2 text-sm text-grau">Preise in CHF. Leere Felder übernehmen den Privatpreis.</p>
        <label className="col-span-6 flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-violett" checked={w.aktiv} onChange={(e) => setW({ ...w, aktiv: e.target.checked })} />
          Aktiv (in der Auswahl sichtbar)
        </label>
        {fehler && <p role="alert" className="col-span-6 text-rot">{fehler}</p>}
      </form>
    </Dialog>
  )
}
