// Bêta privée de l'espace public : code testeur (BETA_CODE) et avis des testeurs.
// - Si PUBLIC_ACCESS=1 et BETA_CODE défini, l'espace public ne répond qu'aux navigateurs qui ont saisi le code :
//   un cookie HttpOnly btn_beta porte une empreinte du code (jamais le code lui-même). Changer BETA_CODE dans Vercel
//   ferme l'accès à tous les testeurs déjà entrés. Les accès pro, club et administrateur ne sont pas concernés.
// - Les avis (bug, donnée fausse, idée…) vont dans la table beta_feedback, lue seulement par l'administration.
'use strict';
const {createHmac, randomUUID, timingSafeEqual} = require('node:crypto');

const COOKIE = 'btn_beta';
const MAX_AGE = 90 * 24 * 3600;
const KINDS = ['bug', 'donnee', 'idee', 'autre'];
const STATUSES = ['nouveau', 'vu', 'traite'];
const DAILY_CAP = 15;
const FEEDBACK_COLS = 'id,created_at,kind,message,contact,page,lang,level,user_agent,status';

const code = (env = process.env) => { const c = String(env.BETA_CODE || '').trim(); return c.length >= 4 ? c : ''; };
const fingerprint = c => createHmac('sha256', c).update('btn-beta-v1').digest('hex').slice(0, 40);
function cookies(req) {
  const out = {};
  for (const part of String(req.headers?.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return out;
}
function same(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); }

// Le navigateur a-t-il saisi le bon code ? (toujours vrai si aucun code n'est demandé)
function admitted(req, env = process.env) { const c = code(env); return !c || same(cookies(req)[COOKIE] || '', fingerprint(c)); }
// Le code est-il exigé pour l'espace public ?
const required = (env = process.env) => Boolean(code(env)) && env.PUBLIC_ACCESS === '1';
// Bandeau « Bêta » et formulaire d'avis : avec un code testeur, ou si BETA_FEEDBACK=1 (bêta ouverte à tous).
const enabled = (env = process.env) => Boolean(code(env)) || env.BETA_FEEDBACK === '1';
const state = (req, env = process.env) => ({beta: enabled(env), required: required(env), admitted: admitted(req, env)});

const cookieHeader = (value, maxAge) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
// Saisie du code : renvoie [statut, corps, Set-Cookie?].
function enter(body, env = process.env) {
  const c = code(env);
  if (!c) return [409, {error: 'Aucun code testeur n’est demandé'}];
  const given = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!given || given.length > 128 || !same(given.toLowerCase(), c.toLowerCase())) return [401, {error: 'Code testeur incorrect'}];
  return [200, {ok: true}, cookieHeader(fingerprint(c), MAX_AGE)];
}
const leave = () => [200, {ok: true}, cookieHeader('', 0)];

const clean = (s, max) => typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '';
const day = now => new Date(now).toISOString().slice(0, 10);
const ipHash = (salt, ip) => createHmac('sha256', salt).update('beta-ip:' + (ip || 'inconnue')).digest('hex').slice(0, 32);

// Nouvel avis d'un testeur (tout niveau d'accès). Plafond par adresse IP et par jour.
async function feedback(store, salt, {body, ip, level, userAgent}, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {};
  if (!KINDS.includes(b.kind)) return [400, {error: 'Type d’avis invalide'}];
  const message = clean(b.message, 2000);
  if (message.length < 5) return [400, {error: 'Message trop court'}];
  const ih = ipHash(salt, ip), d = day(now);
  const today = await store.rows('beta_feedback', {ip_hash: ih, day: d}, 'id');
  if (today.length >= DAILY_CAP) return [429, {error: 'Merci ! Trop d’avis envoyés aujourd’hui depuis cette connexion, réessaie demain.'}];
  await store.upsert('beta_feedback', {
    id: randomUUID(), created_at: new Date(now).toISOString(), day: d, kind: b.kind, message,
    contact: clean(b.contact, 200) || null, page: clean(b.page, 300) || null, lang: ['fr', 'ar', 'en'].includes(b.lang) ? b.lang : null,
    level: clean(level, 20) || null, user_agent: clean(userAgent, 300) || null, ip_hash: ih, status: 'nouveau',
  }, 'id');
  return [200, {ok: true}];
}

// Administration : liste (la plus récente d'abord) et changement de statut.
async function list(store) {
  const rows = await store.rows('beta_feedback', {}, FEEDBACK_COLS);
  return rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
async function setStatus(store, body) {
  const id = typeof body?.id === 'string' ? body.id : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return [400, {error: 'Avis inconnu'}];
  if (!STATUSES.includes(body.status)) return [400, {error: 'Statut invalide'}];
  const found = await store.rows('beta_feedback', {id}, 'id');
  if (!found.length) return [404, {error: 'Avis inconnu'}];
  await store.update('beta_feedback', {id}, {status: body.status});
  return [200, {ok: true}];
}

module.exports = {COOKIE, KINDS, STATUSES, DAILY_CAP, code, fingerprint, admitted, required, enabled, state, enter, leave, feedback, list, setStatus};
