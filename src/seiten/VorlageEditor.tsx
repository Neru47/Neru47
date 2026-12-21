import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { KatalogAuswahl } from '../komponenten/KatalogAuswahl'
import { Seite } from '../komponenten/Layout'
import { RaeumeEditor, RaumName } from '../komponenten/RaeumeEditor'
import { Speicherstand } from '../komponenten/Speicherstand'
import { Abfrage, Bestaetigung, IconKnopf, useMeldung, ZahlFeld } from '../komponenten/ui'
import { auffrischen, ladeVersion, ladeVorlage, ok, speichereVorlage, useLeistungen, useVorlagen } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fehlertext } from '../lib/fehler'
import { useDokumentSpeicher } from '../lib/speicher'
import { supabase } from '../lib/supabase'
import type { Raum, Vorlage, VorlagePosition } from '../lib/typen'
import { vorlageNameFehler } from './Vorlagen'

export function VorlageEditor() {
  const id = useParams().id!
  const [stand, setStand] = useState(0)
  const vorlage = useQuery({ queryKey: ['vorlage', id], queryFn: () => ladeVorlage(id), staleTime: Infinity, gcTime: 0 })
  if (!vorlage.data) return <Seite titel="Vorlage" zurueck="/vorlagen"><Abfrage q={vorlage}>{() => null}</Abfrage></Seite>
  return (
    <Editor key={`${id}-${stand}`} vorlage={vorlage.data} onNeuLaden={async (verwerfen) => {
      const r = await vorlage.refetch()
      if (r.isSuccess) {
        verwerfen()
        setStand((n) => n + 1)
      }
      return r.isSuccess
    }} />
  )
}

function Editor({ vorlage, onNeuLaden }: { vorlage: Vorlage; onNeuLaden: (verwerfen: () => void) => Promise<boolean> }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const leistungen = useLeistungen()
  const vorlagen = useVorlagen()
  const [katalogFuer, setKatalogFuer] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'name' | 'loeschen' | null>(null)

  const { stand, status, fehler, speicher } = useDokumentSpeicher<{ name: string; raeume: Raum<VorlagePosition>[] }>({
    schluessel: `fiman:${session!.user.id}:vorlage:${vorlage.id}`,
    stand: { name: vorlage.name, raeume: vorlage.raeume },
    version: vorlage.version,
    bearbeitung: vorlage.bearbeitung,
    speichern: (s, marke) => speichereVorlage(vorlage.id, marke, s.name, s.raeume),
    ladeVersion: () => ladeVersion('vorlagen', vorlage.id),
    nachSpeichern: () => void auffrischen(queryClient, ['vorlagen']),
  })
  const setRaeume = (f: (alt: Raum<VorlagePosition>[]) => Raum<VorlagePosition>[]) =>
    speicher.aendern((s) => ({ ...s, raeume: f(s.raeume) }))

  const loeschen = useMutation({
    mutationFn: () => ok(supabase.from('vorlagen').delete().eq('id', vorlage.id)),
    onSuccess: () => {
      speicher.verwerfen()
      void queryClient.invalidateQueries({ queryKey: ['vorlagen'] })
      navigate('/vorlagen', { replace: true })
      melden('Vorlage gelöscht')
    },
    onError: (e) => melden(fehlertext(e), 'fehler'),
  })

  return (
    <Seite titel={stand.name} zurueck="/vorlagen" aktionen={
      <>
        <Speicherstand status={status} fehler={fehler} speicher={speicher} onNeuLaden={async () => {
          if (!(await onNeuLaden(speicher.verwerfen))) melden('Die andere Version konnte nicht geladen werden.', 'fehler')
        }} />
        <IconKnopf icon={Pencil} label="Vorlage umbenennen" onClick={() => setDialog('name')} />
        <IconKnopf icon={Trash2} label="Vorlage löschen" onClick={() => setDialog('loeschen')} />
      </>
    }>
      <p className="mb-5 max-w-prose text-grau">Neue Offerten übernehmen diese Räume und Standardmengen. Bestehende Offerten ändern sich nicht.</p>
      <Abfrage q={leistungen}>
        {(katalog) => {
          const nachId = new Map(katalog.map((l) => [l.id, l]))
          return (
            <RaeumeEditor
              raeume={stand.raeume} onRaeume={setRaeume} onHinzufuegen={setKatalogFuer}
              positionName={(p) => nachId.get(p.leistung_id)?.beschreibung ?? 'Position'}
              position={(p, { griff, aendern, loeschen: weg }) => {
                const l = nachId.get(p.leistung_id)
                return (
                  <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-2 sm:grid-cols-[auto_1fr_11rem_auto]" data-testid="position">
                    {griff}
                    <span>{l?.beschreibung ?? 'Gelöschte Leistung'}{l && !l.aktiv && <span className="text-sm text-grau"> (inaktiv)</span>}</span>
                    <label className="order-last col-start-2 flex items-center gap-2 sm:order-none sm:col-start-auto">
                      <span className="sr-only">Standardmenge</span>
                      {l?.einheit === 'pauschal' ? <span className="ml-auto text-grau">pauschal</span> : (
                        <>
                          <ZahlFeld wert={p.standardmenge} placeholder="Menge" className="max-w-28" onWert={(standardmenge) => aendern({ standardmenge })} />
                          <span className="w-10 text-grau">{l?.einheit}</span>
                        </>
                      )}
                    </label>
                    <IconKnopf icon={Trash2} label={`${l?.beschreibung ?? 'Position'} entfernen`} onClick={weg} />
                  </div>
                )
              }}
            />
          )
        }}
      </Abfrage>
      {katalogFuer && (
        <KatalogAuswahl
          raum={stand.raeume.find((r) => r.id === katalogFuer)?.name ?? ''} onZu={() => setKatalogFuer(null)}
          onWahl={(l) => setRaeume((alt) => alt.map((r) => r.id === katalogFuer
            ? { ...r, positionen: [...r.positionen, { id: crypto.randomUUID(), leistung_id: l.id, standardmenge: null }] } : r))}
        />
      )}
      {dialog === 'name' && (
        <RaumName titel="Vorlage umbenennen" knopf="Umbenennen" start={stand.name} onZu={() => setDialog(null)}
          pruefen={(n) => vorlageNameFehler(vorlagen.data ?? [], n, vorlage.id)} onName={(name) => speicher.aendern((s) => ({ ...s, name }))} />
      )}
      {dialog === 'loeschen' && (
        <Bestaetigung titel="Vorlage löschen?" ja="Löschen" gefahr laedt={loeschen.isPending} onJa={() => loeschen.mutate()} onZu={() => setDialog(null)}>
          {stand.name} wird endgültig gelöscht. Bestehende Offerten bleiben unverändert.
        </Bestaetigung>
      )}
    </Seite>
  )
}
