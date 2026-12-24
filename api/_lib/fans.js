// Espace fans : MVP de chaque match, équipe type de la journée, pronostics sur les matchs à venir.
// Logique pure, indépendante du stockage : `store` expose rows / upsert / remove (voir supabaseStore
// dans supabase.js, et un stockage en mémoire dans les tests). Les votes sont anonymes : un jeton
// aléatoire par appareil (en-tête X-Fan-Id), haché côté serveur ; l'IP n'est gardée que hachée,
// pour plafonner les bulletins venant d'une même adresse. Rien ici ne modifie les statistiques.
'use strict';
const {createHmac} = require('node:crypto');
const {checkNickname} = require('./nickname.js');
const fanmail = require('./fanmail.js');
const fanleagues = require('./fanleagues.js');

const VOTE_DAYS = 7;           // votes MVP / équipe type ouverts 7 jours après le dernier match de la journée
const IP_CAP = 20;             // bulletins max par adresse IP pour une même cible (match, journée, pronostic)
const TEAM_SIZE = 5;
const POINTS = {winner: 3, margin: 2, marginTolerance: 5};
const TZ = '+01:00';           // Tunisie, pas d'heure d'été
const DAY = 86400000;

const ID = /^[A-Za-z0-9-]{1,64}$/;
const {SEASON_RE: SEASON} = require('./supabase.js');
const TEAM = /^[A-Za-z0-9_-]{1,20}$/;
const FAN = /^[0-9a-f]{32}$/;

// Avatars proposés (public/fans.js garde les images correspondantes).
const AVATARS = ['ball', 'fire', 'star', 'crown', 'bolt', 'lion', 'eagle', 'wolf', 'drum', 'horn', 'rocket', 'cool'];

const hmac = (salt, s) => createHmac('sha256', salt).update(s).digest('hex').slice(0, 32);
const fanKey = (salt, id) => hmac(salt, 'fan:' + id);
const ipHash = (salt, ip) => hmac(salt, 'ip:' + (ip || 'inconnue'));
// Code public court d'un fan (classement des pronostiqueurs), remplacé à l'affichage par son pseudo s'il en a choisi un.
const fanCode = key => 'Fan ' + key.slice(0, 5).toUpperCase();

// Clôture des votes d'une journée : minuit (heure de Tunis) VOTE_DAYS jours après le dernier match.
function roundCloses(lastDate) { return new Date(Date.parse(lastDate + 'T00:00:00' + TZ) + (VOTE_DAYS + 1) * DAY).toISOString(); }

// Points d'un pronostic une fois le match joué : 3 pour le bon vainqueur, +2 si l'écart prévu est à 5 points près.
function scorePrediction(p, homeScore, awayScore) {
  if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore) || homeScore === awayScore) return null;
  const winner = homeScore > awayScore ? 'home' : 'away';
  if (p.winner !== winner) return 0;
  const bonus = Number.isFinite(p.margin) && Math.abs(p.margin - Math.abs(homeScore - awayScore)) <= POINTS.marginTolerance;
  return POINTS.winner + (bonus ? POINTS.margin : 0);
}

const tally = (rows, key) => { const t = {}; for (const r of rows) for (const k of [].concat(key(r))) t[k] = (t[k] ?? 0) + 1; return t; };
const byKey = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };

async function seasonOf(store, q) {
  if (q.season) return q.season;
  const ms = await store.rows('matches', {status: 'final'}, 'season_code');
  return ms.map(m => m.season_code).sort().at(-1) ?? null;
}

// Journées de la saison avec leurs matchs finaux, fenêtre de vote et joueurs éligibles.
async function seasonRounds(store, season, now) {
  const matches = await store.rows('matches', {season_code: season, status: 'final'}, 'id,season_code,round_no,home_team,away_team,played_on,home_score,away_score,verified');
  const rounds = [...byKey(matches, m => m.round_no)].map(([round_no, ms]) => {
    const last = ms.map(m => m.played_on).filter(Boolean).sort().at(-1) ?? null;
    const closes_at = last ? roundCloses(last) : null;
    return {round_no, last_date: last, closes_at, open: !!closes_at && now < Date.parse(closes_at), matches: ms.sort((a, b) => String(a.played_on).localeCompare(String(b.played_on)) || String(a.home_team).localeCompare(b.home_team))};
  }).sort((a, b) => a.round_no - b.round_no);
  return {matches, rounds};
}

// Profils choisis par les fans. Une lecture impossible ne bloque pas l'espace fans : les codes restent affichés.
const PROFILE = 'fan_key,nickname,avatar,team_code,hidden';
async function profiles(store, filter = {}) {
  try { return await store.rows('fan_profiles', filter, PROFILE); } catch (e) { console.error(e.message); return []; }
}

// Ce que les autres fans voient d'un profil : pseudo (sauf s'il est masqué), avatar et club.
const publicNames = list => new Map(list.map(p => [p.fan_key, {...(p.nickname && !p.hidden ? {name: p.nickname} : {}), avatar: p.avatar, ...(p.team_code ? {team: p.team_code} : {})}]));

// Résultats publics d'une saison (sans aucun identifiant de fan, mis en cache par le CDN).
async function results(store, q, now = Date.now()) {
  const season = await seasonOf(store, q);
  if (!season) return {status: 'empty', season: null, rounds: [], fixtures: [], leaderboard: []};
  const [{matches, rounds}, mvp, team, fixtures, preds, fanProfiles] = await Promise.all([
    seasonRounds(store, season, now),
    store.rows('fan_mvp_votes', {season_code: season}, 'match_id,player_id'),
    store.rows('fan_team_votes', {season_code: season}, 'round_no,player_ids'),
    store.rows('fixtures', {season_code: season}, 'id,season_code,round_no,home_team,away_team,tipoff_at,time_tbc'),
    store.rows('fan_predictions', {season_code: season}, 'fixture_id,fan_key,winner,margin'),
    profiles(store),
  ]);
  const who = publicNames(fanProfiles);
  const mvpBy = byKey(mvp, v => String(v.match_id)), teamBy = byKey(team, v => Number(v.round_no)), predBy = byKey(preds, p => String(p.fixture_id));
  const played = new Map(matches.map(m => [[m.season_code, m.round_no, m.home_team, m.away_team].join('|'), m]));
  const scores = new Map(), roundScores = new Map();
  const credit = (board, key, pts) => { const s = board.get(key) ?? {points: 0, played: 0, correct: 0}; s.points += pts; s.played++; s.correct += pts > 0; board.set(key, s); };
  const fx = fixtures.map(f => {
    const ps = predBy.get(String(f.id)) ?? [], m = played.get([f.season_code, f.round_no, f.home_team, f.away_team].join('|'));
    const margins = ps.map(p => p.margin).filter(Number.isFinite);
    if (m) for (const p of ps) { const pts = scorePrediction(p, m.home_score, m.away_score); if (pts == null) continue; credit(scores, p.fan_key, pts); if (!roundScores.has(f.round_no)) roundScores.set(f.round_no, new Map()); credit(roundScores.get(f.round_no), p.fan_key, pts); }
    return {id: f.id, round_no: f.round_no, home_team: f.home_team, away_team: f.away_team, tipoff_at: f.tipoff_at, time_tbc: !!f.time_tbc, open: now < Date.parse(f.tipoff_at) && !m,
      ballots: ps.length, tally: {home: ps.filter(p => p.winner === 'home').length, away: ps.filter(p => p.winner === 'away').length},
      margin_avg: margins.length ? margins.reduce((s, x) => s + x, 0) / margins.length : null,
      result: m ? {match_id: m.id, home_score: m.home_score, away_score: m.away_score} : null};
  }).sort((a, b) => String(a.tipoff_at).localeCompare(String(b.tipoff_at)));
  const rank = board => [...board].map(([k, s]) => ({code: fanCode(k), ...who.get(k), ...s})).sort((a, b) => b.points - a.points || b.correct - a.correct || a.played - b.played || a.code.localeCompare(b.code)).slice(0, 20);
  const leaderboard = rank(scores), lastDate = r => rounds.find(x => x.round_no === r)?.last_date ?? '';
  // Dernière journée jouée, par date : play-offs et play-out se jouent en parallèle.
  const lastRound = [...roundScores.keys()].sort((a, b) => lastDate(b).localeCompare(lastDate(a)) || a - b)[0];
  return {status: 'ok', season, now: new Date(now).toISOString(), rules: {vote_days: VOTE_DAYS, team_size: TEAM_SIZE, points: POINTS},
    rounds: rounds.map(r => {
      const ts = teamBy.get(r.round_no) ?? [];
      return {round_no: r.round_no, last_date: r.last_date, closes_at: r.closes_at, open: r.open,
        matches: r.matches.map(m => { const vs = mvpBy.get(String(m.id)) ?? []; return {match_id: m.id, votable: !!m.verified, ballots: vs.length, tally: tally(vs, v => String(v.player_id))}; }),
        team: {ballots: ts.length, tally: tally(ts, v => (v.player_ids ?? []).map(String))}};
    }),
    fixtures: fx, leaderboard, round_leaderboard: roundScores.size ? {round_no: lastRound, rows: rank(roundScores.get(lastRound))} : null, fans: scores.size};
}

const publicProfile = p => ({name: p.nickname ?? '', avatar: p.avatar, team: p.team_code ?? '', hidden: !!p.hidden});

// Votes, pronostics et profil de l'appareil qui demande (jamais mis en cache).
async function mine(store, salt, fanId, q, mail = null) {
  if (!FAN.test(fanId ?? '')) return [400, {error: 'Identifiant fan invalide'}];
  const [key, season] = await Promise.all([fanmail.profileKey(store, fanKey(salt, fanId)), seasonOf(store, q)]);
  const [mvp, team, preds, [profile], hasEmail] = await Promise.all([
    store.rows('fan_mvp_votes', {fan_key: key, season_code: season}, 'match_id,player_id'),
    store.rows('fan_team_votes', {fan_key: key, season_code: season}, 'round_no,player_ids'),
    store.rows('fan_predictions', {fan_key: key, season_code: season}, 'fixture_id,winner,margin'),
    profiles(store, {fan_key: key}),
    fanmail.linked(store, key),
  ]);
  return [200, {code: fanCode(key), season, profile: profile ? publicProfile(profile) : null, email: {on: !!mail, linked: hasEmail},
    mvp: Object.fromEntries(mvp.map(v => [String(v.match_id), String(v.player_id)])),
    team: Object.fromEntries(team.map(v => [String(v.round_no), (v.player_ids ?? []).map(String)])),
    predictions: Object.fromEntries(preds.map(p => [String(p.fixture_id), {winner: p.winner, margin: p.margin ?? null}]))}];
}

// Mini-ligues de l'appareil, et ligue où il est invité (jamais mis en cache).
async function leagues(store, salt, fanId, q) {
  if (!FAN.test(fanId ?? '')) return [400, {error: 'Identifiant fan invalide'}];
  const [key, season] = await Promise.all([fanmail.profileKey(store, fanKey(salt, fanId)), seasonOf(store, q)]);
  return fanleagues.list(store, key, season, q.code, leagueKit());
}
const leagueKit = () => ({scorePrediction, fanCode, saveProfile, profiles, publicNames});

// Plafond par adresse : au-delà de IP_CAP bulletins d'autres appareils sur la même cible, refus.
async function ipFull(store, table, filter, key, ip) {
  const rows = await store.rows(table, {...filter, ip_hash: ip}, 'fan_key');
  return rows.filter(r => r.fan_key !== key).length >= IP_CAP;
}

const bad = msg => [400, {error: msg}];

// Écritures : vote MVP, équipe type, pronostic, mini-ligues, profil et e-mail (tout fan) ; calendrier (espace pro seulement).
async function cast(store, salt, {fanId, ip, level, body, mail = null}, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {};
  if (b.action === 'fixture' || b.action === 'fixture-delete') return fixtureAdmin(store, level, b);
  if (b.action === 'profile-hide') return hideProfile(store, level, b);
  if (!FAN.test(fanId ?? '')) return bad('Identifiant fan invalide');
  const device = fanKey(salt, fanId), key = await fanmail.profileKey(store, device), iph = ipHash(salt, ip);
  if (b.action === 'profile') return saveProfile(store, key, iph, b, now);
  if (b.action === 'email-code') return fanmail.request(store, salt, mail, {device, key, iph, body: b}, now);
  if (b.action === 'email-verify') return fanmail.verify(store, salt, {device, key, body: b}, now);
  if (b.action === 'email-unlink') return fanmail.unlink(store, key);
  if (String(b.action).startsWith('league-')) return fanleagues.cast(store, {key, iph, body: b, now}, leagueKit());
  if (b.action === 'erase') return fanmail.erase(store, device, key);
  if (b.action === 'mvp') {
    if (!ID.test(String(b.match_id ?? '')) || !ID.test(String(b.player_id ?? ''))) return bad('Vote invalide');
    const [m] = await store.rows('matches', {id: b.match_id, status: 'final'}, 'id,season_code,round_no,played_on,verified');
    if (!m) return [404, {error: 'Match introuvable'}];
    if (!m.verified) return [409, {error: 'Feuille de match pas encore validée : vote indisponible'}];
    const {rounds} = await seasonRounds(store, m.season_code, now);
    if (!rounds.find(r => r.round_no === m.round_no)?.open) return [409, {error: 'Les votes de cette journée sont clos'}];
    const ps = await store.rows('player_stats', {match_id: m.id, played: true}, 'player_id');
    if (!ps.some(p => String(p.player_id) === String(b.player_id))) return bad('Ce joueur n’a pas joué ce match');
    if (await ipFull(store, 'fan_mvp_votes', {match_id: m.id}, key, iph)) return [429, {error: 'Trop de votes depuis cette connexion pour ce match'}];
    await store.upsert('fan_mvp_votes', {match_id: m.id, fan_key: key, season_code: m.season_code, round_no: m.round_no, player_id: b.player_id, ip_hash: iph, updated_at: new Date(now).toISOString()}, 'match_id,fan_key');
    return [200, {ok: true}];
  }
  if (b.action === 'team') {
    const round = Number(b.round_no), ids = Array.isArray(b.player_ids) ? b.player_ids.map(String) : [];
    if (!SEASON.test(String(b.season ?? '')) || !Number.isInteger(round) || round < 1) return bad('Journée invalide');
    if (ids.length !== TEAM_SIZE || new Set(ids).size !== TEAM_SIZE || !ids.every(x => ID.test(x))) return bad('Choisis exactement ' + TEAM_SIZE + ' joueurs différents');
    const {rounds} = await seasonRounds(store, b.season, now), r = rounds.find(x => x.round_no === round);
    if (!r) return [404, {error: 'Journée introuvable'}];
    if (!r.open) return [409, {error: 'Les votes de cette journée sont clos'}];
    const ok = new Set();
    for (const m of r.matches.filter(x => x.verified)) for (const p of await store.rows('player_stats', {match_id: m.id, played: true}, 'player_id')) ok.add(String(p.player_id));
    if (!ids.every(x => ok.has(x))) return bad('Un des joueurs n’a pas joué cette journée');
    const target = {season_code: b.season, round_no: round};
    if (await ipFull(store, 'fan_team_votes', target, key, iph)) return [429, {error: 'Trop de votes depuis cette connexion pour cette journée'}];
    await store.upsert('fan_team_votes', {...target, fan_key: key, player_ids: ids, ip_hash: iph, updated_at: new Date(now).toISOString()}, 'season_code,round_no,fan_key');
    return [200, {ok: true}];
  }
  if (b.action === 'predict') {
    const margin = b.margin == null || b.margin === '' ? null : Number(b.margin);
    if (!ID.test(String(b.fixture_id ?? '')) || !['home', 'away'].includes(b.winner)) return bad('Pronostic invalide');
    if (margin != null && (!Number.isInteger(margin) || margin < 1 || margin > 60)) return bad('Écart entre 1 et 60 points');
    const [f] = await store.rows('fixtures', {id: b.fixture_id}, 'id,season_code,tipoff_at');
    if (!f) return [404, {error: 'Match à venir introuvable'}];
    if (now >= Date.parse(f.tipoff_at)) return [409, {error: 'Pronostics clos : le match a commencé'}];
    if (await ipFull(store, 'fan_predictions', {fixture_id: f.id}, key, iph)) return [429, {error: 'Trop de pronostics depuis cette connexion pour ce match'}];
    await store.upsert('fan_predictions', {fixture_id: f.id, fan_key: key, season_code: f.season_code, winner: b.winner, margin, ip_hash: iph, updated_at: new Date(now).toISOString()}, 'fixture_id,fan_key');
    return [200, {ok: true}];
  }
  return bad('Action inconnue');
}

// Profil : pseudo (facultatif, unique), avatar et club. Un pseudo masqué par l'administration le reste après un changement.
async function saveProfile(store, key, iph, b, now) {
  const nick = checkNickname(b.name), avatar = String(b.avatar ?? 'ball'), team = String(b.team ?? '');
  if (nick.error) return [400, nick];
  if (!AVATARS.includes(avatar)) return bad('Avatar inconnu');
  if (team && (!TEAM.test(team) || !(await store.rows('teams', {code: team}, 'code')).length)) return bad('Équipe inconnue');
  const [same, near] = await Promise.all([
    nick.key ? store.rows('fan_profiles', {nick_key: nick.key}, 'fan_key') : [],
    store.rows('fan_profiles', {ip_hash: iph}, 'fan_key,updated_at'),
  ]);
  if (same.some(p => p.fan_key !== key)) return [409, {error: 'Ce pseudo est déjà pris', code: 'nick_taken'}];
  if (near.filter(p => p.fan_key !== key && now - Date.parse(p.updated_at) < DAY).length >= IP_CAP) return [429, {error: 'Trop de profils créés depuis cette connexion aujourd’hui', code: 'nick_limit'}];
  await store.upsert('fan_profiles', {fan_key: key, nickname: nick.nickname, nick_key: nick.key, avatar, team_code: team || null, ip_hash: iph, updated_at: new Date(now).toISOString()}, 'fan_key');
  const [p] = await store.rows('fan_profiles', {fan_key: key}, PROFILE);
  return [200, {ok: true, profile: publicProfile(p)}];
}

// Pseudo masqué (ou rétabli) dans le classement public, à partir du code du fan.
async function hideProfile(store, level, b) {
  if (level !== 'admin') return [401, {error: 'Réservé à l’administration du site'}];
  const rows = (await store.rows('fan_profiles', {}, PROFILE)).filter(p => fanCode(p.fan_key) === b.code);
  if (!rows.length) return [404, {error: 'Profil introuvable'}];
  for (const p of rows) await store.update('fan_profiles', {fan_key: p.fan_key}, {hidden: b.hidden !== false});
  return [200, {ok: true}];
}

// Calendrier des matchs à venir, tenu depuis l'espace pro (heure saisie en heure de Tunis).
async function fixtureAdmin(store, level, b) {
  if (level !== 'admin') return [401, {error: 'Réservé à l’administration du site'}];
  if (b.action === 'fixture-delete') {
    if (!ID.test(String(b.id ?? ''))) return bad('Match invalide');
    const used = await store.rows('fan_predictions', {fixture_id: b.id}, 'fan_key');
    if (used.length) return [409, {error: 'Des pronostics existent déjà pour ce match : il ne peut plus être supprimé'}];
    await store.remove('fixtures', {id: b.id});
    return [200, {ok: true}];
  }
  const round = Number(b.round_no), t = Date.parse(String(b.tipoff_at ?? ''));
  if (!SEASON.test(String(b.season ?? '')) || !Number.isInteger(round) || round < 1 || round > 99) return bad('Saison ou journée invalide');
  if (!TEAM.test(String(b.home_team ?? '')) || !TEAM.test(String(b.away_team ?? '')) || b.home_team === b.away_team) return bad('Équipes invalides');
  if (!Number.isFinite(t)) return bad('Date et heure invalides');
  const teams = new Set((await store.rows('teams', {}, 'code')).map(x => x.code));
  if (!teams.has(b.home_team) || !teams.has(b.away_team)) return bad('Équipe inconnue');
  await store.upsert('fixtures', {season_code: b.season, round_no: round, home_team: b.home_team, away_team: b.away_team, tipoff_at: new Date(t).toISOString(), time_tbc: b.time_tbc === true}, 'season_code,round_no,home_team,away_team');
  return [200, {ok: true}];
}

module.exports = {results, mine, leagues, cast, scorePrediction, roundCloses, fanKey, ipHash, fanCode, AVATARS, VOTE_DAYS, IP_CAP, TEAM_SIZE, POINTS};
