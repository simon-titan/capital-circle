-- 117 · Besuche auf /training und /call je Tracking-Link (13.12.2026)
--
-- Bis hierher zählten nur Registrierungen und Leads ihre Herkunft. Wer über
-- einen Link kam und sich nicht eingetragen hat, tauchte nirgends auf — also
-- keine Quote je Link. Jetzt schreibt jede Sitzung auf /training und /call
-- einmal eine Zeile (`/api/tracking/besuch`, `lib/tracking/besuch-client.ts`).
--
-- Wie bei `discord_page_visits`: zufällige Sitzungskennung aus dem
-- Sitzungsspeicher, keine IP, kein Cookie, vom Referrer nur der Host.
-- Auswertung unter /admin/tracking (`lib/tracking/funnel-links.ts`).
-- Ohne diese Tabelle läuft alles weiter, die Spalte „Besuche“ bleibt leer.

create table if not exists public.funnel_besuche (
  id            uuid        primary key default gen_random_uuid(),
  seite         text        not null check (seite in ('training', 'call')),
  sitzung       text        not null,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  utm_term      text,
  verweis_host  text,
  -- Kanal nach `ermittleKanal` zum Zeitpunkt des Besuchs (Anzeige rechnet neu).
  kanal         text        not null,
  created_at    timestamptz not null default now(),
  unique (seite, sitzung)
);

create index if not exists funnel_besuche_zeit_idx on public.funnel_besuche (created_at desc);

-- Nur der Service-Client liest und schreibt.
alter table public.funnel_besuche enable row level security;

comment on table public.funnel_besuche is
  'Ein Besuch je Sitzung und Seite (/training, /call) mit UTM und Referrer-Host. Migration 117.';
