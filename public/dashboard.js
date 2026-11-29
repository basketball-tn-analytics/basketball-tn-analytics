
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=1)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('fr-FR',{maximumFractionDigits:d,minimumFractionDigits:d});
const time=n=>n==null?'—':Math.floor(Math.round(n)/60)+':'+String(Math.round(n)%60).padStart(2,'0');
const div=(a,b)=>a==null||b==null||!b?null:a/b;
const sum=(rs,k)=>{const a=rs.map(r=>r[k]).filter(Number.isFinite);return a.length===rs.length&&a.length?a.reduce((s,x)=>s+x,0):null};
const mean=(rs,k)=>div(sum(rs,k),rs.length);
const pct=(a,b)=>{let x=div(a,b);return x==null?null:100*x};
const add=(a,b)=>a==null||b==null?null:a+b;
const metrics=[['points','Points'],['assists','Passes'],['reb','Rebonds'],['steals','Interceptions'],['fg_pct','FG %'],['tp_pct','3P %'],['ft_pct','LF %'],['blocks','Contres'],['turnovers','Balles perdues']];
const isPct=k=>k.endsWith('_pct');
const display=(v,k)=>fmt(v)+(isPct(k)&&v!=null?' %':'');
let data=null,tab='leader',state={season:'2026-2027',phase:'all',team:'JSK',mode:'player',player:'',opponent:'',game:'',trend:'points',last:10,reference:'team',min:3};
const titles={leader:'Leaderboard',player:'Player Stats',team:'Team Stats',game:'Game Analysis'};
function stats(rs){
 const fg2=sum(rs,'fg2_made'),fa2=sum(rs,'fg2_attempted'),fg3=sum(rs,'fg3_made'),fa3=sum(rs,'fg3_attempted'),ft=sum(rs,'ft_made'),fta=sum(rs,'ft_attempted');
 const o={games:rs.length,seconds_played:mean(rs,'seconds_played'),reb:add(mean(rs,'off_rebounds'),mean(rs,'def_rebounds')),fg_pct:pct(add(fg2,fg3),add(fa2,fa3)),tp_pct:pct(fg3,fa3),ft_pct:pct(ft,fta),fg:div(add(fg2,fg3),rs.length),fga:div(add(fa2,fa3),rs.length),tp:div(fg3,rs.length),tpa:div(fa3,rs.length),ft:div(ft,rs.length),fta:div(fta,rs.length),fga_total:add(fa2,fa3),tpa_total:fa3,fta_total:fta};
 for(const k of ['points','assists','steals','blocks','turnovers','efficiency','off_rebounds','def_rebounds'])o[k]=mean(rs,k);
 o.efg_pct=fg2==null||fg3==null?null:pct(fg2+1.5*fg3,add(fa2,fa3));
 o.ts_pct=fta==null||o.fga_total==null?null:pct(sum(rs,'points'),2*(o.fga_total+.44*fta));
 return o;
}
function groups(rs,key){const m=new Map();for(const r of rs){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return [...m.values()]}
function matchPool(){const phases=new Map(data.rounds.map(r=>[r.season_code+':'+r.round_no,r.phase]));return data.matches.filter(m=>m.season_code===state.season&&(state.phase==='all'||phases.get(m.season_code+':'+m.round_no)===state.phase)).sort((a,b)=>a.round_no-b.round_no||String(a.played_on).localeCompare(String(b.played_on)))}
function model(){
 const matches=matchPool(),matchMap=new Map(matches.map(m=>[m.id,m])),links=new Map(data.links.map(l=>[l.player_id,l]));
 const trs=data.teamStats.filter(r=>matchMap.has(r.match_id));
 const prs=data.playerStats.filter(r=>matchMap.get(r.match_id)?.verified&&r.played).map(r=>{const l=links.get(r.player_id);return {...r,key:r.team_code+':'+(l?.canonical_key??r.player_id),name:l?.canonical_name??r.source_name,linked:!!l}});
 const teams=groups(trs,r=>r.team_code).map(rs=>({key:rs[0].team_code,name:rs[0].team_code,team:rs[0].team_code,rs,...stats(rs)}));
 const players=groups(prs,r=>r.key).map(rs=>({key:rs[0].key,name:rs[0].name,team:rs[0].team_code,linked:rs.every(r=>r.linked),rs,...stats(rs)}));
 return {matches,matchMap,trs,prs,teams,players};
}
function opt(v,l=v){return [String(v),String(l)]}
function field(k,l,options){return '<div class="field"><label for="f-'+k+'">'+esc(l)+'</label><select id="f-'+k+'" data-field="'+k+'">'+options.map(([v,n])=>'<option value="'+esc(v)+'" '+(String(state[k])===v?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>'}
function choose(k,options){if(!options.some(([v])=>v===String(state[k])))state[k]=options[0]?.[0]??'';return options}
function panel(title,body){return '<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>'}
function kpis(items){return '<div class="kpis">'+items.map(([label,val])=>'<div class="kpi"><small>'+esc(label)+'</small><strong>'+esc(val)+'</strong></div>').join('')+'</div>'}
function table(headers,rows){return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function statRow(p){return [p.name,p.games,time(p.seconds_played),fmt(p.points),fmt(p.reb),fmt(p.assists),fmt(p.steals),fmt(p.blocks),fmt(p.turnovers),fmt(p.fg)+' / '+fmt(p.fga),display(p.fg_pct,'fg_pct'),fmt(p.tp)+' / '+fmt(p.tpa),display(p.tp_pct,'tp_pct'),display(p.ft_pct,'ft_pct'),display(p.efg_pct,'efg_pct'),display(p.ts_pct,'ts_pct')]}
const headers=['Nom','MJ','MIN','PTS','REB','AST','STL','BLK','TOV','FG','FG%','3P','3P%','LF%','eFG%','TS%'];
function trend(series,labels,key){
 if(!labels.length)return '<p class="muted">Aucune donnée.</p>';
 const vals=series.flatMap(s=>s.values).filter(Number.isFinite);if(!vals.length)return '<p class="muted">Indicateur indisponible.</p>';
 const W=620,H=270,x0=46,y0=18,pw=550,ph=205,max=Math.max(1,...vals)*1.08,min=Math.min(0,...vals),x=i=>x0+(labels.length===1?pw/2:pw*i/(labels.length-1)),y=v=>y0+ph-(v-min)/(max-min)*ph;
 let lines='';
 for(let i=0;i<=4;i++){let v=min+(max-min)*i/4;lines+='<line x1="'+x0+'" x2="'+(x0+pw)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e1e9e6"/><text x="38" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v,0)+'</text>'}
 labels.forEach((l,i)=>{if(labels.length<=12||i%2===0||i===labels.length-1)lines+='<text x="'+x(i)+'" y="242" text-anchor="middle">'+esc(l)+'</text>'});
 for(const s of series){let last=null;s.values.forEach((v,i)=>{if(!Number.isFinite(v)){last=null;return}if(last)lines+='<line x1="'+last[0]+'" y1="'+last[1]+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="'+s.color+'" stroke-width="2.5"/>';lines+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.6" fill="'+s.color+'"><title>'+esc(s.name+' '+labels[i]+': '+display(v,key))+'</title></circle>';last=[x(i),y(v)]})}
 return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Évolution par match">'+lines+'</svg><p class="muted">'+series.map(s=>esc(s.name)).join(' • ')+'</p>';
}
const radarKeys=['points','reb','assists','steals','blocks','fg_pct','tp_pct','ft_pct'];
const radarNames=['PTS','REB','AST','STL','BLK','FG%','3P%','LF%'];
function radar(a,b,base){
 const cx=190,cy=145,R=102,scale=250;
 const pos=(i,v)=>[cx+Math.sin(i*2*Math.PI/radarKeys.length)*R*v/scale,cy-Math.cos(i*2*Math.PI/radarKeys.length)*R*v/scale];
 const poly=(values,color,fill)=>'<polygon points="'+values.map((v,i)=>pos(i,v).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+color+'" stroke-width="2"/>';
 let body=[50,100,150,200,250].map(v=>poly(radarKeys.map(()=>v),'#dce5e2','none')).join('');
 radarNames.forEach((l,i)=>{let p=pos(i,280),e=pos(i,250);body+='<line x1="'+cx+'" y1="'+cy+'" x2="'+e[0]+'" y2="'+e[1]+'" stroke="#dce5e2"/><text x="'+p[0]+'" y="'+(p[1]+3)+'" text-anchor="middle">'+l+'</text>'});
 function values(p){return radarKeys.map(k=>{const v=p[k],r=base[k];return v==null||r==null||r<=0?null:Math.min(scale,100*v/r)})}
 const av=values(a),bv=b?values(b):null;
 body+=poly(radarKeys.map(()=>100),'#758a84','none');
 if(av.every(Number.isFinite))body+=poly(av,'#007e74','#007e743b');
 if(bv?.every(Number.isFinite))body+=poly(bv,'#b64040','#b640403b');
 return '<svg class="chart" viewBox="0 0 380 290" role="img" aria-label="Radar des indices">'+body+'</svg><p class="muted">Indice 100 = référence. Axe plafonné à 250. '+esc(a.name)+(b?' / '+esc(b.name):'')+'. '+(!av.every(Number.isFinite)||bv&&!bv.every(Number.isFinite)?'Radar incomplet : indicateur absent ou référence nulle.':'')+'</p>';
}
function compare(a,b){if(!a||!b)return '<p class="muted">Sélectionne deux profils.</p>';return '<p><strong>'+esc(a.name)+'</strong> / <strong>'+esc(b.name)+'</strong></p>'+metrics.map(([k,l])=>{let x=a[k],y=b[k],m=Math.max(x??0,y??0,1);return '<div class="compare-row"><div><div class="compare-value">'+esc(display(x,k))+'</div><div class="meter left"><i style="width:'+(x==null?0:Math.max(0,100*x/m))+'%"></i></div></div><b>'+esc(l)+'</b><div><div class="compare-value">'+esc(display(y,k))+'</div><div class="meter right"><i style="width:'+(y==null?0:Math.max(0,100*y/m))+'%"></i></div></div></div>'}).join('')}

const finite=(...xs)=>xs.every(Number.isFinite);
const calc=(fn,...xs)=>finite(...xs)?fn(...xs):null;
const total=(xs)=>xs.length&&xs.every(Number.isFinite)?xs.reduce((a,b)=>a+b,0):null;
const ratio=(xs,ys)=>div(total(xs),total(ys));
const percent=(xs,ys)=>pct(total(xs),total(ys));
const fga=r=>add(r.fg2_attempted,r.fg3_attempted);
const fgm=r=>add(r.fg2_made,r.fg3_made);
const shots=r=>calc((a,b)=>a+.44*b,fga(r),r.ft_attempted);
const uses=r=>add(shots(r),r.turnovers);
const possession=r=>calc((a,b)=>a-b,uses(r),r.off_rebounds);
function advancedPlayer(rows,m){
 const pairs=rows.map(p=>({p,t:m.trs.find(t=>t.match_id===p.match_id&&t.team_code===p.team_code)})).filter(x=>x.t);
 const ps=pairs.map(x=>x.p),ts=pairs.map(x=>x.t);
 const durations=pairs.map(({p,t})=>div(p.seconds_played,t.seconds_played/5));
 const validPM=pairs.filter(({p,t})=>{const g=m.matchMap.get(p.match_id);return g&&finite(p.plus_minus,p.seconds_played,t.seconds_played,g.home_score,g.away_score)&&p.seconds_played<=t.seconds_played/5&&p.seconds_played>=0});
 const onSec=total(validPM.map(x=>x.p.seconds_played)),offSec=total(validPM.map(x=>x.t.seconds_played/5-x.p.seconds_played));
 const on=calc((a,b)=>b>0?2400*a/b:null,total(validPM.map(x=>x.p.plus_minus)),onSec);
 const off=calc((a,b)=>b>0?2400*a/b:null,total(validPM.map(({p})=>{const g=m.matchMap.get(p.match_id);return (g.home_team===p.team_code?g.home_score-g.away_score:g.away_score-g.home_score)-p.plus_minus})),offSec);
 const a=stats(ps);
 const gsec=sum(ps,'seconds_played');
 return {...a,coverage:pairs.length,usg_pct:percent(ps.map(uses),pairs.map(({t},i)=>calc((u,d)=>u*d,uses(t),durations[i]))),ast_pct:percent(ps.map(p=>p.assists),pairs.map(({p,t},i)=>calc((d,m,pm)=>d*m-pm,durations[i],fgm(t),fgm(p)))),tov_pct:percent(ps.map(p=>p.turnovers),ps.map(uses)),fga_share_pct:percent(ps.map(fga),ts.map(fga)),usage_share_pct:percent(ps.map(uses),ts.map(uses)),pts_share_pct:percent(ps.map(p=>p.points),ts.map(t=>t.points)),ast_share_pct:percent(ps.map(p=>p.assists),ts.map(t=>t.assists)),ast_tov:div(sum(ps,'assists'),sum(ps,'turnovers')),three_rate_pct:percent(ps.map(p=>p.fg3_attempted),ps.map(fga)),ft_rate_pct:percent(ps.map(p=>p.ft_attempted),ps.map(fga)),pts36:calc((a,b)=>b>0?2160*a/b:null,sum(ps,'points'),gsec),on40:on,off40:off,onoff40:calc((a,b)=>a-b,on,off),pm_games:validPM.length,on_minutes:div(onSec,60),off_minutes:div(offSec,60),team_ast:mean(ts,'assists'),other_ast:calc((a,b)=>a-b,mean(ts,'assists'),mean(ps,'assists')),team_pts:mean(ts,'points'),wins:pairs.filter(({p})=>{const g=m.matchMap.get(p.match_id);return g&&(g.home_team===p.team_code?g.home_score>g.away_score:g.away_score>g.home_score)}).length};
}
function advancedTeam(rows,m){
 const pairs=rows.map(t=>({t,o:m.trs.find(o=>o.match_id===t.match_id&&o.team_code!==t.team_code)})).filter(x=>x.o);
 const ps=pairs.map(({t,o})=>calc((a,b)=>(a+b)/2,possession(t),possession(o)));
 const ts=pairs.map(x=>x.t),os=pairs.map(x=>x.o);
 const ortg=percent(ts.map(t=>t.points),ps),drtg=percent(os.map(o=>o.points),ps);
 return {...stats(ts),coverage:pairs.length,pace:ratio(ps,ts.map(t=>t.seconds_played/12000)),ortg,drtg,netrtg:calc((a,b)=>a-b,ortg,drtg),tov_pct:percent(ts.map(t=>t.turnovers),ts.map(uses)),orb_pct:percent(ts.map(t=>t.off_rebounds),pairs.map(({t,o})=>add(t.off_rebounds,o.def_rebounds))),drb_pct:percent(ts.map(t=>t.def_rebounds),pairs.map(({t,o})=>add(t.def_rebounds,o.off_rebounds))),ast_fgm_pct:percent(ts.map(t=>t.assists),ts.map(fgm)),ft_rate_pct:percent(ts.map(t=>t.ft_attempted),ts.map(fga)),three_rate_pct:percent(ts.map(t=>t.fg3_attempted),ts.map(fga))};
}
const advPlayerMetrics=[['usg_pct','USG%'],['ts_pct','TS%'],['efg_pct','eFG%'],['ast_pct','AST% estimé'],['ast_tov','AST/TOV'],['tov_pct','TOV%'],['pts36','PTS/36'],['fga_share_pct','Part tirs'],['pts_share_pct','Part points'],['ast_share_pct','Part passes'],['usage_share_pct','Part actions'],['three_rate_pct','3PA/FGA'],['ft_rate_pct','FTA/FGA'],['on40','+/- ON /40'],['off40','+/- OFF /40'],['onoff40','Écart ON−OFF /40']];
const advTeamMetrics=[['pace','Pace /40'],['ortg','ORtg'],['drtg','DRtg'],['netrtg','Net Rating'],['efg_pct','eFG%'],['ts_pct','TS%'],['tov_pct','TOV%'],['orb_pct','ORB%'],['drb_pct','DRB%'],['ast_fgm_pct','AST/FGM'],['ft_rate_pct','FTA/FGA'],['three_rate_pct','3PA/FGA']];
const advRow=(name,a,ms)=>[name,a.coverage,...ms.map(([k])=>display(a[k],k))];
function advancedScreen(m){
 const note='<p class="muted">Estimations box score : USG mesure les actions terminées (tirs, LF × 0,44, pertes), pas le temps de possession de balle. +/- ON/OFF par 40 minutes, non ajusté aux adversaires, rotations et contexte ; ce n’est pas un Net Rating par 100 possessions. Aucun tracking ni play-by-play. Les valeurs manquantes restent indisponibles.</p>';
 if(tab==='player'){
  const p=m.players.find(x=>x.key===state.player);if(!p)return '';
  const a=advancedPlayer(p.rs,m);
  const b=m.players.find(x=>x.key===state.opponent);
  const ordered=p.rs.slice().sort((a,b)=>m.matchMap.get(a.match_id).round_no-m.matchMap.get(b.match_id).round_no);
  const wins=ordered.filter(r=>{const g=m.matchMap.get(r.match_id);return (g.home_team===p.team?g.home_score-g.away_score:g.away_score-g.home_score)>0}), losses=ordered.filter(r=>!wins.includes(r));
  const rated=ordered.map(r=>({r,v:advancedPlayer([r],m).usg_pct})).filter(x=>Number.isFinite(x.v)).sort((a,b)=>b.v-a.v);
  const cut=Math.floor(rated.length/2),hi=rated.slice(0,cut).map(x=>x.r),lo=rated.slice(cut).map(x=>x.r);
  const split=(label,rs)=>{const x=advancedPlayer(rs,m);return [label,x.coverage,x.wins,fmt(x.usg_pct),fmt(x.ts_pct),fmt(x.points),fmt(x.fga),fmt(x.assists),fmt(x.team_ast),fmt(x.other_ast),fmt(x.team_pts),fmt(x.onoff40)]};
  return panel('Advanced Stats · '+p.name,kpis([['USG%',display(a.usg_pct,'usg_pct')],['TS%',display(a.ts_pct,'ts_pct')],['AST/TOV',fmt(a.ast_tov,2)],['PTS/36',fmt(a.pts36)],['ON−OFF /40',fmt(a.onoff40)]])+table(['Joueur','MJ',...advPlayerMetrics.map(x=>x[1])],[advRow(p.name,a,advPlayerMetrics),...(b?[advRow(b.name,advancedPlayer(b.rs,m),advPlayerMetrics)]:[])])+note+'<p class="muted">+/- disponible : '+a.pm_games+'/'+a.coverage+' matchs · ON '+fmt(a.on_minutes,0)+' min · OFF '+fmt(a.off_minutes,0)+' min.</p>')+
  panel('Impact collectif · usage et résultats',table(['Groupe','MJ','V','USG%','TS%','PTS','FGA','AST joueur','AST équipe','AST autres','PTS équipe','ON−OFF /40'],[split('Victoires',wins),split('Défaites',losses),split('Usage haut (moitié)',hi),split('Usage bas (moitié)',lo)])+'<p class="muted">Groupes descriptifs, coupure à la moitié des matchs classés par USG individuel ; aucune conclusion causale.</p>')+
  '<div class="two">'+panel('Usage et efficacité par match',trend([{name:'USG%',color:'#007e74',values:ordered.map(r=>advancedPlayer([r],m).usg_pct)},{name:'TS%',color:'#b64040',values:ordered.map(r=>advancedPlayer([r],m).ts_pct)}],ordered.map(r=>'J'+m.matchMap.get(r.match_id).round_no),'usg_pct'))+panel('Création collective par match',trend([{name:'Passes équipe',color:'#007e74',values:ordered.map(r=>advancedPlayer([r],m).team_ast)},{name:'Passes autres joueurs',color:'#b64040',values:ordered.map(r=>advancedPlayer([r],m).other_ast)}],ordered.map(r=>'J'+m.matchMap.get(r.match_id).round_no),'assists'))+'</div>';
 }
 if(tab==='team'){
  const a=m.teams.find(p=>p.key===state.team);if(!a)return '';
  const b=m.teams.find(p=>p.key===state.opponent);const x=advancedTeam(a.rs,m);
  const ps=m.players.filter(p=>p.team===a.team).map(p=>({p,a:advancedPlayer(p.rs,m)})).sort((a,b)=>(b.a.usg_pct??-1)-(a.a.usg_pct??-1));
  return panel('Advanced Team Stats',kpis([['Pace /40',fmt(x.pace)],['ORtg',fmt(x.ortg)],['DRtg',fmt(x.drtg)],['Net Rating',fmt(x.netrtg)]])+table(['Équipe','MJ',...advTeamMetrics.map(x=>x[1])],[advRow(a.name,x,advTeamMetrics),advRow(b?.name??'Moyenne championnat',advancedTeam(b?.rs??m.trs,m),advTeamMetrics)])+'<p class="muted">Possessions estimées = moyenne des possessions des deux équipes (FGA + 0,44 FTA − ORB + TOV) ; ratings par 100 possessions.</p>')+
  panel('Répartition offensive et impact des joueurs',table(['Joueur','MJ',...advPlayerMetrics.map(x=>x[1])],ps.map(({p,a})=>advRow(p.name,a,advPlayerMetrics)))+note);
 }
 if(tab==='leader'){
  const isTeam=state.mode==='team',ms=isTeam?advTeamMetrics:advPlayerMetrics;
  const ps=(isTeam?m.teams:m.players).filter(p=>(state.team==='all'||p.team===state.team)&&p.games>=Number(state.min)).map(p=>({p,a:isTeam?advancedTeam(p.rs,m):advancedPlayer(p.rs,m)}));
  ps.sort((x,y)=>((isTeam?y.a.netrtg:y.a.usg_pct)??-Infinity)-((isTeam?x.a.netrtg:x.a.usg_pct)??-Infinity));
  return panel('Advanced Leaderboard · '+(isTeam?'Net Rating':'Usage Rate'),table(['Nom · Club','MJ',...ms.map(x=>x[1])],ps.map(({p,a})=>advRow(p.name+' · '+p.team,a,ms)))+note);
 }
 if(tab==='game'){
  const g=m.matches.find(x=>x.id===state.game);if(!g)return '';
  const ts=m.trs.filter(t=>t.match_id===g.id);
  return panel('Advanced Game Stats',table(['Équipe','MJ',...advTeamMetrics.map(x=>x[1])],ts.map(t=>advRow(t.team_code,advancedTeam([t],m),advTeamMetrics)))+(g.verified?table(['Joueur · Club','MJ',...advPlayerMetrics.map(x=>x[1])],m.prs.filter(r=>r.match_id===g.id).map(r=>advRow(r.name+' · '+r.team_code,advancedPlayer([r],m),advPlayerMetrics))):'')+note);
 }
 return '';
}

function render(){
 const m=model(),teamList=data.teams.map(t=>opt(t.code,t.name||t.code));
 $('page-title').textContent=titles[tab];
 $('coverage').textContent=m.matches.length+' rencontres PDF · '+m.matches.filter(x=>x.verified).length+' box scores complets · identités joueurs en cours de contrôle';
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 let filters=field('season','Saison',choose('season',[...new Set(data.matches.map(x=>x.season_code))].map(x=>opt(x))))+'<div class="field"><label>Compétition</label><input value="PRO A – Tunisie" readonly></div>'+field('phase','Phase',choose('phase',[opt('all','Toutes'),...new Set(data.rounds.filter(r=>r.season_code===state.season).map(r=>r.phase))].map(x=>Array.isArray(x)?x:opt(x))));
 let body='';
 if(tab==='leader'){
   filters+=field('team','Équipe',choose('team',[opt('all','Toutes'),...teamList]))+field('mode','Classement',[opt('player','Joueurs'),opt('team','Équipes')])+field('min','Minimum matchs',[opt('1','1'),opt('3','3'),opt('5','5'),opt('10','10')]);
   const ps=(state.mode==='team'?m.teams:m.players).filter(p=>(state.team==='all'||p.team===state.team)&&p.games>=Number(state.min));
   body='<div class="notice">Classements provisoires : données collectives disponibles pour les équipes, box scores complets uniquement pour les joueurs. Pourcentages calculés sur les tirs cumulés ; minimum '+Number(state.min)+' matchs. Les pertes de balle sont classées par volume décroissant.</div><div class="grid">'+metrics.map(([k,l])=>{
    const ranked=ps.filter(p=>Number.isFinite(p[k])&&(!isPct(k)||((k==='fg_pct'?p.fga_total:k==='tp_pct'?p.tpa_total:p.fta_total)??0)>=5)).sort((a,b)=>b[k]-a[k]).slice(0,5);
    return '<section class="panel"><h3>'+esc(l)+'</h3>'+ranked.map((p,i)=>'<div class="rank"><span>'+(i+1)+'</span><span>'+esc(p.name)+(state.mode==='player'&&!p.linked?' *':'')+'</span><span>'+esc(p.team)+'</span><span>'+esc(display(p[k],k))+'</span></div>').join('')+(ranked.length?'':'<p class="muted">Aucune donnée.</p>')+'</section>'
   }).join('')+'</div><p class="muted">* identité non rapprochée. Pour FG%, 3P% et LF%, seuil de 5 tentatives cumulées.</p>';
 }else if(tab==='player'){
   filters+=field('team','Équipe',choose('team',teamList));
   const ps=m.players.filter(p=>p.team===state.team).sort((a,b)=>a.name.localeCompare(b.name));
   filters+=field('player','Joueur',choose('player',ps.map(p=>opt(p.key,p.name))));
   const a=ps.find(p=>p.key===state.player);
   if(!a)body=panel('Performance','Aucun joueur disponible.');
   else{
     const bs=m.players.filter(p=>p.key!==a.key).sort((x,y)=>(x.team+' '+x.name).localeCompare(y.team+' '+y.name));
     filters+=field('opponent','Comparer à',choose('opponent',[opt('','Aucun'),...bs.map(p=>opt(p.key,p.name+' · '+p.team))]));
     const b=bs.find(p=>p.key===state.opponent);
     const ref=state.reference==='team'?m.prs.filter(r=>r.team_code===a.team):m.prs;
     const base=stats(ref);
     let rs=a.rs.slice().sort((x,y)=>m.matchMap.get(x.match_id).round_no-m.matchMap.get(y.match_id).round_no).slice(-Number(state.last));
     body=panel('Performance par match',kpis([['Matchs',a.games],['Points',fmt(a.points)],['Rebonds',fmt(a.reb)],['Passes',fmt(a.assists)],['Minutes',time(a.seconds_played)]])+table(headers,[statRow(a)]))+
     '<div class="two">'+panel('Index de performance vs moyenne',field('reference','Référence',[opt('team','Équipe'),opt('league','Championnat')])+radar(a,null,base))+panel('Tendance des derniers matchs',field('trend','Indicateur',metrics.map(([k,l])=>opt(k,l)))+field('last','Nombre de matchs',[opt('5'),opt('10'),opt('17')])+trend([{name:a.name,color:'#007e74',values:rs.map(r=>stats([r])[state.trend])}],rs.map(r=>'J'+m.matchMap.get(r.match_id).round_no),state.trend))+'</div>'+
     (b?'<div class="two">'+panel('Comparaison des joueurs',compare(a,b))+panel('Index comparatif (moyenne ligue)',radar(a,b,stats(m.prs)))+'</div>':'')+
     panel('Historique individuel',table(['Journée','Adversaire','MIN','PTS','REB','AST','STL','TOV'],a.rs.slice().sort((x,y)=>m.matchMap.get(x.match_id).round_no-m.matchMap.get(y.match_id).round_no).map(r=>{const g=m.matchMap.get(r.match_id);return ['J'+g.round_no,g.home_team===a.team?g.away_team:g.home_team,time(r.seconds_played),r.points,add(r.off_rebounds,r.def_rebounds),r.assists,r.steals,r.turnovers]})));
   }
 }else if(tab==='team'){
   filters+=field('team','Équipe',choose('team',teamList));
   const a=m.teams.find(p=>p.key===state.team);
   filters+=field('opponent','Comparer à',choose('opponent',[opt('','Moyenne championnat'),...teamList.filter(([k])=>k!==state.team)]));
   if(!a)body=panel('Performance','Aucune donnée.');
   else{
    const b=m.teams.find(p=>p.key===state.opponent)??{name:'Moyenne championnat',...stats(m.trs)};
    const gs=m.matches.filter(g=>g.home_team===a.team||g.away_team===a.team),pf=gs.map(g=>g.home_team===a.team?g.home_score:g.away_score),pa=gs.map(g=>g.home_team===a.team?g.away_score:g.home_score),wins=pf.filter((x,i)=>x>pa[i]).length,avg=xs=>div(xs.reduce((s,x)=>s+x,0),xs.length);
    body=panel('Performance',kpis([['Matchs',gs.length],['Victoires',wins],['Défaites',gs.length-wins],['PTS marqués',fmt(avg(pf))],['PTS encaissés',fmt(avg(pa))],['Différentiel',fmt(avg(pf)-avg(pa))]])+table(headers,[statRow(a)]))+
      panel('Résultats par journée',trend([{name:'Points marqués',color:'#007e74',values:pf},{name:'Points encaissés',color:'#b64040',values:pa}],gs.map(g=>'J'+g.round_no),'points'))+
      '<div class="two">'+panel('Comparaison équipes',compare(a,b))+panel('Index de performance',radar(a,b,stats(m.trs)))+'</div>'+
      panel('Effectif · performances par match',table(headers,m.players.filter(p=>p.team===a.team).sort((x,y)=>(y.points??0)-(x.points??0)).map(statRow)));
   }
 }else{
   filters+=field('team','Équipe',choose('team',[opt('all','Toutes'),...teamList]));
   const gs=m.matches.filter(g=>state.team==='all'||g.home_team===state.team||g.away_team===state.team).slice().reverse();
   filters+=field('game','Match',choose('game',gs.map(g=>opt(g.id,'J'+g.round_no+' · '+g.home_team+' – '+g.away_team+' · '+g.home_score+'–'+g.away_score))));
   const g=gs.find(x=>x.id===state.game);
   if(!g)body=panel('Box score','Aucun match.');
   else{
    body=panel('J'+g.round_no+' · '+(g.played_on??'Date inconnue'),'<div class="score"><span>'+esc(g.home_team)+'</span><strong>'+g.home_score+' – '+g.away_score+'</strong><span>'+esc(g.away_team)+'</span></div>'+table(['Quart-temps',...((g.periods??[]).map((_,i)=>i<4?'Q'+(i+1):'OT'+(i-3)))],[[g.home_team,...(g.periods??[]).map(q=>q[0])],[g.away_team,...(g.periods??[]).map(q=>q[1])]]));
    const ts=m.trs.filter(r=>r.match_id===g.id).map(r=>({name:r.team_code,...stats([r])}));
    if(ts.length===2)body+=panel('Statistiques collectives',compare(ts[0],ts[1]));
    if(!g.verified)body+='<div class="notice">Feuille individuelle non validée. Les statistiques des joueurs ne sont pas affichées.</div>';
    else for(const t of [g.home_team,g.away_team]){
      const links=new Map(data.links.map(l=>[l.player_id,l]));
      const rows=data.playerStats.filter(r=>r.match_id===g.id&&r.team_code===t).sort((a,b)=>(b.points??-1)-(a.points??-1));
      body+=panel(t+' · Box score',table(['#','Joueur','MIN','PTS','REB','AST','STL','BLK','TOV','FG','3P','LF','+/-','EFF'],rows.map(r=>[r.jersey,(r.starter?'★ ':'')+(links.get(r.player_id)?.canonical_name??r.source_name),r.played?time(r.seconds_played):'DNP',r.points??'—',add(r.off_rebounds,r.def_rebounds)??'—',r.assists??'—',r.steals??'—',r.blocks??'—',r.turnovers??'—',r.played?add(r.fg2_made,r.fg3_made)+'/'+add(r.fg2_attempted,r.fg3_attempted):'—',r.played?r.fg3_made+'/'+r.fg3_attempted:'—',r.played?r.ft_made+'/'+r.ft_attempted:'—',r.plus_minus??'—',r.efficiency??'—'])));
    }
   }
 }
 $('filters').innerHTML=filters;$('content').innerHTML=body+advancedScreen(m);
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{if(data){tab=b.dataset.tab;state.opponent='';render()}}));
document.addEventListener('change',e=>{const k=e.target.dataset.field;if(k&&data){state[k]=e.target.value;if(k==='season')state.phase='all';if(k==='team')state.opponent='';render()}});
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const password=$('password').value;$('password').value='';$('login-error').textContent='Connexion…';const button=e.target.querySelector('button');button.disabled=true;try{
 const bytes=new TextEncoder().encode('basketball:'+password);
 const r=await fetch('/api/stats',{headers:{Authorization:'Basic '+btoa(String.fromCharCode(...bytes))},cache:'no-store'});
 const json=await r.json();if(!r.ok)throw Error(json.error??'Connexion impossible');
 data=json;$('login-error').textContent='';$('login').hidden=true;$('dashboard').hidden=false;render();
 }catch(err){data=null;$('dashboard').hidden=true;$('login').hidden=false;$('login-error').textContent=err.message}finally{button.disabled=false}});
$('logout').addEventListener('click',()=>{data=null;$('content').replaceChildren();$('filters').replaceChildren();$('dashboard').hidden=true;$('login').hidden=false;});
