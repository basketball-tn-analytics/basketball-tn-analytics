// Page « Confidentialité » (FR / AR / EN) : données traitées par le site, publicité, comptes, droits.
// L'adresse de contact vient des réglages publics du site (/api/site, variable CONTACT_EMAIL).
import {lang, initLang, setLang, L} from './i18n.js';
initLang();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
let site = null;

const S = [
  [{fr: 'Confidentialité', ar: 'سياسة الخصوصية', en: 'Privacy'}, {
    fr: 'HoopSalla publie des statistiques de basket-ball à partir des feuilles de match officielles. Cette page explique quelles données le site traite, pourquoi, et comment exercer tes droits.',
    ar: 'ينشر موقع هوب سلة إحصائيات كرة السلة انطلاقًا من أوراق المباريات الرسمية. توضّح هذه الصفحة البيانات التي يعالجها الموقع وسبب ذلك وكيفية ممارسة حقوقك.',
    en: 'HoopSalla publishes basketball statistics from official box scores. This page explains which data the site processes, why, and how to exercise your rights.'}],
  [{fr: 'Joueurs, entraîneurs et clubs', ar: 'اللاعبون والمدربون والأندية', en: 'Players, coaches and clubs'}, {
    fr: 'Noms, numéros et statistiques viennent des feuilles de match officielles. Les fiches (taille, poste, parcours) citent toujours leur source ; une photo n’est publiée que si ses droits sont vérifiés. Un joueur ou un club peut demander la correction ou le retrait d’une information de sa fiche.',
    ar: 'الأسماء والأرقام والإحصائيات مأخوذة من أوراق المباريات الرسمية. تذكر البطاقات (الطول، المركز، المسيرة) مصدرها دائمًا، ولا تُنشر الصورة إلا بعد التحقق من حقوقها. يمكن للاعب أو النادي طلب تصحيح معلومة في بطاقته أو حذفها.',
    en: 'Names, numbers and statistics come from official box scores. Profiles (height, position, career) always cite their source; a photo is published only once its rights are checked. A player or club can ask for any profile information to be corrected or removed.'}],
  [{fr: 'Espace fans', ar: 'فضاء المشجعين', en: 'Fan zone'}, {
    fr: 'Les votes et pronostics ne demandent aucun compte. Ton navigateur garde un identifiant aléatoire (stockage local) ; le serveur n’en conserve qu’une version chiffrée (hachée), tout comme l’adresse IP, utilisée seulement pour limiter les votes multiples. Ta progression (niveau, badges) reste sur ton appareil. Si tu personnalises ton profil, ton pseudo, ton avatar et ton club sont enregistrés et visibles par tous dans le classement ; ils sont facultatifs, et tu peux effacer ton pseudo à tout moment depuis Profil. Si tu crées ou rejoins une mini-ligue, son nom, ta participation et la date sont enregistrés ; ses membres voient ton pseudo, ton avatar, ton club et tes points, et toute personne qui a le lien voit le nom de la ligue, le pseudo de son créateur et le nombre de membres. Tu peux la quitter à tout moment. Tu peux aussi associer ton e-mail, c’est facultatif : il sert à t’envoyer un code pour retrouver ton profil sur un autre appareil. L’envoi passe par notre prestataire Resend, qui traite l’adresse pour livrer le message ; notre base de données ne garde qu’une empreinte de l’adresse, qui ne permet pas de la relire. Dans Profil, tu peux dissocier ton e-mail ou effacer toutes tes données.',
    ar: 'لا تتطلّب التصويتات والتوقعات أي حساب. يحتفظ متصفحك بمعرّف عشوائي (تخزين محلي)، ولا يحتفظ الخادم إلا بنسخة مشفّرة (مُجزّأة) منه، وكذلك عنوان IP الذي يُستعمل فقط للحدّ من التصويت المتكرر. يبقى تقدّمك (المستوى والشارات) على جهازك. إذا خصّصت ملفك، يُحفظ اسمك المستعار وصورتك الرمزية وناديك وتظهر للجميع في الترتيب؛ وهي اختيارية، ويمكنك حذف اسمك في أي وقت من ملفك. إذا أنشأت دوريًا للأصدقاء أو انضممت إليه، يُحفظ اسمه ومشاركتك وتاريخها؛ يرى أعضاؤه اسمك المستعار وصورتك الرمزية وناديك ونقاطك، ويرى كل من لديه الرابط اسم الدوري واسم منشئه المستعار وعدد أعضائه. يمكنك مغادرته في أي وقت. يمكنك أيضًا ربط بريدك الإلكتروني، وهذا اختياري: يُستعمل لإرسال رمز إليك لاسترجاع ملفك على جهاز آخر. يمرّ الإرسال عبر مزوّدنا Resend الذي يعالج العنوان لتسليم الرسالة، ولا تحتفظ قاعدة بياناتنا إلا ببصمة للعنوان لا تسمح بقراءته. من ملفك، يمكنك فصل بريدك أو حذف كل بياناتك.',
    en: 'Votes and predictions need no account. Your browser keeps a random identifier (local storage); the server stores only a hashed version of it, and of your IP address, used only to limit repeated votes. Your progress (level, badges) stays on your device. If you customise your profile, your nickname, avatar and club are stored and visible to everyone on the leaderboard; they are optional, and you can remove your nickname at any time from Profile. If you create or join a mini league, its name, your membership and its date are stored; its members see your nickname, avatar, club and points, and anyone with the link sees the league name, its creator’s nickname and the number of members. You can leave at any time. You can also link your email, it is optional: it is used to send you a code to get your profile back on another device. Sending goes through our provider Resend, which processes the address to deliver the message; our database keeps only a fingerprint of the address, which cannot be read back. In Profile, you can unlink your email or delete all your data.'}],
  [{fr: 'Avis et messages', ar: 'الآراء والرسائل', en: 'Feedback'}, {
    fr: 'Si tu envoies un avis avec le formulaire du site, nous gardons ton message, la page concernée, la langue, le type de navigateur et, seulement si tu le remplis, ton contact. Ton adresse IP n’est gardée que sous forme hachée, pour limiter les envois abusifs. Ces avis ne sont lus que par l’équipe du site.',
    ar: 'إذا أرسلت رأيًا عبر نموذج الموقع، نحتفظ برسالتك والصفحة المعنية واللغة ونوع المتصفح، ووسيلة الاتصال بك فقط إن أدخلتها. لا يُحتفظ بعنوان IP إلا في صيغة مُجزّأة للحدّ من الإرسال المسيء. لا يطّلع على هذه الآراء إلا فريق الموقع.',
    en: 'If you send feedback with the site form, we keep your message, the page it is about, the language, the browser type and, only if you fill it in, your contact. Your IP address is kept only in hashed form, to limit abuse. Only the site team reads this feedback.'}],
  [{fr: 'Comptes HoopSalla Pro', ar: 'حسابات هوب سلة برو', en: 'HoopSalla Pro accounts'}, {
    fr: 'Les comptes des clubs, recruteurs et médias sont créés par l’administrateur du site : e-mail, organisation, rôle et dates d’abonnement. Le mot de passe est géré par notre fournisseur d’authentification (Supabase) et n’est jamais visible par l’administrateur. Le navigateur garde un jeton de session tant que tu ne te déconnectes pas. HoopSalla Pro n’affiche aucune publicité.',
    ar: 'يُنشئ مسؤول الموقع حسابات الأندية والوكلاء ووسائل الإعلام: البريد الإلكتروني والمؤسسة والدور وتواريخ الاشتراك. يدير مزوّد المصادقة (Supabase) كلمة المرور، ولا يراها المسؤول أبدًا. يحتفظ المتصفح برمز الجلسة ما لم تسجّل الخروج. لا تعرض هوب سلة برو أي إعلان.',
    en: 'Club, scout and media accounts are created by the site administrator: email, organisation, role and subscription dates. The password is handled by our authentication provider (Supabase) and is never visible to the administrator. Your browser keeps a session token until you sign out. HoopSalla Pro shows no advertising.'}],
  [{fr: 'Publicité', ar: 'الإعلانات', en: 'Advertising'}, {
    fr: 'L’espace public peut afficher des annonces Google AdSense, toujours signalées par la mention « Publicité ». Google peut utiliser des cookies pour diffuser et mesurer ces annonces. Pour les visiteurs de l’Union européenne, de l’Espace économique européen, du Royaume-Uni et de Suisse, une fenêtre de consentement certifiée te permet d’accepter ou de refuser les annonces personnalisées. Aucune publicité de paris sportifs.',
    ar: 'قد يعرض الفضاء العام إعلانات Google AdSense، مع الإشارة إليها دائمًا بكلمة «إعلان». قد تستعمل Google ملفات تعريف الارتباط لعرض هذه الإعلانات وقياسها. بالنسبة لزوار الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا، تتيح لك نافذة موافقة معتمدة قبول الإعلانات المخصّصة أو رفضها. لا إعلانات للمراهنات الرياضية.',
    en: 'The public area may show Google AdSense ads, always labelled “Advertisement”. Google may use cookies to serve and measure these ads. Visitors from the European Union, the EEA, the United Kingdom and Switzerland get a certified consent message to accept or refuse personalised ads. No sports betting ads.'},
    {fr: 'En savoir plus sur l’utilisation des données par Google', ar: 'المزيد عن استعمال Google للبيانات', en: 'How Google uses data'}, 'https://policies.google.com/technologies/partner-sites'],
  [{fr: 'Mesure d’audience', ar: 'قياس الجمهور', en: 'Audience measurement'}, {
    fr: 'Si elle est activée, la mesure d’audience (Vercel Web Analytics) compte les pages vues sans cookie et sans identifier les visiteurs.',
    ar: 'عند تفعيله، يحصي قياس الجمهور (Vercel Web Analytics) الصفحات المعروضة دون ملفات تعريف ارتباط ودون التعرّف على الزوار.',
    en: 'When enabled, audience measurement (Vercel Web Analytics) counts page views without cookies and without identifying visitors.'}],
  [{fr: 'Hébergement', ar: 'الاستضافة', en: 'Hosting'}, {
    fr: 'Le site est hébergé par Vercel ; la base de données et l’authentification par Supabase. Les polices de caractères viennent de Google Fonts : ton navigateur les demande à Google, qui reçoit alors ton adresse IP.',
    ar: 'يستضيف Vercel الموقع، وتستضيف Supabase قاعدة البيانات والمصادقة. تأتي الخطوط من Google Fonts: يطلبها متصفحك من Google التي تتلقى عندئذ عنوان IP الخاص بك.',
    en: 'The site is hosted by Vercel; the database and authentication by Supabase. Fonts come from Google Fonts: your browser requests them from Google, which then receives your IP address.'}],
  [{fr: 'Durée de conservation', ar: 'مدة الاحتفاظ', en: 'How long we keep data'}, {
    fr: 'Tes votes, tes pronostics, ton profil et l’empreinte de ton e-mail sont gardés jusqu’à ce que tu les effaces depuis Profil. Les avis et les comptes HoopSalla Pro sont gardés tant qu’ils sont utiles au service, ou jusqu’à ta demande de suppression.',
    ar: 'نحتفظ بتصويتاتك وتوقعاتك وملفك وبصمة بريدك إلى أن تحذفها من ملفك. أما الآراء وحسابات هوب سلة برو فنحتفظ بها ما دامت مفيدة للخدمة، أو إلى أن تطلب حذفها.',
    en: 'Your votes, predictions, profile and email fingerprint are kept until you delete them from Profile. Feedback and HoopSalla Pro accounts are kept as long as they are useful to the service, or until you ask for deletion.'}],
  [{fr: 'Tes droits', ar: 'حقوقك', en: 'Your rights'}, {
    fr: 'Tu peux demander l’accès, la correction ou la suppression des données qui te concernent, conformément à la loi tunisienne sur la protection des données personnelles (et au RGPD si tu vis en Europe).',
    ar: 'يمكنك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها، وفق القانون التونسي لحماية المعطيات الشخصية (واللائحة الأوروبية إن كنت تقيم في أوروبا).',
    en: 'You can ask to access, correct or delete data about you, under Tunisian personal data protection law (and the GDPR if you live in Europe).'}],
];

function render() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = L(S[0][0]) + ' · HoopSalla';
  document.querySelector('.brand-name').textContent = L({fr: 'hoopsalla', ar: 'هوب سلة', en: 'hoopsalla'});
  $('brand-tag').textContent = L({fr: 'Le basket arabe en chiffres', ar: 'كرة السلة العربية بالأرقام', en: 'Arab basketball by the numbers'});
  document.querySelectorAll('[data-lang]').forEach(b => { const on = b.dataset.lang === lang; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  const contact = site?.contact ? '<a href="mailto:' + esc(site.contact) + '">' + esc(site.contact) + '</a>' : esc(L({fr: 'adresse publiée au lancement du site', ar: 'عنوان يُنشر عند إطلاق الموقع', en: 'address published at launch'}));
  const [head, ...rest] = S;
  $('privacy').innerHTML = '<p class="eyebrow">HOOPSALLA</p><h1>' + esc(L(head[0])) + '</h1><p>' + esc(L(head[1])) + '</p>' +
    rest.map(([h, p, more, url]) => '<h2>' + esc(L(h)) + '</h2><p>' + esc(L(p)) + (more ? ' <a href="' + esc(url) + '" rel="noopener" target="_blank">' + esc(L(more)) + '</a>.' : '') + '</p>').join('') +
    (site?.editor ? '<p><strong>' + esc(L({fr: 'Éditeur du site', ar: 'ناشر الموقع', en: 'Site publisher'})) + ' :</strong> <span dir="auto">' + esc(site.editor) + '</span></p>' : '') +
    '<p><strong>' + esc(L({fr: 'Contact', ar: 'الاتصال', en: 'Contact'})) + ' :</strong> ' + contact + '</p>' +
    '<p class="muted">' + esc(L({fr: 'Mise à jour : 23 décembre 2026.', ar: 'آخر تحديث: 23 ديسمبر 2026.', en: 'Last updated: 23 December 2026.'})) + ' <a href="/">' + esc(L({fr: 'Retour au site', ar: 'العودة إلى الموقع', en: 'Back to the site'})) + '</a></p>';
}
function $(id) { return document.getElementById(id); }
document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => { setLang(b.dataset.lang); render(); }));
render();
fetch('/api/site').then(r => r.ok ? r.json() : null).then(s => { site = s; render(); }).catch(() => {});
