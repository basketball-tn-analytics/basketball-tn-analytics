// Bêta privée : écran du code testeur, bandeau « Bêta » et formulaire « Donner mon avis » (FR/AR/EN).
// Le code est vérifié par /api/beta, qui pose un cookie HttpOnly ; rien n'est gardé côté JavaScript.
import {lang} from './i18n.js';

const tr = o => o[lang] ?? o.fr;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const KINDS = [
  ['bug', {fr: 'Un bug', ar: 'خلل تقني', en: 'A bug'}],
  ['donnee', {fr: 'Une donnée fausse', ar: 'معطى خاطئ', en: 'Wrong data'}],
  ['idee', {fr: 'Une idée', ar: 'فكرة', en: 'An idea'}],
  ['autre', {fr: 'Autre chose', ar: 'شيء آخر', en: 'Something else'}],
];
const TXT = {
  gateEyebrow: {fr: 'VERSION BÊTA', ar: 'نسخة تجريبية', en: 'BETA VERSION'},
  gateSlogan: {fr: 'Le basket arabe en chiffres', ar: 'كرة السلة العربية بالأرقام', en: 'Arab basketball by the numbers'},
  gateStart: {fr: 'On commence par la Tunisie', ar: 'نبدأ من تونس', en: 'Starting with Tunisia'},
  gateTitle: {fr: 'Accès testeurs', ar: 'دخول المختبِرين', en: 'Testers access'},
  gateText: {fr: 'Le site est en test avant son ouverture. Saisis le code testeur qu’on t’a transmis pour entrer.', ar: 'الموقع قيد التجربة قبل افتتاحه. أدخل رمز المختبِر الذي وصلك للدخول.', en: 'The site is being tested before launch. Enter the tester code you were given to come in.'},
  gateLabel: {fr: 'Code testeur', ar: 'رمز المختبِر', en: 'Tester code'},
  gateSubmit: {fr: 'Entrer', ar: 'دخول', en: 'Enter'},
  gateWait: {fr: 'Vérification…', ar: 'جارٍ التحقق…', en: 'Checking…'},
  gateWrong: {fr: 'Code incorrect. Vérifie-le et réessaie.', ar: 'الرمز غير صحيح. تحقّق منه وأعد المحاولة.', en: 'Wrong code. Check it and try again.'},
  gatePro: {fr: 'Compte club ou accès pro ? Se connecter', ar: 'حساب نادٍ أو دخول مهني؟ تسجيل الدخول', en: 'Club account or pro access? Sign in'},
  network: {fr: 'Réseau indisponible : vérifie ta connexion.', ar: 'الشبكة غير متاحة: تحقّق من اتصالك.', en: 'Network unavailable: check your connection.'},
  bar: {fr: 'Version bêta : merci de tester le site !', ar: 'نسخة تجريبية: شكرًا لتجربة الموقع!', en: 'Beta version: thanks for testing the site!'},
  open: {fr: 'Donner mon avis', ar: 'أعطِ رأيك', en: 'Give feedback'},
  formTitle: {fr: 'Ton avis compte', ar: 'رأيك يهمّنا', en: 'Your feedback matters'},
  formText: {fr: 'Un bug, un chiffre faux, une idée ? Dis-le nous : chaque message est lu.', ar: 'خلل، رقم خاطئ، فكرة؟ أخبرنا: نقرأ كل رسالة.', en: 'A bug, a wrong number, an idea? Tell us: every message is read.'},
  kind: {fr: 'C’est…', ar: 'الأمر يتعلق بـ…', en: 'It’s…'},
  message: {fr: 'Ton message', ar: 'رسالتك', en: 'Your message'},
  placeholder: {fr: 'Où ? Quoi ? Par exemple : « Fiche de JSK, le score de la J12 est faux »', ar: 'أين؟ ماذا؟ مثلًا: « صفحة JSK، نتيجة الجولة 12 خاطئة »', en: 'Where? What? For example: “JSK page, the round 12 score is wrong”'},
  contact: {fr: 'E-mail ou téléphone (facultatif, pour te répondre)', ar: 'البريد أو الهاتف (اختياري، للرد عليك)', en: 'Email or phone (optional, so we can reply)'},
  send: {fr: 'Envoyer', ar: 'إرسال', en: 'Send'},
  cancel: {fr: 'Fermer', ar: 'إغلاق', en: 'Close'},
  sending: {fr: 'Envoi…', ar: 'جارٍ الإرسال…', en: 'Sending…'},
  thanks: {fr: 'Merci ! Ton avis est bien reçu.', ar: 'شكرًا! وصلنا رأيك.', en: 'Thanks! Your feedback was received.'},
  short: {fr: 'Écris quelques mots (5 caractères au moins).', ar: 'اكتب بضع كلمات (5 أحرف على الأقل).', en: 'Write a few words (at least 5 characters).'},
  error: {fr: 'Envoi impossible pour le moment', ar: 'تعذّر الإرسال حاليًا', en: 'Could not send right now'},
  tooMany: {fr: 'Merci ! Trop d’avis envoyés aujourd’hui depuis cette connexion, réessaie demain.', ar: 'شكرًا! أُرسلت آراء كثيرة اليوم من هذا الاتصال، أعد المحاولة غدًا.', en: 'Thanks! Too much feedback sent today from this connection, try again tomorrow.'},
  privacy: {fr: 'La page affichée est jointe à ton message. Ton adresse IP n’est pas enregistrée.', ar: 'تُرفق الصفحة المعروضة برسالتك. لا نسجّل عنوان IP الخاص بك.', en: 'The page you are on is attached to your message. Your IP address is not stored.'},
};
export const text = key => tr(TXT[key]);

let stateCache = null;
// État de la bêta : {beta, required, admitted}. Lu une fois (puis après la saisie du code).
export async function betaState(force = false) {
  if (stateCache && !force) return stateCache;
  try { const r = await fetch('/api/beta', {cache: 'no-store'}); stateCache = r.ok ? await r.json() : {beta: false, required: false, admitted: true}; }
  catch { stateCache = {beta: false, required: false, admitted: true}; }
  return stateCache;
}

// Écran du code testeur. onAdmitted() est appelé après un code accepté ; onPro() ouvre la connexion pro.
export function betaGateHtml() {
  return '<p class="eyebrow">' + esc(text('gateEyebrow')) + ' · ' + esc(text('gateTitle')) + '</p><h1>' + esc(text('gateSlogan')) + '</h1><p class="gate-start">' + esc(text('gateStart')) + '</p>' +
    '<div class="lang-switch beta-langs" role="group" aria-label="Langue / اللغة / Language"><button type="button" data-beta-lang="fr" lang="fr">FR</button><button type="button" data-beta-lang="ar" lang="ar">ع</button><button type="button" data-beta-lang="en" lang="en">EN</button></div>' +
    '<p>' + esc(text('gateText')) + '</p><form id="beta-form"><label for="beta-code">' + esc(text('gateLabel')) + '</label>' +
    '<input id="beta-code" type="text" required maxlength="128" autocomplete="one-time-code" autocapitalize="none" spellcheck="false"><button type="submit">' + esc(text('gateSubmit')) + '</button></form>' +
    '<p id="beta-error" role="alert"></p><button type="button" class="secondary" data-beta-pro>' + esc(text('gatePro')) + '</button>';
}
export async function submitCode(code) {
  let r;
  try { r = await fetch('/api/beta', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'enter', code}), cache: 'no-store'}); }
  catch { throw Error(text('network')); }
  if (r.status === 401) throw Error(text('gateWrong'));
  if (!r.ok) throw Error(text('error') + ' (' + r.status + ')');
  await betaState(true);
}

// Bandeau en tête du site (bêta active seulement).
export function betaBarHtml() {
  return '<p><span class="beta-tag">BETA</span> ' + esc(text('bar')) + '</p><button type="button" class="beta-open" data-beta-feedback>' + esc(text('open')) + '</button>';
}

// Formulaire d'avis dans une boîte de dialogue native.
export function feedbackDialogHtml() {
  return '<form method="dialog" id="beta-feedback-form"><h2 id="beta-feedback-title">' + esc(text('formTitle')) + '</h2><p class="muted">' + esc(text('formText')) + '</p>' +
    '<fieldset class="beta-kinds"><legend>' + esc(text('kind')) + '</legend>' + KINDS.map(([k, l], i) => '<label><input type="radio" name="beta-kind" value="' + k + '"' + (i ? '' : ' checked') + '> ' + esc(tr(l)) + '</label>').join('') + '</fieldset>' +
    '<label for="beta-message">' + esc(text('message')) + '</label><textarea id="beta-message" rows="5" maxlength="2000" required placeholder="' + esc(text('placeholder')) + '"></textarea>' +
    '<label for="beta-contact">' + esc(text('contact')) + '</label><input id="beta-contact" type="text" maxlength="200" autocomplete="email">' +
    '<p class="muted beta-privacy">' + esc(text('privacy')) + '</p><p id="beta-feedback-note" role="status"></p>' +
    '<div class="beta-actions"><button type="button" class="secondary" data-beta-close>' + esc(text('cancel')) + '</button><button type="submit" id="beta-send">' + esc(text('send')) + '</button></div></form>';
}
export async function sendFeedback({kind, message, contact, page}, headers = {}) {
  if (String(message || '').trim().length < 5) throw Error(text('short'));
  let r;
  try { r = await fetch('/api/beta', {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify({action: 'feedback', kind, message, contact, page, lang}), cache: 'no-store'}); }
  catch { throw Error(text('network')); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Error(r.status === 429 ? text('tooMany') : (j?.error && lang === 'fr' ? j.error : text('error')) + ' (' + r.status + ')');
}
