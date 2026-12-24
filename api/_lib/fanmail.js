// E-mail facultatif d'un fan : un code à 6 chiffres prouve l'adresse, puis le même profil s'ouvre sur un autre appareil.
// L'adresse sert à envoyer le code et n'est jamais enregistrée : la base ne garde que son empreinte (HMAC).
// Envoi par Resend (https://resend.com), actif seulement si RESEND_API_KEY est défini sur Vercel.
'use strict';
const {createHmac, randomInt, timingSafeEqual} = require('node:crypto');
const fanleagues = require('./fanleagues.js');

const CODE_MINUTES = 10;
const TRIES = 5;                                   // essais par code
const PER_EMAIL = 5, PER_IP = 30;                  // codes par jour ; un opérateur mobile partage une adresse IP entre abonnés
const DAY_SECONDS = 86400;
const EMAIL = /^[^\s@<>"(),:;\\[\]]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

const digest = (salt, s) => createHmac('sha256', salt).update(s).digest('hex').slice(0, 32);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const cleanEmail = raw => { const e = String(raw ?? '').normalize('NFKC').trim().toLowerCase(); return e.length <= 254 && EMAIL.test(e) ? e : null; };

const TEXTS = {
  fr: c => [`${c} : ton code HoopSalla`, 'Voici ton code pour associer cet e-mail à ton profil fan, ou pour retrouver ton profil :', `Il est valable ${CODE_MINUTES} minutes. Ne le donne à personne.`, 'Tu n’as rien demandé ? Ignore ce message, rien ne change.'],
  ar: c => [`${c} رمزك في هوب سلة`, 'هذا رمزك لربط هذا البريد بملفك كمشجّع، أو لاسترجاع ملفك:', `الرمز صالح لمدة ${CODE_MINUTES} دقائق. لا تعطه لأحد.`, 'لم تطلب شيئًا؟ تجاهل هذه الرسالة، لن يتغيّر شيء.'],
  en: c => [`${c} is your HoopSalla code`, 'Here is your code to link this email to your fan profile, or to get your profile back:', `It is valid for ${CODE_MINUTES} minutes. Do not share it with anyone.`, 'You did not ask for this? Ignore this message, nothing changes.'],
};
// Message envoyé : aucun contenu venu du visiteur, seulement le code et des textes fixes.
function message(code, lang) {
  const l = Object.hasOwn(TEXTS, lang) ? lang : 'fr', [subject, intro, valid, ignore] = TEXTS[l](code);
  return {subject, text: [intro, code, valid, ignore, 'HoopSalla'].join('\n\n'),
    html: `<!doctype html><html lang="${l}" dir="${l === 'ar' ? 'rtl' : 'ltr'}"><body style="margin:0;padding:24px;background:#F3F5F9;font-family:Arial,sans-serif;color:#0A1530"><div style="max-width:440px;margin:auto;padding:24px;background:#fff;border-radius:12px"><p style="margin:0 0 16px;font-size:20px;font-weight:bold">HoopSalla</p><p>${intro}</p><p dir="ltr" style="margin:20px 0;font-size:34px;font-weight:bold;letter-spacing:6px;text-align:center">${code}</p><p>${valid}</p><p style="color:#5A6172;font-size:14px">${ignore}</p></div></body></html>`};
}

// Envoi réel, ou null si le service n'est pas configuré : la page ne propose alors pas l'e-mail.
function mailer(env = process.env) {
  if (!env.RESEND_API_KEY) return null;
  const from = env.FAN_MAIL_FROM || 'HoopSalla <code@hoopsalla.xyz>';
  return {
    // Plafond de tout le site, sous la limite de l'offre gratuite de Resend (100 e-mails par jour).
    daily: Number(env.FAN_MAIL_DAILY) > 0 ? Number(env.FAN_MAIL_DAILY) : 90,
    async send(to, code, lang) {
      const response = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json'},
        body: JSON.stringify({from, to: [to], ...message(code, lang)}), signal: AbortSignal.timeout(10000)});
      if (!response.ok) throw Error('Resend ' + response.status);   // jamais l'adresse dans les journaux
    },
  };
}

// Profil de l'appareil : le sien, ou celui qu'il a rejoint avec un e-mail vérifié. Table absente : le sien.
async function profileKey(store, deviceKey) {
  try { return (await store.rows('fan_devices', {device_key: deviceKey}, 'fan_key'))[0]?.fan_key ?? deviceKey; }
  catch (e) { if (/fan_devices 404$/.test(e.message)) return deviceKey; throw e; }
}
async function linked(store, key) {
  try { return (await store.rows('fan_emails', {fan_key: key}, 'fan_key')).length > 0; }
  catch (e) { if (/fan_emails 404$/.test(e.message)) return false; throw e; }
}

const no = (status, code, error) => [status, {error, code}];
const LIMIT = () => no(429, 'mail_limit', 'Trop de codes demandés, réessaie demain');

// Demande d'un code. La réponse ne dit jamais si l'adresse a déjà un profil.
async function request(store, salt, mail, {device, key, iph, body}, now) {
  if (!mail) return no(503, 'mail_off', 'E-mail indisponible pour l’instant');
  const email = cleanEmail(body.email);
  if (!email) return no(400, 'mail_format', 'Adresse e-mail invalide');
  if (await linked(store, key)) return no(409, 'mail_linked', 'Un e-mail est déjà associé à ce profil');
  const eh = digest(salt, 'mail:' + email);
  // Compteurs partagés et atomiques ; s'ils ne répondent pas, aucun e-mail ne part.
  for (const [name, max] of [['ip:' + iph, PER_IP], ['adresse:' + eh, PER_EMAIL], ['total', mail.daily]]) if (await store.attempt('fanmail:' + name, DAY_SECONDS, 1) > max) return LIMIT();
  const code = String(randomInt(1000000)).padStart(6, '0');
  await store.upsert('fan_email_codes', {device_key: device, email_hash: eh, code_hash: digest(salt, `code:${device}:${eh}:${code}`), expires_at: new Date(now + CODE_MINUTES * 60000).toISOString()}, 'device_key');
  try { await mail.send(email, code, body.lang); }
  catch (e) { console.error(e.message); return no(502, 'mail_send', 'Le code n’a pas pu être envoyé'); }
  return [200, {ok: true}];
}

// Code reçu : associe l'adresse au profil de l'appareil, ou ouvre ici le profil qui a déjà cette adresse.
async function verify(store, salt, {device, key, body}, now) {
  const code = String(body.code ?? '').replace(/\D/g, '');
  const [c] = await store.rows('fan_email_codes', {device_key: device}, 'device_key,email_hash,code_hash,expires_at');
  if (!c || now >= Date.parse(c.expires_at)) return no(410, 'mail_expired', 'Code expiré, demande un nouveau code');
  // Compté avant la comparaison : des essais simultanés ne passent pas la limite.
  if (await store.attempt('fancode:' + c.code_hash, DAY_SECONDS, 1) > TRIES) { await store.remove('fan_email_codes', {device_key: device}); return no(429, 'mail_tries', 'Trop d’essais, demande un nouveau code'); }
  if (!same(digest(salt, `code:${device}:${c.email_hash}:${code}`), c.code_hash)) return no(400, 'mail_code', 'Code incorrect');
  await store.remove('fan_email_codes', {device_key: device});
  const [owner] = await store.rows('fan_emails', {email_hash: c.email_hash}, 'fan_key');
  if (owner && owner.fan_key !== key) {
    await store.upsert('fan_devices', {device_key: device, fan_key: owner.fan_key}, 'device_key');
    const [p] = await store.rows('fan_profiles', {fan_key: owner.fan_key}, 'fan_key,team_code');
    return [200, {ok: true, restored: true, profile: {team: p?.team_code ?? ''}}];
  }
  if (!owner) {
    if (await linked(store, key)) return no(409, 'mail_linked', 'Un e-mail est déjà associé à ce profil');
    await store.upsert('fan_emails', {fan_key: key, email_hash: c.email_hash}, 'fan_key');
  }
  return [200, {ok: true, restored: false}];
}

// E-mail dissocié : les appareils déjà reliés gardent le profil.
async function unlink(store, key) { await store.remove('fan_emails', {fan_key: key}); return [200, {ok: true}]; }

// Effacement complet, à la demande du fan : mini-ligues, votes, pronostics, profil, e-mail, puis appareils reliés (en dernier, pour pouvoir recommencer après une panne).
async function erase(store, device, key) {
  // L'appareil a pu voter sous son propre code avant de rejoindre ce profil : ces votes partent aussi.
  for (const fan_key of new Set([key, device])) await fanleagues.forget(store, fan_key);
  for (const fan_key of new Set([key, device])) for (const table of ['fan_mvp_votes', 'fan_team_votes', 'fan_predictions', 'fan_profiles', 'fan_emails']) await store.remove(table, {fan_key});
  await store.remove('fan_email_codes', {device_key: device});
  await store.remove('fan_devices', {fan_key: key});
  return [200, {ok: true}];
}

module.exports = {CODE_MINUTES, TRIES, PER_EMAIL, PER_IP, cleanEmail, message, mailer, profileKey, linked, request, verify, unlink, erase};
