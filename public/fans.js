// Espace fans : MVP de chaque match, équipe type de la journée, pronostics, classement et profil fan (niveaux, badges).
// Votes anonymes : un jeton aléatoire par appareil (localStorage), envoyé dans l'en-tête X-Fan-Id.
// Les résultats viennent de /api/fans ; noms, lignes de stats et formes viennent des données déjà chargées.
// Textes en trois langues via tr(fr, ar, en) ; la mise en page suit le sens de la page (RTL en arabe).
import {L, lang, locale} from './i18n.js';
import {preview} from './insights.js';
import {logoImg, teamLogo} from './profiles.js';
import {CLUB_COLORS} from './visual.js';
import {shareCard} from './share.js';
import {leaguesPanel, initLeagues, forgetLeagues} from './fanleagues.js';
import {playoffRound, playoutRound, latestRound, roundTag} from './phases.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tr = (fr, ar, en) => L({fr, ar, en});
const TZ = 'Africa/Tunis';
const when = iso => new Date(iso).toLocaleString(locale(), {timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
// Affiche dont seule la date est connue : jamais d'heure provisoire à l'écran.
const whenOf = f => f.time_tbc ? new Date(f.tipoff_at).toLocaleDateString(locale(), {timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short'}) + ' · ' + tr('heure à confirmer', 'التوقيت يُحدَّد لاحقًا', 'time TBC') : when(f.tipoff_at);
// Nom d'une journée : « Journée 12 », ou « Play-offs, journée 1 » (saison et phases posées par fansScreen).
let scope = {rounds: [], season: ''};
const roundTitle = r => { const p = playoffRound(scope.rounds, scope.season, r), o = playoutRound(scope.rounds, scope.season, r); return o ? tr('Play-out, journée', 'البلاي أوت، الجولة', 'Play-out, round') + ' ' + o : p ? tr('Play-offs, journée', 'الأدوار النهائية، الجولة', 'Playoffs, round') + ' ' + p : tr('Journée', 'الجولة', 'Round') + ' ' + r; };
const day = iso => new Date(iso).toLocaleDateString(locale(), {timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long'});
const pct = (n, d) => d ? Math.round(100 * n / d) : 0;
const num = (v, d = 1) => v == null || !Number.isFinite(v) ? '—' : v.toLocaleString(locale(), {maximumFractionDigits: d, minimumFractionDigits: d});
const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
const arGames = n => n === 1 ? 'مباراة واحدة' : n === 2 ? 'مباراتين' : n + (n <= 10 ? ' مباريات' : ' مباراة');
const PTS = () => tr('pts', 'نقطة', 'pts');
const section = (id, kicker, title, body, hidden = false) => `<section class="panel fan-panel" id="${id}"${hidden ? ' hidden' : ''}><div class="fan-head"><p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2></div>${body}</section>`;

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

let ctx = {rerender: () => {}, getAuth: () => '', setView: () => {}, setInvite: () => {}};
const results = new Map(), mine = new Map(), drafts = new Map(), notes = new Map();
// Choix envoyés mais pas encore relus (affichés tout de suite), envois en cours et dernier choix en attente, par cible.
const pending = new Map(), inflight = new Set(), queued = new Map();
// Blocs dépliés par le visiteur : gardés d'un rendu à l'autre.
const unfolded = new Map();
const fold = (key, open, cls, summary, body) => `<details class="${cls}" data-fan-fold="${esc(key)}"${unfolded.get(key) ?? open ? ' open' : ''}><summary>${summary}</summary>${body}</details>`;
// Profil en cours de modification (null : formulaire fermé), gardé d'un rendu à l'autre.
let editing = null;
// E-mail du profil : étape en cours (adresse, puis code reçu) et action à confirmer. L'adresse n'est gardée que le temps de la saisie.
let mail = {step: 'email', email: ''}, asking = '';
const AVATARS = {ball: '🏀', fire: '🔥', star: '⭐', crown: '👑', bolt: '⚡', lion: '🦁', eagle: '🦅', wolf: '🐺', drum: '🥁', horn: '📣', rocket: '🚀', cool: '😎'};
const avatar = a => `<span class="fan-ava" aria-hidden="true">${AVATARS[a] ?? AVATARS.ball}</span>`;
// Nom affiché d'un fan : son pseudo, sinon le code donné par le site. Jamais traduit.
const fanName = l => `<bdi data-no-tr>${esc(l.name || l.code)}</bdi>`;
let mvpActive = '', boardMode = 'season', pickTeam = '', shown = null, teamNames = new Map();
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
  c.done = fetch(url, opts).then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw Error(j?.error || tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + r.status + ')'); c.status = 'ok'; c.data = j; })
    .catch(e => { c.status = 'error'; c.error = e.message; }).finally(() => { if (cache.get(season) === c) ctx.rerender(); });
  return c;
}
const loadResults = season => load(results, season, '/api/fans?' + new URLSearchParams({season}), {headers: ctx.getAuth() ? {Authorization: ctx.getAuth()} : {}, cache: ctx.getAuth() ? 'no-store' : 'default'});
const loadMine = season => load(mine, season, '/api/fans?' + new URLSearchParams({season, mine: '1'}), {headers: headers(), cache: 'no-store'});

// Calendrier et votes prêts avant le premier affichage ; mes choix seulement dans l'espace fans.
export const warmFans = (season, own) => Promise.all([loadResults(season).done, own && loadMine(season).done]);

const DONE = () => ({
  mvp: tr('Vote enregistré ! +10 XP', 'تم تسجيل صوتك! ‎+10 XP', 'Vote saved! +10 XP'),
  team: tr('Équipe type enregistrée ! +20 XP', 'تم تسجيل تشكيلتك! ‎+20 XP', 'Team of the round saved! +20 XP'),
  predict: tr('Pronostic enregistré ! +5 XP', 'تم تسجيل توقّعك! ‎+5 XP', 'Prediction saved! +5 XP'),
  change: tr('Changement enregistré.', 'تم حفظ التغيير.', 'Change saved.'),
  profile: tr('Profil enregistré.', 'تم حفظ ملفك.', 'Profile saved.'), 'profile-hide': 'Pseudo mis à jour.',
  fixture: 'Match ajouté au calendrier.', del: 'Match retiré du calendrier.',
});
// Refus d'un pseudo : le serveur donne un code, le texte suit la langue de la page.
const REFUSED = () => ({
  nick_format: tr('Choisis un pseudo de 2 à 16 lettres ou chiffres, avec 5 chiffres au plus.', 'اختر اسمًا من 2 إلى 16 حرفًا أو رقمًا، بخمسة أرقام على الأكثر.', 'Choose a nickname of 2 to 16 letters or digits, with 5 digits at most.'),
  nick_refused: tr('Ce pseudo n’est pas autorisé. Essaies-en un autre.', 'هذا الاسم غير مسموح به. جرّب اسمًا آخر.', 'This nickname is not allowed. Try another one.'),
  nick_taken: tr('Ce pseudo est déjà pris. Essaies-en un autre.', 'هذا الاسم مستعمل بالفعل. جرّب اسمًا آخر.', 'This nickname is already taken. Try another one.'),
  mail_off: tr('L’e-mail n’est pas disponible pour l’instant.', 'البريد الإلكتروني غير متاح حاليًا.', 'Email is not available for now.'),
  mail_format: tr('Cette adresse e-mail n’est pas valide. Vérifie-la.', 'عنوان البريد غير صحيح. تحقّق منه.', 'This email address is not valid. Check it.'),
  mail_linked: tr('Un e-mail est déjà associé à ce profil.', 'يوجد بريد مرتبط بهذا الملف بالفعل.', 'An email is already linked to this profile.'),
  mail_limit: tr('Trop de codes demandés. Réessaie demain.', 'طُلبت رموز كثيرة. حاول غدًا.', 'Too many codes requested. Try again tomorrow.'),
  mail_send: tr('Le code n’a pas pu être envoyé. Vérifie l’adresse ou réessaie plus tard.', 'تعذّر إرسال الرمز. تحقّق من العنوان أو حاول لاحقًا.', 'The code could not be sent. Check the address or try again later.'),
  mail_code: tr('Ce code n’est pas le bon. Vérifie l’e-mail reçu.', 'الرمز غير صحيح. راجع الرسالة التي وصلتك.', 'This code is not right. Check the email you received.'),
  mail_expired: tr('Ce code a expiré. Demande un nouveau code.', 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.', 'This code has expired. Ask for a new one.'),
  mail_tries: tr('Trop d’essais. Demande un nouveau code.', 'محاولات كثيرة. اطلب رمزًا جديدًا.', 'Too many attempts. Ask for a new code.'),
  nick_limit: tr('Trop de profils créés depuis cette connexion. Réessaie demain.', 'أُنشئت ملفات كثيرة من هذا الاتصال. حاول غدًا.', 'Too many profiles created from this connection. Try again tomorrow.'),
});
// Range un choix (envoyé ou relu) dans les votes de l'appareil.
function applyChoice(my, b) {
  if (b.action === 'mvp') my.mvp[String(b.match_id)] = String(b.player_id);
  else if (b.action === 'team') my.team[String(b.round_no)] = b.player_ids.map(String);
  else if (b.action === 'predict') my.predictions[String(b.fixture_id)] = {winner: b.winner, margin: b.margin};
}
const copyMine = my => ({...my, mvp: {...my?.mvp}, team: {...my?.team}, predictions: {...my?.predictions}});
function choices(season, my) {
  const out = copyMine(my);
  for (const p of pending.values()) if (p.season === season) applyChoice(out, p.body);
  return out;
}
async function send(season, body, target) {
  const vote = ['mvp', 'team', 'predict'].includes(body.action);
  // Un choix changé pendant l'envoi part juste après : seul le dernier compte.
  if (inflight.has(target)) { if (vote) { queued.set(target, [season, body]); pending.set(target, {season, body}); ctx.rerender(); } return; }
  const before = vote ? choices(season, mine.get(season)?.data) : null;
  const again = before && (body.action === 'mvp' ? before.mvp[body.match_id] : body.action === 'team' ? before.team[body.round_no] : before.predictions[body.fixture_id]);
  inflight.add(target);
  if (vote) pending.set(target, {season, body});
  for (const [k, n] of notes) if (n.kind === 'ok') notes.delete(k);
  notes.set(target, {kind: 'wait', text: tr('Envoi…', 'جارٍ الإرسال…', 'Sending…')}); ctx.rerender();
  try {
    const r = await fetch('/api/fans?' + new URLSearchParams({season}), {method: 'POST', headers: {...headers(), 'Content-Type': 'application/json'}, body: JSON.stringify({season, ...body}), cache: 'no-store'});
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Error(REFUSED()[j?.code] || j?.error || tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + r.status + ')');
    if (j?.results) results.set(season, {status: 'ok', data: j.results});
    const m = mine.get(season);
    if (body.action === 'profile') {
      setFav(body.team);
      editing = null; forgetLeagues();
      // Le profil vaut pour toutes les saisons : les autres seront relues.
      for (const k of [...mine.keys()]) if (k !== season) mine.delete(k);
      for (const k of [...results.keys()]) if (k !== season) results.delete(k);
      if (m?.status === 'ok') m.data = {...m.data, profile: j.profile}; else mine.delete(season);
    } else
    // Votes déjà chargés : on y range le choix. Sinon la réponse en route est périmée, on les relit.
    if (vote && m?.status === 'ok') { m.data = copyMine(m.data); applyChoice(m.data, body); if (!queued.has(target)) pending.delete(target); } else mine.delete(season);
    notes.set(target, {kind: 'ok', text: again ? DONE().change : DONE()[body.action === 'fixture-delete' ? 'del' : body.action]});
  } catch (e) { if (!queued.has(target)) pending.delete(target); notes.set(target, {kind: 'error', text: e.message}); }
  finally {
    inflight.delete(target);
    const q = queued.get(target); queued.delete(target);
    if (q) send(q[0], q[1], target); else ctx.rerender();
  }
}
// Appareil remis à zéro : un nouvel identifiant aléatoire, donc un nouveau profil vide.
function forgetDevice() {
  try { localStorage.removeItem('btn-fan-id'); } catch {}
  setFav(''); forgetChoices();
}
const forgetChoices = () => { mine.clear(); drafts.clear(); pending.clear(); queued.clear(); editing = null; forgetLeagues(); };
const setFav = team => { try { if (team) localStorage.setItem('btn-fav-team', team); else localStorage.removeItem('btn-fav-team'); } catch {} };
// E-mail et données du profil : demande et vérification du code, dissociation, déconnexion, effacement.
async function account(season, action, extra = {}) {
  if (inflight.has('account')) return;
  asking = '';
  const say = (kind, text) => notes.set('account', {kind, text});
  if (action === 'logout') { forgetDevice(); mail = {step: 'email', email: ''}; say('ok', tr('Tu es déconnecté sur ce téléphone.', 'تم تسجيل خروجك من هذا الهاتف.', 'You are signed out on this phone.')); ctx.rerender(); return; }
  inflight.add('account'); say('wait', tr('Envoi…', 'جارٍ الإرسال…', 'Sending…')); ctx.rerender();
  try {
    const r = await fetch('/api/fans?' + new URLSearchParams({season}), {method: 'POST', headers: {...headers(), 'Content-Type': 'application/json'}, body: JSON.stringify({season, action, lang, ...extra}), cache: 'no-store'});
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      if (['mail_expired', 'mail_tries'].includes(j?.code)) mail.step = 'email';
      throw Error(REFUSED()[j?.code] || j?.error || tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + r.status + ')');
    }
    if (action === 'email-code') { mail.step = 'code'; say('ok', tr('Code envoyé. Regarde aussi dans les indésirables.', 'تم إرسال الرمز. راجع أيضًا البريد غير المرغوب فيه.', 'Code sent. Check your spam folder too.')); }
    else {
      mail = {step: 'email', email: ''};
      if (j?.results) { results.clear(); results.set(season, {status: 'ok', data: j.results}); }
      if (action === 'erase') { forgetDevice(); say('ok', tr('Tes votes et ton profil sont effacés.', 'تم حذف أصواتك وملفك.', 'Your votes and profile are deleted.')); }
      else {
        // Un autre profil a pu s'ouvrir ici : ses votes et son club sont relus.
        if (j?.restored) { forgetChoices(); setFav(j.profile?.team); }
        mine.clear(); forgetLeagues();
        say('ok', action === 'email-unlink' ? tr('E-mail dissocié.', 'تم فصل البريد.', 'Email unlinked.') : j?.restored ? tr('Ton profil est de retour.', 'عاد ملفك.', 'Your profile is back.') : tr('E-mail associé à ton profil.', 'تم ربط البريد بملفك.', 'Email linked to your profile.'));
      }
    }
  } catch (e) { say('error', e.message); }
  finally { inflight.delete('account'); ctx.rerender(); }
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
    s.n++; s.pf += pf; s.pa += pa; if (pf > pa) s.w++; else s.l++; s.form.push(pf > pa); s.games.push({opp, pf, pa, round: g.round_no, tag: roundTag(data.rounds, season, g.round_no)});
    out.set(code, s);
  }
  return out;
}
const formDots = s => '<span class="fan-form-dots">' + (s?.form ?? []).slice(-5).map(w => `<i class="${w ? 'w' : 'l'}" title="${w ? tr('Victoire', 'فوز', 'Win') : tr('Défaite', 'هزيمة', 'Loss')}">${w ? tr('V', 'ف', 'W') : tr('D', 'خ', 'L')}</i>`).join('') + '</span>';

// Journées proposées dans le filtre : celles de la saison qui ont au moins un box score validé, la plus récente d'abord.
export function fanRounds(data, season) {
  const ms = data.matches.filter(m => m.season_code === season && m.verified), last = latestRound(data.rounds, season, ms);
  return [...new Set(ms.map(m => m.round_no))].sort((a, b) => (b === last) - (a === last) || b - a);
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

// Pseudo, avatar et club : carte du fan, puis formulaire quand il touche « Modifier mon profil ».
function identity(my, season) {
  const p = my.profile, club = p ? p.team : favTeam();
  if (!editing) return `<div class="fan-id">${avatar(p?.avatar)}<div><b>${fanName({name: p?.name, code: my.code})}</b><small>${club ? badge(club, 'sm') + ' ' + esc(club) : tr('Aucun club choisi', 'لم تختر ناديًا', 'No club chosen')}</small></div><button type="button" class="secondary" data-fan-edit="1" data-season="${esc(season)}">${p ? tr('Modifier mon profil', 'عدّل ملفي', 'Edit my profile') : tr('Personnaliser mon profil', 'خصّص ملفي', 'Customise my profile')}</button></div>${p?.hidden && p.name ? `<p class="fan-hint">${tr('Ton pseudo a été masqué par l’administration : le classement montre ton code.', 'أخفت الإدارة اسمك: يظهر رمزك في الترتيب.', 'Your nickname was hidden by the site team: the leaderboard shows your code.')}</p>` : ''}${note('profile')}`;
  const busy = inflight.has('profile') ? ' disabled' : '';
  return `<form class="fan-form fan-edit" data-fan-form="profile" data-season="${esc(season)}">
    <div class="field"><label for="fan-nick">${tr('Pseudo', 'الاسم المستعار', 'Nickname')}</label><input id="fan-nick" name="name" type="text" maxlength="16" autocomplete="off" spellcheck="false" dir="auto" data-no-tr value="${esc(editing.name)}" placeholder="${esc(my.code)}" aria-describedby="fan-nick-help"><small id="fan-nick-help" class="muted">${tr('Visible par tous dans le classement. N’écris pas ton nom complet. Laisse vide pour garder ton code.', 'يظهر للجميع في الترتيب. لا تكتب اسمك الكامل. اتركه فارغًا للاحتفاظ برمزك.', 'Everyone sees it on the leaderboard. Do not use your full name. Leave it empty to keep your code.')}</small></div>
    <fieldset class="fan-avas"><legend>${tr('Avatar', 'الصورة الرمزية', 'Avatar')}</legend><div>${Object.entries(AVATARS).map(([k, x], i) => `<label><input type="radio" name="avatar" value="${k}"${k === editing.avatar ? ' checked' : ''} aria-label="${esc(tr('Avatar', 'صورة', 'Avatar') + ' ' + (i + 1))}"><span aria-hidden="true">${x}</span></label>`).join('')}</div></fieldset>
    <div class="field"><label for="fan-club">${tr('Ton club', 'ناديك', 'Your club')}</label><select id="fan-club" name="team"><option value="">${tr('Aucun', 'بدون', 'None')}</option>${[...teamNames.keys()].sort().map(c => `<option value="${esc(c)}"${c === editing.team ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    ${note('profile')}<div class="fan-edit-actions"><button type="submit"${busy}>${tr('Enregistrer', 'احفظ', 'Save')}</button><button type="button" class="secondary" data-fan-edit="0"${busy}>${tr('Annuler', 'إلغاء', 'Cancel')}</button></div></form>`;
}

// E-mail facultatif et gestion des données : sous les badges, dans Profil.
function accountBlock(my, season) {
  const on = my.email?.on, isLinked = my.email?.linked, busy = inflight.has('account') ? ' disabled' : '', s = `data-season="${esc(season)}"`;
  const field = mail.step === 'code'
    ? `<div class="field"><label for="fan-code">${tr('Code à 6 chiffres', 'الرمز المكوّن من 6 أرقام', '6-digit code')}</label><input id="fan-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" dir="ltr" required aria-describedby="fan-code-help"><small id="fan-code-help" class="muted">${tr('Envoyé à', 'أُرسل إلى', 'Sent to')} <bdi data-no-tr>${esc(mail.email)}</bdi>. ${tr('Il est valable 10 minutes.', 'صالح لمدة 10 دقائق.', 'It is valid for 10 minutes.')}</small></div>${note('account')}<div class="fan-edit-actions"><button type="submit"${busy}>${tr('Valider', 'تأكيد', 'Confirm')}</button><button type="button" class="secondary" data-fan-account="back"${busy}>${tr('Changer d’adresse', 'غيّر العنوان', 'Change address')}</button></div>`
    : `<div class="field"><label for="fan-email">${tr('Ton e-mail', 'بريدك الإلكتروني', 'Your email')}</label><input id="fan-email" name="email" type="email" autocomplete="email" maxlength="254" dir="ltr" data-no-tr required value="${esc(mail.email)}" aria-describedby="fan-email-help"><small id="fan-email-help" class="muted">${tr('Il sert seulement à t’envoyer un code. Il n’est ni affiché ni enregistré en clair. S’il a déjà un profil, ce profil s’ouvrira ici à la place de l’actuel.', 'يُستعمل فقط لإرسال رمز إليك. لا يُعرض ولا يُحفظ بشكل مقروء. إذا كان له ملف سابق، فسيُفتح هنا بدل الملف الحالي.', 'It is only used to send you a code. It is never shown, nor stored in readable form. If it already has a profile, that profile opens here instead of the current one.')}</small></div>${note('account')}<div class="fan-edit-actions"><button type="submit"${busy}>${tr('Recevoir un code', 'أرسل لي رمزًا', 'Send me a code')}</button></div>`;
  const title = isLinked ? tr('E-mail associé', 'البريد مرتبط', 'Email linked') : tr('Retrouve ton profil sur un autre téléphone', 'استرجع ملفك على هاتف آخر', 'Get your profile back on another phone');
  const lead = isLinked ? tr('Sur un nouveau téléphone, ouvre Profil et saisis le même e-mail pour retrouver tes votes et tes points.', 'على هاتف جديد، افتح ملفي وأدخل البريد نفسه لاسترجاع أصواتك ونقاطك.', 'On a new phone, open Profile and enter the same email to get your votes and points back.') : tr('Associe ton e-mail, c’est facultatif. Tu gardes tes votes, tes points et ton pseudo si tu changes de téléphone.', 'اربط بريدك، وهذا اختياري. تحتفظ بأصواتك ونقاطك واسمك إذا غيّرت هاتفك.', 'Link your email, it is optional. You keep your votes, points and nickname if you change phones.');
  const ASK = {
    logout: [tr('Me déconnecter ici', 'تسجيل الخروج هنا', 'Sign out here'), tr('Ce téléphone repartira avec un profil vide. Tu retrouveras le tien avec ton e-mail.', 'سيبدأ هذا الهاتف بملف فارغ. تسترجع ملفك ببريدك.', 'This phone will start with an empty profile. You get yours back with your email.')],
    'email-unlink': [tr('Dissocier l’e-mail', 'افصل البريد', 'Unlink the email'), tr('Tu gardes ton profil ici, mais tu ne pourras plus le retrouver ailleurs avec cet e-mail.', 'تحتفظ بملفك هنا، لكن لن تتمكن من استرجاعه بهذا البريد.', 'You keep your profile here, but you can no longer get it back with this email.')],
    erase: [tr('Effacer mes données', 'احذف بياناتي', 'Delete my data'), tr('Tes votes, tes pronostics, tes points et ton profil seront effacés pour toujours, sur tous tes appareils.', 'ستُحذف أصواتك وتوقّعاتك ونقاطك وملفك نهائيًا من كل أجهزتك.', 'Your votes, predictions, points and profile will be deleted for good, on all your devices.')],
  };
  const keys = isLinked ? ['logout', 'email-unlink', 'erase'] : ['erase'];
  const manage = ASK[asking] && keys.includes(asking)
    ? `<div class="fan-ask" role="alertdialog" aria-labelledby="fan-ask-text"><p id="fan-ask-text">${ASK[asking][1]}</p><div class="fan-edit-actions"><button type="button" data-fan-account="${asking}" ${s}${busy}>${ASK[asking][0]}</button><button type="button" class="secondary" data-fan-ask=""${busy}>${tr('Annuler', 'إلغاء', 'Cancel')}</button></div></div>`
    : `<div class="fan-manage">${keys.map(k => `<button type="button" class="secondary" data-fan-ask="${k}"${busy}>${ASK[k][0]}</button>`).join('')}</div>`;
  const form = on && !isLinked;
  return `<section class="fan-account" id="fan-account">${form || isLinked ? `<h3 class="fan-sub">${isLinked ? '✓ ' : ''}${title}</h3><p class="fan-hint">${lead}</p>` : ''}${form ? `<form class="fan-form fan-edit" data-fan-form="${mail.step === 'code' ? 'email-verify' : 'email-code'}" ${s}>${field}</form>` : note('account')}${manage}</section>`;
}

function profilePanel(pr, my, rank, hidden, season) {
  const span = pr.nextAt == null ? 1 : pr.nextAt - pr.floor, into = pr.nextAt == null ? 1 : pr.xp - pr.floor, w = Math.round(100 * into / span);
  const done = pr.badges.filter(b => b.done).length;
  const tiles = [[pr.votes, tr('votes MVP', 'صوت لأفضل لاعب', 'MVP votes')], [pr.teams, tr('équipes types', 'تشكيلة', 'teams')], [pr.preds, tr('pronostics', 'توقّعات', 'predictions')], [pr.points, tr('points de pronostic', 'نقاط التوقّع', 'prediction points')]];
  return section('fan-me', tr('Ton profil fan', 'ملفك كمشجّع', 'Your fan profile'), my.code, identity(my, season) + `<div class="fan-profile"><div class="fan-level"><div class="fan-level-ring" style="--p:${w}"><strong>${pr.level}</strong><small>${tr('niveau', 'المستوى', 'level')}</small></div><div class="fan-level-body"><b>${esc(pr.levelName)}</b><div class="fan-xp"><i style="width:${w}%"></i></div><p class="muted">${esc(pr.xp)} XP${pr.nextAt != null ? ' · ' + tr(`encore ${pr.nextAt - pr.xp} XP pour « ${pr.nextName} »`, `بقي ${pr.nextAt - pr.xp} XP للوصول إلى «${pr.nextName}»`, `${pr.nextAt - pr.xp} XP to “${pr.nextName}”`) : ' · ' + tr('niveau maximum', 'أعلى مستوى', 'max level')}${rank >= 0 ? ' · ' + tr('rang', 'الترتيب', 'rank') + ' #' + (rank + 1) : ''}</p><p class="fan-xp-rules muted">${tr('Vote MVP +10 · Équipe type +20 · Pronostic +5 · Chaque point de pronostic +10', 'صوت +10 · تشكيلة +20 · توقّع +5 · كل نقطة توقّع +10', 'MVP vote +10 · Team +20 · Prediction +5 · Each prediction point +10')}</p></div></div><div class="fan-tiles">${tiles.map(([v, l]) => `<div><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('')}</div></div>
    <h3 class="fan-sub">${tr('Badges', 'الشارات', 'Badges')} · <bdi dir="ltr">${done} / ${pr.badges.length}</bdi></h3><div class="fan-badges">${pr.badges.map(b => `<div class="fan-ach${b.done ? ' done' : ''}"><span class="fan-ach-icon" aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.goal)}</small><span class="fan-ach-bar"><i style="width:${pct(b.have, b.need)}%"></i></span><small class="fan-ach-count">${b.done ? tr('Débloqué', 'مفتوحة', 'Unlocked') : '<bdi dir="ltr">' + b.have + ' / ' + b.need + '</bdi>'}</small></div>`).join('')}</div>` + accountBlock(my, season), hidden);
}

function bars(entries, total, names) {
  if (!total) return `<p class="muted">${tr('Aucun vote pour l’instant. Sois le premier !', 'لا توجد أصوات بعد. كن الأول!', 'No votes yet. Be the first!')}</p>`;
  return '<div class="fan-bars">' + entries.map(([id, n], i) => { const p = names.get(id); return `<div class="fan-bar${i === 0 ? ' lead' : ''}"><span class="fan-bar-name">${i === 0 ? '<span class="fan-crown" aria-hidden="true">★</span>' : ''}${esc(p?.name ?? tr('Joueur', 'لاعب', 'Player'))} <small>${esc(p?.team ?? '')}</small></span><span class="fan-track"><i style="width:${pct(n, total)}%"></i></span><b dir="ltr">${pct(n, total)} %</b></div>`; }).join('') + `</div><p class="muted fan-count">${esc(plural(total, tr('vote', 'صوت', 'vote'), tr('votes', 'أصوات', 'votes')))}</p>`;
}
const top = (tally, k) => Object.entries(tally ?? {}).sort((a, b) => b[1] - a[1]).slice(0, k);

function scoreHead(home, away, mid, sub, winner) {
  const side = (code, win) => `<div class="fan-side${win ? ' win' : ''}" title="${esc(teamName(code))}">${badge(code, 'lg')}${logoImg(code, 'x') ? `<b>${esc(code)}</b>` : ''}</div>`;
  return `<div class="fan-score">${side(home, winner === 'home')}<div class="fan-score-mid"><strong>${mid}</strong><small>${esc(sub)}</small></div>${side(away, winner === 'away')}</div>`;
}

function mvpCard(data, season, round, g, res, my, hidden, next) {
  const ps = roster(data, [g.id]), names = new Map(ps.map(p => [p.id, p])), mineVote = my?.mvp?.[String(g.id)];
  const target = 'mvp:' + g.id, max = Math.max(1, ...ps.map(p => p.eff ?? 0));
  const attrs = `class="fan-card fan-mvp-card" id="mvp-${esc(g.id)}"${hidden ? ' hidden' : ''}`;
  const head = scoreHead(g.home_team, g.away_team, esc(g.home_score) + '<em>–</em>' + esc(g.away_score), tr('Terminé', 'انتهت', 'Final'), g.home_score > g.away_score ? 'home' : 'away');
  if (!res?.votable) return `<article ${attrs}>${head}<p class="muted">${tr('La feuille de ce match n’est pas encore complète. Le vote ouvre dès qu’elle arrive.', 'ورقة هذه المباراة غير مكتملة بعد. يُفتح التصويت فور وصولها.', 'This game’s box score is not complete yet. Voting opens as soon as it arrives.')}</p></article>`;
  const cand = p => `<label class="fan-cand"><input type="radio" name="player" value="${esc(p.id)}"${p.id === mineVote ? ' checked' : ''}>${badge(p.team, 'sm')}<span class="fan-cand-name"><b>${esc(p.name)}</b><span class="fan-stats">${statLine(p)}</span></span>${effBar(p, max)}</label>`;
  const rest = ps.slice(5);
  const list = `<div class="fan-cands">${ps.slice(0, 5).map(cand).join('')}</div>${rest.length ? fold('others:' + g.id, rest.some(p => p.id === mineVote), 'fan-more', `${tr('Autres joueurs', 'لاعبون آخرون', 'Other players')} (${rest.length})`, `<div class="fan-cands">${rest.map(cand).join('')}</div>`) : ''}`;
  const form = body => `<form class="fan-form" data-fan-form="mvp" data-match="${esc(g.id)}" data-season="${esc(season)}">${body}</form>`;
  const tally = `<h3 class="fan-sub">${round.open ? tr('Votes des fans', 'أصوات المشجعين', 'Fan votes') : tr('MVP des fans', 'أفضل لاعب حسب المشجعين', 'Fans’ MVP')}</h3>${bars(top(res.tally, 3), res.ballots, names)}`;
  const yours = mineVote ? `<p class="fan-mine">${tr('Ton vote', 'صوتك', 'Your vote')} : <b>${esc(names.get(mineVote)?.name ?? '—')}</b></p>` : '';
  if (!round.open) return `<article ${attrs}>${head}${tally}${yours}</article>`;
  // Avant de voter : les candidats, sans les tendances. Après : le verdict des fans, et de quoi changer d'avis.
  const body = mineVote
    ? note(target) + yours + tally + (next ? `<button type="button" data-fan-mvp="${esc(next.id)}">${tr('Match suivant', 'المباراة التالية', 'Next game')} : ${esc(next.home_team)} – ${esc(next.away_team)}</button>` : '') + form(fold('change:' + g.id, false, 'fan-more', tr('Changer mon vote', 'غيّر صوتي', 'Change my vote'), list))
    : form(`<p class="fan-label">${tr('Qui a été le meilleur ? Touche un joueur pour voter.', 'من كان الأفضل؟ المس لاعبًا للتصويت.', 'Who was the best? Tap a player to vote.')}</p>${list}`) + note(target) + (res.ballots ? `<p class="muted fan-count">${esc(plural(res.ballots, tr('vote', 'صوت', 'vote'), tr('votes', 'أصوات', 'votes')))} · ${tr('vote pour voir la tendance', 'صوّت لترى الاتجاه', 'vote to see the trend')}</p>` : '');
  return `<article ${attrs}>${head}${body}</article>`;
}
function mvpPanel(data, season, round, games, my, status, hidden) {
  const info = id => round.matches.find(x => String(x.match_id) === String(id));
  const todo = games.filter(g => round.open && info(g.id)?.votable && !my.mvp[String(g.id)]);
  if (!games.some(g => String(g.id) === mvpActive)) mvpActive = String((todo[0] ?? games[0])?.id ?? '');
  const strip = `<div class="fan-strip" role="group" aria-label="${esc(tr('Choisir un match', 'اختر مباراة', 'Choose a game'))}">${games.map(g => { const on = String(g.id) === mvpActive, ok = my.mvp[String(g.id)]; return `<button type="button" class="fan-match${on ? ' on' : ''}${ok ? ' ok' : ''}" data-fan-mvp="${esc(g.id)}" aria-pressed="${on}"><span>${badge(g.home_team, 'sm')}${badge(g.away_team, 'sm')}</span><b>${esc(g.home_team)} – ${esc(g.away_team)}</b><small>${ok ? '✓ ' + tr('voté', 'تم التصويت', 'voted') : '<bdi dir="ltr">' + esc(g.home_score) + ' – ' + esc(g.away_score) + '</bdi>'}</small></button>`; }).join('')}</div>`;
  return section('fan-mvp', tr('MVP des matchs', 'أفضل لاعب في المباراة', 'Game MVP') + ' · ' + esc(roundTitle(round.round_no)), tr('Élis le meilleur joueur de chaque match', 'اختر أفضل لاعب في كل مباراة', 'Pick the best player of each game'), status + strip + games.map(g => mvpCard(data, season, round, g, info(g.id), my, String(g.id) !== mvpActive, todo.find(x => x !== g))).join(''), hidden);
}

// Demi-terrain en SVG : 5 places avec les noms choisis.
const short = name => { const parts = String(name ?? '').split(/\s+/).filter(Boolean); return (parts.length > 1 ? parts[0][0] + '. ' + parts.slice(1).join(' ') : parts[0] ?? '').slice(0, 16); };
function court(players, title) {
  const spots = [[150, 64], [62, 112], [238, 112], [96, 196], [204, 196]];
  const items = spots.map(([x, y], i) => { const p = players[i]; return p ? `<g class="fan-spot on"><circle cx="${x}" cy="${y}" r="21" style="fill:${color(p.team)}"/><text x="${x}" y="${y + 4}" class="fan-spot-team">${esc(String(p.team).slice(0, 4))}</text><text x="${x}" y="${y + 38}" class="fan-spot-name">${esc(short(p.name))}</text></g>` : `<g class="fan-spot"><circle cx="${x}" cy="${y}" r="21"/><text x="${x}" y="${y + 5}" class="fan-spot-team">${i + 1}</text></g>`; }).join('');
  return `<figure class="fan-court"><svg viewBox="0 0 300 260" role="img" aria-label="${esc(title + ' : ' + (players.map(p => p.name).join(', ') || '—'))}"><rect x="2" y="2" width="296" height="256" rx="14" class="fan-floor"/><rect x="100" y="150" width="100" height="108" class="fan-line"/><circle cx="150" cy="150" r="36" class="fan-line"/><path d="M22 258 V200 A128 128 0 0 1 278 200 V258" class="fan-line"/><circle cx="150" cy="232" r="7" class="fan-line rim"/>${items}</svg><figcaption>${esc(title)}</figcaption></figure>`;
}

// Sans club ni recherche, la liste s'arrête aux meilleures évaluations (une journée compte plus de cent joueurs).
const PICK_TOP = 15;
const pickHidden = (team, i, picked) => pickTeam ? team !== pickTeam : i >= PICK_TOP && !picked;
function teamPanel(data, season, round, games, res, my, status, loaded, hidden) {
  const ps = roster(data, games.filter(g => g.verified).map(g => g.id)), names = new Map(ps.map(p => [p.id, p])), max = Math.max(1, ...ps.map(p => p.eff ?? 0));
  const key = season + ':' + round.round_no, saved = my.team[String(round.round_no)] ?? [];
  if (!drafts.has(key) && loaded) drafts.set(key, new Set(saved));
  const draft = drafts.get(key) ?? new Set(saved), target = 'team:' + key, ballots = res?.team?.ballots ?? 0;
  const mineList = [...draft].map(id => names.get(id)).filter(Boolean), fansList = top(res?.team?.tally, 5).map(([id]) => names.get(id)).filter(Boolean), statsList = ps.slice(0, 5);
  const same = saved.length === draft.size && saved.every(id => draft.has(id)), done = saved.length === 5;
  const common = mineList.filter(p => statsList.some(s => s.id === p.id)).length;
  const teams = [...new Set(ps.map(p => p.team))].sort();
  if (!teams.includes(pickTeam)) pickTeam = '';
  const five = tr('Ton 5', 'تشكيلتك', 'Your five');
  if (round.open && done) shown = {...shown, five: {round: round.round_no, players: saved.map(id => names.get(id)).filter(Boolean)}};
  const chips = mineList.length ? `<div class="fan-five">${mineList.map(p => `<button type="button" data-fan-drop="${esc(p.id)}" data-key="${esc(key)}" aria-label="${esc(tr('Retirer ', 'إزالة ', 'Remove ') + p.name)}"><i style="background:${color(p.team)}"></i>${esc(short(p.name))}<span aria-hidden="true">×</span></button>`).join('')}</div>` : `<p class="muted fan-hint">${tr('Touche cinq joueurs dans la liste pour remplir le terrain.', 'المس خمسة لاعبين في القائمة لملء الملعب.', 'Tap five players in the list to fill the court.')}</p>`;
  const picker = round.open ? `<form class="fan-form" data-fan-form="team" data-round="${esc(round.round_no)}" data-season="${esc(season)}">
    <div class="fan-picker-bar"><span class="fan-counter" id="fan-counter" aria-live="polite" dir="ltr">${draft.size} / 5</span><button type="submit"${draft.size !== 5 || (done && same) || inflight.has(target) ? ' disabled' : ''} id="fan-team-submit">${done ? (same ? '✓ ' + tr('5 enregistré', 'تم الحفظ', 'Five saved') : tr('Mettre à jour mon 5', 'حدّث تشكيلتي', 'Update my five')) : tr('Valider mon 5', 'أكّد تشكيلتي', 'Submit my five')}</button>${done && same ? `<button type="button" class="secondary" data-fan-share="five">${tr('Partager mon 5', 'شارك تشكيلتي', 'Share my five')}</button>` : ''}</div>${note(target)}
    ${fold('pick:' + key, !(done && same), 'fan-more', tr('Choisir les joueurs', 'اختر اللاعبين', 'Pick the players'), `<input type="search" id="fan-team-search" placeholder="${esc(tr('Rechercher un joueur…', 'ابحث عن لاعب…', 'Search a player…'))}" aria-label="${esc(tr('Rechercher un joueur', 'ابحث عن لاعب', 'Search a player'))}">
    <div class="fan-teams" role="group" aria-label="${esc(tr('Filtrer par club', 'تصفية حسب النادي', 'Filter by club'))}">${['', ...teams].map(c => `<button type="button" data-fan-team="${esc(c)}" class="${c === pickTeam ? 'on' : ''}" aria-pressed="${c === pickTeam}">${c ? esc(c) : tr('Tous', 'الكل', 'All')}</button>`).join('')}</div>
    <p class="muted fan-count" id="fan-pick-hint"${pickTeam || ps.length <= PICK_TOP ? ' hidden' : ''}>${tr(`Les ${PICK_TOP} meilleures évaluations de la journée. Choisis un club pour voir tous ses joueurs.`, `أفضل ${PICK_TOP} تقييمًا في الجولة. اختر ناديًا لرؤية كل لاعبيه.`, `The round’s top ${PICK_TOP} efficiency ratings. Pick a club to see all its players.`)}</p>
    <div class="fan-picker">${ps.map((p, i) => `<label class="fan-pick" data-rank="${i}" data-team="${esc(p.team)}" data-name="${esc((p.name + ' ' + p.team).toLowerCase())}"${pickHidden(p.team, i, draft.has(p.id)) ? ' hidden' : ''}><input type="checkbox" data-fan-pick="${esc(key)}" value="${esc(p.id)}"${draft.has(p.id) ? ' checked' : ''}${!draft.has(p.id) && draft.size >= 5 ? ' disabled' : ''}>${badge(p.team, 'sm')}<span class="fan-cand-name"><b>${esc(p.name)}</b><span class="fan-stats">${statLine(p)}</span></span>${effBar(p, max)}</label>`).join('')}</div>`)}</form>` : '';
  const others = !round.open || done ? `<div class="fan-courts">${court(fansList, tr('Le 5 des fans', 'تشكيلة المشجعين', 'Fans’ five') + (ballots ? ' · ' + plural(ballots, tr('bulletin', 'ورقة', 'ballot'), tr('bulletins', 'أوراق', 'ballots')) : ''))}${court(statsList, tr('Le 5 des stats (évaluation)', 'تشكيلة الإحصائيات (التقييم)', 'Stats five (efficiency)'))}</div>` : `<p class="muted fan-hint">${tr('Valide ton 5 pour découvrir celui des fans et celui des stats.', 'أكّد تشكيلتك لتكتشف تشكيلة المشجعين وتشكيلة الإحصائيات.', 'Submit your five to reveal the fans’ five and the stats five.')}</p>`;
  const match = round.open && done && same ? `<p class="fan-match-stats">${tr(`${common} de tes 5 joueurs sont aussi dans le 5 des stats.`, `${common} من لاعبيك الخمسة موجودون أيضًا في تشكيلة الإحصائيات.`, `${common} of your five are also in the stats five.`)}</p>` : '';
  const body = round.open ? `<div class="fan-build"><div class="fan-build-court">${court(mineList, five)}${chips}</div>${picker}</div>${match}${others}` : others;
  return section('fan-team', tr('Équipe type', 'تشكيلة الجولة', 'Team of the round') + ' · ' + esc(roundTitle(round.round_no)), tr('Compose ton 5 de la journée', 'اختر خماسيّك للجولة', 'Pick your five of the round'), status + body, hidden);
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
    (prev ? `<p class="fan-duel-prev">${tr('Dernière confrontation', 'آخر مواجهة', 'Last meeting')} (${esc(prev.tag)}) : <b>${esc(f.home_team)} ${esc(prev.pf)} – ${esc(prev.pa)} ${esc(f.away_team)}</b></p>` : '') + '</div>';
}

let clock = () => Date.now();
function countdown(iso, now = clock()) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return tr('Commencé', 'بدأت', 'Started');
  const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
  return d ? tr(`dans ${d} j ${h} h`, `بعد ${d} ي ${h} س`, `in ${d}d ${h}h`) : tr(`dans ${h} h ${m} min`, `بعد ${h} س ${m} د`, `in ${h}h ${m}m`);
}

const MARGINS = [[3, '1–5'], [8, '6–10'], [13, '11–15'], [20, '16+']];
const marginLabel = v => MARGINS.find(([m]) => m === v)?.[1] ?? (v == null ? '' : String(v));
const favTeam = () => { try { return localStorage.getItem('btn-fav-team') || ''; } catch { return ''; } };
// Points d'un pronostic une fois le résultat connu (même barème que le serveur).
function gain(p, f, rules) {
  const {home_score: h, away_score: a} = f.result;
  if (p.winner !== (h > a ? 'home' : 'away')) return 0;
  return rules.points.winner + (p.margin != null && Math.abs(p.margin - Math.abs(h - a)) <= rules.points.marginTolerance ? rules.points.margin : 0);
}
function resultRow(f, my, rules) {
  const p = my.predictions[String(f.id)], {home_score: h, away_score: a} = f.result, pts = p ? gain(p, f, rules) : null;
  return `<li class="fan-res" id="fx-${esc(f.id)}"><span class="fan-res-game">${badge(f.home_team, 'sm')}<b class="${h > a ? 'w' : ''}">${esc(f.home_team)}</b><bdi dir="ltr">${esc(h)} – ${esc(a)}</bdi><b class="${a > h ? 'w' : ''}">${esc(f.away_team)}</b>${badge(f.away_team, 'sm')}</span><small>${p ? tr('Ton prono', 'توقّعك', 'Your pick') + ' : ' + esc(p.winner === 'home' ? f.home_team : f.away_team) + (p.margin != null ? ' <bdi dir="ltr">' + esc(marginLabel(p.margin)) + '</bdi>' : '') : tr('Pas de pronostic', 'بدون توقّع', 'No prediction')}</small>${p ? `<b class="fan-gain ${pts ? 'pos' : 'neg'}">+${pts} ${PTS()}</b>` : ''}</li>`;
}
function fixtureCard(season, f, my, forms, fav) {
  const p = my.predictions[String(f.id)], total = f.tally.home + f.tally.away, target = 'predict:' + f.id, hp = pct(f.tally.home, total);
  const [ch, ca] = pairColors(f.home_team, f.away_team);
  const counted = esc(plural(total, tr('pronostic', 'توقّع', 'prediction'), tr('pronostics', 'توقّعات', 'predictions')));
  const split = `<div class="fan-split-wrap"><div class="fan-split-l"><span>${esc(f.home_team)} <b dir="ltr">${hp} %</b></span><span>${counted}</span><span><b dir="ltr">${100 - hp} %</b> ${esc(f.away_team)}</span></div><div class="fan-split" role="img" aria-label="${esc(f.home_team)} ${hp} %, ${esc(f.away_team)} ${100 - hp} %"><i style="width:${hp}%;background:${ch}"></i><i style="width:${100 - hp}%;background:${ca}"></i></div></div>`;
  // La tendance des fans n'apparaît qu'après le choix (ou une fois les pronostics clos), pour ne pas l'influencer.
  const dist = total ? (p || !f.open ? split : `<p class="muted fan-count">${counted} · ${tr('choisis pour voir la tendance', 'اختر لترى الاتجاه', 'pick to see the trend')}</p>`) : (p ? '' : `<p class="muted fan-count">${tr('Sois le premier à pronostiquer.', 'كن أول من يتوقّع.', 'Be the first to predict.')}</p>`);
  const side = s => { const code = s === 'home' ? f.home_team : f.away_team; return `<label title="${esc(teamName(code))}"><input type="radio" name="winner" value="${s}"${p?.winner === s ? ' checked' : ''}${f.open ? '' : ' disabled'}><span style="--c:${color(code)}">${badge(code, 'lg')}<b>${esc(code)}</b><small>${s === 'home' ? tr('Domicile', 'داخل الأرض', 'Home') : tr('Extérieur', 'خارج الأرض', 'Away')}</small></span></label>`; };
  const chips = `<fieldset class="fan-margin"${p ? '' : ' hidden'}><legend>${tr('De combien ? Bonus +2 pts', 'بأيّ فارق؟ مكافأة +2', 'By how much? +2 pts bonus')}</legend><div class="fan-chips"><label><input type="radio" name="margin" value=""${p?.margin == null ? ' checked' : ''}><span>${tr('Sans', 'بدون', 'None')}</span></label>${MARGINS.map(([v, l]) => `<label><input type="radio" name="margin" value="${v}"${p?.margin === v ? ' checked' : ''}><span dir="ltr">${l}</span></label>`).join('')}</div></fieldset>`;
  const form = `<form class="fan-form" data-fan-form="predict" data-fixture="${esc(f.id)}" data-season="${esc(season)}"><fieldset class="fan-winner"><legend>${tr('Qui gagne ? Touche une équipe.', 'من سيفوز؟ المس فريقًا.', 'Who wins? Tap a team.')}</legend>${side('home')}<i aria-hidden="true">${tr('VS', 'ضد', 'VS')}</i>${side('away')}</fieldset>${f.open ? chips : ''}</form>`;
  const d = duel(f, forms);
  return `<article class="fan-card${p ? ' picked' : ''}" id="fx-${esc(f.id)}"><p class="fan-when">${esc(whenOf(f))} ${f.time_tbc ? '' : `<span class="fan-left" data-fan-tip="${esc(f.tipoff_at)}">${countdown(f.tipoff_at)}</span>`}${fav && (f.home_team === fav || f.away_team === fav) ? `<span class="fan-fav">★ ${tr('Ton club', 'ناديك', 'Your club')}</span>` : ''}${p ? `<span class="fan-tag">✓ ${tr('pronostiqué', 'تم التوقّع', 'predicted')}</span>` : ''}</p>${form}${f.open ? note(target) : `<p class="muted fan-count">${tr('Pronostics clos. Le résultat arrive avec la feuille de match.', 'أُغلقت التوقّعات. تصل النتيجة مع ورقة المباراة.', 'Predictions closed. The result arrives with the box score.')}</p>`}${dist}${d ? fold('duel:' + f.id, false, 'fan-more', tr('Le duel en chiffres', 'المواجهة بالأرقام', 'The matchup in numbers'), d) : ''}</article>`;
}
function predPanel(season, res, my, forms, hidden) {
  const upcoming = res.fixtures.filter(f => !f.result), done = res.fixtures.filter(f => f.result).reverse().slice(0, 6), fav = favTeam();
  const {winner, margin, marginTolerance} = res.rules.points;
  const rules = `<p class="muted fan-rules">${tr(`Bon vainqueur : <b>${winner} pts</b>. Écart à ${marginTolerance} points près : <b>+${margin}</b>. Tu peux changer d’avis jusqu’au coup d’envoi.`, `الفائز الصحيح: <b>${winner} نقاط</b>. الفارق في حدود ${marginTolerance} نقاط: <b>+${margin}</b>. يمكنك تغيير رأيك حتى صافرة البداية.`, `Right winner: <b>${winner} pts</b>. Margin within ${marginTolerance} points: <b>+${margin}</b>. You can change your mind until tip-off.`)}</p>`;
  const rounds = [...new Set(upcoming.map(f => f.round_no))];
  const first = rounds.find(r => upcoming.some(f => f.round_no === r && f.open)) ?? rounds[0];
  const groups = rounds.map(r => {
    const fs = upcoming.filter(f => f.round_no === r), picked = fs.filter(f => my.predictions[String(f.id)]);
    return fold('round:' + season + ':' + r, r === first, 'fan-round', `<b>${esc(roundTitle(r))}</b><span>${esc(day(fs[0].tipoff_at))}</span><em class="${picked.length === fs.length ? 'ok' : ''}" dir="ltr">${picked.length === fs.length ? '✓ ' : ''}${picked.length} / ${fs.length}</em>`,
      '<div class="fan-grid">' + fs.map(f => fixtureCard(season, f, my, forms, fav)).join('') + '</div>' + (picked.length ? `<p class="fan-share"><button type="button" class="secondary" data-fan-share="round" data-round="${esc(r)}">${tr('Partager mes pronos', 'شارك توقّعاتي', 'Share my picks')} · ${esc(roundTitle(r))}</button> <button type="button" class="secondary" data-fan-view="league">${tr('Défier mes amis', 'تحدَّ أصدقائي', 'Challenge my friends')}</button></p>` : ''));
  }).join('');
  shown = {...shown, picks: r => upcoming.filter(f => f.round_no === r && my.predictions[String(f.id)]).map(f => ({f, p: my.predictions[String(f.id)]}))};
  const empty = `<div class="state-empty"><strong>${tr('Pas encore de match à pronostiquer', 'لا توجد مباريات للتوقّع بعد', 'No games to predict yet')}</strong><p>${tr('Les affiches arrivent dès que le calendrier de la prochaine journée est connu.', 'تظهر المباريات فور معرفة برنامج الجولة القادمة.', 'Matchups appear as soon as the next round’s schedule is known.')}</p></div>`;
  return section('fan-pred', tr('Pronostics', 'التوقّعات', 'Predictions'), tr('Qui va gagner ?', 'من سيفوز؟', 'Who will win?'), rules + (upcoming.length ? groups : empty) + (done.length ? `<h3 class="fan-sub">${tr('Derniers résultats', 'آخر النتائج', 'Latest results')}</h3><ul class="fan-results">${done.map(f => resultRow(f, my, res.rules)).join('')}</ul>` : ''), hidden);
}

function podium(board, my) {
  if (!board.length) return '';
  const order = [board[1], board[0], board[2]].filter(Boolean);
  return '<div class="fan-podium">' + order.map(l => { const rank = board.indexOf(l) + 1; return `<div class="fan-step r${rank}${my && l.code === my.code ? ' me' : ''}"><span class="fan-medal">${['🥇', '🥈', '🥉'][rank - 1]}</span><b>${l.avatar ? avatar(l.avatar) + ' ' : ''}${fanName(l)}</b><strong>${l.points}</strong><small>${PTS()}</small></div>`; }).join('') + '</div>';
}

// Outils prêtés à la vue Ligues (public/fanleagues.js).
const leagueKit = {
  esc, avatar, badge, fanName, section, fold, day, roundTitle, favTeam, headers,
  refused: code => REFUSED()[code], rerender: () => ctx.rerender(), setInvite: code => ctx.setInvite(code),
  // Pseudo choisi en créant ou en rejoignant une ligue : le profil est relu, le classement public remplacé.
  named: (season, res) => { mine.clear(); results.clear(); if (res) results.set(season, {status: 'ok', data: res}); },
};

function boardPanel(res, my, pr, hidden, admin) {
  const last = res.round_leaderboard, mode = last && boardMode === 'round' ? 'round' : 'season', board = mode === 'round' ? last.rows : res.leaderboard;
  const tabs = last ? `<div class="fan-teams" role="group" aria-label="${esc(tr('Période', 'الفترة', 'Period'))}">${[['season', tr('Saison', 'الموسم', 'Season')], ['round', roundTitle(last.round_no)]].map(([k, l]) => `<button type="button" data-fan-board="${k}" class="${k === mode ? 'on' : ''}" aria-pressed="${k === mode}">${esc(l)}</button>`).join('')}</div>` : '';
  const me = my && board.some(l => l.code === my.code);
  const out = my && !me && mode === 'season' ? `<p class="fan-hint">${pr?.scored ? tr(`Tu as ${pr.points} pts. Il en faut un peu plus pour entrer dans le top 20.`, `لديك ${pr.points} نقطة. تحتاج إلى المزيد لدخول أفضل 20.`, `You have ${pr.points} pts. A few more and you are in the top 20.`) : tr('Tu entres au classement dès ton premier match pronostiqué et joué.', 'تدخل الترتيب بعد أول مباراة تتوقّعها وتُلعب.', 'You join the leaderboard once your first predicted game is played.')}</p>` : '';
  const table = () => podium(board, my) + `<div class="table-wrap"><table><thead><tr><th>#</th><th>${tr('Fan', 'المشجع', 'Fan')}</th><th>${tr('Points', 'النقاط', 'Points')}</th><th>${tr('Bons vainqueurs', 'فائز صحيح', 'Right winners')}</th></tr></thead><tbody>${board.map((l, i) => `<tr${my && l.code === my.code ? ' class="fan-me"' : ''}><td>${i + 1}</td><td><span class="fan-who">${l.avatar ? avatar(l.avatar) : ''}${fanName(l)}${l.team ? badge(l.team, 'sm') : ''}</span>${my && l.code === my.code ? ' (' + tr('toi', 'أنت', 'you') + ')' : ''}${admin && (l.name || l.avatar) ? ` <button type="button" class="secondary" data-fan-hide="${esc(l.code)}" data-hidden="${l.name ? 1 : 0}">${l.name ? 'Masquer le pseudo' : 'Rétablir le pseudo'}</button>` : ''}</td><td><b>${l.points}</b></td><td><bdi dir="ltr">${l.correct} / ${l.played}</bdi></td></tr>`).join('')}</tbody></table></div>`;
  return section('fan-board', tr('Classement', 'الترتيب', 'Leaderboard'), tr('Les meilleurs pronostiqueurs', 'أفضل المتوقّعين', 'Top predictors'), tabs + (admin ? note('profile-hide') : '') + (board.length ? table() : `<div class="state-empty"><strong>${tr('Le classement démarre après le premier match pronostiqué.', 'يبدأ الترتيب بعد أول مباراة متوقّعة.', 'The leaderboard starts after the first predicted game.')}</strong><p>${tr('Pronostique dès maintenant pour viser le podium.', 'توقّع الآن لتنافس على المنصّة.', 'Predict now to aim for the podium.')}</p></div>`) + out, hidden);
}

function calendarAdmin(data, season, res) {
  const teams = [...data.teams].sort((a, b) => a.code.localeCompare(b.code)).map(t => `<option value="${esc(t.code)}">${esc(t.code)}</option>`).join('');
  const next = Math.max(0, ...data.matches.filter(m => m.season_code === season).map(m => m.round_no)) + 1;
  const rows = (res?.fixtures ?? []).filter(f => !f.result).map(f => `<tr><td>${esc(roundTitle(f.round_no))}</td><td>${esc(f.home_team)} – ${esc(f.away_team)}</td><td>${esc(whenOf(f))}</td><td>${f.ballots}</td><td>${f.ballots ? '' : `<button type="button" class="secondary" data-fan-del="${esc(f.id)}" data-season="${esc(season)}">Retirer</button>`}</td></tr>`).join('');
  return section('fan-admin', 'ESPACE PRO', 'Calendrier des matchs à venir · espace pro', `<form class="fan-form fan-admin" data-fan-form="fixture" data-season="${esc(season)}"><div class="field"><label for="fx-round">Journée</label><input id="fx-round" name="round" type="number" min="1" max="99" value="${next}" required></div><div class="field"><label for="fx-home">Domicile</label><select id="fx-home" name="home" required>${teams}</select></div><div class="field"><label for="fx-away">Extérieur</label><select id="fx-away" name="away" required>${teams}</select></div><div class="field"><label for="fx-time">Coup d’envoi (heure de Tunis)</label><input id="fx-time" name="tipoff" type="datetime-local" required></div><label class="fx-tbc"><input name="time_tbc" type="checkbox"> Heure à confirmer (seule la date est affichée)</label><button type="submit"${inflight.has('fixture') ? ' disabled' : ''}>Ajouter ou corriger</button></form>${note('fixture')}${rows ? `<div class="table-wrap"><table><thead><tr><th>Journée</th><th>Match</th><th>Coup d’envoi</th><th>Pronostics</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Aucun match à venir saisi.</p>'}<p class="muted">Pour corriger une heure : ressaisir le même match (même journée, domicile, extérieur) avec la bonne heure. Les pronostics ferment automatiquement au coup d’envoi. Un match qui a déjà des pronostics ne peut plus être retiré. Le résultat est lu dans les matchs importés.</p>`);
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
export const fixtureWhen = c => whenOf(c);
// Carte MVP à montrer en premier (lien « Voter MVP » venu d'une autre page).
export function showMvp(id) { mvpActive = String(id); }
export function fansScreen(data, season, roundNo, access, wanted, invited = '') {
  teamNames = new Map(data.teams.map(t => [t.code, t.name || t.code]));
  if (colors.size < data.teams.length) colors = new Map([...data.teams].map(t => t.code).sort().map((c, i) => [c, PALETTE[i % PALETTE.length]]));
  scope = {rounds: data.rounds ?? [], season};
  const rc = loadResults(season), mc = loadMine(season);
  const title = tr('Espace fans', 'فضاء المشجعين', 'Fan zone');
  if (rc.status === 'loading') return section('fan-load', title, tr('Chargement des votes…', 'جارٍ تحميل الأصوات…', 'Loading votes…'), '');
  if (rc.status === 'error') return section('fan-load', title, tr('Indisponible pour l’instant', 'غير متاح حاليًا', 'Unavailable for now'), `<div class="state-empty"><p>${esc(rc.error)}</p></div>`);
  const raw = rc.data, own = mc.status === 'ok' ? mc.data : null, my = choices(season, own), forms = teamForm(data, season);
  // Compte à rebours sur l'horloge du serveur (cohérent avec l'ouverture des pronostics).
  const skew = raw.now ? Date.parse(raw.now) - (rc.at ??= Date.now()) : 0; clock = () => Date.now() + skew;
  // Un match qui vient de commencer ferme ses pronostics sans attendre le prochain chargement.
  const res = {...raw, fixtures: raw.fixtures.map(f => ({...f, open: f.open && Date.parse(f.tipoff_at) > clock()}))};
  const round = res.rounds.find(r => r.round_no === Number(roundNo)) ?? res.rounds.find(r => r.round_no === latestRound(data.rounds, season, res.rounds.map(x => ({round_no: x.round_no, played_on: x.last_date}))));
  const games = round ? data.matches.filter(m => m.season_code === season && m.round_no === round.round_no) : [];
  const open = res.fixtures.filter(f => !f.result && f.open), next = open[0];
  // À faire : la prochaine journée seulement (calendrier connu deux mois à l'avance), avec celle de l'autre tableau
  // (play-offs ou play-out) si elle se joue le même jour ou le lendemain.
  const soon = open.filter(f => f.round_no === next.round_no || Date.parse(f.tipoff_at) - Date.parse(next.tipoff_at) < 36 * 3600000);
  const rank = own ? res.leaderboard.findIndex(l => l.code === own.code) : -1, pr = own ? fanProfile(my, res, data.matches) : null;
  const status = round ? (round.open ? `<span class="fan-chip open">● ${tr('Votes ouverts jusqu’au', 'التصويت مفتوح حتى', 'Voting open until')} ${esc(day(new Date(Date.parse(round.closes_at) - 1).toISOString()))}</span>` : `<span class="fan-chip">${tr('Votes clos', 'التصويت مغلق', 'Voting closed')}</span>`) : '';
  const votable = round?.open ? round.matches.filter(m => m.votable) : [];
  const count = {pred: [soon.filter(f => my.predictions[String(f.id)]).length, soon.length], mvp: [votable.filter(m => my.mvp[String(m.match_id)]).length, votable.length], team: [votable.length && my.team[String(round.round_no)] ? 1 : 0, votable.length ? 1 : 0]};
  const left = k => count[k][1] - count[k][0];
  // Priorité : les pronostics ferment au coup d'envoi, les votes restent ouverts une semaine.
  const todo = ['pred', 'mvp', 'team'].filter(k => left(k) > 0);
  const views = [['pred', '🎯', tr('Pronos', 'التوقّعات', 'Picks')], ...(round ? [['mvp', '⭐', tr('MVP', 'الأفضل', 'MVP')], ['team', '📋', tr('Mon 5', 'تشكيلتي', 'My five')]] : []), ['league', '🤝', tr('Ligues', 'الدوريات', 'Leagues')], ['board', '🏆', tr('Top fans', 'الترتيب', 'Top fans')], ['me', '👤', tr('Profil', 'ملفي', 'Profile')]];
  const view = views.some(v => v[0] === wanted) ? wanted : open.length ? 'pred' : todo[0] ?? 'pred';
  const s = n => n > 1 ? 's' : '';
  const ACTIONS = {
    pred: n => [tr(`Pronostiquer ${n} match${s(n)}`, `توقّع ${arGames(n)}`, `Predict ${n} game${s(n)}`), 5 * n],
    mvp: n => [tr(`Élire ${n} MVP`, `اختر أفضل لاعب في ${arGames(n)}`, `Pick ${n} MVP${s(n)}`), 10 * n],
    team: () => [tr('Composer mon 5', 'كوّن تشكيلتي', 'Build my five'), 20],
  };
  const cta = !own ? '' : todo.length ? todo.filter(k => k !== view).slice(0, 2).map(k => { const [l, xp] = ACTIONS[k](left(k)); return `<button type="button" class="fan-todo" data-fan-view="${k}">${esc(l)}<em dir="ltr">+${xp} XP</em></button>`; }).join('') : `<p class="fan-alldone">✓ ${tr('Tout est fait. Reviens après la prochaine journée !', 'أنجزت كل شيء. عد بعد الجولة القادمة!', 'All done. Come back after the next round!')}</p>`;
  const w = pr ? (pr.nextAt == null ? 100 : Math.round(100 * (pr.xp - pr.floor) / (pr.nextAt - pr.floor))) : 0;
  const level = pr ? `<button type="button" class="fan-lvl" data-fan-view="me"><strong>${own.profile ? avatar(own.profile.avatar) : pr.level}</strong><span><b>${own.profile?.name ? fanName(own.profile) + ' · ' : ''}${esc(pr.levelName)}</b><i class="fan-xp"><i style="width:${w}%"></i></i><small><bdi dir="ltr">${pr.xp}${pr.nextAt != null ? ' / ' + pr.nextAt : ''} XP</bdi>${rank >= 0 ? ' · ' + tr('rang', 'الترتيب', 'rank') + ' ' + (rank + 1) : ''}</small></span></button>` : '';
  const lead = next ? `${tr('Prochain match', 'المباراة القادمة', 'Next game')} : <b>${esc(next.home_team)} – ${esc(next.away_team)}</b>, ${next.time_tbc ? esc(whenOf(next)) : `<span data-fan-tip="${esc(next.tipoff_at)}">${countdown(next.tipoff_at)}</span>`}.` : tr('Pronostique, élis les MVP et compose ton 5 : chaque choix rapporte de l’XP.', 'توقّع، اختر الأفضل وكوّن تشكيلتك: كل اختيار يمنحك نقاط خبرة.', 'Predict, pick the MVPs and build your five: every choice earns XP.');
  const hero = `<section class="fan-hero"><div class="fan-hero-main"><p class="eyebrow">${tr('ESPACE FANS · Yalla, HoopSalla !', 'فضاء المشجعين · يلا هوب سلة!', 'FAN ZONE · Yalla, HoopSalla!')}</p><h2>${own && !todo.length ? tr('Tu es à jour', 'أنت على اطّلاع', 'You’re all caught up') : tr('À toi de jouer', 'دورك الآن', 'Your move')}</h2><p>${lead}</p>${cta ? `<div class="fan-todos">${cta}</div>` : ''}</div>${level}</section>`
    + `<nav class="fan-nav" aria-label="${esc(title)}">${views.map(([k, icon, l]) => { const c = count[k]; return `<button type="button" data-fan-view="${k}"${k === view ? ' class="on" aria-current="true"' : ''}><span aria-hidden="true">${icon}</span><b>${esc(l)}</b>${c?.[1] ? `<small class="${c[0] === c[1] ? 'ok' : ''}" dir="ltr">${k === 'team' ? (c[0] ? '✓' : '0 / 1') : (c[0] === c[1] ? '✓ ' : '') + c[0] + ' / ' + c[1]}</small>` : '<small aria-hidden="true">&nbsp;</small>'}</button>`; }).join('')}</nav>`;
  const off = k => k !== view;
  const profile = pr ? profilePanel(pr, own, rank, off('me'), season) : section('fan-me', tr('Ton profil fan', 'ملفك كمشجّع', 'Your fan profile'), mc.status === 'error' ? tr('Indisponible pour l’instant', 'غير متاح حاليًا', 'Unavailable for now') : tr('Chargement…', 'جارٍ التحميل…', 'Loading…'), mc.status === 'error' ? `<p class="muted">${esc(mc.error)}</p>` : '', off('me'));
  const admin = access === 'admin' ? calendarAdmin(data, season, res) : '';
  return `<div class="fans">${hero}${predPanel(season, res, my, forms, off('pred'))}${round ? mvpPanel(data, season, round, games, my, status, off('mvp')) + teamPanel(data, season, round, games, round, my, status, !!own, off('team')) : ''}${boardPanel(res, own, pr, off('board'), access === 'admin')}${leaguesPanel(leagueKit, {season, my: own, error: mc.error, invited, hidden: off('league')})}${profile}${admin}<p class="muted fan-foot">${tr(`Les votes des fans sont une opinion : ils n’entrent dans aucune statistique ni aucun modèle. Un vote par appareil ; un plafond par connexion limite les abus. Les votes de chaque journée ferment ${res.rules.vote_days} jours après son dernier match.`, `أصوات المشجعين رأي فقط: لا تدخل في أي إحصائية أو نموذج. صوت واحد لكل جهاز، مع حدّ لكل اتصال لمنع التجاوزات. يُغلق تصويت كل جولة بعد ${res.rules.vote_days} أيام من آخر مبارياتها.`, `Fan votes are opinions: they never enter any statistic or model. One vote per device; a per-connection cap limits abuse. Each round’s voting closes ${res.rules.vote_days} days after its last game.`)}</p></div>`;
}

// Images à partager : mon 5 de la journée, mes pronostics d'une journée.
async function shareFans(b) {
  const base = {rtl: lang === 'ar', eyebrow: tr('ESPACE FANS', 'فضاء المشجعين', 'FAN ZONE'), slogan: tr('Yalla, HoopSalla !', 'يلا هوب سلة!', 'Yalla, HoopSalla!'), note: tr('Et toi, tu dis quoi ?', 'وأنت، ما رأيك؟', 'What about you?')};
  const team = code => ({code, color: color(code), logo: teamLogo(code)}), round = roundTitle;
  let card;
  if (b.dataset.fanShare === 'five' && shown?.five) card = {...base, title: tr('Mon 5', 'تشكيلتي', 'My five'), subtitle: round(shown.five.round), court: shown.five.players.map(p => ({name: short(p.name), team: team(p.team)}))};
  else if (b.dataset.fanShare === 'round') card = {...base, title: tr('Mes pronos', 'توقّعاتي', 'My picks'), subtitle: round(b.dataset.round), games: (shown?.picks(Number(b.dataset.round)) ?? []).map(({f, p}) => ({home: team(f.home_team), away: team(f.away_team), pick: p.winner === 'home' ? 'home' : 'away', label: (p.winner === 'home' ? f.home_team : f.away_team) + (p.margin != null ? ' +' + marginLabel(p.margin) : ''), when: whenOf(f)}))};
  if (!card || !(card.games?.length || card.court?.length)) return;
  b.disabled = true;
  try { await shareCard(card, 'hoopsalla-' + b.dataset.fanShare + '.png'); }
  catch { b.insertAdjacentHTML('afterend', `<span class="fan-note error" role="status">${esc(tr('L’image n’a pas pu être créée. Réessaie.', 'تعذّر إنشاء الصورة. حاول مرة أخرى.', 'The image could not be created. Try again.'))}</span>`); }
  finally { b.disabled = false; }
}
function filterPicks() {
  const q = (document.getElementById('fan-team-search')?.value ?? '').trim().toLowerCase();
  document.querySelectorAll('.fan-pick').forEach(l => { l.hidden = q ? !l.dataset.name.includes(q) || (!!pickTeam && l.dataset.team !== pickTeam) : pickHidden(l.dataset.team, Number(l.dataset.rank), l.querySelector('input').checked); });
}
// Nouveau rendu après un changement du 5 : la recherche et la position dans la liste sont conservées.
function redrawPicker(focus) {
  const q = document.getElementById('fan-team-search')?.value ?? '', y = document.querySelector('.fan-picker')?.scrollTop ?? 0;
  ctx.rerender();
  const s = document.getElementById('fan-team-search'); if (s) s.value = q;
  filterPicks();
  const pk = document.querySelector('.fan-picker'); if (pk) pk.scrollTop = y;
  if (focus) document.querySelector(focus)?.focus({preventScroll: true});
}

export function initFans(opts) {
  ctx = {...ctx, ...opts};
  initLeagues();
  document.addEventListener('submit', e => {
    const f = e.target.closest?.('[data-fan-form]');
    if (!f) return;
    e.preventDefault();
    const s = f.dataset.season, fd = new FormData(f), kind = f.dataset.fanForm;
    if (kind === 'team') { const key = s + ':' + f.dataset.round; unfolded.delete('pick:' + key); send(s, {action: 'team', round_no: Number(f.dataset.round), player_ids: [...(drafts.get(key) ?? [])]}, 'team:' + key); }
    else if (kind === 'profile') { editing = {name: String(fd.get('name') ?? ''), avatar: fd.get('avatar') || 'ball', team: String(fd.get('team') ?? '')}; send(s, {action: 'profile', ...editing}, 'profile').then(() => document.querySelector(editing ? '#fan-nick' : '[data-fan-edit]')?.focus({preventScroll: true})); }
    else if (kind === 'email-code') { mail.email = String(fd.get('email') ?? '').trim(); account(s, kind, {email: mail.email}).then(() => document.querySelector('#fan-code,#fan-email')?.focus({preventScroll: true})); }
    else if (kind === 'email-verify') account(s, kind, {code: String(fd.get('code') ?? '')}).then(() => document.querySelector('#fan-code,#fan-email')?.focus({preventScroll: true}));
    else if (kind === 'fixture') {
      const local = String(fd.get('tipoff') || '');
      if (fd.get('home') === fd.get('away')) { notes.set('fixture', {kind: 'error', text: 'Choisis deux équipes différentes.'}); ctx.rerender(); return; }
      send(s, {action: 'fixture', round_no: Number(fd.get('round')), home_team: fd.get('home'), away_team: fd.get('away'), tipoff_at: local + (local.length === 16 ? ':00' : '') + '+01:00', time_tbc: fd.get('time_tbc') === 'on'}, 'fixture');
    }
  });
  // MVP et pronostics : le choix part dès qu'on touche un joueur, une équipe ou un écart.
  document.addEventListener('change', e => {
    const f = e.target.closest?.('form[data-fan-form="mvp"],form[data-fan-form="predict"]');
    if (f) {
      const fd = new FormData(f), s = f.dataset.season;
      if (f.dataset.fanForm === 'mvp') send(s, {action: 'mvp', match_id: f.dataset.match, player_id: fd.get('player')}, 'mvp:' + f.dataset.match);
      else if (fd.get('winner')) send(s, {action: 'predict', fixture_id: f.dataset.fixture, winner: fd.get('winner'), margin: fd.get('margin') ? Number(fd.get('margin')) : null}, 'predict:' + f.dataset.fixture);
      return;
    }
    const box = e.target.closest?.('[data-fan-pick]');
    if (!box) return;
    const d = drafts.get(box.dataset.fanPick) ?? new Set();
    if (box.checked) d.add(box.value); else d.delete(box.value);
    drafts.set(box.dataset.fanPick, d);
    redrawPicker(`[data-fan-pick][value="${CSS.escape(box.value)}"]`);
  });
  // Saisie du profil gardée si la page se redessine pendant ce temps.
  const keep = e => { const f = e.target.closest?.('form[data-fan-form="profile"]'); if (f && editing) editing[e.target.name] = e.target.value; if (e.target.id === 'fan-email') mail.email = e.target.value; };
  document.addEventListener('input', keep); document.addEventListener('change', keep);
  document.addEventListener('input', e => { if (e.target.id === 'fan-team-search') filterPicks(); });
  // Comptes à rebours tenus à jour ; au coup d'envoi, la page se redessine et ferme les pronostics.
  setInterval(() => {
    let started = false;
    for (const el of document.querySelectorAll('[data-fan-tip]')) {
      const txt = countdown(el.dataset.fanTip);
      if (el.textContent !== txt) el.textContent = txt;
      started ||= Date.parse(el.dataset.fanTip) <= clock() && !!el.closest('.fan-card')?.querySelector('input:enabled');
    }
    if (started) ctx.rerender();
  }, 30000);
  document.addEventListener('click', e => {
    // Bloc plié ou déplié par le visiteur (l'état change juste après ce clic).
    const fd = e.target.closest?.('summary')?.parentElement;
    if (fd?.dataset.fanFold) { unfolded.set(fd.dataset.fanFold, !fd.open); return; }
    const v = e.target.closest?.('[data-fan-view]');
    if (v) {
      ctx.setView(v.dataset.fanView);
      document.querySelector('.fan-panel:not([hidden])')?.scrollIntoView({block: 'start'});
      document.querySelector(`.fan-nav [data-fan-view="${v.dataset.fanView}"]`)?.focus({preventScroll: true});
      return;
    }
    const m = e.target.closest?.('[data-fan-mvp]');
    if (m) {
      mvpActive = m.dataset.fanMvp; ctx.rerender();
      const b = document.querySelector(`.fan-strip [data-fan-mvp="${CSS.escape(mvpActive)}"]`);
      b?.scrollIntoView({block: 'nearest', inline: 'center'}); b?.focus({preventScroll: true});
      return;
    }
    const ed = e.target.closest?.('[data-fan-edit]');
    if (ed) {
      const p = mine.get(ed.dataset.season)?.data?.profile;
      editing = ed.dataset.fanEdit === '1' ? {name: p?.name ?? '', avatar: p?.avatar ?? 'ball', team: p ? p.team : favTeam()} : null;
      notes.delete('profile'); ctx.rerender();
      document.querySelector(editing ? '#fan-nick' : '[data-fan-edit]')?.focus({preventScroll: true});
      return;
    }
    const ak = e.target.closest?.('[data-fan-ask]');
    if (ak) { asking = ak.dataset.fanAsk; notes.delete('account'); ctx.rerender(); document.querySelector(asking ? '.fan-ask .secondary' : '.fan-manage button')?.focus({preventScroll: true}); return; }
    const ac = e.target.closest?.('[data-fan-account]');
    if (ac) {
      if (ac.dataset.fanAccount === 'back') { mail.step = 'email'; notes.delete('account'); ctx.rerender(); document.querySelector('#fan-email')?.focus({preventScroll: true}); }
      else account(ac.dataset.season, ac.dataset.fanAccount);
      return;
    }
    const hd = e.target.closest?.('[data-fan-hide]');
    if (hd) { send([...results.keys()].at(-1), {action: 'profile-hide', code: hd.dataset.fanHide, hidden: hd.dataset.hidden === '1'}, 'profile-hide'); return; }
    const bd = e.target.closest?.('[data-fan-board]');
    if (bd) { boardMode = bd.dataset.fanBoard; ctx.rerender(); document.querySelector(`[data-fan-board="${boardMode}"]`)?.focus({preventScroll: true}); return; }
    const tm = e.target.closest?.('[data-fan-team]');
    if (tm) { pickTeam = tm.dataset.fanTeam; redrawPicker(`[data-fan-team="${CSS.escape(pickTeam)}"]`); return; }
    const dr = e.target.closest?.('[data-fan-drop]');
    if (dr) { drafts.get(dr.dataset.key)?.delete(dr.dataset.fanDrop); redrawPicker('.fan-five button'); return; }
    const sh = e.target.closest?.('[data-fan-share]');
    if (sh) { shareFans(sh); return; }
    const b = e.target.closest?.('[data-fan-del]');
    if (b) send(b.dataset.season, {action: 'fixture-delete', id: b.dataset.fanDel}, 'fixture');
  });
}

// Oubli des résultats en cache (changement d'accès : public ↔ pro).
export function resetFans() { results.clear(); mine.clear(); notes.clear(); pending.clear(); queued.clear(); editing = null; mail = {step: 'email', email: ''}; asking = ''; forgetLeagues(); }
