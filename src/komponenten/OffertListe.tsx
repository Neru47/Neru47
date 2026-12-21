import { Link } from 'react-router-dom'
import { formatCHF, formatDatum } from '../lib/format'
import type { OffertZeile } from '../lib/typen'
import { StatusMarke } from './ui'

export function OffertListe({ offerten, ohneKunde }: { offerten: OffertZeile[]; ohneKunde?: boolean }) {
  return (
    <ul className="karte divide-y divide-linie overflow-hidden">
      {offerten.map((o) => (
        <li key={o.id}>
          <Link to={`/offerten/${o.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-violett-hell/60 md:grid-cols-[7.5rem_1fr_6.5rem_7rem_8rem]">
            <span className="order-3 text-sm text-grau md:order-none md:text-base">{o.offertnr}</span>
            <span className="order-1 min-w-0 md:order-none">
              {!ohneKunde && <span className="block truncate font-medium">{o.kunde_name}</span>}
              <span className={`block truncate ${ohneKunde ? 'font-medium' : 'text-sm text-grau'}`}>{o.objekt || 'Ohne Objekt'}</span>
            </span>
            <span className="hidden text-grau md:block">{formatDatum(o.datum)}</span>
            <span className="order-4 text-right md:order-none md:text-left"><StatusMarke status={o.status} /></span>
            <span className="order-2 text-right font-semibold md:order-none">{formatCHF(o.total)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
