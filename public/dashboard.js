import {glossary,glossaryCats} from './glossary.js';
import {phaseLabel,comparePhases,playoffRound} from './phases.js';
import {methodScreen,reportUrl} from './method.js';
import {fansScreen,fanRounds,initFans,resetFans,warmFans,fixturesState,fixtureWhen,mvpVote,fansReady,showMvp} from './fans.js';
import {matchdayCards,pickRound,roundCounts,pickFeatured} from './matchday.js';
import {appearances,toggleFavorite,search as globalSearch} from './appearances.js';
import {VIEWS,periodSummary,matchLeaders,benchPoints,sortSheet,ratio as safeRatio} from './matchsheet.js';
import {roundSummary,evaluation,fixtureRoundSummary} from './home.js';
import {chronological,splitTeamRows} from './standings.js';
import {project} from './projection.js';
import {shareCard} from './share.js';
import {t,L as pick,lang,initLang,setLang,locale,setTeamCodes,translateDocument,translateText} from './i18n.js';
import {initProfiles,resetProfiles,warmProfiles,teamProfilePanel,playerProfilePanel,logoImg,teamLogo} from './profiles.js';
import {hero,crest,medal,clubColor,against,CLUB_COLORS} from './visual.js';
import {recap,records,teamRecords,preview} from './insights.js';
import {adsConfig,adSlot,fillAds,loadAnalytics,trackView} from './ads.js';
import {roundFacts,writeRoundAnalysis,roundCharts} from './roundstory.js';
import {initNews,resetNews,loadNews,newsScreen,newsPanel,newsClick,newsChange} from './news.js';
import {matchFacts,writeAnalysis,matchCharts,sparkline} from './matchstory.js';
import {savedAdmin,adminLogout} from './admin-session.js';
import {betaState,betaGateHtml,submitCode,betaBarHtml,feedbackDialogHtml,sendFeedback,KINDS as BETA_KINDS,text as betaText} from './beta.js';
import {DEFAULT_COMPETITION,seasonsOf,competitionOptions,teamsOf,normalizeScope} from './competitions.js';
initLang();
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
let networkDown=false,serverDown=false;
let data=null,tab='home',state={competition:DEFAULT_COMPETITION,round:'',season:'2026-2027',phase:'all',team:'JSK',mode:'player',player:'',opponent:'',game:'',trend:'points',last:10,reference:'team',min:3,ciThreshold:'median',proMetric:'bh40',entity:'player',statMode:'pg',sortKey:'points',sortDir:'desc',opponent2:'',scoutOpp:'',gcat:'all',pdnaMin:'100',pdnaK:'',fanRound:'',gameView:'board',gameRound:'',fixture:'',gview:'summary',lcat:'pts',sclub:'all',lteam:'all',ssort:'points',sfull:'',qp:'',split:'all',csec:'overview',psec:'summary',lfull:'',scat:'',article:'',nkind:'',nteam:''};
const STATE0={...state};
let betaCache=null;
const titles={home:'La journée',news:'Actualités',coach:'Coaching',scout:'Scouting',standings:'Classement',stats:'Stats',leader:'Stats',player:'Joueurs',team:'Clubs',game:'Matchs',collective:'Impact collectif',glossary:'Lexique',method:'Méthode',fans:'Espace fans',account:'Mon compte'};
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
 const sheet=data.playerStats.filter(r=>matchMap.get(r.match_id)?.verified).map(r=>{const l=links.get(r.player_id);return {...r,key:r.team_code+':'+(l?.canonical_key??r.player_id),name:l?.canonical_name??r.source_name,linked:!!l}});
 const prs=sheet.filter(r=>r.played),sheetBy=new Map(groups(sheet,r=>r.key).map(rs=>[rs[0].key,rs]));
 const teams=groups(trs,r=>r.team_code).map(rs=>({key:rs[0].team_code,name:rs[0].team_code,team:rs[0].team_code,rs,...stats(rs)}));
 const players=groups(prs,r=>r.key).map(rs=>({key:rs[0].key,name:rs[0].name,team:rs[0].team_code,linked:rs.every(r=>r.linked),rs,sheet:sheetBy.get(rs[0].key)??rs,...stats(rs)}));
 return {matches,matchMap,trs,prs,teams,players};
}
function opt(v,l=v){return [String(v),String(l)]}
function field(k,l,options){return '<div class="field"><label for="f-'+k+'">'+esc(t(l))+'</label><select id="f-'+k+'" data-field="'+k+'">'+options.map(([v,n,off])=>'<option value="'+esc(v)+'" '+(String(state[k])===v?'selected':'')+(off?' disabled':'')+'>'+esc(t(n))+'</option>').join('')+'</select></div>'}
function choose(k,options){if(!options.some(([v,,off])=>v===String(state[k])&&!off))state[k]=options.find(o=>!o[2])?.[0]??'';return options}
/* Compétition courante : nom court pour les sous-titres et les cartes à partager. */
function compShort(){const c=(data?.competitions??[]).find(c=>c.code===state.competition);return c?.short_name||'Pro A'}
function compFilter(){const os=competitionOptions(data,lang).map(c=>[c.code,c.live?c.label:c.label+' · '+t('bientôt'),!c.live]);return field('competition','Compétition',choose('competition',os))}
function panel(title,body){return '<section class="panel"><h2>'+esc(t(title))+'</h2>'+body+'</section>'}
function kpis(items){return '<div class="kpis">'+items.map(([label,val])=>'<div class="kpi"><small>'+esc(t(label))+'</small><strong>'+esc(val)+'</strong></div>').join('')+'</div>'}
function table(headers,rows){return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(t(x))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function statRow(p){return [p.name,p.games,time(p.seconds_played),fmt(p.points),fmt(p.reb),fmt(p.assists),fmt(p.steals),fmt(p.blocks),fmt(p.turnovers),fmt(p.fg)+' / '+fmt(p.fga),display(p.fg_pct,'fg_pct'),fmt(p.tp)+' / '+fmt(p.tpa),display(p.tp_pct,'tp_pct'),display(p.ft_pct,'ft_pct'),display(p.efg_pct,'efg_pct'),display(p.ts_pct,'ts_pct')]}
const headers=['Nom','MJ','MIN','PTS','REB','AST','STL','BLK','TOV','FG','FG%','3P','3P%','LF%','eFG%','TS%'];
function trend(series,labels,key){
 if(!labels.length)return '<p class="muted">Pas encore de chiffres à afficher ici.</p>';
 const vals=series.flatMap(s=>s.values).filter(Number.isFinite);if(!vals.length)return '<p class="muted">Cet indicateur manque sur ces feuilles de match.</p>';
 const W=620,H=270,x0=46,y0=18,pw=550,ph=205,max=Math.max(1,...vals)*1.08,min=Math.min(0,...vals),x=i=>x0+(labels.length===1?pw/2:pw*i/(labels.length-1)),y=v=>y0+ph-(v-min)/(max-min)*ph;
 let lines='';
 for(let i=0;i<=4;i++){let v=min+(max-min)*i/4;lines+='<line x1="'+x0+'" x2="'+(x0+pw)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="var(--chart-grid)"/><text x="38" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v,0)+'</text>'}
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
 let body=[50,100,150,200,250].map(v=>poly(radarKeys.map(()=>v),'var(--chart-grid)','none')).join('');
 radarNames.forEach((l,i)=>{let p=pos(i,280),e=pos(i,250);body+='<line x1="'+cx+'" y1="'+cy+'" x2="'+e[0]+'" y2="'+e[1]+'" stroke="var(--chart-grid)"/><text x="'+p[0]+'" y="'+(p[1]+3)+'" text-anchor="middle">'+l+'</text>'});
 function values(p){return radarKeys.map(k=>{const v=p[k],r=base[k];return v==null||r==null||r<=0?null:Math.min(scale,100*v/r)})}
 const av=values(a),bv=b?values(b):null;
 body+=poly(radarKeys.map(()=>100),'#8a94a3','none');
 if(av.every(Number.isFinite))body+=poly(av,'#0a1530','#0a153022');
 if(bv?.every(Number.isFinite))body+=poly(bv,'#e8203a','#e8203a22');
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
 return {...a,coverage:pairs.length,usg_pct:percent(ps.map(uses),pairs.map(({t},i)=>calc((u,d)=>u*d,uses(t),durations[i]))),ast_pct:percent(ps.map(p=>p.assists),pairs.map(({p,t},i)=>calc((d,m,pm)=>d*m-pm,durations[i],fgm(t),fgm(p)))),tov_pct:percent(ps.map(p=>p.turnovers),ps.map(uses)),fga_share_pct:percent(ps.map(fga),ts.map(fga)),usage_share_pct:percent(ps.map(uses),ts.map(uses)),pts_share_pct:percent(ps.map(p=>p.points),ts.map(t=>t.points)),ast_share_pct:percent(ps.map(p=>p.assists),ts.map(t=>t.assists)),ast_tov:div(sum(ps,'assists'),sum(ps,'turnovers')),three_rate_pct:percent(ps.map(p=>p.fg3_attempted),ps.map(fga)),ft_rate_pct:percent(ps.map(p=>p.ft_attempted),ps.map(fga)),pts40:calc((a,b)=>b>0?2400*a/b:null,sum(ps,'points'),gsec),on40:on,off40:off,onoff40:calc((a,b)=>a-b,on,off),pm_games:validPM.length,on_minutes:div(onSec,60),off_minutes:div(offSec,60),team_ast:mean(ts,'assists'),other_ast:calc((a,b)=>a-b,mean(ts,'assists'),mean(ps,'assists')),team_pts:mean(ts,'points'),wins:pairs.filter(({p})=>{const g=m.matchMap.get(p.match_id);return g&&(g.home_team===p.team_code?g.home_score>g.away_score:g.away_score>g.home_score)}).length};
}
function advancedTeam(rows,m){
 const pairs=rows.map(t=>({t,o:m.trs.find(o=>o.match_id===t.match_id&&o.team_code!==t.team_code)})).filter(x=>x.o);
 const ps=pairs.map(({t,o})=>calc((a,b)=>(a+b)/2,possession(t),possession(o)));
 const ts=pairs.map(x=>x.t),os=pairs.map(x=>x.o);
 const ortg=percent(ts.map(t=>t.points),ps),drtg=percent(os.map(o=>o.points),ps);
 return {...stats(ts),coverage:pairs.length,pace:ratio(ps,ts.map(t=>t.seconds_played/12000)),ortg,drtg,netrtg:calc((a,b)=>a-b,ortg,drtg),tov_pct:percent(ts.map(t=>t.turnovers),ts.map(uses)),orb_pct:percent(ts.map(t=>t.off_rebounds),pairs.map(({t,o})=>add(t.off_rebounds,o.def_rebounds))),drb_pct:percent(ts.map(t=>t.def_rebounds),pairs.map(({t,o})=>add(t.def_rebounds,o.off_rebounds))),ast_fgm_pct:percent(ts.map(t=>t.assists),ts.map(fgm)),ft_rate_pct:percent(ts.map(t=>t.ft_attempted),ts.map(fga)),three_rate_pct:percent(ts.map(t=>t.fg3_attempted),ts.map(fga))};
}
const advPlayerMetrics=[['usg_pct','USG%'],['ts_pct','TS%'],['efg_pct','eFG%'],['ast_pct','AST% estimé'],['ast_tov','AST/TOV'],['tov_pct','TOV%'],['pts40','PTS /40'],['fga_share_pct','Part tirs'],['pts_share_pct','Part points'],['ast_share_pct','Part passes'],['usage_share_pct','Part actions'],['three_rate_pct','3PA/FGA'],['ft_rate_pct','FTA/FGA'],['on40','+/- ON /40'],['off40','+/- OFF /40'],['onoff40','Écart ON−OFF /40']];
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
  return panel('Advanced Stats · '+p.name,kpis([['USG%',display(a.usg_pct,'usg_pct')],['TS%',display(a.ts_pct,'ts_pct')],['AST/TOV',fmt(a.ast_tov,2)],['PTS /40',fmt(a.pts40)],['ON−OFF /40',fmt(a.onoff40)]])+table(['Joueur','MJ',...advPlayerMetrics.map(x=>x[1])],[advRow(p.name,a,advPlayerMetrics),...(b?[advRow(b.name,advancedPlayer(b.rs,m),advPlayerMetrics)]:[])])+note+'<p class="muted">+/- disponible : '+a.pm_games+'/'+a.coverage+' matchs · ON '+fmt(a.on_minutes,0)+' min · OFF '+fmt(a.off_minutes,0)+' min.</p>')+
  panel('Impact collectif · usage et résultats',table(['Groupe','MJ','V','USG%','TS%','PTS','FGA','AST joueur','AST équipe','AST autres','PTS équipe','ON−OFF /40'],[split('Victoires',wins),split('Défaites',losses),split('Usage haut (moitié)',hi),split('Usage bas (moitié)',lo)])+'<p class="muted">Groupes descriptifs, coupure à la moitié des matchs classés par USG individuel ; aucune conclusion causale.</p>')+
  '<div class="two">'+panel('Usage et efficacité par match',trend([{name:'USG%',color:'#0a1530',values:ordered.map(r=>advancedPlayer([r],m).usg_pct)},{name:'TS%',color:'#e8203a',values:ordered.map(r=>advancedPlayer([r],m).ts_pct)}],ordered.map(r=>'J'+m.matchMap.get(r.match_id).round_no),'usg_pct'))+panel('Création collective par match',trend([{name:'Passes équipe',color:'#0a1530',values:ordered.map(r=>advancedPlayer([r],m).team_ast)},{name:'Passes autres joueurs',color:'#e8203a',values:ordered.map(r=>advancedPlayer([r],m).other_ast)}],ordered.map(r=>'J'+m.matchMap.get(r.match_id).round_no),'assists'))+'</div>';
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
  const g=m.matches.find(x=>String(x.id)===state.game);if(!g)return '';
  const ts=m.trs.filter(t=>t.match_id===g.id);
  return panel('Advanced Game Stats',table(['Équipe','MJ',...advTeamMetrics.map(x=>x[1])],ts.map(t=>advRow(t.team_code,advancedTeam([t],m),advTeamMetrics)))+(g.verified?table(['Joueur · Club','MJ',...advPlayerMetrics.map(x=>x[1])],m.prs.filter(r=>r.match_id===g.id).map(r=>advRow(r.name+' · '+r.team_code,advancedPlayer([r],m),advPlayerMetrics))):'')+note);
 }
 return '';
}


function ciMean(xs){const a=xs.filter(Number.isFinite);return a.length?total(a)/a.length:null}
function ciCorr(rows,x,y){
 const a=rows.filter(r=>finite(r[x],r[y]));if(a.length<5)return {n:a.length,r:null,lo:null,hi:null};
 const pearson=b=>{const mx=ciMean(b.map(r=>r[x])),my=ciMean(b.map(r=>r[y]));const vx=total(b.map(r=>(r[x]-mx)**2)),vy=total(b.map(r=>(r[y]-my)**2));return div(total(b.map(r=>(r[x]-mx)*(r[y]-my))),Math.sqrt(vx*vy))};
 const r=pearson(a),loo=a.length>=6?a.map((_,i)=>pearson(a.filter((_,j)=>i!==j))).filter(Number.isFinite):[];
 return {n:a.length,r,lo:loo.length?Math.min(...loo):null,hi:loo.length?Math.max(...loo):null};
}
function ciGames(p,m){
 return p.rs.map(r=>{
  const g=m.matchMap.get(r.match_id),t=m.trs.find(t=>t.match_id===r.match_id&&t.team_code===p.team);
  const o=m.trs.find(t=>t.match_id===r.match_id&&t.team_code!==p.team);
  if(!g||!t||!o||!g.verified||!(r.seconds_played>0))return null;
  const a=advancedPlayer([r],m),b=advancedTeam([t],m),home=g.home_team===p.team,margin=home?g.home_score-g.away_score:g.away_score-g.home_score;
  const otherPts=calc((x,y)=>x-y,t.points,r.points),otherFga=calc((x,y)=>x-y,fga(t),fga(r)),otherFta=calc((x,y)=>x-y,t.ft_attempted,r.ft_attempted),otherFgm=calc((x,y)=>x-y,fgm(t),fgm(r));
  const otherAst=calc((x,y)=>x-y,t.assists,r.assists);
  const otherShots=calc((x,y)=>x+.44*y,otherFga,otherFta);
  return {r,t,o,id:g.id,j:g.round_no,opp:home?g.away_team:g.home_team,home,margin,win:margin>0,usg:a.usg_pct,ts:a.ts_pct,ortg:b.ortg,net:b.netrtg,otherPts,otherAst,otherFgm,otherShots,otherTS:otherShots>0?pct(otherPts,2*otherShots):null,otherAstRate:otherFgm>0?pct(otherAst,otherFgm):null};
 }).filter(Boolean).sort((a,b)=>a.j-b.j||String(a.id).localeCompare(String(b.id)));
}
function ciSummary(rs,m){
 const a=advancedPlayer(rs.map(x=>x.r),m),t=advancedTeam(rs.map(x=>x.t),m);
 return {n:rs.length,wins:rs.filter(x=>x.win).length,usg:a.usg_pct,ts:a.ts_pct,pts:a.points,ast:a.assists,astTov:a.ast_tov,otherPts:mean(rs,'otherPts'),otherAst:mean(rs,'otherAst'),otherTS:pct(sum(rs,'otherPts'),calc(x=>2*x,sum(rs,'otherShots'))),otherAstRate:pct(sum(rs,'otherAst'),sum(rs,'otherFgm')),ortg:t.ortg,net:t.netrtg,margin:mean(rs,'margin'),onoff:a.onoff40};
}
function ciSplit(rows,threshold){
 const valid=rows.filter(r=>Number.isFinite(r.usg)),s=valid.map(r=>r.usg).sort((a,b)=>a-b);
 const med=s.length?(s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2:null;
 const cut=threshold==='median'?med:Number(threshold);
 return {cut,hi:valid.filter(r=>r.usg>cut),lo:valid.filter(r=>r.usg<=cut),excluded:rows.length-valid.length};
}
function ciPairs(rows){
 const gs=groups(rows.filter(r=>Number.isFinite(r.usg)),r=>r.opp),pairs=[],excluded=[];
 for(const g of gs){
  if(g.length!==2){excluded.push(g[0].opp+' ('+g.length+' match(s))');continue}
  const [lo,hi]=g.slice().sort((a,b)=>a.usg-b.usg);
  if(Math.abs(hi.usg-lo.usg)<1e-9){excluded.push(lo.opp+' (usage identique)');continue}
  pairs.push({lo,hi,opp:lo.opp});
 }
 return {pairs,excluded};
}
function ciConcentration(m,team){
 return m.matches.filter(g=>g.verified&&(g.home_team===team||g.away_team===team)).map(g=>{
  const rs=m.prs.filter(r=>r.match_id===g.id&&r.team_code===team),t=m.trs.find(t=>t.match_id===g.id&&t.team_code===team);
  if(!t||!rs.length||rs.some(r=>!r.linked)||new Set(rs.map(r=>r.key)).size!==rs.length||sum(rs,'seconds_played')==null||Math.abs(sum(rs,'seconds_played')-t.seconds_played)>30)return {j:g.round_no,n:rs.length,hhi:null,top:null};
  const u=rs.map(uses),s=total(u);
  if(!(s>0)||u.some(x=>x<0))return {j:g.round_no,n:rs.length,hhi:null,top:null};
  const shares=u.map(x=>x/s).sort((a,b)=>b-a),hhi=total(shares.map(x=>x*x));
  return {j:g.round_no,n:rs.length,hhi,top:shares[0]*100,effective:1/hhi};
 });
}
function collectiveScreen(m,p){
 const all=m.matches.filter(g=>g.home_team===p.team||g.away_team===p.team),verified=all.filter(g=>g.verified);
 const rows=ciGames(p,m),split=ciSplit(rows,state.ciThreshold),a=ciSummary(rows,m),hi=ciSummary(split.hi,m),lo=ciSummary(split.lo,m);
 const valid=rows.filter(r=>Number.isFinite(r.usg)),wins=rows.filter(r=>r.win),loss=rows.filter(r=>!r.win),paired=ciPairs(rows);
 const adv=advancedPlayer(rows.map(r=>r.r),m);
 const val=x=>fmt(x),sign=x=>Number.isFinite(x)?(x>0?'+':'')+fmt(x):'—';
 const d=(a,b)=>calc((a,b)=>a-b,a,b);
 const summaryRow=(label,x)=>[label,x.n,x.wins,display(pct(x.wins,x.n),'win_pct'),val(x.usg),val(x.ts),val(x.pts),val(x.otherPts),val(x.otherAst),val(x.otherTS),val(x.otherAstRate),val(x.ortg),val(x.net),val(x.margin),val(x.onoff)];
 const corMetrics=[['otherPts','Points coéquipiers'],['otherAst','Passes coéquipiers'],['otherTS','TS% coéquipiers'],['otherAstRate','AST / FGM coéquipiers (proxy)'],['ortg','ORtg équipe'],['net','Net Rating équipe'],['margin','Différentiel équipe'],['ts','TS% joueur']];
 const cr=corMetrics.map(([k,label])=>{const c=ciCorr(rows,'usg',k),w=ciCorr(wins,'usg',k),l=ciCorr(loss,'usg',k);return [label,c.n,fmt(c.r,2),c.lo==null?'—':fmt(c.lo,2)+' '+t('à')+' '+fmt(c.hi,2),fmt(w.r,2)+' (n='+w.n+')',fmt(l.r,2)+' (n='+l.n+')']});
 const con=ciConcentration(m,p.team),cn=con.filter(x=>Number.isFinite(x.hhi));
 const squad=m.players.filter(x=>x.team===p.team).map(x=>{const rr=ciGames(x,m),ad=advancedPlayer(rr.map(r=>r.r),m),c=ciCorr(rr,'usg','otherAst'),s=ciSummary(rr,m);return {x,ad,c,s}}).sort((a,b)=>a.x.name.localeCompare(b.x.name));
 const same=paired.pairs.map(({opp,lo,hi})=>[opp,'J'+lo.j+(lo.home?' D':' E'),'J'+hi.j+(hi.home?' D':' E'),val(lo.usg)+' → '+val(hi.usg),sign(d(hi.otherAst,lo.otherAst)),sign(d(hi.otherTS,lo.otherTS)),sign(d(hi.ortg,lo.ortg)),sign(d(hi.margin,lo.margin))]);
 const note='<div class="notice">Analyse descriptive, pas un verdict sur un joueur. USG mesure les actions terminées, non les touches ni le temps de balle. Les points des coéquipiers diminuent mécaniquement lorsque la part du joueur augmente à score constant. Les adversaires, domicile/extérieur, rotations, niveau des coéquipiers et scénario du match peuvent expliquer les associations.</div>';
 return note+panel('Collective Impact · '+p.name,kpis([['Matchs analysés',rows.length+' / '+all.length],['Box scores validés',verified.length+' / '+all.length],['USG%',display(adv.usg_pct,'usg_pct')],['TS%',display(adv.ts_pct,'ts_pct')],['AST/TOV',fmt(adv.ast_tov,2)],['Écart ON−OFF /40',sign(adv.onoff40)]])+ '<p class="muted">'+esc(p.name)+' · '+p.rs.length+' apparitions en box scores validés · '+rows.length+' avec deux lignes équipe et temps de jeu positif · '+valid.length+' avec USG calculable. '+(p.linked?'Identité rapprochée.':'Attention : identité non rapprochée.')+' ON/OFF brut : '+adv.pm_games+' matchs, '+fmt(adv.on_minutes,0)+' min ON / '+fmt(adv.off_minutes,0)+' min OFF.</p>')+
 panel('Dépendance offensive · équipe',kpis([['Part actions terminées',display(adv.usage_share_pct,'usage_share_pct')],['Part tirs',display(adv.fga_share_pct,'fga_share_pct')],['Part points',display(adv.pts_share_pct,'pts_share_pct')],['Part passes',display(adv.ast_share_pct,'ast_share_pct')],['Top usage actions équipe',fmt(ciMean(cn.map(x=>x.top)))+' %'],['Joueurs effectifs (1/HHI)',fmt(ciMean(cn.map(x=>x.effective)),2)]])+'<p class="muted">Concentration calculée match par match sur actions terminées par joueurs (HHI = somme des parts au carré, nombre effectif = 1/HHI). Couverture '+cn.length+'/'+con.length+' box scores validés : identités rapprochées, minutes cohérentes et actions disponibles. Les pertes collectives non attribuées ne sont pas comptées. Ne mesure pas la circulation réelle du ballon.</p>'+trend([{name:'Part du premier utilisateur (%)',color:'#0a1530',values:con.map(x=>x.top)}],con.map(x=>'J'+x.j),'usage_share_pct'))+
 panel('Impact selon l’usage · tous les matchs éligibles', '<p class="muted">Seuil : '+fmt(split.cut,2)+' % ('+(state.ciThreshold==='median'?'médiane descriptive, recalculée sur les filtres':'fixé avant lecture des résultats')+'). Haut : strictement supérieur ; bas : inférieur ou égal. '+split.excluded+' sans USG exclu(s) du split, pas du tableau d’historique. Taux calculés sur sommes, autres indicateurs par match.</p>'+table(['Groupe','MJ','V','V%','USG%','TS%','PTS joueur','PTS autres','AST autres','TS% autres','AST/FGM autres %','ORtg','Net Rating','Marge','ON−OFF /40'],[summaryRow('Tous',a),summaryRow('Usage haut',hi),summaryRow('Usage bas',lo),summaryRow('Victoires',ciSummary(wins,m)),summaryRow('Défaites',ciSummary(loss,m))])+(Math.min(hi.n,lo.n)<5?'<p class="muted">Petit groupe : moins de 5 matchs, comparaison très fragile.</p>':'')+'<p class="muted">Ne pas choisir le seuil qui maximise l’écart de victoires. Les groupes victoires/défaites sont descriptifs et peuvent induire un biais de conditionnement.</p>')+
 panel('Robustesse · corrélations et sensibilité',table(['Usage vs indicateur','N','Pearson r','Plage retrait 1 match','Victoires','Défaites'],cr)+'<p class="muted">Pearson par match, minimum 5 observations valides (6 pour le retrait d’un match). La plage leave-one-out mesure la sensibilité à un seul match, pas un intervalle de confiance. Pas de classement causal ni de score composite. Les corrélations dans les victoires/défaites ne sont pas des ajustements causaux.</p>')+
 panel('Contrôle partiel · même adversaire',table(['Adversaire','USG bas','USG haut','USG%','Δ AST autres','Δ TS autres (pts)','Δ ORtg','Δ marge'],same)+'<p class="muted">Δ = haut moins bas. '+paired.pairs.length+' paires exactes de deux matchs avec USG connu. D/E = domicile/extérieur. Adversaires non appariés : '+esc(paired.excluded.join(', ')||'aucun')+'. Ne contrôle pas le domicile, les rotations ni le scénario.</p>')+
 panel('Comparaison de tout l’effectif · mêmes règles',table(['Joueur','MJ','MIN/m','PTS','USG%','TS%','AST%','AST/TOV','Part tirs %','ON−OFF /40','r USG/AST autres','N corr.'],squad.map(({x,ad,c,s})=>[x.name+(x.linked?'':' *'),s.n,time(ad.seconds_played),val(ad.points),val(ad.usg_pct),val(ad.ts_pct),val(ad.ast_pct),fmt(ad.ast_tov,2),val(ad.fga_share_pct),sign(ad.onoff40),fmt(c.r,2),c.n]))+'<p class="muted">Tous les joueurs avec données, ordre alphabétique (pas de sélection selon les points ou le signe du résultat). Comparer les tailles d’échantillon ; les petits volumes ne permettent pas de conclure.</p>')+
 panel('Audit · historique complet des apparitions éligibles',table(['J','Adversaire','D/E','MIN','USG%','TS%','PTS joueur','PTS autres','AST autres','TS% autres','ORtg','Marge','+/-'],rows.map(x=>['J'+x.j,x.opp,x.home?'D':'E',time(x.r.seconds_played),val(x.usg),val(x.ts),x.r.points,x.otherPts,x.otherAst,val(x.otherTS),val(x.ortg),sign(x.margin),x.r.plus_minus??'—'])))+
 panel('Protocole prospectif · éviter le biais de sélection','<p>Avant le prochain match : définir le rôle et les seuils, relever toutes les rencontres, y compris les échecs, et comparer à adversaire et contexte similaires. Objectif principal : efficacité collective (ORtg et Net Rating), non les points individuels. Mesurer aussi les passes et l’efficacité des coéquipiers. Pour un effet causal, tester des rotations comparables avec play-by-play et tracking (touches, durée de possession, passes potentielles, tirs assistés). Les box scores seuls ne permettent pas d’attribuer une intention.</p>');
}


/* League benchmarks: season/phase scope, independent of team filter. */
const proSpecs=[
 ['pts40','PTS /40',1,0],['ast40','AST /40',1,0],['bh40','BH /40',1,0],['bh','BH / match',1,0],['ast_tov','AST/TOV',1,0],['ast_pct','AST% est.',1,0],['ts_pct','TS%',1,40],['efg_pct','eFG%',1,40],['two_pct','2P%',1,20],['tp_pct','3P%',1,20],['ft_pct','FT%',1,20],['three40','3PM /40',1,20],['reb40','REB /40',1,0],['orb_est_pct','ORB% est.',1,0],['drb_est_pct','DRB% est.',1,0],['trb_est_pct','TRB% est.',1,0],['stl40','STL /40',1,0],['blk40','BLK /40',1,0],['def40','STL+BLK+DRB /40',1,0],['tov_pct','TOV%',-1,20],['usg_pct','USG% (volume)',1,0],['onoff40','ON−OFF /40',1,0]];
const proN=(r,k)=>sum(r,k);
function proPlayer(p,m){
 const rs=p.rs,a=advancedPlayer(rs,m),sec=sum(rs,'seconds_played'),n=rs.length;
 const per40=v=>calc((v,s)=>s>0?2400*v/s:null,v,sec);
 const ast=sum(rs,'assists'),tov=sum(rs,'turnovers'),orb=sum(rs,'off_rebounds'),drb=sum(rs,'def_rebounds'),stl=sum(rs,'steals'),blk=sum(rs,'blocks');
 const b=rs.map(r=>({r,t:m.trs.find(t=>t.match_id===r.match_id&&t.team_code===r.team_code),o:m.trs.find(t=>t.match_id===r.match_id&&t.team_code!==r.team_code)}));
 const den=(type)=>total(b.map(({r,t,o})=>{
  if(!t||!o)return null;
  const d=div(r.seconds_played,t.seconds_played/5);
  const v=type==='orb'?add(t.off_rebounds,o.def_rebounds):type==='drb'?add(t.def_rebounds,o.off_rebounds):add(add(t.off_rebounds,t.def_rebounds),add(o.off_rebounds,o.def_rebounds));
  return calc((x,y)=>x*y,d,v);
 }));
 const bh=calc((a,t)=>2*a-t,ast,tov);
 return {...p,...a,minutes:div(sec,60),eligible:n>=5&&sec>=6000,bh:div(bh,n),bh40:per40(bh),ast40:per40(ast),reb40:per40(add(orb,drb)),stl40:per40(stl),blk40:per40(blk),def40:per40(add(add(stl,blk),drb)),three40:per40(sum(rs,'fg3_made')),two40:per40(sum(rs,'fg2_made')),two_pct:pct(sum(rs,'fg2_made'),sum(rs,'fg2_attempted')),twoAttempts:sum(rs,'fg2_attempted'),threeAttempts:sum(rs,'fg3_attempted'),ftAttempts:sum(rs,'ft_attempted'),shotAttempts:total(rs.map(shots)),actionAttempts:total(rs.map(uses)),orb_est_pct:pct(orb,den('orb')),drb_est_pct:pct(drb,den('drb')),trb_est_pct:pct(add(orb,drb),den('trb'))};
}
function proEligible(p,k,min){
 if(!p.eligible||!Number.isFinite(p[k]))return false;
 if(k==='onoff40')return p.on_minutes>=100&&p.off_minutes>=100;
 if(k==='ast_tov')return p.turnovers*p.games>=5;
 if(k==='two_pct')return p.twoAttempts>=min;
 if(k==='tp_pct'||k==='three40')return p.threeAttempts>=min;
 if(k==='ft_pct')return p.ftAttempts>=min;
 if(k==='ts_pct')return p.shotAttempts>=min;
 if(k==='efg_pct')return p.fga_total>=min;
 if(k==='tov_pct')return p.actionAttempts>=min;
 return true;
}
function proBenchmark(p,k,pool){
 const spec=proSpecs.find(s=>s[0]===k);if(!spec)return null;
 const [, ,dir,min]=spec;const a=pool.filter(x=>proEligible(x,k,min));
 if(!proEligible(p,k,min)||!a.length)return null;
 const better=a.filter(x=>dir*x[k]>dir*p[k]+1e-9).length;
 return {rank:better+1,n:a.length,pct:100*(a.length-better)/a.length};
}
function proRoles(p,pool){
 const rules=[['Floor General',['bh40','ast_pct']],['Primary Creator',['ast40','bh40']],['Scorer',['pts40','ts_pct']],['Sharpshooter',['tp_pct','three40']],['2PT Finisher',['two_pct','pts40']],['Rebounder',['reb40','trb_est_pct']],['Defensive Activity',['stl40','def40']],['Connector',['ast_pct','ast_tov']]];
 return rules.filter(([l,ks])=>ks.every(k=>(proBenchmark(p,k,pool)?.pct??0)>=75)).map(x=>x[0]);
}
function proPercentileBars(p,pool,keys){
 return '<div class="percentiles">'+keys.map(k=>{const s=proSpecs.find(x=>x[0]===k),b=proBenchmark(p,k,pool);return '<div class="pct-row"><span>'+esc(s[1])+'</span><div class="pct-track"><i style="width:'+(b?b.pct:0)+'%"></i></div><strong>'+esc(b?'P'+Math.round(b.pct):'—')+'</strong><small>'+esc(display(p[k],k))+'</small></div>'}).join('')+'</div>';
}
function proScatter(items,xkey,ykey,xlabel,ylabel,selected,flipY=false){
 const a=items.filter(r=>finite(r[xkey],r[ykey]));if(!a.length)return '<p class="muted">Aucune donnée éligible.</p>';
 const w=650,h=300,left=56,right=25,top=20,bottom=52,pw=w-left-right,ph=h-top-bottom;
 const range=k=>{const vals=a.map(r=>r[k]),lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max((hi-lo)*.1,k==='hhi'?.005:1);return k==='hhi'?[Math.max(0,lo-pad),Math.min(1,hi+pad)]:[lo-pad,hi+pad]};
 const [xl,xh]=range(xkey),[yl,yh]=range(ykey),x=v=>left+(v-xl)/(xh-xl)*pw,y=v=>top+(flipY?(v-yl)/(yh-yl):1-(v-yl)/(yh-yl))*ph;
 let svg='';
 for(let i=0;i<=4;i++){const xv=xl+(xh-xl)*i/4,yv=yl+(yh-yl)*i/4;svg+='<line x1="'+x(xv)+'" y1="'+top+'" x2="'+x(xv)+'" y2="'+(top+ph)+'" stroke="var(--chart-grid)"/><line x1="'+left+'" y1="'+y(yv)+'" x2="'+(left+pw)+'" y2="'+y(yv)+'" stroke="var(--chart-grid)"/><text x="'+x(xv)+'" y="'+(h-30)+'" text-anchor="middle">'+fmt(xv,xkey==='hhi'?3:0)+'</text><text x="'+(left-7)+'" y="'+(y(yv)+4)+'" text-anchor="end">'+fmt(yv,0)+'</text>'}
 const mx=ciMean(a.map(r=>r[xkey])),my=ciMean(a.map(r=>r[ykey]));
 svg+='<line x1="'+x(mx)+'" x2="'+x(mx)+'" y1="'+top+'" y2="'+(top+ph)+'" stroke="var(--muted)" stroke-dasharray="5 4"/><line x1="'+left+'" x2="'+(left+pw)+'" y1="'+y(my)+'" y2="'+y(my)+'" stroke="var(--muted)" stroke-dasharray="5 4"/>';
 for(const r of a.slice().sort((u,v)=>Number(u.key===selected)-Number(v.key===selected))){const sel=r.key===selected;svg+='<circle cx="'+x(r[xkey])+'" cy="'+y(r[ykey])+'" r="'+(sel?7:4)+'" fill="'+(sel?'#e8203a':'#0a1530')+'" opacity="'+(sel?1:.65)+'"><title>'+esc(r.name+': '+fmt(r[xkey],xkey==='hhi'?3:1)+' / '+fmt(r[ykey]))+'</title></circle>';if(sel)svg+='<text x="'+x(r[xkey])+'" y="'+(y(r[ykey])-10)+'" text-anchor="middle" class="chart-highlight">'+esc(r.name)+'</text>'}
 return '<svg class="chart scatter" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(xlabel+' vs '+ylabel)+'">'+svg+'<text x="'+(left+pw/2)+'" y="'+(h-7)+'" text-anchor="middle">'+esc(xlabel)+'</text><text x="12" y="'+(top+ph/2)+'" text-anchor="middle" transform="rotate(-90 12 '+(top+ph/2)+')">'+esc(ylabel)+'</text></svg><p class="muted">'+(selected?'Point orange : sélection · point bleu : référence · ':'Points bleus : observations · ')+'Pointillés : moyennes simples · '+a.length+' observations.</p>';
}
function proTeam(p,m){
 const a=advancedTeam(p.rs,m),pairs=p.rs.map(t=>({t,o:m.trs.find(o=>o.match_id===t.match_id&&o.team_code!==t.team_code)})).filter(x=>x.o);
 const ps=pairs.map(({t,o})=>calc((x,y)=>(x+y)/2,possession(t),possession(o)));
 const os=pairs.map(x=>x.o),ts=pairs.map(x=>x.t);
 const factors=rows=>({efg:pct(total(rows.map(r=>calc((x,y)=>x+1.5*y,r.fg2_made,r.fg3_made))),total(rows.map(fga))),tov:pct(sum(rows,'turnovers'),total(ps)),ftr:pct(sum(rows,'ft_attempted'),total(rows.map(fga))),ftm:pct(sum(rows,'ft_made'),total(rows.map(fga)))});
 const own=factors(ts),opp=factors(os);
 own.orb=pct(sum(ts,'off_rebounds'),total(pairs.map(({t,o})=>add(t.off_rebounds,o.def_rebounds))));
 opp.orb=pct(sum(os,'off_rebounds'),total(pairs.map(({t,o})=>add(o.off_rebounds,t.def_rebounds))));
 return {...p,...a,own,opp,ast100:pct(sum(ts,'assists'),total(ps)),two_rate:calc(v=>100-v,a.three_rate_pct),coverage:pairs.length};
}
function proTeamView(m,p){
 const all=m.teams.map(t=>proTeam(t,m)),a=all.find(x=>x.key===p.key),b=all.find(x=>x.key===state.opponent);
 const cn=ciConcentration(m,p.team).filter(x=>Number.isFinite(x.hhi));
 const hhi=ciMean(cn.map(x=>x.hhi)),eff=ciMean(cn.map(x=>x.effective)),top=ciMean(cn.map(x=>x.top));
 const ff=[['efg','eFG%'],['tov','TOV / 100 poss.'],['orb','ORB%'],['ftm','FTM/FGA %'],['ftr','FTA/FGA % (complément)']];
 return panel('Team Intelligence · '+p.team,kpis([['Offensive Rating',fmt(a.ortg)],['Defensive Rating',fmt(a.drtg)],['Net Rating',fmt(a.netrtg)],['AST /100 poss.',fmt(a.ast100)],['3PA Rate',display(a.three_rate_pct,'three_rate_pct')],['Joueurs effectifs',fmt(eff,2)]])+
 '<div class="two">'+panel('Four Factors · attaque / adversaires',table(['Facteur','Équipe','Adversaires',...(b?[b.team]:[])],ff.map(([k,l])=>[l,fmt(a.own[k]),fmt(a.opp[k]),...(b?[fmt(b.own[k])]:[])]))+'<p class="muted">FTM/FGA = lancers réussis par tir ; FTA/FGA indique la pression offensive. TOV par 100 possessions estimées. Les données équipe peuvent inclure les rencontres non vérifiées individuellement.</p>')+panel('Efficiency Landscape',proScatter(all,'ortg','drtg','Offensive Rating','Defensive Rating (bas = mieux)',p.key,true))+'</div>'+
 '<div class="two">'+panel('Shot balance',kpis([['2PA / FGA',display(a.two_rate,'two_pct')],['3PA / FGA',display(a.three_rate_pct,'three_rate_pct')]])+'<div class="shot-balance"><i style="width:'+Math.max(0,Math.min(100,a.two_rate??0))+'%"></i></div><p class="muted">Deux points ≠ tirs dans la raquette. Localisation non disponible.</p>')+panel('Offensive concentration',kpis([['HHI moyen',fmt(hhi,3)],['Top share',fmt(top)+' %'],['Couverture',cn.length+' matchs']])+trend([{name:'Part du premier utilisateur',color:'#0a1530',values:cn.map(r=>r.top)}],cn.map(r=>'J'+r.j),'usage_share_pct'))+'</div>');
}

function proRadar(p,pool,b){
 const dims=[['pts40','Scoring'],['ts_pct','Efficacité'],['bh40','Gestion'],['ast_pct','Création'],['trb_est_pct','Rebond'],['def40','Activité déf.']];
 const cx=190,cy=145,R=101;const pos=(i,v)=>[cx+Math.sin(i*Math.PI/3)*R*v/100,cy-Math.cos(i*Math.PI/3)*R*v/100];
 const polygon=(vals,stroke,fill)=>'<polygon points="'+vals.map((v,i)=>pos(i,v).join(',')).join(' ')+'" stroke="'+stroke+'" fill="'+fill+'" stroke-width="2"/>';
 let body=[25,50,75,100].map(v=>polygon(dims.map(()=>v),'var(--chart-grid)','none')).join('');
 dims.forEach(([k,l],i)=>{const end=pos(i,100),pt=pos(i,130);body+='<line x1="'+cx+'" y1="'+cy+'" x2="'+end[0]+'" y2="'+end[1]+'" stroke="var(--chart-grid)"/><text x="'+pt[0]+'" y="'+(pt[1]+3)+'" text-anchor="middle">'+esc(l)+'</text>'});
 const draw=(q,c,fill)=>{const vals=dims.map(([k])=>proBenchmark(q,k,pool)?.pct??null);if(vals.every(Number.isFinite))body+=polygon(vals,c,fill);vals.forEach((v,i)=>{if(Number.isFinite(v)){const pt=pos(i,v);body+='<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="3.5" fill="'+c+'"><title>'+esc(q.name+' · '+dims[i][1]+' P'+Math.round(v))+'</title></circle>'}});return vals.every(Number.isFinite)};
 const ok=draw(p,'#0a1530','#0a153022'),ok2=b?draw(b,'#e8203a','#e8203a22'):true;
 return '<svg class="chart" viewBox="0 0 380 290" role="img" aria-label="Radar des percentiles par dimension">'+body+'</svg><p class="muted">Bleu : '+esc(p.name)+(b?' · orange : '+esc(b.name):'')+' · percentile ligue 0–100. '+(!ok||!ok2?'Polygone incomplet : seuil ou données manquantes.':'')+' Activité défensive ≠ défense globale.</p>';
}
function proCollectivePlots(m,p){
 const rows=ciGames(p,m).map(r=>({...r,key:r.id,name:'J'+r.j+' · '+r.opp}));
 const c=ciConcentration(m,p.team),teamRows=m.teams.find(t=>t.team===p.team)?.rs??[];
 const cs=c.map(r=>{const t=teamRows.find(t=>m.matchMap.get(t.match_id)?.round_no===r.j);return {...r,name:'J'+r.j,key:String(r.j),ortg:t?advancedTeam([t],m).ortg:null}});
 return '<div class="two">'+panel('Usage vs teammate assists',proScatter(rows,'usg','otherAst','USG%','Passes des autres',null))+panel('Offensive concentration vs team efficiency',proScatter(cs,'hhi','ortg','HHI collectif','ORtg équipe',null))+'</div><p class="muted">Un point = un match. Corrélations descriptives ; pas de mesure directe du temps de balle.</p>';
}

function proScreen(m){
 const pool=m.players.map(p=>proPlayer(p,m)),p=pool.find(p=>p.key===state.player);
 const benchNote='<p class="muted">Référence : championnat, saison et phase sélectionnées, indépendamment du filtre équipe. Minimum 5 matchs et 100 minutes. Seuils : TS/eFG 40 tentatives équivalentes/FGA, 2P/3P/LF 20 tentatives, AST/TOV 5 pertes, ON/OFF 100 min de chaque côté. P = part des joueurs éligibles à valeur inférieure ou égale (inversée pour TOV%). Les identités non rapprochées restent signalées. USG mesure le volume, pas la qualité ; les percentiles ne sont pas des notes globales.</p>';
 if(tab==='team'){const t=m.teams.find(t=>t.key===state.team);return t?proTeamView(m,t):''}
 if(tab==='leader'&&state.mode==='team'){const all=m.teams.map(t=>proTeam(t,m));return panel('Team efficiency landscape',proScatter(all,'ortg','drtg','Offensive Rating','Defensive Rating',state.team,true)+table(['Équipe','MJ','ORtg','DRtg','Net','Pace','AST/100','eFG%','TOV/100','ORB%','FTM/FGA'],all.sort((a,b)=>(b.netrtg??-Infinity)-(a.netrtg??-Infinity)).map(t=>[t.team,t.coverage,fmt(t.ortg),fmt(t.drtg),fmt(t.netrtg),fmt(t.pace),fmt(t.ast100),fmt(t.own.efg),fmt(t.own.tov),fmt(t.own.orb),fmt(t.own.ftm)])))}
 if(tab==='leader'){
 const k=state.proMetric,sp=proSpecs.find(s=>s[0]===k)??proSpecs[2];
 const a=pool.filter(p=>(state.team==='all'||p.team===state.team)&&p.games>=Number(state.min)&&proEligible(p,sp[0],sp[3])).sort((a,b)=>sp[2]*(b[sp[0]]-a[sp[0]]));
 return panel('League Leaders · '+sp[1],field('proMetric','Indicateur avancé',proSpecs.map(([k,l])=>opt(k,l)))+table(['Rang ligue','Joueur','Club','MJ','MIN','Valeur','Percentile','Profils'],a.map(p=>{const b=proBenchmark(p,sp[0],pool);return [b.rank,p.name+(p.linked?'':' *'),p.team,p.games,fmt(p.minutes,0),display(p[sp[0]],sp[0]),'P'+Math.round(b.pct),proRoles(p,pool).join(' · ')||'—']}))+benchNote);
 }
 if((tab==='player'||tab==='collective')&&p){
 const b=pool.find(x=>x.key===state.opponent),roles=proRoles(p,pool),bh=proBenchmark(p,'bh40',pool);
 const title='<div class="profile-head">'+crest(p.team,'xl')+'<div><div class="eyebrow">PLAYER INTELLIGENCE / '+esc(p.team)+'</div><h2>'+esc(p.name)+'</h2><p class="muted">'+p.games+' matchs · '+fmt(p.minutes,0)+' minutes'+(p.linked?'':' · identité non rapprochée')+'</p><div class="role-tags">'+(roles.length?roles.map(r=>'<span>'+esc(r)+'</span>').join(''):'<span>Profil non classé</span>')+'</div></div></div>';
 return panel('Player Profile',title+kpis([['BH /40',fmt(p.bh40,2)],['BH percentile',bh?'P'+Math.round(bh.pct):'—'],['AST /40',fmt(p.ast40)],['TS%',display(p.ts_pct,'ts_pct')],['REB /40',fmt(p.reb40)],['STL /40',fmt(p.stl40)]])+'<div class="two">'+panel('League percentiles',proPercentileBars(p,pool,['pts40','ts_pct','bh40','ast_pct','tp_pct','trb_est_pct','stl40','blk40','onoff40']))+panel('Usage vs Efficiency',proScatter(pool.filter(x=>proEligible(x,'ts_pct',40)&&proEligible(x,'usg_pct',0)),'usg_pct','ts_pct','USG%','TS%',p.key))+'</div>'+panel('Role radar · percentile league',proRadar(p,pool,b))+table(['KPI','Valeur','Rang ligue','Percentile',...(b?[b.name]:[])],proSpecs.map(([k,l])=>{const q=proBenchmark(p,k,pool);return [l,display(p[k],k),q?q.rank+' / '+q.n:'—',q?'P'+Math.round(q.pct):'—',...(b?[display(b[k],k)]:[])]}))+benchNote+'<p class="muted">Profils non exclusifs : P75 sur deux indicateurs du rôle. BH = 2×AST−TOV ; /40 par minutes cumulées. Rebonds % estimés à partir des minutes et opportunités équipe/adversaire. Activité défensive = interceptions + contres + rebonds défensifs ; ne mesure pas la défense globale.</p>')+(tab==='collective'?proCollectivePlots(m,p):'');
 }
 if(tab==='game'){const g=m.matches.find(x=>String(x.id)===state.game);if(!g)return '';const a=m.trs.filter(t=>t.match_id===g.id).map(t=>proTeam({key:t.team_code,team:t.team_code,name:t.team_code,rs:[t]},m));return panel('Game Four Factors',table(['Équipe','ORtg','DRtg','Pace','eFG%','TOV/100','ORB%','FTM/FGA','AST/100'],a.map(t=>[t.team,fmt(t.ortg),fmt(t.drtg),fmt(t.pace),fmt(t.own.efg),fmt(t.own.tov),fmt(t.own.orb),fmt(t.own.ftm),fmt(t.ast100)])))}
 return '';
}

// ---- Lexique ----
const glossaryAlias={reb:'reb',off_rebounds:'reb',def_rebounds:'reb',t_reb:'reb',fg:'fg_pct',fga:'fg_pct',tp:'tp_pct',tpa:'tp_pct',ft:'ft_pct',fta:'ft_pct',fga_total:'fg_pct',tpa_total:'tp_pct',fta_total:'ft_pct',t_fgm:'fg_pct',t_fg3_made:'tp_pct',t_ft_made:'ft_pct',minutes:'seconds_played',pts40:'per40',reb40:'per40',ast40:'per40',stl40:'per40',blk40:'per40',tov40:'per40',three40:'per40',fga40:'per40',fta40:'per40',orb_est_pct:'trb_est_pct',drb_est_pct:'trb_est_pct',t_plus_minus:'plus_minus'};
function gloss(key){const k=glossaryAlias[key]??String(key).replace(/^t_/,'');return glossary.find(g=>g.id===k)}
function glossaryScreen(){
 const cats=glossaryCats.filter(([c])=>state.gcat==='all'||c===state.gcat);
 const card=g=>'<article class="gl-card" id="gl-'+esc(g.id)+'" data-name="'+esc((g.abbr+' '+g.name+' '+g.formula+' '+g.read).toLowerCase())+'"><div class="gl-head"><span class="gl-abbr">'+esc(g.abbr)+'</span><h3>'+esc(g.name)+'</h3></div><dl><dt>Calcul</dt><dd class="gl-formula">'+esc(g.formula)+'</dd><dt>Lecture</dt><dd>'+esc(g.read)+'</dd>'+(g.limits&&g.limits!=='—'?'<dt>Limites</dt><dd class="muted">'+esc(g.limits)+'</dd>':'')+'</dl></article>';
 return '<div class="stats-bar"><input id="gl-search" type="search" placeholder="Rechercher un indicateur (TS%, usage, possessions…)" aria-label="Rechercher un indicateur"><span class="muted">'+glossary.length+' indicateurs</span></div>'+(state.gcat==='all'?'<nav class="gl-index" aria-label="'+esc(t('Catégories du lexique'))+'">'+cats.filter(([c])=>glossary.some(g=>g.cat===c)).map(([c,l])=>'<button type="button" class="chip-btn" data-gl-jump="'+c+'">'+esc(l)+'</button>').join('')+'</nav>':'')+
  cats.map(([c,l])=>{const items=glossary.filter(g=>g.cat===c);return items.length?'<section class="panel gl-section" data-cat="'+c+'" id="gl-sec-'+c+'" tabindex="-1"><h2>'+esc(l)+'</h2><div class="gl-grid">'+items.map(card).join('')+'</div></section>':''}).join('')+
  '<p class="muted gl-empty" hidden>Aucun indicateur ne correspond.</p><p class="muted">Formules telles que calculées par le dashboard à partir des feuilles de match FIBA. Les indicateurs « estimés » sont des approximations box score : pas de play-by-play ni de tracking.</p>';
}

// ---- Graphiques (palette claire : bleu marine #0a1530, rouge #e8203a, contexte gris) ----
const VZ={blue:'#0a1530',orange:'#e8203a',ctx:'#c3c8d0',pos:'#0a1530',neg:'#e8203a',grid:'var(--chart-grid)'};
const tip=s=>' data-tip="'+esc(s)+'"';
function raceChart(m){
 const rounds=[...new Set(m.matches.map(g=>g.round_no))].sort((a,b)=>a-b);
 if(rounds.length<2)return '<p class="muted">Au moins deux journées nécessaires.</p>';
 const teams=new Map();
 for(const r of rounds)for(const g of m.matches.filter(g=>g.round_no===r)){
  if(!Number.isFinite(g.home_score)||!Number.isFinite(g.away_score)||g.home_score===g.away_score)continue;
  for(const [t,win] of [[g.home_team,g.home_score>g.away_score],[g.away_team,g.away_score>g.home_score]]){
   if(!teams.has(t))teams.set(t,{team:t,pts:[],net:0,w:0,l:0});
   const s=teams.get(t);s.net+=win?1:-1;win?s.w++:s.l++;s.pts.push({r,net:s.net,w:s.w,l:s.l,opp:t===g.home_team?g.away_team:g.home_team,win,score:t===g.home_team?g.home_score+'–'+g.away_score:g.away_score+'–'+g.home_score,home:t===g.home_team});
  }
 }
 const all=[...teams.values()],vals=all.flatMap(s=>s.pts.map(p=>p.net)),hi=Math.max(1,...vals),lo=Math.min(-1,...vals);
 const W=1000,H=340,L=44,R=90,T=16,B=34,pw=W-L-R,ph=H-T-B,x=r=>L+pw*(rounds.indexOf(r))/(rounds.length-1),y=v=>T+ph*(hi-v)/(hi-lo);
 let svg='';
 const step=Math.max(1,Math.ceil((hi-lo)/6));
 for(let v=Math.ceil(lo/step)*step;v<=hi;v+=step)svg+='<line x1="'+L+'" x2="'+(L+pw)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+VZ.grid+'"'+(v===0?' stroke-dasharray="4 4" stroke-width="1.5"':'')+'/><text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end">'+(v>0?'+':'')+v+'</text>';
 rounds.forEach((r,i)=>{if(rounds.length<=14||i%2===0)svg+='<text x="'+x(r)+'" y="'+(H-12)+'" text-anchor="middle">J'+r+'</text>'});
 const sel=teams.has(state.team)?state.team:all.sort((a,b)=>b.net-a.net)[0].team;
 const order=all.slice().sort((a,b)=>(a.team===sel)-(b.team===sel));
 for(const s of order){
  const on=s.team===sel,c=on?VZ.blue:VZ.ctx,d=s.pts.map((p,i)=>(i?'L':'M')+x(p.r)+' '+y(p.net)).join(' ');
  svg+='<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+(on?3:1.5)+'" stroke-linejoin="round" stroke-linecap="round" opacity="'+(on?1:.75)+'"/>';
  for(const p of s.pts){
   if(on)svg+='<circle cx="'+x(p.r)+'" cy="'+y(p.net)+'" r="4.5" fill="'+(p.win?VZ.blue:'#fff')+'" stroke="'+VZ.blue+'" stroke-width="2"/>';
   svg+='<circle class="hit" cx="'+x(p.r)+'" cy="'+y(p.net)+'" r="9" fill="transparent"'+tip(s.team+' · J'+p.r+' · '+(p.win?'V ':'D ')+p.score+(p.home?' vs ':' '+t('à')+' ')+p.opp+' · bilan '+p.w+'-'+p.l)+'/>';
  }
  const e=s.pts.at(-1);if(on||s===all.reduce((a,b)=>b.net>a.net?b:a))svg+='<text class="'+(on?'lbl-on':'lbl')+'" x="'+(x(e.r)+8)+'" y="'+(y(e.net)+4)+'">'+esc(s.team)+' '+(e.net>0?'+':'')+e.net+'</text>';
 }
 return '<div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Bilan cumulé victoires moins défaites par journée">'+svg+'</svg></div><p class="muted"><span class="key" style="background:'+VZ.blue+'"></span>'+esc(sel)+' · <span class="key" style="background:'+VZ.ctx+'"></span>autres équipes. Bilan = victoires − défaites après chaque journée ; point plein = victoire. Survole un point pour le détail. Change l’équipe mise en avant dans les filtres.</p>';
}
function rankBars(rows,k,label,fmtv,isTeam){
 const top=rows.filter(p=>Number.isFinite(p[k])).slice(0,10);
 if(!top.length)return '';
 const vals=top.map(p=>p[k]),min=Math.min(0,...vals),max=Math.max(0,...vals),span=max-min||1;
 const W=1000,rh=28,L=230,R=70,H=top.length*rh+8,pw=W-L-R,x=v=>L+pw*(v-min)/span;
 let svg='';
 if(min<0)svg+='<line x1="'+x(0)+'" x2="'+x(0)+'" y1="0" y2="'+H+'" stroke="var(--muted)"/>';
 top.forEach((p,i)=>{
  const y0=4+i*rh,v=p[k],a=Math.min(x(0),x(v)),w=Math.max(2,Math.abs(x(v)-x(0))),on=!isTeam?p.team===state.team:p.team===state.team;
  svg+='<g'+tip((p.name)+(isTeam?'':' ('+p.team+')')+' · '+label+' '+fmtv(p))+'><rect x="0" y="'+y0+'" width="'+W+'" height="'+rh+'" fill="transparent"/>'+
   '<text x="'+(L-10)+'" y="'+(y0+17)+'" text-anchor="end" class="'+(on?'lbl-on':'lbl')+'">'+(i+1)+'. '+esc(p.name.length>20?p.name.slice(0,19)+'…':p.name)+'</text>'+
   '<rect x="'+a+'" y="'+(y0+5)+'" width="'+w+'" height="'+(rh-10)+'" rx="3" fill="'+(v<0?VZ.neg:VZ.blue)+'" opacity="'+(on||isTeam?1:.8)+'"/>'+
   '<text x="'+(Math.max(x(0),x(v))+6)+'" y="'+(y0+17)+'" class="val">'+esc(fmtv(p))+'</text></g>';
 });
 return '<div class="viz-wrap"><svg class="chart viz bars" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Top 10 '+esc(label)+'">'+svg+'</svg></div>';
}
// ---- Fiche match en quatre vues (plan #56, lot 4) : Résumé / Feuille / Analyse / Leaders, fiche rapide ----
const VIEW_LABELS={summary:'Résumé',sheet:'Feuille',analysis:'Analyse',leaders:'Leaders'};
const LCATS=[['pts','PTS'],['reb','REB'],['oreb','RO'],['ast','PD'],['eval','ÉVAL'],['stl','INT'],['blk','CTR']];
const sgn=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
function matchRows(g){const links=new Map(data.links.map(l=>[l.player_id,l]));return data.playerStats.filter(r=>r.match_id===g.id).map(r=>{const l=links.get(r.player_id);return {...r,name:l?.canonical_name??r.source_name,key:r.team_code+':'+(l?.canonical_key??r.player_id),linked:!!l}})}
function matchScreen(g,m){
 if(!VIEWS.includes(state.gview))state.gview='summary';
 const ps=periodSummary(g),arrow=lang==='ar'?'→':'←';
 const pline=ps?'<p class="mh-periods" dir="ltr">'+ps.periods.map(p=>'<span><small>'+esc(p.label)+'</small> '+(lang==='ar' ? p.away+'–'+p.home : p.home+'–'+p.away)+'</span>').join('')+'</p>':'';
 const tabs='<nav class="match-tabs" aria-label="'+esc(t('Fiche du match'))+'">'+VIEWS.map(v=>'<button type="button" data-gview="'+v+'"'+(v===state.gview?' aria-current="page" class="on"':'')+'>'+esc(t(VIEW_LABELS[v]))+'</button>').join('')+'</nav>';
 const lead='<button type="button" class="secondary back-board" data-board="'+esc(g.round_no)+'">'+arrow+' '+esc(t('Tous les matchs'))+'</button><div class="match-sticky"><p class="eyebrow">J'+esc(g.round_no)+' · '+esc(g.played_on?frDay(g.played_on):t('Date inconnue'))+' · '+esc(t('Match terminé'))+'</p>'+matchHero(g)+pline+tabs+'</div>';
 const rows=g.verified?matchRows(g):[];
 const noSheet='<div class="notice">'+esc(t('Statistiques des joueurs bientôt disponibles pour ce match'))+'.</div>';
 let body='';
 if(state.gview==='summary')body=summaryView(g,m,ps);
 else if(state.gview==='sheet')body=g.verified?sheetView(g,rows):noSheet;
 else if(state.gview==='analysis')body=analysisView(g,m,rows,ps);
 else body=g.verified?leadersView(g,rows):noSheet;
 return {lead,body:body+(state.qp&&g.verified?quickPlayer(g,m,rows):'')};
}
function summaryView(g,m,ps){
 let facts='';
 if(ps){
  const bg=ps.biggest.length?'<li>'+esc(t('Plus grand écart sur une période'))+' : '+ps.biggest.map(x=>'<span>\u2066<b>+'+Math.abs(x.diff)+'</b> '+esc(x.team)+' ('+esc(x.label)+')\u2069</span>').join(' · ')+'</li>':'';
  const cum='<li>'+esc(t('Écart cumulé en fin de période'))+' ('+esc(g.home_team)+') : '+ps.periods.map(p=>'\u2066'+p.label+' '+sgn(p.cum)+'\u2069').join(' · ')+'</li>';
  facts='<ul class="match-facts">'+bg+(ps.complete?cum:'<li>'+esc(t('Périodes incomplètes : la courbe du score est masquée.'))+'</li>')+'</ul>';
 }
 const ptable=ps?'<div class="table-wrap"><table class="period-table" dir="ltr"><thead><tr><th></th>'+ps.periods.map(p=>'<th>'+esc(p.label)+'</th>').join('')+'<th>'+esc(t('Total'))+'</th></tr></thead><tbody>'+[[g.home_team,'home',g.home_score],[g.away_team,'away',g.away_score]].map(([c,k,tot])=>'<tr><th scope="row">'+esc(c)+'</th>'+ps.periods.map(p=>'<td'+((k==='home'?p.diff>0:p.diff<0)?' class="won"':'')+'>'+p[k]+'</td>').join('')+'<td><b>'+esc(tot)+'</b></td></tr>').join('')+'</tbody></table></div>':'';
 return panel('Résumé',motm(g)+recapBlock(g,m)+ptable+facts)+newsPanel(newsCtx(),a=>a.match_id===g.id,'aboutGame')+(ps?.complete?gameCharts(g):'');
}
function qpBtn(r){return '<button type="button" class="link-btn" data-qp="'+esc(r.player_id)+'">'+esc(r.name)+'</button>'}
function sheetView(g,rows){
 const full=!!state.sfull,sort=['points','jersey','starters'].includes(state.ssort)?state.ssort:'points';
 const tools='<div class="sheet-tools"><span>'+esc(t('Trier'))+' :</span>'+[['points','Points'],['jersey','Numéro'],['starters','Titulaires']].map(([k,l])=>'<button type="button" class="chip-btn'+(k===sort?' on':'')+'" data-ssort="'+k+'" aria-pressed="'+(k===sort)+'">'+esc(t(l))+'</button>').join('')+'<button type="button" class="chip-btn'+(full?' on':'')+'" data-sfull="1" aria-pressed="'+full+'">'+esc(t(full?'Vue compacte':'Toutes les colonnes'))+'</button></div>';
 const mm=(a,b)=>finite(a)&&finite(b)?a+'/'+b:'—',v=x=>x??'—';
 const head=['#','Joueur','MIN','PTS','REB','PD','ÉVAL',...(full?['2 PTS','3 PTS','LF','RO','RD','INT','CTR','FTE','BP','+/-']:[])];
 const tbl=c=>{const rs=sortSheet(rows.filter(r=>r.team_code===c),sort);return '<div class="table-wrap"><table class="sheet-table"><thead><tr>'+head.map(h=>'<th>'+esc(t(h))+'</th>').join('')+'</tr></thead><tbody>'+rs.map(r=>{const dnp=r.played===false;return '<tr'+(dnp?' class="dnp"':'')+'><td>'+esc(r.jersey??'')+'</td><td class="name">'+(r.starter?'<abbr title="'+esc(t('Titulaire'))+'">★</abbr> ':'')+qpBtn(r)+'</td>'+(dnp?'<td colspan="'+(head.length-2)+'">'+esc(t('N’est pas entré en jeu'))+'</td>':'<td>'+time(r.seconds_played)+'</td><td>'+v(r.points)+'</td><td>'+v(add(r.off_rebounds,r.def_rebounds))+'</td><td>'+v(r.assists)+'</td><td>'+v(r.efficiency)+'</td>'+(full?'<td>'+mm(r.fg2_made,r.fg2_attempted)+'</td><td>'+mm(r.fg3_made,r.fg3_attempted)+'</td><td>'+mm(r.ft_made,r.ft_attempted)+'</td><td>'+v(r.off_rebounds)+'</td><td>'+v(r.def_rebounds)+'</td><td>'+v(r.steals)+'</td><td>'+v(r.blocks)+'</td><td>'+v(r.fouls)+'</td><td>'+v(r.turnovers)+'</td><td>'+v(r.plus_minus)+'</td>':''))+'</tr>'}).join('')+'</tbody></table></div>'};
 return tools+[g.home_team,g.away_team].map(c=>'<section class="panel"><h2>'+crest(c,'xs')+' '+esc(c)+'</h2>'+tbl(c)+'</section>').join('')+'<p class="muted">'+esc(t('★ titulaire. Les joueurs non entrés ne comptent pas dans les moyennes.'))+'</p>';
}
function analysisView(g,m,rows,ps){
 const tr=m.trs.filter(r=>r.match_id===g.id),ts=tr.map(r=>({name:r.team_code,...stats([r])}));
 let out=ts.length===2?panel('Statistiques collectives',compare(ts[0],ts[1])):'';
 if(tr.length===2){
  const vol=(r,o)=>[[t('Tirs à 2 pts'),mmPct(r.fg2_made,r.fg2_attempted)],[t('Tirs à 3 pts'),mmPct(r.fg3_made,r.fg3_attempted)],[t('Lancers francs'),mmPct(r.ft_made,r.ft_attempted)],[t('Rebonds offensifs'),(r.off_rebounds??'—')+(safeRatio(r.off_rebounds,add(r.off_rebounds,o.def_rebounds))!=null?' ('+Math.round(100*safeRatio(r.off_rebounds,add(r.off_rebounds,o.def_rebounds)))+' %)':'')],[t('Passes décisives'),r.assists??'—'],[t('Balles perdues'),r.turnovers??'—']];
  const [h,a]=[tr.find(r=>r.team_code===g.home_team),tr.find(r=>r.team_code===g.away_team)];
  if(h&&a){const vh=vol(h,a),va=vol(a,h);out+=panel('Volumes du match','<div class="table-wrap"><table class="vol-table"><thead><tr><th></th><th>'+esc(g.home_team)+'</th><th>'+esc(g.away_team)+'</th></tr></thead><tbody>'+vh.map((x,i)=>'<tr><th scope="row">'+esc(x[0])+'</th><td dir="ltr">'+esc(x[1])+'</td><td dir="ltr">'+esc(va[i][1])+'</td></tr>').join('')+'</tbody></table></div><p class="muted">'+esc(t('Volume d’abord, pourcentage ensuite. Taux de rebond offensif : RO ÷ (RO + RD adverses).'))+'</p>')}
 }
 if(g.verified){
  const cards=[[g.home_team,g.home_score],[g.away_team,g.away_score]].map(([c,tot])=>{const b=benchPoints(rows.filter(r=>r.team_code===c),tot);return '<div class="kpi"><small>'+esc(c)+'</small><strong>'+(b?b.bench+' <span>pts</span>':'—')+'</strong><span>'+(b?esc(Math.round(1000*b.share)/10+' % '+t('du total')):esc(t('Indisponible : titulaires ou total non vérifiés')))+'</span></div>'}).join('');
  out+=panel('Points des remplaçants','<div class="home-leaders">'+cards+'</div><p class="muted">'+esc(t('Points des joueurs entrés sans être titulaires, sur tout le match. Ne mesure ni une rotation ni l’efficacité d’un cinq.'))+'</p>');
 }
 return out||panel('Analyse','<p class="muted">'+esc(t('Les statistiques d’équipe de ce match ne sont pas encore disponibles.'))+'</p>');
}
function mmPct(a,b){return finite(a)&&finite(b)?a+'/'+b+(b>0?' ('+Math.round(100*a/b)+' %)':''):'—'}
function leadersView(g,rows){
 const cat=LCATS.some(([k])=>k===state.lcat)?state.lcat:'pts',team=[g.home_team,g.away_team].includes(state.lteam)?state.lteam:'all';
 const lb=matchLeaders(rows,cat,team),unit=LCATS.find(([k])=>k===cat)[1];
 const chips='<div class="sheet-tools" role="group" aria-label="'+esc(t('Catégorie'))+'">'+LCATS.map(([k,l])=>'<button type="button" class="chip-btn'+(k===cat?' on':'')+'" data-lcat="'+k+'" aria-pressed="'+(k===cat)+'">'+esc(t(l))+'</button>').join('')+'</div>';
 const teams='<div class="sheet-tools" role="group" aria-label="'+esc(t('Équipe'))+'">'+[['all','Les deux clubs'],[g.home_team,g.home_team],[g.away_team,g.away_team]].map(([k,l])=>'<button type="button" class="chip-btn'+(k===team?' on':'')+'" data-lteam="'+esc(k)+'" aria-pressed="'+(k===team)+'">'+esc(t(l))+'</button>').join('')+'</div>';
 const top=lb.top.map(r=>'<div class="ld-top" style="--club:'+clubColor(r.team_code)+'">'+crest(r.team_code,'sm')+'<div>'+qpBtn(r)+'<small>'+esc(r.team_code)+(r.jersey!=null?' · n° '+esc(r.jersey):'')+(r.starter?' · '+esc(t('titulaire')):'')+' · '+time(r.seconds_played)+' min</small></div><strong dir="ltr">'+esc(r.value)+' <small>'+esc(t(unit))+'</small></strong></div>').join('');
 const rest=lb.rows.filter(r=>lb.top.length&&r.rank>1&&r.rank<=10).map(r=>'<li><span class="rk">'+r.rank+'</span>'+qpBtn(r)+' <small>'+esc(r.team_code)+'</small><b dir="ltr">'+esc(r.value)+'</b></li>').join('');
 const empty=!lb.rows.length?'<p class="muted">'+esc(t('Donnée absente de la feuille pour ce match.'))+'</p>':!lb.top.length?'<p class="muted">'+esc(t('Aucun joueur au-dessus de zéro : pas de leader dans cette catégorie.'))+'</p>':'';
 return chips+teams+panel(t('Leaders du match')+' · '+t(unit),empty+top+(rest?'<ol class="ld-list">'+rest+'</ol>':'')+'<p class="muted">'+esc(t('Ex æquo au même rang. Le MVP des fans est un vote distinct.'))+'</p>');
}
function quickPlayer(g,m,rows){
 const r=rows.find(x=>String(x.player_id)===String(state.qp));if(!r)return '';
 const season=r.linked?m.players.find(p=>p.key===r.key):null;
 const cols=[['MIN',x=>x.seconds_played!=null?time(x.seconds_played):'—',p=>p.seconds_played!=null?time(p.seconds_played):'—'],['PTS',x=>x.points,p=>fmt(p.points)],['REB',x=>add(x.off_rebounds,x.def_rebounds),p=>fmt(p.reb)],['RO',x=>x.off_rebounds,p=>fmt(p.off_rebounds)],['PD',x=>x.assists,p=>fmt(p.assists)],['ÉVAL',x=>x.efficiency,p=>fmt(p.efficiency)]];
 const tbl='<div class="table-wrap"><table class="qp-table"><thead><tr><th></th>'+cols.map(c=>'<th>'+esc(t(c[0]))+'</th>').join('')+'</tr></thead><tbody><tr><th scope="row">'+esc(t('Ce match'))+'</th>'+cols.map(c=>'<td>'+esc(c[1](r)??'—')+'</td>').join('')+'</tr>'+(season?'<tr><th scope="row">'+esc(t('Saison'))+'</th>'+cols.map(c=>'<td>'+esc(c[2](season)??'—')+'</td>').join('')+'</tr>':'')+'</tbody></table></div>';
 const note=season?esc(t('Saison')+' : '+season.games+' '+t(season.games>1?'matchs':'match')+', '+t('moyenne par match sur les matchs terminés.')):esc(t('Identité du joueur en cours de vérification : seule la ligne de ce match est affichée.'));
 return '<div class="qp-backdrop" data-qp-close="1"></div><section class="qp-sheet" role="dialog" aria-modal="true" aria-labelledby="qp-title"><div class="qp-head">'+crest(r.team_code,'sm')+'<div><h2 id="qp-title">'+esc(r.name)+'</h2><small>'+esc(r.team_code)+(r.jersey!=null?' · n° '+esc(r.jersey):'')+'</small></div><button type="button" class="secondary qp-close" data-qp-close="1" aria-label="'+esc(t('Fermer'))+'">✕</button></div><p class="qp-score" dir="ltr">'+esc(g.home_team)+' <b>'+esc(g.home_score)+'–'+esc(g.away_score)+'</b> '+esc(g.away_team)+' · J'+esc(g.round_no)+'</p>'+tbl+'<p class="muted">'+note+'</p>'+(season?'<div class="qp-actions"><button type="button" class="secondary" data-qp-full="'+esc(season.key)+'">'+esc(t('Journal des matchs'))+'</button><button type="button" data-qp-full="'+esc(season.key)+'">'+esc(t('Fiche complète'))+'</button></div>':'')+'</section>';
}
// « Comparer » depuis l'accueil : comparateur prérempli (équipes ou joueurs), lien partageable.
document.addEventListener('click',e=>{const c=e.target.closest('[data-compare]');if(!c||!data)return;const p=c.dataset.compare.split('|');
 if(p.length===2){tab='team';state.team=p[0];state.opponent=p[1]}else if(p[0]==='team'){tab='team';state.team=p[1];state.opponent=p[2]}else{tab='player';state.player=p[1];state.opponent=p[2];state.psec='compare';state.team=p[1].split(':')[0]}
 render();scrollTo(0,0)});
let qpReturn=null;
document.addEventListener('click',e=>{if(!data||tab!=='game')return;
 const v=e.target.closest('[data-gview]'),lc=e.target.closest('[data-lcat]'),lt=e.target.closest('[data-lteam]'),ss=e.target.closest('[data-ssort]'),sf=e.target.closest('[data-sfull]'),qo=e.target.closest('[data-qp]'),qc=e.target.closest('[data-qp-close]'),qf=e.target.closest('[data-qp-full]');
 if(v){state.gview=v.dataset.gview;state.qp='';render();return}
 if(lc){state.lcat=lc.dataset.lcat;render();return}
 if(lt){state.lteam=lt.dataset.lteam;render();return}
 if(ss){state.ssort=ss.dataset.ssort;render();return}
 if(sf){state.sfull=state.sfull?'':'1';render();return}
 if(qo){qpReturn={id:qo.dataset.qp,y:scrollY};state.qp=qo.dataset.qp;render();scrollTo(0,qpReturn.y);document.querySelector('.qp-close')?.focus();return}
 if(qc){closeQuickPlayer();return}
 if(qf){state.qp='';tab='player';state.psec='summary';state.player=qf.dataset.qpFull;render();scrollTo(0,0)}});
// Fermer la fiche rapide restaure la vue, le filtre, la position et le focus.
function closeQuickPlayer(){const back=qpReturn;state.qp='';render();if(back){scrollTo(0,back.y);document.querySelector('[data-qp="'+CSS.escape(back.id)+'"]')?.focus({preventScroll:true})}qpReturn=null}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.qp&&document.querySelector('.qp-sheet')){e.preventDefault();closeQuickPlayer()}});
function gameCharts(g){
 const q=(g.periods??[]).filter(p=>Array.isArray(p)&&finite(p[0],p[1]));
 if(q.length<2)return '';
 const lab=i=>i<4?'Q'+(i+1):'OT'+(i-3);
 // Écart par quart-temps (divergent)
 const diffs=q.map(p=>p[0]-p[1]),mx=Math.max(4,...diffs.map(Math.abs));
 const W=600,H=260,T=20,B=30,mid=T+(H-T-B)/2,half=(H-T-B)/2,bw=Math.min(46,(W-40)/q.length-14),cx=i=>30+(W-40)*(i+.5)/q.length;
 let a='<line x1="20" x2="'+(W-6)+'" y1="'+mid+'" y2="'+mid+'" stroke="var(--muted)"/><text x="22" y="'+(T+2)+'" class="lbl">▲ '+esc(g.home_team)+'</text><text x="22" y="'+(H-B-6)+'" class="lbl">▼ '+esc(g.away_team)+'</text>';
 diffs.forEach((d,i)=>{const h=half*Math.abs(d)/mx,y0=d>=0?mid-h:mid;a+='<g'+tip(lab(i)+' · '+g.home_team+' '+q[i][0]+' – '+q[i][1]+' '+g.away_team+' · écart '+(d>0?'+':'')+d)+'><rect x="'+(cx(i)-bw/2-6)+'" y="'+T+'" width="'+(bw+12)+'" height="'+(H-T-B)+'" fill="transparent"/><rect x="'+(cx(i)-bw/2)+'" y="'+y0+'" width="'+bw+'" height="'+Math.max(2,h)+'" rx="3" fill="'+(d>0?VZ.pos:d<0?VZ.neg:'var(--muted)')+'"/><text x="'+cx(i)+'" y="'+(d>=0?y0-5:y0+h+12)+'" text-anchor="middle" class="val">'+(d>0?'+':'')+d+'</text></g><text x="'+cx(i)+'" y="'+(H-6)+'" text-anchor="middle">'+lab(i)+'</text>'});
 // Évolution du score cumulé
 const cum=[[0,0]];q.forEach(p=>cum.push([cum.at(-1)[0]+p[0],cum.at(-1)[1]+p[1]]));
 const top=Math.max(...cum.flat()),W2=600,L2=40,R2=90,pw=W2-L2-R2,X=i=>L2+pw*i/q.length,Y=v=>T+(H-T-B)*(1-v/top);
 let b='';for(let i=0;i<=4;i++){const v=Math.round(top*i/4);b+='<line x1="'+L2+'" x2="'+(L2+pw)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="'+VZ.grid+'"/><text x="'+(L2-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>'}
 cum.forEach((_,i)=>{b+='<text x="'+X(i)+'" y="'+(H-6)+'" text-anchor="middle">'+(i?lab(i-1):'0')+'</text>'});
 [[0,VZ.blue,g.home_team],[1,VZ.orange,g.away_team]].forEach(([k,c,t])=>{b+='<path d="'+cum.map((p,i)=>(i?'L':'M')+X(i)+' '+Y(p[k])).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.5" stroke-linejoin="round"/>';cum.forEach((p,i)=>{if(i)b+='<circle cx="'+X(i)+'" cy="'+Y(p[k])+'" r="4" fill="'+c+'" stroke="#fff" stroke-width="2"/><circle cx="'+X(i)+'" cy="'+Y(p[k])+'" r="10" fill="transparent"'+tip(t+' · fin '+lab(i-1)+' : '+p[k]+' pts ('+(p[k]-p[1-k]>0?'+':'')+(p[k]-p[1-k])+')')+'/>'});const ya=Y(cum.at(-1)[0]),yb=Y(cum.at(-1)[1]),gap=Math.max(0,16-Math.abs(ya-yb))/2,up=ya<=yb?0:1,ly=Y(cum.at(-1)[k])+4+(k===up?-gap:gap);b+='<text x="'+(X(q.length)+10)+'" y="'+ly+'" class="lbl-on">'+esc(t)+' '+cum.at(-1)[k]+'</text>'});
 const leg='<p class="muted"><span class="key" style="background:'+VZ.blue+'"></span>'+esc(g.home_team)+' (domicile) · <span class="key" style="background:'+VZ.orange+'"></span>'+esc(g.away_team)+' (extérieur)</p>';
 return '<div class="two">'+panel('Écart par quart-temps','<svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Écart de points par quart-temps">'+a+'</svg><p class="muted">Bleu : quart-temps gagné par '+esc(g.home_team)+' ; rouge : par '+esc(g.away_team)+'.</p>')+panel('Évolution du score','<svg class="chart viz" viewBox="0 0 '+W2+' '+H+'" role="img" aria-label="Score cumulé à la fin de chaque quart-temps">'+b+'</svg>'+leg)+'</div>';
}

// ---- Player Hub : splits, game log, comparaison multi-joueurs ----
function gameCtx(r,m){const g=m.matchMap.get(r.match_id);if(!g)return null;const home=g.home_team===r.team_code,pf=home?g.home_score:g.away_score,pa=home?g.away_score:g.home_score;return {g,home,pf,pa,win:Number.isFinite(pf)&&Number.isFinite(pa)?pf>pa:null,opp:home?g.away_team:g.home_team}}
function playerSplits(p,m){
 const phases=new Map(data.rounds.map(r=>[r.season_code+':'+r.round_no,r.phase]));
 const rs=p.rs.slice().sort((a,b)=>m.matchMap.get(a.match_id).round_no-m.matchMap.get(b.match_id).round_no);
 const by=f=>rs.filter(r=>{const c=gameCtx(r,m);return c&&f(c,r)});
 const groups=[['Saison',rs],['Domicile',by(c=>c.home)],['Extérieur',by(c=>!c.home)],['Victoires',by(c=>c.win===true)],['Défaites',by(c=>c.win===false)],['vs Top 4',by(c=>topFour(m).includes(c.opp))],['vs autres équipes',by(c=>!topFour(m).includes(c.opp))],['Titulaire',rs.filter(r=>r.starter===true)],['Remplaçant',rs.filter(r=>r.starter===false)],['5 derniers matchs',rs.slice(-5)]];
 const ph=[...new Set(rs.map(r=>{const g=m.matchMap.get(r.match_id);return phases.get(g.season_code+':'+g.round_no)}).filter(Boolean))];
 if(ph.length>1)for(const x of ph.sort(comparePhases))groups.push(['Phase · '+phaseLabel(x),by(c=>phases.get(c.g.season_code+':'+c.g.round_no)===x)]);
 const base=stats(rs);
 const cell=(v,k,ref,n)=>{if(!Number.isFinite(v))return '<td>—</td>';const txt=esc(isPct(k)?fmt(v,1):k==='seconds_played'?time(v):fmt(v));if(k==='plus_minus')return '<td class="'+(v>0?'pos':v<0?'neg':'')+'">'+(v>0?'+':'')+txt+'</td>';if(k==='seconds_played'||n<3)return '<td>'+txt+'</td>';const d=Number.isFinite(ref)&&ref!==0?(v-ref)/Math.abs(ref):0,cls=Math.abs(d)>=.15?(d>0===(k!=='turnovers')?' class="up"':' class="down"'):'';return '<td'+cls+'>'+esc(isPct(k)?fmt(v,1):k==='seconds_played'?time(v):fmt(v))+'</td>'};
 const keys=['seconds_played','points','reb','assists','steals','turnovers','fg_pct','tp_pct','ft_pct','ts_pct','plus_minus'];
 const rows=groups.filter(([,g])=>g.length).map(([l,g],i)=>{const s={...stats(g),plus_minus:mean(g,'plus_minus')};const w=g.filter(r=>gameCtx(r,m)?.win===true).length,lo=g.filter(r=>gameCtx(r,m)?.win===false).length;return '<tr'+(i===0?' class="hl"':'')+'><td>'+esc(l)+'</td><td>'+g.length+'</td><td>'+w+'-'+lo+'</td>'+keys.map(k=>i===0?'<td>'+esc(k==='seconds_played'?time(s[k]):isPct(k)?fmt(s[k],1):fmt(s[k]))+'</td>':cell(s[k],k,base[k],g.length)).join('')+'</tr>'});
 return '<div class="table-wrap"><table class="splits"><thead><tr>'+['Split','MJ','V-D','MIN','PTS','REB','AST','STL','TOV','FG%','3P%','LF%','TS%','+/-'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div><p class="muted">Moyennes par match ; pourcentages sur tirs cumulés. <span class="up">Vert</span> / <span class="down">rouge</span> : écart d’au moins 15 % avec la moyenne de la saison (pertes : moins = vert ; minutes et +/- non colorés en écart). Non coloré sous 3 matchs. Petits échantillons : lire avec la colonne MJ.</p>';
}
function playerGameLog(p,m){
 const rs=p.rs.slice().sort((a,b)=>m.matchMap.get(b.match_id).round_no-m.matchMap.get(a.match_id).round_no);
 const keys=[['seconds_played','MIN'],['points','PTS'],['reb','REB'],['assists','AST'],['steals','STL'],['blocks','BLK'],['turnovers','TOV']];
 const val=(r,k)=>k==='reb'?add(r.off_rebounds,r.def_rebounds):r[k];
 const best=Object.fromEntries(keys.map(([k])=>[k,Math.max(...rs.map(r=>val(r,k)).filter(Number.isFinite))]));
 const sh=(m_,a)=>Number.isFinite(m_)&&Number.isFinite(a)?m_+'/'+a:'—';
 const rows=rs.map(r=>{const c=gameCtx(r,m);if(!c)return '';
  return '<tr><td>J'+c.g.round_no+'</td><td>'+esc(c.g.played_on??'—')+'</td><td>'+(c.home?'vs ':'@ ')+teamTag(c.opp)+'</td><td>'+(c.win==null?'—':'<span class="res '+(c.win?'w':'l')+'">'+(c.win?'V':'D')+'</span> '+c.pf+'–'+c.pa)+'</td>'+
  keys.map(([k])=>{const v=val(r,k);return '<td'+(k!=='turnovers'&&k!=='seconds_played'&&Number.isFinite(v)&&v===best[k]&&v>0&&rs.length>=3?' class="best" title="Meilleur match de la saison"':'')+'>'+esc(k==='seconds_played'?time(v):v??'—')+'</td>'}).join('')+
  '<td>'+sh(fgm(r),fga(r))+'</td><td>'+sh(r.fg3_made,r.fg3_attempted)+'</td><td>'+sh(r.ft_made,r.ft_attempted)+'</td><td class="'+((r.plus_minus??0)>0?'pos':(r.plus_minus??0)<0?'neg':'')+'">'+esc(r.plus_minus==null?'—':(r.plus_minus>0?'+':'')+r.plus_minus)+'</td><td>'+esc(r.efficiency??'—')+'</td></tr>'}).join('');
 return '<div class="table-wrap"><table class="gamelog"><thead><tr>'+['Journée','Date','Adversaire','Résultat','MIN','PTS','REB','AST','STL','BLK','TOV','FG','3P','LF','+/-','EFF'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted">Matchs joués avec box score vérifié, du plus récent au plus ancien. <span class="best-key">Encadré</span> : meilleur match de la saison pour la statistique. vs = domicile, @ = extérieur.</p>';
}
function playerCompare(list,m){
 const pool=m.players.map(p=>proPlayer(p,m)),ps=list.map(p=>pool.find(x=>x.key===p.key)).filter(Boolean);
 if(ps.length<2)return '';
 const rows=[['games','MJ',0,0],['minutes','MIN totales',0,0],['points','PTS',1],['reb','REB',1],['assists','AST',1],['steals','STL',1],['blocks','BLK',1],['turnovers','TOV',-1],['fg_pct','FG%',1],['tp_pct','3P%',1],['ft_pct','LF%',1],['ts_pct','TS%',1],['efg_pct','eFG%',1],['pts40','PTS /40',1],['usg_pct','USG%',0],['ast_pct','AST%',1],['trb_est_pct','REB%',1],['ast_tov','AST/TO',1,2],['onoff40','ON−OFF /40',1]];
 const colors=[VZ.blue,VZ.orange,'#6b7d1f'];
 const body=rows.map(([k,l,dir,d])=>{const vals=ps.map(p=>p[k]),fin=vals.filter(Number.isFinite),bestV=dir?(dir>0?Math.max(...fin):Math.min(...fin)):null;
  return '<tr><td>'+esc(l)+'</td>'+vals.map(v=>'<td'+(dir&&fin.length>1&&v===bestV?' class="best"':'')+'>'+esc(Number.isFinite(v)?(isPct(k)?fmt(v,1):fmt(v,d??1)):'—')+'</td>').join('')+'</tr>'}).join('');
 return '<div class="table-wrap"><table class="cmp"><thead><tr><th>Indicateur</th>'+ps.map((p,i)=>'<th><span class="key" style="background:'+colors[i]+'"></span>'+esc(p.name)+' · '+esc(p.team)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div><p class="muted">Moyennes par match sauf mention. Encadré : meilleure valeur (TOV : la plus basse ; MJ, minutes et USG% non classés : ce sont des volumes). Indicateurs avancés estimés à partir des box scores ; voir le Lexique.</p>';
}

// ---- Team Hub : ADN, évolution, splits, game log ----
const dnaSpecs=[['pace','Rythme (Pace /40)',0,'Rapide','Lent'],['ortg','Attaque (ORtg)',1,'Efficace','Peu efficace'],['drtg','Défense (DRtg)',-1,'Solide','Perméable'],['efg_pct','Tir (eFG%)',1,'Adroite','Maladroite'],['tov_pct','Protection du ballon (TOV%)',-1,'Soigneuse','Perd des ballons'],['orb_pct','Rebond offensif (OREB%)',1,'Agressive','Repli'],['drb_pct','Rebond défensif (DREB%)',1,'Ferme','Concède'],['ft_rate_pct','Accès aux LF (FTA/FGA)',1,'Provoque','Rare'],['three_rate_pct','Volume à 3 pts (3PAr)',0,'Extérieur','Intérieur'],['ast_fgm_pct','Paniers assistés (AST/FGM)',1,'Beaucoup assistés','Peu assistés']];
function teamDNA(t,m){
 const all=m.teams.map(x=>({team:x.team,...advancedTeam(x.rs,m)})),me=all.find(x=>x.team===t.team);
 if(!me||all.length<2)return '<p class="muted">Au moins deux équipes nécessaires.</p>';
 const rows=dnaSpecs.map(([k,l,dir,hiL,loL])=>{
  const vals=all.map(x=>x[k]).filter(Number.isFinite),v=me[k];
  if(!Number.isFinite(v)||vals.length<2)return '<div class="pct-row"><span>'+esc(l)+'</span><div class="pct-track"></div><strong>—</strong><small>indisponible</small></div>';
  const sorted=vals.slice().sort((a,b)=>(dir||1)*(b-a)),rank=sorted.findIndex(x=>x===v)+1,pos=100*(vals.filter(x=>(dir||1)*x<(dir||1)*v).length)/(vals.length-1);
  const tag=dir===0?(pos>=50?hiL:loL):(pos>=67?hiL:pos<=33?loL:'Dans la moyenne');
  return '<div class="pct-row"'+tip(l+' : '+display(v,k)+' · '+rank+'e sur '+vals.length+' équipes')+'><span>'+esc(l)+'</span><div class="pct-track"><i style="width:'+Math.max(3,pos)+'%"></i></div><strong>'+rank+'<sup>e</sup>/'+vals.length+'</strong><small>'+esc(display(v,k))+' · '+esc(tag)+'</small></div>';
 }).join('');
 return '<div class="percentiles dna">'+rows+'</div><p class="muted">Barre = position parmi les équipes de la saison et de la phase choisies (à droite = meilleur ; pour le rythme et le volume à 3 pts, à droite = plus élevé, sans jugement de valeur ; peu de paniers assistés ne prouve pas un jeu d’isolation). Indicateurs estimés sur les lignes d’équipe disponibles ; voir le Lexique.</p>';
}
function teamGames(t,m){
 return t.rs.map(r=>{const g=m.matchMap.get(r.match_id);if(!g)return null;const home=g.home_team===t.team,pf=home?g.home_score:g.away_score,pa=home?g.away_score:g.home_score;return {r,g,home,pf,pa,win:pf>pa,opp:home?g.away_team:g.home_team,adv:advancedTeam([r],m)}}).filter(Boolean).sort((a,b)=>a.g.round_no-b.g.round_no);
}
function teamNetChart(gs){
 const pts=gs.filter(x=>Number.isFinite(x.adv.netrtg));if(pts.length<2)return '<p class="muted">Au moins deux matchs avec ratings nécessaires.</p>';
 const roll=pts.map((_,i)=>{const w=pts.slice(Math.max(0,i-2),i+1).map(x=>x.adv.netrtg);return w.reduce((a,b)=>a+b,0)/w.length});
 const vals=pts.map(x=>x.adv.netrtg),mx=Math.ceil(Math.max(10,...vals.map(Math.abs))*1.1/10)*10;
 const W=1000,H=300,L=46,R=30,T=16,B=34,pw=W-L-R,ph=H-T-B,bw=Math.min(36,pw/pts.length*.6),x=i=>L+pw*(i+.5)/pts.length,y=v=>T+ph*(mx-v)/(2*mx);
 let s='';for(const v of [-mx,-mx/2,0,mx/2,mx]){const vv=Math.round(v);s+='<line x1="'+L+'" x2="'+(L+pw)+'" y1="'+y(vv)+'" y2="'+y(vv)+'" stroke="'+(vv===0?'var(--muted)':VZ.grid)+'"/><text x="'+(L-8)+'" y="'+(y(vv)+4)+'" text-anchor="end">'+(vv>0?'+':'')+vv+'</text>'}
 pts.forEach((p,i)=>{const v=p.adv.netrtg,y0=Math.min(y(0),y(v)),h=Math.max(2,Math.abs(y(v)-y(0)));s+='<g'+tip('J'+p.g.round_no+' '+(p.home?'vs ':'@ ')+p.opp+' · '+(p.win?'V ':'D ')+p.pf+'–'+p.pa+' · Net '+(v>0?'+':'')+fmt(v)+' · moyenne 3 matchs '+(roll[i]>0?'+':'')+fmt(roll[i]))+'><rect x="'+(x(i)-pw/pts.length/2)+'" y="'+T+'" width="'+pw/pts.length+'" height="'+ph+'" fill="transparent"/><rect x="'+(x(i)-bw/2)+'" y="'+y0+'" width="'+bw+'" height="'+h+'" rx="3" fill="'+(v>=0?VZ.pos:VZ.neg)+'" opacity=".55"/></g><text x="'+x(i)+'" y="'+(H-12)+'" text-anchor="middle">J'+p.g.round_no+'</text>'});
 s+='<path d="'+roll.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ')+'" fill="none" stroke="#111" stroke-width="2.5" stroke-linejoin="round" pointer-events="none"/>';
 roll.forEach((v,i)=>{s+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.5" fill="#111" pointer-events="none"/>'});
 s+='<text class="lbl-on" x="'+(x(roll.length-1)+8)+'" y="'+(y(roll.at(-1))-8)+'" text-anchor="end">'+(roll.at(-1)>0?'+':'')+fmt(roll.at(-1))+'</text>';
 return '<div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Net Rating par match et moyenne glissante">'+s+'</svg></div><p class="muted"><span class="key" style="background:'+VZ.pos+'"></span>Net Rating du match (bleu positif, <span class="key" style="background:'+VZ.neg+'"></span>rouge négatif) · <span class="key" style="background:#111"></span>moyenne glissante sur 3 matchs. Survole une barre pour le détail.</p>';
}
function teamSplits(t,m,gs){
 const phases=new Map(data.rounds.map(r=>[r.season_code+':'+r.round_no,r.phase]));
 const grp=[['Saison',gs],['Domicile',gs.filter(x=>x.home)],['Extérieur',gs.filter(x=>!x.home)],['Victoires',gs.filter(x=>x.win)],['Défaites',gs.filter(x=>!x.win)],['vs Top 4',gs.filter(x=>topFour(m).includes(x.opp))],['vs autres équipes',gs.filter(x=>!topFour(m).includes(x.opp))],['5 derniers matchs',gs.slice(-5)]];
 const ph=[...new Set(gs.map(x=>phases.get(x.g.season_code+':'+x.g.round_no)).filter(Boolean))];if(ph.length>1)for(const p of ph.sort(comparePhases))grp.push(['Phase · '+phaseLabel(p),gs.filter(x=>phases.get(x.g.season_code+':'+x.g.round_no)===p)]);
 const rows=grp.filter(([,g])=>g.length).map(([l,g],i)=>{const a=advancedTeam(g.map(x=>x.r),m),w=g.filter(x=>x.win).length,pf=g.reduce((s,x)=>s+x.pf,0)/g.length,pa=g.reduce((s,x)=>s+x.pa,0)/g.length;
  return '<tr'+(i===0?' class="hl"':'')+'><td>'+esc(l)+'</td><td>'+g.length+'</td><td>'+w+'-'+(g.length-w)+'</td><td>'+fmt(pf)+'</td><td>'+fmt(pa)+'</td><td class="'+(pf-pa>=0?'pos':'neg')+'">'+(pf-pa>0?'+':'')+fmt(pf-pa)+'</td>'+['ortg','drtg','netrtg','pace','efg_pct','tov_pct','orb_pct','ft_rate_pct'].map(k=>'<td'+(k==='netrtg'&&Number.isFinite(a[k])?' class="'+(a[k]>=0?'pos':'neg')+'"':'')+'>'+esc(fmt(a[k]))+'</td>').join('')+'</tr>'});
 return '<div class="table-wrap"><table class="splits"><thead><tr>'+['Split','MJ','V-D','PF','PA','Diff','ORtg','DRtg','Net','Pace','eFG%','TOV%','OREB%','FTr'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div><p class="muted">Points par match ; ratings pour 100 possessions estimées. Petits échantillons : lire avec la colonne MJ.</p>';
}
function teamGameLog(gs){
 const rows=gs.slice().reverse().map(x=>'<tr><td>J'+x.g.round_no+'</td><td>'+esc(x.g.played_on??'—')+'</td><td>'+(x.home?'vs ':'@ ')+teamTag(x.opp)+'</td><td><span class="res '+(x.win?'w':'l')+'">'+(x.win?'V':'D')+'</span> '+x.pf+'–'+x.pa+'</td>'+['ortg','drtg','netrtg','pace','efg_pct','tov_pct','orb_pct','ft_rate_pct'].map(k=>'<td'+(k==='netrtg'&&Number.isFinite(x.adv[k])?' class="'+(x.adv[k]>=0?'pos':'neg')+'"':'')+'>'+esc(fmt(x.adv[k]))+'</td>').join('')+'<td>'+esc(x.r.points??'—')+'</td><td>'+esc(add(x.r.off_rebounds,x.r.def_rebounds)??'—')+'</td><td>'+esc(x.r.assists??'—')+'</td><td>'+esc(x.r.turnovers??'—')+'</td><td>'+(x.g.verified?'✓':'<span class="muted" title="Box score individuel non vérifié">—</span>')+'</td></tr>').join('');
 return '<div class="table-wrap"><table class="gamelog"><thead><tr>'+['Journée','Date','Adversaire','Résultat','ORtg','DRtg','Net','Pace','eFG%','TOV%','OREB%','FTr','PTS','REB','AST','TOV','Joueurs vérifiés'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
// ---- Comparaisons vs Top 4 du classement ----
// Places qualificatives pour les play-offs de Pro A : les 6 premiers de la phase régulière.
const PLAYOFF_SPOTS=6;
function topFour(m){return m.top4??=standings(m).slice(0,4).map(r=>r.team)}
const t4Specs=[['ortg','Attaque · ORtg',1],['drtg','Défense · DRtg',-1],['netrtg','Net Rating',1],['pace','Rythme · Pace /40',0],['efg_pct','Tir · eFG%',1],['tov_pct','Pertes · TOV%',-1],['orb_pct','Rebond off. · OREB%',1],['drb_pct','Rebond déf. · DREB%',1],['ft_rate_pct','Lancers · FTA/FGA',1],['three_rate_pct','Volume 3 pts · 3PA/FGA',0],['ast_fgm_pct','Passes · AST/FGM',1]];
const signed=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v):'—';
function teamTop4(t,m,gs){
 const top=topFour(m);if(top.length<4)return '<p class="muted">Au moins 4 équipes classées sont nécessaires pour définir un Top 4.</p>';
 const inTop=top.includes(t.team),ref=top.filter(c=>c!==t.team);
 const all=new Map(m.teams.map(x=>[x.team,advancedTeam(x.rs,m)])),me=all.get(t.team);
 if(!me)return '<p class="muted">Aucune ligne équipe disponible.</p>';
 const avg=k=>ciMean(ref.map(c=>all.get(c)?.[k]));
 const vs=gs.filter(x=>top.includes(x.opp)),rest=gs.filter(x=>!top.includes(x.opp));
 const rec=xs=>xs.filter(x=>x.win).length+'-'+xs.filter(x=>!x.win).length;
 const diff=xs=>xs.length?ciMean(xs.map(x=>x.pf-x.pa)):null,net=xs=>xs.length?advancedTeam(xs.map(x=>x.r),m).netrtg:null;
 const intro='<p class="muted">Top 4 du classement pour la saison et la phase choisies : '+top.map((c,i)=>'<strong'+(c===t.team?' class="t4-me"':'')+'>'+(i+1)+'. '+esc(c)+'</strong>').join(' · ')+(inTop?'. '+esc(t.team)+' en fait partie : référence = les 3 autres équipes du Top 4.':'.')+'</p>';
 const k=kpis([['Bilan vs Top 4',rec(vs)],['Écart moyen vs Top 4',signed(diff(vs))],['Net Rtg vs Top 4',signed(net(vs))],['Bilan vs autres',rec(rest)],['Écart moyen vs autres',signed(diff(rest))],['Net Rtg vs autres',signed(net(rest))]]);
 const strip=t4Specs.map(([key,l,dir])=>{
  const pts=[...all].map(([c,a])=>[c,a[key]]).filter(([,v])=>Number.isFinite(v)),v=me[key],ra=avg(key);
  if(!Number.isFinite(v)||pts.length<2)return '<div class="t4-row"><span>'+esc(l)+'</span><div class="t4-track"></div><strong>—</strong><small>—</small></div>';
  const vals=pts.map(([,x])=>x),lo=Math.min(...vals),hi=Math.max(...vals),pad=(hi-lo)*.06||1,x=u=>{const r=100*(u-lo+pad)/(hi-lo+2*pad);return dir===-1?100-r:r};
  const gap=Number.isFinite(ra)?v-ra:null,cls=dir===0||!Number.isFinite(gap)||Math.abs(gap)<.05?'':(dir*gap>0?'pos':'neg');
  const dots=pts.filter(([c])=>c!==t.team).map(([c,u])=>'<i class="'+(ref.includes(c)?'top':'')+'" style="left:'+x(u)+'%"'+tip(c+(ref.includes(c)?' (Top 4)':'')+' · '+l+' '+display(u,key))+'></i>').join('');
  return '<div class="t4-row"><span>'+esc(l)+'</span><div class="t4-track">'+dots+(Number.isFinite(ra)?'<i class="avg" style="left:'+x(ra)+'%"'+tip('Moyenne Top 4 · '+display(ra,key))+'></i>':'')+'<i class="me" style="left:'+x(v)+'%"'+tip(t.team+' · '+display(v,key))+'></i></div><strong>'+esc(display(v,key))+'</strong><small class="'+cls+'">'+esc(signed(gap))+'</small></div>';
 }).join('');
 const legend='<p class="muted"><span class="key" style="background:'+VZ.blue+'"></span>'+esc(t.team)+' · <span class="key" style="background:'+VZ.orange+'"></span>équipes du Top 4 · <span class="key" style="background:#111"></span>moyenne Top 4 · <span class="key" style="background:'+VZ.ctx+'"></span>autres équipes. À droite = meilleur (rythme et volume à 3 pts : à droite = plus élevé, sans jugement). Colonne de droite : écart à la moyenne Top 4, <span class="pos">vert</span> si favorable.</p>';
 const tbl='<div class="table-wrap"><table class="stats"><thead><tr><th>Indicateur</th><th>'+esc(t.team)+'</th><th>Moy. Top 4</th><th>Écart</th>'+ref.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+t4Specs.map(([key,l,dir])=>{const v=me[key],ra=avg(key),g=Number.isFinite(v)&&Number.isFinite(ra)?v-ra:null;return '<tr><td>'+esc(l)+'</td><td><strong>'+esc(display(v,key))+'</strong></td><td>'+esc(display(ra,key))+'</td><td class="'+(dir===0||!Number.isFinite(g)||Math.abs(g)<.05?'':dir*g>0?'pos':'neg')+'">'+esc(signed(g))+'</td>'+ref.map(c=>'<td>'+esc(display(all.get(c)?.[key],key))+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div>';
 const games=vs.length?teamGameLog(vs):'<p class="muted">Aucun match contre le Top 4 pour ces filtres.</p>';
 return intro+k+'<h3 class="t4-h">Profil comparé au Top 4</h3><div class="t4-strip">'+strip+'</div>'+legend+tbl+'<h3 class="t4-h">Matchs contre le Top 4</h3>'+games+'<h3 class="t4-h">Effectif face au Top 4</h3>'+rosterTop4(t,m,top)+'<p class="muted">Indicateurs de saison (ratings pour 100 possessions estimées) ; moyenne Top 4 = moyenne simple des équipes de référence. Le Top 4 suit le classement actuel des filtres, pas le classement au moment de chaque match. Échantillons courts : lire avec les bilans.</p>';
}
function rosterTop4(t,m,top){
 const split=p=>{const a=[],b=[];for(const r of p.rs){const o=gameCtx(r,m)?.opp;if(o)(top.includes(o)?a:b).push(r)}return {p,a,b,sa:a.length?{...stats(a),pm:mean(a,'plus_minus')}:null,sb:b.length?stats(b):null}};
 const rows=m.players.filter(p=>p.team===t.team).map(split).filter(x=>x.sa).sort((x,y)=>(y.sa.points??0)-(x.sa.points??0));
 if(!rows.length)return '<p class="muted">Aucun box score individuel vérifié contre le Top 4.</p>';
 const delta=(x,y,ok)=>{const d=Number.isFinite(x)&&Number.isFinite(y)?x-y:null;return '<td class="'+(ok&&Number.isFinite(d)&&Math.abs(d)>=.05?(d>0?'pos':'neg'):'')+'">'+esc(signed(d))+'</td>'};
 return '<div class="table-wrap"><table class="stats"><thead><tr>'+['Joueur','MJ T4 / autres','MIN T4','PTS T4','PTS autres','Δ PTS','TS% T4','TS% autres','Δ TS%','+/- T4'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(({p,a,b,sa,sb})=>{const ok=a.length>=2&&b.length>=2;return '<tr><td>'+esc(p.name+(p.linked?'':' *'))+'</td><td>'+a.length+' / '+b.length+'</td><td>'+esc(time(sa.seconds_played))+'</td><td><strong>'+esc(fmt(sa.points))+'</strong></td><td>'+esc(fmt(sb?.points))+'</td>'+delta(sa.points,sb?.points,ok)+'<td>'+esc(display(sa.ts_pct,'ts_pct'))+'</td><td>'+esc(display(sb?.ts_pct,'ts_pct'))+'</td>'+delta(sa.ts_pct,sb?.ts_pct,ok)+'<td class="'+((sa.pm??0)>0?'pos':(sa.pm??0)<0?'neg':'')+'">'+esc(signed(sa.pm))+'</td></tr>'}).join('')+'</tbody></table></div><p class="muted">Moyennes par match sur box scores vérifiés. Écarts colorés seulement avec au moins 2 matchs de chaque côté. * identité non rapprochée.</p>';
}
// ---- Modèles serveur (/api/models) : chargés à la demande, mis en cache pour la session ----
let auth='';const modelCache=new Map();
// Niveau d'accès : 'public' (sans mot de passe, si le serveur l'autorise) ou 'pro'. publicOpen = espace public disponible.
let access='',publicOpen=false,account=null;const PRO_TABS=new Set(['scout','coach','collective']);
// Modules de la formule Performance : verrouillés pour un compte « Essentiel » ou « Recruteur ».
const PERF_TABS=new Set(['coach']);
const lockedTab=k=>(access==='public'&&PRO_TABS.has(k))||(access==='club'&&!account?.perf&&PERF_TABS.has(k));
function loadModel(kind,params){const key=kind+'|'+new URLSearchParams(params);let c=modelCache.get(key);if(c)return c;c={status:'loading'};modelCache.set(key,c);
 fetch('/api/models?'+new URLSearchParams({kind,...params}),{headers:auth?{Authorization:auth}:{},cache:auth?'no-store':'default'}).then(async r=>{const j=await r.json().catch(()=>null);if(!r.ok||!j)throw Error(j?.error||'Erreur serveur ('+r.status+')');c.status='ok';c.data=j}).catch(e=>{c.status='error';c.error=e.message}).finally(()=>{if(data&&modelCache.get(key)===c)render()});return c}
function teamClusterPanel(team){
 const title='Profils de jeu · ACP et clusters',c=loadModel('team-dna',{season:state.season,phase:state.phase});
 if(c.status==='loading')return panel(title,'<p class="muted">Calcul en cours…</p>');
 if(c.status==='error')return unavailable(title,'Le calcul n’a pas abouti : '+c.error+'. Aucun résultat n’est affiché.',['/api/models?kind=team-dna']);
 const d=c.data;if(d.status!=='ok')return panel(title,'<div class="state-empty"><strong>Données insuffisantes</strong><p>'+esc(d.reason||'')+'</p><p class="muted">Couverture : '+d.coverage.matches+' matchs, '+d.coverage.observations+' observations équipe-match, '+d.coverage.excluded+' exclues.</p></div>');
 const ev=d.pca.explained_variance,lab=Object.fromEntries(d.features.map(f=>[f.key,f.label])),pctf=v=>Math.round(v*100)+' %';
 const axis=i=>Object.entries(d.pca.loadings).sort((a,b)=>Math.abs(b[1][i])-Math.abs(a[1][i])).slice(0,2).map(([k,w])=>(w[i]>0?'+':'−')+' '+lab[k]).join(', ');
 const q=d.kmeans.quality,warn=q==='faible'?'<div class="state-empty"><strong>Séparation faible (silhouette '+fmt(d.kmeans.silhouette,2)+')</strong><p>Les matchs ne se regroupent pas nettement : les clusters résument des tendances, pas des styles de jeu stables.</p></div>':'';
 const cn=d.kmeans.clusters.map(c=>c.name??('Cluster '+(c.id+1)));
 const obs=d.observations,mine=obs.filter(o=>o.team_code===team),others=obs.filter(o=>o.team_code!==team),tm=d.teams.find(t=>t.team_code===team);
 const all=[...obs.map(o=>[o.pc1,o.pc2]),...d.teams.map(t=>[t.pc1,t.pc2])],ext=j=>Math.max(1,...all.map(p=>Math.abs(p[j])))*1.1;
 const W=1000,H=420,L=50,R=20,T=16,B=44,pw=W-L-R,ph=H-T-B,ex=ext(0),ey=ext(1),x=v=>L+pw*(v+ex)/(2*ex),y=v=>T+ph*(ey-v)/(2*ey);
 let s='<line x1="'+L+'" x2="'+(L+pw)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="var(--muted)"/><line x1="'+x(0)+'" x2="'+x(0)+'" y1="'+T+'" y2="'+(T+ph)+'" stroke="var(--muted)"/>';
 s+='<text x="'+(L+pw)+'" y="'+(H-12)+'" text-anchor="end">PC1 ('+pctf(ev[0])+') : '+esc(axis(0))+' →</text><text x="'+(L+4)+'" y="'+(T+12)+'">↑ PC2 ('+pctf(ev[1])+') : '+esc(axis(1))+'</text>';
 const dot=(o,col,r,op)=>'<circle cx="'+x(o.pc1)+'" cy="'+y(o.pc2)+'" r="'+r+'" fill="'+col+'" opacity="'+op+'"'+tip(o.team_code+' '+(o.opponent?'vs '+o.opponent+' · J'+o.round_no+' · ':'')+'cluster '+(o.cluster_id+1)+' · '+(cn[o.cluster_id]??''))+'/>';
 s+=others.map(o=>dot(o,VZ.ctx,5,.55)).join('')+mine.map(o=>dot(o,VZ.blue,6.5,.9)).join('');
 for(const t of d.teams){const me=t.team_code===team;s+='<g'+tip(t.team_code+' · profil moyen sur '+t.n_games+' matchs')+'><circle cx="'+x(t.pc1)+'" cy="'+y(t.pc2)+'" r="'+(me?9:6)+'" fill="none" stroke="'+(me?'#111':'#8a94a3')+'" stroke-width="'+(me?3:1.5)+'"/></g><text class="'+(me?'lbl-on':'lbl')+'" x="'+(x(t.pc1)+11)+'" y="'+(y(t.pc2)+4)+'">'+esc(t.team_code)+'</text>'}
 const chart='<div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Carte des matchs sur les deux premières composantes">'+s+'</svg></div><p class="muted"><span class="key" style="background:'+VZ.blue+'"></span>matchs de '+esc(team)+' · <span class="key" style="background:'+VZ.ctx+'"></span>autres matchs · cercles = profil moyen de chaque équipe.</p>';
 const share=tm?d.kmeans.clusters.map(cl=>[cl,tm.cluster_share[cl.id]??0]):[];
 const clusters='<div class="table-wrap"><table class="stats"><thead><tr><th>Cluster</th><th>Tendance (écart à la moyenne)</th><th>Matchs</th><th>'+esc(team)+'</th></tr></thead><tbody>'+share.map(([cl,v])=>'<tr><td>'+(cl.id+1)+' · <strong>'+esc(cn[cl.id])+'</strong></td><td>'+esc(cl.label)+'</td><td>'+cl.size+'</td><td>'+pctf(v)+'</td></tr>').join('')+'</tbody></table></div>';
 const load='<div class="table-wrap"><table class="stats"><thead><tr><th>Indicateur</th><th>PC1</th><th>PC2</th></tr></thead><tbody>'+d.features.map(f=>'<tr><td>'+esc(f.label)+'</td>'+[0,1].map(i=>'<td>'+fmt(d.pca.loadings[f.key][i],2)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const cand=d.kmeans.candidates.map(c=>'k='+c.k+' : '+fmt(c.silhouette,2)).join(' · ');
 const meta='<p class="muted">Grain : '+esc(d.grain)+' · '+d.coverage.observations+' observations, '+d.coverage.teams+' équipes, '+d.coverage.excluded+' exclues · variance expliquée PC1+PC2 : '+pctf(ev[0]+ev[1])+' · k = '+d.kmeans.k+' retenu par silhouette ('+cand+') · données jusqu’au '+esc(d.data_cutoff||'—')+' · '+esc(d.model_version)+'</p><ul class="sw">'+d.limits.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>';
 return panel(title,warn+chart+'<div class="two dna-tables"><div><h3>Clusters de matchs</h3>'+clusters+'</div><div><h3>Poids des indicateurs</h3>'+load+'</div></div>'+meta);
}

// ---- Profils joueurs : ACP et clusters (/api/models?kind=player-dna) ----
const CL=['#0a1530','#e8203a','#d98a00','#2a9d8f','#7b4ea3','#5c6672'];
function playerClusterPanel(p){
 const title='Profils joueurs · ACP et clusters',c=loadModel('player-dna',{season:state.season,phase:state.phase,min_minutes:state.pdnaMin,...(state.pdnaK?{k:state.pdnaK}:{})});
 const thr='<div class="pd-filters">'+field('pdnaMin','Seuil de minutes (saison)',[opt('60','60 min'),opt('100','100 min'),opt('150','150 min'),opt('200','200 min'),opt('300','300 min')])+field('pdnaK','Nombre de clusters',[opt('','Auto (silhouette)'),opt('3'),opt('4'),opt('5'),opt('6')])+'</div>';
 if(c.status==='loading')return panel(title,thr+'<p class="muted">Calcul en cours…</p>');
 if(c.status==='error')return unavailable(title,'Le calcul n’a pas abouti : '+c.error+'. Aucun résultat n’est affiché.',['/api/models?kind=player-dna']);
 const d=c.data;if(d.status!=='ok')return panel(title,thr+'<div class="state-empty"><strong>Données insuffisantes</strong><p>'+esc(d.reason||'')+'</p><p class="muted">Couverture : '+d.coverage.verified_matches+' matchs validés, '+d.coverage.players+' joueurs, '+d.coverage.observations+' au-dessus du seuil.</p></div>');
 const ev=d.pca.explained_variance,lab=Object.fromEntries(d.features.map(f=>[f.key,f.label])),pctf=v=>Math.round(v*100)+' %',col=id=>CL[id%CL.length];
 const axis=i=>Object.entries(d.pca.loadings).sort((a,b)=>Math.abs(b[1][i])-Math.abs(a[1][i])).slice(0,2).map(([k,w])=>(w[i]>0?'+':'−')+' '+lab[k]).join(', ');
 const warn=d.kmeans.quality==='faible'?'<div class="state-empty"><strong>Séparation faible (silhouette '+fmt(d.kmeans.silhouette,2)+')</strong><p>Les profils se chevauchent : les clusters résument des tendances statistiques, pas des rôles tranchés.</p></div>':'';
 const cn=d.kmeans.clusters.map(c=>c.name??('Cluster '+(c.id+1)));
 const me=d.players.find(x=>x.key===p.key),near=new Set((me?.similar??[]).map(s=>s.key));
 const head=me?'<p class="pd-head"><span class="key" style="background:'+col(me.cluster_id)+'"></span><strong>'+esc(p.name)+'</strong> · <strong>'+esc(cn[me.cluster_id])+'</strong> (cluster '+(me.cluster_id+1)+' : '+esc(d.kmeans.clusters[me.cluster_id].label)+') · '+fmt(me.minutes,0)+' min sur '+me.games+' matchs</p>'
  :'<div class="notice">'+esc(p.name)+' n’est pas dans l’analyse : '+fmt((p.seconds_played??0)*p.games/60,0)+' minutes sur box scores validés, seuil '+d.min_minutes+' min. La carte montre les autres joueurs.</div>';
 const ps=d.players,ext=j=>Math.max(1,...ps.map(o=>Math.abs(j?o.pc2:o.pc1)))*1.1;
 const W=1000,H=440,L=50,R=20,T=16,B=44,pw=W-L-R,ph=H-T-B,ex=ext(0),ey=ext(1),x=v=>L+pw*(v+ex)/(2*ex),y=v=>T+ph*(ey-v)/(2*ey);
 let s='<line x1="'+L+'" x2="'+(L+pw)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="var(--muted)"/><line x1="'+x(0)+'" x2="'+x(0)+'" y1="'+T+'" y2="'+(T+ph)+'" stroke="var(--muted)"/>';
 s+='<text x="'+(L+pw)+'" y="'+(H-12)+'" text-anchor="end">PC1 ('+pctf(ev[0])+') : '+esc(axis(0))+' →</text><text x="'+(L+4)+'" y="'+(T+12)+'">↑ PC2 ('+pctf(ev[1])+') : '+esc(axis(1))+'</text>';
 const label=o=>o.name+' · '+o.team_code+' · '+cn[o.cluster_id]+' · '+fmt(o.minutes,0)+' min';
 const order=o=>(o.key===p.key?3:near.has(o.key)?2:o.team_code===p.team?1:0);
 for(const o of ps.slice().sort((a,b)=>order(a)-order(b))){const k=order(o);
  s+='<circle cx="'+x(o.pc1)+'" cy="'+y(o.pc2)+'" r="'+(k===3?8:k===2?6.5:5.5)+'" fill="'+col(o.cluster_id)+'" opacity="'+(k?.95:.55)+'"'+(k===3?' stroke="#111" stroke-width="3"':k===1?' stroke="#111" stroke-width="1"':'')+tip(label(o))+'/>';
  if(k>=2)s+='<text class="'+(k===3?'lbl-on':'lbl')+'" x="'+(x(o.pc1)+11)+'" y="'+(y(o.pc2)+4)+'">'+esc(k===3?o.name:o.name.split(' ').slice(-1)[0])+'</text>'}
 const chart='<div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Carte des joueurs sur les deux premières composantes">'+s+'</svg></div><p class="pd-legend">'+cn.map((n,i)=>'<span><span class="key" style="background:'+col(i)+'"></span>'+esc(n)+'</span>').join('')+'</p><p class="muted">Couleur = cluster · cercle noir épais = joueur choisi · contour fin = coéquipiers ('+esc(p.team)+') · noms = 5 profils les plus proches.</p>';
 const prof=me?'<div class="table-wrap"><table class="stats"><thead><tr><th>Indicateur</th><th>'+esc(p.name)+'</th><th>Moy. joueurs retenus</th><th>Écart (z)</th></tr></thead><tbody>'+d.features.map(f=>{const z=me.z[f.key];return '<tr><td>'+esc(f.label)+'</td><td><strong>'+fmt(me.x[f.key])+'</strong></td><td>'+fmt(d.standardization.mean[f.key])+'</td><td class="'+(Math.abs(z)>=1?(z>0?'pos':'neg'):'')+'">'+(z>0?'+':'')+fmt(z,2)+'</td></tr>'}).join('')+'</tbody></table></div><p class="muted">Couleur sur l’écart seulement à partir de 1 écart-type ; vert = plus élevé, sans jugement de valeur (un TOV% élevé n’est pas un atout).</p>':'';
 const sim=me?'<div class="table-wrap"><table class="stats"><thead><tr><th>Joueur</th><th>Club</th><th>Profil</th><th>Distance</th></tr></thead><tbody>'+me.similar.map(o=>'<tr><td>'+esc(o.name)+'</td><td>'+esc(o.team_code)+'</td><td><span class="key" style="background:'+col(o.cluster_id)+'"></span>'+esc(cn[o.cluster_id])+'</td><td>'+fmt(o.distance,2)+'</td></tr>').join('')+'</tbody></table></div><p class="muted">Distance euclidienne sur les '+d.features.length+' indicateurs standardisés (0 = profil identique). Ressemblance de profil statistique, pas de niveau.</p>':'';
 const clusters='<div class="table-wrap"><table class="stats pd-cl"><thead><tr><th>Cluster</th><th>Tendance (écart à la moyenne)</th><th>Joueurs</th><th>Exemples (plus de minutes)</th></tr></thead><tbody>'+d.kmeans.clusters.map(cl=>'<tr><td><span class="key" style="background:'+col(cl.id)+'"></span>'+(cl.id+1)+' · <strong>'+esc(cn[cl.id])+'</strong></td><td>'+esc(cl.label)+'</td><td>'+cl.size+'</td><td>'+esc(ps.filter(o=>o.cluster_id===cl.id).sort((a,b)=>b.minutes-a.minutes).slice(0,3).map(o=>o.name+' ('+o.team_code+')').join(', '))+'</td></tr>').join('')+'</tbody></table></div>';
 const load='<div class="table-wrap"><table class="stats"><thead><tr><th>Indicateur</th><th>PC1</th><th>PC2</th></tr></thead><tbody>'+d.features.map(f=>'<tr><td>'+esc(f.label)+'</td>'+[0,1].map(i=>'<td>'+fmt(d.pca.loadings[f.key][i],2)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const cand=d.kmeans.candidates.map(c=>'k='+c.k+' : '+fmt(c.silhouette,2)).join(' · ');
 const meta='<p class="muted">Grain : '+esc(d.grain)+' · '+d.coverage.observations+' joueurs retenus sur '+d.coverage.players+' ('+d.coverage.below_threshold+' sous '+d.min_minutes+' min), '+d.coverage.teams+' équipes, '+d.coverage.verified_matches+' matchs validés · variance expliquée PC1+PC2 : '+pctf(ev[0]+ev[1])+' · k = '+d.kmeans.k+(d.kmeans.k_mode==='imposé'?' imposé':' retenu par silhouette')+' (silhouette '+cand+') · données jusqu’au '+esc(d.data_cutoff||'—')+' · '+esc(d.model_version)+'</p><ul class="sw">'+d.limits.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>';
 return panel(title,thr+warn+head+chart+(me?'<div class="two dna-tables"><div><h3>Profil standardisé</h3>'+prof+'</div><div><h3>Profils les plus proches</h3>'+sim+'</div></div>':'')+'<div class="two dna-tables"><div><h3>Clusters de joueurs</h3>'+clusters+'</div><div><h3>Poids des indicateurs</h3>'+load+'</div></div>'+meta);
}

// ---- Scouting adversaire / Match Center ----
function scoutTeam(code,m){const t=m.teams.find(x=>x.team===code);return t?proTeam(t,m):null}
function scoutRecord(code,m){const gs=m.matches.filter(g=>(g.home_team===code||g.away_team===code)&&Number.isFinite(g.home_score)&&Number.isFinite(g.away_score)).sort((a,b)=>a.round_no-b.round_no);const res=gs.map(g=>{const h=g.home_team===code;return (h?g.home_score-g.away_score:g.away_score-g.home_score)>0});const w=res.filter(Boolean).length;return {gp:gs.length,w,l:gs.length-w,form:res.slice(-5)}}
function scoutScreen(m,us,them){
 const A=scoutTeam(us,m),B=scoutTeam(them,m);
 if(!A||!B)return panel('Scouting','<p class="muted">Données d’équipe insuffisantes pour ce duel.</p>');
 const lg=proTeam({key:'LG',team:'Ligue',name:'Ligue',rs:m.trs},m),ra=scoutRecord(us,m),rb=scoutRecord(them,m);
 const form=f=>'<span class="form">'+f.map(w=>'<i class="'+(w?'w':'l')+'">'+(w?'V':'D')+'</i>').join('')+'</span>';
 const side=(t,r)=>'<div class="mu-side">'+crest(t.team,'xl')+'<div><h2>'+esc(t.team)+'</h2><p class="muted">'+r.w+'-'+r.l+' · Net '+(t.netrtg>0?'+':'')+esc(fmt(t.netrtg))+'</p>'+form(r.form)+'</div></div>';
 // Confrontations
 const h2h=m.matches.filter(g=>[g.home_team,g.away_team].includes(us)&&[g.home_team,g.away_team].includes(them)).sort((a,b)=>a.round_no-b.round_no);
 const h2hHtml=h2h.length?h2h.map(g=>{const home=g.home_team===us,pf=home?g.home_score:g.away_score,pa=home?g.away_score:g.home_score;return '<div class="h2h"><span>J'+g.round_no+' · '+esc(g.played_on??'')+'</span><span>'+(home?'vs ':'@ ')+esc(them)+'</span><span class="res '+(pf>pa?'w':'l')+'">'+(pf>pa?'V':'D')+'</span><strong>'+pf+'–'+pa+'</strong></div>'}).join(''):'<p class="muted">Aucune confrontation cette saison avec ces filtres.</p>';
 // Duel des facteurs : notre attaque vs leur défense, et inversement
 const ff=[['efg','eFG%',1],['tov','Pertes /100 poss.',-1],['orb','Rebond offensif %',1],['ftm','LF réussis / tir',1]];
 const edge=(off,def,lgv,dir)=>{if(!finite(off,def,lgv))return ['—',''];const d=dir*((off-lgv)+(def-lgv));return Math.abs(d)<1?['Équilibré','']:d>0?['Avantage','pos']:['Désavantage','neg']};
 const duel=(o,d,label)=>'<div class="table-wrap"><table class="cmp"><thead><tr><th>'+esc(label)+'</th><th>'+esc(o.team)+' (attaque)</th><th>'+esc(d.team)+' (concède)</th><th>Ligue</th><th>Lecture</th></tr></thead><tbody>'+ff.map(([k,l,dir])=>{const [txt,cls]=edge(o.own[k],d.opp[k],lg.own[k],dir);return '<tr><td>'+esc(l)+'</td><td>'+esc(fmt(o.own[k]))+'</td><td>'+esc(fmt(d.opp[k]))+'</td><td>'+esc(fmt(lg.own[k]))+'</td><td class="'+cls+'">'+txt+(cls?' '+esc(o.team):'')+'</td></tr>'}).join('')+'</tbody></table></div>';
 // Forces / faiblesses de l'adversaire
 const all=m.teams.map(t=>({team:t.team,...advancedTeam(t.rs,m)}));
 const ranks=dnaSpecs.filter(s=>s[2]!==0).map(([k,l,dir])=>{const vals=all.map(x=>x[k]).filter(Number.isFinite),v=all.find(x=>x.team===them)?.[k];if(!Number.isFinite(v)||vals.length<2)return null;return {l,k,v,rank:vals.filter(x=>dir*x>dir*v).length+1,n:vals.length}}).filter(Boolean).sort((a,b)=>a.rank-b.rank);
 const li=x=>'<li><strong>'+esc(x.l)+'</strong> · '+x.rank+'<sup>e</sup>/'+x.n+' ('+esc(display(x.v,x.k))+')</li>';
 const sw='<div class="two"><div><h3 class="viz-title">Forces</h3><ul class="sw">'+ranks.slice(0,3).map(li).join('')+'</ul></div><div><h3 class="viz-title">Faiblesses</h3><ul class="sw">'+ranks.slice(-3).reverse().map(li).join('')+'</ul></div></div>';
 // Joueurs à surveiller
 const pool=m.players.map(p=>proPlayer(p,m)),theirs=pool.filter(p=>p.team===them&&p.games>=Math.min(3,Math.max(1,...pool.filter(x=>x.team===them).map(x=>x.games))));
 const watch=theirs.slice().sort((a,b)=>(b.points??0)-(a.points??0)).slice(0,6);
 const watchHtml=watch.length?'<div class="table-wrap"><table class="cmp watch"><thead><tr>'+['Joueur','MJ','MIN','PTS','TS%','USG%','REB','AST','TOV','3P% (3PA)','Profils'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+watch.map(p=>'<tr><td>'+esc(p.name)+(p.linked?'':' *')+'</td><td>'+p.games+'</td><td>'+time(p.seconds_played)+'</td><td>'+fmt(p.points)+'</td><td>'+fmt(p.ts_pct)+'</td><td>'+fmt(p.usg_pct)+'</td><td>'+fmt(p.reb)+'</td><td>'+fmt(p.assists)+'</td><td>'+fmt(p.turnovers)+'</td><td>'+fmt(p.tp_pct)+' ('+fmt(p.tpa)+')</td><td>'+esc(proRoles(p,pool).join(' · ')||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">Aucun box score vérifié pour cette équipe.</p>';
 // Objectifs proposés : nos valeurs dans nos victoires
 const ours=m.teams.find(t=>t.team===us),wins=ours.rs.filter(r=>{const g=m.matchMap.get(r.match_id);return g&&(g.home_team===us?g.home_score>g.away_score:g.away_score>g.home_score)});
 const W=wins.length?proTeam({...ours,rs:wins},m):null;
 const kpi=[['efg','Notre eFG%',1,'own'],['tov','Nos pertes /100 poss.',-1,'own'],['orb','Notre rebond offensif %',1,'own'],['efg','eFG% adverse',-1,'opp'],['orb','Rebond offensif adverse %',-1,'opp']];
 const plan=W?'<div class="table-wrap"><table class="cmp"><thead><tr><th>KPI</th><th>Notre saison</th><th>Dans nos victoires ('+wins.length+')</th><th>'+esc(them)+' (saison)</th><th class="proposed">Objectif proposé</th></tr></thead><tbody>'+kpi.map(([k,l,dir,side])=>{const s=A[side][k],w=W[side][k],o=side==='own'?B.opp[k]:B.own[k];return '<tr><td>'+esc(l)+'</td><td>'+esc(fmt(s))+'</td><td>'+esc(fmt(w))+'</td><td>'+esc(fmt(o))+' <small class="muted">'+(side==='own'?'concède':'produit')+'</small></td><td class="proposed">'+(Number.isFinite(w)?(dir>0?'≥ ':'≤ ')+esc(fmt(w)):'—')+'</td></tr>'}).join('')+'</tbody></table></div><p class="muted"><strong>Historique</strong> : colonnes 2 à 4, valeurs mesurées. <strong>Objectif proposé</strong> : notre niveau moyen dans nos victoires de la saison, règle simple à valider par le staff ; ce n’est pas une prédiction.</p>':'<p class="muted">Pas encore de victoire : aucun objectif dérivé.</p>';
 return '<div class="matchup panel">'+side(A,ra)+'<div class="mu-vs">VS</div>'+side(B,rb)+'<button class="secondary print-btn" data-print="1">Imprimer le plan de match</button></div>'+predictionPanel(us,them)+
  '<div class="two">'+panel('Confrontations de la saison',h2hHtml)+panel('Forces et faiblesses · '+them,sw+'<p class="muted">Rang parmi les équipes sur les dimensions de l’ADN (hors indicateurs de style).</p>')+'</div>'+
  panel('Duel des Four Factors',duel(A,B,'Quand '+us+' attaque')+duel(B,A,'Quand '+them+' attaque')+'<p class="muted">Lecture : compare l’attaque d’une équipe à ce que l’adversaire concède, chacun par rapport à la moyenne de la ligue. Indication descriptive, pas une prédiction.</p>')+
  panel('Joueurs à surveiller · '+them,watchHtml+'<p class="muted">Top 6 aux points par match (box scores vérifiés). * identité non rapprochée.</p>')+
  panel('Plan de match · KPI',plan);
}

// ---- Probabilité avant match (/api/models?kind=prediction) ----
// Une probabilité de match n'est jamais certaine : au-delà de 99 % (ou sous 1 %), on affiche « > 99 % » (« < 1 % »).
const probTxt=v=>!Number.isFinite(v)?'—':v>=.995?'> 99 %':v<.005?'< 1 %':Math.round(v*100)+' %';
const pctTxt=v=>Number.isFinite(v)?Math.round(v*100)+' %':'—';
function modelState(c,title){if(c.status==='loading')return panel(title,'<p class="muted">Calcul en cours…</p>');if(c.status==='error')return unavailable(title,'Le calcul n’a pas abouti : '+c.error+'. Aucune probabilité n’est affichée.',['/api/models?kind=prediction']);if(c.data.status!=='ok')return panel(title,'<div class="state-empty"><strong>Données insuffisantes</strong><p>'+esc(c.data.reason||'')+'</p></div>');return null}
const MODEL_NAMES={elo:'Elo',net:'Net Rating',logistic:'Logistique L2'};
function predictionPanel(us,them){
 const title='Probabilité avant match · hypothèse',h=loadModel('prediction',{season:state.season,home:us,away:them}),a=loadModel('prediction',{season:state.season,home:them,away:us});
 const wait=modelState(h,title)||modelState(a,title);if(wait)return wait;
 const ph=h.data.prediction,pa=a.data.prediction;if(!ph||!pa)return panel(title,'<p class="muted">'+esc(h.data.prediction_error||a.data.prediction_error||'Prédiction indisponible pour ce duel.')+'</p>');
 const bar=(label,p)=>{const w=Math.round(p*100);return '<div class="prob"'+tip(label+' · '+us+' '+probTxt(p)+' / '+them+' '+probTxt(1-p))+'><span class="prob-l">'+esc(label)+'</span><div class="prob-track"><i style="width:'+w+'%"></i></div><strong>'+probTxt(p)+'</strong></div>'};
 const v=h.data.validation.models;
 const pm=h.data.primary_model;const rows=[pm,...['net','logistic','elo'].filter(k=>k!==pm)].map(k=>'<tr'+(k===pm?' class="hl"':'')+'><td>'+MODEL_NAMES[k]+(k===pm?' · principal':'')+'</td><td>'+probTxt(ph.by_model[k])+'</td><td>'+probTxt(1-pa.by_model[k])+'</td><td>'+(v[k]?v[k].correct+'/'+v[k].n:'—')+'</td><td>'+(v[k]?fmt(v[k].brier,3):'—')+'</td></tr>').join('');
 return panel(title,'<div class="prob-kpis">'+bar(us+' à domicile',ph.probability_home)+bar(us+' à l’extérieur',1-pa.probability_home)+'</div>'+
  '<div class="table-wrap"><table class="stats"><thead><tr><th>Modèle</th><th>'+esc(us)+' à domicile</th><th>'+esc(us)+' à l’extérieur</th><th>Validation (bons pronostics)</th><th>Brier</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
  '<p class="muted">Probabilité que '+esc(us)+' gagne, selon le modèle principal ('+MODEL_NAMES[pm]+', retenu car meilleur Brier en validation), si le match se jouait après le '+esc(ph.data_cutoff)+' (entraînement sur '+ph.n_train+' matchs, '+esc(h.data.model_version)+'). Matchs déjà joués : '+esc(us)+' '+ph.games_before[us]+', '+esc(them)+' '+ph.games_before[them]+'. Validation walk-forward du modèle principal : '+v[pm].correct+'/'+v[pm].n+' bons pronostics, Brier '+fmt(v[pm].brier,3)+'. Indicatif : ne remplace pas l’analyse du staff.</p>'+(h.data.limits[0]?.startsWith('Modèle principal')?'<div class="state-empty"><strong>À lire avec prudence</strong><p>'+esc(h.data.limits[0])+'</p></div>':''));
}
function predictionValidationPanel(){
 const title='Probabilité avant match · validation',c=loadModel('prediction',{season:state.season}),wait=modelState(c,title);if(wait)return wait;
 const d=c.data,v=d.validation.models;
 const pm=d.primary_model;const rows=['net','logistic','elo'].filter(k=>v[k]).map(k=>'<tr'+(k===pm?' class="hl"':'')+'><td>'+MODEL_NAMES[k]+(k===pm?' · principal':'')+'</td><td>'+v[k].correct+'/'+v[k].n+' ('+pctTxt(v[k].accuracy)+')</td><td>'+fmt(v[k].brier,3)+'</td><td>'+fmt(v[k].log_loss,3)+'</td></tr>').join('');
 const cal=(v[pm]?.calibration||[]).filter(b=>b.n).map(b=>'<tr><td>'+Math.round(b.from*100)+'–'+Math.round(Math.min(b.to,1)*100)+' %</td><td>'+b.n+'</td><td>'+pctTxt(b.mean_predicted)+'</td><td>'+pctTxt(b.observed_rate)+'</td></tr>').join('');
 const f=d.validation.folds;
 return panel(title,'<div class="two dna-tables"><div><h3>Comparaison des modèles</h3><div class="table-wrap"><table class="stats"><thead><tr><th>Modèle</th><th>Bons pronostics</th><th>Brier</th><th>Log loss</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>'+
  '<div><h3>Calibration · '+MODEL_NAMES[pm]+'</h3><div class="table-wrap"><table class="stats"><thead><tr><th>Probabilité prédite</th><th>Matchs</th><th>Moyenne prédite</th><th>Victoires observées</th></tr></thead><tbody>'+cal+'</tbody></table></div></div></div>'+
  '<p class="muted">'+esc(d.validation.scheme)+' : '+f.length+' journées testées'+(f.length?' (J'+f[0].round_no+' à J'+f.at(-1).round_no+')':'')+', chaque journée prédite avec les seuls matchs joués avant elle. Brier et log loss : plus bas = mieux (0,25 et 0,693 = pile ou face). '+esc(d.model_version)+' · données jusqu’au '+esc(d.data_cutoff||'—')+'.</p><ul class="sw">'+d.limits.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>');
}

// ---- Facteurs de victoire (/api/models?kind=win-factors) ----
const pp=v=>Number.isFinite(v)?(v>=0?'+':'−')+fmt(Math.abs(v*100),1)+' pts':'—';
const ivp=i=>i?fmt(i.low*100,1)+' '+t('à')+' '+fmt(i.high*100,1):'—';
const WF_SIDE={attaque:'Attaque',défense:'Défense'},WF_FEAT={efg:'Adresse (eFG%)',tov:'Pertes de balle (TOV%)',orb:'Rebond offensif (OREB%)',ftr:'Lancers francs (FTA/FGA)'};
function wfForest(models,keys){
 const rows=[];for(const k of keys){const m=models[k];for(const c of m.coefficients)rows.push({m:k,c})}
 const ext=Math.max(1,...rows.map(r=>Math.max(Math.abs(r.c.std_interval?.low??r.c.std),Math.abs(r.c.std_interval?.high??r.c.std))))*1.08;
 const W=1000,rh=28,L=230,R=70,H=rows.length*rh+34,pw=W-L-R,x=v=>L+pw*(v+ext)/(2*ext);
 let s='<line x1="'+x(0)+'" x2="'+x(0)+'" y1="0" y2="'+(H-24)+'" stroke="var(--muted)"/>';
 const step=ext>6?2:1;for(let v=-Math.floor(ext/step)*step;v<=ext;v+=step)s+='<text x="'+x(v)+'" y="'+(H-6)+'" text-anchor="middle">'+(v>0?'+':v<0?'−':'')+Math.abs(v)+'</text>';
 rows.forEach((r,i)=>{const y0=4+i*rh,c=r.c,col=c.robust?(c.std>=0?VZ.pos:VZ.neg):VZ.ctx,iv=c.std_interval;const first=i===0||rows[i-1].m!==r.m;
  if(first&&i)s+='<line x1="0" x2="'+W+'" y1="'+(y0-2)+'" y2="'+(y0-2)+'" stroke="var(--chart-grid)"/>';
  s+='<g'+tip(models[r.m].label+' · '+c.label+' : '+fmt(c.std,2)+' (90 % : '+(iv?fmt(iv.low,2)+' '+t('à')+' '+fmt(iv.high,2):'—')+') · VIF '+fmt(c.vif,1)+(c.robust?'':' · intervalle qui contient 0'))+'><rect x="0" y="'+y0+'" width="'+W+'" height="'+rh+'" fill="transparent"/>'+
   '<text x="'+(L-12)+'" y="'+(y0+18)+'" text-anchor="end" class="lbl">'+(first?'<tspan class="lbl-on">'+(r.m==='four'?'FF':'FF+KPI')+'</tspan> · ':'')+esc(c.label.replace('Écart ',''))+'</text>'+
   (iv?'<line x1="'+x(iv.low)+'" x2="'+x(iv.high)+'" y1="'+(y0+14)+'" y2="'+(y0+14)+'" stroke="'+col+'" stroke-width="3" stroke-linecap="round"/>':'')+
   '<circle cx="'+x(c.std)+'" cy="'+(y0+14)+'" r="6" fill="'+col+'"/><text x="'+(W-R+8)+'" y="'+(y0+18)+'" class="val">'+(c.std>=0?'+':'−')+fmt(Math.abs(c.std),1)+'</text></g>'});
 return '<div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Effet de chaque écart sur la probabilité de gagner, avec intervalle à 90 %">'+s+'</svg></div>';
}
function winFactorsPanel(team){
 const title='Facteurs de victoire · modèle',c=loadModel('win-factors',{season:state.season,phase:state.phase});
 if(c.status==='loading')return panel(title,'<p class="muted">Calcul en cours (validation croisée et ré-échantillonnage)…</p>');
 if(c.status==='error')return unavailable(title,'Le calcul n’a pas abouti : '+c.error+'. Aucun résultat n’est affiché.',['/api/models?kind=win-factors']);
 const d=c.data;if(d.status!=='ok')return panel(title,'<div class="state-empty"><strong>Données insuffisantes</strong><p>'+esc(d.reason||'')+'</p></div>');
 const M=d.models,t=d.teams.find(x=>x.team_code===team),pm=d.primary_model;
 let head='';
 if(t){const b=t.levers.find(l=>l.key===t.best_lever),g=t.gaps[0];
  head='<div class="wf-lead"><p class="eyebrow">'+esc(team)+' · '+t.wins+' victoires sur '+t.n_games+' matchs</p>'+
   '<p class="wf-big">Ton plus gros levier : <strong>'+esc(b.action)+' par match</strong> = <strong>'+pp(b.gain)+'</strong> de chances de gagner</p>'+
   '<p class="muted">Intervalle à 90 % : '+ivp(b.gain_interval)+' pts · soit ≈ '+fmt(b.extra_wins,1)+' victoire(s) de plus sur ses '+t.n_games+' matchs · dans un match à 50/50 : '+pp(b.close_game_gain)+'.</p>'+
   (g?'<p>Plus gros retard sur le top 25 % de la ligue : <strong>'+esc(WF_FEAT[g.feature])+' en '+g.side+'</strong> ('+fmt(g.current,1)+' % contre '+fmt(g.target,1)+' %), soit ≈ '+fmt(g.units_per_game,1)+' '+({efg:'panier(s) à 2 pts',tov:'perte(s) de balle',orb:'rebond(s)',ftr:'lancer(s) franc(s)'})[g.feature]+' par match ; le combler vaudrait '+pp(g.gain)+' ('+ivp(g.gain_interval)+').</p>':'<p>Déjà au niveau du top 25 % de la ligue sur les quatre facteurs, en attaque comme en défense.</p>')+'</div>';
  const lv=[...t.levers].sort((a,b)=>b.gain-a.gain).map(l=>'<tr'+(l.key===t.best_lever?' class="hl"':'')+'><td>'+esc(l.action)+'</td><td>'+WF_SIDE[l.side]+'</td><td>'+esc(WF_FEAT[l.feature])+'</td><td><strong>'+pp(l.gain)+'</strong></td><td>'+ivp(l.gain_interval)+'</td><td>'+(l.extra_wins>=0?'+':'−')+fmt(Math.abs(l.extra_wins),1)+'</td><td>'+pp(l.close_game_gain)+'</td></tr>').join('');
  head+='<h3>Leviers de '+esc(team)+' (Four Factors, par match)</h3><div class="table-wrap"><table class="stats"><thead><tr><th>Action par match</th><th>Côté</th><th>Facteur</th><th>Chances de gagner</th><th>Intervalle 90 %</th><th>Victoires en plus</th><th>Match à 50/50</th></tr></thead><tbody>'+lv+'</tbody></table></div>';
 }else head='<p class="muted">'+esc(team)+' n’a aucun match exploitable dans ce périmètre.</p>';
 const fr3=v=>fmt(v,3),mrow=k=>{const m=M[k],v=m.cv;return '<tr'+(k===pm?' class="hl"':'')+'><td>'+esc(m.label)+(k===pm?' · principal':'')+'</td><td>'+(m.coefficients?.length??0)+'</td><td>'+fr3(v.log_loss)+' ± '+fr3(v.log_loss_sd)+'</td><td>'+fr3(v.brier)+'</td><td>'+pctTxt(v.accuracy)+'</td></tr>'};
 const g=d.advanced_gain;
 const valid='<div class="table-wrap"><table class="stats"><thead><tr><th>Modèle</th><th>Variables</th><th>Log loss (± écart-type plis)</th><th>Brier</th><th>Bien classés</th></tr></thead><tbody>'+['base','four','advanced'].map(mrow).join('')+'</tbody></table></div><p class="muted">Gain des KPIs avancés sur les mêmes plis : '+fr3(g.mean)+' ± '+fr3(g.se)+' de log loss (meilleurs sur '+g.better_folds+'/'+g.folds+' plis). λ retenu : '+M.four.lambda+' (Four Factors), '+M.advanced.lambda+' (avec KPIs). '+esc(d.primary_criterion)+'.</p>';
 const tsv=d.vif.find(v=>v.key==='ts'),vifOf=Object.fromEntries(d.vif.map(v=>[v.key,v.vif])),inModel=new Set([...M.four.coefficients,...M.advanced.coefficients].map(x=>x.key)),excl=Object.fromEntries(d.excluded_kpis.map(e=>[e.key,e]));
 const duel=d.duels.map(x=>'<tr><td>'+esc(x.label)+(x.direction<0?' <span class="muted">(plus bas)</span>':x.direction===0?' <span class="muted">(plus haut)</span>':'')+'</td><td><strong>'+pctTxt(x.win_rate)+'</strong></td><td>'+(x.interval?Math.round(x.interval.low*100)+'–'+Math.round(x.interval.high*100)+' %':'—')+'</td><td>'+x.n+'</td><td>'+(vifOf[x.key]!=null?fmt(vifOf[x.key],1):'—')+'</td><td>'+(inModel.has(x.key)?(M.four.coefficients.some(c=>c.key===x.key)?'Four Factors':'KPI avancé'):excl[x.key]?'Écarté':'Descriptif')+'</td></tr>').join('');
 const kpi='<div class="table-wrap"><table class="stats"><thead><tr><th>Indicateur : l’équipe qui fait mieux…</th><th>…gagne</th><th>90 %</th><th>Matchs</th><th>VIF</th><th>Rôle</th></tr></thead><tbody>'+duel+'</tbody></table></div>'+
  '<p class="muted">VIF : redondance d’un écart avec les autres variables du modèle avancé (1 = aucune, au-delà de 5 = forte). Pour TS%, VIF qu’il aurait s’il était ajouté'+(tsv?' (l’eFG% passerait alors à '+fmt(tsv.efg_vif_with_ts,1)+')':'')+'.</p><ul class="sw">'+d.excluded_kpis.map(e=>'<li><strong>'+esc(e.label)+' écarté :</strong> '+esc(e.reason)+'</li>').join('')+'</ul>';
 const forest='<h3>Ce qui fait gagner en Pro A · effet d’un écart-type d’écart dans le match</h3>'+wfForest(M,['four','advanced'])+'<p class="muted">Coefficients de la logistique standardisée (logit). Points colorés : intervalle à 90 % qui ne contient pas 0 ; gris : effet incertain. FF = Four Factors seuls ; FF+KPI = avec les KPIs avancés. TOV% négatif = moins de pertes que l’adversaire, plus de victoires.</p>';
 const meta='<p class="muted">Grain : '+esc(d.grain)+' · '+d.coverage.games+' matchs ('+d.coverage.home_wins+' victoires à domicile), '+d.coverage.excluded+' exclus · '+esc(d.method.validation)+' · '+esc(d.method.uncertainty)+' · données jusqu’au '+esc(d.data_cutoff||'—')+' · '+esc(d.model_version)+'</p><ul class="sw">'+d.limits.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>';
 return panel(title,head+forest+'<div class="two dna-tables"><div><h3>Validation croisée</h3>'+valid+'</div><div><h3>KPIs avancés : duels et redondance</h3>'+kpi+'</div></div>'+meta);
}

// ---- Coaching Intelligence ----
function pearson(xs,ys){const p=xs.map((x,i)=>[x,ys[i]]).filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)),n=p.length;if(n<3)return {r:null,n};const mx=p.reduce((s,[x])=>s+x,0)/n,my=p.reduce((s,[,y])=>s+y,0)/n;let sxy=0,sx=0,sy=0;for(const [x,y] of p){sxy+=(x-mx)*(y-my);sx+=(x-mx)**2;sy+=(y-my)**2}return {r:sx>0&&sy>0?sxy/Math.sqrt(sx*sy):null,n}}
function coachDrivers(m,team){
 const games=m.trs.map(t=>{const o=m.trs.find(x=>x.match_id===t.match_id&&x.team_code!==t.team_code),g=m.matchMap.get(t.match_id);if(!o||!g)return null;const a=proTeam({key:t.team_code,team:t.team_code,name:t.team_code,rs:[t]},m);const margin=(g.home_team===t.team_code?1:-1)*(g.home_score-g.away_score);return {team:t.team_code,margin,a}}).filter(Boolean);
 const specs=[['efg','Écart eFG% (nous − eux)',x=>calc((a,b)=>a-b,x.a.own.efg,x.a.opp.efg)],['tov','Écart pertes /100 (eux − nous)',x=>calc((a,b)=>b-a,x.a.own.tov,x.a.opp.tov)],['orb','Écart rebond offensif %',x=>calc((a,b)=>a-b,x.a.own.orb,x.a.opp.orb)],['ftm','Écart LF réussis / tir',x=>calc((a,b)=>a-b,x.a.own.ftm,x.a.opp.ftm)],['pace','Rythme du match',x=>x.a.pace],['ast','Passes /100 poss.',x=>x.a.ast100]];
 const block=(rows,label)=>{const res=specs.map(([k,l,f])=>({l,...pearson(rows.map(f),rows.map(x=>x.margin))}));
  const W=1000,rh=34,L=300,R=90,H=res.length*rh+30,pw=W-L-R,x=v=>L+pw*(v+1)/2;
  let s='<line x1="'+x(0)+'" x2="'+x(0)+'" y1="0" y2="'+(H-24)+'" stroke="var(--muted)"/>';[-1,-.5,0,.5,1].forEach(v=>{s+='<text x="'+x(v)+'" y="'+(H-6)+'" text-anchor="middle">'+(v>0?'+':'')+String(v).replace('.',',')+'</text>'});
  res.forEach((d,i)=>{const y0=6+i*rh;s+='<g'+tip(d.l+' · r = '+(d.r==null?'—':fmt(d.r,2))+' · n = '+d.n+' matchs')+'><rect x="0" y="'+y0+'" width="'+W+'" height="'+rh+'" fill="transparent"/><text x="'+(L-12)+'" y="'+(y0+21)+'" text-anchor="end" class="lbl">'+esc(d.l)+'</text>'+(d.r==null?'<text x="'+x(0)+'" y="'+(y0+21)+'" class="lbl" text-anchor="middle">n insuffisant</text>':'<rect x="'+Math.min(x(0),x(d.r))+'" y="'+(y0+8)+'" width="'+Math.max(2,Math.abs(x(d.r)-x(0)))+'" height="'+(rh-16)+'" rx="3" fill="'+(d.r>=0?VZ.pos:VZ.neg)+'"/><text x="'+(Math.max(x(0),x(d.r))+8)+'" y="'+(y0+21)+'" class="val">'+fmt(d.r,2)+'</text>')+'</g>'});
  return '<h3 class="viz-title">'+esc(label)+' · '+rows.length+' matchs</h3><div class="viz-wrap"><svg class="chart viz" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Corrélation avec l’écart final">'+s+'</svg></div>'};
 const mine=games.filter(x=>x.team===team);
 return block(games,'Toute la ligue')+(mine.length>=3?block(mine,team):'<p class="muted">'+esc(team)+' : moins de 3 matchs, corrélation non calculée.</p>')+'<p class="muted">Coefficient de corrélation (r, de −1 à +1) entre chaque écart et l’écart final du match. Association descriptive sur les matchs filtrés : ce n’est ni une cause ni une prédiction ; avec peu de matchs, r est très instable.</p>';
}
function coachDependency(m,team){
 const t=m.teams.find(x=>x.team===team);if(!t)return '<p class="muted">Pas encore de chiffres à afficher ici.</p>';
 const ps=m.players.filter(p=>p.team===team).map(p=>({p,adv:advancedPlayer(p.rs,m)})).filter(x=>Number.isFinite(x.adv.pts_share_pct)).sort((a,b)=>b.adv.pts_share_pct-a.adv.pts_share_pct);
 if(!ps.length)return '<p class="muted">Aucun box score vérifié.</p>';
 const top=ps[0].p,cn=ciConcentration(m,team).filter(x=>Number.isFinite(x.hhi)),eff=ciMean(cn.map(x=>x.effective));
 const rows=top.rs.map(r=>({r,c:gameCtx(r,m)})).filter(x=>x.c&&Number.isFinite(x.r.points));
 const med=rows.map(x=>x.r.points).sort((a,b)=>a-b),md=med.length?(med[Math.floor((med.length-1)/2)]+med[Math.floor(med.length/2)])/2:null;
 const hi=rows.filter(x=>x.r.points>md),lo=rows.filter(x=>x.r.points<=md),rec=g=>g.filter(x=>x.c.win).length+'-'+g.filter(x=>x.c.win===false).length;
 const bars=ps.slice(0,6).map(x=>'<div class="pct-row"'+tip(x.p.name+' · '+fmt(x.adv.pts_share_pct)+' % des points · '+fmt(x.adv.usage_share_pct)+' % des actions')+'><span>'+esc(x.p.name)+'</span><div class="pct-track"><i style="width:'+Math.min(100,x.adv.pts_share_pct*2)+'%"></i></div><strong>'+fmt(x.adv.pts_share_pct)+' %</strong><small>actions '+fmt(x.adv.usage_share_pct)+' %</small></div>').join('');
 return '<p class="muted">1re option : <strong>'+esc(top.name)+'</strong> (médiane '+fmt(md,0)+' pts)</p>'+kpis([['Part des points',fmt(ps[0].adv.pts_share_pct)+' %'],['Joueurs effectifs (moy.)',fmt(eff,2)],['Bilan au-dessus de sa médiane',hi.length?rec(hi):'—'],['Bilan sinon',lo.length?rec(lo):'—']])+'<div class="percentiles dna">'+bars+'</div><p class="muted">Part des points et des actions de l’équipe dans les matchs du joueur (barre à l’échelle 0–50 %). Bilans selon que la 1re option dépasse ou non sa médiane de points : comparaison descriptive, influencée par l’adversaire et le contexte.</p>';
}
function coachBench(m,team){
 const ms=m.matches.filter(g=>g.verified&&(g.home_team===team||g.away_team===team));
 const rows=ms.map(g=>{const rs=m.prs.filter(r=>r.match_id===g.id&&r.team_code===team);if(!rs.length||rs.some(r=>typeof r.starter!=='boolean'))return null;const st=rs.filter(r=>r.starter),bn=rs.filter(r=>!r.starter);const home=g.home_team===team;return {win:(home?g.home_score-g.away_score:g.away_score-g.home_score)>0,st,bn}}).filter(Boolean);
 if(!rows.length)return '<p class="muted">Statut titulaire indisponible.</p>';
 const line=(label,grp)=>{const st=grp.flatMap(x=>x.st),bn=grp.flatMap(x=>x.bn),n=grp.length;const S=stats(st),B=stats(bn);const pS=sum(st,'points'),pB=sum(bn,'points');return [label,n,fmt(div(pS,n)),fmt(div(pB,n)),fmt(pct(pB,add(pS,pB))),fmt(S.ts_pct),fmt(B.ts_pct),time(div(sum(bn,'seconds_played'),n))]};
 return table(['Groupe','MJ','PTS titulaires','PTS banc','Part du banc %','TS% titulaires','TS% banc','MIN banc / match'],[line('Tous les matchs',rows),line('Victoires',rows.filter(x=>x.win)),line('Défaites',rows.filter(x=>!x.win))])+'<p class="muted">Approximation des « configurations » à partir du statut titulaire de la feuille de match. Les vrais cinq de base et leurs minutes communes nécessitent le play-by-play.</p>';
}
function unavailable(title,text,fields){return panel(title,'<div class="state-empty"><strong>Indisponible pour l’instant</strong><p>'+esc(text)+'</p><p class="muted">Champs attendus : '+fields.map(f=>'<code>'+esc(f)+'</code>').join(', ')+'.</p></div>')}
function coachScreen(m,team){
 return hero({code:team,kicker:t('Coaching'),title:teamName(team),sub:team})+winFactorsPanel(team)+panel('Leviers de performance · corrélations',coachDrivers(m,team))+
  panel('Dépendance offensive · '+team,coachDependency(m,team))+panel('Titulaires et banc · '+team,coachBench(m,team))+
  predictionValidationPanel()+
  unavailable('Comparaison des configurations (cinq sur le terrain)','Nécessite les entrées et sorties de joueurs (play-by-play), absentes des feuilles FIBA importées.',['match_id','lineup (5 player_id)','seconds','points_for','points_against','possessions']);
}

// ---- Classement & Stats (style NBA.com) ----
// Clé d'un match : saison, journée, paire d'équipes sans ordre (une source externe peut inverser domicile et extérieur).
const gameKey=g=>g.season_code+':'+g.round_no+':'+[g.home_team,g.away_team].sort().join('-');
// Résultats relevés sur une source externe pour des matchs sans feuille de match importée (provisoires).
function externalPool(m){
 const phases=new Map(data.rounds.map(r=>[r.season_code+':'+r.round_no,r.phase]));
 const known=new Set(data.matches.map(gameKey));
 return (data.externalResults??[]).filter(e=>e.season_code===state.season&&(state.phase==='all'||phases.get(e.season_code+':'+e.round_no)===state.phase)&&!known.has(gameKey(e))&&Number.isFinite(e.home_score)&&Number.isFinite(e.away_score)).map(e=>({...e,external:true}));
}
// Projection : seulement sur la phase régulière (aller/retour), si le calendrier ressemble à un aller-retour complet.
const REGULAR=new Set(['aller','retour','regular','regular_season','saison_reguliere']);
let projCache=null;
function projectionPanel(m){
 const phases=new Map(data.rounds.map(r=>[r.season_code+':'+r.round_no,r.phase]));
 const reg=g=>REGULAR.has(String(phases.get(g.season_code+':'+g.round_no)??'').toLowerCase());
 const ext=(data.externalResults??[]).filter(e=>e.season_code===state.season);
 const all=[...data.matches.filter(g=>g.season_code===state.season),...ext];
 const known=new Set(data.matches.map(gameKey));
 const games=[...data.matches.filter(g=>g.season_code===state.season&&reg(g)),...ext.filter(e=>reg(e)&&!known.has(gameKey(e)))].filter(g=>Number.isFinite(g.home_score)&&Number.isFinite(g.away_score)&&g.home_score!==g.away_score).map(g=>({home:g.home_team,away:g.away_team,hs:g.home_score,as:g.away_score}));
 const teams=[...new Set(games.flatMap(g=>[g.home,g.away]))].sort();
 if(teams.length<=PLAYOFF_SPOTS||games.length>=teams.length*(teams.length-1)||all.some(g=>!reg(g)))return '';
 const key=state.season+'|'+games.length;if(projCache?.key!==key)projCache={key,res:project(teams,games,{spots:PLAYOFF_SPOTS})};
 const res=projCache.res;if(!res)return '';
 const pc=x=>x>=.995?'>99 %':x<.005?(x>0?'<1 %':'0 %'):Math.round(100*x)+' %';
 const body=res.rows.map((r,i)=>'<tr'+(i===PLAYOFF_SPOTS-1?' class="t4-cut"':'')+'><td><span class="rk">'+(i+1)+'</span> '+teamTag(r.team)+'</td><td>'+r.wins+'</td><td>'+r.left+'</td><td>'+fmt(r.expWins)+'</td><td><span class="prob-bar"><i style="width:'+(100*r.playoff).toFixed(1)+'%"></i></span>'+pc(r.playoff)+'</td><td>'+pc(r.first)+'</td></tr>').join('');
 return '<section class="panel"><h2>'+t('Projection de fin de phase régulière')+'</h2><div class="table-wrap"><table class="proj-table"><thead><tr><th>'+t('Équipe')+'</th><th>'+t('V actuelles')+'</th><th>'+t('Restants')+'</th><th>'+t('V projetées')+'</th><th title="'+esc(t('Chances de finir dans les 6 premiers'))+'">'+t('Play-offs')+'</th><th>'+t('1er')+'</th></tr></thead><tbody>'+body+'</tbody></table></div><p class="muted">'+(lang==='en'?res.sims.toLocaleString('en-GB')+' simulated seasons over the '+res.remaining+' remaining games, based on each team’s opponent-adjusted point differential and home advantage ('+fmt(res.home)+' pts). Simplified tie-break (wins, then team rating); FTBB rules are not applied. Assumes a home-and-away regular season; a game already played whose result is unknown counts as remaining.':lang==='ar'?'محاكاة '+res.sims+' موسمًا للمباريات المتبقية ('+res.remaining+')، انطلاقًا من فارق النقاط لكل فريق مع احتساب أفضلية الميدان. الفصل بين المتساوين مبسّط (قواعد الجامعة غير مطبّقة).':res.sims.toLocaleString('fr-FR')+' saisons simulées sur les '+res.remaining+' matchs restants, à partir de l’écart de points de chaque équipe (ajusté de l’adversaire) et de l’avantage du terrain ('+fmt(res.home)+' pts). Départage simplifié : victoires puis niveau d’équipe, les règles FTBB ne sont pas appliquées. Hypothèse : phase régulière en aller-retour ; un match joué dont le résultat n’est pas encore connu compte comme restant.')+'</p></section>';
}
function standings(m,split='all'){
 const rows=new Map(data.teams.map(t=>[t.code,{team:t.code,name:t.name||t.code,games:[]}]));
 for(const g of chronological([...m.matches,...externalPool(m)])){
  if(!Number.isFinite(g.home_score)||!Number.isFinite(g.away_score)||g.home_score===g.away_score)continue;
  for(const [team,home] of [[g.home_team,true],[g.away_team,false]]){
   if((split==='home'&&!home)||(split==='away'&&home))continue;
   if(!rows.has(team))rows.set(team,{team,name:team,games:[]});
   const pf=home?g.home_score:g.away_score,pa=home?g.away_score:g.home_score;
   rows.get(team).games.push({g,home,pf,pa,win:pf>pa,external:!!g.external});
  }
 }
 const ratings=new Map(m.teams.map(t=>{const rs=splitTeamRows(t.rs,m.matchMap,split);return [t.team,rs.length?proTeam({...t,rs},m):null]}));
 const out=[...rows.values()].filter(r=>r.games.length).map(r=>{
  const gs=r.games,w=gs.filter(x=>x.win).length,l=gs.length-w,rec=xs=>xs.length?xs.filter(x=>x.win).length+'-'+xs.filter(x=>!x.win).length:'—';
  let streak='';if(gs.length){const last=gs.at(-1).win;let n=0;for(let i=gs.length-1;i>=0&&gs[i].win===last;i--)n++;streak=(last?'V':'D')+n}
  const pf=gs.reduce((s,x)=>s+x.pf,0),pa=gs.reduce((s,x)=>s+x.pa,0),rt=ratings.get(r.team);
  return {...r,external:gs.filter(x=>x.external).length,gp:gs.length,w,l,pts:2*w+l,pct:w/gs.length,pf:pf/gs.length,pa:pa/gs.length,diff:(pf-pa)/gs.length,home:rec(gs.filter(x=>x.home)),away:rec(gs.filter(x=>!x.home)),form:gs.slice(-5).map(x=>x.win),streak,ortg:rt?.ortg??null,drtg:rt?.drtg??null,netrtg:rt?.netrtg??null};
 }).sort((a,b)=>b.pct-a.pct||b.diff-a.diff);
 const lead=out[0];for(const r of out)r.gb=lead?((lead.w-r.w)+(r.l-lead.l))/2:0;
 return out;
}
const SPLITS=[['all','Général'],['home','Domicile'],['away','Extérieur']];
function splitTools(){return '<div class="sheet-tools split-tools" role="group" aria-label="'+esc(t('Matchs pris en compte'))+'">'+SPLITS.map(([k,l])=>'<button type="button" class="chip-btn'+(k===state.split?' on':'')+'" data-split="'+k+'" aria-pressed="'+(k===state.split)+'">'+esc(t(l))+'</button>').join('')+'</div>'}
// Classement mobile : rang, club, MJ, V–D et différentiel ; le détail se déplie.
function standingsList(rows){
 const sign=x=>(x>0?'+':'')+fmt(x);
 return '<ol class="st-list">'+rows.map((r,i)=>'<li class="'+[r.team===state.team?'hl':'',i===PLAYOFF_SPOTS-1&&rows.length>PLAYOFF_SPOTS?'t4-cut':''].filter(Boolean).join(' ')+'"><details><summary><span class="rk">'+(i+1)+'</span><span class="st-club">'+crest(r.team,'xs')+'<b>'+esc(r.team)+'</b></span><span class="st-n"><small>'+esc(t('MJ'))+'</small>'+r.gp+'</span><span class="st-n"><small>'+esc(t('V–D'))+'</small><bdi>'+r.w+'-'+r.l+'</bdi></span><span class="st-n '+(r.diff>=0?'pos':'neg')+'"><small>'+esc(t('Diff'))+'</small><bdi>'+esc(sign(r.diff))+'</bdi></span></summary>'+
  '<dl class="st-more"><div><dt>%</dt><dd><bdi>'+esc(fmt(r.pct,3).replace(/^0/,''))+'</bdi></dd></div><div><dt>'+esc(t('Pts'))+'</dt><dd>'+r.pts+'</dd></div><div><dt>'+esc(t('PF'))+' / '+esc(t('PA'))+'</dt><dd><bdi>'+esc(fmt(r.pf))+' / '+esc(fmt(r.pa))+'</bdi></dd></div><div><dt>'+esc(t('Dom.'))+'</dt><dd><bdi>'+esc(r.home)+'</bdi></dd></div><div><dt>'+esc(t('Ext.'))+'</dt><dd><bdi>'+esc(r.away)+'</bdi></dd></div><div><dt>'+esc(t('Série'))+'</dt><dd>'+esc(r.streak||'—')+'</dd></div><div class="wide"><dt>'+esc(t('5 derniers'))+'</dt><dd>'+formDots(r)+'</dd></div></dl>'+
  '<button type="button" class="secondary" data-open-club="'+esc(r.team)+'">'+esc(t('Fiche du club'))+' '+(lang==='ar'?'←':'→')+'</button></details></li>').join('')+'</ol>';
}
// Cinq derniers matchs : chaque pastille ouvre la feuille si elle existe.
function formDots(r){return '<span class="form">'+r.games.slice(-5).map(x=>{const lbl=t(x.win?'V':'D'),tip=(x.home?'vs ':'@ ')+(x.home?x.g.away_team:x.g.home_team)+' '+x.pf+'–'+x.pa;return x.g.id!=null&&!x.external?'<button type="button" class="'+(x.win?'w':'l')+'" data-game="'+esc(x.g.id)+'" title="'+esc(tip)+'" aria-label="'+esc(lbl+' '+tip)+'">'+esc(lbl)+'</button>':'<i class="'+(x.win?'w':'l')+'" title="'+esc(tip)+'">'+esc(lbl)+'</i>'}).join('')+'</span>'}
function standingsScreen(m){
 if(!SPLITS.some(([k])=>k===state.split))state.split='all';
 const rows=standings(m,state.split);
 if(!rows.length)return splitTools()+panel('Classement','<p class="muted">Aucun match terminé avec ces filtres. Essaie une autre phase.</p>');
 const maxDiff=Math.max(1,...rows.map(r=>Math.abs(r.diff)));
 const form=f=>'<span class="form">'+f.map(w=>'<i class="'+(w?'w':'l')+'">'+(w?'V':'D')+'</i>').join('')+'</span>';
 const head=['#','Équipe','MJ','V','D','%','Écart','Pts','PF','PA','Diff','Dom.','Ext.','5 derniers','Série','ORtg','DRtg','Net'];
 const body=rows.map((r,i)=>'<tr'+(r.team===state.team||(i===PLAYOFF_SPOTS-1&&rows.length>PLAYOFF_SPOTS)?' class="'+[r.team===state.team?'hl':'',i===PLAYOFF_SPOTS-1&&rows.length>PLAYOFF_SPOTS?'t4-cut':''].filter(Boolean).join(' ')+'"':'')+'><td>'+medal(i)+' <button type="button" class="link-btn" data-open-club="'+esc(r.team)+'">'+teamTag(r.team)+'</button></td>'+[r.gp,r.w,r.l,fmt(r.pct,3).replace(/^0/,''),r.gb?fmt(r.gb,1):'—',r.pts,fmt(r.pf),fmt(r.pa)].map(x=>'<td>'+esc(x)+'</td>').join('')+'<td class="'+(r.diff>=0?'pos':'neg')+'">'+(r.diff>0?'+':'')+esc(fmt(r.diff))+'</td><td>'+esc(r.home)+'</td><td>'+esc(r.away)+'</td><td>'+formDots(r)+'</td><td>'+esc(r.streak)+'</td><td>'+esc(fmt(r.ortg))+'</td><td>'+esc(fmt(r.drtg))+'</td><td class="'+((r.netrtg??0)>=0?'pos':'neg')+'">'+esc(fmt(r.netrtg))+'</td></tr>').join('');
 const bars=rows.map(r=>{const w=50*Math.abs(r.diff)/maxDiff;return '<div class="diff-row"><span>'+esc(r.team)+'</span><div class="diff-track"><i class="'+(r.diff>=0?'pos':'neg')+'" style="'+(r.diff>=0?'left:50%':'right:50%')+';width:'+w+'%"></i></div><strong class="'+(r.diff>=0?'pos':'neg')+'">'+(r.diff>0?'+':'')+esc(fmt(r.diff))+'</strong></div>'}).join('');
 const sel=rows.find(r=>r.team===state.team)??rows[0];
 const splitNote=state.split==='all'?'':'<p class="notice">'+esc(t(state.split==='home'?'Classement recalculé sur les matchs à domicile uniquement.':'Classement recalculé sur les matchs à l’extérieur uniquement.'))+'</p>';
 return splitTools()+panel(t('Classement')+' · '+(state.split==='all'?'':t(SPLITS.find(x=>x[0]===state.split)[1])+' · ')+'\u2066'+state.season+'\u2069',splitNote+standingsList(rows)+'<div class="table-wrap st-table"><table class="standings"><thead><tr>'+head.map((h,i)=>'<th>'+(i===0?'Équipe':esc(h))+'</th>').filter((_,i)=>i!==1).join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+'<p class="muted">Tri par pourcentage de victoires puis différentiel moyen. Pts = 2 par victoire, 1 par défaite (barème FIBA, forfaits non distingués). Départages officiels (confrontations directes) non appliqués : classement indicatif. Trait épais : qualification en play-offs (les 6 premiers). Scores finaux de tous les matchs importés ; ORtg/DRtg sur les lignes d’équipe disponibles.</p>')+
 (state.split==='all'?panel('Course au classement',raceChart(m)):'')+'<div class="two">'+panel('Différentiel moyen par match',bars)+panel(sel.team+' · bilan',kpis([['Bilan',sel.w+'-'+sel.l],['Domicile',sel.home],['Extérieur',sel.away],['Série',sel.streak||'—'],['Net Rating',fmt(sel.netrtg)],['Écart au 1er',sel.gb?fmt(sel.gb,1):'—']])+'<p class="muted">Forme : '+form(sel.form)+'</p>')+'</div>'+(state.split==='all'?projectionPanel(m):'');
}
const statCols={
 player:{
  pg:[['games','MJ',0],['seconds_played','MIN','time'],['points','PTS'],['reb','REB'],['off_rebounds','OREB'],['def_rebounds','DREB'],['assists','AST'],['steals','STL'],['blocks','BLK'],['turnovers','TOV'],['fg','FGM'],['fga','FGA'],['fg_pct','FG%'],['tp','3PM'],['tpa','3PA'],['tp_pct','3P%'],['ft','FTM'],['fta','FTA'],['ft_pct','FT%'],['plus_minus','+/-'],['efficiency','EFF']],
  tot:[['games','MJ',0],['minutes','MIN',0],['t_points','PTS',0],['t_reb','REB',0],['t_assists','AST',0],['t_steals','STL',0],['t_blocks','BLK',0],['t_turnovers','TOV',0],['t_fgm','FGM',0],['fga_total','FGA',0],['fg_pct','FG%'],['t_fg3_made','3PM',0],['tpa_total','3PA',0],['tp_pct','3P%'],['t_ft_made','FTM',0],['fta_total','FTA',0],['ft_pct','FT%'],['t_plus_minus','+/-',0]],
  p40:[['games','MJ',0],['minutes','MIN',0],['pts40','PTS'],['reb40','REB'],['ast40','AST'],['stl40','STL'],['blk40','BLK'],['tov40','TOV'],['three40','3PM'],['fga40','FGA'],['fta40','FTA'],['bh40','BH']],
  adv:[['games','MJ',0],['minutes','MIN',0],['usg_pct','USG%'],['ts_pct','TS%'],['efg_pct','eFG%'],['ast_pct','AST%'],['ast_tov','AST/TO',2],['tov_pct','TOV%'],['orb_est_pct','OREB%'],['drb_est_pct','DREB%'],['trb_est_pct','REB%'],['three_rate_pct','3PAr'],['ft_rate_pct','FTr'],['pts_share_pct','%PTS équipe'],['onoff40','ON−OFF /40']]
 },
 team:{
  pg:[['games','MJ',0],['points','PTS'],['reb','REB'],['off_rebounds','OREB'],['def_rebounds','DREB'],['assists','AST'],['steals','STL'],['blocks','BLK'],['turnovers','TOV'],['fg','FGM'],['fga','FGA'],['fg_pct','FG%'],['tp','3PM'],['tpa','3PA'],['tp_pct','3P%'],['ft','FTM'],['fta','FTA'],['ft_pct','FT%']],
  tot:[['games','MJ',0],['t_points','PTS',0],['t_reb','REB',0],['t_assists','AST',0],['t_steals','STL',0],['t_blocks','BLK',0],['t_turnovers','TOV',0],['t_fgm','FGM',0],['fga_total','FGA',0],['fg_pct','FG%'],['t_fg3_made','3PM',0],['tpa_total','3PA',0],['tp_pct','3P%'],['t_ft_made','FTM',0],['fta_total','FTA',0],['ft_pct','FT%']],
  adv:[['games','MJ',0],['ortg','ORtg'],['drtg','DRtg'],['netrtg','Net'],['pace','Pace /40'],['ts_pct','TS%'],['efg_pct','eFG%'],['tov_pct','TOV%'],['orb_pct','OREB%'],['drb_pct','DREB%'],['ast_fgm_pct','AST/FGM'],['three_rate_pct','3PAr'],['ft_rate_pct','FTr']]
 }
};
const statModes={pg:'Par match',tot:'Totaux',p40:'Par 40 min',adv:'Avancées'};
function statRows(m){
 const isTeam=state.entity==='team';
 const base=isTeam?m.teams.map(t=>proTeam(t,m)):m.players.map(p=>proPlayer(p,m));
 return base.filter(p=>(isTeam||state.sclub==='all'||p.team===state.sclub)&&p.games>=Number(state.min)).map(p=>{
  const rs=p.rs,sec=sum(rs,'seconds_played'),per40=v=>calc((v,s)=>s>0?2400*v/s:null,v,sec);
  const o={...p,plus_minus:isTeam?null:mean(rs,'plus_minus'),t_plus_minus:isTeam?null:sum(rs,'plus_minus'),t_reb:add(sum(rs,'off_rebounds'),sum(rs,'def_rebounds')),t_fgm:add(sum(rs,'fg2_made'),sum(rs,'fg3_made')),tov40:per40(sum(rs,'turnovers')),fga40:per40(p.fga_total),fta40:per40(p.fta_total)};
  for(const k of ['points','assists','steals','blocks','turnovers','fg3_made','ft_made'])o['t_'+k]=sum(rs,k);
  return o;
 });
}
// Centre des statistiques : cartes par catégorie, même population, mêmes filtres, même calcul que le tableau.
const STAT_DEFAULT={pg:['points','reb','assists'],tot:['t_points','t_reb','t_assists'],p40:['pts40','reb40','ast40'],adv:['usg_pct','ts_pct','ast_pct','netrtg','ortg','pace']};
const PCT_VOL={fg_pct:'fga_total',tp_pct:'tpa_total',ft_pct:'fta_total'};
function statCenter(rows,cols,cell,isTeam){
 if(!rows.length)return '';
 const usable=cols.filter(c=>!['games','minutes','seconds_played'].includes(c[0]));
 const all=state.scat==='all',def=(STAT_DEFAULT[state.statMode]??[]).filter(k=>usable.some(c=>c[0]===k)).slice(0,3);
 const pickCols=all?usable:(def.length?def.map(k=>usable.find(c=>c[0]===k)):usable.slice(0,3));
 const card=c=>{const [k,label]=c,top=rows.filter(p=>Number.isFinite(p[k])).sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name)).slice(0,5);if(!top.length)return '';
  return '<section class="panel stat-card"><h3>'+esc(t(label))+'</h3><ol>'+top.map((p,i)=>'<li'+(i===0?' class="lead"':'')+'><span class="rk">'+(i+1)+'</span>'+(isTeam?teamTag(p.team):'<button type="button" class="link-btn" data-open-player="'+esc(p.key)+'">'+esc(p.name)+'</button><small>'+esc(p.team)+'</small>')+'<b><bdi>'+esc(cell(p,c))+'</bdi>'+(PCT_VOL[k]&&Number.isFinite(p[PCT_VOL[k]])?'<small> · '+esc(fmt(p[PCT_VOL[k]],0))+' '+esc(t('tirs'))+'</small>':'')+'</b></li>').join('')+'</ol><button type="button" class="secondary" data-stat-sort="'+esc(k)+'">'+esc(t('Voir le classement'))+'</button></section>'};
 return '<details class="panel stat-fold"'+(scOpen?' open':'')+'><summary>'+esc(t('Top 5 par catégorie'))+'</summary><section class="stat-center" aria-label="'+esc(t('Centre des statistiques'))+'"><div class="panel-head"><h2>'+esc(t(all?'Toutes les catégories':'Catégories phares'))+'</h2><button type="button" class="secondary" data-scat="'+(all?'':'all')+'">'+esc(t(all?'Revenir aux 3 catégories':'Toutes les catégories'))+'</button></div><p class="muted">'+esc(t('Mêmes filtres, même seuil de matchs et même mode que le tableau ci-dessous'))+' ('+esc(translateText(statModes[state.statMode]))+', '+esc(t('minimum'))+' '+esc(state.min)+' '+esc(t('matchs'))+').</p><div class="stat-cards">'+pickCols.map(card).join('')+'</div></section></details>';
}
let scOpen=false;
document.addEventListener('toggle',e=>{if(e.target.matches?.('.stat-fold'))scOpen=e.target.open},true);
// Passage d'une vue de Stats à l'autre : mêmes joueurs ou équipes, mêmes filtres.
document.addEventListener('click',e=>{const b=e.target.closest('[data-stat-view]');if(!b||!data||b.dataset.statView===tab)return;tab=b.dataset.statView;if(tab==='stats')state.entity=state.mode;else state.mode=state.entity;render();document.querySelector('[data-stat-view="'+tab+'"]')?.focus({preventScroll:true})});
document.addEventListener('click',e=>{const b=e.target.closest('[data-scat]');if(!b||!data)return;state.scat=b.dataset.scat;render()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-stat-sort]');if(!b||!data)return;state.sortKey=b.dataset.statSort;state.sortDir='desc';render();document.querySelector('.stats-table')?.scrollIntoView({block:'start'});document.querySelector('.stats-table th button.sort.on')?.focus({preventScroll:true})});
function statsScreen(m){
 const isTeam=state.entity==='team',cols=statCols[state.entity][state.statMode]??statCols[state.entity].pg;
 if(!cols.some(c=>c[0]===state.sortKey)){state.sortDir='desc';state.sortKey=cols.find(c=>c[0]==='points'||c[0]==='t_points'||c[0]==='pts40'||c[0]==='usg_pct'||c[0]==='ortg')?.[0]??cols[1][0]}
 const dir=state.sortDir==='asc'?1:-1,k=state.sortKey;
 const rows=statRows(m).sort((a,b)=>{const x=a[k],y=b[k];if(!Number.isFinite(x))return Number.isFinite(y)?1:0;if(!Number.isFinite(y))return -1;return dir*(x-y)||a.name.localeCompare(b.name)});
 const cell=(p,[key,,d])=>{const v=p[key];if(d==='time')return time(v);if(!Number.isFinite(v))return '—';return isPct(key)?fmt(v,1):fmt(v,d??1)};
 const th=(key,label)=>'<th'+(gloss(key)?tip(gloss(key).name+' : '+gloss(key).formula):'')+'><button class="sort'+(key===k?' on':'')+'" data-sort="'+esc(key)+'" aria-label="Trier par '+esc(label)+'">'+esc(label)+(key===k?(dir<0?' ▼':' ▲'):'')+'</button></th>';
 const head='<tr><th>'+(isTeam?'Équipe':'Joueur')+'</th>'+(isTeam?'':'<th>Club</th>')+cols.map(([key,label])=>th(key,label)).join('')+'</tr>';
 const fin=rows.map(p=>p[k]).filter(Number.isFinite),bmax=Math.max(0,...fin),bmin=Math.min(0,...fin),bar=v=>{if(!Number.isFinite(v)||bmax===bmin)return '';const w=Math.round(100*Math.abs(v)/Math.max(Math.abs(bmax),Math.abs(bmin)));return ' style="background:linear-gradient(90deg,'+(v<0?'#e8203a22':'#0a153026')+' '+w+'%,transparent '+w+'%)"'};
 const body=rows.map((p,i)=>'<tr data-name="'+esc((p.name+' '+p.team).toLowerCase())+'"><td><span class="rk">'+(i+1)+'</span> '+(isTeam?teamTag(p.team):esc(p.name)+(!p.linked?' *':''))+'</td>'+(isTeam?'':'<td>'+teamTag(p.team)+'</td>')+cols.map(c=>'<td'+(c[0]===k?' class="sorted"'+bar(p[k]):'')+'>'+esc(cell(p,c))+'</td>').join('')+'</tr>').join('');
 const modes=Object.entries(statModes).filter(([v])=>statCols[state.entity][v]).map(([v,l])=>'<button class="seg'+(state.statMode===v?' on':'')+'" data-mode="'+v+'">'+l+'</button>').join('');
 return statCenter(rows,cols,cell,isTeam)+panel((isTeam?'Équipes':'Joueurs')+' · '+statModes[state.statMode],'<div class="stats-bar"><div class="segs" role="group" aria-label="Type de statistiques">'+modes+'</div><input id="stats-search" type="search" placeholder="Rechercher '+(isTeam?'une équipe':'un joueur')+'…" aria-label="Rechercher"></div>'+(rows.length&&dir<0?'<h3 class="viz-title">Top 10 · '+esc((cols.find(c=>c[0]===k)?.[1]??k))+'</h3>'+rankBars(rows,k,(cols.find(c=>c[0]===k)?.[1]??k),p=>cell(p,cols.find(c=>c[0]===k)),isTeam):'')+(rows.length?'<div class="table-wrap stats-table"><table class="stats"><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div>':'<p class="muted">Aucune ligne pour ces filtres.</p>')+'<p class="muted">'+rows.length+' '+(isTeam?'équipes':'joueurs')+' · minimum '+Number(state.min)+' matchs. Clique sur une colonne pour trier. '+(isTeam?'Lignes d’équipe disponibles, ratings par 100 possessions estimées.':'Box scores vérifiés uniquement ; * identité non rapprochée. Par 40 = total × 40 / minutes jouées. Pourcentages sur tirs cumulés. AST%, REB% et USG% sont des estimations box score.')+'</p>');
}
// Liens partagés : l'adresse garde l'écran et ses réglages (comparateur, seuil, affiche visée).
// Un changement d'écran (onglet, match, joueur, vue) crée une entrée d'historique ; un réglage local la remplace.
const hashKeys=['competition','round','season','phase','team','player','mode','opponent','opponent2','min','scoutOpp','entity','statMode','fanRound','fview','fixture','gameView','gameRound','game','gview','lcat','lteam','sclub','ssort','qp','split','csec','psec','lfull','scat','article','nkind','nteam'];
const screenKey=()=>[tab,state.gameView,state.game,state.gview,state.qp,state.player,state.fixture,state.article].join('|');
let lastScreen=null,fromHistory=false;
// Fenêtres Plus et Recherche : une entrée d'historique pendant l'ouverture, pour que « retour » ferme la fenêtre sans quitter la page.
let sheetEntry=false,sheetNav=false,skipPop=false;
function sheetOpened(){if(sheetEntry)return;try{history.pushState(null,'',location.href);sheetEntry=true}catch{}}
// nav : la fermeture mène à un autre écran, qui remplace l'entrée de la fenêtre (voir saveHash) ; sinon l'entrée est retirée.
function sheetClosed(nav){if(!sheetEntry)return;sheetEntry=false;if(nav)sheetNav=true;else{skipPop=true;history.back()}}
function saveHash(){if(access!=='admin')trackView(tab,state.article);try{const q=new URLSearchParams({tab});for(const k of hashKeys)if(state[k])q.set(k,state[k]);const url='#'+q,sk=screenKey();
 if(sheetNav){sheetNav=false;history.replaceState(null,'',url);lastScreen=sk;return}
 if(url===location.hash){lastScreen=sk;return}
 if(lastScreen!==null&&sk!==lastScreen&&!fromHistory)history.pushState(null,'',url);else history.replaceState(null,'',url);lastScreen=sk}catch{}}
function loadHash(reset=false){try{const q=new URLSearchParams(location.hash.slice(1));if(q.get('tab')&&titles[q.get('tab')])tab=q.get('tab');else if(reset)tab='home';for(const k of hashKeys)if(q.has(k))state[k]=q.get(k);else if(reset)state[k]=STATE0[k];if(q.get('opponent')&&!q.has('psec'))state.psec='compare'}catch{}}
// Retour / avance du navigateur : on relit l'adresse sans créer de nouvelle entrée.
addEventListener('popstate',()=>{if(skipPop){skipPop=false;return}if(sheetEntry){sheetEntry=false;closeMore();closeSearch();return}if(!data)return;loadHash(true);fromHistory=true;try{render()}finally{fromHistory=false}});
// Onglets de la barre du bas ; tous les autres sont dans « Plus ». Stats réunit deux vues : les leaders et le tableau complet.
const CORE_TABS=['home','game','fans','standings'];
const navTab=k=>k==='stats'?'leader':k;
function statViews(){return '<div class="stat-views" role="group" aria-label="'+esc(t('Stats'))+'">'+[['leader','Leaders'],['stats','Tableau complet']].map(([k,l])=>'<button type="button" class="chip-btn'+(k===tab?' on':'')+'" data-stat-view="'+k+'" aria-pressed="'+(k===tab)+'">'+esc(t(l))+'</button>').join('')+'</div>'}
function render(){
 const m=model(),teamList=(teamsOf(data,state.competition).length?teamsOf(data,state.competition):data.teams).map(t=>opt(t.code,t.code+(t.name&&t.name!==t.code?' · '+t.name:'')));
 $('page-title').textContent=t(titles[tab]);document.title=t(titles[tab])+' · HoopSalla';document.body.dataset.screen=tab;document.querySelectorAll('#bottom-nav [data-nav]').forEach(b=>{const on=b.dataset.nav===tab||(b.dataset.nav==='more'&&!CORE_TABS.includes(tab));b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 syncAccess();
 queueMicrotask(()=>fillAds());
 queueMicrotask(()=>{const a=$('report-error');if(a)a.href=reportUrl(titles[tab],location.href)});
 {const n=m.matches.length,v=m.matches.filter(x=>x.verified).length;$('page-eyebrow').innerHTML=esc(compShort())+' · <bdi>'+esc(state.season)+'</bdi>';
  $('coverage').textContent=pick({fr:n+' '+(n>1?'matchs terminés':'match terminé'),ar:n+' مباراة منتهية',en:n+' '+(n>1?'games played':'game played')})}
 document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===navTab(tab);b.classList.toggle('active',on);if(on){b.setAttribute('aria-current','page');if(!b.closest('.nav-drop'))try{b.scrollIntoView({inline:'nearest',block:'nearest'})}catch{}}else b.removeAttribute('aria-current')});
 document.querySelectorAll('.nav-menu').forEach(x=>x.querySelector('.nav-menu-btn').classList.toggle('active',!!x.querySelector('[data-tab].active')));closeMenus();
 if(!data.matches.length){$('filters').innerHTML='';$('content').innerHTML=panel('Bientôt le coup d’envoi','<p class="muted">Aucun match n’est encore en ligne. Les chiffres arrivent avec les premières feuilles de match.</p>');saveHash();return}
 normalizeScope(data,state);
 let filters=compFilter()+field('season','Saison',choose('season',seasonsOf(data,state.competition).map(x=>opt(x))))+field('phase','Phase',choose('phase',[opt('all','Toutes'),...[...new Set(data.rounds.filter(r=>r.season_code===state.season).map(r=>r.phase).filter(x=>x!=null&&x!==''))].sort(comparePhases)].map(x=>Array.isArray(x)?x:opt(x,phaseLabel(x)))));
 let body='',lead='';
 if(tab==='account'&&access!=='club')tab='home';
 if(lockedTab(tab)){
   $('filters').innerHTML='';$('content').innerHTML=access==='club'?planLockScreen():proLockScreen();saveHash();return;
 }
 if(tab==='account'){$('filters').innerHTML='';$('content').innerHTML=accountScreen();saveHash();return}
 if(tab==='coach'){
   filters+=field('team','Équipe',choose('team',teamList));
   body=coachScreen(m,state.team);
 }else if(tab==='scout'){
   filters+=field('team','Mon équipe',choose('team',teamList));
   filters+=field('scoutOpp','Adversaire',choose('scoutOpp',teamList.filter(([k])=>k!==state.team)));
   body=state.scoutOpp?scoutScreen(m,state.team,state.scoutOpp):panel('Scouting','<p class="muted">Choisis un adversaire.</p>');
 }else if(tab==='fans'){
   const rs=fanRounds(data,state.season);filters+=field('fanRound','Journée',choose('fanRound',rs.map(r=>opt(r,'J'+r))));
   $('filters').innerHTML=foldFilters(filters);saveHash();$('content').innerHTML=adSlot('top')+fansScreen(data,state.season,state.fanRound,access,state.fview);return;
 }else if(tab==='home'){
   // Journées importées et journées du calendrier (même sans feuille), la plus récente d'abord.
   const rs=[...new Set([...(roundSummary(data,state.season,null,state.phase)?.rounds??[]),...matchday().rounds])].sort((a,b)=>b-a);
   filters+=field('round','Journée',choose('round',[opt('','Dernière journée'),...rs.map(r=>opt(r,roundName(r)))]));
   body=homeScreen(m);
 }else if(tab==='news'){
   // Actualités : liste des articles ou lecture d'un article (state.article), sans filtres de saison.
   $('filters').innerHTML='';saveHash();$('content').innerHTML=adSlot('top')+newsScreen(newsCtx());return;
 }else if(tab==='method'){
   $('filters').innerHTML='';saveHash();$('content').innerHTML=methodScreen(data,state.season,location.href,lang);return;
 }else if(tab==='glossary'){
   // Lexique : aucun chiffre de saison, donc aucun filtre (index des catégories dans la page).
   $('filters').innerHTML='';saveHash();$('content').innerHTML=adSlot('top')+glossaryScreen();return;
 }else if(tab==='standings'){
   filters+=field('team','Équipe mise en avant',choose('team',teamList));
   body=standingsScreen(m)+adSlot('standings');
 }else if(tab==='stats'){
   filters+=field('entity','Vue',[opt('player','Joueurs'),opt('team','Équipes')]);
   if(state.entity==='player')filters+=field('sclub','Équipe',choose('sclub',[opt('all','Toutes'),...teamList]));
   if(state.entity==='team'&&state.statMode==='p40')state.statMode='pg';
   filters+=field('min','Minimum matchs',[opt('1','1'),opt('3','3'),opt('5','5'),opt('10','10')]);
   body=statViews()+statsScreen(m);
 }else if(tab==='leader'){
   filters+=field('sclub','Équipe',choose('sclub',[opt('all','Toutes'),...teamList]))+field('mode','Classement',[opt('player','Joueurs'),opt('team','Équipes')])+field('min','Minimum matchs',[opt('1','1'),opt('3','3'),opt('5','5'),opt('10','10')]);
   const ps=(state.mode==='team'?m.teams:m.players).filter(p=>(state.sclub==='all'||p.team===state.sclub)&&p.games>=Number(state.min));
   // Trois catégories phares d'abord ; le reste sur demande (page moins longue sur mobile).
   const lm=state.lfull?metrics:metrics.slice(0,3);
   body=statViews()+'<div class="panel-head leader-head"><h2>'+esc(t(state.lfull?'Toutes les catégories':'Catégories phares'))+'</h2><button type="button" class="secondary" data-lfull="'+(state.lfull?'':'1')+'" aria-expanded="'+(state.lfull?'true':'false')+'">'+esc(t(state.lfull?'Revenir aux 3 catégories':'Toutes les catégories'))+'</button></div><div class="grid">'+lm.map(([k,l])=>{
    const ranked=ps.filter(p=>Number.isFinite(p[k])&&(!isPct(k)||((k==='fg_pct'?p.fga_total:k==='tp_pct'?p.tpa_total:p.fta_total)??0)>=5)).sort((a,b)=>b[k]-a[k]).slice(0,5);
    const top=Math.abs(ranked[0]?.[k]??0)||1;
    return '<section class="panel"><h3>'+esc(l)+'</h3>'+ranked.map((p,i)=>'<div class="rank'+(i===0?' lead':'')+'" style="--club:'+clubColor(p.team)+';--w:'+Math.round(100*Math.abs(p[k])/top)+'%"><span>'+medal(i)+'</span><span>'+(state.mode==='player'?esc(p.name)+(!p.linked?' *':''):teamTag(p.team))+'</span><span>'+(state.mode==='player'?crest(p.team,'xs'):'')+'</span><span>'+esc(display(p[k],k))+'</span></div>').join('')+(ranked.length?'':'<p class="muted">Pas encore de chiffres à afficher ici.</p>')+'</section>'
   }).join('')+'</div>'+(state.mode==='player'?recordsPanel(m,state.sclub==='all'?null:state.sclub,'Records de la saison'):'')+'<div class="notice">Classements provisoires : données collectives disponibles pour les équipes, box scores complets uniquement pour les joueurs. Pourcentages calculés sur les tirs cumulés ; minimum '+Number(state.min)+' matchs. Les pertes de balle sont classées par volume décroissant.</div><p class="muted">* identité non rapprochée. Pour FG%, 3P% et LF%, seuil de 5 tentatives cumulées.</p>';
 }else if(tab==='player'){
   filters+=field('team','Équipe',choose('team',teamList));
   const ps=m.players.filter(p=>p.team===state.team).sort((a,b)=>a.name.localeCompare(b.name));
   filters+=field('player','Joueur',choose('player',ps.map(p=>opt(p.key,p.name))));
   const a=ps.find(p=>p.key===state.player);
   if(!a)body=panel('Performance','Aucun joueur disponible.');
   else{
     const bs=m.players.filter(p=>p.key!==a.key).sort((x,y)=>(x.team+' '+x.name).localeCompare(y.team+' '+y.name));
     if(!PLAYER_SECS.some(([k])=>k===state.psec))state.psec='summary';
     const sec=state.psec;
     if(sec==='compare')filters+=field('opponent','Comparer à',choose('opponent',[opt('','Aucun'),...bs.map(p=>opt(p.key,p.name+' · '+p.team))]));
     const b=sec==='compare'?bs.find(p=>p.key===state.opponent):null;
     if(b)filters+=field('opponent2','Comparer aussi à',choose('opponent2',[opt('','Aucun'),...bs.filter(p=>p.key!==b.key).map(p=>opt(p.key,p.name+' · '+p.team))]));
     const c=b?bs.find(p=>p.key===state.opponent2&&p.key!==b.key):null;
     const ref=state.reference==='team'?m.prs.filter(r=>r.team_code===a.team):m.prs;
     const base=stats(ref);
     let rs=a.rs.slice().sort((x,y)=>m.matchMap.get(x.match_id).round_no-m.matchMap.get(y.match_id).round_no).slice(-Number(state.last));
     lead=playerHero(a,m)+'<div class="share-row">'+followPlayerBtn(a)+shareBtn('player')+'</div>'+playerTabs();
     // Sous-navigation du joueur (comme le club) : Résumé, Matchs, Tendances, Comparer.
     if(sec==='games')body=panel('Game log · '+a.name,playerGameLog(a,m))+panel('Splits',playerSplits(a,m));
     else if(sec==='trends')body='<div class="two">'+panel('Index de performance vs moyenne',field('reference','Référence',[opt('team','Équipe'),opt('league','Championnat')])+radar(a,null,base))+panel('Tendance des derniers matchs',field('trend','Indicateur',metrics.map(([k,l])=>opt(k,l)))+field('last','Nombre de matchs',[opt('5'),opt('10'),opt('17')])+trend([{name:a.name,color:clubColor(a.team),values:rs.map(r=>stats([r])[state.trend])}],rs.map(r=>'J'+m.matchMap.get(r.match_id).round_no),state.trend))+'</div>'+playerClusterPanel(a);
     else if(sec==='compare')body=b?compareTools()+'<div class="two">'+panel('Comparaison des joueurs',compare(a,b))+panel('Index comparatif (moyenne ligue)',radar(a,b,stats(m.prs)))+'</div>'+panel('Comparaison '+(c?'à trois':'côte à côte'),playerCompare([a,b,c].filter(Boolean),m)):panel('Comparer',esc(t('Choisis un joueur dans « Comparer à » pour afficher le face-à-face.')));
     else body=panel('Performance par match',table(headers,[statRow(a)]))+appearancesPanel(a,m)+playerProfilePanel(a.linked?a.key.slice(a.team.length+1):null,a.name);
   }
 }else if(tab==='collective'){
   filters+=field('team','Équipe',choose('team',teamList));
   const ps=m.players.filter(p=>p.team===state.team).sort((a,b)=>a.name.localeCompare(b.name));
   filters+=field('player','Joueur',choose('player',ps.map(p=>opt(p.key,p.name))));
   filters+=field('ciThreshold','Seuil USG',[opt('median','Médiane'),opt('20','20 %'),opt('25','25 %'),opt('30','30 %')]);
   const p=ps.find(p=>p.key===state.player);body=p?collectiveScreen(m,p):panel('Impact collectif','Pas encore de chiffres à afficher ici.');
 }else if(tab==='team'){
   filters+=field('team','Équipe',choose('team',teamList));
   const a=m.teams.find(p=>p.key===state.team);
   if(!CLUB_SECS.some(([k])=>k===state.csec))state.csec='overview';
   if(state.csec==='stats')filters+=field('opponent','Comparer à',choose('opponent',[opt('','Moyenne championnat'),...teamList.filter(([k])=>k!==state.team)]));
   if(!a)body=panel('Performance','Pas encore de chiffres à afficher ici.');
   else{
    const b=m.teams.find(p=>p.key===state.opponent)??{name:'Moyenne championnat',...stats(m.trs)};
    const gs=m.matches.filter(g=>g.home_team===a.team||g.away_team===a.team),pf=gs.map(g=>g.home_team===a.team?g.home_score:g.away_score),pa=gs.map(g=>g.home_team===a.team?g.away_score:g.home_score),wins=pf.filter((x,i)=>x>pa[i]).length,avg=xs=>div(xs.reduce((s,x)=>s+x,0),xs.length);
    const tg=teamGames(a,m);
    lead=clubStrip(a.team)+teamHero(a.team,m,wins,gs.length,avg(pf),avg(pa))+clubTabs();
    // Sous-navigation du club : la section est conservée quand on change d'équipe.
    const sec=state.csec;
    if(sec==='squad')body=panel('Joueurs observés',table(headers,m.players.filter(p=>p.team===a.team).sort((x,y)=>(y.points??0)-(x.points??0)).map(statRow))+'<p class="muted">'+esc(t('Effectif déduit des feuilles de match importées : ce n’est pas la liste officielle du club.'))+'</p>');
    else if(sec==='games')body=panel('Game log · '+a.team,teamGameLog(tg))+panel('Résultats par journée',trend([{name:'Points marqués',color:clubColor(a.team),values:pf},{name:'Points encaissés',color:against(a.team),values:pa}],gs.map(g=>'J'+g.round_no),'points'))+panel('Face au Top 4 · '+a.team,teamTop4(a,m,tg));
    else if(sec==='stats')body=panel('Performance',table(headers,[statRow(a)]))+panel('Évolution du Net Rating',teamNetChart(tg))+panel('Splits',teamSplits(a,m,tg))+
      '<div class="two">'+panel('Comparaison équipes',compare(a,b))+panel('Index de performance',radar(a,b,stats(m.trs)))+'</div>'+panel('ADN de l’équipe · '+a.team,teamDNA(a,m))+teamClusterPanel(a.team);
    else if(sec==='records')body=recordsPanel(m,a.team,'Records du club');
    else body=clubOverview(a.team,m)+newsPanel(newsCtx(),x=>(x.team_codes??[]).includes(a.team)||(g=>!!g&&(g.home_team===a.team||g.away_team===a.team))(data.matches.find(g=>g.id===x.match_id)),'aboutClub')+teamProfilePanel(a.team,teamName(a.team));
   }
 }else if(state.gameView!=='detail'){
   body=scoreboard(m);
 }else{
   filters+=field('team','Équipe',choose('team',[opt('all','Toutes'),...teamList]));
   const gs=m.matches.filter(g=>state.team==='all'||g.home_team===state.team||g.away_team===state.team).slice().reverse();
   filters+=field('game','Match',choose('game',gs.map(g=>opt(g.id,'J'+g.round_no+' · '+g.home_team+' – '+g.away_team+' · '+g.home_score+'–'+g.away_score))));
   const g=gs.find(x=>String(x.id)===state.game);
   if(!g)body=panel('Box score','Aucun match.');
   else{const x=matchScreen(g,m);lead=x.lead;body=x.body}
 }
 saveHash();
 $('filters').innerHTML=foldFilters(filters);// Fiche match : les panneaux pro du match (Four Factors, stats avancées) vont dans la vue Analyse.
 const proHere=!(tab==='game'&&state.gameView==='detail'&&state.gview!=='analysis')&&!(tab==='team'&&state.csec!=='stats')&&!(tab==='player'&&state.psec!=='trends');
 $('content').innerHTML=adSlot('top')+lead+(tab==='collective'?proScreen(m)+body:body+(proHere?proScreen(m):''))+(proHere?advancedScreen(m):'');
 const hd=document.querySelector('header');if(hd)document.documentElement.style.setProperty('--hdr',hd.offsetHeight+'px');
 const rs=document.querySelector('.round-strip'),on=rs?.querySelector('.on');if(rs&&on)rs.scrollLeft=on.offsetLeft-(rs.clientWidth-on.offsetWidth)/2-rs.offsetLeft;
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{if(data){if(b.dataset.tab==='game'&&tab==='game')state.gameView='board';tab=b.dataset.tab;state.article='';if(state.psec==='compare')state.psec='summary';state.opponent='';state.opponent2='';state.fixture='';render()}}));
const tipEl=document.createElement('div');tipEl.id='viz-tip';tipEl.setAttribute('role','tooltip');tipEl.hidden=true;document.body.append(tipEl);
document.addEventListener('pointermove',e=>{const t=e.target.closest?.('[data-tip]');if(!t){tipEl.hidden=true;return}tipEl.textContent=t.dataset.tip;tipEl.hidden=false;const w=tipEl.offsetWidth,h=tipEl.offsetHeight;tipEl.style.left=Math.min(innerWidth-w-8,Math.max(8,e.clientX-w/2))+'px';tipEl.style.top=(e.clientY-h-14<8?e.clientY+18:e.clientY-h-14)+'px'});
document.addEventListener('click',e=>{if(e.target.closest('[data-print]')){window.print();return}});
document.addEventListener('click',e=>{const s=e.target.closest('[data-sort]'),md=e.target.closest('[data-mode]');if(!data)return;if(s){const k=s.dataset.sort;state.sortDir=state.sortKey===k&&state.sortDir==='desc'?'asc':'desc';state.sortKey=k;render()}else if(md){state.statMode=md.dataset.mode;render()}});
document.addEventListener('input',e=>{if(e.target.id==='gl-search'){const q=e.target.value.trim().toLowerCase();let n=0;document.querySelectorAll('.gl-card').forEach(c=>{c.hidden=!!q&&!c.dataset.name.includes(q);n+=!c.hidden});document.querySelectorAll('.gl-section').forEach(sc=>{sc.hidden=![...sc.querySelectorAll('.gl-card')].some(c=>!c.hidden)});document.querySelector('.gl-empty').hidden=n>0;return}if(e.target.id!=='stats-search')return;const q=e.target.value.trim().toLowerCase();document.querySelectorAll('table.stats tbody tr').forEach(tr=>{tr.hidden=!!q&&!tr.dataset.name.includes(q)})});
document.addEventListener('change',e=>{const k=e.target.dataset.field;if(k&&data){state[k]=e.target.value;if(k==='season')state.phase='all';if(k==='competition'){state.season=seasonsOf(data,state.competition)[0]??state.season;state.phase='all';state.round='';state.gameRound='';state.fanRound='';state.opponent='';state.opponent2='';state.player='';state.game='';state.gameView='board';state.fixture='';state.scoutOpp='';state.qp='';state.lteam='all';state.sclub='all';const ts=teamsOf(data,state.competition).map(x=>x.code);if(ts.length&&!ts.includes(state.team))state.team=ts[0]}if(k==='team'){state.opponent='';state.opponent2='';if(state.scoutOpp===e.target.value)state.scoutOpp=''}if(k==='opponent'&&!e.target.value)state.opponent2='';render()}});
// ---- Tableau des scores (inspiré de nba.com/games) : bandeau des journées, une carte par match ----
let hideScores=false;try{hideScores=localStorage.getItem('btn-hide-scores')==='1'}catch{}
function recordAt(m,code,round){let w=0,l=0;for(const g of m.matches){if((g.round_no??0)>round||(g.home_team!==code&&g.away_team!==code)||!Number.isFinite(g.home_score)||g.home_score===g.away_score)continue;((g.home_team===code)===(g.home_score>g.away_score))?w++:l++}return w+'-'+l}
function formOf(m,code){const games=m.matches.filter(g=>(g.home_team===code||g.away_team===code)&&Number.isFinite(g.home_score)&&g.home_score!==g.away_score).sort((a,b)=>(a.round_no??0)-(b.round_no??0)).map(g=>{const h=g.home_team===code;return {opp:h?g.away_team:g.home_team,pf:h?g.home_score:g.away_score,pa:h?g.away_score:g.home_score,round:g.round_no}});const w=games.filter(x=>x.pf>x.pa).length;return {w,l:games.length-w,n:games.length,games}}
function topScorer(m,g,code){const r=m.prs.filter(r=>r.match_id===g.id&&r.team_code===code).sort((a,b)=>(b.points??-1)-(a.points??-1)||(b.efficiency??-99)-(a.efficiency??-99))[0];return r?{name:r.name,line:(r.points??'—')+' '+t('pts')+' · '+(add(r.off_rebounds,r.def_rebounds)??'—')+' '+t('reb')+' · '+(r.assists??'—')+' '+t('pd')}:null}
function seasonLeader(m,code){const p=m.players.filter(p=>p.team===code&&p.games>=3).sort((a,b)=>(b.points??0)-(a.points??0))[0];return p?{name:p.name,line:fmt(p.points)+' '+t('pts')+' · '+fmt(p.reb)+' '+t('reb')+' · '+fmt(p.assists)+' '+t('pd')}:null}
// Journée : cartes réunies par public/matchday.js (feuilles, résultats externes, calendrier), filtrées par la phase active.
function matchday(){const fs=fixturesState(state.season);return {...matchdayCards({season:state.season,phase:state.phase,matches:data.matches,rounds:data.rounds,fixtures:fs.fixtures??[],externalResults:data.externalResults??[],now:fs.now}),calendar:fs.status}}
// Nom affiché d'une journée : numérotation propre aux play-offs (J1 à J10), comme sur le calendrier officiel.
function roundName(r){const p=playoffRound(data.rounds,state.season,r);return p?pick({fr:'Play-offs, journée ',ar:'الأدوار النهائية، الجولة ',en:'Playoffs, round '})+p:t('Journée')+' '+r}
// Calendrier complet des play-offs : une ligne par journée, ouvert quand la journée affichée en fait partie.
function playoffCalendar(day,cur){
 const rs=day.rounds.filter(r=>playoffRound(data.rounds,state.season,r));if(!rs.length)return '';
 const tunisDay=c=>c.played_on??(c.tipoff_at?new Date(Date.parse(c.tipoff_at)+3600000).toISOString().slice(0,10):null);
 const game=c=>{const fin=c.home_score!=null&&c.away_score!=null;return '<li>'+crest(c.home_team,'xs')+'<b>'+esc(c.home_team)+'</b><bdi dir="ltr">'+(fin?hideScores?'•••':esc(c.home_score)+' – '+esc(c.away_score):'–')+'</bdi><b>'+esc(c.away_team)+'</b>'+crest(c.away_team,'xs')+'</li>'};
 return '<details class="panel po-cal"'+(rs.includes(cur)?' open':'')+'><summary>'+esc(t('Calendrier des play-offs'))+'</summary><ol>'+rs.map(r=>{const cs=day.cards.filter(c=>c.round_no===r),ds=[...new Set(cs.map(tunisDay).filter(Boolean))].sort();
  return '<li class="'+(r===cur?'on':'')+'"><button type="button" class="link-btn" data-round-pick="'+r+'" aria-label="'+esc(roundName(r))+'"'+(r===cur?' aria-current="true"':'')+'>J'+playoffRound(data.rounds,state.season,r)+'</button><span class="po-day">'+esc(ds.map(frDay).join(' – '))+'</span><ul>'+cs.map(game).join('')+'</ul></li>'}).join('')+'</ol><p class="muted">'+esc(t('Le club cité en premier reçoit.'))+(day.cards.some(c=>c.time_tbc&&c.status==='scheduled')?' '+esc(t('Heures à confirmer.')):'')+'</p></details>';
}
function scoreboard(m){
 const day=matchday();
 if(!day.rounds.length)return panel('Matchs','<p class="muted">'+esc(t(day.calendar==='loading'?'Chargement du calendrier…':'Aucun match pour cette saison.'))+'</p>');
 const r=pickRound(day,state.gameRound);state.gameRound=String(r);
 const strip='<nav class="round-strip" aria-label="'+esc(t('Journée'))+'">'+day.rounds.map(k=>{const c=roundCounts(day,k);const po=playoffRound(data.rounds,state.season,k);return '<button type="button" data-round-pick="'+k+'" class="'+(k===r?'on':'')+(!c.scored?' next':'')+'"'+(k===r?' aria-current="true"':'')+'><b>J'+(po??k)+'</b><small>'+(po?esc(t('Play-offs')):c.cards+' '+esc(t(c.cards>1?'matchs':'match')))+'</small></button>'}).join('')+'</nav>';
 const tools='<div class="board-tools"><label class="switch"><input type="checkbox" data-hide-scores'+(hideScores?' checked':'')+'> '+esc(t('Masquer les scores'))+'</label></div>';
 const calNote=day.calendar==='error'?'<p class="muted sb-note">'+esc(t('Calendrier indisponible : seuls les résultats sont affichés.'))+'</p>':'';
 const side=(code,score,win,rec)=>'<div class="sb-team'+(win&&!hideScores?' win':'')+'">'+crest(code,'xs')+'<abbr class="team-code" title="'+esc(teamName(code))+'">'+esc(code)+'</abbr><small dir="ltr">'+esc(rec)+'</small><strong dir="ltr">'+(score==null?'':hideScores?'•••':esc(score))+'</strong></div>';
 const leader=(code,x)=>x?'<li style="--club:'+clubColor(code)+'"><b>'+esc(code)+'</b><span>'+esc(x.name)+'</span><em dir="ltr">'+esc(x.line)+'</em></li>':'';
 const note=x=>'<p class="muted sb-note">'+esc(t(x))+'</p>';
 const flags=c=>(c.conflict==='reversed'?note('Domicile et extérieur inversés par rapport au calendrier : à vérifier, pronostics non réattribués.'):'')+(c.phaseKnown?'':note('Phase de la journée non renseignée.'));
 const status={scheduled:'À venir',pending:'Match terminé',external:'Match terminé',final:'Match terminé',verified:'Match terminé'};
 const arrow=lang==='ar'?'←':'→',matches=new Map(m.matches.map(g=>[g.id,g]));
 const cards=day.cards.filter(c=>c.round_no===r).map(c=>{
  const head='<p class="sb-status"><span>'+esc(c.played_on?frDay(c.played_on):c.tipoff_at?fixtureWhen(c):'')+'</span>'+(c.live?'<b class="live-badge">'+esc(t('En cours'))+'</b>':'<b>'+esc(t(status[c.status]))+'</b>')+'</p>';
  const g=c.match_id!=null?matches.get(c.match_id):null;
  if(g&&(c.status==='final'||c.status==='verified')){
   const hw=g.home_score>g.away_score;
   const lines=recap(g,{teamRows:m.trs.filter(x=>x.match_id===g.id),playerRows:g.verified?m.prs.filter(x=>x.match_id===g.id):[],history:m.matches.filter(x=>(x.round_no??0)<=r)});
   const lh=g.verified?topScorer(m,g,g.home_team):null,la=g.verified?topScorer(m,g,g.away_team):null;
   return '<article class="sb-card">'+head+side(g.home_team,g.home_score,hw,recordAt(m,g.home_team,r))+side(g.away_team,g.away_score,!hw,recordAt(m,g.away_team,r))+
    (hideScores?'':(lh||la?'<div class="sb-leaders"><small>'+esc(t('Meilleurs marqueurs du match'))+'</small><ul>'+leader(g.home_team,lh)+leader(g.away_team,la)+'</ul></div>':note('Statistiques individuelles bientôt disponibles.'))+(lines[0]?'<p class="sb-recap">'+esc(lines[0])+'</p>':''))+flags(c)+
    '<button type="button" class="secondary sb-open" data-game="'+esc(g.id)+'">'+esc(t('Fiche du match'))+' '+arrow+'</button></article>';
  }
  if(c.status==='external'){
   const hw=c.home_score>c.away_score;
   return '<article class="sb-card external">'+head+side(c.home_team,c.home_score,hw,recordAt(m,c.home_team,r))+side(c.away_team,c.away_score,!hw,recordAt(m,c.away_team,r))+note('Statistiques détaillées pas encore disponibles pour ce match.')+flags(c)+'</article>';
  }
  const a=formOf(m,c.home_team),b=formOf(m,c.away_team);
  if(c.status==='pending'&&c.live)return '<article class="sb-card upcoming live">'+head+side(c.home_team,null,false,a.w+'-'+a.l)+side(c.away_team,null,false,b.w+'-'+b.l)+note('Match en cours. Le score s’affichera ici après le match ; en direct, suis-le sur le diffuseur.')+flags(c)+watchLink()+'</article>';
  if(c.status==='pending')return '<article class="sb-card upcoming pending">'+head+side(c.home_team,null,false,a.w+'-'+a.l)+side(c.away_team,null,false,b.w+'-'+b.l)+note('Match terminé, score bientôt disponible. Pronostics clos.')+flags(c)+'</article>';
  const pv=preview(c.home_team,c.away_team,a,b);
  return '<article class="sb-card upcoming">'+head+side(c.home_team,null,false,a.w+'-'+a.l)+side(c.away_team,null,false,b.w+'-'+b.l)+
   '<div class="sb-leaders"><small>'+esc(t('Meilleurs marqueurs de la saison'))+'</small><ul>'+leader(c.home_team,seasonLeader(m,c.home_team))+leader(c.away_team,seasonLeader(m,c.away_team))+'</ul></div>'+(pv?'<p class="sb-recap">'+esc(pv)+'</p>':'')+flags(c)+
   (c.predict?'<button type="button" class="secondary sb-open" data-goto-fans="1" data-fixture-id="'+esc(c.fixture_id)+'">'+esc(t('Pronostiquer'))+' '+arrow+'</button>':note('Pronostics clos.'))+watchLink()+'</article>';
 });
 const ad=adSlot('feed');if(ad&&cards.length>4)cards.splice(4,0,ad);
 return strip+tools+calNote+playoffCalendar(day,r)+'<div class="sb-grid">'+(cards.join('')||'<p class="muted">'+esc(t('Aucun match pour cette journée.'))+'</p>')+'</div>';
}
document.addEventListener('click',e=>{if(!data)return;const r=e.target.closest('[data-round-pick]'),bd=e.target.closest('[data-board]'),fz=e.target.closest('[data-goto-fans]');
 if(r){state.gameRound=r.dataset.roundPick;render();return}
 if(bd){state.gameView='board';state.gameRound=bd.dataset.board;render();scrollTo(0,0);return}
 if(fz){tab='fans';state.fview='pred';state.fixture=fz.dataset.fixtureId||'';render();if(state.fixture)focusFixture(state.fixture);else scrollTo(0,0)}});
// « Voter MVP » / « Voir le MVP des fans » : journée et carte du match ciblées dans l'Espace fans.
document.addEventListener('click',e=>{const b=e.target.closest('[data-goto-mvp]');if(!b||!data)return;tab='fans';state.fview='mvp';state.fanRound=b.dataset.round||'';showMvp(b.dataset.gotoMvp);render();focusMvp(b.dataset.gotoMvp)});
function focusMvp(id,tries=0){
 if(tab!=='fans')return;
 if(!fansReady(state.season)&&tries<40){setTimeout(()=>focusMvp(id,tries+1),150);return}
 const el=document.getElementById('mvp-'+id);
 if(!el){if(tries<40){setTimeout(()=>focusMvp(id,tries+1),150);return}
  const n=document.createElement('p');n.className='notice';n.setAttribute('role','status');n.textContent=t('Ce vote n’est plus disponible : voici l’espace fans de la journée.');$('content').prepend(n);scrollTo(0,0);return}
 el.scrollIntoView({block:'center'});const target=[...el.querySelectorAll('input,button,summary')].find(x=>x.offsetParent)||el;if(target===el)el.tabIndex=-1;target.focus({preventScroll:true});
}
// Place le focus sur l'affiche visée dans l'Espace fans, une fois le calendrier chargé. Si l'affiche a déjà
// son résultat importé, ouvre la fiche du match ; si elle est introuvable, l'explique.
function focusFixture(id,tries=0){
 if(tab!=='fans'||state.fixture!==String(id))return;
 const fs=fixturesState(state.season);
 if(fs.status==='loading'){if(tries<40)setTimeout(()=>focusFixture(id,tries+1),150);return}
 const f=(fs.fixtures??[]).find(x=>String(x.id)===String(id));
 if(f?.result?.match_id!=null&&data.matches.some(x=>String(x.id)===String(f.result.match_id))){tab='game';state.game=String(f.result.match_id);state.gameView='detail';state.fixture='';render();scrollTo(0,0);return}
 const el=document.getElementById('fx-'+id);
 if(!el){if(fs.status==='ok'&&tries<40&&f){setTimeout(()=>focusFixture(id,tries+1),150);return}
  const n=document.createElement('p');n.className='notice';n.setAttribute('role','status');n.textContent=t('Cette affiche n’est plus disponible : voici l’espace fans de la saison.');$('content').prepend(n);scrollTo(0,0);return}
 el.closest('details')?.setAttribute('open','');
 el.scrollIntoView({block:'center'});const target=el.querySelector('input:not([disabled]),button:not([disabled])')??el;if(target===el)el.setAttribute('tabindex','-1');target.focus({preventScroll:true});
}
document.addEventListener('change',e=>{if(data&&newsChange(e,newsCtx())){render();return}});
document.addEventListener('change',e=>{if(!e.target.matches?.('[data-hide-scores]'))return;hideScores=e.target.checked;try{localStorage.setItem('btn-hide-scores',hideScores?'1':'0')}catch{}if(data)render()});
// ---- Récits et records (inspirés des pages match NBA et records de club ACB) ----
function recapBlock(g,m){
 const history=m.matches.filter(x=>(x.round_no??0)<=(g.round_no??0)).sort((a,b)=>(a.round_no??0)-(b.round_no??0)||a.id-b.id);
 const lines=recap(g,{teamRows:m.trs.filter(r=>r.match_id===g.id),playerRows:g.verified?m.prs.filter(r=>r.match_id===g.id):[],history,name:r=>r.name??r.source_name});
 return lines.length?'<div class="recap"><small>'+esc(t('Résumé du match'))+'</small>'+lines.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div>':'';
}
function recordsPanel(m,team,title){
 const rs=records(team?m.prs.filter(r=>r.team_code===team):m.prs),tr=teamRecords(m.matches,team);
 if(!rs.length&&!tr.length)return '';
 const line=(label,v,g,who,club)=>'<button type="button" class="rec" data-game="'+esc(g.id)+'" style="--club:'+clubColor(club)+'"><span class="rec-v">'+esc(v)+'</span><span class="rec-l"><small>'+esc(label)+'</small><b>'+esc(who)+'</b><em>J'+esc(g.round_no)+' · '+esc(g.home_team)+' '+esc(g.home_score)+'–'+esc(g.away_score)+' '+esc(g.away_team)+'</em></span>'+crest(club,'xs')+'</button>';
 return panel(title,'<div class="records">'+rs.map(x=>line(x.label,x.v,m.matchMap.get(x.r.match_id),x.r.name,x.r.team_code)).join('')+tr.map(x=>line(x.label,(x.key==='win'?'+':'')+x.v,x.g,x.team,x.team)).join('')+'</div><p class="muted">'+esc(t('Meilleure performance sur un match, selon les filtres en cours. Touchez une ligne pour ouvrir le match.'))+'</p>');
}
// ---- Lot 5/6 : dernières apparitions, joueurs suivis, comparateur partageable, recherche ----
const FAV_PLAYERS='btn-fav-players';
const favPlayers=()=>{try{const x=JSON.parse(localStorage.getItem(FAV_PLAYERS)||'[]');return Array.isArray(x)?x.filter(k=>typeof k==='string'):[]}catch{return []}};
function followPlayerBtn(a){
 if(!a.linked)return '<small class="muted follow-note">'+esc(t('Identité pas encore stabilisée : ce joueur ne peut pas être suivi.'))+'</small>';
 const on=favPlayers().includes(a.key);
 return '<button type="button" class="'+(on?'secondary':'')+'" data-follow-player="'+esc(a.key)+'" aria-pressed="'+on+'">'+esc(t(on?'Joueur suivi ✓':'Suivre ce joueur'))+'</button>';
}
function apLine(x){
 const r=x.row,g=x.match,res=x.win==null?'':'<span class="res '+(x.win?'w':'l')+'">'+esc(t(x.win?'V':'D'))+'</span> <bdi>'+esc(x.pf)+'–'+esc(x.pa)+'</bdi>';
 const line=x.kind==='played'?'<b><bdi>'+esc(r.points??'—')+'</bdi></b> '+esc(t('pts'))+' · <bdi>'+esc(add(r.off_rebounds,r.def_rebounds)??'—')+'</bdi> '+esc(t('reb'))+' · <bdi>'+esc(r.assists??'—')+'</bdi> '+esc(t('pd'))+' · <bdi>'+time(r.seconds_played)+'</bdi> min':
  x.kind==='dnp'?esc(t('Sur la feuille, non entré en jeu')):x.kind==='unknown'?esc(t('Sur la feuille, temps de jeu non renseigné'))+(Number.isFinite(r.points)?' · <bdi>'+esc(r.points)+'</bdi> '+esc(t('pts')):''):esc(t('Absent de la feuille de match'));
 return '<li class="ap-'+x.kind+'"><button type="button" class="ap-open" data-game="'+esc(g.id)+'"><span class="ap-when">J'+esc(g.round_no??'?')+(g.played_on?' · '+esc(frDay(g.played_on)):'')+'</span><span class="ap-opp">'+(x.home?'vs ':'@ ')+crest(x.opp,'xs')+'<b>'+esc(x.opp)+'</b> '+res+'</span><span class="ap-line">'+line+'</span></button></li>';
}
function appearancesPanel(a,m){
 const ap=appearances({team:a.team,matches:m.matches,rows:a.sheet??a.rs,limit:8});
 if(!ap.length)return '';
 return panel('Dernières apparitions','<ol class="ap-list">'+ap.map(apLine).join('')+'</ol><p class="muted">'+esc(t('Matchs terminés de son équipe depuis sa première apparition. Absent de la feuille, non entré et zéro réel sont distingués ; une valeur manquante n’est jamais remplacée par zéro.'))+'</p>');
}
function favoritesPanel(m){
 const keys=favPlayers();if(!keys.length)return '';
 const items=keys.map(k=>{const p=m.players.find(x=>x.key===k);if(!p)return '<li class="fav-none"><span>'+esc(t('Joueur suivi sans feuille sur cette saison ou cette compétition.'))+'</span><button type="button" class="link-btn" data-follow-player="'+esc(k)+'">'+esc(t('Retirer'))+'</button></li>';
  const x=appearances({team:p.team,matches:m.matches,rows:p.sheet??p.rs,limit:1})[0];
  return '<li><button type="button" class="link-btn fav-name" data-open-player="'+esc(p.key)+'">'+crest(p.team,'xs')+esc(p.name)+'</button>'+(x?'<ol class="ap-list compact">'+apLine(x)+'</ol>':'<small class="muted">'+esc(t('Aucun match terminé pour l’instant.'))+'</small>')+'</li>'}).join('');
 return '<section class="panel favs"><div class="panel-head"><h2>'+esc(t('Mes joueurs suivis'))+'</h2><small class="muted">'+esc(t('Sur cet appareil'))+'</small></div><ul class="fav-list">'+items+'</ul></section>';
}
function compareTools(){return '<div class="cmp-tools" role="group" aria-label="'+esc(t('Comparateur'))+'"><button type="button" class="secondary" data-cmp="swap">'+esc(t('Inverser'))+'</button><button type="button" class="secondary" data-cmp="reset">'+esc(t('Réinitialiser'))+'</button><button type="button" class="secondary" data-cmp="copy">'+esc(t('Copier le lien'))+'</button><span class="cmp-note" role="status"></span></div>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-follow-player]');if(!b||!data)return;try{localStorage.setItem(FAV_PLAYERS,JSON.stringify(toggleFavorite(favPlayers(),b.dataset.followPlayer)))}catch{}const k=b.dataset.followPlayer;render();document.querySelector('[data-follow-player="'+CSS.escape(k)+'"]')?.focus()});
function openPlayer(key){const p=model().players.find(x=>x.key===key);if(!p)return;state.team=p.team;state.player=p.key;state.opponent='';state.opponent2='';state.psec='summary';tab='player';render();scrollTo(0,0)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-open-player]');if(!b||!data)return;openPlayer(b.dataset.openPlayer)});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-cmp]');if(!b||!data)return;const k=b.dataset.cmp;
 if(k==='swap'){const m=model(),o=m.players.find(x=>x.key===state.opponent);if(!o)return;const cur=state.player;state.player=o.key;state.team=o.team;state.opponent=cur===state.opponent2?'':cur;render();return}
 if(k==='reset'){state.opponent='';state.opponent2='';render();return}
 const note=b.parentElement.querySelector('.cmp-note');saveHash();try{await navigator.clipboard.writeText(location.href);note.textContent=t('Lien copié')}catch{note.textContent=t('Copie impossible : utilise l’adresse de la page.')}});
// Recherche globale : clubs, joueurs et matchs publics de la saison et de la compétition affichées.
function openSearch(){const sh=$('search-sheet');if(!sh||!data)return;sh.hidden=false;setInert(true);$('search-backdrop').hidden=false;$('search-btn')?.setAttribute('aria-expanded','true');sheetOpened();const i=$('search-input');i.value='';$('search-results').innerHTML='<li class="muted">'+esc(t('Tape au moins deux lettres : sigle, nom de club ou de joueur.'))+'</li>';i.focus()}
function closeSearch(back=true){const sh=$('search-sheet');if(!sh||sh.hidden)return;sh.hidden=true;sheetClosed(!back);setInert(false);$('search-backdrop').hidden=true;$('search-btn')?.setAttribute('aria-expanded','false');if(back)$('search-btn')?.focus()}
function runSearch(){const m=model(),q=$('search-input').value;const rs=globalSearch({q,teams:data.teams.map(x=>({code:x.code,name:teamName(x.code)})),players:m.players.map(p=>({key:p.key,name:p.name,team:p.team})),matches:m.matches});
 const kind={club:'Club',player:'Joueur',match:'Match'};
 $('search-results').innerHTML=q.trim().length<2?'<li class="muted">'+esc(t('Tape au moins deux lettres : sigle, nom de club ou de joueur.'))+'</li>':rs.length?rs.map(r=>'<li><button type="button" data-sr-type="'+r.type+'" data-sr-key="'+esc(r.key)+'">'+(r.type==='match'?'':crest(r.type==='club'?r.key:r.team,'xs'))+'<span><b>'+esc(r.label)+'</b><small>'+esc(t(kind[r.type]))+(r.sub?' · '+esc(r.sub):'')+(r.homonym?' · '+esc(t('homonyme')):'')+'</small></span></button></li>').join(''):'<li class="muted">'+esc(t('Aucun résultat.'))+'</li>'}
document.addEventListener('input',e=>{if(e.target.id==='search-input')runSearch()});
document.addEventListener('click',e=>{if(e.target.closest('#search-btn')){openSearch();return}if(e.target.closest('#search-backdrop')||e.target.closest('#search-close')){closeSearch();return}
 const r=e.target.closest('[data-sr-type]');if(!r||!data)return;closeSearch(false);const k=r.dataset.srKey;
 if(r.dataset.srType==='club'){state.team=k;state.opponent='';state.opponent2='';tab='team';render();scrollTo(0,0)}
 else if(r.dataset.srType==='player')openPlayer(k);
 else{tab='game';state.game=k;state.gameView='detail';state.team='all';render();scrollTo(0,0)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('search-sheet')&&!$('search-sheet').hidden)closeSearch()});

const PLAYER_SECS=[['summary','Résumé'],['games','Matchs'],['trends','Tendances'],['compare','Comparer']];
function playerTabs(){return '<nav class="match-tabs club-tabs player-tabs" aria-label="'+esc(t('Sections du joueur'))+'">'+PLAYER_SECS.map(([k,l])=>'<button type="button" data-psec="'+k+'"'+(k===state.psec?' aria-current="page" class="on"':'')+'>'+esc(t(l))+'</button>').join('')+'</nav>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-gl-jump]');if(!b)return;const sc=document.getElementById('gl-sec-'+b.dataset.glJump);if(sc){sc.scrollIntoView({block:'start'});sc.focus({preventScroll:true})}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-lfull]');if(!b||!data)return;state.lfull=b.dataset.lfull;render();document.querySelector('[data-lfull]')?.focus()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-psec]');if(!b||!data)return;state.psec=b.dataset.psec;render()});
const CLUB_SECS=[['overview','Vue d’ensemble'],['squad','Effectif'],['games','Matchs'],['stats','Statistiques'],['records','Records']];
function clubTabs(){return '<nav class="match-tabs club-tabs" aria-label="'+esc(t('Sections du club'))+'">'+CLUB_SECS.map(([k,l])=>'<button type="button" data-csec="'+k+'"'+(k===state.csec?' aria-current="page" class="on"':'')+'>'+esc(t(l))+'</button>').join('')+'</nav>'}
// Vue d'ensemble : suivi local, rang avec les voisins, cinq derniers résultats, prochain match.
function clubOverview(code,m){
 const fav=favTeam()===code;
 const follow='<div class="follow-box"><button type="button" class="'+(fav?'secondary':'')+'" data-follow="'+esc(code)+'" aria-pressed="'+fav+'">'+esc(t(fav?'Club suivi ✓':'Suivre ce club'))+'</button><small>'+esc(t(fav?'Sur cet appareil : ce club passe en tête de la journée. Appuie à nouveau pour ne plus le suivre.':'Sur cet appareil, sans compte : ton club passe en tête de la journée.'))+'</small></div>';
 const rows=standings(m),i=rows.findIndex(r=>r.team===code);
 let rank='';
 if(i>=0){const lo=Math.max(0,Math.min(i-1,rows.length-3)),near=rows.slice(lo,lo+3);
  rank='<section class="panel"><div class="panel-head"><h2>'+esc(t('Classement'))+'</h2><a href="#tab=standings" data-goto="standings">'+esc(t('Classement complet'))+'</a></div><div class="table-wrap"><table class="mini-table"><thead><tr><th>#</th><th>'+esc(t('Équipe'))+'</th><th>'+esc(t('V'))+'</th><th>'+esc(t('D'))+'</th><th>'+esc(t('Diff'))+'</th></tr></thead><tbody>'+near.map(r=>{const k=rows.indexOf(r);return '<tr'+(r.team===code?' class="hl"':'')+'><td>'+(k+1)+'</td><td>'+(r.team===code?teamTag(r.team):'<button type="button" class="link-btn" data-open-club="'+esc(r.team)+'">'+teamTag(r.team)+'</button>')+'</td><td>'+r.w+'</td><td>'+r.l+'</td><td class="'+(r.diff>=0?'pos':'neg')+'"><bdi>'+(r.diff>0?'+':'')+esc(fmt(r.diff))+'</bdi></td></tr>'}).join('')+'</tbody></table></div>'+
   '<p>'+esc(t('5 derniers'))+' '+formDots(rows[i])+'</p></section>'}
 const fs=fixturesState(state.season),day=matchday();
 const next=day.cards.filter(c=>c.status==='scheduled'&&(c.home_team===code||c.away_team===code)&&(!c.tipoff_at||Date.parse(c.tipoff_at)>fs.now)).sort((a,b)=>Date.parse(a.tipoff_at??'9999')-Date.parse(b.tipoff_at??'9999'))[0];
 const nx=next?'<section class="panel next-game"><h2>'+esc(t('Prochain match'))+'</h2><p class="nx-line">'+crest(next.home_team,'sm')+'<b>'+esc(next.home_team)+'</b><span>–</span><b>'+esc(next.away_team)+'</b>'+crest(next.away_team,'sm')+'</p><p class="muted">'+esc(next.round_no==null?'—':roundName(next.round_no))+(next.tipoff_at?' · '+esc(fixtureWhen(next)):'')+'</p>'+(next.predict?'<button type="button" data-goto-fans="1" data-fixture-id="'+esc(next.fixture_id)+'">'+esc(t('Pronostiquer'))+'</button>':'')+watchLink()+'</section>':fs.status==='ok'?'<section class="panel next-game"><h2>'+esc(t('Prochain match'))+'</h2><p class="muted">'+esc(t('Aucun match à venir dans le calendrier publié.'))+'</p></section>':'';
 return follow+'<div class="two">'+rank+nx+'</div>';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-csec]');if(!b||!data)return;state.csec=b.dataset.csec;render()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-follow]');if(!b||!data)return;const code=b.dataset.follow;try{if(localStorage.getItem('btn-fav-team')===code)localStorage.removeItem('btn-fav-team');else localStorage.setItem('btn-fav-team',code)}catch{}render();document.querySelector('[data-follow]')?.focus()});
function clubStrip(active){
 const codes=[...new Set(data.teams.map(x=>x.code))].sort();
 return '<nav class="club-strip" aria-label="'+esc(t('Équipes'))+'">'+codes.map(c=>'<button type="button" data-club="'+esc(c)+'" class="'+(c===active?'on':'')+'"'+(c===active?' aria-current="true"':'')+' title="'+esc(teamName(c))+'">'+crest(c,'xs')+'<span>'+esc(c)+'</span></button>').join('')+'</nav>';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-open-club]');if(!b||!data)return;state.team=b.dataset.openClub;state.opponent='';state.opponent2='';tab='team';render();scrollTo(0,0)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-split]');if(!b||!data)return;state.split=b.dataset.split;render()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-club]');if(!b||!data)return;state.team=b.dataset.club;state.opponent='';state.opponent2='';render()});
// ---- En-têtes visuels (logo, couleurs du club, badges) ----
function teamHero(code,m,w,n,pf,pa){
 const st=standings(m),ri=st.findIndex(r=>r.team===code),sr=st[ri],b=[];
 if(sr){
  if(ri<PLAYOFF_SPOTS&&st.length>PLAYOFF_SPOTS)b.push('🏆 '+t('Zone play-offs'));
  const run=/^V(\d+)$/.exec(sr.streak);if(run&&Number(run[1])>=3)b.push('🔥 '+run[1]+' '+t('victoires de suite'));
  if(st.every(r=>r.pf<=sr.pf))b.push('🎯 '+t('Meilleure attaque'));
  if(st.every(r=>r.pa>=sr.pa))b.push('🛡️ '+t('Meilleure défense'));
 }
 const d=pf-pa;
 return hero({code,kicker:(sr?t('Rang')+' \u2066#'+(ri+1)+'\u2069 · ':'')+'\u2066'+state.season+'\u2069',title:teamName(code),sub:code,badges:b.map(esc),stats:[[w+'-'+(n-w),t('Bilan')],[fmt(pf),t('PTS marqués')],[fmt(pa),t('PTS encaissés')],[(d>0?'+':'')+fmt(d),t('Différentiel')]]});
}
function playerHero(a,m){
 const b=[],mates=m.players.filter(p=>p.team===a.team),lg=m.players.filter(p=>p.games>=3).sort((x,y)=>(y.points??0)-(x.points??0));
 if(mates.length>1&&mates.every(p=>(p.points??0)<=(a.points??0)))b.push('⭐ '+t('Meilleur marqueur de l’équipe'));
 const lr=lg.findIndex(p=>p.key===a.key);if(lr>=0&&lr<10)b.push('🔝 '+t('Top 10 marqueurs')+' · #'+(lr+1));
 const dd=a.rs.filter(r=>[r.points,add(r.off_rebounds,r.def_rebounds),r.assists,r.steals,r.blocks].filter(v=>(v??0)>=10).length>=2).length;
 if(dd)b.push('💪 '+t('Double-double')+' ×'+dd);
 const best=Math.max(0,...a.rs.map(r=>r.points??0));if(best>=20)b.push('🔥 '+t('Record')+' : '+best+' '+t('pts'));
 return hero({code:a.team,kicker:teamName(a.team),title:a.name,badges:b.map(esc),stats:[[fmt(a.points),t('PTS')],[fmt(a.reb),t('REB')],[fmt(a.assists),t('AST')],[a.games,t('Matchs')]]});
}
// Homme du match : meilleure évaluation FIBA d'une feuille validée.
function motm(g){
 if(!g.verified)return '';
 const links=new Map(data.links.map(l=>[l.player_id,l])),r=data.playerStats.filter(r=>r.match_id===g.id&&Number.isFinite(r.efficiency)).sort((a,b)=>b.efficiency-a.efficiency)[0];
 if(!r)return '';
 return '<div class="motm" style="--club:'+clubColor(r.team_code)+'"><span class="motm-star">⭐</span><div><small>'+esc(t('Homme du match'))+'</small><b>'+esc(links.get(r.player_id)?.canonical_name??r.source_name)+'</b></div>'+crest(r.team_code,'xs')+'<span class="motm-line">'+esc(r.points??0)+' '+esc(t('pts'))+' · '+esc(add(r.off_rebounds,r.def_rebounds)??0)+' '+esc(t('reb'))+' · '+esc(r.assists??0)+' '+esc(t('pd'))+' · '+esc(t('ÉVAL'))+' '+esc(r.efficiency)+'</span></div>';
}
function matchHero(g){
 const hw=g.home_score>g.away_score,side=(c,win)=>'<div class="mh-side'+(win?' win':'')+'" style="--club:'+clubColor(c)+'">'+crest(c,'xl')+'<abbr class="team-code" title="'+esc(teamName(c))+'">'+esc(c)+'</abbr></div>';
 return '<div class="match-hero">'+side(g.home_team,hw)+'<div class="mh-score"><strong>'+esc(g.home_score)+'<em>–</em>'+esc(g.away_score)+'</strong><small>'+t('Terminé')+'</small></div>'+side(g.away_team,!hw)+'</div>';
}
// ---- Accueil « La journée » et cartes à partager ----
let homeCache=null;
const teamName=code=>data.teams.find(t=>t.code===code)?.name??code;
const teamTag=code=>{const n=teamName(code);return logoImg(code,'team-logo')+'<abbr class="team-code"'+(n&&n!==code?' title="'+esc(n)+'"':'')+'>'+esc(code)+'</abbr>'};
const frDay=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}):'';
const shareBtn=k=>'<button type="button" class="secondary share-btn" data-share="'+k+'">'+t('Partager l’image')+'</button>';
// Accueil supporters (plan #56, lot 3) : bandeau de la journée et affiche à la une d'abord, puis classement compact,
// leaders et duel. Les cartes viennent de public/matchday.js, comme l'onglet Matchs.
const favTeam=()=>{try{return localStorage.getItem('btn-fav-team')||null}catch{return null}};
const DUEL_MIN=3;
// Diffuseur officiel de la Pro A (droits numériques 2026-2027 : tous les matchs) : lien sur les matchs à venir.
const WATCH_URL='https://diwansport.com/user/home';
function watchLink(cls=''){return state.competition==='TUN-PROA'?'<a class="watch-link'+(cls?' '+cls:'')+'" href="'+WATCH_URL+'" target="_blank" rel="noopener">▶ '+esc(t('Regarder sur Diwan Sport'))+'</a>':''}
function stripCard(c){
 const st=c.live?'En cours':{scheduled:'À venir',pending:'Match terminé',external:'Match terminé',final:'Match terminé',verified:'Match terminé'}[c.status];
 const fin=c.home_score!=null&&c.away_score!=null,hw=fin&&c.home_score>c.away_score;
 const row=(code,score,win)=>'<span class="hs-team'+(win&&!hideScores?' win':'')+'">'+crest(code,'xs')+'<b>'+esc(code)+'</b><strong dir="ltr">'+(score==null?'':hideScores?'•••':esc(score))+'</strong></span>';
 const when=c.played_on?frDay(c.played_on):c.tipoff_at?fixtureWhen(c):'';
 const act=c.match_id!=null&&(c.status==='verified'||c.status==='final')?'<button type="button" class="hs-act" data-game="'+esc(c.match_id)+'">'+esc(t('Fiche du match'))+'</button>':c.predict?'<button type="button" class="hs-act" data-goto-fans="1" data-fixture-id="'+esc(c.fixture_id)+'">'+esc(t('Pronostiquer'))+'</button>':'';
 return '<article class="hs-card st-'+c.status+(c.live?' live':'')+'"><p class="hs-st"><span'+(c.live?' class="live-badge"':'')+'>'+esc(t(st))+'</span><small>'+esc(when)+'</small></p>'+row(c.home_team,fin?c.home_score:null,fin&&hw)+row(c.away_team,fin?c.away_score:null,fin&&!hw)+(!fin&&c.tipoff_at&&!c.time_tbc?'<p class="hs-time" dir="ltr">'+esc(new Date(c.tipoff_at).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Tunis'}))+'</p>':'')+act+(c.live?watchLink('hs-act'):'')+'</article>';
}
function featuredBlock(f,table_,m){
 if(!f)return '';
 const c=f.card,fin=c.home_score!=null&&c.away_score!=null,rank=code=>{const i=table_.findIndex(r=>r.team===code);return i<0?'':(i+1)+(lang==='en'?(i===0?'st':i===1?'nd':i===2?'rd':'th'):lang==='ar'?'':(i===0?'er':'e'))+' · '+table_[i].w+'-'+table_[i].l};
 const why={fav:'Ton club suivi joue dans cette journée',next:'Prochaine rencontre ouverte de la journée',closest:'Plus petit écart final de la journée','closest-final':'Plus petit écart final de la journée'}[hideScores&&/^closest/.test(f.reason)?'neutral':f.reason]??'Match à la une';
 const side=code=>'<div class="ft-side">'+crest(code,'xl')+'<b class="ft-code">'+esc(code)+'</b><small>'+esc(rank(code))+'</small></div>';
 const mid=fin?'<div class="ft-mid"><strong class="ft-score">'+(hideScores?'<span>•••</span>–<span>•••</span>':'<span>'+esc(c.home_score)+'</span>–<span>'+esc(c.away_score)+'</span>')+'</strong><small>'+esc(c.played_on?frDay(c.played_on):'')+'</small></div>':'<div class="ft-mid"><strong dir="ltr">'+esc(c.time_tbc?t('À venir'):c.tipoff_at?new Date(c.tipoff_at).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Tunis'}):'—')+'</strong><small>'+esc(c.tipoff_at?fixtureWhen(c):'')+(c.time_tbc?'':' · '+esc(t('heure de Tunis')))+'</small></div>';
 const mv=fin&&c.match_id!=null?mvpVote(state.season,c.match_id):{status:'none'};
 const vote=mv.status==='open'||mv.status==='closed'?'<button type="button" class="secondary" data-goto-mvp="'+esc(c.match_id)+'" data-round="'+esc(mv.round)+'">'+esc(t(mv.status==='open'?'Voter MVP':'Voir le MVP des fans'))+'</button>':'';
 const acts=fin&&c.match_id!=null?'<button type="button" data-game="'+esc(c.match_id)+'">'+esc(t('Fiche du match'))+'</button>'+vote:(c.predict?'<button type="button" data-goto-fans="1" data-fixture-id="'+esc(c.fixture_id)+'">'+esc(t('Pronostiquer'))+'</button>':'')+'<button type="button" class="secondary" data-compare="'+esc(c.home_team+'|'+c.away_team)+'">'+esc(t('Comparer'))+' '+esc(c.home_team)+' – '+esc(c.away_team)+'</button>';
 return '<section class="panel featured"><p class="eyebrow">'+esc(t('À la une'))+'</p><p class="ft-why">'+esc(t(why))+'</p><div class="ft-grid">'+side(c.home_team)+mid+side(c.away_team)+'</div><div class="ft-acts">'+acts+'</div></section>';
}
function duelBlock(f,m){
 if(!f)return '';
 const c=f.card,g=c.match_id!=null?m.matches.find(x=>x.id===c.match_id):null,live=!!(g&&g.verified);
 const per=x=>x.games?x:null;
 let a,b,kind,note;
 if(live){const top=code=>m.prs.filter(r=>r.match_id===g.id&&r.team_code===code).sort((x,y)=>(y.points??-1)-(x.points??-1))[0];const ra=top(c.home_team),rb=top(c.away_team);
  if(ra&&rb){a={name:ra.name,team:ra.team_code,key:ra.key,sub:time(ra.seconds_played)+' min',v:[ra.points,add(ra.off_rebounds,ra.def_rebounds),ra.assists,ra.efficiency]};b={name:rb.name,team:rb.team_code,key:rb.key,sub:time(rb.seconds_played)+' min',v:[rb.points,add(rb.off_rebounds,rb.def_rebounds),rb.assists,rb.efficiency]};kind='player';note=t('Ce match')+' · '+t('meilleur marqueur de chaque équipe')}}
 if(!a){const pool=code=>m.players.filter(p=>p.team===code&&p.games>=DUEL_MIN&&Number.isFinite(p.points)),best=code=>pool(code).sort((x,y)=>y.points-x.points)[0];
  const pa=best(c.home_team),pb=best(c.away_team);
  if(pa&&pb){const v=p=>[p.points,p.reb,p.assists,p.efficiency];a={name:pa.name,team:pa.team,key:pa.key,sub:pa.games+' '+t('MJ')+' · '+time(pa.seconds_played)+' min',v:v(pa)};b={name:pb.name,team:pb.team,key:pb.key,sub:pb.games+' '+t('MJ')+' · '+time(pb.seconds_played)+' min',v:v(pb)};kind='player';
   note=t('Meilleur marqueur moyen de chaque équipe')+' · '+t('au moins')+' '+DUEL_MIN+' '+t('matchs')+' · '+pool(c.home_team).length+' / '+pool(c.away_team).length+' '+t('joueurs éligibles')}
  else{const ta=m.teams.find(x=>x.team===c.home_team),tb=m.teams.find(x=>x.team===c.away_team);if(!ta||!tb)return '';const v=x=>[x.points,x.reb,x.assists,x.efficiency];
   a={name:c.home_team,team:c.home_team,key:c.home_team,sub:ta.games+' '+t('MJ'),v:v(ta)};b={name:c.away_team,team:c.away_team,key:c.away_team,sub:tb.games+' '+t('MJ'),v:v(tb)};kind='team';note=t('Moyennes d’équipe : pas assez de joueurs éligibles des deux côtés.')}}
 const labels=['PTS','REB','PD','ÉVAL'],fmtv=x=>Number.isFinite(x)?(Number.isInteger(x)?String(x):fmt(x)):'—';
 const rows=labels.map((l,i)=>{const x=a.v[i],y=b.v[i],mx=Math.max(1,Math.abs(x||0),Math.abs(y||0)),w=v=>Number.isFinite(v)?Math.round(100*Math.max(0,v)/mx):0;return '<div class="duel-row"><b dir="ltr">'+fmtv(x)+'</b><span class="duel-bar l"><i style="width:'+w(x)+'%;background:'+clubColor(a.team)+'"></i></span><small>'+esc(t(l))+'</small><span class="duel-bar"><i style="width:'+w(y)+'%;background:'+clubColor(b.team)+'"></i></span><b dir="ltr">'+fmtv(y)+'</b></div>'}).join('');
 const who=p=>'<div class="duel-who">'+crest(p.team,'md')+'<b>'+esc(p.name)+'</b><small>'+esc(p.sub)+'</small></div>';
 return '<section class="panel duel"><div class="panel-head"><h2>'+esc(t(live?'Duel du match':'Duel à suivre'))+'</h2><button type="button" class="secondary" data-compare="'+esc(kind+'|'+a.key+'|'+b.key)+'">'+esc(t('Comparateur complet'))+'</button></div><div class="duel-grid">'+who(a)+'<div class="duel-rows">'+rows+'</div>'+who(b)+'</div><p class="muted">'+esc(note)+'</p></section>';
}
// Temps fort : meilleure évaluation FIBA de la journée, feuilles validées uniquement ; mesure et source nommées.
function highlightOf(sm){const x=sm?.top?.[0];if(!x||!Number.isFinite(x.eval))return null;const g=sm.games.find(y=>y.id===x.match_id);if(!g)return null;const home=g.home_team===x.team;return {x,g,opp:home?g.away_team:g.home_team,home,tie:sm.top.filter(y=>y.eval===x.eval).length>1}}
function highlightBlock(sm){
 const h=highlightOf(sm);if(!h)return '';const {x,g,opp,home,tie}=h;
 const line=[[x.points,'PTS'],[x.reb,'REB'],[x.assists,'PD']].map(([v,l])=>'<div><b><bdi>'+esc(Number.isFinite(v)?fmt(v,0):'—')+'</bdi></b><small>'+esc(t(l))+'</small></div>').join('');
 return '<section class="panel highlight" style="--club:'+clubColor(x.team)+'"><div class="panel-head"><h2>'+esc(t('Temps fort de la journée'))+'</h2>'+shareBtn('highlight')+'</div><div class="hl-body">'+crest(x.team)+'<div class="hl-who"><b>'+esc(x.name)+'</b><small>'+esc(x.team)+' · '+(home?'vs ':'@ ')+esc(opp)+' · J'+esc(sm.round)+'</small></div><div class="hl-eval"><strong><bdi>'+esc(fmt(x.eval,0))+'</bdi></strong><small>'+esc(t('ÉVAL'))+'</small></div></div><div class="hl-line">'+line+'</div>'+
  '<p class="muted">'+esc(t('Mesure : évaluation FIBA (colonne de la feuille, sinon points + rebonds + passes + interceptions + contres − tirs et lancers manqués − pertes). Matchs terminés de la journée.'))+(tie?' '+esc(t('Ex æquo au sommet : départage alphabétique.')):'')+'</p><button type="button" class="secondary" data-game="'+esc(g.id)+'">'+esc(t('Fiche du match'))+'</button></section>';
}
function homeScreen(m){
 const want=state.round?Number(state.round):null,day=matchday();
 let sm=roundSummary(data,state.season,want,state.phase);
 // Journée choisie sans feuille importée (calendrier seul) : on l'affiche quand même, sans résultats.
 if((want!=null&&sm?.round!==want&&day.rounds.includes(want))||(!sm&&day.rounds.length))sm=fixtureRoundSummary(want!=null&&day.rounds.includes(want)?want:pickRound(day,''),day.cards);
 if(!sm)return panel('La journée','<p class="muted">Aucun match pour cette saison.</p>');
 const table_=standings(m);homeCache={sm,table:table_,season:state.season};
 const fs=fixturesState(state.season),cards=day.cards.filter(c=>c.round_no===sm.round),cnt=roundCounts(day,sm.round);
 const when=sm.first&&sm.last&&sm.first!==sm.last?frDay(sm.first)+' – '+frDay(sm.last):frDay(sm.first);
 const archive=day.lastPlayed!=null&&sm.round<day.lastPlayed;
 const strip='<section class="home-strip" aria-label="'+esc(t('Matchs de la journée'))+'"><div class="hs-head"><p class="eyebrow">'+esc(playoffRound(data.rounds,state.season,sm.round)?roundName(sm.round):pick({fr:'JOURNÉE ',ar:'الجولة ',en:'MATCHDAY '})+sm.round)+' · <bdi>'+esc(state.season)+'</bdi></p><small>'+esc(when)+' · '+cnt.scored+' '+esc(t('résultats'))+' / '+cnt.cards+' '+esc(t(cnt.cards>1?'rencontres':'rencontre'))+'</small><a href="#tab=game" data-goto="game">'+esc(t('Tous les matchs'))+'</a></div><div class="hs-row">'+cards.map(stripCard).join('')+'</div></section>';
 const featured=pickFeatured(cards,{fav:favTeam(),now:fs.now});
 const L=sm.leaders,lead=(x,k,u)=>x?[x.name+' ('+x.team+')',fmt(x[k],0)+' '+t(u)]:['—',''];
 const leaders=!L.points&&!L.reb&&!L.assists?'':'<div class="home-leaders">'+[['Meilleur marqueur',...lead(L.points,'points','pts')],['Meilleur rebondeur',...lead(L.reb,'reb','reb')],['Meilleur passeur',...lead(L.assists,'assists','pd')]].map(([lb,n,v])=>'<div class="kpi"><small>'+esc(t(lb))+'</small><strong>'+esc(v)+'</strong><span>'+esc(n)+'</span></div>').join('')+'</div>';
 const top=sm.top.length?table(['#','Joueur','Équipe','ÉVAL','PTS','REB','AST'],sm.top.map((p,i)=>[i+1,p.name,p.team,fmt(p.eval,0),fmt(p.points,0),fmt(p.reb,0),fmt(p.assists,0)])):'<p class="muted">'+t('Box scores de cette journée pas encore validés.')+'</p>';
 const fav=favTeam();
 const mini='<div class="table-wrap"><table class="mini-table"><thead><tr><th>#</th><th>'+t('Équipe')+'</th><th>'+t('V')+'</th><th>'+t('D')+'</th><th>%</th></tr></thead><tbody>'+table_.map((r,i)=>'<tr class="'+(i===PLAYOFF_SPOTS-1&&table_.length>PLAYOFF_SPOTS?'t4-cut':'')+(r.team===fav?' fav':'')+'"><td>'+(i+1)+'</td><td>'+teamTag(r.team)+'</td><td>'+r.w+'</td><td>'+r.l+'</td><td>'+esc(fmt(r.pct,3).replace(/^0/,''))+'</td></tr>').join('')+'</tbody></table></div>';
 const stTitle=archive?'Classement actuel':'Classement';
 return strip+featuredBlock(featured,table_,m)+favoritesPanel(m)+
  '<div class="two"><section class="panel"><div class="panel-head"><h2>'+esc(t(stTitle))+'</h2>'+shareBtn('standings')+'</div>'+mini+(archive?'<p class="muted">'+esc(t('Classement à ce jour, pas à la date de cette journée.'))+'</p>':'')+'<p><a href="#tab=standings" data-goto="standings">'+t('Classement complet')+'</a></p></section>'+
  '<section class="panel"><div class="panel-head"><h2>'+t('Top 5 de la journée')+'</h2>'+(sm.top.length?shareBtn('top'):'')+'</div>'+leaders+top+'<p class="muted">'+t('Classés par évaluation FIBA (points + rebonds + passes + interceptions + contres − tirs manqués − pertes).')+'</p></section></div>'+
  highlightBlock(sm)+duelBlock(featured,m)+
  (sm.games.length?'<section class="panel"><div class="panel-head"><h2>'+t('Résultats')+'</h2>'+shareBtn('results')+'</div><div class="res-grid">':'')+sm.games.map(g=>'<article class="res-card"><small>'+esc(frDay(g.played_on))+'</small><div class="res-side'+(!hideScores&&g.home_score>g.away_score?' win':'')+'"><span>'+teamTag(g.home_team)+'</span><strong>'+esc(hideScores?'•••':g.home_score??'—')+'</strong></div><div class="res-side'+(!hideScores&&g.away_score>g.home_score?' win':'')+'"><span>'+teamTag(g.away_team)+'</span><strong>'+esc(hideScores?'•••':g.away_score??'—')+'</strong></div><button type="button" class="link-btn" data-game="'+esc(g.id)+'">'+t('Fiche du match')+'</button></article>').join('')+(sm.games.length?'</div></section>':'')+
  newsPanel(newsCtx(),()=>true,'latest')+
  '<a class="fan-cta" href="#tab=fans" data-goto="fans"><strong>'+t('Espace fans')+'</strong><span>'+t('Vote pour le MVP de chaque match et l’équipe type de la journée, pronostique les prochains matchs.')+'</span><b>'+t('Voter →')+'</b></a>';
}
// Carte joueur : moyennes de la saison et rang en Pro A (joueurs avec au moins 3 matchs).
// Images à partager (share.js) : textes dans la langue affichée, logos des clubs aux droits vérifiés.
const cardTeam=code=>({code,color:clubColor(code),logo:teamLogo(code)});
const cardBase=()=>({rtl:lang==='ar',slogan:pick(SLOGAN),eyebrow:compShort()+' · '+state.season});
const rankText=n=>lang==='ar'?'المرتبة '+n:lang==='en'?'No. '+n:n===1?'1er':n+'e';
function playerCard(){
 const m=model(),a=m.players.find(p=>p.key===state.player);if(!a)return null;
 const pool=m.players.filter(p=>p.games>=3);
 // Le rang n'est imprimé que s'il valorise le joueur (20 premiers).
 const rank=k=>{if(a.games<3||!Number.isFinite(a[k]))return '';const r=1+pool.filter(p=>Number.isFinite(p[k])&&p[k]>a[k]).length;return r<=20?rankText(r):''};
 const stat=(k,label,ranked=true)=>[display(a[k],k),pick(label),ranked?rank(k):''];
 return {...cardBase(),title:a.name,subtitle:teamName(a.team)+' · '+a.games+' '+pick(a.games>1?{fr:'matchs',ar:'مباراة',en:'games'}:{fr:'match',ar:'مباراة',en:'game'}),
  player:{team:cardTeam(a.team),main:stat('points',{fr:'points par match',ar:'نقطة في المباراة',en:'points per game'}),stats:[stat('reb',{fr:'Rebonds',ar:'متابعات',en:'Rebounds'}),stat('assists',{fr:'Passes',ar:'تمريرات حاسمة',en:'Assists'}),stat('steals',{fr:'Interceptions',ar:'قطع الكرة',en:'Steals'}),stat('fg_pct',{fr:'Aux tirs',ar:'نسبة التسديد',en:'Field goals'},false),stat('tp_pct',{fr:'À 3 points',ar:'الرميات الثلاثية',en:'Three-pointers'},false),stat('ts_pct',{fr:'True shooting',ar:'التسديد الحقيقي',en:'True shooting'},false)]},
  note:pick({fr:'Moyennes par match · feuilles de match officielles',ar:'المعدلات في المباراة · أوراق المباريات الرسمية',en:'Per-game averages · official box scores'})};
}
function homeCard(kind){
 if(kind==='player')return playerCard();
 const {sm,table:rows}=homeCache,base=cardBase(),sub=pick({fr:'Journée ',ar:'الجولة ',en:'Matchday '})+sm.round,num=v=>Number.isFinite(v)?fmt(v,0):'—';
 const official=pick({fr:'Évaluation FIBA · feuilles de match officielles',ar:'تقييم FIBA · أوراق المباريات الرسمية',en:'FIBA efficiency · official box scores'}),evalText=pick({fr:'ÉVAL',ar:'التقييم',en:'EFF'});
 if(kind==='results')return {...base,title:pick({fr:'Résultats',ar:'النتائج',en:'Results'}),subtitle:sub,games:sm.games.map(g=>({home:cardTeam(g.home_team),away:cardTeam(g.away_team),homeScore:g.home_score,awayScore:g.away_score}))};
 if(kind==='highlight'){const h=highlightOf(sm);if(!h)return null;const {x,opp,home}=h;
  return {...base,title:x.name,subtitle:pick({fr:'Temps fort',ar:'نجم الجولة',en:'Top performance'})+' · '+sub+' · '+x.team+(home?' vs ':' @ ')+opp,player:{team:cardTeam(x.team),main:[num(x.eval),pick({fr:'d’évaluation',ar:'التقييم',en:'efficiency'})],stats:[[num(x.points),pick({fr:'Points',ar:'نقاط',en:'Points'})],[num(x.reb),pick({fr:'Rebonds',ar:'متابعات',en:'Rebounds'})],[num(x.assists),pick({fr:'Passes',ar:'تمريرات حاسمة',en:'Assists'})]]},note:official}}
 if(kind==='top')return sm.top.length?{...base,title:pick({fr:'Top 5 de la journée',ar:'أفضل 5 لاعبين',en:'Top 5 players'}),subtitle:sub,ranking:{unit:evalText,rows:sm.top.map(p=>({team:cardTeam(p.team),name:p.name,sub:p.team+' · '+num(p.points)+' '+t('PTS')+' · '+num(p.reb)+' '+t('REB')+' · '+num(p.assists)+' '+t('PD'),value:num(p.eval)}))},note:official}:null;
 return {...base,title:pick({fr:'Classement',ar:'الترتيب',en:'Standings'}),subtitle:pick({fr:'Après la journée ',ar:'بعد الجولة ',en:'After matchday '})+Math.max(...sm.rounds),table:{cut:rows.length>PLAYOFF_SPOTS?PLAYOFF_SPOTS:0,cutLabel:'Play-offs',columns:pick({fr:['V','D','DIFF'],ar:['فوز','خسارة','الفارق'],en:['W','L','DIFF']}),rows:rows.slice(0,12).map(r=>({team:cardTeam(r.team),w:r.w,l:r.l,diff:Number.isFinite(r.diff)?(r.diff>0?'+':'')+fmt(r.diff,1):'—'}))},note:pick({fr:'Différentiel moyen par match',ar:'معدل فارق النقاط في المباراة',en:'Average point differential per game'})};
}
document.addEventListener('click',async e=>{
 const g=e.target.closest('[data-game]');if(g&&data){tab='game';state.game=g.dataset.game;state.gameView='detail';const x=data.matches.find(x=>String(x.id)===state.game);if(x&&state.team!=='all'&&x.home_team!==state.team&&x.away_team!==state.team)state.team='all';render();scrollTo(0,0);return}
 const b=e.target.closest('[data-share]');if(!b||(!homeCache&&b.dataset.share!=='player'))return;
 const label=b.textContent;b.disabled=true;b.textContent=t('Image en cours…');
 try{const card=homeCard(b.dataset.share);if(!card)throw Error('vide');const name=b.dataset.share==='player'?'hoopsalla-'+state.player.replace(/[^a-z0-9]+/gi,'-').toLowerCase():'hoopsalla-'+b.dataset.share+'-j'+homeCache.sm.round;const r=await shareCard(card,name+'.png');b.textContent=r==='downloaded'?t('Image téléchargée'):label}catch{b.textContent=t('Échec, réessayer')}finally{b.disabled=false;setTimeout(()=>{if(b.isConnected)b.textContent=label},2500)}
});
// ---- Langue (français / arabe / anglais) ----
const FOOTER={en:'HoopSalla • Official FIBA box scores. Identities and coverage are still evolving. Missing numbers are never replaced by zero.',fr:'HoopSalla • Données issues des feuilles de match officielles (FIBA). Identités et couverture évolutives. Les chiffres manquants ne sont pas remplacés par zéro.',ar:'هوب سلة • إحصائيات أوراق المباريات الرسمية (FIBA). الهويات والتغطية في تطوّر مستمر. الأرقام الغائبة لا تُعوَّض بصفر.'};
// Slogans de la plateforme de marque HoopSalla.
const SLOGAN={fr: 'Le basket arabe en chiffres', ar: 'كرة السلة العربية بالأرقام', en: 'Arab basketball by the numbers'};
const SLOGAN_START={fr: 'On commence par la Tunisie', ar: 'نبدأ من تونس', en: 'Starting with Tunisia'};
const SLOGAN_PRO={fr:'Voir le match avant qu’il commence',ar:'شاهد المباراة قبل أن تبدأ',en:'See the game before it starts'};
function applyLang(){
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 document.querySelectorAll('[data-tab]').forEach(b=>{b.textContent=t(titles[b.dataset.tab])});
 document.querySelectorAll('.nav-menu-btn').forEach(b=>{b.querySelector('span').textContent=t(b.dataset.menu==='pro'?'HoopSalla Pro':'Plus')});
 document.querySelectorAll('.brand-name').forEach(b=>{b.textContent=lang==='ar'?'هوب سلة':'hoopsalla'});
 $('brand-tag').textContent=$('foot-slogan').textContent=pick(SLOGAN); $('foot-start').textContent=pick(SLOGAN_START);
 $('login-title').textContent=pick(SLOGAN_PRO);$('login-intro').textContent=pick({fr:'Connectez-vous pour préparer vos matchs : scouting, coaching, impact collectif et modèles.',ar:'سجّلوا الدخول لتحضير مبارياتكم: تحليل المنافس والتدريب والتأثير الجماعي والنماذج.',en:'Sign in to prepare your games: scouting, coaching, team impact and models.'});
 document.querySelectorAll('.admin-link').forEach(a=>{a.textContent=t('Administration')});
 document.querySelectorAll('[data-lang]').forEach(b=>{const on=b.dataset.lang===lang;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});
 $('footer-text').textContent=FOOTER[lang]+' ';$('method-link').textContent=t('Méthode');$('privacy-link').textContent=t('Confidentialité');$('report-error').textContent=pick({fr:'Signaler une erreur',ar:'الإبلاغ عن خطأ',en:'Report an error'});
 $('login-back').textContent=t('Retour aux stats publiques');$('login-submit').textContent=t('Se connecter');$('password-label').textContent=t('Mot de passe');$('email-label').textContent=t('E-mail du compte');$('login-hint').textContent=t('Compte club, recruteur ou média : e-mail et mot de passe. Accès pro partagé : mot de passe seul.');
 document.querySelector('.skip').textContent=t('Aller au contenu');
 const NAV={home:'Journée',game:'Matchs',fans:'Fans',standings:'Classement',more:'Plus'};document.querySelectorAll('#bottom-nav [data-nav]').forEach(b=>{b.querySelector('span').textContent=t(NAV[b.dataset.nav])});$('bottom-nav').setAttribute('aria-label',t('Navigation mobile'));
 {const sb=$('search-btn'),lbl=t('Rechercher');sb.querySelector('span').textContent=lbl;sb.setAttribute('aria-label',lbl);$('search-title').textContent=lbl;$('search-close').textContent=t('Fermer');$('search-input').placeholder=t('Club, joueur ou match (ex. JSK, Ben…)');document.querySelector('label[for=search-input]').textContent=t('Club, joueur ou match')}
 $('private-note').textContent=pick({fr:'Les statistiques publiques ne sont pas encore ouvertes. Cet espace est réservé aux comptes HoopSalla Pro : connectez-vous ci-dessous.',ar:'الإحصائيات العامة غير مفتوحة بعد. هذا الفضاء مخصّص لحسابات هوب سلة برو: سجّلوا الدخول أدناه.',en:'Public stats are not open yet. This area is for HoopSalla Pro accounts: sign in below.'});
 translateDocument();
 if(betaCache)paintBeta();
}
document.querySelectorAll('[data-lang]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.lang===lang)return;setLang(b.dataset.lang);applyLang();if(data&&!$('dashboard').hidden)render()}));
applyLang();
// ---- Accès public / espace pro ----
function proLockScreen(){
 if(lang==='en')return '<section class="panel pro-lock"><p class="eyebrow">HoopSalla Pro</p><h2>'+esc(t(titles[tab]))+' is reserved for clubs and staff</h2><p>Scouting, Coaching, Team impact, pre-game win probability and win factors are part of HoopSalla Pro. Standings, stats, leaders, player and team pages, games and the glossary are open to everyone.</p><button type="button" data-pro-login="1">'+t('Se connecter à HoopSalla Pro')+'</button></section>';
 if(lang==='ar')return '<section class="panel pro-lock"><p class="eyebrow">'+t('HoopSalla Pro')+'</p><h2>'+esc(t(titles[tab]))+' مخصّص للأندية والإطارات الفنية</h2><p>تحليل المنافس والتدريب والتأثير الجماعي واحتمال الفوز قبل المباراة وعوامل الفوز جزء من هوب سلة برو. الترتيب والإحصائيات والمتصدرون وبطاقات اللاعبين والفرق والمباريات وفضاء المشجعين والمعجم مفتوحة للجميع.</p><button type="button" data-pro-login="1">'+t('Se connecter à HoopSalla Pro')+'</button></section>';
 return '<section class="panel pro-lock"><p class="eyebrow">HoopSalla Pro</p><h2>'+esc(titles[tab])+' est réservé aux clubs et aux staffs</h2><p>Scouting, Coaching, Impact collectif, probabilité avant match et facteurs de victoire font partie de HoopSalla Pro. Classement, stats, leaders, fiches joueurs et équipes, matchs, espace fans et lexique restent ouverts à tous.</p><button type="button" data-pro-login="1">Se connecter à HoopSalla Pro</button></section>';
}
function syncAccess(){
 const pub=access==='public',club=access==='club';
 document.querySelectorAll('[data-tab]').forEach(b=>{const locked=lockedTab(b.dataset.tab);b.classList.toggle('locked',locked);if(locked)b.title=t(club?'Formule Performance':'HoopSalla Pro');else b.removeAttribute('title')});
 // Administration : espace séparé (/administration.html, mot de passe administrateur). Le site n'en montre
 // que le lien de retour, à l'administrateur seulement ; jamais à un compte club ni au mot de passe pro.
 document.querySelectorAll('.admin-link').forEach(a=>{a.hidden=access!=='admin'});
 $('logout').textContent=t(pub?'HoopSalla Pro':'Déconnexion');
 const badge=$('access-badge');
 badge.textContent=club?(account?.name??t('HoopSalla Pro')):t(pub?'Accès public':access==='admin'?'Administration':'HoopSalla Pro');badge.className='access-badge '+(pub?'public':'pro')+(club?' club':'')+(access==='admin'?' admin':'');badge.hidden=pub;document.body.classList.toggle('is-public',pub);document.querySelectorAll('.nav-login').forEach(b=>{b.hidden=!pub;b.textContent=t('Se connecter')});
 if(club){badge.setAttribute('role','button');badge.tabIndex=0;badge.dataset.goto='account';badge.title=t('Mon compte')}else{badge.removeAttribute('role');badge.removeAttribute('tabindex');delete badge.dataset.goto;badge.removeAttribute('title')}
}
const PLAN_NAMES={essentiel:'Essentiel',performance:'Performance',recruteur:'Recruteur',media:'Médias',pilote:'Pilote'};
const ROLE_NAMES={responsable:'Responsable du compte',entraineur:'Entraîneur',analyste:'Analyste',dirigeant:'Dirigeant'};
function planLockScreen(){
 return '<section class="panel pro-lock"><p class="eyebrow">'+esc(t('Formule Performance'))+'</p><h2>'+esc(t(titles[tab]))+'</h2><p>'+esc(pick({fr:'Le coaching (facteurs de victoire, leviers) et les modèles de probabilité font partie de la formule Performance. Votre formule actuelle : ',ar:'التدريب (عوامل الفوز) ونماذج الاحتمالات جزء من باقة Performance. باقتك الحالية: ',en:'Coaching (win factors, levers) and probability models are part of the Performance plan. Your current plan: '})+t(PLAN_NAMES[account?.plan]??account?.plan??''))+'.</p><button type="button" data-goto="account">'+esc(t('Mon compte'))+'</button></section>';
}
function accountScreen(){
 const a=account??{},row=(k,v)=>'<tr><th>'+esc(t(k))+'</th><td>'+esc(v??'—')+'</td></tr>';
 const until=a.ends_on?new Date(a.ends_on+'T12:00:00Z').toLocaleDateString(locale(),{day:'numeric',month:'long',year:'numeric'}):t('Sans date de fin');
 return '<section class="panel account"><h2>'+esc(a.name??t('Mon compte'))+'</h2><div class="table-wrap"><table class="account-table"><tbody>'+row('Formule',t(PLAN_NAMES[a.plan]??a.plan))+row('Valable jusqu’au',until)+row('Rôle',t(ROLE_NAMES[a.role]??a.role))+row('E-mail',a.email)+'</tbody></table></div>'+
  '<h3>'+esc(t('Changer le mot de passe'))+'</h3><form id="password-form" class="account-form"><label for="new-password">'+esc(t('Nouveau mot de passe (10 caractères au moins)'))+'</label><input id="new-password" type="password" minlength="10" maxlength="128" required autocomplete="new-password"><button type="submit">'+esc(t('Enregistrer'))+'</button><p id="password-note" role="status"></p></form></section>';
}
function showDashboard(json,level,header,warm=false){
 data=withEvaluation(json);account=level==='club'?(json.account??account):null;adsConfig(site,level);setTeamCodes([...(json.teams||[]).map(x=>x.code),...Object.keys(CLUB_COLORS)]);access=level;auth=header;document.body.classList.remove('private');$('private-note').hidden=true;modelCache.clear();if(!warm)resetCaches();$('login-error').textContent='';$('boot').hidden=true;$('login').hidden=true;$('dashboard').hidden=false;loadHash();render();
}
// ÉVAL : une seule règle pour tous les écrans. Valeur de la feuille si présente, sinon recalcul FIBA
// (home.js) marqué efficiency_computed ; inconnue si une composante manque, jamais remplacée par zéro.
function withEvaluation(json){
 if(!Array.isArray(json?.playerStats))return json;
 return {...json,playerStats:json.playerStats.map(r=>Number.isFinite(r.efficiency)?r:{...r,efficiency:evaluation(r),efficiency_computed:evaluation(r)!=null})};
}
// Tableaux et graphiques qui défilent horizontalement : atteignables au clavier et nommés.
function labelScrollers(){const used=new Map();for(const w of document.querySelectorAll('#content .table-wrap,#content .viz-wrap,#content .fan-courts')){
 const over=w.scrollWidth>w.clientWidth+2;
 if(!over){if(w.dataset.scroll){w.removeAttribute('tabindex');w.removeAttribute('role');w.removeAttribute('aria-label');delete w.dataset.scroll}continue}
 const h=w.closest('section,.panel')?.querySelector('h2,h3')?.textContent?.trim()||t('Tableau'),k=used.get(h)??0;used.set(h,k+1);
 // Chaque région porte un nom distinct (titre du bloc, numéroté s'il se répète).
 w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label',h+(k?' ('+(k+1)+')':'')+' · '+t('défilement horizontal'));w.dataset.scroll='1'}}
{let raf=0;const q=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(labelScrollers)};new MutationObserver(q).observe($('content'),{childList:true,subtree:true});addEventListener('resize',q)}
// Filtres repliés dans un résumé (compétition · saison · phase) avec « Réinitialiser » : dépliés par défaut
// sur grand écran, repliés sur téléphone et sur l'accueil. Le choix du visiteur est gardé jusqu'au rechargement.
let foldOpen=null;
const RESET_KEYS=['competition','season','phase','round','team','player','opponent','opponent2','min','entity','mode','gcat','fanRound','scoutOpp','game'];
function foldFilters(html){
 if(!html)return '';
 const open=tab==='home'?false:foldOpen??matchMedia('(min-width:1001px)').matches;
 const bits=[compShort(),state.season,state.phase!=='all'?phaseLabel(state.phase):null].filter(Boolean);
 return '<details class="filters-fold"'+(open?' open':'')+'><summary>'+esc(t('Filtres'))+' · '+bits.map(x=>'<bdi>'+esc(x)+'</bdi>').join(' · ')+'</summary><div class="filters-body">'+html+'<button type="button" class="secondary filters-reset" data-filters-reset>'+esc(t('Réinitialiser'))+'</button></div></details>';
}
document.addEventListener('toggle',e=>{if(e.target.matches?.('#filters details.filters-fold')&&tab!=='home')foldOpen=e.target.open},true);
document.addEventListener('click',e=>{if(!e.target.closest('[data-filters-reset]')||!data)return;for(const k of RESET_KEYS)state[k]=STATE0[k];render();$('filters').querySelector('summary')?.focus()});
// Menus « Plus » et « Espace pro » de l'en-tête (grand écran) : ouverture au clic, fermeture au clic extérieur et à Échap.
function closeMenus(except){document.querySelectorAll('.nav-menu').forEach(x=>{if(x===except)return;const b=x.querySelector('.nav-menu-btn');b.setAttribute('aria-expanded','false');x.querySelector('.nav-drop').hidden=true})}
document.addEventListener('click',e=>{const b=e.target.closest('.nav-menu-btn');if(b){const x=b.closest('.nav-menu'),d=x.querySelector('.nav-drop'),open=d.hidden;closeMenus(x);d.hidden=!open;b.setAttribute('aria-expanded',String(open));if(open)d.querySelector('button:not([hidden]),a:not([hidden])')?.focus();return}
 if(!e.target.closest('.nav-drop'))closeMenus()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const d=[...document.querySelectorAll('.nav-drop')].find(x=>!x.hidden);if(!d)return;closeMenus();d.closest('.nav-menu').querySelector('.nav-menu-btn').focus()});
function showLogin(){
 $('boot').hidden=true;$('dashboard').hidden=true;$('login').hidden=false;$('login-back').hidden=!publicOpen;$('password').focus?.();
 // Accès public fermé (/api/stats demande une connexion) : état privé clair, navigation des outils masquée.
 // Réseau coupé ou serveur en panne : message distinct avec « Réessayer », jamais confondu avec l'accès privé.
 const down=(networkDown||serverDown)&&!publicOpen&&!data;
 document.body.classList.toggle('private',!publicOpen&&!data);$('private-note').hidden=!(!publicOpen&&!data)||down;
 let n=$('offline-note');
 if(down){if(!n){n=document.createElement('div');n.id='offline-note';n.className='notice';n.setAttribute('role','alert');$('private-note').after(n)}
  n.innerHTML='<p>'+esc(t(networkDown?'Connexion impossible : vérifie ton réseau puis réessaie.':'Le serveur ne répond pas pour le moment. Réessaie dans un instant.'))+'</p><button type="button" id="retry-load">'+esc(t('Réessayer'))+'</button>';n.hidden=false}
 else if(n)n.hidden=true;
}
document.addEventListener('click',async e=>{if(!e.target.closest('#retry-load'))return;e.target.disabled=true;networkDown=serverDown=false;if(!(await openPublic()))showLogin()});
// Au chargement : l'espace public est essayé sans mot de passe ; sinon, écran de connexion.
function resetCaches(){resetFans();resetProfiles();resetNews()}
// Logos, calendrier et articles se chargent en même temps que les stats : la page s'affiche une seule fois, complète.
// Un service lent ne bloque pas l'ouverture : au-delà de WARM_MS après les stats, il complétera la page ensuite.
const WARM_MS=1500;
const warmFonts=()=>Promise.all([...['500','600','700','800'].map(w=>w+' 16px Barlow'),'700 16px "Barlow Condensed"','800 16px "Barlow Condensed"',...(lang==='ar'?['400','600','700','800'].map(w=>w+' 16px Cairo'):[])].map(f=>document.fonts.load(f,lang==='ar'?'هوب سلة 1':undefined)));
async function openPublic(){
 resetCaches();loadHash();const warm=Promise.allSettled([warmProfiles(),warmFans(state.season,tab==='fans'),loadNews().done,warmFonts()]);
 let r;try{r=await fetch('/api/stats')}catch{networkDown=true;return false}
 networkDown=false;
 try{
  if(r.status===401){const b=await betaState(true);if(b.required&&!b.admitted){showBetaGate();return true}}
  if(!r.ok)return r.status===401||r.status===403?false:(serverDown=r.status>=500,false);
  const json=await r.json();if(json?.access!=='public'||!Array.isArray(json.matches))return false;
  await Promise.race([warm,new Promise(done=>setTimeout(done,WARM_MS))]);
  publicOpen=true;showDashboard(json,'public','',true);return true;
 }catch{return false}
}
// ---- Bêta privée : code testeur, bandeau « Bêta » et avis des testeurs (public/beta.js, /api/beta) ----
function showBetaGate(){
 const g=$('beta-gate');$('boot').hidden=true;$('dashboard').hidden=true;$('login').hidden=true;document.body.classList.add('private');
 g.innerHTML=betaGateHtml();g.querySelectorAll('[data-beta-lang]').forEach(b=>{const on=b.dataset.betaLang===lang;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});g.hidden=false;$('beta-code').focus?.();
}
document.addEventListener('submit',async e=>{if(e.target.id!=='beta-form')return;e.preventDefault();const input=$('beta-code'),note=$('beta-error'),b=e.target.querySelector('button');b.disabled=true;note.textContent=betaText('gateWait');
 try{await submitCode(input.value);input.value='';$('beta-gate').hidden=true;if(!(await openPublic()))showLogin()}catch(err){note.textContent=err.message;input.select?.()}finally{b.disabled=false}});
document.addEventListener('click',e=>{
 const l=e.target.closest('[data-beta-lang]');if(l){setLang(l.dataset.betaLang);applyLang();showBetaGate();return}
 if(e.target.closest('[data-beta-pro]')){$('beta-gate').hidden=true;$('login-error').textContent='';showLogin();return}
 if(e.target.closest('[data-beta-feedback]')){const d=$('beta-dialog');d.innerHTML=feedbackDialogHtml();d.dir=lang==='ar'?'rtl':'ltr';d.showModal?.();$('beta-message').focus?.();return}
 if(e.target.closest('[data-beta-close]')){$('beta-dialog').close?.()}
});
document.addEventListener('submit',async e=>{if(e.target.id!=='beta-feedback-form')return;e.preventDefault();const f=e.target,note=$('beta-feedback-note'),b=$('beta-send');
 const kind=f.querySelector('input[name=beta-kind]:checked')?.value||BETA_KINDS[0][0];b.disabled=true;note.textContent=betaText('sending');
 try{await sendFeedback({kind,message:$('beta-message').value,contact:$('beta-contact').value,page:(titles[tab]?titles[tab]+' · ':'')+location.pathname+location.search+location.hash},auth?{Authorization:auth}:{});
  note.textContent=betaText('thanks');f.querySelector('textarea').value='';setTimeout(()=>$('beta-dialog').close?.(),1600)}catch(err){note.textContent=err.message}finally{b.disabled=false}});
// Bandeau « Bêta » : visible pour tous les accès (public, clubs, pro) tant que la bêta est active.
function paintBeta(){const bar=$('beta-bar'),on=Boolean(betaCache?.beta);bar.hidden=!on;if(on){bar.innerHTML=betaBarHtml();bar.setAttribute('aria-label',betaText('gateEyebrow'))}}
betaState().then(s=>{betaCache=s;paintBeta()});
// ---- Comptes de l'espace pro (organisations abonnées) ----
// Seul le jeton de renouvellement est gardé dans le navigateur (localStorage) ; le jeton d'accès reste en mémoire.
// Réglages publics du site (publicité, contact, mesure d'audience) : lus une fois au chargement.
let site=null;fetch('/api/site').then(r=>r.ok?r.json():null).catch(()=>null).then(s=>{site=s;loadAnalytics(s);if(data&&adsConfig(s,access)&&!$('dashboard').hidden)render();return s});
const SESSION_KEY='btn-session';let session=null,refreshTimer=0;
async function authCall(body,token){let r;try{r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),cache:'no-store'})}catch{throw Error(t('Réseau indisponible : vérifie ta connexion.'))}let j=null;try{j=await r.json()}catch{}if(!r.ok)throw Error(j?.error?t(j.error):t('Erreur serveur')+' ('+r.status+').');return j}
function keepSession(s){session=s;try{if(s)localStorage.setItem(SESSION_KEY,JSON.stringify({refresh_token:s.refresh_token}));else localStorage.removeItem(SESSION_KEY)}catch{}clearTimeout(refreshTimer);if(s?.expires_at){const ms=Math.max(30000,s.expires_at*1000-Date.now()-120000);refreshTimer=setTimeout(async()=>{try{const n=await authCall({action:'refresh',refresh_token:session.refresh_token});keepSession(n);if(access==='club'){auth='Bearer '+n.access_token;account=n.account}}catch{}},ms)}}
async function openClub(s){
 keepSession(s);const header='Bearer '+s.access_token;let r;try{r=await fetch('/api/stats',{headers:{Authorization:header},cache:'no-store'})}catch{throw Error(t('Réseau indisponible : vérifie ta connexion.'))}
 let json=null;try{json=await r.json()}catch{}
 if(!r.ok||!json||!Array.isArray(json.matches))throw Error(json?.error?t(json.error):t('Réponse inattendue du serveur.'));
 showDashboard({...json,account:json.account??s.account},'club',header);
}
// Site ouvert depuis l'administration (même onglet) : tous les accès, avec le mot de passe administrateur.
async function openAdmin(header){
 let r;try{r=await fetch('/api/stats',{headers:{Authorization:header},cache:'no-store'})}catch{return false}
 const json=await r.json().catch(()=>null);
 if(!r.ok||json?.access!=='admin'||!Array.isArray(json.matches)){if(r.status===401)adminLogout();return false}
 showDashboard(json,'admin',header);return true;
}
// Au chargement : session d'administration -> site complet ; session club gardée -> espace pro du club ; sinon espace public.
// Pendant ce temps, seul l'écran de chargement (#boot) est visible : la connexion ne s'affiche que si elle est nécessaire.
async function start(){
 const admin=savedAdmin();if(admin&&await openAdmin(admin))return;
 let saved=null;try{saved=JSON.parse(localStorage.getItem(SESSION_KEY)||'null')}catch{}
 if(saved?.refresh_token){try{await openClub(await authCall({action:'refresh',refresh_token:saved.refresh_token}));return}catch{keepSession(null)}}
 if(!(await openPublic()))showLogin();
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const email=$('email').value.trim(),password=$('password').value;$('password').value='';$('login-error').textContent=t('Connexion…');const button=e.target.querySelector('button[type=submit]');button.disabled=true;try{
 if(email){await openClub(await authCall({action:'login',email,password}));$('page-title').focus?.();return}
 // Sans e-mail : mot de passe administrateur du site.
 const bytes=new TextEncoder().encode('basketball:'+password);
 const header='Basic '+btoa(String.fromCharCode(...bytes));let r;try{r=await fetch('/api/stats',{headers:{Authorization:header},cache:'no-store'})}catch{throw Error('Réseau indisponible : vérifie ta connexion.')}
 let json=null;try{json=await r.json()}catch{}
 if(!r.ok)throw Error({401:'Mot de passe incorrect.',503:'Configuration serveur manquante : vérifier les variables d’environnement Vercel.',502:'Base de données injoignable pour le moment (Supabase en pause ou indisponible).'}[r.status]??(json?.error||'Erreur serveur ('+r.status+').'));
 if(!json||!Array.isArray(json.matches))throw Error('Réponse inattendue du serveur.');
 showDashboard(json,'pro',header);$('page-title').focus?.();
 }catch(err){$('login-error').textContent=err.message;showLogin()}finally{button.disabled=false}});
$('logout').addEventListener('click',async()=>{
 if(access==='public'){$('login-error').textContent='';showLogin();return}
 if(access==='club'&&session){const tk=session.access_token;keepSession(null);authCall({action:'logout'},tk).catch(()=>{})}
 if(access==='admin')adminLogout();
 data=null;auth='';access='';account=null;modelCache.clear();$('content').replaceChildren();$('filters').replaceChildren();
 if(publicOpen&&await openPublic())return;
 try{history.replaceState(null,'',location.pathname)}catch{};$('dashboard').hidden=true;$('login').hidden=false;$('login-back').hidden=true;
});
document.addEventListener('submit',async e=>{if(e.target.id!=='password-form')return;e.preventDefault();const f=e.target,note=$('password-note'),pw=$('new-password').value;$('new-password').value='';const b=f.querySelector('button');b.disabled=true;note.textContent=t('Connexion…');try{await authCall({action:'password',password:pw},session?.access_token);note.textContent=t('Mot de passe enregistré.')}catch(err){note.textContent=err.message}finally{b.disabled=false}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.id==='access-badge'&&e.target.dataset.goto){e.preventDefault();e.target.click()}});
$('login-back').addEventListener('click',()=>{if(data&&access==='public'){$('login').hidden=true;$('dashboard').hidden=false;render()}else openPublic()});
document.addEventListener('click',e=>{const g=e.target.closest('[data-goto]');if(g&&data){e.preventDefault();tab=g.dataset.goto;state.article='';render();scrollTo(0,0)}});
document.addEventListener('click',e=>{if(e.target.closest('[data-pro-login],[data-nav-login]')){closeMenus();closeMore();$('login-error').textContent='';showLogin()}});
// Actualités : contexte de rendu (matchs, blasons, scores masqués) et clics propres à la rubrique.
function newsCtx(){return {state,matches:data?.matches??[],teamName,crest,logo:teamLogo,hideScores,charts:id=>{const f=factsOf(id);return f?matchCharts(f,{color:pairColor,lang}):''},spark:id=>sparkline(factsOf(id),pairColor),recapCharts:no=>roundCharts(roundRecap(no),{color:c=>clubColor(c),lang})}}
// Analyses de matchs : faits et textes calculés une fois par jeu de données (feuilles validées uniquement).
const pairColor=(c,o)=>o&&clubColor(c)===clubColor(o)?against(o):clubColor(c);
let storyData=null,storyFacts=new Map(),storyText=new Map();
function factsOf(id){if(!data)return null;if(storyData!==data){storyData=data;storyFacts=new Map();storyText=new Map()}
 if(!storyFacts.has(id)){const g=data.matches.find(x=>x.id===id);storyFacts.set(id,g?.verified?matchFacts(g,data.teamStats,data.playerStats,data.links):null)}return storyFacts.get(id)}
// Une analyse par match validé de la saison affichée (la plus récente d'abord) ; un article rédigé sur le même match la remplace.
function generatedAnalyses(){
 if(!data)return [];const out=[],used=new Set();
 for(const g of data.matches){
  if(!g.verified||g.season_code!==state.season||g.status&&g.status!=='final')continue;
  const f=factsOf(g.id);if(!f)continue;
  if(!storyText.has(g.id)){const siblings=data.matches.filter(x=>x.verified&&x.season_code===g.season_code&&x.round_no===g.round_no).map(x=>factsOf(x.id)).filter(Boolean);storyText.set(g.id,writeAnalysis(f,{siblings}))}const x=storyText.get(g.id);
  let slug=('analyse-j'+g.round_no+'-'+g.home_team+'-'+g.away_team).toLowerCase().replace(/[^a-z0-9-]/g,'');if(used.has(slug))slug+='-'+String(g.id).slice(0,6).toLowerCase();used.add(slug);
  out.push({slug,kind:'analyse',origin:'feuille',author:'',match_id:g.id,team_codes:[g.home_team,g.away_team],season_code:g.season_code,round_no:g.round_no,published_at:(g.played_on||'2000-01-01')+'T21:00:00.000Z',updated_at:(g.played_on||'2000-01-01')+'T21:00:00.000Z',sources:[],
   title_fr:x.fr.title,summary_fr:x.fr.summary,body_fr:x.fr.body,title_ar:x.ar.title,summary_ar:x.ar.summary,body_ar:x.ar.body,title_en:x.en.title,summary_en:x.en.summary,body_en:x.en.body});
 }
 return out;
}
// Un bilan par journée de la saison affichée (au moins deux feuilles validées), publié après le dernier match.
let roundData=null,roundCache=new Map();
function roundRecap(no){if(roundData!==data){roundData=data;roundCache=new Map()}
 if(!roundCache.has(no)){const games=data.matches.filter(g=>g.season_code===state.season&&g.round_no===no);
  const facts=games.filter(g=>g.verified&&(!g.status||g.status==='final')).map(g=>factsOf(g.id));
  // Classement : feuilles importées + résultats externes des matchs sans feuille (comme la page Classement).
  const known=new Set(data.matches.map(gameKey)),ext=(data.externalResults??[]).filter(e=>e.season_code===state.season&&!known.has(gameKey(e)));
  roundCache.set(no,roundFacts(no,facts,[...games,...ext.filter(e=>e.round_no===no)],[...data.matches.filter(g=>g.season_code===state.season),...ext]))}
 return roundCache.get(no)}
function generatedRecaps(){
 if(!data)return [];const rounds=[...new Set(data.matches.filter(g=>g.season_code===state.season&&g.verified&&Number.isInteger(g.round_no)).map(g=>g.round_no))],out=[];
 const cards=fixturesState(state.season).status==='ok'?matchday().cards:[];
 for(const no of rounds){const r0=roundRecap(no);if(!r0)continue;
  // Matchs de la journée : joués et programmés (calendrier), pour signaler un bilan provisoire.
  const r={...r0,played:Math.max(r0.played,cards.filter(c=>c.round_no===no).length)};const x=writeRoundAnalysis(r),at=(r.date||'2000-01-01')+'T22:30:00.000Z';
  out.push({slug:('bilan-j'+no+'-'+state.season).toLowerCase().replace(/[^a-z0-9-]/g,''),kind:'bilan',origin:'feuille',author:'',recap:no,round_no:no,season_code:state.season,team_codes:[],published_at:at,updated_at:at,sources:[],
   title_fr:x.fr.title,summary_fr:x.fr.summary,body_fr:x.fr.body,title_ar:x.ar.title,summary_ar:x.ar.summary,body_ar:x.ar.body,title_en:x.en.title,summary_en:x.en.summary,body_en:x.en.body})}
 return out}
window.NewsFeed?.register(()=>[...generatedRecaps(),...generatedAnalyses()]);
initNews({rerender:()=>{if(data&&!$('dashboard').hidden){const y=scrollY;render();scrollTo(0,y)}},getAuth:()=>auth});
document.addEventListener('click',e=>{if(!data)return;
 const a=e.target.closest('[data-article]');if(a&&!(e.ctrlKey||e.metaKey||e.shiftKey)){e.preventDefault();tab='news';state.article=a.dataset.article;render();scrollTo(0,0);$('page-title').focus?.({preventScroll:true});return}
 if(e.target.closest('[data-news-back]')){state.article='';render();scrollTo(0,0);return}
 if(newsClick(e,newsCtx()))render()});
initProfiles({rerender:()=>{if(data){const y=scrollY;render();scrollTo(0,y)}},getAuth:()=>auth});
// Navigation mobile : Journée / Matchs / Fans / Classement / Plus (les autres onglets dans une feuille).
function openTab(k){if(!data||!titles[k])return;if(k==='game'&&tab==='game')state.gameView='board';tab=k;state.article='';state.opponent='';state.opponent2='';state.fixture='';closeMore(true);render();scrollTo(0,0)}
function closeMore(nav){const m=$('more-sheet');if(m&&!m.hidden){m.hidden=true;sheetClosed(nav);setInert(false);$('more-backdrop').hidden=true;document.querySelector('#bottom-nav [data-nav="more"]')?.setAttribute('aria-expanded','false')}}
document.addEventListener('click',e=>{const n=e.target.closest('#bottom-nav [data-nav]'),mt=e.target.closest('#more-sheet [data-more]'),bd=e.target.closest('#more-backdrop');
 if(n){if(n.dataset.nav!=='more'){openTab(n.dataset.nav);return}const m=$('more-sheet'),open=m.hidden;
  if(open){const mb=k=>'<button type="button" data-more="'+k+'"'+(lockedTab(k)?' class="locked"':'')+'>'+esc(t(titles[k]))+(lockedTab(k)?' <small>'+esc(t(access==='club'?'Formule Performance':'HoopSalla Pro'))+'</small>':'')+'</button>';
   m.innerHTML='<div class="search-head"><h2>'+esc(t('Plus'))+'</h2><button type="button" class="secondary" data-more-close>'+esc(t('Fermer'))+'</button></div><div class="more-grid">'+['team','player','leader','news','glossary','method'].map(mb).join('')+'</div>'+(access==='public'?'<button type="button" class="more-pro" data-pro-login="1"><b>'+esc(t('HoopSalla Pro'))+'</b><small>'+esc(t('Pour les clubs et les staffs'))+'</small></button>':'<h3 class="more-sub">'+esc(t('HoopSalla Pro'))+'</h3><div class="more-grid">'+['scout','coach','collective'].map(mb).join('')+'</div>')+(access==='admin'?'<h3 class="more-sub">'+esc(t('Administration'))+'</h3><a class="more-admin" href="/administration.html">'+esc(t('Administration'))+'</a>':'');m.hidden=false;$('more-backdrop').hidden=false;n.setAttribute('aria-expanded','true');setInert(true);sheetOpened();m.querySelector('[data-more]')?.focus()}else closeMore();return}
 if(mt){openTab(mt.dataset.more);return}
 if(bd||e.target.closest('[data-more-close]')){closeMore();document.querySelector('#bottom-nav [data-nav="more"]')?.focus()}});
// Fenêtres Recherche et Plus : arrière-plan inerte et focus gardé dedans (Tab, Maj+Tab), Échap ferme.
function setInert(on){for(const el of [document.querySelector('header'),document.querySelector('main'),$('bottom-nav')])if(el)el.inert=on}
document.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const d=[$('search-sheet'),$('more-sheet')].find(x=>x&&!x.hidden);if(!d)return;
 const f=[...d.querySelectorAll('button,input,a[href],select,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!f.length)return;
 const first=f[0],last=f.at(-1);if(!d.contains(document.activeElement)){e.preventDefault();first.focus();return}
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('more-sheet')?.hidden){closeMore();document.querySelector('#bottom-nav [data-nav="more"]')?.focus()}});
// Les choix personnels peuvent arriver après le calendrier. Respecter le contrôle encore actif
// et les choix déjà modifiés, sans ramener le focus si le visiteur a quitté le formulaire.
function refreshFans(){
 if(!data || !(tab==='fans'||tab==='home'||(tab==='game'&&state.gameView==='board')))return;
 const y=scrollY, active=document.activeElement;
 const form=active?.closest('form[data-fan-form="predict"],form[data-fan-form="mvp"]');
 const card=form?.closest('.fan-card');
 const changes=form ? [...form.querySelectorAll('input:checked')].filter(el=>!el.defaultChecked) : [];
 render();scrollTo(0,y);
 if(!card?.id)return;
 const next=document.getElementById(card.id)?.querySelector('form[data-fan-form]');
 if(!next || next.dataset.season!==form.dataset.season)return;
 const controls=[...next.elements];
 const equivalent=old=>controls.find(el=>el.type===old.type && el.name===old.name && el.value===old.value);
 for(const old of changes){const el=equivalent(old);if(el)el.checked=true}
 const same=equivalent(active);
 // Vote enregistré : les candidats se replient, le focus passe au bouton suivant de la carte.
 (same?.offsetParent?same:[...document.getElementById(card.id).querySelectorAll('button,summary')].find(x=>x.offsetParent))?.focus({preventScroll:true});
}
// Hauteur réelle de l'en-tête (il passe sur deux lignes selon la largeur) : les barres collantes se calent dessous.
{const h=document.querySelector('header');new ResizeObserver(()=>document.documentElement.style.setProperty('--header-h',h.offsetHeight+'px')).observe(h)}
initFans({rerender:refreshFans,getAuth:()=>auth,setView:v=>{state.fview=v;state.fixture='';refreshFans()}});
start();
