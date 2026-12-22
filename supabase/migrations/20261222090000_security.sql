-- Sécurité : compteur des essais de mot de passe et droits par défaut des futures tables.

-- 1. Essais ratés par adresse (empreinte HMAC, jamais l'adresse), partagés par toutes les instances de l'API.
create table if not exists public.auth_attempts (
  key text primary key check (char_length(key) <= 80),
  window_start timestamptz not null default now(),
  fails integer not null default 0
);
create index if not exists auth_attempts_window on public.auth_attempts (window_start);
alter table public.auth_attempts enable row level security;
revoke all on public.auth_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.auth_attempts to service_role;

-- Ajoute p_add essais et renvoie le total de la fenêtre en cours, en une seule opération (essais simultanés comptés).
create or replace function public.auth_attempt(p_key text, p_window integer, p_add integer) returns integer
language plpgsql security invoker set search_path = '' as $$
declare total integer;
begin
  if p_add <= 0 then
    select a.fails into total from public.auth_attempts a
      where a.key = p_key and a.window_start > now() - make_interval(secs => p_window);
    return coalesce(total, 0);
  end if;
  delete from public.auth_attempts a where a.window_start < now() - interval '1 day' and a.key <> p_key;
  insert into public.auth_attempts as a (key, window_start, fails) values (p_key, now(), p_add)
    on conflict (key) do update set
      fails = case when a.window_start > now() - make_interval(secs => p_window) then a.fails + p_add else p_add end,
      window_start = case when a.window_start > now() - make_interval(secs => p_window) then a.window_start else now() end
    returning a.fails into total;
  return total;
end $$;
revoke all on function public.auth_attempt(text, integer, integer) from public, anon, authenticated;
grant execute on function public.auth_attempt(text, integer, integer) to service_role;

-- 2. Les prochaines tables, séquences et fonctions créées dans public ne sont plus ouvertes par défaut
--    aux clés publiques (anon, authenticated). Les tables existantes sont déjà fermées une par une.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
