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
  MOUHAMADOU: 'MOUHAMADOU', MOHAMADOU: 'MOUHAMADOU', MOHAMADO: 'MOUHAMADOU', MOUHAMADO: 'MOUHAMADOU', MAMADOU: 'MOUHAMADOU', MOHAMMADOU: 'MOUHAMADOU',
  BN: 'BEN', BIN: 'BEN', IBN: 'BEN',
}));
// Particules collées au mot suivant : « BEN ALI » = « BENALI », « EL AMRI » = « ELAMRI ».
const PARTICLES = new Set(['BEN', 'EL', 'AL', 'ABD', 'ABDEL', 'ABDUL', 'BOU', 'OULED', 'OULD', 'DE', 'DA', 'DI', 'VAN', 'MC', 'MAC']);

export function stripAccents(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Préfixes de prénom collés au mot suivant : « MEDAMINE » = « MED AMINE ».
// MED n'est découpé que devant un second prénom connu : « MEDDEB » reste un patronyme.
const GLUED = ['MOHAMMED', 'MOHAMMAD', 'MUHAMMAD', 'MOHAMAD', 'MOHAMED'];
const SECOND_NAMES = new Set(['AMINE', 'AMIN', 'ALI', 'AZIZ', 'YASSINE', 'HEDI', 'KHALIL', 'SALAH', 'ANIS', 'RAMI', 'FEDI', 'TAHER', 'NOUR', 'ADEM', 'AYOUB', 'WAEL', 'ILYES', 'FARES', 'HABIB', 'SAMI', 'RAYEN', 'YOUSSEF', 'OUSSAMA', 'MALEK']);
// Prénoms qui commencent comme MOHAMAD mais n'en sont pas : « MOHAMADOUFALLE » = « MOUHAMADOU FALLE », pas « MOHAMED OUFALLE ».
const LONG_FIRST = ['MOHAMMADOU', 'MOUHAMADOU', 'MOHAMADOU', 'MOUHAMADO', 'MOHAMADO', 'MAMADOU'];
function unglue(t) {
  for (const p of LONG_FIRST) {
    if (t === p) return [t];
    if (t.startsWith(p) && t.length - p.length >= 3) return [p, t.slice(p.length)];
  }
  for (const p of GLUED) if (t.startsWith(p) && t.length - p.length >= 3) return ['MOHAMED', t.slice(p.length)];
  if (t.startsWith('MED') && SECOND_NAMES.has(t.slice(3))) return ['MOHAMED', t.slice(3)];
  return [t];
}
// Mot unique collé (≥ 8 lettres) qui commence ou finit par un prénom connu : « OMARKEDA » = « OMAR KEDA ».
// Utilisé seulement en repli dans nameSimilarity (score plafonné), jamais pour les clés.
const FIRST_NAMES = new Set([...SECOND_NAMES, ...[...SYNONYMS.values()].filter(v => v !== 'BEN')]);
function splitGlued(t) {
  if (!t || t.length < 8) return null;
  for (const f of FIRST_NAMES) {
    if (t.startsWith(f) && t.length - f.length >= 4) return [f, t.slice(f.length)];
    if (t.endsWith(f) && t.length - f.length >= 4) return [t.slice(0, -f.length), f];
  }
  return null;
}
// Mots bruts, sans synonymes ni découpage : protège l'identité exacte des graphies.
const rawWords = raw => stripAccents(raw).toUpperCase().replace(/\(C\)/g, ' ').replace(/[^A-Z\s'.-]/g, ' ').split(/[\s'.-]+/).filter(t => t.length > 1);

// Tokens normalisés d'un nom brut de feuille de match.
export function nameTokens(raw) {
  const base = stripAccents(raw).toUpperCase()
    .replace(/\(C\)|\bCAPT?\b/g, ' ')
    .replace(/[^A-Z0-9.\s'-]/g, ' ')
    .replace(/['-]/g, ' ')
    .replace(/\./g, '. ')
    .split(/\s+/).filter(Boolean)
    .flatMap(t => t.endsWith('.') ? [t] : unglue(t));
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

const words = raw => nameTokens(raw).filter(t => !t.endsWith('.'));

// Clé canonique stable : tokens triés (l'ordre NOM Prénom / Prénom NOM n'importe pas).
export function nameKey(raw) {
  return words(raw).sort().join('-').toLowerCase();
}

// Formes compactes : tous les ordres possibles des mots, sans espace.
// « MOHAMEDAMINE SASSI » et « Sassi Mohamed Amine » partagent une forme.
function permutations(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]));
}
const compactCache = new Map();
export function compactForms(raw) {
  if (compactCache.has(raw)) return compactCache.get(raw);
  const forms = compactFormsOf(words(raw));
  for (const f of compactFormsOf(rawWords(raw))) forms.add(f);
  if (compactCache.size > 50000) compactCache.clear();
  compactCache.set(raw, forms);
  return forms;
}
function compactFormsOf(w) {
  if (!w.length || w.length > 5) return new Set(w.length ? [w.join('')] : []);
  return new Set(permutations(w).map(p => p.join('')));
}
export function sameCompact(a, b) {
  const x = compactForms(a);
  for (const y of compactForms(b)) if (x.has(y)) return true;
  return false;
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
// Un patronyme seul ne suffit jamais à identifier un joueur.
export function nameSimilarity(rawA, rawB) {
  const a = nameTokens(rawA), b = nameTokens(rawB);
  if (!a.length || !b.length) return {score: 0, reason: 'nom vide'};
  const wa = words(rawA), wb = words(rawB);
  const isInitial = t => t.endsWith('.');
  // Chaque initiale doit correspondre à un mot ou une initiale de l'autre nom.
  const initialsFit = (x, y) => x.filter(isInitial).every(i => y.some(t => t[0] === i[0]));
  const initialsOk = initialsFit(a, b) && initialsFit(b, a);
  const hasInitials = a.some(isInitial) || b.some(isInitial);
  if (initialsOk && sameCompact(rawA, rawB)) {
    if (wa.length >= 2 && wb.length >= 2) {
      if (hasInitials) return {score: 0.88, reason: 'initiale compatible'};
      return wa.length === wb.length ? {score: 1, reason: 'graphie compacte identique'} : {score: 0.97, reason: 'graphie compacte identique, découpage différent'};
    }
    // Un mot unique : nom complet collé (long) ou patronyme seul (jamais suffisant).
    const single = wa.length === 1 ? wa[0] : wb[0];
    if (Math.max(wa.length, wb.length) >= 2 && single.length >= 8) return {score: 0.9, reason: 'nom complet collé'};
    return {score: 0.6, reason: 'patronyme seul'};
  }
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.filter(t => !t.endsWith('.')).length < 2 && short.length < 2) {
    // Un seul mot face à plusieurs : nom complet collé avec une faute, ou patronyme seul.
    const longWords = long.filter(t => !t.endsWith('.'));
    let best = 0;
    for (const f of compactFormsOf(longWords)) best = Math.max(best, ratio(short[0], f));
    if (short[0].length >= 8 && best >= 0.9) return {score: Math.round(best * 0.95 * 1000) / 1000, reason: 'graphie compacte proche'};
    // Nom collé autour d'un prénom connu, avec une faute dans le patronyme : on découpe et on compare.
    const cut = splitGlued(short[0]);
    if (cut) {
      const other = longWords.length === 1 ? (splitGlued(longWords[0]) ?? longWords) : longWords;
      if (other.length >= 2) {
        const r = nameSimilarity(cut.join(' '), other.join(' '));
        if (r.score >= 0.82) return {score: Math.min(0.9, r.score), reason: 'nom collé, prénom reconnu (' + r.reason + ')'};
      }
    }
    return {score: Math.min(0.6, best), reason: 'patronyme seul'};
  }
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
  const missing = long.length - short.length;
  let score = (total / short.length) * (missing ? Math.pow(0.92, missing) : 1);
  // Une initiale n'est jamais une preuve : score plafonné sous le niveau « haute ».
  if (initials) score = Math.min(score, 0.88);
  const reason = [
    missing ? missing + ' mot(s) en plus' : '',
    initials ? 'initiale' : '',
    fuzzy ? 'orthographe proche' : '',
  ].filter(Boolean).join(', ') || 'mêmes mots, ordre différent';
  return {score: Math.round(score * 1000) / 1000, reason};
}

// Meilleure similarité entre toutes les orthographes de deux identités.
function bestSimilarity(a, b) {
  let best = {score: -1, reason: ''};
  for (const x of a.names.keys()) for (const y of b.names.keys()) {
    const s = nameSimilarity(x, y);
    if (s.score > best.score) best = s;
  }
  return best;
}

const mostFrequent = m => [...m].sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0])))[0]?.[0] ?? null;

// Une identité brute = un player_id, avec ses noms, maillots, matchs, équipes et sources.
export function identities({playerStats, links = [], matches = [], sources = null}) {
  const linked = new Map(links.map(l => [l.player_id, l]));
  const dateOf = new Map(matches.map(m => [m.id, m.played_on ?? '']));
  // Si la table sources est fournie, seules les sources validées du bon match comptent.
  const valid = sources ? new Set(sources.filter(x => x.status === 'validated').map(x => x.drive_file_id + '|' + x.match_id)) : null;
  const byId = new Map();
  for (const r of playerStats) {
    if (r.player_id == null) continue;
    let p = byId.get(r.player_id);
    if (!p) byId.set(r.player_id, p = {player_id: r.player_id, names: new Map(), jerseyCounts: new Map(), matches: new Set(), teams: new Set(), sources: [], link: linked.get(r.player_id) ?? null});
    p.names.set(r.source_name, (p.names.get(r.source_name) ?? 0) + 1);
    if (r.jersey != null && r.jersey !== '') p.jerseyCounts.set(String(r.jersey), (p.jerseyCounts.get(String(r.jersey)) ?? 0) + 1);
    p.matches.add(r.match_id);
    p.teams.add(r.team_code);
    if (r.source_id != null && (!valid || valid.has(r.source_id + '|' + r.match_id))) p.sources.push({match_id: r.match_id, source_id: r.source_id, jersey: r.jersey == null ? null : String(r.jersey), date: dateOf.get(r.match_id) ?? ''});
  }
  return [...byId.values()].map(p => {
    const jersey = mostFrequent(p.jerseyCounts);
    // Source la plus récente (date du match) où le joueur porte le maillot retenu.
    const src = p.sources.filter(x => x.jersey === jersey).sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.source_id).localeCompare(String(x.source_id)))[0];
    return {
    ...p,
    jerseys: new Set(p.jerseyCounts.keys()),
    jersey,
    source_id: src?.source_id ?? null,
    source_match_id: src?.match_id ?? null,
    name: mostFrequent(p.names),
    team: [...p.teams].sort()[0],
  };
  });
}

const overlap = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
const groupKey = l => l.team_code + '|' + l.canonical_key;

// Membres de chaque groupe canonique existant, pour les contrôles transitifs.
function existingGroups(ids) {
  const g = new Map();
  for (const p of ids) if (p.link) { const k = groupKey(p.link); if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
  return g;
}
const expand = (p, groups) => p.link ? groups.get(groupKey(p.link)) : [p];

// Problèmes qui interdisent de regrouper un ensemble d'identités.
function groupProblems(members) {
  const problems = [];
  const teams = new Set(members.flatMap(m => [...m.teams]));
  if (teams.size > 1) problems.push('équipes différentes (' + [...teams].sort().join(', ') + ')');
  const keys = new Set(members.map(m => m.link && groupKey(m.link)).filter(Boolean));
  if (keys.size > 1) problems.push('deux clés existantes distinctes');
  const seen = new Map();
  for (const m of members) for (const match of m.matches) {
    if (seen.has(match) && seen.get(match) !== m.player_id) { problems.push('même match (' + match + ')'); break; }
    seen.set(match, m.player_id);
  }
  return [...new Set(problems)];
}

// Liens existants à vérifier (pas un verdict) : groupe avec deux joueurs d'un même match ou
// plusieurs clubs, noms de fiche divergents pour une même clé, ou identité dont le nom source
// ressemble peu au nom de la fiche (meilleur score < 0,6, score fourni pour la relecture).
export function existingLinkIssues(ids) {
  const out = [];
  for (const members of existingGroups(ids).values()) {
    const link = members[0].link;
    const problems = groupProblems(members);
    const names = new Set(members.map(m => m.link.canonical_name));
    if (names.size > 1) problems.push('noms de fiche divergents (' + [...names].join(' / ') + ')');
    const scores = Object.fromEntries(members.map(m => [m.player_id, Math.max(...[...m.names.keys()].map(n => nameSimilarity(n, m.link.canonical_name).score))]));
    const low = members.filter(m => scores[m.player_id] < 0.6).map(m => m.player_id);
    if (!problems.length && !low.length) continue;
    out.push({team_code: link.team_code, canonical_key: link.canonical_key, canonical_name: link.canonical_name, problems, low, scores, members: members.map(m => m.player_id)});
  }
  return out;
}

// Corrections de liens existants, appliquées dans l'ordre sur une copie :
// - {type: 'unlink', player_id} retire le lien de cette identité ;
// - {type: 'merge', a, b} fusionne les deux clés existantes de a et b (même équipe,
//   aucun match commun). La clé gardée est celle du groupe qui a le plus de matchs.
// Les paires acceptées sont ensuite évaluées par buildLinks sur l'état corrigé.
export function applyCorrections(ids, ops = []) {
  let state = ids.map(p => ({...p}));
  const byId = () => new Map(state.map(p => [p.player_id, p]));
  const changes = [], conflicts = [];
  for (const op of ops) {
    const map = byId();
    if (op?.type === 'unlink') {
      const p = map.get(op.player_id);
      if (!p?.link) { conflicts.push({op, problems: ['identité inconnue ou sans lien']}); continue; }
      changes.push({type: 'unlink', player_id: p.player_id, team_code: p.link.team_code, canonical_key: p.link.canonical_key, previous: p.link});
      state = state.map(x => x.player_id === p.player_id ? {...x, link: null} : x);
    } else if (op?.type === 'merge') {
      const a = map.get(op.a), b = map.get(op.b);
      if (!a?.link || !b?.link) { conflicts.push({op, problems: ['les deux identités doivent déjà être liées']}); continue; }
      if (groupKey(a.link) === groupKey(b.link)) { conflicts.push({op, problems: ['déjà dans le même groupe']}); continue; }
      const groups = existingGroups(state);
      const ga = groups.get(groupKey(a.link)), gb = groups.get(groupKey(b.link));
      const problems = groupProblems([...ga, ...gb]).filter(x => x !== 'deux clés existantes distinctes');
      if (problems.length) { conflicts.push({op, problems}); continue; }
      const size = g => g.reduce((n, m) => n + m.matches.size, 0);
      const [keep, drop] = size(ga) >= size(gb) ? [ga, gb] : [gb, ga];
      const target = keep[0].link;
      changes.push({type: 'merge', team_code: target.team_code, from_key: drop[0].link.canonical_key, to_key: target.canonical_key, to_name: target.canonical_name, players: drop.map(m => m.player_id), previous: drop.map(m => m.link)});
      const moved = new Set(drop.map(m => m.player_id));
      state = state.map(x => moved.has(x.player_id) ? {...x, link: {...x.link, canonical_key: target.canonical_key, canonical_name: target.canonical_name}} : x);
    } else conflicts.push({op, problems: ['action inconnue']});
  }
  return {ids: state, changes, conflicts};
}

// Paires candidates à relire. Rien n'est accepté automatiquement.
// Règles : jamais deux identités présentes dans un même match, y compris via
// les autres membres de leur groupe existant ; pas de rapprochement entre clubs
// (signalé seulement avec crossTeam) ; le maillot n'est qu'un indice.
// scope (facultatif) : player_id à proposer (ex. une saison). Les contrôles utilisent toujours toutes les identités.
// sameJersey : propose aussi, même équipe, les paires sous le seuil qui partagent un maillot et n'ont
// aucun match commun (« même maillot, noms différents ») : surnoms, prénoms abrégés, OCR. Toujours à relire.
export function candidatePairs(ids, {threshold = 0.82, crossTeam = false, crossTeamThreshold = 0.95, scope = null, sameJersey = false} = {}) {
  const groups = existingGroups(ids);
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    if (scope && !(scope.has(a.player_id) && scope.has(b.player_id))) continue;
    if (a.link && b.link && groupKey(a.link) === groupKey(b.link)) continue;
    if (overlap(a.matches, b.matches)) continue;
    const sameTeam = overlap(a.teams, b.teams);
    if (!sameTeam && !crossTeam) continue;
    const sim = bestSimilarity(a, b);
    const jersey = overlap(a.jerseys, b.jerseys);
    const score = Math.min(1, sim.score + (jersey ? 0.03 : 0));
    const jerseyOnly = sameJersey && sameTeam && jersey && score < threshold;
    if (!jerseyOnly && score < (sameTeam ? threshold : crossTeamThreshold)) continue;
    const compact = [...a.names.keys()].some(x => [...b.names.keys()].some(y => sameCompact(x, y)));
    const problems = groupProblems([...expand(a, groups), ...expand(b, groups)]);
    out.push({
      score: Math.round(score * 1000) / 1000,
      confidence: problems.length ? 'bloquée' : jerseyOnly ? 'maillot' : score >= 0.97 && sameTeam ? 'haute' : score >= 0.9 ? 'moyenne' : 'faible',
      scope: sameTeam ? 'même équipe' : 'inter-clubs (non applicable)',
      reason: jerseyOnly ? 'même maillot, noms différents' : sim.reason + (jersey ? ', même maillot' : ''),
      jerseyOnly,
      compact, jersey, problems,
      a, b,
    });
  }
  // Ordre de relecture : sans conflit, même équipe, graphie compacte, maillot, score.
  const rank = p => [p.jerseyOnly ? 1 : 0, p.problems.length ? 1 : 0, p.scope === 'même équipe' ? 0 : 1, p.compact ? 0 : 1, p.jersey ? 0 : 1, -p.score];
  return out.sort((x, y) => { const rx = rank(x), ry = rank(y); for (let k = 0; k < rx.length; k++) if (rx[k] !== ry[k]) return rx[k] - ry[k]; return x.a.name.localeCompare(y.a.name); });
}

// À partir des paires validées par un humain, construit les nouveaux liens.
// Le groupe est étendu à tous les membres des clés existantes touchées, puis
// refusé en entier s'il mélange des clubs, deux clés existantes ou deux
// joueurs d'un même match. Les liens existants ne sont jamais modifiés.
export function buildLinks(ids, acceptedPairs, {includeSingletons = false} = {}) {
  const byId = new Map(ids.map(p => [p.player_id, p]));
  const parent = new Map();
  const add = x => { if (!parent.has(x)) parent.set(x, x); };
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (x, y) => { add(x); add(y); parent.set(find(x), find(y)); };
  for (const [x, y] of acceptedPairs) {
    if (!byId.has(x) || !byId.has(y)) throw Error('identité inconnue : ' + (byId.has(x) ? y : x));
    union(x, y);
  }
  if (includeSingletons) for (const p of ids) if (!p.link) add(p.player_id);
  // Rattache tous les membres des groupes existants touchés.
  const groups = existingGroups(ids);
  for (const id of [...parent.keys()]) { const p = byId.get(id); if (p.link) for (const m of groups.get(groupKey(p.link))) union(id, m.player_id); }
  const comps = new Map();
  for (const id of parent.keys()) { const r = find(id); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(byId.get(id)); }
  const takenKeys = new Set(ids.map(p => p.link?.canonical_key).filter(Boolean));
  const links = [], conflicts = [];
  for (const members of comps.values()) {
    const fresh = members.filter(m => !m.link);
    const problems = groupProblems(members);
    if (!fresh.length && !problems.length) continue;
    for (const m of fresh) {
      if (!m.jersey) problems.push('maillot manquant pour ' + m.player_id);
      if (m.source_id == null) problems.push('source validée avec le maillot retenu manquante pour ' + m.player_id);
    }
    if (problems.length) { conflicts.push({players: members.map(m => m.player_id + ' (' + m.name + ')'), problems}); continue; }
    const existing = members.find(m => m.link)?.link;
    let canonical_key = existing?.canonical_key, canonical_name = existing?.canonical_name;
    if (!existing) {
      // Nom affiché : l'orthographe la plus fréquente du groupe.
      const counts = new Map();
      for (const m of members) for (const [n, c] of m.names) counts.set(n, (counts.get(n) ?? 0) + c);
      canonical_name = mostFrequent(counts);
      // Homonymes : deux groupes distincts ne partagent jamais une clé (suffixe -2, -3…).
      const base = nameKey(canonical_name) || 'joueur';
      canonical_key = base;
      for (let k = 2; takenKeys.has(canonical_key); k++) canonical_key = base + '-' + k;
    }
    takenKeys.add(canonical_key);
    for (const m of fresh) links.push({player_id: m.player_id, canonical_key, canonical_name, team_code: m.team, jersey: m.jersey, source_id: m.source_id, source_match_id: m.source_match_id});
  }
  return {links, conflicts};
}

// Évaluation complète d'une revue, partagée par l'API (simulation) et la CLI (apply).
// decisions : [{id: 'idA|idB' (trié), decision: 'yes'|'no'}] ; corrections : [{type:'unlink',player_id}|{type:'merge',a,b}].
// Ordre : corrections, puis paires acceptées sur l'état corrigé, puis contrôles (refus contredits
// par une chaîne, provenance, collisions, même match sur les groupes touchés).
export function evaluateReview({ids, pairs, data, decisions = [], corrections = []}) {
  const pairId = (a, b) => [a, b].sort().join('|');
  const linked = new Map(ids.filter(p => p.link).map(p => [p.player_id, p]));
  const ops = [], touched = new Set(), seenOps = new Set();
  for (const c of corrections) {
    let op;
    if (c?.type === 'unlink' && linked.has(c.player_id)) op = {type: 'unlink', player_id: c.player_id};
    else if (c?.type === 'merge' && linked.has(c.a) && linked.has(c.b) && c.a !== c.b) op = {type: 'merge', a: c.a, b: c.b};
    else return {error: 'Correction inconnue'};
    const k = op.type === 'unlink' ? 'u:' + op.player_id : 'm:' + pairId(op.a, op.b);
    if (seenOps.has(k)) return {error: 'Correction dupliquée'};
    seenOps.add(k); ops.push(op);
    for (const id of op.type === 'unlink' ? [op.player_id] : [op.a, op.b]) touched.add(id);
  }
  const groups = existingGroups(ids);
  for (const id of [...touched]) for (const m of groups.get(groupKey(linked.get(id).link)) || []) touched.add(m.player_id);
  const corrected = applyCorrections(ids, ops);
  const known = new Map(pairs.map(p => [pairId(p.a.player_id, p.b.player_id), p]));
  const seen = new Set(), accepted = [], rejected = [], errors = [];
  for (const d of decisions) {
    if (!d || typeof d.id !== 'string' || seen.has(d.id) || !['yes', 'no'].includes(d.decision) || !known.has(d.id)) return {error: 'Décision inconnue ou dupliquée'};
    seen.add(d.id); const p = known.get(d.id);
    if (d.decision === 'no') { rejected.push(p); continue; }
    // Une paire bloquée reste acceptable si une correction touche l'un de ses groupes : buildLinks recontrôle tout.
    if (p.scope !== 'même équipe' || p.problems.length && !touched.has(p.a.player_id) && !touched.has(p.b.player_id)) errors.push({pair: d.id, problems: ['Rapprochement bloqué', ...p.problems]});
    else accepted.push([p.a.player_id, p.b.player_id]);
  }
  const result = buildLinks(corrected.ids, accepted);
  const after = corrected.ids.filter(p => p.link).map(p => p.link);
  const proposed = new Map([...after, ...result.links].map(l => [l.player_id, l]));
  for (const c of corrected.conflicts) errors.push({pair: JSON.stringify(c.op), problems: c.problems});
  for (const p of rejected) {
    const a = proposed.get(p.a.player_id), b = proposed.get(p.b.player_id);
    if (a && b && a.canonical_key === b.canonical_key && a.team_code === b.team_code) errors.push({pair: pairId(p.a.player_id, p.b.player_id), problems: ['Une chaîne de décisions acceptées relie cette paire refusée.']});
  }
  const valid = new Set((data.sources || []).filter(s => s.status === 'validated').map(s => s.drive_file_id + '|' + s.match_id));
  const evidence = new Set(data.playerStats.filter(r => valid.has(r.source_id + '|' + r.match_id)).map(r => [r.player_id, r.source_id, r.match_id, r.jersey].join('|')));
  const existing = new Set(after.map(l => l.player_id));
  for (const l of result.links) if (existing.has(l.player_id) || !evidence.has([l.player_id, l.source_id, l.source_match_id, l.jersey].join('|'))) errors.push({pair: l.player_id, problems: ['Collision ou provenance invalide.']});
  // « Même match » limité aux groupes créés ou modifiés ; les incohérences préexistantes sont listées à part.
  const affected = new Set([...result.links.map(l => l.team_code + '|' + l.canonical_key), ...corrected.changes.filter(c => c.type === 'merge').map(c => c.team_code + '|' + c.to_key)]);
  const used = new Map();
  for (const r of data.playerStats) {
    const l = proposed.get(r.player_id); if (!l || !affected.has(l.team_code + '|' + l.canonical_key)) continue;
    const k = [r.match_id, l.team_code, l.canonical_key].join('|');
    if (used.has(k) && used.get(k) !== r.player_id) { errors.push({pair: r.match_id, problems: ['Deux lignes dans un même match pour une identité canonique.']}); break; }
    used.set(k, r.player_id);
  }
  return {changes: corrected.changes, links: result.links, accepted, rejected, conflicts: [...result.conflicts, ...errors]};
}

// SQL d'application, en une transaction :
// 1. verrou de la table des liens, puis contrôle de l'état complet de chaque groupe touché
//    (groupes source et cible des corrections, groupes qui reçoivent un lien) : il doit être
//    identique à l'instantané relu, sinon exception et rien n'est écrit ;
// 2. corrections, puis insertion des nouveaux liens ;
// 3. contrôle de provenance des nouveaux liens, puis contrôle « même match » sur les groupes touchés.
// restoreSql annule exactement ces changements (à conserver en privé avec le journal).
export function linksSql({changes = [], links = [], snapshot = [], template = 'https://drive.google.com/file/d/{source_id}/view'}) {
  if (!template.includes('{source_id}')) throw Error('le modèle source_url doit contenir {source_id}');
  const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
  const fresh = links.map(l => ({...l, source_url: template.replaceAll('{source_id}', encodeURIComponent(l.source_id))}));
  // Groupes touchés et leur état attendu (tri en ordre binaire, identique à COLLATE "C").
  const touched = new Map();
  const touch = (t, k) => touched.set(t + '\u0000' + k, [t, k]);
  for (const c of changes) {
    if (c.type === 'unlink') touch(c.team_code, c.canonical_key);
    else { touch(c.team_code, c.from_key); touch(c.team_code, c.to_key); }
  }
  for (const l of fresh) touch(l.team_code, l.canonical_key);
  const rowText = r => [String(r.player_id), r.canonical_name, r.jersey, r.source_url].join('|');
  const expected = ([t, k]) => snapshot.filter(r => r.team_code === t && r.canonical_key === k).map(rowText).sort((x, y) => x < y ? -1 : x > y ? 1 : 0).join('\n');
  const out = ['begin;', 'lock table public.player_identity_links in share row exclusive mode;'];
  for (const g of touched.values()) out.push(`do $$ begin if coalesce((select string_agg(player_id::text||'|'||canonical_name||'|'||jersey||'|'||source_url, chr(10) order by player_id::text collate "C") from public.player_identity_links where team_code=${q(g[0])} and canonical_key=${q(g[1])}),'') <> ${q(expected(g))} then raise exception 'groupe_modifie_entre_temps'; end if; end $$;`);
  for (const c of changes) {
    if (c.type === 'unlink') out.push(`do $$ begin delete from public.player_identity_links where player_id=${q(c.player_id)} and team_code=${q(c.team_code)} and canonical_key=${q(c.canonical_key)}; if not found then raise exception 'lien_modifie_entre_temps'; end if; end $$;`);
    else if (c.type === 'merge') out.push(`do $$ declare n int; begin update public.player_identity_links set canonical_key=${q(c.to_key)}, canonical_name=${q(c.to_name)}, checked_at=now() where team_code=${q(c.team_code)} and canonical_key=${q(c.from_key)} and player_id in (${c.players.map(x => q(x)).join(',')}); get diagnostics n = row_count; if n <> ${c.players.length} then raise exception 'groupe_modifie_entre_temps'; end if; end $$;`);
  }
  for (const l of fresh) out.push(`insert into public.player_identity_links(player_id,canonical_key,canonical_name,team_code,jersey,source_url) values (${q(l.player_id)},${q(l.canonical_key)},${q(l.canonical_name)},${q(l.team_code)},${q(l.jersey)},${q(l.source_url)});`);
  if (fresh.length) out.push(`do $$ begin if exists (select 1 from (values ${fresh.map(l => `(${q(String(l.player_id))},${q(String(l.source_id))},${q(String(l.source_match_id))},${q(l.jersey)})`).join(',')}) v(player_id,source_id,match_id,jersey) where not exists (select 1 from public.player_stats ps join public.sources s on s.drive_file_id::text=ps.source_id::text and s.match_id=ps.match_id and s.status='validated' where ps.player_id::text=v.player_id and ps.source_id::text=v.source_id and ps.match_id::text=v.match_id and ps.jersey::text=v.jersey)) then raise exception 'provenance_invalide'; end if; end $$;`);
  const affected = [...new Set([...fresh.map(l => l.team_code + '\u0000' + l.canonical_key), ...changes.filter(c => c.type === 'merge').map(c => c.team_code + '\u0000' + c.to_key)])].map(k => k.split('\u0000'));
  if (affected.length) out.push(`do $$ begin if exists (select 1 from public.player_stats ps join public.player_identity_links l on l.player_id=ps.player_id where (l.team_code,l.canonical_key) in (${affected.map(([t, k]) => `(${q(t)},${q(k)})`).join(',')}) group by ps.match_id,l.team_code,l.canonical_key having count(distinct ps.player_id)>1) then raise exception 'conflit_meme_match'; end if; end $$;`);
  out.push('commit;');
  const before = [...touched.values()].flatMap(([t, k]) => snapshot.filter(r => r.team_code === t && r.canonical_key === k));
  // Restauration : reconstruite à partir de l'état avant (et non en inversant les opérations, qui peuvent
  // s'enchaîner : fusion puis retrait). État après calculé dans l'ordre des opérations, puis garde :
  // la restauration ne s'exécute que si la base est exactement dans cet état après (sinon un changement
  // ultérieur serait écrasé).
  const after = new Map(before.map(r => [String(r.player_id), {...r}]));
  for (const c of changes) {
    if (c.type === 'unlink') after.delete(String(c.player_id));
    else if (c.type === 'merge') for (const p of c.players) { const r = after.get(String(p)); if (r) Object.assign(r, {canonical_key: c.to_key, canonical_name: c.to_name}); }
  }
  for (const l of fresh) after.set(String(l.player_id), {...l});
  const sortText = a => a.sort((x, y) => x < y ? -1 : x > y ? 1 : 0).join('\n');
  const players = [...new Set([...before, ...after.values()].map(r => String(r.player_id)))];
  const fullText = r => [String(r.player_id), r.team_code, r.canonical_key, r.canonical_name, r.jersey, r.source_url].join('|');
  const restore = ['begin;', 'lock table public.player_identity_links in share row exclusive mode;'];
  for (const [t, k] of touched.values()) restore.push(`do $$ begin if coalesce((select string_agg(player_id::text||'|'||canonical_name||'|'||jersey||'|'||source_url, chr(10) order by player_id::text collate "C") from public.player_identity_links where team_code=${q(t)} and canonical_key=${q(k)}),'') <> ${q(sortText([...after.values()].filter(r => r.team_code === t && r.canonical_key === k).map(rowText)))} then raise exception 'etat_different_de_l_application'; end if; end $$;`);
  if (players.length) {
    const list = players.map(q).join(',');
    restore.push(`do $$ begin if coalesce((select string_agg(player_id::text||'|'||team_code||'|'||canonical_key||'|'||canonical_name||'|'||jersey||'|'||source_url, chr(10) order by player_id::text collate "C") from public.player_identity_links where player_id::text in (${list})),'') <> ${q(sortText([...after.values()].map(fullText)))} then raise exception 'etat_different_de_l_application'; end if; end $$;`);
    restore.push(`delete from public.player_identity_links where player_id::text in (${list});`);
    for (const r of before) restore.push(`insert into public.player_identity_links(player_id,canonical_key,canonical_name,team_code,jersey,source_url${r.checked_at ? ',checked_at' : ''}) values (${q(r.player_id)},${q(r.canonical_key)},${q(r.canonical_name)},${q(r.team_code)},${q(r.jersey)},${q(r.source_url)}${r.checked_at ? ',' + q(r.checked_at) : ''});`);
  }
  restore.push('commit;');
  return {sql: out.join('\n') + '\n', restoreSql: restore.join('\n') + '\n', before, links: fresh};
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
