// Accueil de l'administration du site : connexion (mot de passe administrateur, distinct de l'espace pro)
// et accès aux outils. La session est partagée avec les autres pages d'administration (admin-session.js).
import {adminLogin, adminLogout} from './admin-session.js';
const $ = id => document.getElementById(id);

adminLogin({form: $('hub-login-form'), password: $('hub-password'), error: $('hub-login-error'), open: async header => {
  let r;
  try { r = await fetch('/api/stats', {headers: {Authorization: header}, cache: 'no-store'}); } catch { throw Error('Réseau indisponible : vérifie ta connexion.'); }
  const out = await r.json().catch(() => null);
  if (!r.ok) throw Error({401: 'Mot de passe administrateur incorrect.', 503: 'Configuration serveur manquante : vérifier les variables d’environnement Vercel.'}[r.status] ?? (out?.error || 'Erreur serveur (' + r.status + ').'));
  if (out?.access !== 'admin') throw Error('Mot de passe administrateur requis.');
  $('hub-warning').hidden = out.adminPasswordSet !== false;
  $('hub-login').hidden = true; $('hub-app').hidden = false; $('hub-app').querySelector('h1').focus?.();
}});
$('hub-logout').addEventListener('click', () => { adminLogout(); $('hub-app').hidden = true; $('hub-login').hidden = false; $('hub-password').focus(); });
