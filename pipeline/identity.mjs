// Rapprochement des identités joueurs : fonctions pures, sans accès base.
// Rien n'est fusionné automatiquement : ces fonctions proposent des paires,
// un humain les valide, puis buildLinks() prépare les liens à écrire.

// Variantes courantes de translittération (arabe → latin) et abréviations.
const SYNONYMS = new Map(Object.entries({
  MED: 'MOHAMED', MOHAMMED: 'MOHAMED', MOHAMMAD: 'MOHAMED', MOHAMAD: 'MOHAMED', MUHAMMAD: 'MOHAMED', MUHAMED: 'MOHAMED', MHAMED: 'MOHAMED', MOHAMEDD: 'MOHAMED', MD: 'MOHAMED', MOH: 'MOHAMED',
  AHMAD: 'AHMED', AHMET: 'AHMED',
  YOUSSEF: 'YOUSSEF', YOUSEF: 'YOUSSEF', YOUSSF: 'YOUSSEF', YOUSSOUF: 'YOUSSEF', YUSUF: 'YOUSSEF', YOSSEF: 'YOUSSEF',
  OUSSAMA: 'OUSSAMA', OUSAMA: 'OUSSAMA', OSSAMA: 'OUSSAMA', OSAMA: 'OUSSAMA', USSAMA: 'OUSSAMA',
  HAMZA: 'HAMZA', HAMZAH: 'HAMZA',
  MAHMOUD: 'MAHMOUD', MAHMUD: 'MAHMOUD',
  MOKHTAR: 'MOKHTAR', MOUKHTAR: 'MOKHTAR', MUKHTAR: 'MOKHTAR',
  SALAH: 'SALAH', SALEH: 'SALAH',
  OMAR: 'OMAR', OMER: 'OMAR', OUMAR: 'OMAR',
  AYMEN: 'AYMEN', AYMAN: 'AYMEN', AIMEN: 'AYMEN',
  WAEL: 'WAEL', WAIL: 'WAEL',
  NIDHAL: 'NIDHAL', NIDAL: 'NIDHAL',
  RADHOUANE: 'RADHOUANE', RADHWANE: 'RADHOUANE', RADWAN: 'RADHOUANE', REDOUANE: 'RADHOUANE',
  FIRAS: 'FIRAS', FERAS: 'FIRAS',
  IHEB: 'IHEB', IHAB: 'IHEB',
  BN: 'BEN', BIN: 'BEN', IBN: 'BEN',
}));
// Particules collées au mot suivant : « BEN ALI » = « BENALI », « EL AMRI » = « ELAMRI ».
const PARTICLES = new Set(['BEN', 'EL', 'AL', 'ABD', 'ABDEL', 'ABDUL', 'BOU', 'OULED', 'OULD', 'DE', 'DA', 'DI', 'VAN', 'MC', 'MAC']);

export function stripAccents(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Tokens normalisés d'un nom brut de feuille de match.
export function nameTokens(raw) {
  const base = stripAccents(raw).toUpperCase()
    .replace(/\(C\)|\bCAPT?\b/g, ' ')
    .replace(/[^A-Z0-9.\s'-]/g, ' ')
    .replace(/['-]/g, ' ')
    .replace(/\./g, '. ')
    .split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < base.length; i++) {
    let t = base[i];
    const initial = /^[A-Z]\.$/.test(t);
    t = t.replace(/\./g, '');
    if (!t) continue;
    if (initial) { out.push(t[0] + '.'); continue; }
    t = SYNONYMS.get(t) ?? t;
    if (PARTICLES.has(t) && i + 1 < base.length) {
      const next = base[i + 1].replace(/\./g, '');
      if (next && !/^[A-Z]$/.test(next)) { out.push(t + (SYNONYMS.get(next) ?? next)); i++; continue; }
    }
    out.push(t);
  }
  return out;
}

// Clé canonique stable : tokens triés (l'ordre NOM Prénom / Prénom NOM n'importe pas).
export function nameKey(raw) {
  return nameTokens(raw).filter(t => !t.endsWith('.')).sort().join('-').toLowerCase();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const ratio = (a, b) => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

// Similarité entre deux noms, de 0 à 1, avec le motif principal.
// Appariement glouton token à token : insensible à l'ordre, tolère les initiales.
export function nameSimilarity(rawA, rawB) {
  const a = nameTokens(rawA), b = nameTokens(rawB);
  if (!a.length || !b.length) return {score: 0, reason: 'nom vide'};
  if (nameKey(rawA) && nameKey(rawA) === nameKey(rawB) && a.length === b.length) return {score: 1, reason: 'même nom normalisé'};
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const used = new Set();
  let total = 0, initials = 0, fuzzy = 0;
  for (const t of short) {
    let best = 0, bestJ = -1;
    long.forEach((u, j) => {
      if (used.has(j)) return;
      let s;
      if (t.endsWith('.') || u.endsWith('.')) { s = t[0] === u[0] ? 0.85 : 0; }
      else s = ratio(t, u);
      if (s > best) { best = s; bestJ = j; }
    });
    if (bestJ >= 0) used.add(bestJ);
    if (best < 1 && best >= 0.85 && (t.endsWith('.') || long[bestJ]?.endsWith('.'))) initials++;
    else if (best < 1 && best > 0) fuzzy++;
    total += best;
  }
  // Un token manquant (deuxième prénom) pénalise peu ; plusieurs pénalisent davantage.
  const missing = long.length - short.length;
  const score = (total / short.length) * (missing ? Math.pow(0.92, missing) : 1);
  const reason = [
    missing ? missing + ' mot(s) en plus' : '',
    initials ? 'initiale' : '',
    fuzzy ? 'orthographe proche' : '',
  ].filter(Boolean).join(', ') || 'mêmes mots, ordre différent';
  return {score: Math.round(score * 1000) / 1000, reason};
}

// Une identité brute = un player_id, avec ses noms, maillots, matchs et équipes.
export function identities({playerStats, links = []}) {
  const linked = new Map(links.map(l => [l.player_id, l]));
  const byId = new Map();
  for (const r of playerStats) {
    if (r.player_id == null) continue;
    let p = byId.get(r.player_id);
    if (!p) byId.set(r.player_id, p = {player_id: r.player_id, names: new Map(), jerseys: new Set(), matches: new Set(), teams: new Set(), link: linked.get(r.player_id) ?? null});
    p.names.set(r.source_name, (p.names.get(r.source_name) ?? 0) + 1);
    if (r.jersey != null && r.jersey !== '') p.jerseys.add(String(r.jersey));
    p.matches.add(r.match_id);
    p.teams.add(r.team_code);
  }
  return [...byId.values()].map(p => ({...p, name: [...p.names].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0], team: [...p.teams].sort()[0]}));
}

const overlap = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };

// Paires candidates. Règle dure : deux identités présentes dans un même match
// ne sont jamais proposées (ce sont deux joueurs différents).
// Le numéro de maillot n'est qu'un indice, jamais une preuve.
export function candidatePairs(ids, {threshold = 0.82, crossTeamThreshold = 0.95} = {}) {
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    const sameTeam = overlap(a.teams, b.teams);
    if (overlap(a.matches, b.matches)) continue;
    if (a.link && b.link && a.link.canonical_key === b.link.canonical_key && a.link.team_code === b.link.team_code) continue;
    const sim = nameSimilarity(a.name, b.name);
    const jersey = overlap(a.jerseys, b.jerseys);
    const score = Math.min(1, sim.score + (jersey ? 0.03 : 0));
    if (score < (sameTeam ? threshold : crossTeamThreshold)) continue;
    out.push({
      score: Math.round(score * 1000) / 1000,
      confidence: score >= 0.97 && sameTeam ? 'haute' : score >= 0.9 ? 'moyenne' : 'faible',
      scope: sameTeam ? 'même équipe' : 'transfert possible',
      reason: sim.reason + (jersey ? ', même maillot' : ''),
      a, b,
    });
  }
  return out.sort((x, y) => y.score - x.score || x.a.team.localeCompare(y.a.team) || x.a.name.localeCompare(y.a.name));
}

// À partir des paires validées par un humain, construit les liens canoniques.
// Refuse tout groupe dont deux membres ont joué le même match.
export function buildLinks(ids, acceptedPairs, {includeSingletons = false} = {}) {
  const byId = new Map(ids.map(p => [p.player_id, p]));
  const parent = new Map();
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const touched = new Set();
  for (const [x, y] of acceptedPairs) {
    if (!byId.has(x) || !byId.has(y)) throw Error('identité inconnue : ' + (byId.has(x) ? y : x));
    for (const z of [x, y]) if (!parent.has(z)) parent.set(z, z);
    parent.set(find(x), find(y)); touched.add(x); touched.add(y);
  }
  if (includeSingletons) for (const p of ids) if (!parent.has(p.player_id) && !p.link) { parent.set(p.player_id, p.player_id); touched.add(p.player_id); }
  const groups = new Map();
  for (const id of touched) { const r = find(id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(byId.get(id)); }
  const links = [], conflicts = [];
  const takenKeys = new Set(ids.map(p => p.link?.canonical_key).filter(Boolean));
  for (const members of groups.values()) {
    const seen = new Map();
    let clash = null;
    for (const m of members) for (const match of m.matches) { if (seen.has(match) && seen.get(match) !== m.player_id) clash = match; seen.set(match, m.player_id); }
    if (clash != null) { conflicts.push({match_id: clash, players: members.map(m => m.player_id + ' (' + m.name + ')')}); continue; }
    // Nom affiché : l'orthographe la plus fréquente sur l'ensemble du groupe.
    const counts = new Map();
    for (const m of members) for (const [n, c] of m.names) counts.set(n, (counts.get(n) ?? 0) + c);
    const canonical_name = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0];
    const existing = members.map(m => m.link?.canonical_key).find(Boolean);
    // Homonymes : deux groupes distincts ne partagent jamais une clé (suffixe -2, -3…).
    let canonical_key = existing ?? nameKey(canonical_name);
    if (!existing) { const base = canonical_key; for (let k = 2; takenKeys.has(canonical_key); k++) canonical_key = base + '-' + k; }
    takenKeys.add(canonical_key);
    for (const m of members) for (const team_code of m.teams) links.push({player_id: m.player_id, canonical_key, canonical_name, team_code});
  }
  return {links, conflicts};
}

// CSV minimal (séparateur « ; », compatible Excel FR).
export function toCsv(rows, cols) {
  const cell = v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [cols.join(';'), ...rows.map(r => cols.map(c => cell(r[c])).join(';'))].join('\n') + '\n';
}
export function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"') q = true; else if (ch === ';') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(c => c !== ''));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}
