// Mini-ligues de pronostics entre amis : création, invitation par un code, classement des membres.
// Les points comptent pour les matchs dont le coup d'envoi suit la création de la ligue, avec le barème général :
// un ami arrivé plus tard garde les points de ses pronostics déjà faits depuis cette date.
// `kit` vient de fans.js : {scorePrediction, fanCode, saveProfile, profiles}. Aucune clé de fan ne sort d'ici.
'use strict';
const {randomInt} = require('node:crypto');
const {checkLeagueName} = require('./nickname.js');

const MEMBERS = 50;              // membres par ligue
const PER_FAN = 10;              // ligues par fan et par saison
const PER_IP = 30;               // créations par jour et par connexion (un opérateur mobile partage une adresse)
const DAY_SECONDS = 86400;
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';   // sans 0/O, 1/I/L
const CODE = /^[2-9A-HJKMNP-Z]{8}$/;
const LEAGUE = 'code,name,season_code,owner_key,created_at', MEMBER = 'code,fan_key,removed,joined_at';

const no = (status, code, error) => [status, {error, code}];
const cleanCode = raw => { const c = String(raw ?? '').toUpperCase().replace(/[\s-]/g, ''); return CODE.test(c) ? c : null; };
// Tables pas encore créées : l'espace fans marche sans les ligues.
const absent = e => /fan_league(s|_members) 404$/.test(e.message);

const find = async (store, code) => (await store.rows('fan_leagues', {code}, LEAGUE))[0] ?? null;
const membersOf = (store, code) => store.rows('fan_league_members', {code}, MEMBER);
const active = ms => ms.filter(m => !m.removed);

async function newCode(store) {
  for (let i = 0; i < 5; i++) {
    const code = Array.from({length: 8}, () => LETTERS[randomInt(LETTERS.length)]).join('');
    if (!(await find(store, code))) return code;
  }
  throw Error('Code de ligue indisponible');
}

// Classement des membres : saison depuis la création, et dernière journée jouée.
function board(league, members, {fixtures, played, predBy, who}, key, kit) {
  const since = Date.parse(league.created_at), counted = fixtures.filter(f => Date.parse(f.tipoff_at) >= since);
  const done = counted.filter(f => played.has(f)).sort((a, b) => String(a.tipoff_at).localeCompare(String(b.tipoff_at)));
  const lastRound = done.at(-1)?.round_no ?? null;
  const rows = members.map(m => {
    const s = {points: 0, played: 0, correct: 0, last: 0}, mine = predBy.get(m.fan_key);
    for (const f of done) {
      const p = mine?.get(String(f.id)), g = played.get(f), pts = p ? kit.scorePrediction(p, g.home_score, g.away_score) : null;
      if (pts == null) continue;
      s.points += pts; s.played++; s.correct += pts > 0; if (f.round_no === lastRound) s.last += pts;
    }
    return {code: kit.fanCode(m.fan_key), ...who.get(m.fan_key), ...s, ...(m.fan_key === league.owner_key ? {owner: true} : {}), ...(m.fan_key === key ? {me: true} : {}), joined: String(m.joined_at)};
  }).sort((a, b) => b.points - a.points || b.correct - a.correct || a.played - b.played || a.joined.localeCompare(b.joined));
  return {last_round: lastRound, rows: rows.map(({joined, ...r}) => r)};
}

// Ligues du fan pour une saison, avec leur classement ; `code` : ligue à laquelle il est invité.
async function list(store, key, season, code, kit) {
  try {
    const own = active(await store.rows('fan_league_members', {fan_key: key}, MEMBER));
    const leagues = (await Promise.all(own.map(m => find(store, m.code)))).filter(l => l && l.season_code === season).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const members = await Promise.all(leagues.map(async l => active(await membersOf(store, l.code))));
    let out = [];
    if (leagues.length) {
      const [fixtures, matches, preds, profiles] = await Promise.all([
        store.rows('fixtures', {season_code: season}, 'id,round_no,home_team,away_team,tipoff_at'),
        store.rows('matches', {season_code: season, status: 'final'}, 'id,round_no,home_team,away_team,home_score,away_score'),
        store.rows('fan_predictions', {season_code: season}, 'fixture_id,fan_key,winner,margin'),
        kit.profiles(store),
      ]);
      const id = g => [g.round_no, g.home_team, g.away_team].join('|'), final = new Map(matches.map(m => [id(m), m]));
      const played = new Map(fixtures.filter(f => final.has(id(f))).map(f => [f, final.get(id(f))]));
      const predBy = new Map();
      for (const p of preds) { if (!predBy.has(p.fan_key)) predBy.set(p.fan_key, new Map()); predBy.get(p.fan_key).set(String(p.fixture_id), p); }
      const data = {fixtures, played, predBy, who: kit.publicNames(profiles)};
      out = leagues.map((l, i) => ({code: l.code, name: l.name, created_at: l.created_at, owner: l.owner_key === key, ...board(l, members[i], data, key, kit)}));
    }
    return [200, {leagues: out, max: {members: MEMBERS, leagues: PER_FAN}, ...(code == null ? {} : {invite: await invite(store, code, key, kit)})}];
  } catch (e) { if (absent(e)) return [200, {leagues: [], off: true}]; throw e; }
}

// Ce qu'un invité voit avant de rejoindre : nom, nombre de membres et créateur. null : lien inconnu.
async function invite(store, raw, key, kit) {
  const code = cleanCode(raw), l = code && await find(store, code);
  if (!l) return null;
  const all = await membersOf(store, code), ms = active(all), names = kit.publicNames(await kit.profiles(store, {fan_key: l.owner_key}));
  return {code, name: l.name, season: l.season_code, members: ms.length, by: names.get(l.owner_key)?.name ?? null, joined: ms.some(m => m.fan_key === key), full: ms.length >= MEMBERS, removed: all.some(m => m.removed && m.fan_key === key)};
}
// Aperçu public d'un lien d'invitation (page /ligue/<code>) : nom et nombre de membres seulement.
async function publicInvite(store, raw) {
  const code = cleanCode(raw), l = code && await find(store, code);
  return l ? {code, name: l.name, members: active(await membersOf(store, code)).length} : null;
}

async function cast(store, {key, iph, body: b, now}, kit) {
  try { return await act(store, {key, iph, b, now}, kit); }
  catch (e) { if (absent(e)) return no(503, 'league_off', 'Mini-ligues indisponibles pour l’instant'); throw e; }
}
// Entre amis, chacun doit être reconnaissable : un pseudo est demandé à la première ligue.
async function named(store, {key, iph, b, now}, kit) {
  const [p] = await store.rows('fan_profiles', {fan_key: key}, 'nickname,avatar,team_code');
  if (p?.nickname) return null;
  if (!String(b.nick ?? '').trim()) return no(400, 'nick_format', 'Choisis un pseudo pour que tes amis te reconnaissent');
  const r = await kit.saveProfile(store, key, iph, {name: b.nick, avatar: p?.avatar, team: p?.team_code ?? b.team}, now);
  return r[0] === 200 ? null : r;
}
async function countOf(store, key, season) {
  const own = active(await store.rows('fan_league_members', {fan_key: key}, MEMBER));
  return (await Promise.all(own.map(m => find(store, m.code)))).filter(l => l?.season_code === season).length;
}
const TOO_MANY = () => no(409, 'league_max', `Tu es déjà dans ${PER_FAN} ligues`);

async function act(store, ctx, kit) {
  const {key, iph, b, now} = ctx;
  if (b.action === 'league-create') {
    const n = checkLeagueName(b.name);
    if (n.error) return [400, n];
    if (!(await store.rows('fixtures', {season_code: b.season}, 'id')).length) return no(400, 'league_season', 'Aucun match à pronostiquer pour cette saison');
    if (await countOf(store, key, b.season) >= PER_FAN) return TOO_MANY();
    const refused = await named(store, ctx, kit);
    if (refused) return refused;
    if (await store.attempt('ligue:' + iph, DAY_SECONDS, 1) > PER_IP) return no(429, 'league_limit', 'Trop de ligues créées depuis cette connexion aujourd’hui');
    const code = await newCode(store), at = new Date(now).toISOString();
    await store.upsert('fan_leagues', {code, name: n.name, season_code: b.season, owner_key: key, created_at: at}, 'code');
    await store.upsert('fan_league_members', {code, fan_key: key, removed: false, joined_at: at}, 'code,fan_key');
    return [200, {ok: true, code}];
  }
  const code = cleanCode(b.code), l = code && await find(store, code);
  if (!l) return no(404, 'league_unknown', 'Ligue introuvable');
  const all = await membersOf(store, code), ms = active(all), me = all.find(m => m.fan_key === key);
  if (b.action === 'league-join') {
    if (me?.removed) return no(403, 'league_removed', 'Le créateur de cette ligue t’en a retiré');
    if (me) return [200, {ok: true, code}];
    if (ms.length >= MEMBERS) return no(409, 'league_full', 'Cette ligue est complète');
    if (await countOf(store, key, l.season_code) >= PER_FAN) return TOO_MANY();
    const refused = await named(store, ctx, kit);
    if (refused) return refused;
    await store.upsert('fan_league_members', {code, fan_key: key, removed: false, joined_at: new Date(now).toISOString()}, 'code,fan_key');
    return [200, {ok: true, code}];
  }
  if (!me || me.removed) return no(403, 'league_unknown', 'Tu n’es pas dans cette ligue');
  if (b.action === 'league-leave') { await leave(store, l, key, ms); return [200, {ok: true}]; }
  if (l.owner_key !== key) return no(403, 'league_owner', 'Réservé au créateur de la ligue');
  if (b.action === 'league-delete') { await drop(store, code); return [200, {ok: true}]; }
  if (b.action === 'league-remove') {
    const who = ms.find(m => m.fan_key !== key && kit.fanCode(m.fan_key) === b.fan);
    if (!who) return no(404, 'league_unknown', 'Membre introuvable');
    await store.update('fan_league_members', {code, fan_key: who.fan_key}, {removed: true});
    return [200, {ok: true}];
  }
  return [400, {error: 'Action inconnue'}];
}

async function drop(store, code) { await store.remove('fan_league_members', {code}); await store.remove('fan_leagues', {code}); }
// Départ : le plus ancien membre restant reprend la ligue ; sans personne, elle disparaît.
async function leave(store, league, key, members) {
  const next = members.filter(m => m.fan_key !== key).sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)))[0];
  if (!next) return drop(store, league.code);
  if (league.owner_key === key) await store.update('fan_leagues', {code: league.code}, {owner_key: next.fan_key});
  await store.remove('fan_league_members', {code: league.code, fan_key: key});
}
// Effacement des données d'un fan : il quitte toutes ses ligues, toutes saisons confondues.
async function forget(store, key) {
  try {
    for (const m of await store.rows('fan_league_members', {fan_key: key}, MEMBER)) {
      const l = await find(store, m.code);
      if (l && !m.removed) await leave(store, l, key, active(await membersOf(store, m.code)));
      else await store.remove('fan_league_members', {code: m.code, fan_key: key});
    }
  } catch (e) { if (!absent(e)) throw e; }
}

module.exports = {MEMBERS, PER_FAN, PER_IP, CODE, cleanCode, list, publicInvite, cast, forget};
