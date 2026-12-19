// Espace fans : MVP de chaque match, équipe type de la journée, pronostics et classement des pronostiqueurs.
// Votes anonymes : un jeton aléatoire par appareil (localStorage), envoyé dans l'en-tête X-Fan-Id.
// Les résultats viennent de /api/fans ; les noms et lignes de stats viennent des données déjà chargées.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const TZ = 'Africa/Tunis';
const when = iso => new Date(iso).toLocaleString('fr-FR', {timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const day = iso => new Date(iso).toLocaleDateString('fr-FR', {timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long'});
const pct = (n, d) => d ? Math.round(100 * n / d) : 0;
const panel = (title, body, extra = '') => `<section class="panel fan-panel"${extra}><h2>${esc(title)}</h2>${body}</section>`;

let ctx = {rerender: () => {}, getAuth: () => ''};
const results = new Map(), mine = new Map(), drafts = new Map(), notes = new Map();
let busy = false;

function fanId() {
  try { const v = localStorage.getItem('btn-fan-id'); if (/^[0-9a-f]{32}$/.test(v ?? '')) return v; } catch {}
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('btn-fan-id', id); } catch {}
  return id;
}
const headers = () => { const a = ctx.getAuth(); return {'X-Fan-Id': fanId(), ...(a ? {Authorization: a} : {})}; };

function load(cache, season, url, opts) {
  let c = cache.get(season);
  if (c) return c;
  c = {status: 'loading'}; cache.set(season, c);
  fetch(url, opts).then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw Error(j?.error || 'Erreur serveur (' + r.status + ')'); c.status = 'ok'; c.data = j; })
    .catch(e => { c.status = 'error'; c.error = e.message; }).finally(() => { if (cache.get(season) === c) ctx.rerender(); });
  return c;
}
const loadResults = season => load(results, season, '/api/fans?' + new URLSearchParams({season}), {headers: ctx.getAuth() ? {Authorization: ctx.getAuth()} : {}, cache: ctx.getAuth() ? 'no-store' : 'default'});
const loadMine = season => load(mine, season, '/api/fans?' + new URLSearchParams({season, mine: '1'}), {headers: headers(), cache: 'no-store'});

async function send(season, body, target) {
  if (busy) return;
  busy = true; notes.set(target, {kind: 'wait', text: 'Envoi…'}); ctx.rerender();
  try {
    const r = await fetch('/api/fans?' + new URLSearchParams({season}), {method: 'POST', headers: {...headers(), 'Content-Type': 'application/json'}, body: JSON.stringify({season, ...body}), cache: 'no-store'});
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Error(j?.error || 'Erreur serveur (' + r.status + ')');
    if (j?.results) results.set(season, {status: 'ok', data: j.results});
    mine.delete(season);
    notes.set(target, {kind: 'ok', text: {mvp: 'Vote enregistré. Tu peux le changer jusqu’à la clôture.', team: 'Équipe type enregistrée.', predict: 'Pronostic enregistré. Modifiable jusqu’au coup d’envoi.', fixture: 'Match ajouté au calendrier.', del: 'Match retiré du calendrier.'}[body.action === 'fixture-delete' ? 'del' : body.action]});
  } catch (e) { notes.set(target, {kind: 'error', text: e.message}); }
  finally { busy = false; ctx.rerender(); }
}
const note = target => { const n = notes.get(target); return n ? `<p class="fan-note ${n.kind}" role="status">${esc(n.text)}</p>` : ''; };

// Joueurs d'un ensemble de matchs : nom (identité rapprochée si connue), équipe, ligne de stats.
function roster(data, matchIds) {
  const ids = new Set(matchIds.map(String)), links = new Map(data.links.map(l => [String(l.player_id), l]));
  return data.playerStats.filter(r => ids.has(String(r.match_id)) && r.played).map(r => ({
    id: String(r.player_id), match: String(r.match_id), team: r.team_code, name: links.get(String(r.player_id))?.canonical_name ?? r.source_name,
    pts: r.points, reb: (r.off_rebounds ?? 0) + (r.def_rebounds ?? 0), ast: r.assists, eff: r.efficiency,
  })).sort((a, b) => (b.eff ?? -99) - (a.eff ?? -99) || (b.pts ?? 0) - (a.pts ?? 0));
}
const line = p => `${p.pts ?? '—'} pts · ${p.reb} reb · ${p.ast ?? '—'} pd · éval ${p.eff ?? '—'}`;

// Journées proposées dans le filtre : celles de la saison qui ont au moins un box score validé, la plus récente d'abord.
export function fanRounds(data, season) {
  return [...new Set(data.matches.filter(m => m.season_code === season && m.verified).map(m => m.round_no))].sort((a, b) => b - a);
}

function bars(entries, total, names) {
  if (!total) return '<p class="muted">Aucun vote pour l’instant.</p>';
  return '<div class="fan-bars">' + entries.map(([id, n], i) => { const p = names.get(id); return `<div class="fan-bar${i === 0 ? ' lead' : ''}"><span>${esc(p?.name ?? 'Joueur')} <small>${esc(p?.team ?? '')}</small></span><span class="fan-track"><i style="width:${pct(n, total)}%"></i></span><b>${pct(n, total)} %</b></div>`; }).join('') + `</div><p class="muted fan-count">${total} vote${total > 1 ? 's' : ''}</p>`;
}
const top = (tally, k) => Object.entries(tally ?? {}).sort((a, b) => b[1] - a[1]).slice(0, k);

function mvpCard(data, season, round, g, res, my) {
  const ps = roster(data, [g.id]), names = new Map(ps.map(p => [p.id, p])), mineVote = my?.mvp?.[String(g.id)];
  const best = ps[0], target = 'mvp:' + g.id;
  const head = `<div class="fan-match-head"><span>${esc(g.home_team)}</span><strong>${esc(g.home_score)} – ${esc(g.away_score)}</strong><span>${esc(g.away_team)}</span></div>`;
  if (!res?.votable) return `<article class="fan-card">${head}<p class="muted">Feuille de match pas encore validée : vote indisponible.</p></article>`;
  const options = [g.home_team, g.away_team].map(t => `<optgroup label="${esc(t)}">` + ps.filter(p => p.team === t).map(p => `<option value="${esc(p.id)}"${p.id === mineVote ? ' selected' : ''}>${esc(p.name)} · ${esc(line(p))}</option>`).join('') + '</optgroup>').join('');
  const form = round.open ? `<form class="fan-form" data-fan-form="mvp" data-match="${esc(g.id)}" data-season="${esc(season)}"><label for="mvp-${esc(g.id)}">Ton MVP</label><div class="fan-inline"><select id="mvp-${esc(g.id)}" name="player" required><option value="">Choisir un joueur…</option>${options}</select><button type="submit"${busy ? ' disabled' : ''}>${mineVote ? 'Changer' : 'Voter'}</button></div>${note(target)}</form>` : '';
  return `<article class="fan-card">${head}${form}<h3 class="fan-sub">${round.open ? 'Votes des fans' : 'MVP des fans'}</h3>${bars(top(res.tally, 3), res.ballots, names)}${mineVote ? `<p class="fan-mine">Ton vote : <b>${esc(names.get(mineVote)?.name ?? '—')}</b></p>` : ''}${best ? `<p class="muted">Meilleure évaluation : ${esc(best.name)} (${esc(best.team)}, éval ${esc(best.eff ?? '—')})</p>` : ''}</article>`;
}

function teamPanel(data, season, round, games, res, my) {
  const ps = roster(data, games.filter(g => g.verified).map(g => g.id)), names = new Map(ps.map(p => [p.id, p]));
  const key = season + ':' + round.round_no, saved = my?.team?.[String(round.round_no)] ?? [];
  if (!drafts.has(key) && my) drafts.set(key, new Set(saved));
  const draft = drafts.get(key) ?? new Set(saved), target = 'team:' + key;
  const fanTop = top(res?.team?.tally, 5), ballots = res?.team?.ballots ?? 0;
  const list = (rows, val) => '<ol class="fan-five">' + rows.map(([id, v]) => `<li><span>${esc(names.get(id)?.name ?? 'Joueur')}</span><small>${esc(names.get(id)?.team ?? '')}</small><b>${esc(val(v, id))}</b></li>`).join('') + '</ol>';
  const statsFive = ps.slice(0, 5).map(p => [p.id, p.eff]);
  const picker = round.open ? `<form class="fan-form" data-fan-form="team" data-round="${esc(round.round_no)}" data-season="${esc(season)}">
    <div class="fan-picker-bar"><input type="search" id="fan-team-search" placeholder="Rechercher un joueur ou une équipe…" aria-label="Rechercher un joueur"><span class="fan-counter" id="fan-counter" aria-live="polite">${draft.size} / 5</span><button type="submit"${draft.size !== 5 || busy ? ' disabled' : ''} id="fan-team-submit">${saved.length ? 'Mettre à jour mon 5' : 'Valider mon 5'}</button></div>
    <div class="fan-picker">${ps.map(p => `<label class="fan-pick" data-name="${esc((p.name + ' ' + p.team).toLowerCase())}"><input type="checkbox" data-fan-pick="${esc(key)}" value="${esc(p.id)}"${draft.has(p.id) ? ' checked' : ''}${!draft.has(p.id) && draft.size >= 5 ? ' disabled' : ''}><span><b>${esc(p.name)}</b> <small>${esc(p.team)}</small><em>${esc(line(p))}</em></span></label>`).join('')}</div>${note(target)}</form>` : '<p class="muted">Votes clos pour cette journée.</p>';
  return panel('Équipe type · J' + round.round_no, `<div class="fan-team"><div><h3 class="fan-sub">${round.open ? 'Compose ton 5 de la journée' : 'Journée close'}</h3>${picker}</div><div class="fan-team-side"><h3 class="fan-sub">Équipe type des fans</h3>${ballots ? list(fanTop, n => pct(n, ballots) + ' %') + `<p class="muted fan-count">${ballots} bulletin${ballots > 1 ? 's' : ''}</p>` : '<p class="muted">Aucun bulletin pour l’instant.</p>'}<h3 class="fan-sub">Le 5 des stats (évaluation)</h3>${list(statsFive, v => 'éval ' + (v ?? '—'))}<p class="muted">Repère objectif, à comparer au choix des fans.</p></div></div>`);
}

function fixtureCard(season, f, my) {
  const p = my?.predictions?.[String(f.id)], total = f.tally.home + f.tally.away, target = 'predict:' + f.id;
  const dist = total ? `<div class="fan-split" role="img" aria-label="${esc(f.home_team)} ${pct(f.tally.home, total)} %, ${esc(f.away_team)} ${pct(f.tally.away, total)} %"><i style="width:${pct(f.tally.home, total)}%"></i></div><div class="fan-split-l"><span>${esc(f.home_team)} ${pct(f.tally.home, total)} %</span><span>${total} pronostic${total > 1 ? 's' : ''}${f.margin_avg != null ? ' · écart moyen ' + Math.round(f.margin_avg) : ''}</span><span>${pct(f.tally.away, total)} % ${esc(f.away_team)}</span></div>` : '<p class="muted">Sois le premier à pronostiquer.</p>';
  if (f.result) {
    const w = f.result.home_score > f.result.away_score ? 'home' : 'away', m = Math.abs(f.result.home_score - f.result.away_score);
    const pts = p ? (p.winner !== w ? 0 : 3 + (p.margin != null && Math.abs(p.margin - m) <= 5 ? 2 : 0)) : null;
    return `<article class="fan-card done"><p class="eyebrow">J${esc(f.round_no)} · terminé</p><div class="fan-match-head"><span>${esc(f.home_team)}</span><strong>${esc(f.result.home_score)} – ${esc(f.result.away_score)}</strong><span>${esc(f.away_team)}</span></div>${dist}${p ? `<p class="fan-mine">Ton pronostic : <b>${esc(p.winner === 'home' ? f.home_team : f.away_team)}</b>${p.margin ? ' de ' + esc(p.margin) : ''} · <b class="${pts ? 'pos' : 'neg'}">+${pts} pt${pts > 1 ? 's' : ''}</b></p>` : ''}</article>`;
  }
  const form = f.open ? `<form class="fan-form" data-fan-form="predict" data-fixture="${esc(f.id)}" data-season="${esc(season)}"><fieldset class="fan-winner"><legend>Vainqueur</legend>${['home', 'away'].map(s => `<label><input type="radio" name="winner" value="${s}" required${p?.winner === s ? ' checked' : ''}><span>${esc(s === 'home' ? f.home_team : f.away_team)}</span></label>`).join('')}</fieldset><div class="fan-inline"><label for="margin-${esc(f.id)}">Écart (facultatif)</label><input id="margin-${esc(f.id)}" name="margin" type="number" min="1" max="60" inputmode="numeric" placeholder="ex. 8" value="${esc(p?.margin ?? '')}"><button type="submit"${busy ? ' disabled' : ''}>${p ? 'Modifier' : 'Valider'}</button></div>${note(target)}</form>` : '<p class="muted">Pronostics clos : match en cours ou résultat pas encore importé.</p>';
  return `<article class="fan-card"><p class="eyebrow">J${esc(f.round_no)} · ${esc(when(f.tipoff_at))}</p><div class="fan-match-head"><span>${esc(f.home_team)}</span><strong>vs</strong><span>${esc(f.away_team)}</span></div>${form}${dist}</article>`;
}

function calendarAdmin(data, season, res) {
  const teams = data.teams.map(t => `<option value="${esc(t.code)}">${esc(t.name || t.code)}</option>`).join('');
  const next = Math.max(0, ...data.matches.filter(m => m.season_code === season).map(m => m.round_no)) + 1;
  const rows = (res?.fixtures ?? []).filter(f => !f.result).map(f => `<tr><td>J${esc(f.round_no)}</td><td>${esc(f.home_team)} – ${esc(f.away_team)}</td><td>${esc(when(f.tipoff_at))}</td><td>${f.ballots}</td><td>${f.ballots ? '' : `<button type="button" class="secondary" data-fan-del="${esc(f.id)}" data-season="${esc(season)}">Retirer</button>`}</td></tr>`).join('');
  return panel('Calendrier des matchs à venir · espace pro', `<form class="fan-form fan-admin" data-fan-form="fixture" data-season="${esc(season)}"><div class="field"><label for="fx-round">Journée</label><input id="fx-round" name="round" type="number" min="1" max="99" value="${next}" required></div><div class="field"><label for="fx-home">Domicile</label><select id="fx-home" name="home" required>${teams}</select></div><div class="field"><label for="fx-away">Extérieur</label><select id="fx-away" name="away" required>${teams}</select></div><div class="field"><label for="fx-time">Coup d’envoi (heure de Tunis)</label><input id="fx-time" name="tipoff" type="datetime-local" required></div><button type="submit"${busy ? ' disabled' : ''}>Ajouter</button></form>${note('fixture')}${rows ? `<div class="table-wrap"><table><thead><tr><th>Journée</th><th>Match</th><th>Coup d’envoi</th><th>Pronostics</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Aucun match à venir saisi.</p>'}<p class="muted">Les pronostics ferment automatiquement au coup d’envoi. Un match qui a déjà des pronostics ne peut plus être retiré. Le résultat est lu dans les matchs importés (même saison, journée, domicile et extérieur).</p>`);
}

export function fansScreen(data, season, roundNo, access) {
  const rc = loadResults(season), mc = loadMine(season);
  if (rc.status === 'loading') return panel('Espace fans', '<p class="muted">Chargement des votes…</p>');
  if (rc.status === 'error') return panel('Espace fans', `<div class="state-empty"><strong>Indisponible pour l’instant</strong><p>${esc(rc.error)}</p></div>`);
  const res = rc.data, my = mc.status === 'ok' ? mc.data : null;
  const round = res.rounds.find(r => r.round_no === Number(roundNo)) ?? res.rounds.at(-1);
  const games = round ? data.matches.filter(m => m.season_code === season && m.round_no === round.round_no) : [];
  const upcoming = res.fixtures.filter(f => !f.result), done = res.fixtures.filter(f => f.result).reverse().slice(0, 6);
  const me = my ? res.leaderboard.findIndex(l => l.code === my.code) : -1;
  const status = round ? (round.open ? `<span class="fan-chip open">Votes ouverts jusqu’au ${esc(day(new Date(Date.parse(round.closes_at) - 1).toISOString()))}</span>` : '<span class="fan-chip">Votes clos</span>') : '';
  const hero = `<section class="panel fan-hero"><div><p class="eyebrow">ESPACE FANS · PRO A</p><h2>Vote, pronostique, compare-toi aux stats</h2><p>Élis le MVP de chaque match, compose l’équipe type de la journée et pronostique les prochains matchs. Votes anonymes, un par appareil, modifiables jusqu’à la clôture.</p></div><div class="fan-hero-kpis"><div><strong>${round ? round.matches.reduce((s, m) => s + m.ballots, 0) + (round.team?.ballots ?? 0) : 0}</strong><span>votes J${esc(round?.round_no ?? '—')}</span></div><div><strong>${upcoming.filter(f => f.open).length}</strong><span>matchs à pronostiquer</span></div><div><strong>${my ? esc(my.code) : '…'}</strong><span>ton code fan${me >= 0 ? ' · ' + (me + 1) + 'e' : ''}</span></div></div></section>`;
  const mvp = round ? panel('MVP des matchs · J' + round.round_no, status + '<div class="fan-grid">' + games.map(g => mvpCard(data, season, round, g, round.matches.find(x => String(x.match_id) === String(g.id)), my)).join('') + '</div>') : '';
  const team = round ? teamPanel(data, season, round, games, round, my) : '';
  const preds = panel('Pronostics', (upcoming.length ? '<div class="fan-grid">' + upcoming.map(f => fixtureCard(season, f, my)).join('') + '</div>' : '<div class="state-empty"><strong>Aucun match à venir publié</strong><p>Le calendrier des prochaines journées apparaîtra ici dès qu’il sera saisi.</p></div>') + (done.length ? '<h3 class="fan-sub">Derniers résultats</h3><div class="fan-grid">' + done.map(f => fixtureCard(season, f, my)).join('') + '</div>' : ''));
  const board = panel('Classement des pronostiqueurs', res.leaderboard.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Fan</th><th>Points</th><th>Pronostics</th><th>Bons vainqueurs</th></tr></thead><tbody>${res.leaderboard.map((l, i) => `<tr${my && l.code === my.code ? ' class="fan-me"' : ''}><td>${i + 1}</td><td>${esc(l.code)}${my && l.code === my.code ? ' (toi)' : ''}</td><td><b>${l.points}</b></td><td>${l.played}</td><td>${l.correct}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Le classement démarre après le premier match pronostiqué.</p>' + `<p class="muted">Barème : ${res.rules.points.winner} points pour le bon vainqueur, +${res.rules.points.margin} si l’écart prévu est à ${res.rules.points.marginTolerance} points près.</p>`);
  const admin = access === 'pro' ? calendarAdmin(data, season, res) : '';
  return `<div class="fans">${hero}${mvp}${team}${preds}${board}${admin}<p class="muted fan-foot">Les votes des fans sont une opinion : ils n’entrent dans aucune statistique ni aucun modèle. Un vote par appareil ; un plafond par connexion limite les abus. Les votes de chaque journée ferment ${res.rules.vote_days} jours après son dernier match.</p></div>`;
}

export function initFans(opts) {
  ctx = {...ctx, ...opts};
  document.addEventListener('submit', e => {
    const f = e.target.closest?.('[data-fan-form]');
    if (!f) return;
    e.preventDefault();
    const s = f.dataset.season, fd = new FormData(f), kind = f.dataset.fanForm;
    if (kind === 'mvp') send(s, {action: 'mvp', match_id: f.dataset.match, player_id: fd.get('player')}, 'mvp:' + f.dataset.match);
    else if (kind === 'team') { const key = s + ':' + f.dataset.round; send(s, {action: 'team', round_no: Number(f.dataset.round), player_ids: [...(drafts.get(key) ?? [])]}, 'team:' + key); }
    else if (kind === 'predict') send(s, {action: 'predict', fixture_id: f.dataset.fixture, winner: fd.get('winner'), margin: fd.get('margin') ? Number(fd.get('margin')) : null}, 'predict:' + f.dataset.fixture);
    else if (kind === 'fixture') {
      const local = String(fd.get('tipoff') || '');
      if (fd.get('home') === fd.get('away')) { notes.set('fixture', {kind: 'error', text: 'Choisis deux équipes différentes.'}); ctx.rerender(); return; }
      send(s, {action: 'fixture', round_no: Number(fd.get('round')), home_team: fd.get('home'), away_team: fd.get('away'), tipoff_at: local + (local.length === 16 ? ':00' : '') + '+01:00'}, 'fixture');
    }
  });
  document.addEventListener('change', e => {
    const box = e.target.closest?.('[data-fan-pick]');
    if (!box) return;
    const d = drafts.get(box.dataset.fanPick) ?? new Set();
    if (box.checked) d.add(box.value); else d.delete(box.value);
    drafts.set(box.dataset.fanPick, d);
    document.querySelectorAll('[data-fan-pick]').forEach(b => { b.disabled = !b.checked && d.size >= 5; });
    const c = document.getElementById('fan-counter'); if (c) c.textContent = d.size + ' / 5';
    const btn = document.getElementById('fan-team-submit'); if (btn) btn.disabled = d.size !== 5 || busy;
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'fan-team-search') return;
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('.fan-pick').forEach(l => { l.hidden = !!q && !l.dataset.name.includes(q); });
  });
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-fan-del]');
    if (b) send(b.dataset.season, {action: 'fixture-delete', id: b.dataset.fanDel}, 'fixture');
  });
}

// Oubli des résultats en cache (changement d'accès : public ↔ pro).
export function resetFans() { results.clear(); mine.clear(); notes.clear(); }
