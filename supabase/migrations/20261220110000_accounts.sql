-- Comptes de l'espace pro : une organisation (club, recruteur, média, fédération) avec une formule
-- et une date de fin, et ses membres (utilisateurs Supabase Auth). Remplace à terme le mot de passe
-- partagé, qui reste l'accès administrateur du site (fiches, calendrier, validation, comptes).
-- Lecture et écriture par l'API serveur seulement (clé service) : RLS sans politique, aucun droit
-- pour anon / authenticated. Voir docs/accounts.md.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null default 'club' check (kind in ('club', 'recruteur', 'media', 'federation')),
  team_code text references public.teams(code),                 -- club suivi par défaut (facultatif)
  plan text not null default 'essentiel' check (plan in ('essentiel', 'performance', 'recruteur', 'media', 'pilote')),
  seats integer not null default 3 check (seats between 1 and 50),
  starts_on date not null default current_date,
  ends_on date,                                                  -- null = sans fin (pilote, partenaire)
  active boolean not null default true,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'analyste' check (role in ('responsable', 'entraineur', 'analyste', 'dirigeant')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index if not exists memberships_user_idx on public.memberships (user_id);

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
revoke all on public.organizations, public.memberships from anon, authenticated;
