import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { KatalogAuswahl } from '../komponenten/KatalogAuswahl'
import { KundenAuswahl } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { RaeumeEditor } from '../komponenten/RaeumeEditor'
import { Speicherstand } from '../komponenten/Speicherstand'
import { Abfrage, Bestaetigung, Feld, IconKnopf, Knopf, useMeldung, ZahlFeld } from '../komponenten/ui'
import { auffrischen, ladeOfferte, ladeVersion, ok, speichereOfferte, useEinstellungen, useKunde, useLeistungen } from '../lib/api'
import { useAuth } from '../lib/auth'
import { positionAusLeistung, preiseAnpassen, summe, totale, zeilenTotal } from '../lib/berechnung'
import { fehlertext } from '../lib/fehler'
import { formatCHF, formatMenge, plusTage } from '../lib/format'
import { useDokumentSpeicher } from '../lib/speicher'
import { supabase } from '../lib/supabase'
import {
  EINHEITEN, OFFERT_STATUS, type Einheit, type Kunde, type Offerte, type OffertKopf, type OffertStatus,
  type Position, type PositionsTyp, type Raum,
} from '../lib/typen'

export function OfferteEditor() {
  const id = useParams().id!
  const [stand, setStand] = useState(0)
  const offerte = useQuery({
    queryKey: ['offerte', id],
    queryFn: () => ladeOfferte(id),
    // Der Editor hält den Stand selbst; beim erneuten Öffnen wird immer frisch geladen.
    staleTime: Infinity,
    gcTime: 0,
  })
  if (!offerte.data) return <Seite titel="Offerte" zurueck="/offerten"><Abfrage q={offerte}>{() => null}</Abfrage></Seite>
  return (
    <Editor key={`${id}-${stand}`} offerte={offerte.data} onNeuLaden={async (verwerfen) => {
      const r = await offerte.refetch()
      if (r.isSuccess) {
        verwerfen()
        setStand((n) => n + 1)
      }
      return r.isSuccess
    }} />
  )
}

interface Stand {
  kopf: OffertKopf
  raeume: Raum<Position>[]
}

function Editor({ offerte, onNeuLaden }: { offerte: Offerte; onNeuLaden: (verwerfen: () => void) => Promise<boolean> }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const einstellungen = useEinstellungen()
  const leistungen = useLeistungen()

  const { stand, status, fehler, speicher } = useDokumentSpeicher<Stand>({
    schluessel: `fiman:${session!.user.id}:offerte:${offerte.id}`,
    stand: { kopf: offerte.kopf, raeume: offerte.raeume },
    version: offerte.version,
    bearbeitung: offerte.bearbeitung,
    speichern: (s, marke) => speichereOfferte(offerte.id, marke, s.kopf, s.raeume),
    ladeVersion: () => ladeVersion('offerten', offerte.id),
    nachSpeichern: () => void auffrischen(queryClient, ['offerten']),
  })
  const { kopf, raeume } = stand
  const kunde = useKunde(kopf.kunde_id)
  const setKopf = (teil: Partial<OffertKopf>) => speicher.aendern((s) => ({ ...s, kopf: { ...s.kopf, ...teil } }))
  const setRaeume = (f: (alt: Raum<Position>[]) => Raum<Position>[]) => speicher.aendern((s) => ({ ...s, raeume: f(s.raeume) }))

  const [katalogFuer, setKatalogFuer] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'kunde' | 'loeschen' | null>(null)
  const [neuerKunde, setNeuerKunde] = useState<Kunde | null>(null)

  const t = useMemo(
    () => totale(raeume.flatMap((r) => r.positionen), offerte.mwst_satz, offerte.mwst_rundung_5rp),
    [raeume, offerte.mwst_satz, offerte.mwst_rundung_5rp],
  )
  const ohneMenge = raeume.flatMap((r) => r.positionen).filter((p) => p.typ === 'normal' && p.menge === null).length

  const duplizieren = useMutation({
    mutationFn: async () => {
      if (!(await speicher.jetzt())) throw new Error('Die letzten Änderungen sind noch nicht gespeichert')
      return ok<string>(supabase.rpc('offerte_duplizieren', { p_id: offerte.id }))
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: ['offerten'] })
      navigate(`/offerten/${id}`)
      melden('Offerte dupliziert')
    },
    onError: (e) => melden(fehlertext(e), 'fehler'),
  })
  const loeschen = useMutation({
    mutationFn: () => ok(supabase.from('offerten').delete().eq('id', offerte.id)),
    onSuccess: () => {
      speicher.verwerfen()
      void queryClient.invalidateQueries({ queryKey: ['offerten'] })
      navigate('/offerten', { replace: true })
      melden('Offerte gelöscht')
    },
    onError: (e) => melden(fehlertext(e), 'fehler'),
  })

  const hinzufuegen = (raumId: string, p: Position) =>
    setRaeume((alt) => alt.map((r) => (r.id === raumId ? { ...r, positionen: [...r.positionen, p] } : r)))

  const kundeWaehlen = (k: Kunde) => {
    setDialog(null)
    if (k.id === kopf.kunde_id) return
    const hatKatalogpreise = raeume.some((r) => r.positionen.some((p) => p.leistung_id))
    if (kunde.data && k.kundentyp !== kunde.data.kundentyp && hatKatalogpreise) setNeuerKunde(k)
    else setKopf({ kunde_id: k.id })
  }

  return (
    <Seite titel={`Offerte ${offerte.offertnr}`} zurueck="/offerten" aktionen={
      <>
        <Speicherstand status={status} fehler={fehler} speicher={speicher} onNeuLaden={async () => {
          if (!(await onNeuLaden(speicher.verwerfen))) melden('Die andere Version konnte nicht geladen werden.', 'fehler')
        }} />
        <Knopf variante="sekundaer" icon={Copy} laedt={duplizieren.isPending} onClick={() => duplizieren.mutate()}>Duplizieren</Knopf>
        <IconKnopf icon={Trash2} label="Offerte löschen" onClick={() => setDialog('loeschen')} />
      </>
    }>
      <section aria-label="Angaben zur Offerte" className="karte mb-6 grid grid-cols-2 gap-4 p-4 lg:grid-cols-4">
        <div className="col-span-2">
          <span className="mb-1 block text-sm font-medium">Kunde</span>
          <button type="button" onClick={() => setDialog('kunde')} className="eingabe flex items-center justify-between gap-2 text-left hover:bg-violett-hell">
            <span className="truncate">{kunde.data?.name_firma ?? '…'}</span>
            <span className="shrink-0 text-sm text-grau">{kunde.data?.kundentyp}</span>
          </button>
        </div>
        <Feld label="Datum">
          <input type="date" className="eingabe" value={kopf.datum} onChange={(e) => {
            const datum = e.target.value
            if (!datum) return
            const tage = einstellungen.data?.offerte_gueltig_tage
            setKopf(tage === undefined ? { datum } : { datum, gueltig_bis: plusTage(datum, tage) })
          }} />
        </Feld>
        <Feld label="Gültig bis">
          <input type="date" className="eingabe" value={kopf.gueltig_bis} onChange={(e) => e.target.value && setKopf({ gueltig_bis: e.target.value })} />
        </Feld>
        <Feld label="Objekt" className="col-span-2 lg:col-span-3">
          <textarea className="eingabe" rows={1} placeholder="Adresse, Stockwerk, Wohnung" value={kopf.objekt} onChange={(e) => setKopf({ objekt: e.target.value })} />
        </Feld>
        <Feld label="Status" className="col-span-2 lg:col-span-1">
          <select className="eingabe" value={kopf.status} onChange={(e) => setKopf({ status: e.target.value as OffertStatus })}>
            {OFFERT_STATUS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Feld>
      </section>

      <RaeumeEditor
        raeume={raeume} onRaeume={setRaeume} positionName={(p) => p.beschreibung}
        info={(r) => formatCHF(summe(r.positionen))}
        titelzeile={<Titelzeile />}
        onHinzufuegen={setKatalogFuer}
        position={(p, w) => <PositionZeile p={p} {...w} />}
      />

      <section aria-label="Total" className="sticky bottom-16 z-10 -mx-4 mt-6 border-t border-linie bg-white px-4 py-3 sm:mx-0 sm:rounded-xl sm:border lg:static lg:ml-auto lg:w-96 lg:p-5">
        <dl className="grid grid-cols-[auto_1fr_auto_auto] gap-x-2 gap-y-1 lg:grid-cols-[1fr_auto] lg:gap-x-0">
          <dt className="text-sm text-grau lg:text-base">Netto<span className="hidden lg:inline">betrag</span></dt>
          <dd className="text-sm lg:text-right lg:text-base" data-testid="netto">{formatCHF(t.netto)}</dd>
          <dt className="text-sm text-grau lg:text-base">MwSt {formatMenge(offerte.mwst_satz)} %</dt>
          <dd className="text-right text-sm lg:text-base" data-testid="mwst">{formatCHF(t.mwst)}</dd>
          <dt className="col-span-2 -mr-2 border-t-2 border-gold pt-1 text-lg font-bold lg:col-span-1 lg:mr-0">Total CHF</dt>
          <dd className="col-span-2 border-t-2 border-gold pt-1 text-right text-lg font-bold lg:col-span-1" data-testid="total">{formatCHF(t.total)}</dd>
        </dl>
        {ohneMenge > 0 && <p className="mt-1 text-sm text-gold-dunkel">{ohneMenge === 1 ? '1 Position' : `${ohneMenge} Positionen`} ohne Menge</p>}
      </section>

      {katalogFuer && (
        <KatalogAuswahl
          raum={raeume.find((r) => r.id === katalogFuer)?.name ?? ''} kundentyp={kunde.data?.kundentyp ?? 'Privat'}
          onZu={() => setKatalogFuer(null)}
          onWahl={(l) => hinzufuegen(katalogFuer, positionAusLeistung(l, kunde.data?.kundentyp ?? 'Privat'))}
          onFrei={() => {
            const id = crypto.randomUUID()
            hinzufuegen(katalogFuer, { id, leistung_id: null, beschreibung: '', menge: null, einheit: '', preis: null, typ: 'normal' })
            setKatalogFuer(null)
            setTimeout(() => document.getElementById(`text-${id}`)?.focus(), 50)
          }}
        />
      )}
      {dialog === 'kunde' && <KundenAuswahl onZu={() => setDialog(null)} onWahl={kundeWaehlen} />}
      {neuerKunde && (
        <Bestaetigung
          titel="Preise anpassen?" ja="Preise anpassen" nein="Preise behalten" onZu={() => setNeuerKunde(null)}
          onNein={() => { setKopf({ kunde_id: neuerKunde.id }); setNeuerKunde(null) }}
          onJa={() => {
            speicher.aendern((s) => ({
              kopf: { ...s.kopf, kunde_id: neuerKunde.id },
              raeume: preiseAnpassen(s.raeume, leistungen.data ?? [], neuerKunde.kundentyp),
            }))
            setNeuerKunde(null)
          }}
        >
          {neuerKunde.name_firma} hat den Kundentyp {neuerKunde.kundentyp}. Beim Anpassen werden alle Katalogpreise neu gesetzt, auch von Hand geänderte.
        </Bestaetigung>
      )}
      {dialog === 'loeschen' && (
        <Bestaetigung titel="Offerte löschen?" ja="Löschen" gefahr laedt={loeschen.isPending} onJa={() => loeschen.mutate()} onZu={() => setDialog(null)}>
          {offerte.offertnr} wird mit allen Positionen endgültig gelöscht.
        </Bestaetigung>
      )}
    </Seite>
  )
}

function Titelzeile() {
  return (
    <div aria-hidden className="position-titel border-b border-linie text-sm text-grau">
      <span style={{ gridArea: 'text' }} className="pl-3">Beschreibung</span>
      <span style={{ gridArea: 'menge' }} className="pr-3 text-right">Menge</span>
      <span style={{ gridArea: 'einheit' }} className="pl-3">Einheit</span>
      <span style={{ gridArea: 'preis' }} className="pr-3 text-right">Preis</span>
      <span style={{ gridArea: 'typ' }} className="pl-3">Berechnung</span>
      <span style={{ gridArea: 'total' }} className="text-right">CHF</span>
    </div>
  )
}

function PositionZeile({ p, griff, aendern, loeschen }: {
  p: Position; griff: ReactNode; aendern: (teil: Partial<Position>) => void; loeschen: () => void
}) {
  const name = p.beschreibung || 'Position'
  return (
    <div className="position" data-testid="position">
      <span className="[grid-area:griff]">{griff}</span>
      <IconKnopf icon={Trash2} label={`${name} entfernen`} onClick={loeschen} className="[grid-area:weg]" />
      <textarea
        id={`text-${p.id}`} style={{ gridArea: 'text' }} aria-label="Beschreibung" placeholder="Beschreibung" rows={2}
        className="eingabe lg:text-[0.95rem]" value={p.beschreibung} onChange={(e) => aendern({ beschreibung: e.target.value })}
      />
      <label style={{ gridArea: 'menge' }}>
        <span className="feldname mb-1 block text-sm text-grau">Menge</span>
        <ZahlFeld
          wert={p.typ === 'normal' ? p.menge : null} onWert={(menge) => aendern({ menge })} disabled={p.typ !== 'normal'}
          className={p.typ === 'normal' && p.menge === null ? 'border-gold! bg-gold-hell/50!' : ''}
        />
      </label>
      <label style={{ gridArea: 'einheit' }}>
        <span className="feldname mb-1 block text-sm text-grau">Einheit</span>
        <select className="eingabe" value={p.einheit} onChange={(e) => aendern({ einheit: e.target.value as Einheit })}>
          {EINHEITEN.map((e) => <option key={e} value={e}>{e || '–'}</option>)}
        </select>
      </label>
      <label style={{ gridArea: 'preis' }}>
        <span className="feldname mb-1 block text-sm text-grau">Preis</span>
        <ZahlFeld wert={p.typ === 'nach_aufwand' ? null : p.preis} format={formatCHF} onWert={(preis) => aendern({ preis })} disabled={p.typ === 'nach_aufwand'} />
      </label>
      <label style={{ gridArea: 'typ' }}>
        <span className="sr-only">Berechnung</span>
        <select className="eingabe" value={p.typ} onChange={(e) => aendern({ typ: e.target.value as PositionsTyp })}>
          <option value="normal">Menge × Preis</option>
          <option value="pauschal">Pauschal</option>
          <option value="nach_aufwand">Nach Aufwand</option>
        </select>
      </label>
      <output style={{ gridArea: 'total' }} className="self-center text-right font-semibold min-[72rem]:self-start min-[72rem]:pt-2.5" aria-label="Total der Position">
        {p.typ === 'nach_aufwand' ? <span className="font-normal text-grau">nach Aufwand</span> : formatCHF(zeilenTotal(p))}
      </output>
    </div>
  )
}
