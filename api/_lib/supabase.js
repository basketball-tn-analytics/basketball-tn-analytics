// Accès serveur en lecture seule à Supabase. Espace pro derrière le mot de passe du dashboard,
// administration derrière son propre mot de passe (ADMIN_PASSWORD) ;
// lecture publique (sans mot de passe) seulement si PUBLIC_ACCESS=1. Aucune clé n'est exposée au navigateur.
'use strict';
const {timingSafeEqual} = require('node:crypto');
const limiter = require('./limiter.js');

function equal(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }

// Niveau d'accès d'une requête :
// - 'admin' : administration du site (fiches, rédaction, calendrier, validation, comptes), Basic admin:<ADMIN_PASSWORD>.
//   Tant que ADMIN_PASSWORD n'est pas défini, l'ancien mot de passe sert encore, mais seulement par l'entrée d'administration ;
// - 'pro' : mot de passe de l'espace pro (Basic basketball:<DASHBOARD_PASSWORD>), tous les onglets, aucun droit d'écriture ;
// - 'club' : compte d'une organisation abonnée (Bearer, jeton Supabase Auth), avec sa formule ;
// - 'public' : sans en-tête Authorization, seulement si PUBLIC_ACCESS=1 (et, si BETA_CODE est défini, après le code testeur).
// Renvoie {level, account?} ou {error:[statut, message]}.
async function access(req, methods = ['GET']) {
  const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DASHBOARD_PASSWORD, PUBLIC_ACCESS} = process.env;
  if (!methods.includes(req.method)) return {error: [405, 'Method not allowed']};
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return {error: [503, 'Configuration serveur manquante']};
  const header = req.headers.authorization || '';
  if (!header) {
    if (PUBLIC_ACCESS !== '1') return {error: [401, 'Mot de passe incorrect']};
    // Bêta privée : avec BETA_CODE, l'espace public demande d'abord le code testeur (cookie posé par /api/beta).
    return require('./beta.js').admitted(req) ? {level: 'public'} : {error: [401, 'Code testeur requis']};
  }
  if (header.startsWith('Bearer ')) {
    const accounts = require('./accounts.js');
    let m = null;
    try { m = await accounts.verify({store: supabaseStore(), auth: accounts.supabaseAuth()}, header.slice(7)); } catch (e) { console.error(e.message); return {error: [502, 'Vérification du compte indisponible']}; }
    return m ? {level: 'club', account: m} : {error: [401, 'Session expirée ou abonnement inactif']};
  }
  const admin = adminPassword();
  if (!admin && !DASHBOARD_PASSWORD) return {error: [503, 'Configuration serveur manquante']};
  const level = admin && equal(header, basic('admin', admin)) ? 'admin' : DASHBOARD_PASSWORD && equal(header, basic('basketball', DASHBOARD_PASSWORD)) ? 'pro' : null;
  // Essais limités par adresse : au-delà, même le bon mot de passe est refusé jusqu'à la fin de la fenêtre.
  const ip = limiter.clientIp(req), store = supabaseStore();
  if (!level) return {error: await limiter.failed(store, 'motdepasse', ip) ? [429, limiter.MESSAGE] : [401, 'Mot de passe incorrect']};
  const seen = limiter.digest(ip + '|' + header), now = Date.now();
  if (!(verified.get(seen) > now)) {
    if (await limiter.blocked(store, 'motdepasse', ip)) return {error: [429, limiter.MESSAGE]};
    if (verified.size > 500) verified.clear();
    verified.set(seen, now + 300000);
  }
  return {level};
}
// Sessions pro et admin déjà vérifiées par cette instance (5 minutes) : pas de lecture du compteur à chaque requête.
const verified = new Map();
const basic = (user, pw) => 'Basic ' + Buffer.from(user + ':' + pw).toString('base64');
const adminPassword = () => process.env.ADMIN_PASSWORD || process.env.DASHBOARD_PASSWORD || '';

// Accès administrateur (entrée d'administration) uniquement ; un compte club ou le mot de passe pro sont refusés. Renvoie null si la requête est autorisée, sinon [statut, message].
async function guard(req, methods = ['GET']) {
  if (!adminPassword() && methods.includes(req.method)) return [503, 'Configuration serveur manquante'];
  const a = await access(req, methods);
  if (a.error) return a.error;
  return a.level === 'admin' ? null : [401, 'Mot de passe administrateur requis'];
}

// En-têtes de cache : le public est mis en cache par le CDN, le pro jamais.
// Pendant une bêta privée (BETA_CODE), rien n'est mis en cache par le CDN : il servirait les données sans le code.
function cacheHeaders(res, level) {
  const beta = Boolean(require('./beta.js').code()), shared = level === 'public' && !beta;
  res.setHeader('Vary', beta ? 'Authorization, Cookie' : 'Authorization');
  res.setHeader('Cache-Control', shared ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' : 'private, no-store');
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

// Stockage de l'espace fans (api/_lib/fans.js) et des fiches (api/_lib/profiles.js) : filtres d'égalité simples, upsert et suppression.
// Seules écritures du dashboard : tables fan_* et fixtures, fiches et articles de l'espace administrateur.
const WRITABLE = new Set(['organizations', 'memberships', 'fixtures', 'fan_mvp_votes', 'fan_team_votes', 'fan_predictions', 'fan_profiles', 'fan_emails', 'fan_devices', 'fan_email_codes', 'fan_leagues', 'fan_league_members', 'team_profiles', 'player_profiles', 'profile_facts', 'news_articles', 'beta_feedback']);
function supabaseStore() {
  const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY} = process.env;
  const base = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/';
  const headers = {apikey: SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json'};
  if (!SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY;
  const read = reader();
  const where = filter => Object.fromEntries(Object.entries(filter).map(([k, v]) => [k, 'eq.' + v]));
  const write = async (method, table, query, body, prefer) => {
    if (!WRITABLE.has(table)) throw Error('Table non modifiable : ' + table);
    const response = await fetch(base + table + '?' + new URLSearchParams(query), {method, headers: {...headers, Prefer: prefer}, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000)});
    if (!response.ok) throw Error('Database write failed: ' + table + ' ' + response.status);
  };
  return {
    rows: (table, filter, select) => read(table, select, select.split(',')[0], where(filter)),
    upsert: (table, row, conflict) => write('POST', table, {on_conflict: conflict}, [row], 'resolution=merge-duplicates,return=minimal'),
    remove: (table, filter) => write('DELETE', table, where(filter), null, 'return=minimal'),
    update: (table, filter, patch) => write('PATCH', table, where(filter), patch, 'return=minimal'),
    // Compteur des essais de mot de passe (fonction SQL auth_attempt) ; délai court, limiter.js a un repli en mémoire.
    async attempt(key, windowSeconds, add) {
      const response = await fetch(base + 'rpc/auth_attempt', {method: 'POST', headers, body: JSON.stringify({p_key: key, p_window: windowSeconds, p_add: add}), signal: AbortSignal.timeout(3000)});
      if (!response.ok) throw Error('auth_attempt ' + response.status);
      return response.json();
    },
    // Images des fiches : bucket public profile-images (écriture serveur uniquement).
    async putImage(path, buf, mime) {
      const root = SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/';
      const auth = {apikey: SUPABASE_SERVICE_ROLE_KEY, ...(headers.Authorization ? {Authorization: headers.Authorization} : {})};
      const response = await fetch(root + 'profile-images/' + path, {method: 'POST', headers: {...auth, 'Content-Type': mime, 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000'}, body: buf, signal: AbortSignal.timeout(20000)});
      if (!response.ok) throw Error('Storage upload failed: ' + response.status);
      return root + 'public/profile-images/' + path;
    },
  };
}

// Code de saison : « 2026-2027 » (Pro A) ou préfixé par sa compétition (« LBN-D1-2026-2027 », « BAL-2027 »).
const SEASON_RE = /^(?:[0-9]{4}-[0-9]{4}|(?:[A-Z0-9]{2,10}-){1,3}[0-9]{4}(?:-[0-9]{4})?)$/;

module.exports = {SEASON_RE, access, guard, cacheHeaders, reader, supabaseStore, loadTeamData, loadPlayerData, _reset: () => verified.clear()};
