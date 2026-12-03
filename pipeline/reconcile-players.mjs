// Rapprochement des noms de joueurs, en deux temps, avec relecture humaine.
//
// 1. Proposer :  node pipeline/reconcile-players.mjs report  --out propositions.csv [--input export.json] [--season 2026-2027]
// 2. Relire le CSV : mettre « oui » ou « non » dans la colonne decision.
//    Corrections de liens existants (colonne action) : « retirer » (id_a = identité à délier)
//    ou « fusionner » (id_a et id_b : deux identités de clés différentes, même équipe).
//    Chaque ligne doit porter la révision des données actuelles ; les refus (« non ») sont contrôlés.
//    --write exige --journal fichier.json (nouveau fichier : état avant + SQL de restauration, à garder en privé)
//    et checked_at sur chaque lien touché.
// 3. Appliquer : node pipeline/reconcile-players.mjs apply --from propositions.csv [--source-url modèle] [--input export.json] [--conflicts conflits.csv] [--sql liens.sql.local] [--write --journal journal.json]
//
// player_identity_links exige player_id (clé primaire), canonical_key, canonical_name, team_code,
// jersey et source_url. jersey = maillot le plus fréquent du player_id ; source_url est construite
// à partir de player_stats.source_id (défaut : https://drive.google.com/file/d/{source_id}/view), vérifiée en transaction.
// Aucun rapprochement entre clubs n'est appliqué.
//
// Source des données : --input (JSON au format de /api/stats) ou, à défaut, DATABASE_URL via psql.
// Les CSV et .sql.local sont ignorés par git : ils contiennent des noms réels et restent privés.
// Sans --write, rien n'est écrit en base.
import {readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {identities, candidatePairs, evaluateReview, linksSql, toCsv, parseCsv} from './identity.mjs';
const {revisionOf, COLUMNS} = createRequire(import.meta.url)('../api/_lib/revision.js');

const args = process.argv.slice(2);
const cmd = args[0];
const opt = name => { const i = args.indexOf('--' + name); return i < 0 ? undefined : args[i + 1]; };
const flag = name => args.includes('--' + name);
if (!['report', 'apply'].includes(cmd)) {
  console.error('Usage: node pipeline/reconcile-players.mjs report --out fichier.csv | apply --from fichier.csv [--write]');
  process.exit(2);
}

function psql(query) {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error('Fournir --input export.json ou DATABASE_URL');
  const p = spawnSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {env: {...process.env, PGDATABASE: url}, input: query, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  if (p.status !== 0) throw Error('Requête base en échec ; voir les journaux PostgreSQL');
  return p.stdout.trim();
}
const rows = query => JSON.parse(psql("select coalesce(json_agg(x),'[]'::json) from (" + query + ") x;"));

function load() {
  const season = opt('season');
  let data;
  if (opt('input')) data = JSON.parse(readFileSync(opt('input'), 'utf8'));
  else data = {
    // Mêmes colonnes et mêmes lignes que /api/identity-review : la révision doit être identique.
    matches: rows('select ' + COLUMNS.matches.join(',') + ' from public.matches'),
    sources: rows('select ' + COLUMNS.sources.join(',') + ' from public.sources'),
    playerStats: rows('select ' + COLUMNS.playerStats.join(',') + ' from public.player_stats'),
    // checked_at en plus, pour le journal de restauration (hors révision).
    links: rows('select ' + COLUMNS.links.join(',') + ',checked_at from public.player_identity_links'),
  };
  const playerStats = data.playerStats ?? [];
  // --season limite les propositions, jamais les contrôles : toutes les lignes restent chargées.
  let scope = null;
  if (season) {
    const keep = new Set((data.matches ?? []).filter(m => m.season_code === season).map(m => m.id));
    scope = new Set(playerStats.filter(r => keep.has(r.match_id)).map(r => r.player_id));
  }
  return {playerStats, links: data.links ?? [], matches: data.matches ?? [], sources: data.sources ?? null, scope, revision: revisionOf(data), raw: data};
}

const data = load();
const ids = identities(data);
const COLS = ['decision', 'action', 'revision', 'score', 'confiance', 'portee', 'motif', 'graphie_compacte', 'maillot_commun', 'blocage', 'cle_a', 'cle_b', 'equipe_a', 'id_a', 'nom_a', 'maillots_a', 'matchs_a', 'equipe_b', 'id_b', 'nom_b', 'maillots_b', 'matchs_b', 'autres_orthographes'];

if (cmd === 'report') {
  const out = opt('out');
  if (!out) throw Error('--out fichier.csv requis');
  const pairs = candidatePairs(ids, {threshold: Number(opt('threshold') ?? 0.82), crossTeam: flag('cross-team'), scope: data.scope, sameJersey: true});
  const fmt = p => ({team: [...p.teams].join('+'), jerseys: [...p.jerseys].join(' '), n: p.matches.size});
  const lines = pairs.map(({score, confidence, scope, reason, a, b, ...rest}) => {
    const fa = fmt(a), fb = fmt(b);
    const others = [...a.names.keys(), ...b.names.keys()].filter(n => n !== a.name && n !== b.name);
    return {decision: '', action: '', revision: data.revision, score, confiance: confidence, portee: scope, motif: reason, graphie_compacte: rest.compact ? 'oui' : '', maillot_commun: rest.jersey ? 'oui' : '', blocage: rest.problems.join(' | '), cle_a: a.link?.canonical_key ?? '', cle_b: b.link?.canonical_key ?? '', equipe_a: fa.team, id_a: a.player_id, nom_a: a.name, maillots_a: fa.jerseys, matchs_a: fa.n, equipe_b: fb.team, id_b: b.player_id, nom_b: b.name, maillots_b: fb.jerseys, matchs_b: fb.n, autres_orthographes: others.join(' | ')};
  });
  writeFileSync(out, '﻿' + toCsv(lines, COLS));
  const unlinked = ids.filter(p => !p.link).length;
  console.log(JSON.stringify({identites: ids.length, deja_rapprochees: ids.length - unlinked, non_rapprochees: unlinked, propositions: pairs.length, haute: pairs.filter(p => p.confidence === 'haute').length, moyenne: pairs.filter(p => p.confidence === 'moyenne').length, faible: pairs.filter(p => p.confidence === 'faible').length, bloquees: pairs.filter(p => p.problems.length).length, inter_clubs_signales: pairs.filter(p => p.scope !== 'même équipe').length, fichier: out}, null, 2));
}

if (cmd === 'apply') {
  const from = opt('from');
  if (!from) throw Error('--from fichier.csv requis');
  const reviewed = parseCsv(readFileSync(from, 'utf8').replace(/^﻿/, ''));
  // La revue doit porter exactement sur l'état actuel des données (même révision que la page).
  const stale = reviewed.filter(r => (r.decision || r.action) && r.revision !== data.revision);
  if (stale.length) { console.error(stale.length + ' ligne(s) avec une révision absente ou périmée : relancer la revue sur les données actuelles. Rien n\'est appliqué.'); process.exit(1); }
  const yes = v => /^oui$/i.test(String(v).trim()), no = v => /^non$/i.test(String(v).trim());
  const action = r => String(r.action ?? '').trim().toLowerCase();
  const corrections = [], decisions = [];
  for (const r of reviewed) {
    if (action(r)) {
      if (!yes(r.decision)) continue;
      corrections.push(action(r) === 'retirer' ? {type: 'unlink', player_id: r.id_a} : action(r) === 'fusionner' ? {type: 'merge', a: r.id_a, b: r.id_b} : {type: action(r)});
    } else if (yes(r.decision) || no(r.decision)) decisions.push({id: [r.id_a, r.id_b].sort().join('|'), decision: yes(r.decision) ? 'yes' : 'no'});
  }
  // Mêmes candidats et même évaluation que la simulation de la page : refus, chaînes, corrections, provenance.
  const pairs = candidatePairs(ids, {crossTeam: true, sameJersey: true});
  const rev = evaluateReview({ids, pairs, data, decisions, corrections});
  if (rev.error) { console.error(rev.error + '. Rien n\'est appliqué.'); process.exit(1); }
  const template = opt('source-url') ?? 'https://drive.google.com/file/d/{source_id}/view';
  if (!template.includes('{source_id}')) throw Error('--source-url doit contenir {source_id}');
  const {sql, restoreSql, before, links: fresh} = linksSql({changes: rev.changes, links: rev.links, snapshot: data.links, template});
  if (opt('conflicts')) writeFileSync(opt('conflicts'), '﻿' + toCsv(rev.conflicts.map(c => ({element: c.players ? c.players.join(' | ') : c.pair, raisons: c.problems.join(' | ')})), ['element', 'raisons']));
  if (opt('sql')) writeFileSync(opt('sql'), sql);
  console.log(JSON.stringify({revision: data.revision, corrections: rev.changes.map(c => c.type === 'unlink' ? {retirer: c.player_id, cle: c.canonical_key} : {fusionner: c.from_key, vers: c.to_key, identites: c.players.length}), paires_acceptees: rev.accepted.length, paires_refusees: rev.rejected.length, liens_a_creer: fresh.length, conflits: rev.conflicts, source_url: template, ecriture: flag('write') ? 'oui' : 'non (ajouter --write)'}, null, 2));
  if (rev.conflicts.length) { console.error('Conflits : corriger la revue avant écriture.'); process.exitCode = 1; }
  else if (flag('write')) {
    // Journal privé obligatoire, écrit avant l'écriture : état avant, SQL appliqué et SQL de restauration.
    const journal = opt('journal');
    if (!journal) throw Error('--journal fichier.json requis avec --write (journal privé de restauration)');
    // Restauration exacte : checked_at de chaque ligne touchée obligatoire (absent d'un export --input incomplet).
    if (before.some(r => !r.checked_at)) throw Error('checked_at manquant dans l\'instantané des liens : écriture refusée (relire depuis la base ou fournir checked_at)');
    // La révision n'est pas un verrou global : relecture juste avant l'écriture, toute différence annule.
    if (!opt('input') && revisionOf(load().raw) !== data.revision) { console.error('Données modifiées depuis la lecture : rien n\'est appliqué.'); process.exit(1); }
    // Journal jamais écrasé (wx) : un ancien journal reste la seule trace de son SQL de restauration.
    writeFileSync(journal, JSON.stringify({at: new Date().toISOString(), revision: data.revision, before, changes: rev.changes, links: fresh, sql, restoreSql}, null, 2), {flag: 'wx', mode: 0o600});
    psql(sql); console.log('Écriture effectuée. Journal : ' + journal + ' (le SQL de restauration vérifie l\'état courant avant d\'agir)');
  }
}
