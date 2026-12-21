import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KundeDialog, kundePasst, Suchfeld } from '../komponenten/KundeDialog'
import { Seite } from '../komponenten/Layout'
import { Abfrage, Filter, Knopf, Leer } from '../komponenten/ui'
import { useKunden } from '../lib/api'
import { KUNDENTYPEN, type Kundentyp } from '../lib/typen'

export function Kunden() {
  const kunden = useKunden()
  const navigate = useNavigate()
  const [suche, setSuche] = useState('')
  const [typ, setTyp] = useState<Kundentyp | null>(null)
  const [neu, setNeu] = useState(false)

  return (
    <Seite titel="Kunden" aktionen={<Knopf icon={UserPlus} onClick={() => setNeu(true)}>Neuer Kunde</Knopf>}>
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <Suchfeld wert={suche} onWert={setSuche} label="Name, Ort, Telefon suchen" />
        <Filter label="Kundentyp" werte={KUNDENTYPEN} wert={typ} onWert={setTyp} />
      </div>
      <Abfrage q={kunden}>
        {(liste) => {
          const treffer = liste.filter((k) => (!typ || k.kundentyp === typ) && kundePasst(k, suche))
          if (!liste.length) return <Leer>Noch keine Kunden erfasst.</Leer>
          if (!treffer.length) return <Leer>Kein Kunde passt zu Suche und Filter.</Leer>
          return (
            <ul className="karte divide-y divide-linie overflow-hidden">
              {treffer.map((k) => (
                <li key={k.id}>
                  <Link to={`/kunden/${k.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3 hover:bg-violett-hell/60 md:grid-cols-[5rem_1fr_14rem_7rem]">
                    <span className="hidden text-grau md:block">{k.kundennr}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{k.name_firma}</span>
                      <span className="block truncate text-sm text-grau">
                        {k.kontaktperson || <span className="md:hidden">{k.kundennr}</span>}
                      </span>
                    </span>
                    <span className="hidden truncate text-grau md:block">{`${k.plz} ${k.ort}`.trim()}</span>
                    <span className="text-sm text-grau md:text-base">{k.kundentyp}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }}
      </Abfrage>
      {neu && <KundeDialog onZu={() => setNeu(false)} onGespeichert={(k) => navigate(`/kunden/${k.id}`)} />}
    </Seite>
  )
}
