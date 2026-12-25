// Couverture de partage d'un article (Facebook, WhatsApp, X) : PNG 1200 × 630 avec le type, le titre et les logos des clubs.
// Dessinée à la demande depuis l'article publié : aucun fichier à préparer ni à envoyer.
// Polices, logos (PNG, le moteur ne lit pas le WebP) et marque : dossier cover/.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const {esc} = require('./pageshell.js');
const W = 1200, H = 630, M = 64, DIR = path.join(__dirname, 'cover');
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
// Un tiret, un signe double ou un guillemet reste avec le mot qu'il suit ou qu'il ouvre.
const words = s => String(s).replace(/\s+/g, ' ').trim().replace(/ ([–—:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').split(' ');

function fit(title, width, l, boxH) {
  const ws = words(title);
  for (let size = l === 'ar' ? 84 : 104; size >= 36; size -= 4) {
    const max = Math.floor(boxH / (size * LINE[l])), lines = wrap(ws, width, (W - 2 * M) / size * 100, max);
    if (lines) return {size, lines};
  }
  // Titre hors norme (160 caractères d'un seul tenant) : coupé plutôt que débordant.
  return {size: 36, lines: [String(title).slice(0, 50) + '…']};
}

// Clubs nommés dans le titre d'abord, dans le même ordre (« USM – CA » : USM puis CA).
const titleOrder = (codes, title) => { const at = c => { const i = String(title ?? '').search(new RegExp('\\b' + c + '\\b')); return i < 0 ? 999 : i; }; return [...codes].sort((a, b) => at(a) - at(b)); };

// Diamètre des logos selon leur nombre.
const diameter = n => n <= 2 ? 150 : n <= 4 ? 128 : n <= 6 ? 112 : 78;

const COURT = '<g fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="4"><path d="M1200 60H1090A330 330 0 0 0 1090 570H1200"/><circle cx="990" cy="315" r="76"/></g><rect x="990" y="215" width="214" height="200" fill="#E8203A" fill-opacity=".13" stroke="#fff" stroke-opacity=".09" stroke-width="4"/>';

function crests(codes, l) {
  const n = codes.length; if (!n) return '';
  const d = diameter(n), gap = n <= 6 ? 20 : 12, y = H - 58 - d;
  return codes.map((c, i) => {
    const x = l === 'ar' ? W - M - d - i * (d + gap) : M + i * (d + gap), k = d * .72, o = (d - k) / 2, png = file('clubs/' + c.toLowerCase() + '.png');
    return '<circle cx="' + (x + d / 2) + '" cy="' + (y + d / 2) + '" r="' + d / 2 + '" fill="#fff"/><image x="' + (x + o) + '" y="' + (y + o) + '" width="' + k + '" height="' + k + '" xlink:href="' + uri('image/png', png) + '"/>';
  }).join('');
}

// a : article publié ; kind : libellé du type dans la langue ; logos : codes des clubs dont le logo peut être montré.
async function cover(a, l, {kind, logos = []}) {
  const render = await ready(), width = measurer(render, l), ar = l === 'ar', x = ar ? W - M : M, anchor = ar ? 'end' : 'start';
  const codes = titleOrder(logos.filter(c => /^[A-Z0-9]{2,6}$/.test(c) && file('clubs/' + c.toLowerCase() + '.png')), a.title_fr ?? a['title_' + l]).slice(0, 12);
  const label = l === 'ar' ? kind : kind.toUpperCase(), kw = width(label) * .34 + 44;
  const top = 148, bottom = H - (codes.length ? 58 + diameter(codes.length) + 30 : 60);
  const {size, lines} = fit(a['title_' + l], width, l, bottom - top), lh = size * LINE[l], y0 = top + (bottom - top - lines.length * lh) / 2;
  const doc = svg('<rect width="' + W + '" height="' + H + '" fill="#0A1530"/>' + (ar ? '<g transform="matrix(-1 0 0 1 1200 0)">' + COURT + '</g>' : COURT) +
    '<rect x="' + (ar ? x - kw : x) + '" y="56" width="' + kw + '" height="56" rx="28" fill="#E8203A"/>' + text(label, {x: ar ? x - kw / 2 : x + kw / 2, y: ar ? 95 : 96, size: 34, l, anchor: 'middle'}) +
    '<image x="' + (ar ? M : W - M - 276) + '" y="54" width="276" height="60" xlink:href="' + uri('image/svg+xml', file('logo.svg')) + '"/>' +
    lines.map((s, i) => text(s, {x, y: y0 + i * lh + size * RISE[l], size, l, anchor})).join('') + crests(codes, l) +
    '<rect y="' + (H - 12) + '" width="' + W + '" height="12" fill="#E8203A"/>');
  const r = render(doc), image = r.render(), png = Buffer.from(image.asPng());
  image.free(); r.free();
  return png;
}

module.exports = {cover, wrap, words, titleOrder, W, H};
