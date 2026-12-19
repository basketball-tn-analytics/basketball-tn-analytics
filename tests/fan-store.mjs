// Stockage en mémoire pour l'espace fans (mêmes méthodes que supabaseStore) : tests et smoke uniquement.
const KEYS = {fixtures: ['season_code', 'round_no', 'home_team', 'away_team'], fan_mvp_votes: ['match_id', 'fan_key'], fan_team_votes: ['season_code', 'round_no', 'fan_key'], fan_predictions: ['fixture_id', 'fan_key']};
export function memoryStore(data) {
  let seq = 0;
  const t = {matches: data.matches, player_stats: data.playerStats, teams: data.teams, fixtures: [], fan_mvp_votes: [], fan_team_votes: [], fan_predictions: []};
  const match = (r, f) => Object.entries(f).every(([k, v]) => String(r[k]) === String(v));
  return {
    tables: t,
    async rows(table, filter, select) { const cols = select.split(','); return t[table].filter(r => match(r, filter)).map(r => Object.fromEntries(cols.map(c => [c, r[c]]))); },
    async upsert(table, row, conflict) {
      const keys = conflict.split(','), i = t[table].findIndex(r => keys.every(k => String(r[k]) === String(row[k])));
      if (i >= 0) t[table][i] = {...t[table][i], ...row}; else t[table].push(table === 'fixtures' ? {id: 'fx-' + (++seq), ...row} : {...row});
    },
    async remove(table, filter) { t[table] = t[table].filter(r => !match(r, filter)); },
  };
}
export {KEYS};
