// Réglages publics du site, lus dans les variables d'environnement Vercel (aucun secret) :
// AD_CLIENT (ca-pub-…), AD_SLOT_TOP, AD_SLOT_FEED, AD_SLOT_STANDINGS, CONTACT_EMAIL, SITE_EDITOR (nom affiché), WEB_ANALYTICS=1.
'use strict';
function siteConfig(env = process.env) {
  const client = /^ca-pub-\d{10,20}$/.test(env.AD_CLIENT || '') ? env.AD_CLIENT : null;
  const slot = v => /^\d{6,20}$/.test(v || '') ? v : null;
  const contact = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,24}$/i.test(env.CONTACT_EMAIL || '') ? env.CONTACT_EMAIL : null;
  return {
    ads: client ? {client, slots: {top: slot(env.AD_SLOT_TOP), feed: slot(env.AD_SLOT_FEED), standings: slot(env.AD_SLOT_STANDINGS)}} : null,
    contact,
    editor: String(env.SITE_EDITOR || '').replace(/[<>\s]+/g, ' ').trim().slice(0, 120) || null,
    analytics: env.WEB_ANALYTICS === '1',
  };
}
// Contenu de /ads.txt (déclaration du vendeur autorisé, exigée par AdSense).
function adsTxt(env = process.env) {
  const c = siteConfig(env).ads?.client;
  return c ? 'google.com, ' + c.replace(/^ca-/, '') + ', DIRECT, f08c47fec0942fa0\n' : null;
}
module.exports = {siteConfig, adsTxt};
