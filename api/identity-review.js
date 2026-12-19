// Protected, read-only identity review. POST performs a simulation, never a write.
'use strict';
const {guard, reader} = require('./_lib/supabase.js');
const {revisionOf} = require('./_lib/revision.js');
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
async function context(data, engine) {
  const lib=engine || await import('../pipeline/identity.mjs');
  const ids=lib.identities(data);
  const pairs=lib.candidatePairs(ids,{crossTeam:true,sameJersey:true});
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
  const linkIssues=ctx.lib.existingLinkIssues(ctx.ids).map(i=>({team:i.team_code,canonical:i.canonical_name,canonicalKey:i.canonical_key,problems:i.problems,low:i.low,members:i.members.map(id=>({...person(byId.get(id)),score:i.scores[id]}))}));
  return {revision:ctx.revision,identities:ctx.ids.length,linked:ctx.ids.filter(p=>p.link).length,pairs,linkIssues};
}
function simulate(ctx,data,body) {
  if(!body || body.revision!==ctx.revision) return [409,{error:'Les données ont changé. Recharge les propositions avant de valider.'}];
  if(!Array.isArray(body.decisions)||body.decisions.length>MAX_DECISIONS) return [400,{error:'Décisions invalides'}];
  const corrections=body.corrections??[];
  if(!Array.isArray(corrections)||corrections.length>MAX_CORRECTIONS) return [400,{error:'Corrections invalides'}];
  // Même évaluation que pipeline/reconcile-players.mjs apply : aucune voie plus permissive.
  const r=ctx.lib.evaluateReview({ids:ctx.ids,pairs:ctx.pairs,data,decisions:body.decisions,corrections});
  if(r.error) return [400,{error:r.error}];
  const changes=r.changes.map(c=>c.type==='unlink'?{type:'unlink',team:c.team_code,player:c.player_id,from:c.previous.canonical_name}:{type:'merge',team:c.team_code,players:c.players.length,from:c.previous[0].canonical_name,to:c.to_name});
  return [200,{ok:r.conflicts.length===0,corrections:changes,accepted:r.accepted.length,rejected:r.rejected.length,newLinks:r.links.length,groups:new Set(r.links.map(l=>l.team_code+'|'+l.canonical_key)).size,conflicts:r.conflicts,links:r.conflicts.length?[]:r.links.map(l=>({name:l.canonical_name,team:l.team_code,jersey:l.jersey,sourceUrl:'https://drive.google.com/file/d/'+encodeURIComponent(l.source_id)+'/view'})),write:false}];
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const denied=await guard(req,['GET','POST']);if(denied)return res.status(denied[0]).json({error:denied[1]});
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
