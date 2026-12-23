// Cartes d'une journée (accueil, onglet Matchs, fans) : une seule source pour réunir feuilles de match,
// résultats externes et calendrier saisi. Fonctions pures (testées dans tests/unit.mjs), sans DOM ni horloge :
// l'heure de référence est injectée (horloge du serveur des fans quand elle est connue).
//
// Statuts d'une carte :
//   scheduled : affiche future (calendrier), pronostic possible si le serveur l'a ouvert ;
//   pending   : heure dépassée sans score connu, pronostic fermé ; live: true dans les 2 h 30 qui suivent
//               le coup d'envoi (match en cours : aucun score en direct, lien vers le diffuseur) ;
//               une affiche dont l'heure est à confirmer (time_tbc) reste « scheduled » jusqu'à la fin de son jour ;
//   external  : score relevé sur une source externe, sans feuille de match (aucun lien vers une fiche, aucun leader) ;
//   final     : feuille importée, non validée (score seul, pas de performances individuelles) ;
//   verified  : feuille validée (résumé, leaders, vote MVP selon la fenêtre du serveur).
// Un conflit (domicile/extérieur inversés entre calendrier et résultat) est signalé, jamais résolu en silence :
// les pronostics de l'affiche ne sont pas réattribués au match inversé.

import {latestRound} from './phases.js';

export const STATUSES = ['scheduled', 'pending', 'external', 'final', 'verified'];
const SCORED = new Set(['external', 'final', 'verified']);
const finite = x => Number.isFinite(x);
// Après l'heure du coup d'envoi, une affiche sans score est « en cours » pendant cette durée (match + marge).
export const LIVE_MS = 150 * 60 * 1000;
// Fin du jour d'une affiche à l'heure de Tunis (UTC+1 toute l'année).
export const endOfDay = t => (Math.floor((t + 3600000) / 86400000) + 1) * 86400000 - 3600000;
const ordered = g => [g.season_code, g.round_no, g.home_team, g.away_team].join('|');
const unordered = g => [g.season_code, g.round_no, ...[g.home_team, g.away_team].sort()].join('|');

// Phase de chaque journée (clé saison:journée).
export function phaseMap(rounds = []) { return new Map(rounds.map(r => [r.season_code + ':' + r.round_no, r.phase])); }

// Une journée entre dans le filtre si sa phase correspond ; une phase inconnue reste seulement dans « Toutes ».
export function inPhase(phases, season, round, phase) {
  if (!phase || phase === 'all') return true;
  return phases.get(season + ':' + round) === phase;
}

/**
 * @param {object} o
 * @param {string} o.season
 * @param {string} [o.phase] 'all' par défaut
 * @param {Array} o.matches feuilles importées (status final)
 * @param {Array} [o.rounds] phases des journées
 * @param {Array|null} [o.fixtures] calendrier des fans (toutes les affiches, avec ou sans result) ; null = indisponible
 * @param {Array} [o.externalResults]
 * @param {number} o.now heure de référence (ms)
 * @returns {{cards: Array, rounds: number[], lastPlayed: number|null, nextScheduled: number|null, conflicts: Array}}
 */
export function matchdayCards({season, phase = 'all', matches = [], rounds = [], fixtures = [], externalResults = [], now}) {
  if (!finite(now)) throw new Error('matchdayCards : heure de référence requise');
  const phases = phaseMap(rounds);
  const keep = g => g.season_code === season && finite(g.round_no) && inPhase(phases, season, g.round_no, phase);
  const card = (g, extra) => {
    const ph = phases.get(season + ':' + g.round_no);
    return {season_code: season, round_no: g.round_no, phase: ph ?? null, phaseKnown: ph != null, home_team: g.home_team, away_team: g.away_team,
      match_id: null, fixture_id: null, tipoff_at: null, time_tbc: false, played_on: null, home_score: null, away_score: null, verified: false,
      source: null, predict: false, conflict: null, ...extra};
  };

  const ms = matches.filter(m => keep(m) && m.home_team && m.away_team);
  const byId = new Map(ms.map(m => [String(m.id), m])), byOrdered = new Map(ms.map(m => [ordered(m), m])), byUnordered = new Map(ms.map(m => [unordered(m), m]));
  const exts = externalResults.filter(e => keep(e) && finite(e.home_score) && finite(e.away_score));
  const extByUnordered = new Map(exts.map(e => [unordered(e), e]));
  const used = new Set(), usedExt = new Set(), seenFixture = new Set(), cards = [], conflicts = [];
  const fromMatch = (m, extra = {}) => card(m, {match_id: m.id, played_on: m.played_on ?? null, home_score: finite(m.home_score) ? m.home_score : null, away_score: finite(m.away_score) ? m.away_score : null,
    verified: !!m.verified, source: 'sheet', status: finite(m.home_score) && finite(m.away_score) ? (m.verified ? 'verified' : 'final') : 'pending', ...extra});
  const fromExternal = (e, extra = {}) => card(e, {home_score: e.home_score, away_score: e.away_score, source: 'external', status: 'external', ...extra});

  // L'API des fans renvoie les affiches d'une saison sans season_code : on les rattache à la saison demandée.
  for (const f of (fixtures ?? []).map(f => f.season_code == null ? {...f, season_code: season} : f).filter(keep)) {
    const k = unordered(f);
    if (seenFixture.has(k)) { conflicts.push({type: 'duplicate-fixture', fixture_id: f.id, round_no: f.round_no}); continue; }
    seenFixture.add(k);
    const fx = {fixture_id: f.id ?? null, tipoff_at: f.tipoff_at ?? null, time_tbc: !!f.time_tbc};
    // 1. Lien explicite donné par le serveur, 2. même journée et même paire ordonnée.
    let m = f.result?.match_id != null ? byId.get(String(f.result.match_id)) : null;
    m ??= byOrdered.get(ordered(f));
    if (m && !used.has(m.id)) { used.add(m.id); cards.push(fromMatch(m, fx)); continue; }
    // 3. Paire inversée : on montre le match importé, on signale, on ne rattache pas les pronostics.
    const rev = byUnordered.get(k);
    if (rev && !used.has(rev.id)) {
      used.add(rev.id); conflicts.push({type: 'reversed', fixture_id: f.id, match_id: rev.id, round_no: f.round_no});
      cards.push(fromMatch(rev, {tipoff_at: fx.tipoff_at, conflict: 'reversed'})); continue;
    }
    // 4. Score externe concordant : il remplace l'affiche, sans créer de seconde carte.
    const e = extByUnordered.get(k);
    if (e && !byUnordered.has(k)) {
      usedExt.add(e); const rv = e.home_team !== f.home_team;
      if (rv) conflicts.push({type: 'reversed-external', fixture_id: f.id, round_no: f.round_no});
      cards.push(fromExternal(e, {...fx, conflict: rv ? 'reversed' : null, ...(rv ? {fixture_id: null} : {})})); continue;
    }
    // 5. Affiche seule : future ou en attente de résultat. Le serveur décide de l'ouverture du pronostic.
    const t = Date.parse(f.tipoff_at), before = finite(t) && now < t, future = before || (fx.time_tbc && finite(t) && now < endOfDay(t));
    const live = finite(t) && !future && now < t + LIVE_MS;
    cards.push(card(f, {...fx, source: 'fixture', status: future ? 'scheduled' : 'pending', live, predict: before && f.open !== false && !f.result}));
  }
  for (const m of ms) if (!used.has(m.id)) cards.push(fromMatch(m));
  for (const e of exts) if (!usedExt.has(e) && !byUnordered.has(unordered(e))) cards.push(fromExternal(e));

  const order = c => c.played_on ?? (c.tipoff_at ? c.tipoff_at.slice(0, 10) : '9999');
  cards.sort((a, b) => a.round_no - b.round_no || String(order(a)).localeCompare(String(order(b))) || String(a.tipoff_at ?? '').localeCompare(String(b.tipoff_at ?? '')) || String(a.home_team).localeCompare(b.home_team));
  const rs = [...new Set(cards.map(c => c.round_no))].sort((a, b) => a - b);
  const scored = cards.filter(c => SCORED.has(c.status)), sched = cards.filter(c => c.status === 'scheduled').map(c => c.round_no);
  return {cards, rounds: rs, lastPlayed: latestRound(rounds, season, scored), nextScheduled: sched.length ? Math.min(...sched) : null, conflicts};
}

// Journée affichée : lien explicite valide, sinon dernière journée avec résultats dans la phase, sinon première programmée.
export function pickRound(day, requested) {
  const r = Number(requested);
  if (requested !== '' && requested != null && day.rounds.includes(r)) return r;
  return day.lastPlayed ?? day.nextScheduled ?? day.rounds[0] ?? null;
}

// Compteurs d'une journée : cartes connues, scores, feuilles validées (aucun dénominateur inventé).
export function roundCounts(day, round) {
  const cs = day.cards.filter(c => c.round_no === round);
  return {cards: cs.length, scored: cs.filter(c => SCORED.has(c.status)).length, verified: cs.filter(c => c.status === 'verified').length,
    pending: cs.filter(c => c.status === 'pending').length, scheduled: cs.filter(c => c.status === 'scheduled').length};
}

// Affiche mise en avant d'une journée (plan #56, validé par ChatGPT) : club suivi présent dans la journée,
// sinon prochaine affiche ouverte (la plus proche), sinon plus petit écart final sur une feuille validée
// (égalité : date puis identifiant). Retourne la carte et la raison du choix, ou null.
export function pickFeatured(cards, {fav = null, now} = {}) {
  if (!cards?.length) return null;
  const when = c => Date.parse(c.tipoff_at ?? (c.played_on ? c.played_on + 'T12:00:00Z' : '')) || Infinity;
  if (fav) {
    const f = cards.filter(c => c.home_team === fav || c.away_team === fav).sort((a, b) => when(a) - when(b))[0];
    if (f) return {card: f, reason: 'fav'};
  }
  const open = cards.filter(c => c.status === 'scheduled' && (!Number.isFinite(now) || when(c) > now)).sort((a, b) => when(a) - when(b))[0];
  if (open) return {card: open, reason: 'next'};
  // Plus petit écart : feuilles validées d'abord, sinon feuilles importées non encore validées.
  const closest = status => cards.filter(c => c.status === status && Number.isFinite(c.home_score) && Number.isFinite(c.away_score))
    .sort((a, b) => Math.abs(a.home_score - a.away_score) - Math.abs(b.home_score - b.away_score) || when(a) - when(b) || String(a.match_id).localeCompare(String(b.match_id), undefined, {numeric: true}))[0];
  const v = closest('verified');
  if (v) return {card: v, reason: 'closest'};
  const f = closest('final');
  return f ? {card: f, reason: 'closest-final'} : null;
}
