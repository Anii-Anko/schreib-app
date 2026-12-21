-- Gemeinsame Feedback-Datenbank für mehrere Anwendungen (eigenes Supabase-Projekt „feedback“).
-- Weitere Anwendung aufnehmen: insert into public.anwendungen (id, name) values ('kurzname', 'Name');
create table public.anwendungen (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null
);
insert into public.anwendungen (id, name) values ('schreib-app', 'Schreibstube');

create table public.feedback (
  id uuid primary key,
  anwendung text not null references public.anwendungen (id),
  erstellt_am timestamptz not null default now(),
  art text not null check (art in ('fehler', 'idee', 'lob', 'sonstiges')),
  text text not null check (char_length(text) between 1 and 5000),
  name text check (char_length(name) <= 80),
  geraet jsonb not null default '{}' check (jsonb_typeof(geraet) = 'object' and char_length(geraet::text) <= 2000),
  -- JPEG als Base64; wird geleert, sobald das Feedback erledigt ist
  screenshot text check (char_length(screenshot) <= 700000 and screenshot ~ '^/9j/[A-Za-z0-9+/]+=*$'),
  erledigt_am timestamptz
);
create index feedback_anwendung_erstellt on public.feedback (anwendung, erstellt_am);

-- Der Schlüssel in den Apps ist öffentlich: Damit darf man nur eintragen, nie lesen, ändern oder löschen.
alter table public.anwendungen enable row level security;
alter table public.feedback enable row level security;
revoke all on public.anwendungen, public.feedback from anon, authenticated;
grant insert (id, anwendung, art, text, name, geraet, screenshot) on public.feedback to anon, authenticated;
create policy "Feedback eintragen" on public.feedback for insert to anon, authenticated with check (true);

-- Bremse gegen Spam: 100 Einträge pro Anwendung in 24 Stunden, und Schluss, bevor der Gratis-Speicher (500 MB) voll ist.
-- Die App hebt Abgelehntes auf und versucht es später wieder.
create function public.feedback_bremse() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feedback
      where anwendung = new.anwendung and erstellt_am > now() - interval '24 hours') >= 100
    or pg_catalog.pg_total_relation_size('public.feedback') > 300 * 1024 * 1024 then
    raise exception 'Zu viel Feedback, bitte später erneut versuchen';
  end if;
  return new;
end $$;
revoke all on function public.feedback_bremse() from public, anon, authenticated;
create trigger feedback_bremse before insert on public.feedback
  for each row execute function public.feedback_bremse();

-- Erledigtes Feedback verliert seinen Screenshot automatisch.
create function public.feedback_erledigt() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.erledigt_am is not null then new.screenshot := null; end if;
  return new;
end $$;
revoke all on function public.feedback_erledigt() from public, anon, authenticated;
create trigger feedback_erledigt before update on public.feedback
  for each row execute function public.feedback_erledigt();
