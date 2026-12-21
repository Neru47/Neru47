import {
  ArrowLeft, BookOpen, Ellipsis, FileText, LayoutDashboard, LayoutTemplate, LogOut, ReceiptText, Settings, Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'

const HAUPT = [
  { zu: '/', text: 'Dashboard', icon: LayoutDashboard },
  { zu: '/kunden', text: 'Kunden', icon: Users },
  { zu: '/offerten', text: 'Offerten', icon: FileText },
  { zu: '/rechnungen', text: 'Rechnungen', icon: ReceiptText },
]
export const VERWALTUNG = [
  { zu: '/katalog', text: 'Leistungskatalog', icon: BookOpen },
  { zu: '/vorlagen', text: 'Vorlagen', icon: LayoutTemplate },
  { zu: '/einstellungen', text: 'Einstellungen', icon: Settings },
]

export function Wortmarke({ hell }: { hell?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <img src="/icon.svg" alt="" className={`size-10 rounded-[10px] ${hell ? 'ring-1 ring-white/25' : ''}`} />
      <span className="text-lg font-bold">Fiman CRM</span>
    </span>
  )
}

export function Layout() {
  const { abmelden } = useAuth()
  const seitenlink = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium ${isActive ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`
  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-violett p-4 text-white lg:flex">
        <Wortmarke hell />
        <nav aria-label="Hauptnavigation" className="mt-8 flex flex-1 flex-col gap-1">
          {HAUPT.map(({ zu, text, icon: Icon }) => (
            <NavLink key={zu} to={zu} end={zu === '/'} className={seitenlink}><Icon size={20} aria-hidden />{text}</NavLink>
          ))}
          <div className="my-3 border-t border-white/20" />
          {VERWALTUNG.map(({ zu, text, icon: Icon }) => (
            <NavLink key={zu} to={zu} className={seitenlink}><Icon size={20} aria-hidden />{text}</NavLink>
          ))}
          <button type="button" onClick={abmelden} className={`mt-auto ${seitenlink({ isActive: false })}`}>
            <LogOut size={20} aria-hidden />Abmelden
          </button>
        </nav>
      </aside>

      <Outlet />

      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-linie bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...HAUPT, { zu: '/mehr', text: 'Mehr', icon: Ellipsis }].map(({ zu, text, icon: Icon }) => (
          <NavLink
            key={zu} to={zu} end={zu === '/'}
            className={({ isActive }) =>
              `flex h-16 flex-col items-center justify-center gap-1 border-t-3 text-xs font-medium ${isActive ? 'border-gold text-violett' : 'border-transparent text-grau'}`}
          >
            <Icon size={22} aria-hidden />{text}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function Seite({ titel, zurueck, aktionen, children }: {
  titel: ReactNode; zurueck?: string; aktionen?: ReactNode; children: ReactNode
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28 sm:px-6 lg:pt-8 lg:pb-12">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          {zurueck && (
            <Link to={zurueck} aria-label="Zurück" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg text-violett hover:bg-violett-hell">
              <ArrowLeft size={22} aria-hidden />
            </Link>
          )}
          <h1 className="min-w-0 text-2xl font-bold break-words">{titel}</h1>
        </div>
        {aktionen && <div className="flex flex-wrap items-center gap-2">{aktionen}</div>}
      </header>
      {children}
    </main>
  )
}
