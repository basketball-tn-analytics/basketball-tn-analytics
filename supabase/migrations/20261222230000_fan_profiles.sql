-- Profil public d'un fan : pseudo, avatar et club, facultatifs, modifiables depuis l'Espace fans (Profil).
-- Écritures et lectures uniquement par l'API serveur (clé service) : RLS activée sans aucune politique,
-- et aucun droit pour anon / authenticated. nick_key = pseudo normalisé (unicité) ; hidden = pseudo masqué
-- par l'administration : le classement montre alors le code « Fan XXXXX ».

create table if not exists public.fan_profiles (
  fan_key text primary key check (fan_key ~ '^[0-9a-f]{32}$'),
  nickname text check (char_length(nickname) between 2 and 16),
  nick_key text unique,
  avatar text not null default 'ball' check (avatar ~ '^[a-z]{2,12}$'),
  team_code text references public.teams(code) on delete set null,
  hidden boolean not null default false,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((nickname is null) = (nick_key is null))
);

create index if not exists fan_profiles_ip on public.fan_profiles (ip_hash);
create index if not exists fan_profiles_team on public.fan_profiles (team_code);

alter table public.fan_profiles enable row level security;
revoke all on public.fan_profiles from anon, authenticated;
