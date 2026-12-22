// Espace fans : MVP de chaque match, équipe type de la journée, pronostics, classement et profil fan (niveaux, badges).
// Votes anonymes : un jeton aléatoire par appareil (localStorage), envoyé dans l'en-tête X-Fan-Id.
// Les résultats viennent de /api/fans ; noms, lignes de stats et formes viennent des données déjà chargées.
// Textes en trois langues via tr(fr, ar, en) ; la mise en page suit le sens de la page (RTL en arabe).
import {L, locale} from './i18n.js';
import {preview} from './insights.js';
import {logoImg} from './profiles.js';
import {CLUB_COLORS} from './visual.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tr = (fr, ar, en) => L({fr, ar, en});
const TZ = 'Africa/Tunis';
const when = iso => new Date(iso).toLocaleString(locale(), {timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const day = iso => new Date(iso).toLocaleDateString(locale(), {timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long'});
const pct = (n, d) => d ? Math.round(100 * n / d) : 0;
const num = (v, d = 1) => v == null || !Number.isFinite(v) ? '—' : v.toLocaleString(locale(), {maximumFractionDigits: d, minimumFractionDigits: d});
const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
const PTS = () => tr('pts', 'نقطة', 'pts');
const section = (id, kicker, title, body) => `<section class="panel fan-panel" id="${id}"><div class="fan-head"><p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2></div>${body}</section>`;

// Couleur stable par club (pastille), sans reprendre de logo ni de charte officielle.
const PALETTE = ['#1d428a', '#c8102e', '#0f7a3d', '#9a6700', '#5b2c83', '#0b7285', '#b3541e', '#2f4858', '#a61e4d', '#364fc7', '#2b8a3e', '#862e9c'];
// Couleurs attribuées dans l'ordre des codes d'équipe : deux clubs n'ont jamais la même (12 couleurs, 12 clubs).
let colors = new Map();
// Couleur principale relevée sur le logo de chaque club (lisible sur fond clair) ; palette pour un club inconnu.
const color = code => { if (CLUB_COLORS[code]) return CLUB_COLORS[code]; if (!colors.has(code)) colors.set(code, PALETTE[colors.size % PALETTE.length]); return colors.get(code); };
// Deux clubs aux couleurs proches (ex. CA–ESS) : l'équipe à l'extérieur passe en teinte claire pour rester distincte.
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const near = (a, b) => { const [x, y] = [hexRgb(a), hexRgb(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; };
const pairColors = (home, away) => { const h = color(home), a = color(away); return [h, near(h, a) ? `color-mix(in srgb, ${a} 45%, #fff)` : a]; };
// Logo du club quand il est publié (droits vérifiés), sinon pastille colorée avec le code.
const badge = (code, size = '') => { const img = logoImg(code, 'fan-logo'); return img ? `<span class="fan-badge logo ${size}" title="${esc(code)}" aria-hidden="true">${img}</span>` : `<span class="fan-badge ${size}" style="--c:${color(code)}" aria-hidden="true">${esc(String(code).slice(0, 4))}</span>`; };

let ctx = {rerender: () => {}, getAuth: () => ''};
const results = new Map(), mine = new Map(), drafts = new Map(), notes = new Map();
let busy = false, teamNames = new Map();
const teamName = code => teamNames.get(code) || code;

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
  fetch(url, opts).then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw Error(j?.error || tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + r.status + ')'); c.status = 'ok'; c.data = j; })
    .catch(e => { c.status = 'error'; c.error = e.message; }).finally(() => { if (cache.get(season) === c) ctx.rerender(); });
  return c;
}
const loadResults = season => load(results, season, '/api/fans?' + new URLSearchParams({season}), {headers: ctx.getAuth() ? {Authorization: ctx.getAuth()} : {}, cache: ctx.getAuth() ? 'no-store' : 'default'});
const loadMine = season => load(mine, season, '/api/fans?' + new URLSearchParams({season, mine: '1'}), {headers: headers(), cache: 'no-store'});

const DONE = () => ({
  mvp: tr('Vote enregistré ! +10 XP. Tu peux le changer jusqu’à la clôture.', 'تم تسجيل صوتك! ‎+10 XP. يمكنك تغييره حتى الإغلاق.', 'Vote saved! +10 XP. You can change it until voting closes.'),
  team: tr('Équipe type enregistrée ! +20 XP.', 'تم تسجيل تشكيلتك! ‎+20 XP.', 'Team of the round saved! +20 XP.'),
  predict: tr('Pronostic enregistré ! +5 XP. Modifiable jusqu’au coup d’envoi.', 'تم تسجيل توقّعك! ‎+5 XP. يمكن تعديله حتى صافرة البداية.', 'Prediction saved! +5 XP. You can change it until tip-off.'),
  fixture: 'Match ajouté au calendrier.', del: 'Match retiré du calendrier.',
});
async function send(season, body, target) {
  if (busy) return;
  busy = true; notes.set(target, {kind: 'wait', text: tr('Envoi…', 'جارٍ الإرسال…', 'Sending…')}); ctx.rerender();
  try {
    const r = await fetch('/api/fans?' + new URLSearchParams({season}), {method: 'POST', headers: {...headers(), 'Content-Type': 'application/json'}, body: JSON.stringify({season, ...body}), cache: 'no-store'});
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Error(j?.error || tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + r.status + ')');
    if (j?.results) results.set(season, {status: 'ok', data: j.results});
    mine.delete(season);
    notes.set(target, {kind: 'ok', text: DONE()[body.action === 'fixture-delete' ? 'del' : body.action]});
  } catch (e) { notes.set(target, {kind: 'error', text: e.message}); }
  finally { busy = false; ctx.rerender(); }
}
const note = target => { const n = notes.get(target); return n ? `<p class="fan-note ${n.kind}" role="status">${n.kind === 'ok' ? '<span class="fan-pop" aria-hidden="true">✦</span>' : ''}${esc(n.text)}</p>` : ''; };

// Joueurs d'un ensemble de matchs : nom (identité rapprochée si connue), équipe, ligne de stats.
function roster(data, matchIds) {
  const ids = new Set(matchIds.map(String)), links = new Map(data.links.map(l => [String(l.player_id), l]));
  return data.playerStats.filter(r => ids.has(String(r.match_id)) && r.played).map(r => ({
    id: String(r.player_id), match: String(r.match_id), team: r.team_code, name: links.get(String(r.player_id))?.canonical_name ?? r.source_name,
    pts: r.points, reb: (r.off_rebounds ?? 0) + (r.def_rebounds ?? 0), ast: r.assists, eff: r.efficiency,
  })).sort((a, b) => (b.eff ?? -99) - (a.eff ?? -99) || (b.pts ?? 0) - (a.pts ?? 0));
}
const statLine = p => `<span class="fan-stat"><b>${esc(p.pts ?? '—')}</b> ${tr('pts', 'ن', 'pts')}</span><span class="fan-stat"><b>${esc(p.reb)}</b> ${tr('reb', 'متا', 'reb')}</span><span class="fan-stat"><b>${esc(p.ast ?? '—')}</b> ${tr('pd', 'تمر', 'ast')}</span>`;
const effBar = (p, max) => `<span class="fan-eff" title="${esc(tr('Évaluation', 'التقييم', 'Efficiency'))}"><i style="width:${max > 0 ? Math.max(4, Math.round(100 * Math.max(0, p.eff ?? 0) / max)) : 0}%"></i><b>${esc(p.eff ?? '—')}</b></span>`;

// Forme et bilan de chaque équipe sur la saison (matchs finaux importés).
function teamForm(data, season) {
  const out = new Map();
  const gs = data.matches.filter(m => m.season_code === season && Number.isFinite(m.home_score) && Number.isFinite(m.away_score)).sort((a, b) => a.round_no - b.round_no || String(a.played_on).localeCompare(String(b.played_on)));
  for (const g of gs) for (const [code, pf, pa, opp] of [[g.home_team, g.home_score, g.away_score, g.away_team], [g.away_team, g.away_score, g.home_score, g.home_team]]) {
    const s = out.get(code) ?? {w: 0, l: 0, pf: 0, pa: 0, n: 0, form: [], games: []};
    s.n++; s.pf += pf; s.pa += pa; if (pf > pa) s.w++; else s.l++; s.form.push(pf > pa); s.games.push({opp, pf, pa, round: g.round_no});
    out.set(code, s);
  }
  return out;
}
const formDots = s => '<span class="fan-form-dots">' + (s?.form ?? []).slice(-5).map(w => `<i class="${w ? 'w' : 'l'}" title="${w ? tr('Victoire', 'فوز', 'Win') : tr('Défaite', 'هزيمة', 'Loss')}">${w ? tr('V', 'ف', 'W') : tr('D', 'خ', 'L')}</i>`).join('') + '</span>';

// Journées proposées dans le filtre : celles de la saison qui ont au moins un box score validé, la plus récente d'abord.
export function fanRounds(data, season) {
  return [...new Set(data.matches.filter(m => m.season_code === season && m.verified).map(m => m.round_no))].sort((a, b) => b - a);
}

// ---- Gamification : XP, niveaux et badges, calculés à partir des votes de l'appareil ----
const LEVELS = () => [
  [0, tr('Supporter', 'مشجّع', 'Supporter')], [50, tr('Habitué des tribunes', 'وفيّ المدرجات', 'Regular')], [150, tr('Ultra', 'ألتراس', 'Ultra')],
  [300, tr('Connaisseur', 'خبير المدرجات', 'Connoisseur')], [500, tr('Expert Pro A', 'خبير الرابطة', 'Pro A expert')], [800, tr('Légende', 'أسطورة', 'Legend')],
];
// Profil d'un fan : activité, points de pronostic, XP, niveau et badges. Fonction pure (testée).
export function fanProfile(my, res, matches) {
  const mvp = Object.keys(my?.mvp ?? {}), team = Object.keys(my?.team ?? {}), preds = my?.predictions ?? {};
  const byId = new Map((res?.fixtures ?? []).map(f => [String(f.id), f]));
  let points = 0, correct = 0, exact = 0, scored = 0;
  for (const [id, p] of Object.entries(preds)) {
    const f = byId.get(id);
    if (!f?.result) continue;
    const w = f.result.home_score > f.result.away_score ? 'home' : 'away', m = Math.abs(f.result.home_score - f.result.away_score);
    scored++;
    if (p.winner !== w) continue;
    correct++; points += res.rules.points.winner;
    if (p.margin != null && Math.abs(p.margin - m) <= res.rules.points.marginTolerance) { exact++; points += res.rules.points.margin; }
  }
  const roundOf = new Map((matches ?? []).map(m => [String(m.id), m.round_no]));
  const rounds = new Set([...mvp.map(id => roundOf.get(id)).filter(Boolean), ...team.map(Number)]);
  const xp = 10 * mvp.length + 20 * team.length + 5 * Object.keys(preds).length + 10 * points;
  const levels = LEVELS(), i = levels.findLastIndex(([min]) => xp >= min), next = levels[i + 1];
  const badges = [
    ['first', '🎟️', tr('Premier vote', 'أول صوت', 'First vote'), tr('Voter pour un MVP', 'صوّت لأفضل لاعب', 'Vote for an MVP'), mvp.length, 1],
    ['coach', '📋', tr('Sélectionneur', 'المدرّب', 'Head coach'), tr('Composer une équipe type', 'كوّن تشكيلة الجولة', 'Build a team of the round'), team.length, 1],
    ['scout', '🔭', tr('Pronostiqueur', 'المتوقّع', 'Forecaster'), tr('Faire 5 pronostics', 'قدّم 5 توقّعات', 'Make 5 predictions'), Object.keys(preds).length, 5],
    ['sharp', '🎯', tr('Œil de lynx', 'عين الصقر', 'Sharpshooter'), tr('Trouver l’écart à 5 points près', 'أصب الفارق في حدود 5 نقاط', 'Call the margin within 5 points'), exact, 1],
    ['streak', '🔥', tr('En feu', 'مشتعل', 'On fire'), tr('3 bons vainqueurs', '3 فائزين صحيحين', '3 right winners'), correct, 3],
    ['loyal', '🏟️', tr('Fidèle', 'الوفيّ', 'Loyal fan'), tr('Voter sur 3 journées', 'صوّت في 3 جولات', 'Vote in 3 rounds'), rounds.size, 3],
    ['mvp10', '⭐', tr('Jury des MVP', 'لجنة أفضل لاعب', 'MVP jury'), tr('Voter pour 10 MVP', 'صوّت لـ10 أفضل لاعبين', 'Vote for 10 MVPs'), mvp.length, 10],
  ].map(([id, icon, name, goal, have, need]) => ({id, icon, name, goal, have: Math.min(have, need), need, done: have >= need}));
  return {xp, level: i + 1, levelName: levels[i][1], nextAt: next?.[0] ?? null, nextName: next?.[1] ?? null, floor: levels[i][0], points, correct, exact, scored, votes: mvp.length, teams: team.length, preds: Object.keys(preds).length, rounds: rounds.size, badges};
}

function profilePanel(pr, my, rank) {
  const span = pr.nextAt == null ? 1 : pr.nextAt - pr.floor, into = pr.nextAt == null ? 1 : pr.xp - pr.floor, w = Math.round(100 * into / span);
  const done = pr.badges.filter(b => b.done).length;
  const tiles = [[pr.votes, tr('votes MVP', 'صوت لأفضل لاعب', 'MVP votes')], [pr.teams, tr('équipes types', 'تشكيلة', 'teams')], [pr.preds, tr('pronostics', 'توقّعات', 'predictions')], [pr.points, tr('points de pronostic', 'نقاط التوقّع', 'prediction points')]];
  return section('fan-me', tr('Ton profil fan', 'ملفك كمشجّع', 'Your fan profile'), my.code, `<div class="fan-profile"><div class="fan-level"><div class="fan-level-ring" style="--p:${w}"><strong>${pr.level}</strong><small>${tr('niveau', 'المستوى', 'level')}</small></div><div class="fan-level-body"><b>${esc(pr.levelName)}</b><div class="fan-xp"><i style="width:${w}%"></i></div><p class="muted">${esc(pr.xp)} XP${pr.nextAt != null ? ' · ' + tr(`encore ${pr.nextAt - pr.xp} XP pour « ${pr.nextName} »`, `بقي ${pr.nextAt - pr.xp} XP للوصول إلى «${pr.nextName}»`, `${pr.nextAt - pr.xp} XP to “${pr.nextName}”`) : ' · ' + tr('niveau maximum', 'أعلى مستوى', 'max level')}${rank >= 0 ? ' · ' + tr('rang', 'الترتيب', 'rank') + ' #' + (rank + 1) : ''}</p><p class="fan-xp-rules muted">${tr('Vote MVP +10 · Équipe type +20 · Pronostic +5 · Chaque point de pronostic +10', 'صوت +10 · تشكيلة +20 · توقّع +5 · كل نقطة توقّع +10', 'MVP vote +10 · Team +20 · Prediction +5 · Each prediction point +10')}</p></div></div><div class="fan-tiles">${tiles.map(([v, l]) => `<div><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('')}</div></div>
    <h3 class="fan-sub">${tr('Badges', 'الشارات', 'Badges')} · <bdi dir="ltr">${done} / ${pr.badges.length}</bdi></h3><div class="fan-badges">${pr.badges.map(b => `<div class="fan-ach${b.done ? ' done' : ''}"><span class="fan-ach-icon" aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.goal)}</small><span class="fan-ach-bar"><i style="width:${pct(b.have, b.need)}%"></i></span><small class="fan-ach-count">${b.done ? tr('Débloqué', 'مفتوحة', 'Unlocked') : '<bdi dir="ltr">' + b.have + ' / ' + b.need + '</bdi>'}</small></div>`).join('')}</div>`);
}

function bars(entries, total, names) {
  if (!total) return `<p class="muted">${tr('Aucun vote pour l’instant. Sois le premier !', 'لا توجد أصوات بعد. كن الأول!', 'No votes yet. Be the first!')}</p>`;
  return '<div class="fan-bars">' + entries.map(([id, n], i) => { const p = names.get(id); return `<div class="fan-bar${i === 0 ? ' lead' : ''}"><span class="fan-bar-name">${i === 0 ? '<span class="fan-crown" aria-hidden="true">★</span>' : ''}${esc(p?.name ?? tr('Joueur', 'لاعب', 'Player'))} <small>${esc(p?.team ?? '')}</small></span><span class="fan-track"><i style="width:${pct(n, total)}%"></i></span><b>${pct(n, total)} %</b></div>`; }).join('') + `</div><p class="muted fan-count">${esc(plural(total, tr('vote', 'صوت', 'vote'), tr('votes', 'أصوات', 'votes')))}</p>`;
}
const top = (tally, k) => Object.entries(tally ?? {}).sort((a, b) => b[1] - a[1]).slice(0, k);

function scoreHead(home, away, mid, sub, winner) {
  const side = (code, win) => `<div class="fan-side${win ? ' win' : ''}" title="${esc(teamName(code))}">${badge(code, 'lg')}${logoImg(code, 'x') ? `<span>${esc(code)}</span>` : ''}</div>`;
  return `<div class="fan-score">${side(home, winner === 'home')}<div class="fan-score-mid"><strong>${mid}</strong><small>${esc(sub)}</small></div>${side(away, winner === 'away')}</div>`;
}

function mvpCard(data, season, round, g, res, my) {
  const ps = roster(data, [g.id]), names = new Map(ps.map(p => [p.id, p])), mineVote = my?.mvp?.[String(g.id)];
  const target = 'mvp:' + g.id, max = Math.max(1, ...ps.map(p => p.eff ?? 0));
  const head = scoreHead(g.home_team, g.away_team, esc(g.home_score) + '<em>–</em>' + esc(g.away_score), tr('Terminé', 'انتهت', 'Final'), g.home_score > g.away_score ? 'home' : 'away');
  if (!res?.votable) return `<article class="fan-card" id="mvp-${esc(g.id)}">${head}<p class="muted">${tr('Statistiques du match pas encore disponibles : vote bientôt ouvert.', 'إحصائيات المباراة غير متاحة بعد: التصويت يُفتح قريبًا.', 'Game stats not available yet: voting opens soon.')}</p></article>`;
  const cand = p => `<label class="fan-cand"><input type="radio" name="player" value="${esc(p.id)}" required${p.id === mineVote ? ' checked' : ''}>${badge(p.team, 'sm')}<span class="fan-cand-name"><b>${esc(p.name)}</b><span class="fan-stats">${statLine(p)}</span></span>${effBar(p, max)}</label>`;
  const shown = ps.slice(0, 5), rest = ps.slice(5), restHasMine = rest.some(p => p.id === mineVote);
  const form = round.open ? `<form class="fan-form" data-fan-form="mvp" data-match="${esc(g.id)}" data-season="${esc(season)}"><p class="fan-label">${tr('Qui a été le meilleur ?', 'من كان الأفضل؟', 'Who was the best?')}</p><div class="fan-cands">${shown.map(cand).join('')}</div>${rest.length ? `<details class="fan-more"${restHasMine ? ' open' : ''}><summary>${tr('Autres joueurs', 'لاعبون آخرون', 'Other players')} (${rest.length})</summary><div class="fan-cands">${rest.map(cand).join('')}</div></details>` : ''}<button type="submit"${busy ? ' disabled' : ''}>${mineVote ? tr('Changer mon vote', 'غيّر صوتي', 'Change my vote') : tr('Voter', 'صوّت', 'Vote')}</button>${note(target)}</form>` : '';
  return `<article class="fan-card" id="mvp-${esc(g.id)}">${head}${form}<h3 class="fan-sub">${round.open ? tr('Votes des fans', 'أصوات المشجعين', 'Fan votes') : tr('MVP des fans', 'أفضل لاعب حسب المشجعين', 'Fans’ MVP')}</h3>${bars(top(res.tally, 3), res.ballots, names)}${mineVote ? `<p class="fan-mine">${tr('Ton vote', 'صوتك', 'Your vote')} : <b>${esc(names.get(mineVote)?.name ?? '—')}</b></p>` : ''}</article>`;
}

// Demi-terrain en SVG : 5 places avec les noms choisis.
const short = name => { const parts = String(name ?? '').split(/\s+/).filter(Boolean); return (parts.length > 1 ? parts[0][0] + '. ' + parts.slice(1).join(' ') : parts[0] ?? '').slice(0, 16); };
function court(players, title) {
  const spots = [[150, 64], [62, 112], [238, 112], [96, 196], [204, 196]];
  const items = spots.map(([x, y], i) => { const p = players[i]; return p ? `<g class="fan-spot on"><circle cx="${x}" cy="${y}" r="21" style="fill:${color(p.team)}"/><text x="${x}" y="${y + 4}" class="fan-spot-team">${esc(String(p.team).slice(0, 4))}</text><text x="${x}" y="${y + 38}" class="fan-spot-name">${esc(short(p.name))}</text></g>` : `<g class="fan-spot"><circle cx="${x}" cy="${y}" r="21"/><text x="${x}" y="${y + 5}" class="fan-spot-team">${i + 1}</text></g>`; }).join('');
  return `<figure class="fan-court"><svg viewBox="0 0 300 260" role="img" aria-label="${esc(title + ' : ' + (players.map(p => p.name).join(', ') || '—'))}"><rect x="2" y="2" width="296" height="256" rx="10" class="fan-floor"/><rect x="100" y="150" width="100" height="108" class="fan-line"/><circle cx="150" cy="150" r="36" class="fan-line"/><path d="M22 258 V200 A128 128 0 0 1 278 200 V258" class="fan-line"/><circle cx="150" cy="232" r="7" class="fan-line"/>${items}</svg><figcaption>${esc(title)}</figcaption></figure>`;
}

function teamPanel(data, season, round, games, res, my) {
  const ps = roster(data, games.filter(g => g.verified).map(g => g.id)), names = new Map(ps.map(p => [p.id, p])), max = Math.max(1, ...ps.map(p => p.eff ?? 0));
  const key = season + ':' + round.round_no, saved = my?.team?.[String(round.round_no)] ?? [];
  if (!drafts.has(key) && my) drafts.set(key, new Set(saved));
  const draft = drafts.get(key) ?? new Set(saved), target = 'team:' + key;
  const ballots = res?.team?.ballots ?? 0;
  const mineList = [...draft].map(id => names.get(id)).filter(Boolean), fansList = top(res?.team?.tally, 5).map(([id]) => names.get(id)).filter(Boolean), statsList = ps.slice(0, 5);
  const common = mineList.filter(p => statsList.some(s => s.id === p.id)).length;
  const picker = round.open ? `<form class="fan-form" data-fan-form="team" data-round="${esc(round.round_no)}" data-season="${esc(season)}">
    <div class="fan-picker-bar"><input type="search" id="fan-team-search" placeholder="${esc(tr('Rechercher un joueur ou une équipe…', 'ابحث عن لاعب أو فريق…', 'Search a player or team…'))}" aria-label="${esc(tr('Rechercher un joueur', 'ابحث عن لاعب', 'Search a player'))}"><span class="fan-counter" id="fan-counter" aria-live="polite" dir="ltr">${draft.size} / 5</span><button type="submit"${draft.size !== 5 || busy ? ' disabled' : ''} id="fan-team-submit">${saved.length ? tr('Mettre à jour mon 5', 'حدّث تشكيلتي', 'Update my five') : tr('Valider mon 5', 'أكّد تشكيلتي', 'Submit my five')}</button></div>
    <div class="fan-picker">${ps.map(p => `<label class="fan-pick" data-name="${esc((p.name + ' ' + p.team).toLowerCase())}"><input type="checkbox" data-fan-pick="${esc(key)}" value="${esc(p.id)}"${draft.has(p.id) ? ' checked' : ''}${!draft.has(p.id) && draft.size >= 5 ? ' disabled' : ''}>${badge(p.team, 'sm')}<span class="fan-cand-name"><b>${esc(p.name)}</b><span class="fan-stats">${statLine(p)}</span></span>${effBar(p, max)}</label>`).join('')}</div>${note(target)}</form>` : `<p class="muted">${tr('Votes clos pour cette journée.', 'انتهى التصويت لهذه الجولة.', 'Voting is closed for this round.')}</p>`;
  const match = mineList.length === 5 ? `<p class="fan-match-stats">${tr(`Ton 5 a ${common} joueur(s) en commun avec le 5 des stats.`, `لتشكيلتك ${common} لاعب(ين) مشترك(ين) مع تشكيلة الإحصائيات.`, `Your five shares ${common} player(s) with the stats five.`)}</p>` : '';
  const courts = `<div class="fan-courts">${round.open ? court(mineList, tr('Ton 5', 'تشكيلتك', 'Your five')) : ''}${court(fansList, tr('Le 5 des fans', 'تشكيلة المشجعين', 'Fans’ five') + (ballots ? ' · ' + plural(ballots, tr('bulletin', 'ورقة', 'ballot'), tr('bulletins', 'أوراق', 'ballots')) : ''))}${court(statsList, tr('Le 5 des stats (évaluation)', 'تشكيلة الإحصائيات (التقييم)', 'Stats five (efficiency)'))}</div>`;
  return section('fan-team', tr('Équipe type', 'تشكيلة الجولة', 'Team of the round') + ' · J' + round.round_no, tr('Compose ton 5 de la journée', 'اختر خماسيّك للجولة', 'Pick your five of the round'), courts + match + picker);
}

// Duel en chiffres avant un match : forme, bilan, points marqués / encaissés, dernière confrontation.
function duel(f, forms) {
  const a = forms.get(f.home_team), b = forms.get(f.away_team);
  if (!a || !b) return '';
  const [ch, ca] = pairColors(f.home_team, f.away_team);
  const row = (label, va, vb, fa, fb) => { const m = Math.max(va, vb, 1e-9), wa = Math.round(100 * va / m), wb = Math.round(100 * vb / m); return `<div class="fan-duel-row"><b class="${va > vb ? 'up' : ''}">${esc(fa)}</b><span class="fan-duel-bar l"><i style="width:${wa}%;background:${ch}"></i></span><span class="fan-duel-label">${esc(label)}</span><span class="fan-duel-bar r"><i style="width:${wb}%;background:${ca}"></i></span><b class="${vb > va ? 'up' : ''}">${esc(fb)}</b></div>`; };
  const ppg = s => s.pf / s.n, papg = s => s.pa / s.n, wp = s => s.w / s.n;
  const prev = a.games.filter(g => g.opp === f.away_team).at(-1);
  const pv = preview(f.home_team, f.away_team, a, b);
  return `<div class="fan-duel">${pv ? `<p class="fan-preview"><b>${tr('Avant-match', 'قبل المباراة', 'Preview')}</b> ${esc(pv)}</p>` : ''}<div class="fan-duel-row fan-duel-form">${formDots(a)}<span class="fan-duel-label">${tr('Forme', 'الحالة', 'Form')}</span>${formDots(b)}</div>` +
    row(tr('Victoires', 'الانتصارات', 'Win rate'), wp(a), wp(b), a.w + '-' + a.l, b.w + '-' + b.l) +
    row(tr('Pts marqués', 'نقاط مسجّلة', 'Pts scored'), ppg(a), ppg(b), num(ppg(a)), num(ppg(b))) +
    row(tr('Défense', 'الدفاع', 'Defense'), 1 / papg(a), 1 / papg(b), num(papg(a)), num(papg(b))) +
    (prev ? `<p class="fan-duel-prev">${tr('Dernière confrontation', 'آخر مواجهة', 'Last meeting')} (J${esc(prev.round)}) : <b>${esc(f.home_team)} ${esc(prev.pf)} – ${esc(prev.pa)} ${esc(f.away_team)}</b></p>` : '') + '</div>';
}

let clock = () => Date.now();
function countdown(iso, now = clock()) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return tr('Commencé', 'بدأت', 'Started');
  const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
  return d ? tr(`dans ${d} j ${h} h`, `بعد ${d} ي ${h} س`, `in ${d}d ${h}h`) : tr(`dans ${h} h ${m} min`, `بعد ${h} س ${m} د`, `in ${h}h ${m}m`);
}

const MARGINS = [[3, '1–5'], [8, '6–10'], [13, '11–15'], [20, '16+']];
function fixtureCard(season, f, my, forms) {
  const p = my?.predictions?.[String(f.id)], total = f.tally.home + f.tally.away, target = 'predict:' + f.id, hp = pct(f.tally.home, total);
  const dist = total ? `<div class="fan-split-wrap"><div class="fan-split-l"><span>${esc(f.home_team)} <b>${hp} %</b></span><span>${esc(plural(total, tr('pronostic', 'توقّع', 'prediction'), tr('pronostics', 'توقّعات', 'predictions')))}</span><span><b>${100 - hp} %</b> ${esc(f.away_team)}</span></div><div class="fan-split" role="img" aria-label="${esc(f.home_team)} ${hp} %, ${esc(f.away_team)} ${100 - hp} %"><i style="width:${hp}%;background:${pairColors(f.home_team, f.away_team)[0]}"></i><i style="width:${100 - hp}%;background:${pairColors(f.home_team, f.away_team)[1]}"></i></div>${f.margin_avg != null ? `<p class="muted fan-count">${tr('Écart moyen prévu', 'متوسط الفارق المتوقّع', 'Average predicted margin')} : ${Math.round(f.margin_avg)} ${PTS()}</p>` : ''}</div>` : `<p class="muted">${tr('Sois le premier à pronostiquer.', 'كن أول من يتوقّع.', 'Be the first to predict.')}</p>`;
  if (f.result) {
    const w = f.result.home_score > f.result.away_score ? 'home' : 'away', m = Math.abs(f.result.home_score - f.result.away_score);
    const pts = p ? (p.winner !== w ? 0 : 3 + (p.margin != null && Math.abs(p.margin - m) <= 5 ? 2 : 0)) : null;
    return `<article class="fan-card done" id="fx-${esc(f.id)}"><p class="fan-when">J${esc(f.round_no)}</p>${scoreHead(f.home_team, f.away_team, esc(f.result.home_score) + '<em>–</em>' + esc(f.result.away_score), tr('Terminé', 'انتهت', 'Final'), w)}${dist}${p ? `<p class="fan-mine">${tr('Ton pronostic', 'توقّعك', 'Your prediction')} : <b>${esc(p.winner === 'home' ? f.home_team : f.away_team)}</b> · <b class="fan-gain ${pts ? 'pos' : 'neg'}">+${pts} ${PTS()}</b></p>` : ''}</article>`;
  }
  const chips = `<div class="fan-chips"><label><input type="radio" name="margin" value=""${p?.margin == null ? ' checked' : ''}><span>${tr('Sans écart', 'بدون فارق', 'No margin')}</span></label>${MARGINS.map(([v, l]) => `<label><input type="radio" name="margin" value="${v}"${p?.margin === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const form = f.open ? `<form class="fan-form" data-fan-form="predict" data-fixture="${esc(f.id)}" data-season="${esc(season)}"><fieldset class="fan-winner"><legend>${tr('Qui gagne ?', 'من سيفوز؟', 'Who wins?')}</legend>${['home', 'away'].map(s => { const code = s === 'home' ? f.home_team : f.away_team; return `<label><input type="radio" name="winner" value="${s}" required${p?.winner === s ? ' checked' : ''}><span style="--c:${color(code)}">${esc(code)}</span></label>`; }).join('')}</fieldset><fieldset class="fan-margin"><legend>${tr('Avec quel écart ? (bonus +2)', 'بأيّ فارق؟ (مكافأة +2)', 'By how much? (+2 bonus)')}</legend>${chips}</fieldset><button type="submit"${busy ? ' disabled' : ''}>${p ? tr('Modifier mon pronostic', 'عدّل توقّعي', 'Update my prediction') : tr('Valider mon pronostic', 'أكّد توقّعي', 'Submit my prediction')}</button>${note(target)}</form>` : `<p class="muted">${tr('Pronostics clos : match en cours ou résultat pas encore importé.', 'التوقّعات مغلقة: المباراة جارية أو النتيجة لم تُضف بعد.', 'Predictions closed: game in progress or result not imported yet.')}</p>`;
  return `<article class="fan-card${p ? ' picked' : ''}" id="fx-${esc(f.id)}"><p class="fan-when">J${esc(f.round_no)} · ${esc(when(f.tipoff_at))}${p ? ` <span class="fan-tag">✓ ${tr('pronostiqué', 'تم التوقّع', 'predicted')}</span>` : ''}</p>${scoreHead(f.home_team, f.away_team, tr('VS', 'ضد', 'VS'), countdown(f.tipoff_at), null)}${duel(f, forms)}${form}${dist}</article>`;
}

function podium(board, my) {
  if (!board.length) return '';
  const order = [board[1], board[0], board[2]].filter(Boolean);
  return '<div class="fan-podium">' + order.map(l => { const rank = board.indexOf(l) + 1; return `<div class="fan-step r${rank}${my && l.code === my.code ? ' me' : ''}"><span class="fan-medal">${['🥇', '🥈', '🥉'][rank - 1]}</span><b>${esc(l.code)}</b><strong>${l.points}</strong><small>${PTS()}</small></div>`; }).join('') + '</div>';
}

function calendarAdmin(data, season, res) {
  const teams = [...data.teams].sort((a, b) => a.code.localeCompare(b.code)).map(t => `<option value="${esc(t.code)}">${esc(t.code)}</option>`).join('');
  const next = Math.max(0, ...data.matches.filter(m => m.season_code === season).map(m => m.round_no)) + 1;
  const rows = (res?.fixtures ?? []).filter(f => !f.result).map(f => `<tr><td>J${esc(f.round_no)}</td><td>${esc(f.home_team)} – ${esc(f.away_team)}</td><td>${esc(when(f.tipoff_at))}</td><td>${f.ballots}</td><td>${f.ballots ? '' : `<button type="button" class="secondary" data-fan-del="${esc(f.id)}" data-season="${esc(season)}">Retirer</button>`}</td></tr>`).join('');
  return section('fan-admin', 'ESPACE PRO', 'Calendrier des matchs à venir · espace pro', `<form class="fan-form fan-admin" data-fan-form="fixture" data-season="${esc(season)}"><div class="field"><label for="fx-round">Journée</label><input id="fx-round" name="round" type="number" min="1" max="99" value="${next}" required></div><div class="field"><label for="fx-home">Domicile</label><select id="fx-home" name="home" required>${teams}</select></div><div class="field"><label for="fx-away">Extérieur</label><select id="fx-away" name="away" required>${teams}</select></div><div class="field"><label for="fx-time">Coup d’envoi (heure de Tunis)</label><input id="fx-time" name="tipoff" type="datetime-local" required></div><button type="submit"${busy ? ' disabled' : ''}>Ajouter ou corriger</button></form>${note('fixture')}${rows ? `<div class="table-wrap"><table><thead><tr><th>Journée</th><th>Match</th><th>Coup d’envoi</th><th>Pronostics</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Aucun match à venir saisi.</p>'}<p class="muted">Pour corriger une heure : ressaisir le même match (même journée, domicile, extérieur) avec la bonne heure. Les pronostics ferment automatiquement au coup d’envoi. Un match qui a déjà des pronostics ne peut plus être retiré. Le résultat est lu dans les matchs importés.</p>`);
}

// Toutes les affiches de la saison (avec ou sans résultat) et l'heure du serveur, pour public/matchday.js.
// status : loading | ok | error. Une indisponibilité du calendrier laisse les résultats consultables.
// État du vote MVP d'un match, pour les boutons hors de l'Espace fans : 'loading', 'open', 'closed'
// (résultats consultables) ou 'none' (feuille non validée, journée inconnue, service indisponible).
// Espace fans entièrement chargé (votes et profil de l'appareil) : plus de nouveau rendu attendu.
export function fansReady(season) { return results.get(season)?.status !== 'loading' && mine.get(season)?.status !== 'loading'; }

export function mvpVote(season, matchId) {
  const c = loadResults(season);
  if (c.status === 'loading') return {status: 'loading'};
  if (c.status !== 'ok') return {status: 'none'};
  for (const r of c.data.rounds ?? []) {
    const m = (r.matches ?? []).find(x => String(x.match_id) === String(matchId));
    if (m) return {status: !m.votable ? 'none' : r.open ? 'open' : 'closed', round: r.round_no};
  }
  return {status: 'none'};
}

export function fixturesState(season) {
  const c = loadResults(season);
  if (c.status !== 'ok') return {status: c.status, fixtures: c.status === 'error' ? [] : null, now: Date.now()};
  const skew = c.data.now ? Date.parse(c.data.now) - (c.at ??= Date.now()) : 0;
  return {status: 'ok', fixtures: c.data.fixtures ?? [], now: Date.now() + (Number.isFinite(skew) ? skew : 0)};
}
export const fixtureWhen = iso => when(iso);
export function fansScreen(data, season, roundNo, access) {
  teamNames = new Map(data.teams.map(t => [t.code, t.name || t.code]));
  if (colors.size < data.teams.length) colors = new Map([...data.teams].map(t => t.code).sort().map((c, i) => [c, PALETTE[i % PALETTE.length]]));
  const rc = loadResults(season), mc = loadMine(season);
  const title = tr('Espace fans', 'فضاء المشجعين', 'Fan zone');
  if (rc.status === 'loading') return section('fan-load', title, tr('Chargement des votes…', 'جارٍ تحميل الأصوات…', 'Loading votes…'), '');
  if (rc.status === 'error') return section('fan-load', title, tr('Indisponible pour l’instant', 'غير متاح حاليًا', 'Unavailable for now'), `<div class="state-empty"><p>${esc(rc.error)}</p></div>`);
  const res = rc.data, my = mc.status === 'ok' ? mc.data : null, forms = teamForm(data, season);
  // Compte à rebours sur l'horloge du serveur (cohérent avec l'ouverture des pronostics).
  const skew = res.now ? Date.parse(res.now) - (rc.at ??= Date.now()) : 0; clock = () => Date.now() + skew;
  const round = res.rounds.find(r => r.round_no === Number(roundNo)) ?? res.rounds.at(-1);
  const games = round ? data.matches.filter(m => m.season_code === season && m.round_no === round.round_no) : [];
  const upcoming = res.fixtures.filter(f => !f.result), open = upcoming.filter(f => f.open), done = res.fixtures.filter(f => f.result).reverse().slice(0, 6);
  const next = open[0], rank = my ? res.leaderboard.findIndex(l => l.code === my.code) : -1;
  const pr = my ? fanProfile(my, res, data.matches) : null;
  const roundVotes = round ? round.matches.reduce((s, m) => s + m.ballots, 0) + (round.team?.ballots ?? 0) : 0;
  const status = round ? (round.open ? `<span class="fan-chip open">● ${tr('Votes ouverts jusqu’au', 'التصويت مفتوح حتى', 'Voting open until')} ${esc(day(new Date(Date.parse(round.closes_at) - 1).toISOString()))}</span>` : `<span class="fan-chip">${tr('Votes clos', 'التصويت مغلق', 'Voting closed')}</span>`) : '';
  // Missions : ce qui reste à faire cette semaine, avec le gain d'XP.
  const openMvp = round?.open ? round.matches.filter(m => m.votable && !my?.mvp?.[String(m.match_id)]).length : 0;
  const teamTodo = round?.open && !my?.team?.[String(round.round_no)];
  const predTodo = open.filter(f => !my?.predictions?.[String(f.id)]).length;
  const missions = [
    [openMvp, '⭐', tr(`Élire ${openMvp} MVP`, `اختر ${openMvp} أفضل لاعب`, `Pick ${openMvp} MVP(s)`), 10 * openMvp, 'fan-mvp'],
    [teamTodo ? 1 : 0, '📋', tr('Composer ton équipe type', 'كوّن تشكيلتك', 'Build your team of the round'), 20, 'fan-team'],
    [predTodo, '🔭', tr(`Pronostiquer ${predTodo} match(s)`, `توقّع ${predTodo} مباراة`, `Predict ${predTodo} game(s)`), 5 * predTodo, 'fan-pred'],
  ].filter(m => m[0] > 0);
  const tiles = [
    [roundVotes, tr('votes', 'صوت', 'votes') + ' J' + (round?.round_no ?? '—')],
    [open.length, tr('matchs à pronostiquer', 'مباراة للتوقّع', 'games to predict')],
    [res.fans ?? 0, tr('pronostiqueurs classés', 'متوقّع مصنّف', 'ranked predictors')],
    [pr ? pr.level : '…', pr ? pr.levelName : tr('chargement', 'تحميل', 'loading')],
  ];
  const nav = [['fan-me', tr('Mon profil', 'ملفي', 'My profile')], ['fan-mvp', tr('MVP', 'أفضل لاعب', 'MVP')], ['fan-team', tr('Équipe type', 'التشكيلة', 'Team')], ['fan-pred', tr('Pronostics', 'التوقّعات', 'Predictions')], ['fan-board', tr('Classement', 'الترتيب', 'Leaderboard')]];
  const hero = `<section class="fan-hero"><div class="fan-hero-main"><p class="eyebrow">${tr('ESPACE FANS · Yalla, HoopSalla !', 'فضاء المشجعين · يلا هوب سلة!', 'FAN ZONE · Yalla, HoopSalla!')}</p><h2>${tr('Vote, pronostique, grimpe au classement', 'صوّت، توقّع، وتصدّر الترتيب', 'Vote, predict, climb the leaderboard')}</h2><p>${tr('Élis le MVP de chaque match, compose l’équipe type de la journée et pronostique les prochains matchs. Chaque action rapporte de l’XP et débloque des badges.', 'اختر أفضل لاعب في كل مباراة، كوّن تشكيلة الجولة، وتوقّع المباريات القادمة. كل مشاركة تمنحك نقاط خبرة وشارات.', 'Pick each game’s MVP, build the team of the round and predict the next games. Every action earns XP and unlocks badges.')}</p>${next ? `<a class="fan-next" href="#fan-pred" data-fan-jump="fan-pred">${badge(next.home_team, 'sm')}<b>${esc(next.home_team)} – ${esc(next.away_team)}</b>${badge(next.away_team, 'sm')}<span>${tr('Prochain match', 'المباراة القادمة', 'Next game')} ${esc(countdown(next.tipoff_at))}</span></a>` : ''}</div><div class="fan-hero-kpis">${tiles.map(([v, l]) => `<div><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('')}</div></section>`
    + (missions.length ? `<section class="fan-missions" aria-label="${esc(tr('Missions de la semaine', 'مهام الأسبوع', 'This week’s missions'))}"><b class="fan-missions-title">${tr('Missions de la semaine', 'مهام الأسبوع', 'This week’s missions')}</b>${missions.map(([, icon, label, xp, id]) => `<a href="#${id}" data-fan-jump="${id}" class="fan-mission"><span aria-hidden="true">${icon}</span>${esc(label)}<em>+${xp} XP</em></a>`).join('')}</section>` : (my ? `<section class="fan-missions done"><b>✓ ${tr('Toutes les missions de la semaine sont faites. Reviens après la prochaine journée !', 'أنجزت كل مهام الأسبوع. عد بعد الجولة القادمة!', 'All of this week’s missions are done. Come back after the next round!')}</b></section>` : ''))
    + `<nav class="fan-nav" aria-label="${esc(title)}">${nav.map(([id, l]) => `<a href="#${id}" data-fan-jump="${id}">${esc(l)}</a>`).join('')}</nav>`;
  const profile = pr ? profilePanel(pr, my, rank) : '';
  const mvp = round ? section('fan-mvp', tr('MVP des matchs', 'أفضل لاعب في المباراة', 'Game MVP') + ' · J' + round.round_no, tr('Élis le meilleur joueur de chaque match', 'اختر أفضل لاعب في كل مباراة', 'Pick the best player of each game'), status + '<div class="fan-grid">' + games.map(g => mvpCard(data, season, round, g, round.matches.find(x => String(x.match_id) === String(g.id)), my)).join('') + '</div>') : '';
  const team = round ? teamPanel(data, season, round, games, round, my) : '';
  const rules = `<p class="muted fan-rules">${tr('Barème', 'نظام النقاط', 'Scoring')} : <b>${res.rules.points.winner} ${PTS()}</b> ${tr('pour le bon vainqueur', 'للفائز الصحيح', 'for the right winner')}, <b>+${res.rules.points.margin}</b> ${tr('si l’écart prévu est à', 'إذا كان الفارق المتوقّع في حدود', 'if the predicted margin is within')} ${res.rules.points.marginTolerance} ${tr('points près', 'نقاط', 'points')}.</p>`;
  const preds = section('fan-pred', tr('Pronostics', 'التوقّعات', 'Predictions'), tr('Qui va gagner les prochains matchs ?', 'من سيفوز في المباريات القادمة؟', 'Who wins the next games?'), rules + (upcoming.length ? '<div class="fan-grid">' + upcoming.map(f => fixtureCard(season, f, my, forms)).join('') + '</div>' : `<div class="state-empty"><strong>${tr('Aucun match à venir publié', 'لا توجد مباريات قادمة منشورة', 'No upcoming games published')}</strong><p>${tr('Le calendrier des prochaines journées apparaîtra ici dès qu’il sera saisi.', 'سيظهر هنا برنامج الجولات القادمة فور إضافته.', 'The next rounds will appear here once entered.')}</p></div>`) + (done.length ? `<h3 class="fan-sub">${tr('Derniers résultats', 'آخر النتائج', 'Latest results')}</h3><div class="fan-grid">` + done.map(f => fixtureCard(season, f, my, forms)).join('') + '</div>' : ''));
  const board = section('fan-board', tr('Classement', 'الترتيب', 'Leaderboard'), tr('Les meilleurs pronostiqueurs', 'أفضل المتوقّعين', 'Top predictors'), res.leaderboard.length ? podium(res.leaderboard, my) + `<div class="table-wrap"><table><thead><tr><th>#</th><th>${tr('Fan', 'المشجع', 'Fan')}</th><th>${tr('Points', 'النقاط', 'Points')}</th><th>${tr('Pronostics', 'التوقّعات', 'Predictions')}</th><th>${tr('Bons vainqueurs', 'فائز صحيح', 'Right winners')}</th></tr></thead><tbody>${res.leaderboard.map((l, i) => `<tr${my && l.code === my.code ? ' class="fan-me"' : ''}><td>${i + 1}</td><td>${esc(l.code)}${my && l.code === my.code ? ' (' + tr('toi', 'أنت', 'you') + ')' : ''}</td><td><b>${l.points}</b></td><td>${l.played}</td><td>${l.correct}</td></tr>`).join('')}</tbody></table></div>` : `<div class="state-empty"><strong>${tr('Le classement démarre après le premier match pronostiqué.', 'يبدأ الترتيب بعد أول مباراة متوقّعة.', 'The leaderboard starts after the first predicted game.')}</strong><p>${tr('Pronostique dès maintenant pour viser le podium.', 'توقّع الآن لتنافس على المنصّة.', 'Predict now to aim for the podium.')}</p></div>`);
  const admin = access === 'admin' ? calendarAdmin(data, season, res) : '';
  return `<div class="fans">${hero}${profile}${mvp}${team}${preds}${board}${admin}<p class="muted fan-foot">${tr(`Les votes des fans sont une opinion : ils n’entrent dans aucune statistique ni aucun modèle. Un vote par appareil ; un plafond par connexion limite les abus. Les votes de chaque journée ferment ${res.rules.vote_days} jours après son dernier match.`, `أصوات المشجعين رأي فقط: لا تدخل في أي إحصائية أو نموذج. صوت واحد لكل جهاز، مع حدّ لكل اتصال لمنع التجاوزات. يُغلق تصويت كل جولة بعد ${res.rules.vote_days} أيام من آخر مبارياتها.`, `Fan votes are opinions: they never enter any statistic or model. One vote per device; a per-connection cap limits abuse. Each round’s voting closes ${res.rules.vote_days} days after its last game.`)}</p></div>`;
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
    const q = document.getElementById('fan-team-search')?.value ?? '', top = document.querySelector('.fan-picker')?.scrollTop ?? 0;
    ctx.rerender();
    const pk = document.querySelector('.fan-picker'); if (pk) pk.scrollTop = top;
    // Le terrain « Ton 5 » se met à jour ; la recherche en cours est conservée.
    const s = document.getElementById('fan-team-search');
    if (s && q) { s.value = q; s.dispatchEvent(new Event('input', {bubbles: true})); }
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'fan-team-search') return;
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('.fan-pick').forEach(l => { l.hidden = !!q && !l.dataset.name.includes(q); });
  });
  document.addEventListener('click', e => {
    const j = e.target.closest?.('[data-fan-jump]');
    if (j) { e.preventDefault(); document.getElementById(j.dataset.fanJump)?.scrollIntoView({behavior: 'smooth', block: 'start'}); return; }
    const b = e.target.closest?.('[data-fan-del]');
    if (b) send(b.dataset.season, {action: 'fixture-delete', id: b.dataset.fanDel}, 'fixture');
  });
}

// Oubli des résultats en cache (changement d'accès : public ↔ pro).
export function resetFans() { results.clear(); mine.clear(); notes.clear(); }
