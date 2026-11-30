// Rapprochement des noms de joueurs, en deux temps, avec relecture humaine.
//
// 1. Proposer :  node pipeline/reconcile-players.mjs report  --out propositions.csv [--input export.json] [--season 2026-2027]
// 2. Relire le CSV : mettre « oui » ou « non » dans la colonne decision.
// 3. Appliquer : node pipeline/reconcile-players.mjs apply --from propositions.csv [--input export.json] [--singletons] [--sql liens.sql.local] [--write]
//
// Source des données : --input (JSON au format de /api/stats) ou, à défaut, DATABASE_URL via psql.
// Les CSV et .sql.local sont ignorés par git : ils contiennent des noms réels et restent privés.
// Sans --write, rien n'est écrit en base.
import {readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {identities, candidatePairs, buildLinks, toCsv, parseCsv} from './identity.mjs';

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
    matches: rows('select id,season_code from public.matches'),
    playerStats: rows('select match_id,team_code,player_id,jersey,source_name from public.player_stats where player_id is not null'),
    links: rows('select player_id,canonical_key,canonical_name,team_code from public.player_identity_links'),
  };
  let playerStats = data.playerStats ?? [];
  if (season) {
    const keep = new Set((data.matches ?? []).filter(m => m.season_code === season).map(m => m.id));
    playerStats = playerStats.filter(r => keep.has(r.match_id));
  }
  return {playerStats, links: data.links ?? []};
}

const data = load();
const ids = identities(data);
const COLS = ['decision', 'score', 'confiance', 'portee', 'motif', 'equipe_a', 'id_a', 'nom_a', 'maillots_a', 'matchs_a', 'equipe_b', 'id_b', 'nom_b', 'maillots_b', 'matchs_b', 'autres_orthographes'];

if (cmd === 'report') {
  const out = opt('out');
  if (!out) throw Error('--out fichier.csv requis');
  const pairs = candidatePairs(ids, {threshold: Number(opt('threshold') ?? 0.82)});
  const fmt = p => ({team: [...p.teams].join('+'), jerseys: [...p.jerseys].join(' '), n: p.matches.size});
  const lines = pairs.map(({score, confidence, scope, reason, a, b}) => {
    const fa = fmt(a), fb = fmt(b);
    const others = [...a.names.keys(), ...b.names.keys()].filter(n => n !== a.name && n !== b.name);
    return {decision: '', score, confiance: confidence, portee: scope, motif: reason, equipe_a: fa.team, id_a: a.player_id, nom_a: a.name, maillots_a: fa.jerseys, matchs_a: fa.n, equipe_b: fb.team, id_b: b.player_id, nom_b: b.name, maillots_b: fb.jerseys, matchs_b: fb.n, autres_orthographes: others.join(' | ')};
  });
  writeFileSync(out, '﻿' + toCsv(lines, COLS));
  const unlinked = ids.filter(p => !p.link).length;
  console.log(JSON.stringify({identites: ids.length, deja_rapprochees: ids.length - unlinked, non_rapprochees: unlinked, propositions: pairs.length, haute: pairs.filter(p => p.confidence === 'haute').length, transferts_possibles: pairs.filter(p => p.scope !== 'même équipe').length, fichier: out}, null, 2));
}

if (cmd === 'apply') {
  const from = opt('from');
  if (!from) throw Error('--from fichier.csv requis');
  const reviewed = parseCsv(readFileSync(from, 'utf8').replace(/^﻿/, ''));
  const yes = v => /^(oui|o|yes|y|x|1)$/i.test(String(v).trim());
  const known = new Map(ids.map(p => [String(p.player_id), p.player_id]));
  const accepted = reviewed.filter(r => yes(r.decision)).map(r => [known.get(String(r.id_a)) ?? r.id_a, known.get(String(r.id_b)) ?? r.id_b]);
  const {links, conflicts} = buildLinks(ids, accepted, {includeSingletons: flag('singletons')});
  const existing = new Map(data.links.map(l => [l.player_id + '|' + l.team_code, l]));
  const fresh = [], clashes = [];
  for (const l of links) {
    const e = existing.get(l.player_id + '|' + l.team_code);
    if (!e) fresh.push(l); else if (e.canonical_key !== l.canonical_key) clashes.push({player_id: l.player_id, actuel: e.canonical_key, propose: l.canonical_key});
  }
  const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
  // Non destructif : on n'écrase jamais un lien existant.
  const sql = 'begin;\n' + fresh.map(l => `insert into public.player_identity_links(player_id,canonical_key,canonical_name,team_code) select ${q(l.player_id)},${q(l.canonical_key)},${q(l.canonical_name)},${q(l.team_code)} where not exists (select 1 from public.player_identity_links where player_id=${q(l.player_id)} and team_code=${q(l.team_code)});`).join('\n') + '\ncommit;\n';
  if (opt('sql')) writeFileSync(opt('sql'), sql);
  console.log(JSON.stringify({paires_validees: accepted.length, liens_a_creer: fresh.length, conflits_meme_match: conflicts, liens_existants_differents: clashes, ecriture: flag('write') ? 'oui' : 'non (ajouter --write)'}, null, 2));
  if (conflicts.length || clashes.length) { console.error('Conflits à résoudre avant écriture.'); process.exitCode = 1; }
  else if (flag('write')) { psql(sql); console.log('Liens écrits.'); }
}
