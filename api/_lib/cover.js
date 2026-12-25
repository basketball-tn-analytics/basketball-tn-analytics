// Couverture de partage d'un article (Facebook, WhatsApp, X) : PNG 1200 × 630 avec le type, le titre et les logos des clubs.
// Dessinée à la demande depuis l'article publié : aucun fichier à préparer ni à envoyer.
// Polices, logos (PNG, le moteur ne lit pas le WebP) et marque : dossier cover/.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const {esc} = require('./pageshell.js');
// Facebook sur mobile recadre l'image en carré : tout le contenu tient dans la colonne centrale (SAFE), les côtés ne portent que le décor.
const W = 1200, H = 630, SAFE = 574, DIR = path.join(__dirname, 'cover');
const FONT = {fr: 'Barlow Condensed', en: 'Barlow Condensed', ar: 'Cairo'};
// Interligne et part de la hauteur de ligne au-dessus de la ligne de base.
const LINE = {fr: 1.04, en: 1.04, ar: 1.42}, RISE = {fr: .8, en: .8, ar: .98};
// Le moteur part toujours de gauche à droite : ces deux marques imposent le sens arabe (sigles et ponctuation à leur place).
const RTL = ['\u202b', '\u202c'];

let engine;
// Un échec de préparation n'est pas gardé : la demande suivante réessaie.
const ready = () => engine ??= (async () => {
  const {Resvg, initWasm} = require('@resvg/resvg-wasm');
  await initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  const fontBuffers = ['BarlowCondensed-ExtraBold.ttf', 'Cairo-ExtraBold.ttf'].map(f => new Uint8Array(fs.readFileSync(path.join(DIR, f))));
  return svg => new Resvg(svg, {font: {fontBuffers, loadSystemFonts: false, defaultFontFamily: 'Cairo'}});
})().catch(e => { engine = undefined; throw e; });

const uri = (type, buf) => 'data:' + type + ';base64,' + buf.toString('base64');
const file = f => { try { return fs.readFileSync(path.join(DIR, f)); } catch { return null; } };
const text = (s, {x, y, size, l, fill = '#fff', anchor = 'start'}) => '<text x="' + x + '" y="' + y + '" font-family="' + FONT[l] + '" font-weight="800" font-size="' + size + '" fill="' + fill + '" text-anchor="' + anchor + '">' + (l === 'ar' ? RTL[0] + esc(s) + RTL[1] : esc(s)) + '</text>';
const svg = body => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' + body + '</svg>';

// Largeur réelle du texte (ligatures arabes comprises), mesurée une fois en corps 100.
function measurer(render, l) {
  const seen = new Map();
  return s => {
    if (!seen.has(s)) { const r = render(svg(text(s, {x: 0, y: 200, size: 100, l}))), b = r.getBBox(); seen.set(s, b ? b.width : 0); b?.free?.(); r.free(); }
    return seen.get(s);
  };
}
// Coupe en lignes équilibrées : au plus `max` lignes, la plus longue la plus courte possible. null si impossible.
function wrap(words, width, limit, max) {
  const fill = lim => { const out = []; let cur = ''; for (const w of words) { const next = cur ? cur + ' ' + w : w; if (cur && width(next) > lim) { out.push(cur); cur = w; } else cur = next; } return [...out, cur]; };
  let best = fill(limit);
  if (best.length > max || best.some(x => width(x) > limit)) return null;
  for (let lo = 0, hi = limit, i = 0; i < 6; i++) { const mid = (lo + hi) / 2, t = fill(mid); if (t.length <= best.length && t.every(x => width(x) <= mid)) { best = t; hi = mid; } else lo = mid; }
  return best;
}
// Un tiret, un signe double ou un guillemet reste avec le mot qu'il suit ou qu'il ouvre ; une affiche (« CA – DSG ») ne se coupe pas.
const words = s => String(s).replace(/\s+/g, ' ').trim().replace(/\b([A-Z]{2,5}) – (?=[A-Z]{2,5}\b)/g, '$1\u00a0–\u00a0').replace(/ ([–—:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').split(' ');

function fit(title, width, l, boxH) {
  const ws = words(title);
  for (let size = l === 'ar' ? 76 : 96; size >= 28; size -= 2) {
    const max = Math.floor(boxH / (size * LINE[l])), lines = wrap(ws, width, SAFE / size * 100, max);
    if (lines) return {size, lines};
  }
  // Titre hors norme (160 caractères d'un seul tenant) : coupé plutôt que débordant.
  return {size: 28, lines: [String(title).slice(0, 40) + '…']};
}

// Clubs nommés dans le titre d'abord, dans le même ordre (« USM – CA » : USM puis CA).
const titleOrder = (codes, title) => { const at = c => { const i = String(title ?? '').search(new RegExp('\\b' + c + '\\b')); return i < 0 ? 999 : i; }; return [...codes].sort((a, b) => at(a) - at(b)); };

// Logos centrés, sur deux lignes au-delà de neuf.
function crestRows(codes) {
  const n = codes.length, per = n > 9 ? Math.ceil(n / 2) : n, gap = n <= 2 ? 24 : n <= 4 ? 16 : 8;
  const d = n ? Math.min(n <= 2 ? 140 : n <= 4 ? 120 : 88, Math.floor((SAFE - (per - 1) * gap) / per), n > 9 ? 70 : 140) : 0;
  const rows = []; for (let i = 0; i < n; i += per) rows.push(codes.slice(i, i + per));
  return {d, gap, rows, height: rows.length * (d + gap) - (n ? gap : 0)};
}

const COURT = '<g fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="4"><path d="M1200 60H1120A330 330 0 0 0 1120 570H1200"/><path d="M1060 239A76 76 0 0 0 1060 391"/></g><rect x="1060" y="215" width="144" height="200" fill="#E8203A" fill-opacity=".13" stroke="#fff" stroke-opacity=".09" stroke-width="4"/>';

function crests({d, gap, rows, height}, l) {
  return rows.map((row, j) => row.map((c, i) => {
    const w = row.length * (d + gap) - gap, k = l === 'ar' ? row.length - 1 - i : i;
    const x = (W - w) / 2 + k * (d + gap), y = H - 48 - height + j * (d + gap), s = d * .72, o = (d - s) / 2;
    return '<circle cx="' + (x + d / 2) + '" cy="' + (y + d / 2) + '" r="' + d / 2 + '" fill="#fff"/><image x="' + (x + o) + '" y="' + (y + o) + '" width="' + s + '" height="' + s + '" xlink:href="' + uri('image/png', file('clubs/' + c.toLowerCase() + '.png')) + '"/>';
  }).join('')).join('');
}

// a : article publié ; kind : libellé du type dans la langue ; logos : codes des clubs dont le logo peut être montré.
async function cover(a, l, {kind, logos = []}) {
  const render = await ready(), width = measurer(render, l), ar = l === 'ar';
  const codes = titleOrder(logos.filter(c => /^[A-Z0-9]{2,6}$/.test(c) && file('clubs/' + c.toLowerCase() + '.png')), a.title_fr ?? a['title_' + l]).slice(0, 12);
  const label = ar ? kind : kind.toUpperCase(), kw = width(label) * .3 + 40, lw = 248, head = lw + 22 + kw, x0 = (W - head) / 2;
  const rows = crestRows(codes), top = 126, bottom = H - (codes.length ? 48 + rows.height + 24 : 48);
  const {size, lines} = fit(a['title_' + l], width, l, bottom - top), lh = size * LINE[l], y0 = top + (bottom - top - lines.length * lh) / 2;
  const px = ar ? x0 : x0 + lw + 22, lx = ar ? x0 + kw + 22 : x0;
  const doc = svg('<rect width="' + W + '" height="' + H + '" fill="#0A1530"/>' + COURT + '<g transform="matrix(-1 0 0 1 1200 0)">' + COURT + '</g>' +
    '<rect x="' + px + '" y="48" width="' + kw + '" height="50" rx="25" fill="#E8203A"/>' + text(label, {x: px + kw / 2, y: ar ? 83 : 84, size: 30, l, anchor: 'middle'}) +
    '<image x="' + lx + '" y="46" width="' + lw + '" height="54" xlink:href="' + uri('image/svg+xml', file('logo.svg')) + '"/>' +
    lines.map((s, i) => text(s, {x: W / 2, y: y0 + i * lh + size * RISE[l], size, l, anchor: 'middle'})).join('') + crests(rows, l) +
    '<rect y="' + (H - 12) + '" width="' + W + '" height="12" fill="#E8203A"/>');
  const r = render(doc), image = r.render(), png = Buffer.from(image.asPng());
  image.free(); r.free();
  return png;
}

module.exports = {cover, wrap, words, titleOrder, crestRows, SAFE};
