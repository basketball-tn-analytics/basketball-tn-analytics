-- Affiches dont la date est publiée mais pas l'heure (calendrier des play-offs) : tipoff_at porte la date et une heure
-- provisoire qui ne sert qu'à fermer les pronostics ; le site affiche « heure à confirmer ».
alter table public.fixtures add column if not exists time_tbc boolean not null default false;
