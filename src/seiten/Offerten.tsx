import { FilePlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Suchfeld } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { OffertListe } from '../komponenten/OffertListe'
import { Abfrage, Filter, knopfKlasse, Leer } from '../komponenten/ui'
import { useOfferten } from '../lib/api'
import { OFFERT_STATUS, type OffertStatus } from '../lib/typen'

export function Offerten() {
  const offerten = useOfferten()
  const [suche, setSuche] = useState('')
  const [status, setStatus] = useState<OffertStatus | null>(null)
  const woerter = suche.toLowerCase().split(/\s+/)
  return (
    <Seite titel="Offerten" aktionen={<Link to="/offerten/neu" className={knopfKlasse()}><FilePlus size={20} aria-hidden />Neue Offerte</Link>}>
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <Suchfeld wert={suche} onWert={setSuche} label="Nummer, Kunde, Objekt suchen" />
        <Filter label="Status" werte={OFFERT_STATUS} wert={status} onWert={setStatus} />
      </div>
      <Abfrage q={offerten}>
        {(liste) => {
          const treffer = liste.filter((o) => {
            const text = `${o.offertnr} ${o.kunde_name} ${o.objekt}`.toLowerCase()
            return (!status || o.status === status) && woerter.every((w) => text.includes(w))
          })
          if (!liste.length) return <Leer>Noch keine Offerten erstellt.</Leer>
          return treffer.length ? <OffertListe offerten={treffer} /> : <Leer>Keine Offerte passt zu Suche und Filter.</Leer>
        }}
      </Abfrage>
    </Seite>
  )
}
