import { ChevronRight, FilePlus, LogOut, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Seite, VERWALTUNG } from '../komponenten/Layout'
import { OffertListe } from '../komponenten/OffertListe'
import { Abfrage, knopfKlasse, Leer } from '../komponenten/ui'
import { useOfferten } from '../lib/api'
import { useAuth } from '../lib/auth'

export function Dashboard() {
  const offerten = useOfferten()
  return (
    <Seite titel="Dashboard">
      <div className="mb-8 grid grid-cols-2 gap-3 sm:flex">
        <Link to="/offerten/neu" className={knopfKlasse()}><FilePlus size={20} aria-hidden />Neue Offerte</Link>
        <Link to="/kunden" className={knopfKlasse('sekundaer')}><Users size={20} aria-hidden />Kunden</Link>
      </div>
      <h2 className="mb-3 text-lg font-semibold">Zuletzt bearbeitete Offerten</h2>
      <Abfrage q={offerten}>
        {(liste) => liste.length
          ? <OffertListe offerten={[...liste].sort((a, b) => b.geaendert_am.localeCompare(a.geaendert_am)).slice(0, 8)} />
          : <Leer>Noch keine Offerten. Erstelle die erste mit einer Vorlage nach Zimmerzahl.</Leer>}
      </Abfrage>
    </Seite>
  )
}

export function Rechnungen() {
  return (
    <Seite titel="Rechnungen">
      <Leer>Rechnungen, PDF-Export und Swiss QR folgen im nächsten Ausbauschritt.</Leer>
    </Seite>
  )
}

export function Mehr() {
  const { abmelden, session } = useAuth()
  const zeile = 'flex min-h-14 w-full items-center gap-3 px-4 font-medium hover:bg-violett-hell'
  return (
    <Seite titel="Mehr">
      <ul className="karte divide-y divide-linie overflow-hidden">
        {VERWALTUNG.map(({ zu, text, icon: Icon }) => (
          <li key={zu}>
            <Link to={zu} className={zeile}>
              <Icon size={20} className="text-violett" aria-hidden />{text}<ChevronRight size={20} className="ml-auto text-grau" aria-hidden />
            </Link>
          </li>
        ))}
        <li><button type="button" className={zeile} onClick={abmelden}><LogOut size={20} className="text-violett" aria-hidden />Abmelden</button></li>
      </ul>
      <p className="mt-4 text-sm text-grau">Angemeldet als {session?.user.email}</p>
    </Seite>
  )
}
