-- Espace administrateur : fiches équipes et joueurs enrichies (infos, images, faits sourcés).
-- Écritures uniquement par l'API serveur /api/profiles (espace pro, clé service) : RLS activée sans
-- politique, aucun droit pour anon / authenticated. Ces fiches n'entrent dans aucune statistique.
-- Images : on stocke une adresse et un crédit ; elles ne sont affichées que si rights_ok = true
-- (droits vérifiés par un humain). Chaque fait (transfert, sélection, palmarès…) porte sa source.

create table if not exists public.team_profiles (
  team_code text primary key references public.teams(code),
  full_name text, short_name text, name_ar text, city text,
  founded_year integer check (founded_year between 1850 and 2100),
  arena text, colors text, website text check (website ~ '^https?://'),
  wikipedia_url text check (wikipedia_url ~ '^https?://'),
  logo_url text check (logo_url ~ '^https://'), logo_credit text, logo_rights_ok boolean not null default false,
  bio text check (char_length(bio) <= 4000),
  sources text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.player_profiles (
  canonical_key text primary key,
  full_name text, name_ar text,
  birth_date date, birth_year integer check (birth_year between 1950 and 2020), birth_place text,
  nationality text, height_cm integer check (height_cm between 150 and 240),
  weight_kg integer check (weight_kg between 50 and 180), position text, hand text check (hand in ('droitier', 'gaucher')),
  photo_url text check (photo_url ~ '^https://'), photo_credit text, photo_rights_ok boolean not null default false,
  bio text check (char_length(bio) <= 4000),
  sources text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.profile_facts (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('team', 'player')),
  subject_key text not null,
  kind text not null check (kind in ('transfert', 'international', 'palmares', 'carriere', 'autre')),
  season text, happened_on date,
  label text not null check (char_length(label) between 2 and 400),
  source_url text not null check (source_url ~ '^https?://'),
  source_name text,
  created_at timestamptz not null default now()
);
create index if not exists profile_facts_subject on public.profile_facts (subject_type, subject_key);

alter table public.team_profiles enable row level security;
alter table public.player_profiles enable row level security;
alter table public.profile_facts enable row level security;
revoke all on public.team_profiles, public.player_profiles, public.profile_facts from anon, authenticated;
