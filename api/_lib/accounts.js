// Comptes de l'espace pro (Supabase Auth) : connexion e-mail + mot de passe, vérification du jeton,
// abonnement actif de l'organisation, gestion des organisations et des membres par l'administrateur.
// Logique pure : le stockage (store) et le client Auth (auth) sont injectés, pour les tests.
'use strict';
const {randomUUID} = require('node:crypto');

// Formules : nombre de comptes par défaut et accès aux modules « Performance » (coaching, modèles).
const PLANS = {
  essentiel: {seats: 3, perf: false},
  performance: {seats: 8, perf: true},
  recruteur: {seats: 1, perf: false},
  media: {seats: 5, perf: true},
  pilote: {seats: 5, perf: true},
};
const ROLES = ['responsable', 'entraineur', 'analyste', 'dirigeant'];
const KINDS = ['club', 'recruteur', 'media', 'federation'];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ORG_COLS = 'id,name,kind,team_code,plan,seats,starts_on,ends_on,active,notes,created_at,updated_at';

const today = now => new Date(now).toISOString().slice(0, 10);
const isActive = (org, now) => !!org && org.active !== false && String(org.starts_on ?? '') <= today(now) && (!org.ends_on || String(org.ends_on) >= today(now));
const goodPassword = p => typeof p === 'string' && p.length >= 10 && p.length <= 128;

// Abonnement actif d'un utilisateur : la meilleure de ses organisations actives (Performance d'abord).
async function membershipOf(store, userId, now = Date.now()) {
  const ms = await store.rows('memberships', {user_id: userId}, 'org_id,role');
  let best = null;
  for (const m of ms) {
    const [org] = await store.rows('organizations', {id: m.org_id}, ORG_COLS);
    if (!isActive(org, now)) continue;
    const perf = !!PLANS[org.plan]?.perf;
    if (!best || (perf && !best.perf)) best = {org: {id: org.id, name: org.name, kind: org.kind, team_code: org.team_code ?? null, plan: org.plan, ends_on: org.ends_on ?? null}, role: m.role, perf};
  }
  return best;
}

// Cache court des jetons vérifiés (évite un appel Auth à chaque requête).
const cache = new Map();
async function verify({store, auth}, token, now = Date.now()) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return null;
  const hit = cache.get(token);
  if (hit && hit.until > now) return hit.value;
  const user = await auth.getUser(token);
  const value = user?.id ? await membershipOf(store, user.id, now) : null;
  if (value) value.email = user.email ?? null;
  if (cache.size > 500) cache.clear();
  cache.set(token, {until: now + 60000, value});
  return value;
}

// Limite simple des tentatives de connexion par adresse IP (mémoire de l'instance).
const tries = new Map();
function tooMany(ip, now = Date.now()) {
  const key = String(ip || '?'), w = tries.get(key)?.filter(t => t > now - 600000) ?? [];
  w.push(now); tries.set(key, w);
  if (tries.size > 5000) tries.clear();
  return w.length > 10;
}

const session = (s, m) => ({access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? null, account: {...m.org, role: m.role, perf: m.perf, email: s.user?.email ?? null}});

// POST /api/auth : connexion, renouvellement, changement de mot de passe, déconnexion. Renvoie [statut, corps].
async function authAction({store, auth}, {body, token, ip}, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {};
  if (b.action === 'login') {
    const email = String(b.email ?? '').trim().toLowerCase(), password = b.password;
    if (!EMAIL.test(email) || typeof password !== 'string' || !password || password.length > 128) return [400, {error: 'E-mail ou mot de passe invalide'}];
    if (tooMany(ip, now)) return [429, {error: 'Trop de tentatives, réessaie dans quelques minutes'}];
    const s = await auth.signIn(email, password);
    if (!s?.access_token || !s.user?.id) return [401, {error: 'E-mail ou mot de passe incorrect'}];
    const m = await membershipOf(store, s.user.id, now);
    if (!m) return [403, {error: 'Aucun abonnement actif pour ce compte'}];
    return [200, session(s, m)];
  }
  if (b.action === 'refresh') {
    if (typeof b.refresh_token !== 'string' || b.refresh_token.length < 8 || b.refresh_token.length > 512) return [400, {error: 'Session invalide'}];
    const s = await auth.refresh(b.refresh_token);
    if (!s?.access_token || !s.user?.id) return [401, {error: 'Session expirée'}];
    const m = await membershipOf(store, s.user.id, now);
    if (!m) return [403, {error: 'Aucun abonnement actif pour ce compte'}];
    return [200, session(s, m)];
  }
  if (b.action === 'password') {
    if (!token) return [401, {error: 'Connexion requise'}];
    if (!goodPassword(b.password)) return [400, {error: 'Mot de passe : 10 caractères au moins'}];
    const user = await auth.getUser(token);
    if (!user?.id) return [401, {error: 'Session expirée'}];
    await auth.updateOwnPassword(token, b.password);
    return [200, {ok: true}];
  }
  if (b.action === 'logout') {
    if (token) { cache.delete(token); await auth.signOut(token).catch(() => {}); }
    return [200, {ok: true}];
  }
  return [400, {error: 'Action inconnue'}];
}

// GET /api/accounts (administrateur) : organisations, membres et e-mails.
async function listAccounts({store, auth}, now = Date.now()) {
  const [orgs, members, users] = await Promise.all([store.rows('organizations', {}, ORG_COLS), store.rows('memberships', {}, 'org_id,user_id,role,created_at'), auth.listUsers()]);
  const byId = new Map(users.map(u => [u.id, u]));
  return {
    plans: PLANS, roles: ROLES, kinds: KINDS,
    organizations: orgs.sort((a, b) => a.name.localeCompare(b.name)).map(o => ({...o, active_now: isActive(o, now), members: members.filter(m => m.org_id === o.id).map(m => ({user_id: m.user_id, role: m.role, email: byId.get(m.user_id)?.email ?? null, last_sign_in_at: byId.get(m.user_id)?.last_sign_in_at ?? null}))})),
  };
}

// POST /api/accounts (administrateur). Renvoie [statut, corps].
async function adminAction({store, auth}, body, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {}, bad = msg => [400, {error: msg}];
  if (b.action === 'org-save') {
    const id = b.id ? String(b.id) : randomUUID();
    if (!UUID.test(id)) return bad('Organisation invalide');
    const name = String(b.name ?? '').trim();
    if (name.length < 2 || name.length > 120) return bad('Nom : 2 à 120 caractères');
    if (!KINDS.includes(b.kind)) return bad('Type invalide');
    if (!PLANS[b.plan]) return bad('Formule invalide');
    const seats = b.seats == null || b.seats === '' ? PLANS[b.plan].seats : Number(b.seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 50) return bad('Nombre de comptes : 1 à 50');
    for (const k of ['starts_on', 'ends_on']) if (b[k] && !DATE.test(String(b[k]))) return bad('Date invalide');
    if (b.team_code && !/^[A-Z0-9-]{2,12}$/.test(String(b.team_code))) return bad('Club invalide');
    const notes = b.notes ? String(b.notes).slice(0, 1000) : null;
    await store.upsert('organizations', {id, name, kind: b.kind, team_code: b.team_code || null, plan: b.plan, seats, starts_on: b.starts_on || today(now), ends_on: b.ends_on || null, active: b.active !== false, notes, updated_at: new Date(now).toISOString()}, 'id');
    return [200, {ok: true, id}];
  }
  if (b.action === 'member-add') {
    if (!UUID.test(String(b.org_id ?? ''))) return bad('Organisation invalide');
    const [org] = await store.rows('organizations', {id: b.org_id}, ORG_COLS);
    if (!org) return [404, {error: 'Organisation introuvable'}];
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return bad('E-mail invalide');
    if (!ROLES.includes(b.role)) return bad('Rôle invalide');
    const members = await store.rows('memberships', {org_id: org.id}, 'user_id');
    let user = (await auth.listUsers()).find(u => String(u.email).toLowerCase() === email);
    if (user && members.some(m => m.user_id === user.id)) { await store.upsert('memberships', {org_id: org.id, user_id: user.id, role: b.role}, 'org_id,user_id'); return [200, {ok: true, user_id: user.id, created: false}]; }
    if (members.length >= org.seats) return [409, {error: 'Tous les comptes de la formule sont utilisés (' + org.seats + ')'}];
    let created = false;
    if (!user) {
      if (!goodPassword(b.password)) return bad('Mot de passe provisoire : 10 caractères au moins');
      user = await auth.createUser(email, b.password);
      if (!user?.id) return [502, {error: 'Création du compte refusée par Supabase Auth'}];
      created = true;
    }
    await store.upsert('memberships', {org_id: org.id, user_id: user.id, role: b.role}, 'org_id,user_id');
    return [200, {ok: true, user_id: user.id, created}];
  }
  if (b.action === 'member-remove') {
    if (!UUID.test(String(b.org_id ?? '')) || !UUID.test(String(b.user_id ?? ''))) return bad('Membre invalide');
    await store.remove('memberships', {org_id: b.org_id, user_id: b.user_id});
    cache.clear();
    return [200, {ok: true}];
  }
  if (b.action === 'member-password') {
    if (!UUID.test(String(b.user_id ?? ''))) return bad('Membre invalide');
    if (!goodPassword(b.password)) return bad('Mot de passe : 10 caractères au moins');
    await auth.setPassword(b.user_id, b.password);
    return [200, {ok: true}];
  }
  return bad('Action inconnue');
}

// Client Supabase Auth (GoTrue) côté serveur, avec la clé service. Aucune clé n'est envoyée au navigateur.
function supabaseAuth() {
  const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key} = process.env;
  const base = SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/';
  const admin = key.startsWith('sb_secret_') ? {} : {Authorization: 'Bearer ' + key};
  const call = async (path, {method = 'GET', body, bearer, asAdmin} = {}) => {
    const headers = {apikey: key, 'Content-Type': 'application/json', ...(bearer ? {Authorization: 'Bearer ' + bearer} : asAdmin ? admin : {})};
    const r = await fetch(base + path, {method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000)});
    const json = await r.json().catch(() => null);
    return r.ok ? json : (r.status >= 500 ? Promise.reject(Error('Auth ' + r.status)) : null);
  };
  return {
    signIn: (email, password) => call('token?grant_type=password', {method: 'POST', body: {email, password}}),
    refresh: refresh_token => call('token?grant_type=refresh_token', {method: 'POST', body: {refresh_token}}),
    getUser: token => call('user', {bearer: token}),
    updateOwnPassword: (token, password) => call('user', {method: 'PUT', bearer: token, body: {password}}),
    signOut: token => call('logout', {method: 'POST', bearer: token}),
    async listUsers() {
      const out = [];
      for (let page = 1; page <= 20; page++) {
        const j = await call('admin/users?page=' + page + '&per_page=200', {asAdmin: true});
        const users = j?.users ?? [];
        out.push(...users.map(u => ({id: u.id, email: u.email, last_sign_in_at: u.last_sign_in_at ?? null})));
        if (users.length < 200) break;
      }
      return out;
    },
    createUser: (email, password) => call('admin/users', {method: 'POST', asAdmin: true, body: {email, password, email_confirm: true}}),
    setPassword: (id, password) => call('admin/users/' + id, {method: 'PUT', asAdmin: true, body: {password}}),
  };
}

module.exports = {PLANS, ROLES, KINDS, isActive, membershipOf, verify, authAction, listAccounts, adminAction, supabaseAuth, _reset: () => { cache.clear(); tries.clear(); }};
