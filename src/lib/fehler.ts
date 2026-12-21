interface MitCode {
  code?: string
  message?: string
}

const NACH_CODE: Record<string, string> = {
  '23503': 'Der Eintrag wird noch verwendet und kann nicht gelöscht werden.',
  '23505': 'Diesen Eintrag gibt es bereits.',
  '23514': 'Eine Eingabe ist ungültig.',
  '22003': 'Ein Betrag oder eine Menge ist zu gross.',
  '42501': 'Dafür fehlt die Berechtigung.',
  PT404: 'Der Eintrag wurde nicht gefunden. Vielleicht wurde er gelöscht.',
  PGRST116: 'Der Eintrag wurde nicht gefunden. Vielleicht wurde er gelöscht.',
  invalid_credentials: 'E-Mail oder Passwort ist falsch.',
  email_not_confirmed: 'Bitte zuerst die E-Mail-Adresse über den Link in der Bestätigungsmail bestätigen.',
  user_already_exists: 'Für diese E-Mail gibt es bereits ein Konto.',
  weak_password: 'Das Passwort ist zu schwach.',
  same_password: 'Das neue Passwort muss sich vom bisherigen unterscheiden.',
  over_email_send_rate_limit: 'Zu viele E-Mails verschickt. Bitte später erneut versuchen.',
  signup_disabled: 'Neue Konten sind zurzeit nicht möglich.',
}

export function istNetzwerkfehler(e: unknown): boolean {
  const { code, message = '' } = (e ?? {}) as MitCode
  // Bei Zeitüberschreitung liefert der Browser einen numerischen Code statt eines Fehlercodes vom Server
  const vomServer = typeof code === 'string' && code !== ''
  return !vomServer && /fetch|network|load failed|connection|abort|timeout|timed out/i.test(message)
}

export function fehlercode(e: unknown): string | undefined {
  return (e as MitCode | null)?.code
}

export function fehlertext(e: unknown, eigene: Record<string, string> = {}): string {
  if (istNetzwerkfehler(e)) return 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.'
  const { code, message } = (e ?? {}) as MitCode
  return (code && (eigene[code] ?? NACH_CODE[code])) || `Etwas ist schiefgelaufen${message ? `: ${message}` : '.'}`
}
