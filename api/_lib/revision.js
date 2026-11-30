// Révision des données de revue : empreinte SHA-256 des colonnes lues par /api/identity-review.
// Partagée par l'API et par pipeline/reconcile-players.mjs : un CSV de décisions ne s'applique
// qu'à l'état exact des données sur lequel il a été relu.
'use strict';
const {createHash} = require('node:crypto');
const COLUMNS = {
  matches: ['id', 'season_code', 'round_no', 'played_on'],
  sources: ['drive_file_id', 'match_id', 'status'],
  playerStats: ['match_id', 'team_code', 'player_id', 'jersey', 'source_name', 'source_id'],
  links: ['player_id', 'canonical_key', 'canonical_name', 'team_code', 'jersey', 'source_url'],
};
function revisionOf(data) {
  const hash = createHash('sha256');
  for (const key of Object.keys(COLUMNS)) {
    hash.update(key);
    // Projection sur les colonnes de référence : un champ en plus (ex. checked_at) ne change pas la révision.
    const rows = (data[key] || []).map(r => JSON.stringify(COLUMNS[key].map(c => [c, r[c] ?? null])));
    hash.update(JSON.stringify(rows.sort()));
  }
  return hash.digest('hex');
}
module.exports = {revisionOf, COLUMNS};
