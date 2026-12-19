-- Plusieurs ligues, pays et compétitions continentales dans la même base.
-- Principe : une saison appartient à une compétition (seasons.competition_code). Les codes de saison
-- restent uniques dans toute la base : la saison existante « 2026-2027 » est la Pro A tunisienne ;
-- les nouvelles saisons prennent le préfixe de leur compétition (ex. « LBN-D1-2026-2027 », « BAL-2027 »).
-- Tout ce qui est rattaché à une saison (journées, matchs, calendrier, votes) suit donc sa compétition,
-- sans changer les clés existantes.
-- Les clubs (teams.code) restent uniques dans toute la base : un club tunisien en BAL ou au championnat
-- arabe garde son code ; un club étranger reçoit un code libre (voir docs/competitions.md).
-- Lecture par l'API serveur seulement (clé service) : RLS sans politique, aucun droit pour anon / authenticated.

create table if not exists public.countries (
  code text primary key check (code ~ '^[A-Z]{3}$'),           -- ISO 3166-1 alpha-3
  name_fr text not null, name_ar text not null, name_en text not null
);

create table if not exists public.competitions (
  code text primary key check (code ~ '^[A-Z0-9-]{2,20}$'),
  name_fr text not null, name_ar text not null, name_en text not null,
  short_name text not null,
  scope text not null check (scope in ('national', 'continental', 'regional')),
  country_code text references public.countries(code),         -- null pour une compétition continentale ou régionale
  region text,                                                  -- « Afrique », « Asie de l'Ouest », « Monde arabe »
  gender text not null default 'M' check (gender in ('M', 'F')),
  tier integer check (tier between 1 and 5),
  organizer text,
  official_url text check (official_url ~ '^https://'),
  data_status text not null default 'planned' check (data_status in ('live', 'planned')),
  sort_order integer not null default 100,
  check ((scope = 'national') = (country_code is not null))
);

alter table public.countries enable row level security;
alter table public.competitions enable row level security;
revoke all on public.countries, public.competitions from anon, authenticated;

insert into public.countries (code, name_fr, name_ar, name_en) values
  ('TUN', 'Tunisie', 'تونس', 'Tunisia'),
  ('LBN', 'Liban', 'لبنان', 'Lebanon'),
  ('SYR', 'Syrie', 'سوريا', 'Syria'),
  ('JOR', 'Jordanie', 'الأردن', 'Jordan'),
  ('QAT', 'Qatar', 'قطر', 'Qatar')
on conflict (code) do nothing;

insert into public.competitions (code, name_fr, name_ar, name_en, short_name, scope, country_code, region, tier, organizer, official_url, data_status, sort_order) values
  ('TUN-PROA', 'Pro A – Tunisie', 'البطولة التونسية للمحترفين أ', 'Tunisian Pro A', 'Pro A', 'national', 'TUN', 'Afrique', 1, 'FTBB', null, 'live', 1),
  ('BAL', 'Basketball Africa League', 'دوري كرة السلة الإفريقي', 'Basketball Africa League', 'BAL', 'continental', null, 'Afrique', 1, 'NBA et FIBA', 'https://bal.nba.com/', 'planned', 10),
  ('AFR-RTB', 'Road to BAL (FIBA Afrique)', 'الطريق إلى BAL', 'Road to BAL', 'Road to BAL', 'continental', null, 'Afrique', 2, 'FIBA Afrique', 'https://www.fiba.basketball/en/events/fiba-africa-champions-clubs-road-to-bal-2027/overview', 'planned', 11),
  ('ARAB-CLUBS', 'Championnat arabe des clubs', 'البطولة العربية للأندية', 'Arab Club Championship', 'Arabe clubs', 'regional', null, 'Monde arabe', 1, 'Confédération arabe de basket-ball', null, 'planned', 20),
  ('WASL', 'FIBA WASL (Asie de l''Ouest)', 'دوري غرب آسيا السوبر', 'FIBA West Asia Super League', 'WASL', 'continental', null, 'Asie de l''Ouest', 1, 'FIBA Asie', 'https://www.fiba.basketball/en/events/fiba-wasl-west-asia-league-25-26', 'planned', 21),
  ('LBN-D1', 'Championnat du Liban', 'الدوري اللبناني لكرة السلة', 'Lebanese Basketball League', 'Liban', 'national', 'LBN', 'Asie de l''Ouest', 1, 'Fédération libanaise', null, 'planned', 30),
  ('JOR-PREM', 'Championnat de Jordanie', 'الدوري الأردني الممتاز لكرة السلة', 'Jordanian Premier League', 'Jordanie', 'national', 'JOR', 'Asie de l''Ouest', 1, 'Fédération jordanienne', null, 'planned', 31),
  ('SYR-D1', 'Championnat de Syrie', 'الدوري السوري لكرة السلة', 'Syrian Basketball League', 'Syrie', 'national', 'SYR', 'Asie de l''Ouest', 1, 'Fédération syrienne', null, 'planned', 32),
  ('QAT-QBL', 'Championnat du Qatar', 'الدوري القطري لكرة السلة', 'Qatari Basketball League', 'Qatar', 'national', 'QAT', 'Asie de l''Ouest', 1, 'Fédération qatarie', null, 'planned', 33)
on conflict (code) do nothing;

-- Saisons existantes = Pro A tunisienne.
alter table public.seasons add column if not exists competition_code text not null default 'TUN-PROA' references public.competitions(code);
-- Pays du club (TUN pour les 12 clubs actuels).
alter table public.teams add column if not exists country_code text not null default 'TUN' references public.countries(code);
create index if not exists seasons_competition_idx on public.seasons (competition_code);
