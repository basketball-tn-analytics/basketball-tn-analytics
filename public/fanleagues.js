// Vue « Ligues » de l'Espace fans : mini-ligues de pronostics entre amis (création, invitation par un lien, classement).
// Le serveur calcule le classement (api/_lib/fanleagues.js) ; `kit` apporte l'habillage et les outils de fans.js.
import {L, lang} from './i18n.js';

const tr = (fr, ar, en) => L({fr, ar, en});
const cache = new Map();                           // « saison|code d'invitation » -> {status, data, error}
let kit = null, activeCode = '', busy = false, asking = '', said = null, managing = false, link = '';
// Saisie gardée si la page se redessine pendant ce temps.
let draft = {name: '', nick: '', code: ''};

const REFUSED = () => ({
  league_format: tr('Choisis un nom de 2 à 24 lettres ou chiffres, avec 5 chiffres au plus.', 'اختر اسمًا من 2 إلى 24 حرفًا أو رقمًا، بخمسة أرقام على الأكثر.', 'Choose a name of 2 to 24 letters or digits, with 5 digits at most.'),
  league_refused: tr('Ce nom n’est pas autorisé. Essaies-en un autre.', 'هذا الاسم غير مسموح به. جرّب اسمًا آخر.', 'This name is not allowed. Try another one.'),
  league_season: tr('Aucun match à pronostiquer pour cette saison. Choisis la saison en cours.', 'لا توجد مباريات للتوقّع في هذا الموسم. اختر الموسم الحالي.', 'No games to predict this season. Pick the current season.'),
  league_max: tr('Tu es déjà dans 10 ligues. Quittes-en une pour continuer.', 'أنت في 10 دوريات بالفعل. غادر أحدها للمتابعة.', 'You are already in 10 leagues. Leave one to continue.'),
  league_limit: tr('Trop de ligues créées depuis cette connexion. Réessaie demain.', 'أُنشئت دوريات كثيرة من هذا الاتصال. حاول غدًا.', 'Too many leagues created from this connection. Try again tomorrow.'),
  league_unknown: tr('Cette ligue est introuvable. Vérifie le lien ou le code.', 'لم نعثر على هذا الدوري. تحقّق من الرابط أو الرمز.', 'This league was not found. Check the link or code.'),
  league_removed: tr('Le créateur de cette ligue t’en a retiré.', 'أزالك منشئ هذا الدوري منه.', 'The creator of this league removed you from it.'),
  league_full: tr('Cette ligue est complète.', 'هذا الدوري مكتمل.', 'This league is full.'),
  league_owner: tr('Seul le créateur de la ligue peut faire cela.', 'منشئ الدوري وحده يستطيع فعل ذلك.', 'Only the league creator can do this.'),
  league_off: tr('Les ligues ne sont pas disponibles pour l’instant.', 'الدوريات غير متاحة حاليًا.', 'Leagues are not available for now.'),
});
const serverError = status => tr('Erreur serveur', 'خطأ في الخادم', 'Server error') + ' (' + status + ')';
const membersText = n => tr(n + (n > 1 ? ' membres' : ' membre'), n === 1 ? 'عضو واحد' : n === 2 ? 'عضوان' : n + (n <= 10 ? ' أعضاء' : ' عضوًا'), n + (n > 1 ? ' members' : ' member'));
const linkOf = code => location.origin + (lang === 'fr' ? '' : '/' + lang) + '/ligue/' + code;
const key = (season, code) => season + '|' + (code || '');

function load(season, code, fresh = false) {
  const k = key(season, code), old = cache.get(k);
  if (old && !fresh) return old;
  // Rechargement : l'ancien classement reste à l'écran en attendant.
  const c = old?.status === 'ok' ? {...old} : {status: 'loading'};
  cache.set(k, c);
  c.done = fetch('/api/fans?' + new URLSearchParams({season, leagues: '1', ...(code ? {ligue: code} : {})}), {headers: kit.headers(), cache: 'no-store'})
    .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw Error(j?.error || serverError(r.status)); c.status = 'ok'; c.data = j; })
    .catch(e => { c.status = 'error'; c.error = e.message; }).finally(() => { if (cache.get(k) === c) kit.rerender(); });
  return c;
}
export function forgetLeagues() { cache.clear(); asking = ''; said = null; managing = false; }

// L'invitation est traitée : l'adresse revient à la vue Ligues, sans relire ce qui est déjà affiché.
function dropLink(season) {
  if (!link) return;
  const c = cache.get(key(season, link));
  if (c?.status === 'ok' && !cache.has(key(season, ''))) cache.set(key(season, ''), c);
  kit.setInvite('');
}
async function act(season, body) {
  if (busy) return false;
  busy = true; asking = ''; said = {kind: 'wait', text: tr('Envoi…', 'جارٍ الإرسال…', 'Sending…')}; kit.rerender();
  let ok = false;
  try {
    const r = await fetch('/api/fans?' + new URLSearchParams({season}), {method: 'POST', headers: {...kit.headers(), 'Content-Type': 'application/json'}, body: JSON.stringify({season, ...body}), cache: 'no-store'});
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Error(REFUSED()[j?.code] || kit.refused(j?.code) || j?.error || serverError(r.status));
    ok = true;
    if (body.nick) kit.named(season, j?.results);
    if (j?.code) activeCode = j.code;
    said = {kind: 'ok', text: {
      'league-create': tr('Ligue créée. Invite tes amis !', 'تم إنشاء الدوري. ادعُ أصدقاءك!', 'League created. Invite your friends!'),
      'league-join': tr('Bienvenue dans la ligue ! Fais tes pronostics avant le prochain match.', 'مرحبًا بك في الدوري! قدّم توقّعاتك قبل المباراة القادمة.', 'Welcome to the league! Make your picks before the next game.'),
      'league-leave': tr('Tu as quitté la ligue.', 'غادرت الدوري.', 'You left the league.'),
      'league-delete': tr('Ligue supprimée.', 'تم حذف الدوري.', 'League deleted.'),
      'league-remove': tr('Membre retiré.', 'تمت إزالة العضو.', 'Member removed.'),
    }[body.action]};
    if (['league-create', 'league-join'].includes(body.action)) draft = {name: '', nick: '', code: ''};
    if (['league-leave', 'league-delete'].includes(body.action)) { activeCode = ''; managing = false; }
    dropLink(season);
    await load(season, '', true).done;
  } catch (e) { said = {kind: 'error', text: e.message}; }
  finally { busy = false; kit.rerender(); }
  return ok;
}

const note = () => said ? `<p class="fan-note ${said.kind}" role="status">${kit.esc(said.text)}</p>` : '';
const nickField = () => `<div class="field"><label for="lg-nick">${tr('Ton pseudo', 'اسمك المستعار', 'Your nickname')}</label><input id="lg-nick" name="nick" type="text" maxlength="16" required autocomplete="off" spellcheck="false" dir="auto" data-no-tr value="${kit.esc(draft.nick)}" aria-describedby="lg-nick-help"><small id="lg-nick-help" class="muted">${tr('Pour que tes amis te reconnaissent. Il est aussi visible dans Top fans : n’écris pas ton nom complet.', 'ليتعرّف عليك أصدقاؤك. يظهر أيضًا في ترتيب المشجعين: لا تكتب اسمك الكامل.', 'So your friends recognise you. It also shows in Top fans: do not use your full name.')}</small></div>`;

function inviteCard(i, code, my, season) {
  const {esc} = kit, off = busy ? ' disabled' : '', close = `<button type="button" class="secondary" data-lg="dismiss"${off}>${tr('Pas maintenant', 'ليس الآن', 'Not now')}</button>`;
  const box = (title, body) => `<div class="lg-invite"><h3>${title}</h3>${body}</div>`;
  if (!i) return box(tr('Ligue introuvable', 'الدوري غير موجود', 'League not found'), `<p>${tr('Ce lien n’est plus valable, ou le code est incomplet. Demande un nouveau lien à ton ami, ou crée ta propre ligue.', 'هذا الرابط لم يعد صالحًا أو الرمز غير مكتمل. اطلب رابطًا جديدًا من صديقك أو أنشئ دوريك.', 'This link is no longer valid, or the code is incomplete. Ask your friend for a new link, or create your own league.')}</p><div class="fan-edit-actions"><button type="button" class="secondary" data-lg="dismiss">${tr('Compris', 'حسنًا', 'Got it')}</button></div>`);
  const name = `<bdi data-no-tr>${esc(i.name)}</bdi>`, by = i.by ? `<bdi data-no-tr>${esc(i.by)}</bdi>` : '';
  const facts = `<p>${by ? tr(`${by} t’invite`, `دعاك ${by}`, `${by} invited you`) + ' · ' : ''}${membersText(i.members)}</p>`;
  if (i.removed || i.full) return box(name, facts + `<p>${REFUSED()[i.removed ? 'league_removed' : 'league_full']}</p><div class="fan-edit-actions">${close}</div>`);
  return box(tr('Rejoins la ligue', 'انضم إلى دوري', 'Join the league') + ' ' + name, facts + `<form class="fan-form lg-form" data-lg-form="join" data-code="${esc(code)}" data-season="${esc(season)}">${my.profile?.name ? '' : nickField()}${note()}<div class="fan-edit-actions"><button type="submit"${off}>${tr('Rejoindre', 'انضم', 'Join')}</button>${close}</div></form>`);
}

function createForm(my, season) {
  const off = busy ? ' disabled' : '';
  return `<form class="fan-form lg-form" data-lg-form="create" data-season="${kit.esc(season)}"><div class="field"><label for="lg-name">${tr('Nom de la ligue', 'اسم الدوري', 'League name')}</label><input id="lg-name" name="name" type="text" maxlength="24" required autocomplete="off" dir="auto" data-no-tr value="${kit.esc(draft.name)}" placeholder="${kit.esc(tr('Les amis du quartier', 'أصدقاء الحومة', 'The neighbourhood crew'))}"></div>${my.profile?.name ? '' : nickField()}<div class="fan-edit-actions"><button type="submit"${off}>${tr('Créer ma ligue', 'أنشئ دوريّ', 'Create my league')}</button></div></form>`;
}
const codeForm = season => `<form class="fan-form lg-form lg-code-form" data-lg-form="code" data-season="${kit.esc(season)}"><div class="field"><label for="lg-code">${tr('Tu as reçu un code ?', 'وصلك رمز؟', 'Got a code?')}</label><div class="lg-inline"><input id="lg-code" name="code" type="text" maxlength="12" required autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" data-no-tr value="${kit.esc(draft.code)}" placeholder="ABCD2345"><button type="submit" class="secondary">${tr('Voir la ligue', 'عرض الدوري', 'See the league')}</button></div></div></form>`;

// Même rang pour deux membres à égalité de points et de bons vainqueurs ; pas de rang avant le premier match compté.
const rankOf = (rows, r) => rows.findIndex(x => x.points === r.points && x.correct === r.correct) + 1;
function leagueCard(l, season) {
  const {esc} = kit, off = busy ? ' disabled' : '', started = l.last_round != null, s = `data-code="${esc(l.code)}" data-season="${esc(season)}"`;
  const row = r => `<tr${r.me ? ' class="fan-me"' : ''}><td>${started ? rankOf(l.rows, r) : '–'}</td><td><span class="fan-who">${kit.avatar(r.avatar)}<span class="lg-name"><span>${kit.fanName(r)}${r.me ? ' (' + tr('toi', 'أنت', 'you') + ')' : ''}</span><small>${r.owner ? tr('créateur', 'المنشئ', 'creator') + (started ? ' · ' : '') : ''}${started ? `<bdi dir="ltr">${r.correct} / ${r.played}</bdi> ${tr('bons vainqueurs', 'فائز صحيح', 'right winners')}` : ''}</small></span>${r.team ? kit.badge(r.team, 'sm') : ''}</span></td><td>${started ? '<bdi dir="ltr">+' + r.last + '</bdi>' : '–'}</td><td><b>${r.points}</b></td></tr>`;
  const table = `<div class="table-wrap"><table class="lg-table"><thead><tr><th>#</th><th>${tr('Membre', 'العضو', 'Member')}</th><th>${tr('Dernière j.', 'آخر جولة', 'Last rd')}</th><th>${tr('Points', 'النقاط', 'Points')}</th></tr></thead><tbody>${l.rows.map(row).join('')}</tbody></table></div>`;
  const touch = Boolean(navigator.share) && matchMedia('(pointer:coarse)').matches;
  const share = `<div class="lg-share"><button type="button" data-lg="${touch ? 'share' : 'copy'}" ${s} data-name="${esc(l.name)}">${touch ? tr('Inviter mes amis', 'ادعُ أصدقائي', 'Invite my friends') : tr('Copier le lien d’invitation', 'انسخ رابط الدعوة', 'Copy the invite link')}</button><p class="muted">${tr('ou donne ce code', 'أو أعطِ هذا الرمز', 'or give this code')} : <b dir="ltr" data-no-tr class="lg-code">${esc(l.code)}</b></p></div>`;
  const ASK = {
    leave: [tr('Quitter la ligue', 'غادر الدوري', 'Leave the league'), l.owner && l.rows.length > 1 ? tr('Le plus ancien membre deviendra le créateur de la ligue.', 'سيصبح أقدم عضو منشئ الدوري.', 'The longest-standing member will become the league creator.') : l.rows.length > 1 ? tr('Tu gardes tes pronostics et tes points. Tu pourras revenir avec le lien.', 'تحتفظ بتوقّعاتك ونقاطك. يمكنك العودة عبر الرابط.', 'You keep your picks and points. You can come back with the link.') : tr('Tu es le seul membre : la ligue sera supprimée.', 'أنت العضو الوحيد: سيُحذف الدوري.', 'You are the only member: the league will be deleted.')],
    delete: [tr('Supprimer la ligue', 'احذف الدوري', 'Delete the league'), tr('La ligue disparaît pour tous ses membres. Chacun garde ses pronostics et ses points.', 'يختفي الدوري لكل أعضائه. يحتفظ كل عضو بتوقّعاته ونقاطه.', 'The league disappears for all its members. Everyone keeps their picks and points.')],
  };
  const target = l.rows.find(r => asking === 'remove:' + r.code);
  const ask = target ? [tr('Retirer', 'إزالة', 'Remove') + ' ' + kit.fanName(target), tr('Cette personne ne pourra plus rejoindre la ligue avec ce lien.', 'لن يتمكن هذا الشخص من الانضمام مجددًا بهذا الرابط.', 'This person will not be able to join the league again with this link.')] : ASK[asking];
  const others = l.owner ? l.rows.filter(r => !r.me) : [];
  const manage = ask
    ? `<div class="fan-ask" role="alertdialog" aria-labelledby="lg-ask-text"><p id="lg-ask-text">${ask[1]}</p><div class="fan-edit-actions"><button type="button" data-lg="${target ? 'remove' : asking}" ${target ? `data-fan="${esc(target.code)}" ` : ''}${s}${off}>${ask[0]}</button><button type="button" class="secondary" data-lg="ask" data-ask=""${off}>${tr('Annuler', 'إلغاء', 'Cancel')}</button></div></div>`
    : (others.length ? `<ul class="lg-members">${others.map(r => `<li><span class="fan-who">${kit.avatar(r.avatar)}${kit.fanName(r)}</span><button type="button" class="secondary" data-lg="ask" data-ask="remove:${esc(r.code)}">${tr('Retirer', 'إزالة', 'Remove')}</button></li>`).join('')}</ul>` : '') + `<div class="fan-manage"><button type="button" class="secondary" data-lg="ask" data-ask="leave">${ASK.leave[0]}</button>${l.owner ? `<button type="button" class="secondary" data-lg="ask" data-ask="delete">${ASK.delete[0]}</button>` : ''}</div>`;
  const alone = l.rows.length === 1 ? `<p class="fan-hint">${tr('Tu es seul pour l’instant. Envoie le lien à tes amis pour lancer la compétition.', 'أنت وحدك حاليًا. أرسل الرابط إلى أصدقائك لتبدأ المنافسة.', 'You are alone for now. Send the link to your friends to start the competition.')}</p>` : '';
  const since = kit.day(l.created_at);
  return `<article class="lg-card"><header><h3><bdi data-no-tr>${esc(l.name)}</bdi></h3><span class="muted">${membersText(l.rows.length)}${started ? ' · ' + tr('dernière journée comptée', 'آخر جولة محتسبة', 'last round counted') + ' : ' + esc(kit.roundTitle(l.last_round)) : ''}</span></header>${note()}${alone}${share}${table}<p class="muted fan-count">${tr(`Les points comptent pour les matchs joués depuis la création de la ligue (${since}), avec le barème des pronostics.`, `تُحتسب النقاط للمباريات التي لُعبت منذ إنشاء الدوري (${since})، بنفس نظام نقاط التوقّعات.`, `Points count for games played since the league was created (${since}), with the usual prediction scoring.`)}</p><details class="fan-more" data-lg-manage${managing ? ' open' : ''}><summary>${tr('Gérer', 'إدارة', 'Manage')}</summary>${manage}</details></article>`;
}

// Panneau complet. `my` : profil de l'appareil ; `invited` : code reçu par un lien.
export function leaguesPanel(tools, {season, my, error, invited, hidden}) {
  kit = tools; link = invited;
  const title = tr('Joue contre tes amis', 'نافس أصدقاءك', 'Play against your friends'), wrap = body => kit.section('fan-league', tr('Mini-ligues', 'دوريات الأصدقاء', 'Mini leagues'), title, body, hidden);
  if (hidden) return wrap('');
  const c = my ? load(season, invited) : {status: error ? 'error' : 'loading', error};
  if (c.status === 'loading') return wrap(`<p class="muted">${tr('Chargement…', 'جارٍ التحميل…', 'Loading…')}</p>`);
  if (c.status === 'error') return wrap(`<div class="state-empty"><p>${kit.esc(c.error)}</p><button type="button" class="secondary" data-lg="retry">${tr('Réessayer', 'أعد المحاولة', 'Try again')}</button></div>`);
  if (c.data.off) return wrap(`<div class="state-empty"><p>${REFUSED().league_off}</p></div>`);
  const {leagues} = c.data, i = invited ? c.data.invite : undefined;
  // Déjà membre de la ligue du lien : on l'ouvre simplement.
  if (i?.joined && leagues.some(l => l.code === i.code)) activeCode = i.code;
  const asked = invited && !i?.joined, l = leagues.find(x => x.code === activeCode) ?? leagues[0];
  const picker = leagues.length > 1 ? `<div class="fan-teams" role="group" aria-label="${kit.esc(tr('Mes ligues', 'دورياتي', 'My leagues'))}">${leagues.map(x => `<button type="button" data-lg="open" data-code="${kit.esc(x.code)}" data-season="${kit.esc(season)}" class="${x === l ? 'on' : ''}" aria-pressed="${x === l}"><bdi data-no-tr>${kit.esc(x.name)}</bdi></button>`).join('')}</div>` : '';
  if (asked) return wrap(inviteCard(i, i?.code ?? invited, my, season));
  if (!l) return wrap(`<p class="fan-hint">${tr('Crée une ligue, envoie le lien à tes amis, et suivez votre classement après chaque journée. C’est gratuit et sans compte.', 'أنشئ دوريًا وأرسل الرابط إلى أصدقائك، وتابعوا ترتيبكم بعد كل جولة. مجانًا ودون حساب.', 'Create a league, send the link to your friends, and follow your standings after each round. Free, no account needed.')}</p>${note()}${createForm(my, season)}${codeForm(season)}`);
  return wrap(picker + leagueCard(l, season) + kit.fold('league-new', false, 'fan-more', tr('Créer ou rejoindre une autre ligue', 'أنشئ دوريًا آخر أو انضم إليه', 'Create or join another league'), createForm(my, season) + codeForm(season)));
}

export function initLeagues() {
  const focus = sel => document.querySelector(sel)?.focus({preventScroll: true});
  document.addEventListener('input', e => { if (e.target.closest?.('[data-lg-form]') && e.target.name in draft) draft[e.target.name] = e.target.value; });
  document.addEventListener('submit', e => {
    const f = e.target.closest?.('[data-lg-form]');
    if (!f) return;
    e.preventDefault();
    const fd = new FormData(f), s = f.dataset.season, nick = String(fd.get('nick') ?? '').trim(), kind = f.dataset.lgForm;
    if (kind === 'code') { said = null; kit.setInvite(String(fd.get('code') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')); return; }
    const body = kind === 'create' ? {action: 'league-create', name: String(fd.get('name') ?? '')} : {action: 'league-join', code: f.dataset.code};
    act(s, {...body, ...(nick ? {nick} : {}), team: kit.favTeam()}).then(ok => focus(ok ? '.lg-share button' : '.lg-form button[type=submit]'));
  });
  document.addEventListener('click', async e => {
    const fold = e.target.closest?.('summary')?.parentElement;
    if (fold && 'lgManage' in fold.dataset) { managing = !fold.open; return; }
    const b = e.target.closest?.('[data-lg]');
    if (!b) return;
    const {lg, code, season} = b.dataset;
    if (lg === 'dismiss') { said = null; kit.setInvite(''); }
    else if (lg === 'retry') { cache.clear(); kit.rerender(); }
    else if (lg === 'open') { activeCode = code; said = null; asking = ''; managing = false; dropLink(season); kit.rerender(); focus(`[data-lg="open"][data-code="${CSS.escape(code)}"]`); }
    else if (lg === 'ask') { asking = b.dataset.ask; said = null; kit.rerender(); focus(asking ? '.fan-ask .secondary' : '[data-lg-manage] summary'); }
    else if (lg === 'share') navigator.share({title: 'HoopSalla', text: tr(`Rejoins ma ligue « ${b.dataset.name} » et pronostique la Pro A avec moi :`, `انضم إلى دوريّ «${b.dataset.name}» وتوقّع معي نتائج البطولة:`, `Join my league “${b.dataset.name}” and predict Pro A with me:`), url: linkOf(code)}).catch(() => {});
    else if (lg === 'copy') {
      try { await navigator.clipboard.writeText(linkOf(code)); said = {kind: 'ok', text: tr('Lien copié. Colle-le dans ta discussion.', 'تم نسخ الرابط. الصقه في محادثتك.', 'Link copied. Paste it in your chat.')}; }
      catch { said = {kind: 'ok', text: linkOf(code)}; }
      kit.rerender(); focus('[data-lg="copy"]');
    }
    else if (['leave', 'delete', 'remove'].includes(lg)) act(season, {action: 'league-' + lg, code, ...(lg === 'remove' ? {fan: b.dataset.fan} : {})}).then(() => focus('[data-lg-manage] summary'));
  });
}
