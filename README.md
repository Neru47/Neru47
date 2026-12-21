# Fiman CRM

Web-App für einen Schweizer Maler- und Gipserbetrieb: Kunden, Leistungskatalog, Vorlagen und Offerten nach Raum.
Responsive, als PWA installierbar, Backend mit Supabase.

## Stand

| Fertig | Folgt |
| --- | --- |
| Datenmodell mit RLS, Login, Firma einrichten, Team-Einladungen | Offerte in Rechnung umwandeln, Rechnungseditor |
| Kunden, Leistungskatalog, Vorlagen | PDF für Offerte und Rechnung, Swiss QR-Rechnung |
| Offerten-Editor, Duplizieren, Live-Berechnung | Dashboard mit Kennzahlen und Umsatz |
| Einstellungen inkl. Logo | |

## Einrichten

1. Auf [supabase.com](https://supabase.com) ein Projekt erstellen (Region Zürich oder Frankfurt).
2. Datenbank anlegen: den Inhalt von `supabase/migrations/20261221000000_grundlage.sql` im SQL Editor ausführen,
   oder mit der CLI `npx supabase link` und `npx supabase db push`.
3. Unter **Authentication → URL Configuration** die Adresse der App als Site URL eintragen.
   Unter **Sign In / Providers → Email** muss **Confirm email** eingeschaltet bleiben: Einladungen gelten
   für die bestätigte E-Mail-Adresse.
4. `.env.example` nach `.env.local` kopieren und URL sowie Anon- bzw. Publishable-Key eintragen.
5. `npm install` und `npm run dev`.

Beim ersten Login wird die Firma eingerichtet. Dabei entstehen der Leistungskatalog, die drei Vorlagen und auf
Wunsch drei Beispielkunden. Weitere Personen werden unter **Einstellungen → Team** eingeladen.

Zum Veröffentlichen `npm run build` ausführen und `dist/` auf einem beliebigen Hoster mit HTTPS ablegen. Die
Weiterleitung aller Pfade auf `index.html` ist für Vercel, Netlify und Cloudflare Pages vorbereitet. Die beiden
`VITE_`-Variablen müssen beim Build gesetzt sein.

## Aufbau

- `supabase/migrations`: Tabellen, RLS, Nummernkreise, Speicherfunktionen, Startdaten
- `src/lib/berechnung.ts`: Beträge in ganzen Rappen; die SQL-Funktionen `zeilen_total` und `mwst_betrag` rechnen gleich
- `src/lib/speicher.ts`: automatisches Speichern mit lokaler Sicherung und Konflikterkennung
- `src/komponenten/RaeumeEditor.tsx`: Räume und Positionen, gemeinsam für Offerten und Vorlagen

Regeln, die man kennen sollte:

- `positionen` verweist mit `offerte_id` oder `rechnung_id` auf das Dokument (genau eines ist gesetzt), statt mit
  einer allgemeinen `dokument_id`. So kann die Datenbank die Verweise prüfen.
- MwSt-Satz und Rundung werden auf der Offerte gespeichert. Entwürfe folgen Änderungen in den Einstellungen,
  versendete Offerten behalten ihren Satz.
- Offline lässt sich eine bereits geöffnete Offerte weiter bearbeiten. Zum Öffnen braucht es eine Verbindung.
- Datumsfelder zeigt der Browser im Format des Geräts an (Schweizer Geräte: TT.MM.JJJJ).

## Tests

```bash
npm test                                                                          # Berechnung, Formate, Speichern
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/zugriffsschutz.sql      # Firmentrennung (ändert keine Daten)
```
