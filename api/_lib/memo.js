// Lectures publiques gardées quelques secondes en mémoire et partagées entre requêtes simultanées :
// une adresse modifiée (paramètre inventé) évite le cache du CDN, mais ne relance pas les lectures de la base.
// Réservé aux réponses publiques : le pro et l'administration lisent toujours la base.
'use strict';
const TTL = 60000, MAX_KEYS = 50;
const cache = new Map();

function memo(key, load, now = Date.now()) {
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value;
  if (cache.size >= MAX_KEYS) cache.delete(cache.keys().next().value);
  const entry = {until: now + TTL, value: Promise.resolve().then(load)};
  cache.delete(key); cache.set(key, entry);
  // Un échec n'est jamais gardé.
  entry.value.catch(() => { if (cache.get(key) === entry) cache.delete(key); });
  return entry.value;
}
module.exports = {memo, TTL, MAX_KEYS, _reset: () => cache.clear()};
