-- Rubrique Actualités : articles rédigés et relus (analyses de matchs, avant-matchs, actualités, interviews).
-- Écritures uniquement par l'API serveur /api/news (mot de passe administrateur, clé service) : RLS activée
-- sans politique, aucun droit pour anon / authenticated. Le public ne reçoit que les articles publiés.
-- Chaque article porte un auteur, une origine (rédaction humaine ou synthèse des feuilles relue par un humain),
-- ses sources et, s'il a été corrigé après publication, une note de correction visible.
-- Les textes sont en français (obligatoire) avec arabe et anglais facultatifs : le site affiche le français
-- en repli, en le signalant au lecteur. Ces articles n'entrent dans aucune statistique.

create table if not exists public.news_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 90),
  kind text not null check (kind in ('analyse', 'avant-match', 'actualite', 'interview', 'portrait')),
  origin text not null default 'redaction' check (origin in ('redaction', 'synthese')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  title_fr text not null check (char_length(title_fr) between 4 and 160),
  title_ar text check (char_length(title_ar) <= 160),
  title_en text check (char_length(title_en) <= 160),
  summary_fr text check (char_length(summary_fr) <= 400),
  summary_ar text check (char_length(summary_ar) <= 400),
  summary_en text check (char_length(summary_en) <= 400),
  body_fr text not null check (char_length(body_fr) between 20 and 20000),
  body_ar text check (char_length(body_ar) <= 20000),
  body_en text check (char_length(body_en) <= 20000),
  author text not null check (char_length(author) between 2 and 120),
  season_code text,
  round_no integer check (round_no between 1 and 99),
  match_id uuid references public.matches(id) on delete set null,
  team_codes text[] not null default '{}',
  player_keys text[] not null default '{}',
  cover_url text check (cover_url ~ '^https://'),
  cover_credit text check (char_length(cover_credit) <= 200),
  cover_rights_ok boolean not null default false,
  sources text[] not null default '{}',
  correction text check (char_length(correction) <= 600),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);
create index if not exists news_articles_published on public.news_articles (status, published_at desc);
create index if not exists news_articles_match on public.news_articles (match_id);

alter table public.news_articles enable row level security;
revoke all on public.news_articles from anon, authenticated;
