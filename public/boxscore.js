// Moyennes et pourcentages d'une série de feuilles (joueur ou équipe). Fonctions pures, partagées par l'application
// et par les pages rendues par le serveur (api/_lib/leaguepages.js) : les deux affichent les mêmes chiffres.
// Une valeur manquante rend l'indicateur indisponible (null), elle n'est jamais remplacée par zéro.
export const div = (a, b) => a == null || b == null || !b ? null : a / b;
export const sum = (rs, k) => { const a = rs.map(r => r[k]).filter(Number.isFinite); return a.length === rs.length && a.length ? a.reduce((s, x) => s + x, 0) : null; };
export const mean = (rs, k) => div(sum(rs, k), rs.length);
export const pct = (a, b) => { const x = div(a, b); return x == null ? null : 100 * x; };
export const add = (a, b) => a == null || b == null ? null : a + b;

export function stats(rs){
 const fg2=sum(rs,'fg2_made'),fa2=sum(rs,'fg2_attempted'),fg3=sum(rs,'fg3_made'),fa3=sum(rs,'fg3_attempted'),ft=sum(rs,'ft_made'),fta=sum(rs,'ft_attempted');
 const o={games:rs.length,seconds_played:mean(rs,'seconds_played'),reb:add(mean(rs,'off_rebounds'),mean(rs,'def_rebounds')),fg_pct:pct(add(fg2,fg3),add(fa2,fa3)),tp_pct:pct(fg3,fa3),ft_pct:pct(ft,fta),fg:div(add(fg2,fg3),rs.length),fga:div(add(fa2,fa3),rs.length),tp:div(fg3,rs.length),tpa:div(fa3,rs.length),ft:div(ft,rs.length),fta:div(fta,rs.length),fga_total:add(fa2,fa3),tpa_total:fa3,fta_total:fta};
 for(const k of ['points','assists','steals','blocks','turnovers','efficiency','off_rebounds','def_rebounds'])o[k]=mean(rs,k);
 o.efg_pct=fg2==null||fg3==null?null:pct(fg2+1.5*fg3,add(fa2,fa3));
 o.ts_pct=fta==null||o.fga_total==null?null:pct(sum(rs,'points'),2*(o.fga_total+.44*fta));
 return o;
}
