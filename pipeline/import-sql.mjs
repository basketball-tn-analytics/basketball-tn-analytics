// Build SQL for a parsed match. Run in one transaction, after checking fixture uniqueness.
const q = v => v===undefined||v===null?'null':typeof v==='number'||typeof v==='boolean'?String(v):"'"+String(v).replace(/'/g,"''")+"'";
function buildSql(row,b){
 const season=q(row.season_code??'2026-2027'),id=q(row.drive_file_id),round=Number(row.round_no),[h,a]=b.teams.map(t=>q(t.code));
 const cols=["seconds_played","fg2_made","fg2_attempted","fg3_made","fg3_attempted","ft_made","ft_attempted","off_rebounds","def_rebounds","assists","turnovers","steals","blocks","fouls","fouls_drawn","efficiency","points"];
 const key=`season_code=${season} and round_no=${round} and home_team=${h} and away_team=${a}`,match=`(select id from public.matches where ${key})`;
 let sql=`insert into public.matches(season_code,round_no,home_team,away_team,played_on,home_score,away_score,status,verified,periods) values (${season},${round},${h},${a},${q(b.played_on)},${b.scores[0]},${b.scores[1]},'final',true,${q(JSON.stringify(b.periods))}::jsonb);`;
 for(const t of b.teams){sql+=`update public.teams set name=coalesce(name,${q(t.name)}) where code=${q(t.code)}; insert into public.team_stats(match_id,team_code,source_id,${cols.join(",")}) values (${match},${q(t.code)},${id},${cols.map(c=>q(t.total[c])).join(",")});`;}
 for(const p of b.players){const filter=`team_code=${q(p.team)} and source_name=${q(p.name)}`;const alias=`(select player_id from public.player_aliases where ${filter} limit 1)`;sql+=`with np as (insert into public.players(display_name) select ${q(p.name)} where not exists(select 1 from public.player_aliases where ${filter}) returning id) insert into public.player_aliases(player_id,team_code,source_name) select id,${q(p.team)},${q(p.name)} from np; insert into public.player_stats(match_id,team_code,player_id,jersey,source_name,starter,played,source_id,plus_minus,${cols.join(",")}) values (${match},${q(p.team)},${alias},${q(p.jersey)},${q(p.name)},${p.starter},${p.played},${id},${q(p.plus_minus)},${cols.map(c=>q(p[c])).join(",")});`;}
 return sql+`update public.sources set match_id=${match},status='validated',imported_at=now(),issues=null where drive_file_id=${id};`
}
export { buildSql };
