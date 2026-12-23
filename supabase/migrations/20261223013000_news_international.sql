-- Rubrique « International » des actualités : Coupe du monde, NBA, EuroLeague, sélections étrangères.
alter table public.news_articles drop constraint if exists news_articles_kind_check;
alter table public.news_articles add constraint news_articles_kind_check
  check (kind in ('analyse', 'avant-match', 'actualite', 'international', 'interview', 'portrait'));
