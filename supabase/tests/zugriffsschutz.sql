-- Prüft Firmentrennung, Nummernkreise, Berechnung und Versionskonflikte.
-- Aufruf: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/zugriffsschutz.sql
-- Läuft in einer Transaktion und hinterlässt keine Daten.
begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.example', now()),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.example', now()),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.example', now());

create function pg_temp.als(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || p, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || p, true)
$$;
create function pg_temp.pruefe(ok boolean, was text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FEHLER: %', was; end if;
  raise notice 'ok: %', was;
end $$;
create function pg_temp.scheitert(q text, code text, was text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlstate = code then raise notice 'ok: %', was; return; end if;
    raise exception 'FEHLER: % (% statt %: %)', was, sqlstate, code, sqlerrm;
  end;
  raise exception 'FEHLER: % (kein Fehler)', was;
end $$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

set local role authenticated;

select pg_temp.als('a');
select pg_temp.pruefe((select count(*) = 0 from kunden), 'ohne Firma sind keine Daten sichtbar');
select firma_einrichten('Firma A');
insert into ids select 'kunde_a', id from kunden where kundentyp = 'Verwaltung';
insert into ids select 'firma_a', aktuelle_firma();
select pg_temp.pruefe((select array_agg(kundennr order by kundennr) = '{K-001,K-002,K-003}' from kunden), 'Kundennummern fortlaufend');
select pg_temp.pruefe((select count(*) = 18 from leistungen), '18 Leistungen im Katalog');
select pg_temp.pruefe((select array_agg(cardinality(raeume) order by name) = '{8,9,10}' from vorlagen), 'drei Vorlagen mit 8/9/10 Räumen');
select pg_temp.pruefe((select array_agg(n order by name) = '{20,23,26}' from (select v.name, count(*) n from vorlagen v join vorlage_positionen p on p.vorlage_id = v.id group by 1) x), 'Vorlagenpositionen vollständig');

update leistungen set preis_verwaltung = 9.99 where code = 'L-03';
insert into ids select 'offerte_a', offerte_erstellen((select id from ids where name = 'kunde_a'), 'Objekt', '2026-03-01', (select id from vorlagen where name = '2.5 Zimmer'));
select pg_temp.pruefe((select offertnr = 'O-2026-001' and gueltig_bis = '2026-03-31' and mwst_satz = 8.1 from offerten), 'Offerte: Nummer, Gültigkeit, MwSt-Satz');
select pg_temp.pruefe((select bool_and(preis = 9.99) from positionen where beschreibung like 'Wände streichen%'), 'Preis passend zum Kundentyp');
select pg_temp.pruefe((select total = netto + mwst and mod(mwst, 0.05) = 0 and netto > 0 from offerten_uebersicht), 'Übersicht berechnet Total');

select offerte_duplizieren((select id from ids where name = 'offerte_a'));
select pg_temp.pruefe((select count(*) = 1 from offerten where offertnr = 'O-' || extract(year from heute()) || case when extract(year from heute()) = 2026 then '-002' else '-001' end), 'Duplikat hat eigene Nummer');
select pg_temp.pruefe((select count(*) = 40 from positionen), 'Duplikat kopiert Positionen');

update einstellungen set mwst_satz = 8.5;
select pg_temp.pruefe((select bool_and(mwst_satz = 8.5) from offerten), 'neuer MwSt-Satz gilt für Entwürfe');
update offerten set status = 'Versendet' where id = (select id from ids where name = 'offerte_a');
update einstellungen set mwst_satz = 8.1;
select pg_temp.pruefe((select mwst_satz = 8.5 from offerten where status = 'Versendet'), 'versendete Offerte behält MwSt-Satz');

create function pg_temp.speichern(p_version int, p_bearbeitung uuid, p_vorher uuid[]) returns int language sql as $$
  select offerte_speichern(id, p_version, jsonb_build_object('kunde_id', kunde_id, 'objekt', 'neu', 'status', status, 'datum', datum, 'gueltig_bis', gueltig_bis), raeume, '[]', p_bearbeitung, p_vorher)
    from offerten where id = (select id from ids where name = 'offerte_a')
$$;
select pg_temp.pruefe(pg_temp.speichern(1, '00000000-0000-0000-0000-000000000001', '{}') = 2, 'Speichern erhöht die Version');
select pg_temp.scheitert($q$select pg_temp.speichern(1, '00000000-0000-0000-0000-000000000002', '{00000000-0000-0000-0000-000000000002}')$q$, 'PT409', 'veralteter Stand wird abgelehnt');
select pg_temp.pruefe(pg_temp.speichern(1, '00000000-0000-0000-0000-000000000001', '{00000000-0000-0000-0000-000000000001}') = 3, 'eigene Speicherung mit verlorener Antwort ist kein Konflikt');
select pg_temp.scheitert(format('delete from kunden where id = %L', (select id from ids where name = 'kunde_a')), '23503', 'Kunde mit Offerten nicht löschbar');
select pg_temp.scheitert('select * from nummernkreise', '42501', 'Nummernkreise nicht zugänglich');
select pg_temp.scheitert(format('select naechste_nummer(%L, ''K'', 0)', (select id from ids where name = 'firma_a')), '42501', 'Nummern nicht direkt ziehbar');
insert into einladungen (email) values ('c@test.example');

select pg_temp.als('b');
select firma_einrichten('Firma B', false);
select pg_temp.pruefe((select count(*) = 0 from kunden) and (select count(*) = 0 from offerten) and (select count(*) = 0 from positionen) and (select count(*) = 0 from offerten_uebersicht), 'Firma B sieht nichts von Firma A');
select pg_temp.pruefe((select count(*) = 1 from einstellungen) and (select count(*) = 1 from mitglieder) and (select count(*) = 0 from einladungen), 'Firma B sieht nur eigene Einstellungen');
with x as (update kunden set name_firma = 'x' returning 1) select pg_temp.pruefe((select count(*) = 0 from x), 'Firma B ändert nichts bei A');
select pg_temp.scheitert(format('insert into kunden (firma_id, name_firma) values (%L, ''x'')', (select id from ids where name = 'firma_a')), '42501', 'Firma B legt nichts bei A an');
select pg_temp.scheitert(format('insert into offerten (kunde_id) values (%L)', (select id from ids where name = 'kunde_a')), '23503', 'kein Verweis auf fremde Kunden');
select pg_temp.scheitert(format('select offerte_erstellen(%L, '''', null)', (select id from ids where name = 'kunde_a')), 'PT404', 'keine Offerte für fremde Kunden');
select pg_temp.scheitert(format('select offerte_duplizieren(%L)', (select id from ids where name = 'offerte_a')), 'PT404', 'fremde Offerte nicht duplizierbar');
select pg_temp.scheitert(format('update leistungen set firma_id = %L', (select id from ids where name = 'firma_a')), '42501', 'Zeilen nicht in fremde Firma verschiebbar');

select pg_temp.als('c');
select einladung_annehmen(id) from meine_einladungen();
select pg_temp.pruefe((select count(*) = 3 from kunden), 'eingeladene Person sieht Firma A');
with x as (update einstellungen set iban = 'x' returning 1) select pg_temp.pruefe((select count(*) = 0 from x), 'Mitarbeitende ändern keine Einstellungen');
select pg_temp.scheitert('insert into einladungen (email) values (''d@test.example'')', '42501', 'Mitarbeitende laden niemanden ein');

reset role;
set local role anon;
select pg_temp.scheitert('select * from kunden', '42501', 'ohne Login kein Zugriff');
select pg_temp.scheitert('select firma_einrichten(''x'')', '42501', 'ohne Login keine Funktionen');
reset role;
rollback;
