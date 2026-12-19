-- Espace fans : votes MVP par match, équipe type de la journée, pronostics sur les matchs à venir.
-- Écritures uniquement par l'API serveur (/api/fans, clé service) : RLS activée sans aucune politique,
-- et aucun droit pour anon / authenticated. Les votes n'entrent dans aucune statistique officielle.
-- fan_key = HMAC du jeton anonyme de l'appareil ; ip_hash = HMAC de l'adresse IP (plafond anti-bourrage).

create table if not exists public.fixtures (
  id uuid primary key default gen_random_uuid(),
  season_code text not null references public.seasons(code),
  round_no integer not null check (round_no > 0),
  home_team text not null references public.teams(code),
  away_team text not null references public.teams(code),
  tipoff_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (home_team <> away_team),
  unique (season_code, round_no, home_team, away_team)
);

create table if not exists public.fan_mvp_votes (
  match_id uuid not null references public.matches(id) on delete cascade,
  fan_key text not null check (fan_key ~ '^[0-9a-f]{32}$'),
  season_code text not null,
  round_no integer not null,
  player_id uuid not null references public.players(id),
  ip_hash text not null,
  updated_at timestamptz not null default now(),
  primary key (match_id, fan_key)
);

create table if not exists public.fan_team_votes (
  season_code text not null,
  round_no integer not null check (round_no > 0),
  fan_key text not null check (fan_key ~ '^[0-9a-f]{32}$'),
  player_ids uuid[] not null check (cardinality(player_ids) = 5),
  ip_hash text not null,
  updated_at timestamptz not null default now(),
  primary key (season_code, round_no, fan_key)
);

create table if not exists public.fan_predictions (
  fixture_id uuid not null references public.fixtures(id) on delete restrict,
  fan_key text not null check (fan_key ~ '^[0-9a-f]{32}$'),
  season_code text not null,
  winner text not null check (winner in ('home', 'away')),
  margin integer check (margin between 1 and 60),
  ip_hash text not null,
  updated_at timestamptz not null default now(),
  primary key (fixture_id, fan_key)
);

create index if not exists fan_mvp_votes_season on public.fan_mvp_votes (season_code);
create index if not exists fan_mvp_votes_player on public.fan_mvp_votes (player_id);
create index if not exists fan_team_votes_season on public.fan_team_votes (season_code);
create index if not exists fan_predictions_season on public.fan_predictions (season_code);
create index if not exists fixtures_season on public.fixtures (season_code);

alter table public.fixtures enable row level security;
alter table public.fan_mvp_votes enable row level security;
alter table public.fan_team_votes enable row level security;
alter table public.fan_predictions enable row level security;
revoke all on public.fixtures, public.fan_mvp_votes, public.fan_team_votes, public.fan_predictions from anon, authenticated;
