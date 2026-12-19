import { spawnSync } from 'node:child_process';
import { parseBox } from './fiba-parser-v3.mjs';
import { buildSql } from './import-sql.mjs';

// DATABASE_URL must be provided via a secure environment variable.
// Use a restricted database credential. Never commit secrets.
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const mode = process.argv[2];
if (!['--dry-run','--apply'].includes(mode)) throw new Error('Usage: node pipeline/import-boxscore.mjs --dry-run|--apply');
// Saison à importer (code de seasons : « 2026-2027 » pour la Pro A, « LBN-D1-2026-2027 »… pour une autre compétition).
const season = process.env.SEASON || '2026-2027';
if (!/^(?:[0-9]{4}-[0-9]{4}|(?:[A-Z0-9]{2,10}-){1,3}[0-9]{4}(?:-[0-9]{4})?)$/.test(season)) throw new Error('SEASON invalide');
const q = v => "'" + String(v).replace(/'/g,"''") + "'";
function sql(query) {
  const p = spawnSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1'], {
    env:{...process.env, PGDATABASE:url}, input:query, encoding:'utf8',maxBuffer:64*1024*1024
  });
  if (p.status !== 0) throw new Error('Database query failed; inspect PostgreSQL logs');
  return p.stdout.trim();
}
function rows(query) {
  return JSON.parse(sql("select coalesce(json_agg(x),'[]'::json) from ("+query+") x;"));
}
const sources=rows("select drive_file_id,season_code,round_no,filename,raw_payload->>'text' as raw from public.sources where season_code="+q(season)+" and status in ('extracted','review') and length(raw_payload->>'text')>0 order by round_no,filename");
const used=new Set(rows("select round_no,home_team,away_team from public.matches where season_code="+q(season)).map(r=>[r.round_no,...[r.home_team,r.away_team].sort()].join(':')));
const totals={validated:0,review:0,db_errors:0};
for (const source of sources) {
  let parsed,key;
  try {
    parsed=parseBox(source.raw);
    key=[source.round_no,...parsed.teams.map(t=>t.code).sort()].join(':');
    if(used.has(key)) throw new Error('duplicate_fixture');
  } catch(e) {
    totals.review++;
    if(mode==='--apply') sql("update public.sources set status='review',issues="+q(JSON.stringify([e.message]))+"::jsonb where drive_file_id="+q(source.drive_file_id)+" and status<>'validated';");
    continue;
  }
  try {
    if(mode==='--apply') sql("begin; set local standard_conforming_strings=on; lock table public.matches in share row exclusive mode; "+buildSql(source,parsed)+"commit;");
    used.add(key); totals.validated++;
  } catch { totals.db_errors++; }
}
console.log(JSON.stringify({mode,...totals},null,2));
if(totals.db_errors) process.exitCode=1;
