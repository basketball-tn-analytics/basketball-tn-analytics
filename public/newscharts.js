// Graphiques des articles (analyses avancées) : bloc ```graphique … ``` contenant du JSON dans le texte de l'article.
// Types : tiles (chiffres clés), parts (barres empilées), scatter (nuage de points), columns (colonnes +/−), bars (barres).
// Fonctions pures : les données viennent de l'article, tout est échappé, un bloc invalide donne un message et jamais du HTML saisi.
// Une clé qui est le sigle d'un club reçoit son logo (o.logo : adresse du logo, o.crest : pastille HTML).
// Chaque graphique porte un titre, une légende dès deux séries et un tableau des données. Voir docs/actualites.md.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Palette contrôlée (daltonisme) : bleu et rouge du site, ambre ; l'ambre est toujours accompagné de sa valeur écrite.
const COLORS = ['#2553a8', '#c8102e', '#d99a00'], SOFT = '#8d99ae';
const T = {
  data: {fr: 'Voir les données', ar: 'عرض البيانات', en: 'View the data'},
  bad: {fr: 'Graphique illisible : vérifier les données du bloc.', ar: 'تعذّر عرض الرسم البياني.', en: 'Chart unavailable: check the block data.'},
};
const tr = (k, l) => T[k][l] ?? T[k].fr;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const need = ok => { if (!ok) throw Error('graphique invalide'); };
const list = (v, max) => { need(Array.isArray(v) && v.length > 0 && v.length <= max); return v; };
function num(v, l, sign = false) {
  const s = Math.abs(v).toLocaleString(l === 'en' ? 'en-GB' : 'fr-FR', {maximumFractionDigits: 1}).replace(/\s/g, ' ');
  return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + s;
}
const ltr = s => '<span dir="ltr">' + esc(s) + '</span>';
const pct = v => Math.max(0, Math.min(100, v)).toFixed(2) + '%';
const table = (head, rows, l) => '<details class="nc-data"><summary>' + esc(tr('data', l)) + '</summary><div class="nc-scroll"><table><thead><tr>' + head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(r => '<tr>' + r.map((c, i) => i ? '<td>' + (isNum(c) ? ltr(num(c, l)) : esc(c)) + '</td>' : '<th scope="row">' + esc(c) + '</th>').join('') + '</tr>').join('') + '</tbody></table></div></details>';
const legend = items => '<p class="nc-legend">' + items.map(([c, n]) => '<span><i style="background:' + c + '"></i>' + esc(n) + '</span>').join('') + '</p>';

const team = (code, o) => o.crest && o.logo?.(code) ? o.crest(code, 'xs') : '';
const key = (code, o) => '<b class="nc-key">' + team(code, o) + esc(code) + '</b>';
const svgLogo = (url, cx, cy, d) => '<image href="' + esc(url) + '" x="' + (cx - d / 2).toFixed(1) + '" y="' + (cy - d / 2).toFixed(1) + '" width="' + d + '" height="' + d + '" preserveAspectRatio="xMidYMid meet"/>';

function tiles(c) {
  return '<div class="nc-tiles">' + list(c.items, 4).map(x => '<div class="nc-tile"><b>' + ltr(x.value) + '</b><span>' + esc(x.label) + '</span>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</div>').join('') + '</div>';
}
function parts(c, l, o) {
  const names = list(c.series, 3), rows = list(c.rows, 12);
  rows.forEach(r => need(Array.isArray(r[1]) && r[1].length === names.length && r[1].every(v => isNum(v) && v >= 0)));
  const total = r => r[1].reduce((a, b) => a + b, 0), max = Math.max(...rows.map(total));
  need(max > 0);
  return legend(names.map((n, i) => [COLORS[i], n])) + '<div class="nc-parts">' + rows.map(r => '<div class="nc-row">' + key(r[0], o) + '<div class="nc-stack">' +
    r[1].map((v, i) => v ? '<i class="c' + i + '" style="width:' + pct(v / max * 100) + '" title="' + esc(r[0] + ' · ' + names[i] + ' : ' + num(v, l, c.signed)) + '">' + (v / max >= .22 ? ltr(num(v, l, c.signed)) : '') + '</i>' : '').join('') +
    '</div><strong>' + ltr(num(r[2] ?? total(r), l, c.signed)) + '</strong></div>').join('') + '</div>' + table([c.key ?? '', ...names], rows.map(r => [r[0], ...r[1]]), l);
}
function bars(c, l, o) {
  const rows = list(c.rows, 14);
  rows.forEach(r => need(isNum(r[1]) && r[1] >= 0));
  const max = Math.max(...rows.map(r => r[1]));
  need(max > 0);
  return '<div class="nc-bars">' + rows.map(r => '<div class="nc-row">' + key(r[0], o) + '<div class="nc-line"><i style="width:' + pct(r[1] / max * 100) + ';background:' + (!c.mark || r[0] === c.mark ? COLORS[1] : SOFT) + '" title="' + esc(r[0] + ' : ' + num(r[1], l)) + '"></i></div><strong>' + ltr(num(r[1], l)) + '</strong></div>').join('') + '</div>';
}
// Colonnes de part et d'autre de zéro ; [étiquette, valeur, 1 si mise en évidence, détail].
function columns(c, l, o) {
  const rows = list(c.rows, 30), names = list(c.series, 2);
  rows.forEach(r => need(isNum(r[1])));
  const logos = rows.map(r => r[3] && o.logo?.(r[3])), strip = logos.every(Boolean) ? 18 : 0;
  const W = 360, H = 200 + strip, L = 26, top = 16, bot = (rows.some(r => r[1] < 0) ? 34 : 22) + strip;
  const hi = Math.max(0, ...rows.map(r => r[1])), lo = Math.min(0, ...rows.map(r => r[1])), span = hi - lo;
  need(span > 0);
  const y = v => top + (hi - v) / span * (H - top - bot), step = (W - L) / rows.length, bw = Math.min(24, step - 3), r = Math.min(3, bw / 2);
  const tick = span > 60 ? 20 : span > 24 ? 10 : span > 10 ? 5 : 2;
  let s = '', vals = '';
  for (let v = Math.ceil(lo / tick) * tick; v <= hi; v += tick) s += '<line x1="' + L + '" x2="' + W + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="' + (v ? 'grid' : 'zero') + '"/><text x="' + (L - 5) + '" y="' + (y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + num(v, l, true) + '</text>';
  rows.forEach((d, i) => {
    const x = L + i * step + (step - bw) / 2, y0 = y(0), y1 = y(d[1]), h = Math.abs(y1 - y0), k = Math.min(r, h), up = d[1] >= 0 ? 1 : -1, on = !!d[2];
    const tip = d[0] + ' · ' + (d[3] ? d[3] + ' · ' : '') + num(d[1], l, true);
    s += '<g><title>' + esc(tip) + '</title><rect x="' + (L + i * step).toFixed(1) + '" y="' + top + '" width="' + step.toFixed(1) + '" height="' + (H - top - bot) + '" fill="transparent"/>' +
      (h ? '<path fill="' + COLORS[on ? 1 : 0] + '" d="M' + x.toFixed(1) + ' ' + y0.toFixed(1) + 'V' + (y1 + up * k).toFixed(1) + 'q0 ' + (-up * k) + ' ' + k + ' ' + (-up * k) + 'h' + (bw - 2 * k).toFixed(1) + 'q' + k + ' 0 ' + k + ' ' + (up * k) + 'V' + y0.toFixed(1) + 'z"/>' : '') +
      (rows.length <= 12 || i % 2 === 0 ? '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 5 - strip) + '" text-anchor="middle">' + esc(d[0]) + '</text>' : '') + (strip ? svgLogo(logos[i], x + bw / 2, H - 9, Math.min(16, step - 2)) : '') + '</g>';
    if (on) vals += '<text class="val" x="' + (x + bw / 2).toFixed(1) + '" y="' + (y1 + (up > 0 ? -4 : 12)).toFixed(1) + '" text-anchor="middle">' + num(d[1], l, true) + '</text>';
  });
  return legend(names.map((n, i) => [COLORS[i], n])) + '<svg class="nc-svg" dir="ltr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(c.title) + '">' + s + vals + '</svg>' +
    table([c.key ?? '', c.detail ?? '', c.value ?? ''], rows.map(d => [d[0], d[3] ?? '', d[1]]), l);
}
// Nuage de points centré sur zéro, une étiquette par point ; [nom, x, y].
function scatter(c, l, o) {
  const pts = list(c.points, 20), marks = c.mark ?? [];
  need(Array.isArray(marks));
  pts.forEach(p => need(isNum(p[1]) && isNum(p[2])));
  // Même échelle sur les deux axes ; le cadre suit l'étendue des données et contient toujours zéro.
  const W = 360, P = 24, ext = i => [Math.min(0, ...pts.map(p => p[i])), Math.max(0, ...pts.map(p => p[i]))];
  const [x0, x1] = ext(1), [y0, y1] = ext(2), k = Math.min((W - 2 * P - 14) / (x1 - x0), 260 / (y1 - y0));
  need(Number.isFinite(k));
  const H = Math.max(150, Math.round((y1 - y0) * k + 2 * P + 10)), left = (W - 14 - (x1 - x0) * k) / 2;
  const x = v => left + (v - x0) * k, y = v => P + 10 + (y1 - v) * k;
  let s = '<line class="zero" x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/><line class="zero" x1="' + x(0).toFixed(1) + '" x2="' + x(0).toFixed(1) + '" y1="0" y2="' + H + '"/>' +
    '<text class="axis" x="' + (x(0) + 6).toFixed(1) + '" y="11">↑</text><text class="axis" x="' + (x(0) + 18).toFixed(1) + '" y="11">' + esc(c.y) + '</text>';
  // Étiquette à droite, à gauche, au-dessus ou au-dessous : première place libre.
  const rad = p => o.logo?.(p[0]) ? (marks.includes(p[0]) ? 16 : 11) : marks.includes(p[0]) ? 7 : 5;
  const taken = pts.map(p => [x(p[1]) - rad(p), y(p[2]) - rad(p), x(p[1]) + rad(p), y(p[2]) + rad(p)]);
  const aw = String(c.x).length * 6.5 + 20, spotsX = [[W, 14], [W, -5], [W, 28], [aw, 14], [aw, -5]].map(([e, dy]) => [e - aw, y(0) + dy - 10, e, y(0) + dy + 3]);
  const ax = spotsX.find(b => !taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) ?? spotsX[0], ay = (ax[3] - 3).toFixed(1);
  s += '<text class="axis" x="' + (ax[2] - 2) + '" y="' + ay + '" text-anchor="end">→</text><text class="axis" x="' + (ax[2] - 16) + '" y="' + ay + '" text-anchor="end">' + esc(c.x) + '</text>';
  taken.push(ax);
  const hit = b => b[0] < 0 || b[2] > W || b[1] < 14 || b[3] > H || taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  const order = [...pts].sort((a, b) => marks.includes(b[0]) - marks.includes(a[0]));
  s += order.map(p => {
    const on = marks.includes(p[0]), url = o.logo?.(p[0]), rr = rad(p), cx = x(p[1]), cy = y(p[2]), w = String(p[0]).length * (on ? 11 : 7.5), h = on ? 14 : 11;
    const spots = [[cx + rr + 4, cy - h / 2], [cx - rr - 4 - w, cy - h / 2], [cx - w / 2, cy - rr - 2 - h], [cx - w / 2, cy + rr + 2]].map(([a, b]) => [a, b, a + w, b + h]);
    const b = spots.find(z => !hit(z)) ?? spots[0];
    taken.push(b);
    return '<g><title>' + esc(p[0] + ' · ' + c.x + ' ' + num(p[1], l, true) + ' · ' + c.y + ' ' + num(p[2], l, true)) + '</title><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="14" fill="transparent"/><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + rr + (url ? '" fill="#fff" stroke="' + (on ? COLORS[1] : '#c9ced6') + '" stroke-width="' + (on ? 3 : 1) + '"/>' + svgLogo(url, cx, cy, Math.round(rr * 1.35)) : '" fill="' + (on ? COLORS[1] : SOFT) + '" stroke="#fff" stroke-width="2"/>') +
      '<text class="' + (on ? 'val big' : 'lab') + '" x="' + ((b[0] + b[2]) / 2).toFixed(1) + '" y="' + (b[3] - 2).toFixed(1) + '" text-anchor="middle">' + esc(p[0]) + '</text></g>';
  }).join('');
  return '<svg class="nc-svg nc-scatter" dir="ltr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(c.title) + '">' + s + '</svg>' + table([c.key ?? '', c.x, c.y], pts, l);
}
const TYPES = {tiles, parts, bars, columns, scatter};
export const CHART_BLOCK = /^```graphique[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm;
export function chartHtml(json, l = 'fr', o = {}) {
  try {
    const c = JSON.parse(json);
    need(c && Object.hasOwn(TYPES, c.type) && typeof c.title === 'string' && c.title.trim());
    const body = TYPES[c.type](c, l, o);
    return '<figure class="nc nc-' + c.type + '"><figcaption><b>' + esc(c.title) + '</b>' + (c.sub ? '<span>' + esc(c.sub) + '</span>' : '') + '</figcaption>' + body + (c.note ? '<p class="nc-note">' + esc(c.note) + '</p>' : '') + '</figure>';
  } catch { return '<p class="notice">' + esc(tr('bad', l)) + '</p>'; }
}
