// Private review UI. No credentials or decisions persisted by the browser.
const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
const PAGE=12;
let auth='',report=null,decisions=new Map(),page=0,sim=null,busy=false;
const priority=p=>p.confidence==='haute'&&p.compact&&p.jersey&&!p.problems.length;
const blocked=p=>p.problems.length>0||p.scope!=='même équipe';
const label=p=>blocked(p)?'Bloqué':decisions.get(p.id)==='yes'?'Accepté':decisions.get(p.id)==='no'?'Refusé':'À revoir';
async function api(method='GET',body){
 const r=await fetch('/api/identity-review',{method,headers:{Authorization:auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
 const out=await r.json().catch(()=>({error:'Réponse serveur invalide'}));if(!r.ok)throw Error(out.error||('HTTP '+r.status));return out;
}
function message(s){$('review-message').textContent=s}
function invalidate(){sim=null;$('review-result').hidden=true;$('review-export').disabled=true}
function kpis(){
 const p=report.pairs,counts=[['Identités liées',report.linked+' / '+report.identities],['Lot prioritaire',p.filter(priority).length],['Décisions acceptées',[...decisions.values()].filter(x=>x==='yes').length],['Décisions refusées',[...decisions.values()].filter(x=>x==='no').length]];
 $('review-kpis').replaceChildren(...counts.map(([k,v])=>{const n=el('div',null,'review-kpi');n.append(el('span',k),el('strong',v));return n}));
}
function filters(){
 const team=$('review-team').value,conf=$('review-confidence').value,status=$('review-status').value,q=$('review-search').value.trim().toLocaleLowerCase('fr');
 return report.pairs.filter(p=>(!team||p.a.teams.includes(team)||p.b.teams.includes(team))&&(conf==='all'||conf==='priority'&&priority(p)||p.confidence===conf)&&(status==='all'||status==='pending'&&!blocked(p)&&!decisions.has(p.id)||status==='blocked'&&blocked(p)||status===decisions.get(p.id))&&(!q||[p.a.name,p.b.name,p.a.canonical,p.b.canonical,...p.a.variants,...p.b.variants,...p.a.teams,...p.b.teams].filter(Boolean).join(' ').toLocaleLowerCase('fr').includes(q)));
}
function person(p,letter){
 const n=el('section',null,'review-person');n.append(el('p','Identité '+letter+' · '+p.teams.join(' / '),'muted'),el('h3',p.name),el('p','Maillots : '+(p.jerseys.join(', ')||'non renseignés')+' · '+p.matches+' match(s)'),el('p',p.canonical?'Déjà lié à : '+p.canonical:'Non rapproché'));
 if(p.sourceUrl){const a=el('a','Ouvrir la feuille FIBA');a.href=p.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';const l=el('p');l.append(a,document.createTextNode(' · '+(p.sourceDate||'date inconnue')+' · J'+(p.sourceRound??'—')+' · n° '+(p.sourceJersey??'—')));n.append(l)}else n.append(el('p','Source vérifiée indisponible','review-block'));
 const more=el('details');more.append(el('summary','Graphies et historique'),el('p',p.variants.join(' / ')),el('p',p.appearances.map(a=>(a.season||'')+' J'+(a.round??'—')+' '+(a.date||'')).join(' · ')));n.append(more);return n;
}
function decide(p,value){if(busy||value==='yes'&&blocked(p))return;if(value==='clear')decisions.delete(p.id);else decisions.set(p.id,value);invalidate();message('Décision enregistrée dans cette session. Simule avant export.');render()}
function pairCard(p){
 const n=el('article',null,'panel review-pair'),top=el('div',null,'review-pair-top');
 top.append(el('span',label(p),'review-tag'),el('span',p.scope,'review-tag'),el('span',p.confidence,'review-tag'),el('span',(p.score*100).toFixed(1)+' % similarité','review-score'));
 const sides=el('div',null,'review-sides');sides.append(person(p.a,'A'),person(p.b,'B'));
 n.append(top,sides,el('p',p.reason,'muted'));if(blocked(p))n.append(el('p',p.problems.join(' · ')||'Inter-clubs non applicable','review-block'));
 const bottom=el('div',null,'review-pair-bottom'),actions=el('div');bottom.append(el('span',priority(p)?'Priorité : graphie + maillot':'À contrôler','muted'),actions);
 for(const [v,t,c] of [['yes','Accepter','review-yes'],['no','Refuser','review-no'],['clear','À revoir','secondary']]){
  const b=el('button',t,c);b.type='button';b.disabled=busy||v==='yes'&&blocked(p)||v==='clear'&&!decisions.has(p.id);if(v!=='clear')b.setAttribute('aria-pressed',String(decisions.get(p.id)===v));b.addEventListener('click',()=>decide(p,v));actions.append(b);
 }
 n.append(bottom);return n;
}
function render(){
 if(!report)return;kpis();const rows=filters(),last=Math.max(0,Math.ceil(rows.length/PAGE)-1);page=Math.min(page,last);$('review-count').textContent=rows.length+' / '+report.pairs.length+' paires';$('review-list').replaceChildren(...(rows.length?rows.slice(page*PAGE,(page+1)*PAGE).map(pairCard):[el('p','Aucune proposition pour ces filtres.','panel')]));$('review-page-num').textContent=(page+1)+' / '+(last+1);$('review-prev').disabled=page===0;$('review-next').disabled=page===last;$('review-simulate').disabled=busy||!decisions.size;
}
$('review-login-form').addEventListener('submit',async e=>{
 e.preventDefault();const p=$('review-password'),btn=e.currentTarget.querySelector('button');btn.disabled=true;$('review-login-error').textContent='Chargement…';
 try{auth='Basic '+btoa(String.fromCharCode(...new TextEncoder().encode('basketball:'+p.value)));report=await api();decisions=new Map();page=0;invalidate();
 $('review-team').replaceChildren(new Option('Toutes les équipes',''),...[...new Set(report.pairs.flatMap(p=>[...p.a.teams,...p.b.teams]))].sort().map(t=>new Option(t,t)));$('review-login').hidden=true;$('review-app').hidden=false;render();
 }catch(e){auth='';report=null;$('review-login-error').textContent=e.message}finally{p.value='';btn.disabled=false}
});
$('review-logout').addEventListener('click',()=>{if(decisions.size&&!confirm('Quitter la session ? Les décisions non exportées seront perdues.'))return;location.reload()});
for(const id of ['review-team','review-confidence','review-status','review-search'])$(id).addEventListener(id==='review-search'?'input':'change',()=>{if(id==='review-confidence'&&$(id).value==='bloquée')$('review-status').value='blocked';else if(id==='review-status'&&$(id).value==='blocked')$('review-confidence').value='bloquée';else if(id==='review-confidence'&&$('review-status').value==='blocked')$('review-status').value='all';else if(id==='review-status'&&$('review-confidence').value==='bloquée'&&$(id).value!=='blocked'&&$(id).value!=='all')$('review-confidence').value='all';page=0;render()});
$('review-prev').onclick=()=>{page--;render();$('review-list').scrollIntoView({block:'start'})};
$('review-next').onclick=()=>{page++;render();$('review-list').scrollIntoView({block:'start'})};
$('review-simulate').onclick=async()=>{
 if(!report||busy||!decisions.size)return;busy=true;invalidate();render();message('Contrôle des données et des groupes en cours…');
 try{const r=await api('POST',{revision:report.revision,decisions:[...decisions].map(([id,decision])=>({id,decision}))});sim=r;const n=$('review-result');n.replaceChildren(el('h2',r.ok?'Simulation sans conflit':'Simulation bloquée'),el('p',r.accepted+' paires acceptées · '+r.rejected+' refusées · '+r.newLinks+' nouveaux liens potentiels · '+r.groups+' groupes'),el('p','Aucune écriture dans Supabase.'));if(r.conflicts.length){const ul=el('ul');for(const c of r.conflicts)ul.append(el('li',[(c.players||[]).join(' / '),c.pair,(c.problems||[]).join(' ; ')].filter(Boolean).join(' — ')));n.append(ul)}
 if(r.ok&&r.links.length){const d=el('details');d.append(el('summary','Voir les liens simulés'));const ul=el('ul',null,'review-result-links');for(const l of r.links){const li=el('li',l.team+' · '+l.name+' · n° '+l.jersey+' · ');const a=el('a','source');a.href=l.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';li.append(a);ul.append(li)}d.append(ul);n.append(d)}
 n.hidden=false;$('review-export').disabled=!r.ok;message(r.ok?'Simulation réussie : export disponible.':'Corrige les décisions incompatibles puis relance.');
 }catch(e){message(e.message)}finally{busy=false;render()}
};
const csvCell=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
$('review-export').onclick=()=>{
 if(!sim?.ok||busy)return;const rows=[['decision','id_a','id_b','equipe_a','nom_a','equipe_b','nom_b','score','revision']];for(const p of report.pairs){if(decisions.has(p.id))rows.push([decisions.get(p.id)==='yes'?'oui':'non',p.a.id,p.b.id,p.a.teams.join('+'),p.a.name,p.b.teams.join('+'),p.b.name,p.score,report.revision])}
 const csv='\uFEFF'+rows.map(r=>r.map(csvCell).join(';')).join('\n')+'\n';const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=url;a.download='basketball-tn-validation.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message('CSV exporté. Il contient des identités : conserve-le en privé.');
};
function parseCsv(s){const rows=[];let row=[],v='',quoted=false;s=s.replace(/^\uFEFF/,'');for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){v+='"';i++}else if(c==='"')quoted=false;else v+=c}else if(c==='"')quoted=true;else if(c===';'){row.push(v);v=''}else if(c==='\n'){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v=''}else v+=c}if(v||row.length){row.push(v);rows.push(row)}if(quoted)throw Error('CSV incomplet');const h=rows.shift()||[];return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]||''])))}
$('review-import').onchange=async e=>{
 const file=e.target.files[0];if(!file||!report||busy)return;try{if(file.size>2e6)throw Error('Fichier trop volumineux');const rows=parseCsv(await file.text()),known=new Map(report.pairs.map(p=>[p.id,p])),next=new Map(decisions);let skipped=0;for(const r of rows){const id=[r.id_a,r.id_b].sort().join('|'),p=known.get(id),v=r.decision==='oui'?'yes':r.decision==='non'?'no':null;if(!p||!v||r.revision!==report.revision||v==='yes'&&blocked(p)){skipped++;continue}next.set(id,v)}if(skipped)throw Error(skipped+' décisions incompatibles ou périmées. Aucune importation effectuée.');decisions=next;invalidate();render();message(rows.length+' décisions reprises. Relance la simulation.')}catch(err){message(err.message)}finally{e.target.value=''}
};
window.addEventListener('beforeunload',e=>{if(decisions.size){e.preventDefault();e.returnValue=''}});
