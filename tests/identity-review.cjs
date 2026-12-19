'use strict';
const assert=require('node:assert/strict');
const api=require('../api/identity-review.js');
const {guard}=require('../api/_lib/supabase.js');
async function run(){
 const team='T1',name='Alexandre Dupont';
 const playerStats=['a','b','c','d'].map((player_id,i)=>({player_id,match_id:'m'+i,team_code:i===3?'T2':team,source_name:name,jersey:'12',source_id:'src'+i}));
 const data={playerStats,links:[],matches:playerStats.map((p,i)=>({id:p.match_id,played_on:'2026-01-0'+(i+1),round_no:i+1})),sources:playerStats.map(p=>({drive_file_id:p.source_id,match_id:p.match_id,status:'validated'}))};
 const ctx=await api.context(data),report=api.report(ctx,data);
 assert.equal(report.identities,4);assert.equal(report.pairs.length,6);
 assert.equal(report.pairs.filter(p=>p.problems.length).length,3);
 assert.ok(report.pairs[0].a.sourceUrl.startsWith('https://drive.google.com/file/d/'));
 assert.equal(api.revisionOf({...data,playerStats:[...playerStats].reverse()}),ctx.revision);
 const run=decisions=>api.simulate(ctx,data,{revision:ctx.revision,decisions});
 const yes=id=>({id,decision:'yes'}),no=id=>({id,decision:'no'});
 let [status,r]=run([yes('a|b')]);assert.equal(status,200);assert.equal(r.ok,true);assert.equal(r.newLinks,2);assert.equal(r.write,false);
 [status,r]=run([yes('a|d')]);assert.equal(status,200);assert.equal(r.ok,false);assert.equal(r.links.length,0);
 [status,r]=run([yes('a|b'),yes('b|c'),no('a|c')]);assert.equal(r.ok,false);assert.ok(r.conflicts.some(x=>x.problems.join(' ').includes('refusée')));
 assert.equal(run([yes('a|z')])[0],400);assert.equal(run([yes('a|b'),no('a|b')])[0],400);assert.equal(api.simulate(ctx,data,{revision:'old',decisions:[]})[0],409);
 const invalid={...data,sources:data.sources.filter(s=>s.drive_file_id!=='src0')},bad=await api.context(invalid);
 assert.equal(api.simulate(bad,invalid,{revision:bad.revision,decisions:[yes('a|b')]})[1].ok,false);
 assert.equal((await guard({method:'PUT',headers:{}},['GET','POST']))[0],405);
 console.log('Identity review: report, sources, revision, valid/blocked decisions, rejected chain, input validation and method guard OK');
}
run().catch(e=>{console.error(e);process.exitCode=1});
