// Actualités officielles de la Fédération tunisienne de basketball (FTBB), lues sur ses flux RSS publics
// (robots.txt du site : accès autorisé). On ne garde que le titre, la date, la catégorie et le lien :
// ni texte, ni image, ni pièce jointe ne sont recopiés, le lecteur lit l'article sur le site de la FTBB.
// Les listes de joueurs convoqués (souvent mineurs) restent donc sur le site d'origine.
'use strict';

const FEEDS = ['https://www.ftbb.org.tn/feed/', 'https://www.ftbb.org.tn/category/communiques/feed/'];
const HOST = 'www.ftbb.org.tn';
const MAX = 30;
const TTL = 30 * 60 * 1000;

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '};
function decode(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => safeChar(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ').trim();
}
const safeChar = n => n > 31 && n < 0x110000 ? String.fromCodePoint(n) : '';
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>')); return m ? m[1] : ''; };

// Lien accepté seulement s'il pointe vers le site de la FTBB en https.
function ftbbUrl(v) {
  try { const u = new URL(decode(v)); if (u.protocol === 'https:' && u.hostname === HOST && u.href.length <= 400) return u.href; } catch {}
  return '';
}
const CATEGORIES = {'actualités': 'actualites', 'actualites': 'actualites', 'communiqués': 'communiques', 'communiques': 'communiques'};

// Flux RSS -> éléments {url, title, lang, date, category}, sans doublon de lien.
function parseRss(xml) {
  const out = [];
  for (const m of String(xml ?? '').matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const url = ftbbUrl(tag(it, 'link'));
    const title = decode(tag(it, 'title')).slice(0, 220);
    const t = Date.parse(decode(tag(it, 'pubDate')));
    if (!url || title.length < 3 || !Number.isFinite(t)) continue;
    const cats = [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(c => CATEGORIES[decode(c[1]).toLowerCase()]).filter(Boolean);
    out.push({url, title, lang: /[\u0600-\u06ff]/.test(title) ? 'ar' : 'fr', date: new Date(t).toISOString(), category: cats[0] ?? 'actualites'});
  }
  return out;
}

// Fusion de plusieurs flux : un lien n'apparaît qu'une fois, du plus récent au plus ancien.
function merge(lists) {
  const seen = new Map();
  for (const it of lists.flat()) if (!seen.has(it.url)) seen.set(it.url, it);
  return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX);
}

// Lecture des flux avec un cache en mémoire de 30 minutes (le CDN garde aussi la réponse).
// Un flux en panne n'efface pas les éléments déjà connus.
let memo = {at: 0, items: []};
async function officialNews(fetchText = defaultFetch, now = Date.now()) {
  if (memo.items.length && now - memo.at < TTL) return {items: memo.items, source: 'https://' + HOST + '/'};
  const results = await Promise.allSettled(FEEDS.map(u => fetchText(u).then(parseRss)));
  const ok = results.filter(r => r.status === 'fulfilled').map(r => r.value);
  if (!ok.length) { if (memo.items.length) return {items: memo.items, source: 'https://' + HOST + '/', stale: true}; throw Error('Flux FTBB indisponible'); }
  memo = {at: now, items: merge([...ok, memo.items])};
  return {items: memo.items, source: 'https://' + HOST + '/'};
}
async function defaultFetch(url) {
  const r = await fetch(url, {headers: {Accept: 'application/rss+xml, application/xml', 'User-Agent': 'basketball-tn-analytics (fil des actualites officielles)'}, signal: AbortSignal.timeout(8000)});
  if (!r.ok) throw Error('HTTP ' + r.status);
  const text = await r.text();
  if (text.length > 3000000) throw Error('Flux trop long');
  return text;
}
const resetOfficial = () => { memo = {at: 0, items: []}; };

module.exports = {FEEDS, parseRss, merge, officialNews, resetOfficial, decode};
