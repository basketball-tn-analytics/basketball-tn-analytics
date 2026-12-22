// Limite des essais de mot de passe (espace pro, administration, comptes clubs, code testeur), par adresse IP.
// Le compteur vit dans Supabase (fonction auth_attempt, table auth_attempts), partagé par toutes les instances ;
// si la base ne répond pas ou si la migration n'est pas appliquée, un compteur en mémoire prend le relais.
// L'adresse n'est jamais enregistrée : seulement son empreinte (HMAC).
'use strict';
const {createHmac} = require('node:crypto');

const WINDOW = 15 * 60;      // secondes
const MAX = 10;              // essais ratés par fenêtre et par adresse
const MESSAGE = 'Trop de tentatives, réessaie dans quelques minutes';

const clientIp = req => String(req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim();
const digest = s => createHmac('sha256', process.env.FAN_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || 'local').update(s).digest('hex').slice(0, 32);
const keyOf = (realm, ip) => realm + ':' + digest('essais:' + (ip || 'inconnue'));

const memory = new Map();
function local(key, add, now) {
  let e = memory.get(key);
  if (!e || e.until <= now) e = {until: now + WINDOW * 1000, fails: 0};
  e.fails += add;
  if (add) {
    if (memory.size >= 5000) for (const [k, v] of memory) if (v.until <= now) memory.delete(k);
    if (memory.size >= 5000) memory.delete(memory.keys().next().value);
    memory.set(key, e);
  }
  return e.fails;
}

// Essais ratés de la fenêtre en cours, après en avoir ajouté `add` (0 pour seulement lire).
async function hit(store, realm, ip, add, now = Date.now()) {
  const key = keyOf(realm, ip), here = local(key, add, now);
  if (!store?.attempt) return here;
  try { return Math.max(here, Number(await store.attempt(key, WINDOW, add)) || 0); }
  catch (e) { console.error('Limite des essais : compteur en mémoire (' + e.message + ')'); return here; }
}
// Un essai raté de plus : vrai si l'adresse a dépassé la limite.
const failed = async (store, realm, ip, now) => await hit(store, realm, ip, 1, now) > MAX;
// L'adresse est-elle bloquée ? À vérifier aussi pour un BON mot de passe, sinon le blocage ne sert à rien.
const blocked = async (store, realm, ip, now) => await hit(store, realm, ip, 0, now) >= MAX;

module.exports = {WINDOW, MAX, MESSAGE, clientIp, digest, keyOf, hit, failed, blocked, _reset: () => memory.clear()};
