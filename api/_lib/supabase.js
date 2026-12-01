// Accès serveur en lecture seule à Supabase, derrière le mot de passe du dashboard.
// Même contrôle que api/stats.js ; aucune clé n'est exposée au navigateur.
'use strict';
const {timingSafeEqual} = require('node:crypto');

function equal(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }

// Renvoie null si la requête est autorisée, sinon [statut, message].
function guard(req, methods = ['GET']) {
  const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DASHBOARD_PASSWORD} = process.env;
  if (!methods.includes(req.method)) return [405, 'Method not allowed'];
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DASHBOARD_PASSWORD) return [503, 'Configuration serveur manquante'];
  if (!equal(req.headers.authorization || '', 'Basic ' + Buffer.from('basketball:' + DASHBOARD_PASSWORD).toString('base64'))) return [401, 'Mot de passe incorrect'];
  return null;
}

function reader() {
  const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY} = process.env;
  const base = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/';
  const headers = {apikey: SUPABASE_SERVICE_ROLE_KEY};
  if (!SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY;
  return async function read(table, select, order, filter = {}) {
    const out = [], size = 500;
    for (let offset = 0; offset < 100000; offset += size) {
      const params = new URLSearchParams({select, order, limit: String(size), offset: String(offset), ...filter});
      const response = await fetch(base + table + '?' + params, {headers, signal: AbortSignal.timeout(12000)});
      if (!response.ok) throw Error('Database read failed: ' + table + ' ' + response.status);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw Error('Invalid database result');
      out.push(...rows); if (rows.length < size) return out;
    }
    throw Error('Result too large');
  };
}

const TEAM_STATS = 'match_id,team_code,seconds_played,points,fg2_made,fg2_attempted,fg3_made,fg3_attempted,ft_made,ft_attempted,off_rebounds,def_rebounds,assists,steals,turnovers,blocks,fouls';

// Données nécessaires aux modèles d'équipe : matchs finaux, journées, box scores équipe.
async function loadTeamData() {
  const read = reader();
  const [matches, rounds, teamStats] = await Promise.all([
    read('matches', 'id,season_code,round_no,home_team,away_team,played_on,home_score,away_score,status', 'id', {status: 'eq.final'}),
    read('rounds', 'season_code,round_no,phase', 'season_code,round_no'),
    read('team_stats', TEAM_STATS, 'match_id,team_code'),
  ]);
  return {matches, rounds, teamStats};
}

const PLAYER_STATS = 'match_id,team_code,player_id,source_name,played,seconds_played,points,fg2_made,fg2_attempted,fg3_made,fg3_attempted,ft_made,ft_attempted,off_rebounds,def_rebounds,assists,steals,turnovers,blocks';

// Données nécessaires aux modèles joueurs : matchs finaux (avec validation), box scores équipe et joueur, identités.
async function loadPlayerData() {
  const read = reader();
  const [matches, rounds, teamStats, playerStats, links] = await Promise.all([
    read('matches', 'id,season_code,round_no,home_team,away_team,played_on,status,verified', 'id', {status: 'eq.final'}),
    read('rounds', 'season_code,round_no,phase', 'season_code,round_no'),
    read('team_stats', TEAM_STATS, 'match_id,team_code'),
    read('player_stats', PLAYER_STATS, 'match_id,player_id', {played: 'eq.true'}),
    read('player_identity_links', 'player_id,canonical_key,canonical_name,team_code', 'player_id'),
  ]);
  return {matches, rounds, teamStats, playerStats, links};
}

module.exports = {guard, reader, loadTeamData, loadPlayerData};
