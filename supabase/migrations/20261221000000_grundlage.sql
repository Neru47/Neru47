-- Fiman CRM: Datenmodell, Zugriffsschutz (RLS), Nummernkreise und Speicherfunktionen
--
-- Grundsätze
--  * Jede Tabelle trägt firma_id. RLS lässt nur Zeilen der eigenen Firma zu.
--  * Verweise zwischen Tabellen laufen über (firma_id, id), damit nie auf Daten
--    einer anderen Firma verwiesen werden kann.
--  * Beträge werden nirgends gespeichert, sondern immer aus den Positionen berechnet.

-- ---------------------------------------------------------------------------
-- Firmen und Zugehörigkeit
-- ---------------------------------------------------------------------------

create table public.firmen (
  id uuid primary key default gen_random_uuid(),
  erstellt_am timestamptz not null default now()
);

create table public.mitglieder (
  user_id uuid primary key references auth.users (id) on delete cascade,
  firma_id uuid not null references public.firmen (id) on delete cascade,
  email text not null,
  rolle text not null default 'mitarbeiter' check (rolle in ('inhaber', 'mitarbeiter')),
  erstellt_am timestamptz not null default now()
);
create index on public.mitglieder (firma_id);

-- Firma des angemeldeten Benutzers. SECURITY DEFINER, damit die Policy auf
-- mitglieder sich nicht selbst aufruft.
create function public.aktuelle_firma() returns uuid
language sql stable security definer set search_path = '' as $$
  select firma_id from public.mitglieder where user_id = auth.uid()
$$;

create function public.ist_inhaber() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mitglieder where user_id = auth.uid() and rolle = 'inhaber'
  )
$$;

create table public.einladungen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  erstellt_am timestamptz not null default now(),
  unique (firma_id, email)
);
create index on public.einladungen (email);

create table public.einstellungen (
  firma_id uuid primary key references public.firmen (id) on delete cascade,
  firmenname text not null check (btrim(firmenname) <> ''),
  strasse text not null default '',
  plz text not null default '',
  ort text not null default '',
  telefon text not null default '',
  email text not null default '',
  website text not null default '',
  mwst_nr text not null default '',
  iban text not null default '',
  -- Logo als Data-URL; wird vor dem Hochladen im Browser verkleinert.
  logo text check (logo is null or (logo like 'data:image/%' and length(logo) <= 1500000)),
  mwst_satz numeric(5, 2) not null default 8.1 check (mwst_satz between 0 and 100),
  mwst_rundung_5rp boolean not null default true,
  zahlungsfrist_tage integer not null default 30 check (zahlungsfrist_tage between 0 and 365),
  offerte_gueltig_tage integer not null default 30 check (offerte_gueltig_tage between 0 and 365),
  einleitungstext text not null default '',
  schlusstext_offerte text not null default '',
  schlusstext_rechnung text not null default '',
  grussformel text not null default ''
);

-- Zähler für Kunden-, Offert- und Rechnungsnummern (jahr = 0 bei Kunden)
create table public.nummernkreise (
  firma_id uuid not null references public.firmen (id) on delete cascade,
  art text not null,
  jahr integer not null,
  letzte integer not null,
  primary key (firma_id, art, jahr)
);

create function public.naechste_nummer(p_firma uuid, p_art text, p_jahr integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  nr text;
begin
  insert into public.nummernkreise as z (firma_id, art, jahr, letzte)
  values (p_firma, p_art, p_jahr, 1)
  on conflict (firma_id, art, jahr) do update set letzte = z.letzte + 1
  returning letzte into n;
  -- lpad würde ab 1000 abschneiden
  nr := case when n < 1000 then lpad(n::text, 3, '0') else n::text end;
  return p_art || '-' || case when p_jahr > 0 then p_jahr || '-' else '' end || nr;
end
$$;

create function public.heute() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Zurich')::date
$$;

-- ---------------------------------------------------------------------------
-- Stammdaten
-- ---------------------------------------------------------------------------

create table public.kunden (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  kundennr text not null default '',
  name_firma text not null check (btrim(name_firma) <> ''),
  kontaktperson text not null default '',
  strasse text not null default '',
  plz text not null default '',
  ort text not null default '',
  telefon text not null default '',
  email text not null default '',
  kundentyp text not null default 'Privat' check (kundentyp in ('Privat', 'Firma', 'Verwaltung')),
  notizen text not null default '',
  erstellt_am timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, kundennr)
);

create table public.leistungen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  code text check (code <> ''),
  beschreibung text not null check (btrim(beschreibung) <> ''),
  einheit text not null default '' check (einheit in ('m²', 'm', 'Stk', 'Std', 'pauschal', '')),
  preis_privat numeric(12, 2) not null default 0,
  preis_firma numeric(12, 2) not null default 0,
  preis_verwaltung numeric(12, 2) not null default 0,
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, code)
);

create table public.vorlagen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  -- raeume: Reihenfolge der Räume, auch solcher ohne Positionen
  -- bearbeitung: Kennung des Editors, der zuletzt gespeichert hat (siehe offerte_speichern)
  raeume text[] not null default '{}',
  version integer not null default 1,
  bearbeitung uuid,
  erstellt_am timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, name)
);

create table public.vorlage_positionen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  vorlage_id uuid not null,
  raum text not null,
  leistung_id uuid not null,
  standardmenge numeric(12, 2),
  sortierung integer not null default 0,
  foreign key (firma_id, vorlage_id) references public.vorlagen (firma_id, id) on delete cascade,
  foreign key (firma_id, leistung_id) references public.leistungen (firma_id, id)
);
create index on public.vorlage_positionen (firma_id, vorlage_id);
create index on public.vorlage_positionen (firma_id, leistung_id);

-- ---------------------------------------------------------------------------
-- Offerten, Rechnungen, Positionen
-- ---------------------------------------------------------------------------

create table public.offerten (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  offertnr text not null default '',
  datum date not null default public.heute(),
  kunde_id uuid not null,
  objekt text not null default '',
  status text not null default 'Entwurf' check (status in ('Entwurf', 'Versendet', 'Angenommen', 'Abgelehnt')),
  gueltig_bis date not null,
  -- Aus den Einstellungen übernommen; Entwürfe folgen späteren Änderungen,
  -- versendete Offerten behalten ihren Satz.
  mwst_satz numeric(5, 2) not null,
  mwst_rundung_5rp boolean not null,
  raeume text[] not null default '{}',
  version integer not null default 1,
  bearbeitung uuid,
  erstellt_am timestamptz not null default now(),
  geaendert_am timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, offertnr),
  foreign key (firma_id, kunde_id) references public.kunden (firma_id, id)
);
create index on public.offerten (firma_id, kunde_id);

create table public.rechnungen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  rechnungsnr text not null default '',
  datum date not null default public.heute(),
  offerte_id uuid,
  kunde_id uuid not null,
  objekt text not null default '',
  status text not null default 'Offen' check (status in ('Offen', 'Bezahlt', 'Gemahnt')),
  faellig_am date not null,
  bezahlt_am date,
  mwst_satz numeric(5, 2) not null,
  mwst_rundung_5rp boolean not null,
  raeume text[] not null default '{}',
  version integer not null default 1,
  bearbeitung uuid,
  erstellt_am timestamptz not null default now(),
  geaendert_am timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, rechnungsnr),
  foreign key (firma_id, kunde_id) references public.kunden (firma_id, id),
  foreign key (firma_id, offerte_id) references public.offerten (firma_id, id) on delete set null (offerte_id)
);
create index on public.rechnungen (firma_id, kunde_id);
create index on public.rechnungen (firma_id, offerte_id);

-- Eine Position gehört entweder zu einer Offerte oder zu einer Rechnung. Zwei
-- echte Fremdschlüssel statt einer losen dokument_id, damit nichts verwaist.
create table public.positionen (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null default public.aktuelle_firma() references public.firmen (id) on delete cascade,
  offerte_id uuid,
  rechnung_id uuid,
  raum text not null,
  leistung_id uuid,
  beschreibung text not null default '',
  menge numeric(12, 2),
  einheit text not null default '' check (einheit in ('m²', 'm', 'Stk', 'Std', 'pauschal', '')),
  preis numeric(12, 2),
  typ text not null default 'normal' check (typ in ('normal', 'pauschal', 'nach_aufwand')),
  sortierung integer not null default 0,
  check (num_nonnulls(offerte_id, rechnung_id) = 1),
  foreign key (firma_id, offerte_id) references public.offerten (firma_id, id) on delete cascade,
  foreign key (firma_id, rechnung_id) references public.rechnungen (firma_id, id) on delete cascade,
  foreign key (firma_id, leistung_id) references public.leistungen (firma_id, id) on delete set null (leistung_id)
);
create index on public.positionen (firma_id, offerte_id);
create index on public.positionen (firma_id, rechnung_id);
create index on public.positionen (firma_id, leistung_id);

-- ---------------------------------------------------------------------------
-- Trigger: Nummern und Vorgabewerte
-- ---------------------------------------------------------------------------

create function public.kunden_vorgaben() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.kundennr := public.naechste_nummer(new.firma_id, 'K', 0);
  else
    new.kundennr := old.kundennr;
  end if;
  return new;
end
$$;
create trigger vorgaben before insert or update on public.kunden
  for each row execute function public.kunden_vorgaben();

create function public.offerten_vorgaben() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.einstellungen;
begin
  new.geaendert_am := now();
  if tg_op = 'UPDATE' then
    new.offertnr := old.offertnr;
    return new;
  end if;
  select * into strict e from public.einstellungen where firma_id = new.firma_id;
  new.offertnr := public.naechste_nummer(new.firma_id, 'O', extract(year from new.datum)::integer);
  new.gueltig_bis := coalesce(new.gueltig_bis, new.datum + e.offerte_gueltig_tage);
  new.mwst_satz := e.mwst_satz;
  new.mwst_rundung_5rp := e.mwst_rundung_5rp;
  return new;
end
$$;
create trigger vorgaben before insert or update on public.offerten
  for each row execute function public.offerten_vorgaben();

create function public.rechnungen_vorgaben() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.einstellungen;
begin
  new.geaendert_am := now();
  if tg_op = 'UPDATE' then
    new.rechnungsnr := old.rechnungsnr;
    return new;
  end if;
  select * into strict e from public.einstellungen where firma_id = new.firma_id;
  new.rechnungsnr := public.naechste_nummer(new.firma_id, 'R', extract(year from new.datum)::integer);
  new.faellig_am := coalesce(new.faellig_am, new.datum + e.zahlungsfrist_tage);
  new.mwst_satz := e.mwst_satz;
  new.mwst_rundung_5rp := e.mwst_rundung_5rp;
  return new;
end
$$;
create trigger vorgaben before insert or update on public.rechnungen
  for each row execute function public.rechnungen_vorgaben();

-- Geänderter MwSt-Satz gilt sofort für alle Entwürfe
create function public.mwst_in_entwuerfe() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.offerten
     set mwst_satz = new.mwst_satz, mwst_rundung_5rp = new.mwst_rundung_5rp
   where firma_id = new.firma_id and status = 'Entwurf';
  return null;
end
$$;
create trigger mwst_in_entwuerfe after update on public.einstellungen
  for each row
  when (old.mwst_satz is distinct from new.mwst_satz or old.mwst_rundung_5rp is distinct from new.mwst_rundung_5rp)
  execute function public.mwst_in_entwuerfe();

-- ---------------------------------------------------------------------------
-- Berechnung (gleiche Regeln wie src/lib/berechnung.ts)
-- ---------------------------------------------------------------------------

create function public.zeilen_total(p_typ text, p_menge numeric, p_preis numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case p_typ
    when 'nach_aufwand' then 0
    when 'pauschal' then coalesce(p_preis, 0)
    else round(coalesce(p_menge, 0) * coalesce(p_preis, 0), 2)
  end
$$;

create function public.mwst_betrag(p_netto numeric, p_satz numeric, p_rundung_5rp boolean) returns numeric
language sql immutable set search_path = '' as $$
  select case when p_rundung_5rp
    then (round(p_netto * p_satz / 5) * 0.05)::numeric(14, 2)
    else round(p_netto * p_satz / 100, 2)
  end
$$;

create view public.offerten_uebersicht with (security_invoker = true) as
select o.id, o.offertnr, o.datum, o.gueltig_bis, o.status, o.objekt, o.geaendert_am,
       o.kunde_id, k.name_firma as kunde_name, k.kundentyp,
       s.netto, m.mwst, s.netto + m.mwst as total
  from public.offerten o
  join public.kunden k on k.id = o.kunde_id
  cross join lateral (
    select coalesce(sum(public.zeilen_total(p.typ, p.menge, p.preis)), 0) as netto
      from public.positionen p where p.firma_id = o.firma_id and p.offerte_id = o.id
  ) s
  cross join lateral (select public.mwst_betrag(s.netto, o.mwst_satz, o.mwst_rundung_5rp) as mwst) m;

create view public.rechnungen_uebersicht with (security_invoker = true) as
select r.id, r.rechnungsnr, r.datum, r.faellig_am, r.bezahlt_am, r.status, r.objekt, r.geaendert_am,
       r.offerte_id, r.kunde_id, k.name_firma as kunde_name, k.kundentyp,
       s.netto, m.mwst, s.netto + m.mwst as total
  from public.rechnungen r
  join public.kunden k on k.id = r.kunde_id
  cross join lateral (
    select coalesce(sum(public.zeilen_total(p.typ, p.menge, p.preis)), 0) as netto
      from public.positionen p where p.firma_id = r.firma_id and p.rechnung_id = r.id
  ) s
  cross join lateral (select public.mwst_betrag(s.netto, r.mwst_satz, r.mwst_rundung_5rp) as mwst) m;

-- ---------------------------------------------------------------------------
-- Offerten erstellen, speichern, duplizieren (laufen mit den Rechten des Aufrufers)
-- ---------------------------------------------------------------------------

create function public.offerte_erstellen(
  p_kunde uuid, p_objekt text, p_datum date, p_vorlage uuid default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_typ text;
begin
  select kundentyp into v_typ from public.kunden where id = p_kunde;
  if not found then
    raise exception 'Kunde nicht gefunden' using errcode = 'PT404';
  end if;

  insert into public.offerten (kunde_id, objekt, datum, raeume)
  values (p_kunde, coalesce(p_objekt, ''), coalesce(p_datum, public.heute()),
          coalesce((select raeume from public.vorlagen where id = p_vorlage), '{}'))
  returning id into v_id;

  insert into public.positionen (offerte_id, raum, leistung_id, beschreibung, menge, einheit, preis, typ, sortierung)
  select v_id, vp.raum, l.id, l.beschreibung,
         case when l.einheit <> 'pauschal' then vp.standardmenge end,
         l.einheit,
         case v_typ when 'Firma' then l.preis_firma when 'Verwaltung' then l.preis_verwaltung else l.preis_privat end,
         case when l.einheit = 'pauschal' then 'pauschal' else 'normal' end,
         vp.sortierung
    from public.vorlage_positionen vp
    join public.leistungen l on l.id = vp.leistung_id
   where vp.vorlage_id = p_vorlage;

  return v_id;
end
$$;

-- Speichert Kopf, Räume und Positionen in einem Schritt. p_version ist der Stand,
-- den der Editor geladen hat; wurde inzwischen gespeichert, gibt es PT409.
-- Ausnahme: Die letzte Speicherung stammt von diesem Editor selbst (p_vorher), nur
-- ging die Antwort unterwegs verloren.
create function public.offerte_speichern(
  p_id uuid, p_version integer, p_kopf jsonb, p_raeume text[], p_positionen jsonb,
  p_bearbeitung uuid, p_vorher uuid[]
) returns integer
language plpgsql set search_path = '' as $$
declare
  v_neu integer;
begin
  update public.offerten
     set kunde_id = (p_kopf ->> 'kunde_id')::uuid,
         objekt = p_kopf ->> 'objekt',
         status = p_kopf ->> 'status',
         datum = (p_kopf ->> 'datum')::date,
         gueltig_bis = (p_kopf ->> 'gueltig_bis')::date,
         raeume = p_raeume,
         version = version + 1, bearbeitung = p_bearbeitung
   where id = p_id and (version = p_version or bearbeitung = any (p_vorher))
  returning version into v_neu;

  if not found then
    if exists (select 1 from public.offerten where id = p_id) then
      raise exception 'Offerte wurde zwischenzeitlich geändert' using errcode = 'PT409';
    end if;
    raise exception 'Offerte nicht gefunden' using errcode = 'PT404';
  end if;

  delete from public.positionen where offerte_id = p_id;
  insert into public.positionen (id, offerte_id, raum, leistung_id, beschreibung, menge, einheit, preis, typ, sortierung)
  select (e ->> 'id')::uuid, p_id, e ->> 'raum',
         -- Leistung kann inzwischen aus dem Katalog gelöscht sein
         (select l.id from public.leistungen l where l.id = (e ->> 'leistung_id')::uuid),
         e ->> 'beschreibung', (e ->> 'menge')::numeric, e ->> 'einheit', (e ->> 'preis')::numeric, e ->> 'typ', nr
    from jsonb_array_elements(p_positionen) with ordinality as t (e, nr);

  return v_neu;
end
$$;

create function public.offerte_duplizieren(p_id uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.offerten (kunde_id, objekt, raeume)
  select kunde_id, objekt, raeume from public.offerten where id = p_id
  returning id into v_id;
  if v_id is null then
    raise exception 'Offerte nicht gefunden' using errcode = 'PT404';
  end if;
  insert into public.positionen (offerte_id, raum, leistung_id, beschreibung, menge, einheit, preis, typ, sortierung)
  select v_id, raum, leistung_id, beschreibung, menge, einheit, preis, typ, sortierung
    from public.positionen where offerte_id = p_id;
  return v_id;
end
$$;

create function public.vorlage_speichern(
  p_id uuid, p_version integer, p_name text, p_raeume text[], p_positionen jsonb,
  p_bearbeitung uuid, p_vorher uuid[]
) returns integer
language plpgsql set search_path = '' as $$
declare
  v_neu integer;
begin
  update public.vorlagen
     set name = p_name, raeume = p_raeume, version = version + 1, bearbeitung = p_bearbeitung
   where id = p_id and (version = p_version or bearbeitung = any (p_vorher))
  returning version into v_neu;

  if not found then
    if exists (select 1 from public.vorlagen where id = p_id) then
      raise exception 'Vorlage wurde zwischenzeitlich geändert' using errcode = 'PT409';
    end if;
    raise exception 'Vorlage nicht gefunden' using errcode = 'PT404';
  end if;

  delete from public.vorlage_positionen where vorlage_id = p_id;
  insert into public.vorlage_positionen (id, vorlage_id, raum, leistung_id, standardmenge, sortierung)
  select (e ->> 'id')::uuid, p_id, e ->> 'raum', l.id, (e ->> 'standardmenge')::numeric, nr
    from jsonb_array_elements(p_positionen) with ordinality as t (e, nr)
    join public.leistungen l on l.id = (e ->> 'leistung_id')::uuid;

  return v_neu;
end
$$;

-- ---------------------------------------------------------------------------
-- Firma einrichten und Einladungen
-- ---------------------------------------------------------------------------

create function public.firma_grunddaten(p_firma uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v record;
  v_id uuid;
begin
  insert into public.leistungen (firma_id, code, beschreibung, einheit, preis_privat, preis_firma, preis_verwaltung)
  select p_firma, 'L-' || lpad(nr::text, 2, '0'), b, e, p, p, p
    from (values
      (1, 'Boden abdecken mit Floorliner', 'm²', 3.80),
      (2, 'Decke streichen mit Monoflex-Farbe NCS S0500', 'm²', 10.50),
      (3, 'Wände streichen mit Monoflex-Farbe NCS S0500', 'm²', 10.00),
      (4, 'Decke 2x streichen mit Chlorid Farbe', 'm²', 13.00),
      (5, 'Wände 2x streichen mit Chlorid Farbe', 'm²', 11.50),
      (6, 'Wände 3 Schichten Tapete entfernen', 'm²', 12.00),
      (7, 'Wände spachteln und 1.5mm Abrieb aufziehen mit Chlorid', 'm²', 21.00),
      (8, 'Türen und Türflächen schleifen, waschen, grundieren und fertig streichen', 'Stk', 180.00),
      (9, 'Türflächen schleifen, waschen, spachteln, grundieren und fertig streichen', 'm²', 37.00),
      (10, 'Türrahmen schleifen, waschen, spachteln, grundieren und fertig streichen', 'm', 22.00),
      (11, 'Vorhängebretter schleifen, waschen, 2x streichen', 'Stk', 70.00),
      (12, 'Fensterbänke schleifen, waschen und Natur lasieren', 'Stk', 70.00),
      (13, 'Radiatoren schleifen, waschen, Rost schützen und spritzen', 'Stk', 100.00),
      (14, 'Röhre schleifen, waschen, 2x streichen', 'm', 15.00),
      (15, 'Schrank inkl. Tablare beidseitig fertig streichen inkl. Rückwand', 'Stk', 300.00),
      (16, 'Neue Gipsdecke abhängen', 'pauschal', 2500.00),
      (17, 'Decke und Wände streichen (nach Stunden)', 'Std', 70.00),
      (18, 'Allgemeine Nebenarbeiten', 'Std', 70.00)
    ) as t (nr, b, e, p);

  -- Standardmengen sind Richtwerte und in der Vorlagenverwaltung anpassbar
  for v in
    select * from (values
      ('2.5 Zimmer', array['Wohnzimmer','Küche','Schlafzimmer','Korridor','Reduit','Badezimmer','Türen','Allgemein'], 5),
      ('3.5 Zimmer', array['Wohnzimmer','Küche','Schlafzimmer','Kinderzimmer','Korridor','Reduit','Badezimmer','Türen','Allgemein'], 6),
      ('4.5 Zimmer', array['Wohnzimmer','Küche','Schlafzimmer','Kinderzimmer','Zimmer 3','Korridor','Reduit','Badezimmer','Türen','Allgemein'], 7)
    ) as t (name, raeume, tueren)
  loop
    insert into public.vorlagen (firma_id, name, raeume) values (p_firma, v.name, v.raeume) returning id into v_id;

    insert into public.vorlage_positionen (firma_id, vorlage_id, raum, leistung_id, standardmenge, sortierung)
    select p_firma, v_id, r.raum, l.id, x.menge, row_number() over (order by r.nr, x.code)
      from unnest(v.raeume) with ordinality as r (raum, nr)
      join (
        select f.raum, c.code, c.menge
          from (values
            ('Wohnzimmer', 25, 50), ('Küche', 10, 22), ('Schlafzimmer', 15, 38), ('Kinderzimmer', 12, 34),
            ('Zimmer 3', 12, 34), ('Korridor', 8, 28), ('Reduit', 2, 10), ('Badezimmer', 5, 18)
          ) as f (raum, flaeche, wand)
          cross join lateral (values ('L-01', f.flaeche), ('L-02', f.flaeche), ('L-03', f.wand)) as c (code, menge)
        union all select 'Türen', 'L-08', v.tueren
        union all select 'Allgemein', 'L-18', 4
      ) as x on x.raum = r.raum
      join public.leistungen l on l.firma_id = p_firma and l.code = x.code;
  end loop;
end
$$;

create function public.firma_einrichten(p_name text, p_beispielkunden boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_firma uuid;
begin
  if v_user is null then
    raise exception 'Nicht angemeldet' using errcode = 'PT401';
  end if;
  if exists (select 1 from public.mitglieder where user_id = v_user) then
    raise exception 'Benutzer gehört bereits zu einer Firma' using errcode = 'PT409';
  end if;

  insert into public.firmen default values returning id into v_firma;
  insert into public.mitglieder (user_id, firma_id, email, rolle)
  select id, v_firma, lower(email), 'inhaber' from auth.users where id = v_user;

  insert into public.einstellungen (firma_id, firmenname, einleitungstext, schlusstext_offerte, schlusstext_rechnung, grussformel)
  values (
    v_firma, btrim(p_name),
    'Besten Dank für Ihre Anfrage. Gerne unterbreiten wir Ihnen folgende Offerte:',
    'Wir freuen uns auf Ihren Auftrag. Bei Fragen stehen wir Ihnen gerne zur Verfügung.',
    'Besten Dank für Ihren Auftrag. Wir bitten Sie, den Betrag innert der Zahlungsfrist zu überweisen.',
    'Freundliche Grüsse'
  );
  perform public.firma_grunddaten(v_firma);

  if p_beispielkunden then
    insert into public.kunden (firma_id, name_firma, kontaktperson, strasse, plz, ort, email, kundentyp, notizen) values
      (v_firma, 'Petra Muster', '', 'Musterweg 1', '3000', 'Bern', 'petra.muster@example.com', 'Privat', 'Beispielkunde'),
      (v_firma, 'Muster Architektur AG', 'Reto Beispiel', 'Musterstrasse 12', '3000', 'Bern', 'info@architektur.example.com', 'Firma', 'Beispielkunde'),
      (v_firma, 'Beispiel Immobilienverwaltung AG', 'Sandra Beispiel', 'Beispielplatz 3', '3000', 'Bern', 'verwaltung@immobilien.example.com', 'Verwaltung', 'Beispielkunde');
  end if;
  return v_firma;
end
$$;

-- Einladungen an die bestätigte E-Mail-Adresse des angemeldeten Benutzers
create function public.meine_einladungen() returns table (id uuid, firmenname text)
language sql stable security definer set search_path = '' as $$
  select i.id, e.firmenname
    from auth.users u
    join public.einladungen i on i.email = lower(u.email)
    join public.einstellungen e on e.firma_id = i.firma_id
   where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create function public.einladung_annehmen(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_firma uuid;
begin
  if exists (select 1 from public.mitglieder where user_id = auth.uid()) then
    raise exception 'Benutzer gehört bereits zu einer Firma' using errcode = 'PT409';
  end if;
  delete from public.einladungen i
   using auth.users u
   where i.id = p_id and u.id = auth.uid() and u.email_confirmed_at is not null and i.email = lower(u.email)
  returning i.firma_id into v_firma;
  if v_firma is null then
    raise exception 'Einladung nicht gefunden' using errcode = 'PT404';
  end if;
  insert into public.mitglieder (user_id, firma_id, email, rolle)
  select id, v_firma, lower(email), 'mitarbeiter' from auth.users where id = auth.uid();
  return v_firma;
end
$$;

-- ---------------------------------------------------------------------------
-- Zugriffsschutz
-- ---------------------------------------------------------------------------

alter table public.firmen enable row level security;
alter table public.mitglieder enable row level security;
alter table public.einladungen enable row level security;
alter table public.einstellungen enable row level security;
alter table public.nummernkreise enable row level security; -- bewusst ohne Policy

create policy lesen on public.firmen for select to authenticated
  using (id = (select public.aktuelle_firma()));

create policy lesen on public.mitglieder for select to authenticated
  using (firma_id = (select public.aktuelle_firma()));
create policy entfernen on public.mitglieder for delete to authenticated
  using (firma_id = (select public.aktuelle_firma()) and (select public.ist_inhaber()) and user_id <> (select auth.uid()));

create policy lesen on public.einladungen for select to authenticated
  using (firma_id = (select public.aktuelle_firma()));
create policy anlegen on public.einladungen for insert to authenticated
  with check (firma_id = (select public.aktuelle_firma()) and (select public.ist_inhaber()));
create policy entfernen on public.einladungen for delete to authenticated
  using (firma_id = (select public.aktuelle_firma()) and (select public.ist_inhaber()));

create policy lesen on public.einstellungen for select to authenticated
  using (firma_id = (select public.aktuelle_firma()));
create policy aendern on public.einstellungen for update to authenticated
  using (firma_id = (select public.aktuelle_firma()) and (select public.ist_inhaber()))
  with check (firma_id = (select public.aktuelle_firma()));

do $$
declare
  t text;
begin
  foreach t in array array['kunden', 'leistungen', 'vorlagen', 'vorlage_positionen', 'offerten', 'rechnungen', 'positionen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy eigene_firma on public.%I for all to authenticated
         using (firma_id = (select public.aktuelle_firma()))
         with check (firma_id = (select public.aktuelle_firma()))', t);
  end loop;
end
$$;

-- Rechte ausdrücklich setzen, unabhängig von den Voreinstellungen des Projekts
revoke all on
  public.firmen, public.mitglieder, public.einladungen, public.einstellungen, public.nummernkreise,
  public.kunden, public.leistungen, public.vorlagen, public.vorlage_positionen,
  public.offerten, public.rechnungen, public.positionen,
  public.offerten_uebersicht, public.rechnungen_uebersicht
from anon, authenticated;

grant select on public.firmen, public.offerten_uebersicht, public.rechnungen_uebersicht to authenticated;
grant select, delete on public.mitglieder to authenticated;
grant select, insert, delete on public.einladungen to authenticated;
grant select, update on public.einstellungen to authenticated;
grant select, insert, update, delete on
  public.kunden, public.leistungen, public.vorlagen, public.vorlage_positionen,
  public.offerten, public.rechnungen, public.positionen
to authenticated;

revoke execute on function
  public.aktuelle_firma(), public.ist_inhaber(), public.heute(),
  public.naechste_nummer(uuid, text, integer), public.firma_grunddaten(uuid),
  public.zeilen_total(text, numeric, numeric), public.mwst_betrag(numeric, numeric, boolean),
  public.offerte_erstellen(uuid, text, date, uuid), public.offerte_speichern(uuid, integer, jsonb, text[], jsonb, uuid, uuid[]),
  public.offerte_duplizieren(uuid), public.vorlage_speichern(uuid, integer, text, text[], jsonb, uuid, uuid[]),
  public.firma_einrichten(text, boolean), public.meine_einladungen(), public.einladung_annehmen(uuid)
from public, anon, authenticated;

grant execute on function
  public.aktuelle_firma(), public.ist_inhaber(), public.heute(),
  public.zeilen_total(text, numeric, numeric), public.mwst_betrag(numeric, numeric, boolean),
  public.offerte_erstellen(uuid, text, date, uuid), public.offerte_speichern(uuid, integer, jsonb, text[], jsonb, uuid, uuid[]),
  public.offerte_duplizieren(uuid), public.vorlage_speichern(uuid, integer, text, text[], jsonb, uuid, uuid[]),
  public.firma_einrichten(text, boolean), public.meine_einladungen(), public.einladung_annehmen(uuid)
to authenticated;
