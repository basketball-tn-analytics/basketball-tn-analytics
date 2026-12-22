-- E-mail facultatif d'un fan, pour retrouver son profil sur un autre appareil. L'adresse n'est jamais enregistrée :
-- seulement son empreinte (HMAC). Lectures et écritures par l'API serveur seule : RLS sans politique, aucun droit public.

-- Profil (fan_key) associé à une adresse : une adresse par profil, un profil par adresse.
create table if not exists public.fan_emails (
  fan_key text primary key check (fan_key ~ '^[0-9a-f]{32}$'),
  email_hash text not null unique check (email_hash ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now()
);

-- Autres appareils reliés à un profil après vérification de l'adresse (gardés si l'adresse est ensuite dissociée).
create table if not exists public.fan_devices (
  device_key text primary key check (device_key ~ '^[0-9a-f]{32}$'),
  fan_key text not null check (fan_key ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now()
);
create index if not exists fan_devices_fan on public.fan_devices (fan_key);

-- Dernier code demandé par appareil (empreinte, 10 minutes, supprimé dès qu'il a servi).
create table if not exists public.fan_email_codes (
  device_key text primary key check (device_key ~ '^[0-9a-f]{32}$'),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{32}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{32}$'),
  expires_at timestamptz not null
);

alter table public.fan_emails enable row level security;
alter table public.fan_devices enable row level security;
alter table public.fan_email_codes enable row level security;
revoke all on public.fan_emails, public.fan_devices, public.fan_email_codes from public, anon, authenticated;
grant select, insert, update, delete on public.fan_emails, public.fan_devices, public.fan_email_codes to service_role;
