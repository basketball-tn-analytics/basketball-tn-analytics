// Stockage en mémoire pour l'espace fans (mêmes méthodes que supabaseStore) : tests et smoke uniquement.
const KEYS = {fixtures: ['season_code', 'round_no', 'home_team', 'away_team'], fan_mvp_votes: ['match_id', 'fan_key'], fan_team_votes: ['season_code', 'round_no', 'fan_key'], fan_predictions: ['fixture_id', 'fan_key'], fan_profiles: ['fan_key'], fan_emails: ['fan_key'], fan_devices: ['device_key'], fan_email_codes: ['device_key'], fan_leagues: ['code'], fan_league_members: ['code', 'fan_key'], team_profiles: ['team_code'], player_profiles: ['canonical_key'], profile_facts: ['id']};
export function memoryStore(data) {
  let seq = 0;
  const attempts = new Map();
  const t = {matches: data.matches, player_stats: data.playerStats, teams: data.teams, fixtures: [], fan_mvp_votes: [], fan_team_votes: [], fan_predictions: [], fan_profiles: [], fan_emails: [], fan_devices: [], fan_email_codes: [], fan_leagues: [], fan_league_members: [], player_identity_links: data.links ?? [], team_profiles: [], player_profiles: [], profile_facts: [], news_articles: [], organizations: [], memberships: [], beta_feedback: []};
  const match = (r, f) => Object.entries(f).every(([k, v]) => String(r[k]) === String(v));
  return {
    tables: t,
    async rows(table, filter, select) { const cols = select.split(','); return (t[table] ?? []).filter(r => match(r, filter)).map(r => Object.fromEntries(cols.map(c => [c, r[c]]))); },
    async upsert(table, row, conflict) {
      const keys = conflict.split(','), i = t[table].findIndex(r => keys.every(k => String(r[k]) === String(row[k])));
      if (i >= 0) t[table][i] = {...t[table][i], ...row}; else t[table].push(table === 'fixtures' ? {id: 'fx-' + (++seq), ...row} : (table === 'profile_facts' || table === 'news_articles') && !row.id ? {id: '00000000-0000-4000-8000-' + String(++seq).padStart(12, '0'), created_at: new Date(seq * 1000).toISOString(), ...row} : {...row});
    },
    async attempt(key, windowSeconds, add) { attempts.set(key, (attempts.get(key) ?? 0) + add); return attempts.get(key); },
    async putImage(path, buf, mime) { (t.images ??= []).push({path, size: buf.length, mime}); return 'https://exemple.org/stockage/' + path; },
    async update(table, filter, patch) { t[table] = t[table].map(r => match(r, filter) ? {...r, ...patch} : r); },
    async remove(table, filter) { t[table] = t[table].filter(r => !match(r, filter)); },
  };
}
export {KEYS};
