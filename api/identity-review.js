// Protected, read-only identity review. POST performs a simulation, never a write.
'use strict';
const {guard, reader} = require('./_lib/supabase.js');
const {createHash} = require('node:crypto');
const MAX_DECISIONS = 5000, MAX_CORRECTIONS = 500;
async function load() {
  const read = reader();
  const [matches, sources, playerStats, links] = await Promise.all([
    read('matches','id,season_code,round_no,played_on','id'),
    read('sources','drive_file_id,match_id,status','drive_file_id'),
    read('player_stats','match_id,team_code,player_id,jersey,source_name,source_id','match_id,team_code,player_id'),
    read('player_identity_links','player_id,canonical_key,canonical_name,team_code,jersey,source_url','player_id'),
  ]);
  return {matches,sources,playerStats,links};
}
function pairId(a,b) { return [a,b].sort().join('|'); }
function revisionOf(data) {
  const hash=createHash('sha256');
  for(const key of ['matches','sources','playerStats','links']) {
    hash.update(key);
    hash.update(JSON.stringify((data[key]||[]).map(r=>JSON.stringify(Object.entries(r).sort(([a],[b])=>a.localeCompare(b)))).sort()));
  }
  return hash.digest('hex');
}
async function context(data, engine) {
  const lib=engine || await import('../pipeline/identity.mjs');
  const ids=lib.identities(data);
  const pairs=lib.candidatePairs(ids,{crossTeam:true});
  return {lib,ids,pairs,revision:revisionOf(data)};
}
function report(ctx,data) {
  const matches=new Map(data.matches.map(m=>[m.id,m]));
  const sourceUrl=id=>id && /^[A-Za-z0-9_-]+$/.test(String(id)) ? 'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/view' : null;
  const person=p=>({
    id:p.player_id,name:p.name,variants:[...p.names.keys()],teams:[...p.teams],jerseys:[...p.jerseys],
    matches:p.matches.size,canonical:p.link?.canonical_name??null,canonicalKey:p.link?.canonical_key??null,
    sourceUrl:sourceUrl(p.source_id),sourceDate:matches.get(p.source_match_id)?.played_on??null,
    sourceRound:matches.get(p.source_match_id)?.round_no??null,sourceJersey:p.jersey,
    appearances:[...p.matches].map(id=>({date:matches.get(id)?.played_on??null,round:matches.get(id)?.round_no??null,season:matches.get(id)?.season_code??null})).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
  });
  const pairs=ctx.pairs.map(p=>({id:pairId(p.a.player_id,p.b.player_id),score:p.score,confidence:p.confidence,scope:p.scope,reason:p.reason,compact:p.compact,jersey:p.jersey,problems:p.problems,a:person(p.a),b:person(p.b)}));
  // Liens existants suspects (même match dans un groupe, nom source sans rapport) : à corriger.
  const byId=new Map(ctx.ids.map(p=>[p.player_id,p]));
  const linkIssues=ctx.lib.existingLinkIssues(ctx.ids).map(i=>({team:i.team_code,canonical:i.canonical_name,canonicalKey:i.canonical_key,problems:i.problems,unrelated:i.unrelated,members:i.members.map(id=>person(byId.get(id)))}));
  return {revision:ctx.revision,identities:ctx.ids.length,linked:ctx.ids.filter(p=>p.link).length,pairs,linkIssues};
}
function simulate(ctx,data,body) {
  if(!body || body.revision!==ctx.revision) return [409,{error:'Les données ont changé. Recharge les propositions avant de valider.'}];
  if(!Array.isArray(body.decisions)||body.decisions.length>MAX_DECISIONS) return [400,{error:'Décisions invalides'}];
  const corrections=body.corrections??[];
  if(!Array.isArray(corrections)||corrections.length>MAX_CORRECTIONS) return [400,{error:'Corrections invalides'}];
  const linkedIds=new Set(ctx.ids.filter(p=>p.link).map(p=>p.player_id)),ops=[],touched=new Set();
  for(const c of corrections){
    if(c?.type==='unlink'&&linkedIds.has(c.player_id)){ops.push({type:'unlink',player_id:c.player_id});touched.add(c.player_id);}
    else if(c?.type==='merge'&&linkedIds.has(c.a)&&linkedIds.has(c.b)&&c.a!==c.b){ops.push({type:'merge',a:c.a,b:c.b});touched.add(c.a);touched.add(c.b);}
    else return [400,{error:'Correction inconnue'}];
  }
  // Corrections d'abord : les paires sont ensuite évaluées sur l'état corrigé.
  const corrected=ctx.lib.applyCorrections(ctx.ids,ops);
  const groupOf=new Map();for(const p of ctx.ids)if(p.link){const k=p.link.team_code+'|'+p.link.canonical_key;if(!groupOf.has(k))groupOf.set(k,[]);groupOf.get(k).push(p.player_id);}
  for(const id of [...touched]){const p=ctx.ids.find(x=>x.player_id===id);for(const m of groupOf.get(p.link.team_code+'|'+p.link.canonical_key)||[])touched.add(m);}
  const known=new Map(ctx.pairs.map(p=>[pairId(p.a.player_id,p.b.player_id),p]));
  const seen=new Set(), accepted=[], rejected=[], errors=[];
  for(const d of body.decisions){
    if(!d||typeof d.id!=='string'||seen.has(d.id)||!['yes','no'].includes(d.decision)||!known.has(d.id)) return [400,{error:'Décision inconnue ou dupliquée'}];
    seen.add(d.id);const p=known.get(d.id);
    if(d.decision==='no'){rejected.push(p);continue;}
    // Une paire bloquée reste acceptable si une correction touche l'un de ses groupes : buildLinks recontrôle tout.
    if(p.scope!=='même équipe'||p.problems.length&&!touched.has(p.a.player_id)&&!touched.has(p.b.player_id))errors.push({pair:d.id,problems:['Rapprochement bloqué',...p.problems]});
    else accepted.push([p.a.player_id,p.b.player_id]);
  }
  const result=ctx.lib.buildLinks(corrected.ids,accepted);
  const after=corrected.ids.filter(p=>p.link).map(p=>p.link);
  const proposed=new Map([...after,...result.links].map(l=>[l.player_id,l]));
  for(const c of corrected.conflicts)errors.push({pair:JSON.stringify(c.op),problems:c.problems});
  for(const p of rejected){
    const a=proposed.get(p.a.player_id),b=proposed.get(p.b.player_id);
    if(a&&b&&a.canonical_key===b.canonical_key&&a.team_code===b.team_code) errors.push({pair:pairId(p.a.player_id,p.b.player_id),problems:['Une chaîne de décisions acceptées relie cette paire refusée.']});
  }
  const valid=new Set(data.sources.filter(s=>s.status==='validated').map(s=>s.drive_file_id+'|'+s.match_id));
  const evidence=new Set(data.playerStats.filter(r=>valid.has(r.source_id+'|'+r.match_id)).map(r=>[r.player_id,r.source_id,r.match_id,r.jersey].join('|')));
  const existing=new Set(after.map(l=>l.player_id));
  const used=new Map();
  for(const l of result.links){
    if(existing.has(l.player_id)||!evidence.has([l.player_id,l.source_id,l.source_match_id,l.jersey].join('|'))) errors.push({pair:l.player_id,problems:['Collision ou provenance invalide.']});
  }
  // Contrôle « même match » limité aux groupes créés ou modifiés ; les incohérences
  // préexistantes sont listées à part (linkIssues) et ne bloquent pas les autres décisions.
  const affected=new Set([...result.links.map(l=>l.team_code+'|'+l.canonical_key),...corrected.changes.filter(c=>c.type==='merge').map(c=>c.team_code+'|'+c.to_key)]);
  for(const r of data.playerStats){
    const l=proposed.get(r.player_id); if(!l||!affected.has(l.team_code+'|'+l.canonical_key))continue;
    const k=[r.match_id,l.team_code,l.canonical_key].join('|');
    if(used.has(k)&&used.get(k)!==r.player_id) {errors.push({pair:r.match_id,problems:['Deux lignes dans un même match pour une identité canonique.']});break;}
    used.set(k,r.player_id);
  }
  const conflicts=[...result.conflicts,...errors];
  const changes=corrected.changes.map(c=>c.type==='unlink'?{type:'unlink',team:c.team_code,player:c.player_id,from:c.previous.canonical_name}:{type:'merge',team:c.team_code,players:c.players.length,from:c.previous[0].canonical_name,to:c.to_name});
  return [200,{ok:conflicts.length===0,corrections:changes,accepted:accepted.length,rejected:rejected.length,newLinks:result.links.length,groups:new Set(result.links.map(l=>l.team_code+'|'+l.canonical_key)).size,conflicts,links:conflicts.length?[]:result.links.map(l=>({name:l.canonical_name,team:l.team_code,jersey:l.jersey,sourceUrl:'https://drive.google.com/file/d/'+encodeURIComponent(l.source_id)+'/view'})),write:false}];
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const denied=guard(req,['GET','POST']);if(denied)return res.status(denied[0]).json({error:denied[1]});
  try {
    let body;
    if(req.method==='POST'){
      try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'JSON invalide'});}
      if(!body||JSON.stringify(body).length>600000)return res.status(400).json({error:'Requête invalide'});
    }
    const data=await load(),ctx=await context(data);
    if(req.method==='GET')return res.status(200).json(report(ctx,data));
    const [status,out]=simulate(ctx,data,body);return res.status(status).json(out);
  } catch(e){console.error('Identity review failed',e.name);return res.status(502).json({error:'Calcul indisponible. Réessaie ou contacte le responsable.'});}
};
module.exports.context=context;module.exports.report=report;module.exports.simulate=simulate;module.exports.revisionOf=revisionOf;
