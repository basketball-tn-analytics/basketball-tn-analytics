// Session de l'administration du site, partagée par ses pages (accueil, fiches, rédaction, validation, comptes)
// et par le site quand l'administrateur l'ouvre depuis l'administration. Gardée pour l'onglet du navigateur
// seulement (sessionStorage) : fermer l'onglet ou « Déconnexion » l'efface. Le mot de passe de l'espace pro
// (clubs, staffs) n'ouvre pas l'administration.
const KEY = 'btn-admin';
export const adminHeader = pw => 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode('admin:' + pw)));
export function savedAdmin() { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } }
export function keepAdmin(header) { try { if (header) sessionStorage.setItem(KEY, header); else sessionStorage.removeItem(KEY); } catch {} }
// Branche le formulaire de connexion d'une page : open(header) charge la page et lève une erreur si l'accès est refusé.
// Une session déjà ouverte est reprise sans redemander le mot de passe.
export function adminLogin({form, password, error, open}) {
  const run = async (header, quiet) => {
    error.textContent = 'Connexion…';
    try { await open(header); keepAdmin(header); error.textContent = ''; return true; }
    catch (err) { if (quiet) { keepAdmin(''); error.textContent = ''; } else error.textContent = err.message; return false; }
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const pw = password.value; password.value = '';
    const button = form.querySelector('button'); if (button) button.disabled = true;
    try { await run(adminHeader(pw), false); } finally { if (button) button.disabled = false; }
  });
  const saved = savedAdmin();
  if (saved) run(saved, true);
}
export function adminLogout() { keepAdmin(''); }
