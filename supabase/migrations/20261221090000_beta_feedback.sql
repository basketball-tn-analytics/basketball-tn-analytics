-- Bêta : avis des testeurs (bug, donnée fausse, idée, autre), envoyés depuis le site par /api/beta.
-- Écritures et lectures uniquement par l'API serveur (clé service) : RLS activée sans aucune politique,
-- et aucun droit pour anon / authenticated. ip_hash = HMAC de l'adresse IP (plafond quotidien), jamais l'IP.

create table if not exists public.beta_feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  day date not null,
  kind text not null check (kind in ('bug', 'donnee', 'idee', 'autre')),
  message text not null check (char_length(message) between 5 and 2000),
  contact text check (contact is null or char_length(contact) <= 200),
  page text check (page is null or char_length(page) <= 300),
  lang text check (lang is null or lang in ('fr', 'ar', 'en')),
  level text,
  user_agent text,
  ip_hash text not null,
  status text not null default 'nouveau' check (status in ('nouveau', 'vu', 'traite'))
);

create index if not exists beta_feedback_ip_day on public.beta_feedback (ip_hash, day);

alter table public.beta_feedback enable row level security;
revoke all on public.beta_feedback from anon, authenticated;
