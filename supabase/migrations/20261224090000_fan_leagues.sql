-- Mini-ligues de pronostics entre amis (Espace fans, vue Ligues) : une ligue, un code d'invitation, des membres.
-- Le classement n'est pas stocké : il est calculé à partir de fan_predictions, avec le même barème que le classement général.
-- Lectures et écritures par l'API serveur seule (/api/fans, clé service) : RLS sans politique, aucun droit public.

create table if not exists public.fan_leagues (
  code text primary key check (code ~ '^[2-9A-HJKMNP-Z]{8}$'),
  name text not null check (char_length(name) between 2 and 24),
  season_code text not null references public.seasons(code),
  owner_key text not null check (owner_key ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now()
);
create index if not exists fan_leagues_owner on public.fan_leagues (owner_key);
create index if not exists fan_leagues_season on public.fan_leagues (season_code);

-- removed : membre retiré par le créateur de la ligue, qui ne peut plus la rejoindre avec le même lien.
create table if not exists public.fan_league_members (
  code text not null references public.fan_leagues(code) on delete cascade,
  fan_key text not null check (fan_key ~ '^[0-9a-f]{32}$'),
  removed boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (code, fan_key)
);
create index if not exists fan_league_members_fan on public.fan_league_members (fan_key);

alter table public.fan_leagues enable row level security;
alter table public.fan_league_members enable row level security;
revoke all on public.fan_leagues, public.fan_league_members from public, anon, authenticated;
grant select, insert, update, delete on public.fan_leagues, public.fan_league_members to service_role;
