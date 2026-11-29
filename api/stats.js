const {timingSafeEqual}=require('node:crypto');
function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,DASHBOARD_PASSWORD}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!DASHBOARD_PASSWORD)return res.status(503).json({error:'Configuration serveur manquante'});
 const auth=req.headers.authorization||'';
 if(!equal(auth,'Basic '+Buffer.from('basketball:'+DASHBOARD_PASSWORD).toString('base64')))return res.status(401).json({error:'Mot de passe incorrect'});
 const base=SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/';
 const headers={apikey:SUPABASE_SERVICE_ROLE_KEY};
 // Modern sb_secret keys are not JWTs; only legacy service_role keys use Bearer.
 if(!SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_'))headers.Authorization='Bearer '+SUPABASE_SERVICE_ROLE_KEY;
 const stats='seconds_played,points,fg2_made,fg2_attempted,fg3_made,fg3_attempted,ft_made,ft_attempted,off_rebounds,def_rebounds,assists,steals,turnovers,blocks,fouls,fouls_drawn,efficiency';
 async function read(table,select,order,filter={}){
   const out=[];const size=500;
   for(let offset=0;offset<100000;offset+=size){
     const params=new URLSearchParams({select,order,limit:String(size),offset:String(offset),...filter});
     const response=await fetch(base+table+'?'+params,{headers,signal:AbortSignal.timeout(12000)});
     if(!response.ok)throw Error('Database read failed: '+table+' '+response.status);
     const rows=await response.json();
     if(!Array.isArray(rows))throw Error('Invalid database result');
     out.push(...rows);if(rows.length<size)return out;
   }
   throw Error('Result too large');
 }
 try{
 const [matches,teams,rounds,teamStats,playerStats,links]=await Promise.all([
 read('matches','id,season_code,round_no,home_team,away_team,played_on,home_score,away_score,status,verified,periods','id',{status:'eq.final'}),
 read('teams','code,name','code'),
 read('rounds','season_code,round_no,phase','season_code,round_no'),
 read('team_stats','match_id,team_code,'+stats,'match_id,team_code'),
 read('player_stats','match_id,team_code,player_id,jersey,source_name,played,starter,plus_minus,'+stats,'match_id,player_id'),
 read('player_identity_links','player_id,canonical_key,canonical_name,team_code','player_id')
 ]);
 return res.status(200).json({matches,teams,rounds,teamStats,playerStats,links});
 }catch(e){console.error(e.message);return res.status(502).json({error:'Lecture Supabase indisponible'});}
};