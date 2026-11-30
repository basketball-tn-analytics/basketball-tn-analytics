// Rapprochement des noms de joueurs, en deux temps, avec relecture humaine.
//
// 1. Proposer :  node pipeline/reconcile-players.mjs report  --out propositions.csv [--input export.json] [--season 2026-2027]
// 2. Relire le CSV : mettre « oui » ou « non » dans la colonne decision.
// 3. Appliquer : node pipeline/reconcile-players.mjs apply --from propositions.csv [--source-url modèle] [--input export.json] [--singletons] [--conflicts conflits.csv] [--sql liens.sql.local] [--write]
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
    matches: rows('select id,season_code,played_on from public.matches'),
    sources: rows('select drive_file_id,match_id,status from public.sources where match_id is not null'),
    playerStats: rows('select match_id,team_code,player_id,jersey,source_name,source_id from public.player_stats where player_id is not null'),
    links: rows('select player_id,canonical_key,canonical_name,team_code,jersey,source_url from public.player_identity_links'),
  };
  const playerStats = data.playerStats ?? [];
  // --season limite les propositions, jamais les contrôles : toutes les lignes restent chargées.
  let scope = null;
  if (season) {
    const keep = new Set((data.matches ?? []).filter(m => m.season_code === season).map(m => m.id));
    scope = new Set(playerStats.filter(r => keep.has(r.match_id)).map(r => r.player_id));
  }
  return {playerStats, links: data.links ?? [], matches: data.matches ?? [], sources: data.sources ?? null, scope};
}

const data = load();
const ids = identities(data);
const COLS = ['decision', 'score', 'confiance', 'portee', 'motif', 'graphie_compacte', 'maillot_commun', 'blocage', 'cle_a', 'cle_b', 'equipe_a', 'id_a', 'nom_a', 'maillots_a', 'matchs_a', 'equipe_b', 'id_b', 'nom_b', 'maillots_b', 'matchs_b', 'autres_orthographes'];

if (cmd === 'report') {
  const out = opt('out');
  if (!out) throw Error('--out fichier.csv requis');
  const pairs = candidatePairs(ids, {threshold: Number(opt('threshold') ?? 0.82), crossTeam: flag('cross-team'), scope: data.scope});
  const fmt = p => ({team: [...p.teams].join('+'), jerseys: [...p.jerseys].join(' '), n: p.matches.size});
  const lines = pairs.map(({score, confidence, scope, reason, a, b, ...rest}) => {
    const fa = fmt(a), fb = fmt(b);
    const others = [...a.names.keys(), ...b.names.keys()].filter(n => n !== a.name && n !== b.name);
    return {decision: '', score, confiance: confidence, portee: scope, motif: reason, graphie_compacte: rest.compact ? 'oui' : '', maillot_commun: rest.jersey ? 'oui' : '', blocage: rest.problems.join(' | '), cle_a: a.link?.canonical_key ?? '', cle_b: b.link?.canonical_key ?? '', equipe_a: fa.team, id_a: a.player_id, nom_a: a.name, maillots_a: fa.jerseys, matchs_a: fa.n, equipe_b: fb.team, id_b: b.player_id, nom_b: b.name, maillots_b: fb.jerseys, matchs_b: fb.n, autres_orthographes: others.join(' | ')};
  });
  writeFileSync(out, '﻿' + toCsv(lines, COLS));
  const unlinked = ids.filter(p => !p.link).length;
  console.log(JSON.stringify({identites: ids.length, deja_rapprochees: ids.length - unlinked, non_rapprochees: unlinked, propositions: pairs.length, haute: pairs.filter(p => p.confidence === 'haute').length, moyenne: pairs.filter(p => p.confidence === 'moyenne').length, faible: pairs.filter(p => p.confidence === 'faible').length, bloquees: pairs.filter(p => p.problems.length).length, inter_clubs_signales: pairs.filter(p => p.scope !== 'même équipe').length, fichier: out}, null, 2));
}

if (cmd === 'apply') {
  const from = opt('from');
  if (!from) throw Error('--from fichier.csv requis');
  const reviewed = parseCsv(readFileSync(from, 'utf8').replace(/^﻿/, ''));
  const yes = v => /^(oui|o|yes|y|x|1)$/i.test(String(v).trim());
  const known = new Map(ids.map(p => [String(p.player_id), p.player_id]));
  const accepted = reviewed.filter(r => yes(r.decision)).map(r => [known.get(String(r.id_a)) ?? r.id_a, known.get(String(r.id_b)) ?? r.id_b]);
  const {links, conflicts} = buildLinks(ids, accepted, {includeSingletons: flag('singletons')});
  const template = opt('source-url') ?? 'https://drive.google.com/file/d/{source_id}/view';
  // Traçabilité : l'URL doit contenir l'identifiant de la feuille de match.
  if (!template.includes('{source_id}')) throw Error('--source-url doit contenir {source_id}');
  const linkedIds = new Set(data.links.map(l => String(l.player_id)));
  const fresh = links.filter(l => !linkedIds.has(String(l.player_id))).map(l => ({...l, source_url: template ? template.replaceAll('{source_id}', encodeURIComponent(l.source_id)) : null}));
  if (opt('conflicts')) writeFileSync(opt('conflicts'), '﻿' + toCsv(conflicts.map(c => ({joueurs: c.players.join(' | '), raisons: c.problems.join(' | ')})), ['joueurs', 'raisons']));
  const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
  // Insertion simple : la clé primaire player_id fait échouer la transaction si un lien est apparu entre-temps.
  // Contrôle final dans la transaction : aucun groupe (équipe, clé) avec deux player_id dans un même match.
  const sql = 'begin;\n' + fresh.map(l => `insert into public.player_identity_links(player_id,canonical_key,canonical_name,team_code,jersey,source_url) values (${q(l.player_id)},${q(l.canonical_key)},${q(l.canonical_name)},${q(l.team_code)},${q(l.jersey)},${q(l.source_url)});`).join('\n') +
    (fresh.length ? `\ndo $$ begin if exists (select 1 from (values ${fresh.map(l => `(${q(String(l.player_id))},${q(String(l.source_id))},${q(String(l.source_match_id))},${q(l.jersey)})`).join(',')}) v(player_id,source_id,match_id,jersey) where not exists (select 1 from public.player_stats ps join public.sources s on s.drive_file_id::text=ps.source_id::text and s.match_id=ps.match_id and s.status='validated' where ps.player_id::text=v.player_id and ps.source_id::text=v.source_id and ps.match_id::text=v.match_id and ps.jersey::text=v.jersey)) then raise exception 'provenance_invalide'; end if; end $$;` : '') +
    `\ndo $$ begin if exists (select 1 from public.player_stats ps join public.player_identity_links l on l.player_id=ps.player_id group by ps.match_id,l.team_code,l.canonical_key having count(distinct ps.player_id)>1) then raise exception 'conflit_meme_match'; end if; end $$;\ncommit;\n`;
  if (opt('sql')) writeFileSync(opt('sql'), sql);
  console.log(JSON.stringify({paires_validees: accepted.length, liens_a_creer: fresh.length, groupes_refuses: conflicts.length, conflits: conflicts, source_url: template, ecriture: flag('write') ? 'oui' : 'non (ajouter --write)'}, null, 2));
  if (conflicts.length) { console.error('Groupes refusés : corriger la relecture avant écriture.'); process.exitCode = 1; }
  else if (flag('write')) {
    psql(sql); console.log('Liens écrits.');
  }
}
