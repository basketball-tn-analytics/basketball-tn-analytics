// Données du dashboard. Sans mot de passe si PUBLIC_ACCESS=1 (espace public, mis en cache),
// sinon avec le mot de passe du dashboard (espace pro). La réponse indique le niveau dans `access`.
'use strict';
const {access, cacheHeaders, reader} = require('./_lib/supabase.js');
const {memo} = require('./_lib/memo.js');

const STATS = 'seconds_played,points,fg2_made,fg2_attempted,fg3_made,fg3_attempted,ft_made,ft_attempted,off_rebounds,def_rebounds,assists,steals,turnovers,blocks,fouls,fouls_drawn,efficiency';

async function load() {
  const read = reader();
  const [matches, teams, rounds, teamStats, playerStats, links, externalResults, competitions, seasons] = await Promise.all([
    read('matches', 'id,season_code,round_no,home_team,away_team,played_on,home_score,away_score,status,verified,periods', 'id', {status: 'eq.final'}),
    read('teams', 'code,name', 'code'),
    read('rounds', 'season_code,round_no,phase', 'season_code,round_no'),
    read('team_stats', 'match_id,team_code,' + STATS, 'match_id,team_code'),
    read('player_stats', 'match_id,team_code,player_id,jersey,source_name,played,starter,plus_minus,' + STATS, 'match_id,player_id'),
    read('player_identity_links', 'player_id,canonical_key,canonical_name,team_code', 'player_id'),
    // Scores relevés sur une source externe (sans feuille de match) : provisoires, utilisés seulement pour le classement.
    read('external_match_results', 'season_code,round_no,home_team,away_team,home_score,away_score', 'season_code,round_no'),
    // Compétitions (Pro A, BAL, championnat arabe, ligues étrangères…) et saison -> compétition.
    read('competitions', 'code,name_fr,name_ar,name_en,short_name,scope,country_code,region,data_status,sort_order', 'sort_order'),
    read('seasons', 'code,label,competition_code', 'code'),
  ]);
  return {matches, teams, rounds, teamStats, playerStats, links, externalResults, competitions, seasons};
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const a = await access(req);
  cacheHeaders(res, a.level);
  if (a.error) return res.status(a.error[0]).json({error: a.error[1]});
  try {
    const data = await (a.level === 'public' ? memo('stats', load) : load());
    return res.status(200).json({access: a.level, ...(a.level === 'admin' ? {adminPasswordSet: Boolean(process.env.ADMIN_PASSWORD)} : {}), ...(a.account ? {account: {...a.account.org, role: a.account.role, perf: a.account.perf, email: a.account.email}} : {}), ...data});
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Lecture Supabase indisponible'}); }
};
module.exports.load = load;
