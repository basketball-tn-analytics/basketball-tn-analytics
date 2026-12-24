// Pseudos des fans, affichés dans le classement public : format, noms réservés et mots refusés (FR, AR, EN).
// Un filtre ne voit pas tout : l'administration peut masquer un pseudo depuis le classement (action 'profile-hide').
'use strict';

const FORMAT = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]{1,15}$/u;
const LEET = {0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't'};
// Forme comparée : sans accents ni signes, lettres arabes unifiées.
const base = s => s.normalize('NFKD').toLowerCase().replace(/[\p{M}\u0640]/gu, '').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const nickKey = s => base(s).replace(/[^\p{L}\p{N}]/gu, '');
const letters = s => base(s).replace(/[013457]/g, d => LEET[d]).replace(/[^\p{L}]/gu, '').replace(/(.)\1+/gu, '$1');

const RESERVED = ['hoopsalla', 'admin', 'moderat', 'officiel', 'official', 'هوبسله', 'الاداره'].map(letters);
// Refusés où qu'ils soient dans le pseudo.
const ANYWHERE = ['connard', 'connasse', 'salope', 'encule', 'enfoire', 'batard', 'niquer', 'niquetamere', 'putain', 'negre', 'nigger', 'nigga', 'fuck', 'bitch', 'asshole', 'faggot', 'hitler', 'قحب', 'شرموط', 'منيوك'].map(letters);
// Refusés seulement comme mot entier (sinon des noms ordinaires seraient bloqués).
const WHOLE = new Set(['con', 'pute', 'pd', 'nique', 'merde', 'bite', 'sex', 'sexe', 'porn', 'porno', 'shit', 'cunt', 'dick', 'nazi', 'miboun', 'tahan', 'nayek', 'zebi', 'زبي', 'نيك', 'طحان', 'كلب', 'حمار', 'خرا'].map(letters));

const refused = (text, all = letters(text)) => RESERVED.some(w => all.includes(w)) || ANYWHERE.some(w => all.includes(w)) || WHOLE.has(all) || text.split(/[ _.'’&!-]+/).some(w => WHOLE.has(letters(w)));

// Renvoie {nickname, key}, ou {error, code} quand le pseudo est refusé. Chaîne vide : pas de pseudo.
function checkNickname(raw) {
  const nickname = String(raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!nickname) return {nickname: null, key: null};
  const key = nickKey(nickname), all = letters(nickname);
  if (!FORMAT.test(nickname) || key.length < 2 || !/\p{L}/u.test(nickname) || (nickname.match(/\p{N}/gu) ?? []).length > 5) return {error: 'Pseudo : 2 à 16 lettres ou chiffres (5 chiffres au plus)', code: 'nick_format'};
  // « Fan A1B2C » est le code donné par le site : un pseudo ne peut pas l'imiter.
  if (/^fan[0-9a-f]{5}$/.test(key) || refused(nickname, all)) return {error: 'Ce pseudo n’est pas autorisé', code: 'nick_refused'};
  return {nickname, key};
}

// Nom d'une mini-ligue, montré aux invités : mêmes mots refusés que pour un pseudo. Renvoie {name} ou {error, code}.
const LEAGUE_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.'’&!-]{1,23}$/u;
function checkLeagueName(raw) {
  const name = String(raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!LEAGUE_NAME.test(name) || !/\p{L}/u.test(name) || (name.match(/\p{N}/gu) ?? []).length > 5) return {error: 'Nom de ligue : 2 à 24 lettres ou chiffres (5 chiffres au plus)', code: 'league_format'};
  return refused(name) ? {error: 'Ce nom de ligue n’est pas autorisé', code: 'league_refused'} : {name};
}

module.exports = {checkNickname, checkLeagueName, nickKey};
