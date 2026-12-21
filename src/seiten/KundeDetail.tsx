import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FilePlus, Mail, MapPin, Pencil, Phone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { KundeDialog } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { OffertListe } from '../komponenten/OffertListe'
import { Abfrage, Bestaetigung, Knopf, knopfKlasse, Leer, StatusMarke, useMeldung } from '../komponenten/ui'
import { ok, useKunde, useOfferten, useRechnungen } from '../lib/api'
import { fehlertext } from '../lib/fehler'
import { formatCHF, formatDatum } from '../lib/format'
import { supabase } from '../lib/supabase'

export function KundeDetail() {
  const id = useParams().id!
  const kunde = useKunde(id)
  const offerten = useOfferten(id)
  const rechnungen = useRechnungen(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const melden = useMeldung()
  const [dialog, setDialog] = useState<'bearbeiten' | 'loeschen' | null>(null)

  const loeschen = useMutation({
    mutationFn: () => ok(supabase.from('kunden').delete().eq('id', id)),
    onSuccess: () => {
      navigate('/kunden', { replace: true })
      void queryClient.invalidateQueries({ queryKey: ['kunden'], exact: true })
      melden('Kunde gelöscht')
    },
    onError: (e) => {
      setDialog(null)
      melden(fehlertext(e, { '23503': 'Der Kunde hat Offerten oder Rechnungen und kann nicht gelöscht werden.' }), 'fehler')
    },
  })

  const kontakt = 'flex min-h-11 items-center gap-3 text-violett hover:underline'
  return (
    <Seite titel={kunde.data?.name_firma ?? 'Kunde'} zurueck="/kunden" aktionen={kunde.data && (
      <>
        <Knopf variante="sekundaer" icon={Pencil} onClick={() => setDialog('bearbeiten')}>Bearbeiten</Knopf>
        <Link to={`/offerten/neu?kunde=${id}`} className={knopfKlasse()}><FilePlus size={20} aria-hidden />Neue Offerte</Link>
      </>
    )}>
      <Abfrage q={kunde}>
        {(k) => {
          const adresse = [k.strasse, `${k.plz} ${k.ort}`.trim()].filter(Boolean).join(', ')
          return (
            <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:items-start">
              <section className="karte p-4" aria-label="Kontaktdaten">
                <p className="text-sm text-grau">{k.kundennr}, {k.kundentyp}</p>
                {k.kontaktperson && <p className="mt-1 font-medium">{k.kontaktperson}</p>}
                <div className="mt-2">
                  {adresse && <a className={kontakt} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresse)}`}><MapPin size={20} className="shrink-0" aria-hidden />{adresse}</a>}
                  {k.telefon && <a className={kontakt} href={`tel:${k.telefon.replace(/[^\d+]/g, '')}`}><Phone size={20} className="shrink-0" aria-hidden />{k.telefon}</a>}
                  {k.email && <a className={`${kontakt} break-all`} href={`mailto:${k.email}`}><Mail size={20} className="shrink-0" aria-hidden />{k.email}</a>}
                </div>
                {k.notizen && <p className="mt-3 border-t border-linie pt-3 whitespace-pre-wrap">{k.notizen}</p>}
                <Knopf variante="still" icon={Trash2} className="mt-3 px-0! text-rot!" onClick={() => setDialog('loeschen')}>Kunde löschen</Knopf>
              </section>
              <div className="min-w-0 space-y-6">
                <section>
                  <h2 className="mb-3 text-lg font-semibold">Offerten</h2>
                  <Abfrage q={offerten}>
                    {(l) => l.length ? <OffertListe offerten={l} ohneKunde /> : <Leer>Noch keine Offerten für diesen Kunden.</Leer>}
                  </Abfrage>
                </section>
                <section>
                  <h2 className="mb-3 text-lg font-semibold">Rechnungen</h2>
                  <Abfrage q={rechnungen}>
                    {(l) => l.length ? (
                      <ul className="karte divide-y divide-linie">
                        {l.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                            <span>{r.rechnungsnr} <span className="text-grau">{formatDatum(r.datum)}</span></span>
                            <StatusMarke status={r.status} />
                            <span className="font-semibold">{formatCHF(r.total)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <Leer>Noch keine Rechnungen für diesen Kunden.</Leer>}
                  </Abfrage>
                </section>
              </div>
              {dialog === 'bearbeiten' && (
                <KundeDialog kunde={k} onZu={() => setDialog(null)} onGespeichert={() => { setDialog(null); melden('Kunde gespeichert') }} />
              )}
              {dialog === 'loeschen' && (
                <Bestaetigung titel="Kunde löschen?" ja="Löschen" gefahr laedt={loeschen.isPending} onJa={() => loeschen.mutate()} onZu={() => setDialog(null)}>
                  {k.name_firma} wird endgültig gelöscht.
                </Bestaetigung>
              )}
            </div>
          )
        }}
      </Abfrage>
    </Seite>
  )
}
