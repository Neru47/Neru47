import { Check, PencilLine, Plus } from 'lucide-react'
import { useState } from 'react'
import { useLeistungen } from '../lib/api'
import { preisFuer } from '../lib/berechnung'
import { formatCHF } from '../lib/format'
import type { Kundentyp, Leistung } from '../lib/typen'
import { Suchfeld } from './KundeDialog'
import { Abfrage, Dialog, Knopf } from './ui'

/** Leistungen antippen fügt sie hinzu; der Dialog bleibt für weitere offen. */
export function KatalogAuswahl({ raum, kundentyp, onWahl, onFrei, onZu }: {
  raum: string; kundentyp?: Kundentyp; onWahl: (l: Leistung) => void; onFrei?: () => void; onZu: () => void
}) {
  const leistungen = useLeistungen()
  const [suche, setSuche] = useState('')
  const [anzahl, setAnzahl] = useState<Record<string, number>>({})
  const woerter = suche.toLowerCase().split(/\s+/)
  return (
    <Dialog titel={`Position für ${raum}`} onZu={onZu} fuss={
      <>
        {onFrei && <Knopf variante="sekundaer" icon={PencilLine} onClick={onFrei}>Freie Position</Knopf>}
        <Knopf onClick={onZu}>Fertig</Knopf>
      </>
    }>
      <Suchfeld wert={suche} onWert={setSuche} label="Leistung suchen" />
      <Abfrage q={leistungen}>
        {(liste) => {
          const treffer = liste.filter((l) => l.aktiv && woerter.every((w) => `${l.code ?? ''} ${l.beschreibung}`.toLowerCase().includes(w)))
          return treffer.length ? (
            <ul className="mt-2 divide-y divide-linie">
              {treffer.map((l) => {
                const n = anzahl[l.id] ?? 0
                return (
                  <li key={l.id}>
                    <button
                      type="button" onClick={() => { onWahl(l); setAnzahl({ ...anzahl, [l.id]: n + 1 }) }}
                      className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-violett-hell"
                    >
                      <span className="flex-1">{l.beschreibung}</span>
                      <span className="text-right text-sm whitespace-nowrap text-grau">
                        {kundentyp && <span className="block">{formatCHF(preisFuer(l, kundentyp))}</span>}
                        {l.einheit && <span className="block">{kundentyp && l.einheit !== 'pauschal' ? `pro ${l.einheit}` : l.einheit}</span>}
                      </span>
                      <span className={`flex w-8 items-center justify-end ${n ? 'font-semibold text-gruen' : 'text-violett'}`}>
                        {n ? <>{n > 1 && `${n}×`}<Check size={20} aria-label="hinzugefügt" /></> : <Plus size={20} aria-hidden />}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="py-8 text-center text-grau">Keine Leistung gefunden.</p>
        }}
      </Abfrage>
    </Dialog>
  )
}
