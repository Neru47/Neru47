import { Navigate, Route, Routes } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Layout } from './komponenten/Layout'
import { Fehlerkarte, Knopf, Laden } from './komponenten/ui'
import { useMitglied } from './lib/api'
import { useAuth } from './lib/auth'
import { konfiguriert } from './lib/supabase'
import { Anmelden, FirmaEinrichten, NichtKonfiguriert, PasswortSetzen } from './seiten/Anmelden'
import { Dashboard, Mehr, Rechnungen } from './seiten/Dashboard'
import { Einstellungen } from './seiten/Einstellungen'
import { Katalog } from './seiten/Katalog'
import { KundeDetail } from './seiten/KundeDetail'
import { Kunden } from './seiten/Kunden'
import { OfferteEditor } from './seiten/OfferteEditor'
import { OfferteNeu } from './seiten/OfferteNeu'
import { Offerten } from './seiten/Offerten'
import { VorlageEditor } from './seiten/VorlageEditor'
import { Vorlagen } from './seiten/Vorlagen'

export function App() {
  return (
    <>
      {konfiguriert ? <Inhalt /> : <NichtKonfiguriert />}
      <NeueVersion />
    </>
  )
}

function Inhalt() {
  const { session, passwortNeu } = useAuth()
  const mitglied = useMitglied(session?.user.id)

  if (session === undefined) return <Laden />
  if (session === null) return <Anmelden />
  if (passwortNeu) return <PasswortSetzen />
  if (mitglied.data === undefined) {
    return mitglied.error
      ? <div className="p-4"><Fehlerkarte fehler={mitglied.error} onNochmal={() => void mitglied.refetch()} /></div>
      : <Laden />
  }
  if (mitglied.data === null) return <FirmaEinrichten />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="kunden" element={<Kunden />} />
        <Route path="kunden/:id" element={<KundeDetail />} />
        <Route path="offerten" element={<Offerten />} />
        <Route path="offerten/neu" element={<OfferteNeu />} />
        <Route path="offerten/:id" element={<OfferteEditor />} />
        <Route path="rechnungen" element={<Rechnungen />} />
        <Route path="mehr" element={<Mehr />} />
        <Route path="katalog" element={<Katalog />} />
        <Route path="vorlagen" element={<Vorlagen />} />
        <Route path="vorlagen/:id" element={<VorlageEditor />} />
        <Route path="einstellungen" element={<Einstellungen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function NeueVersion() {
  const { needRefresh: [neu, setNeu], updateServiceWorker } = useRegisterSW()
  if (!neu) return null
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl bg-tinte p-3 pl-4 text-white shadow-lg lg:bottom-6">
      Neue Version verfügbar
      <span className="flex gap-2">
        <button type="button" className="min-h-11 px-3" onClick={() => setNeu(false)}>Später</button>
        <Knopf className="bg-gold! text-tinte!" onClick={() => void updateServiceWorker(true)}>Aktualisieren</Knopf>
      </span>
    </div>
  )
}
