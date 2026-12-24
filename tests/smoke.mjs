// Test de non-régression du dashboard (navigateur headless + API simulée).
// Données 100 % synthétiques générées ici : aucune donnée réelle ni secret.
// Usage : npm run smoke   (nécessite le paquet "playwright" et un Chromium installé)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {mockData} from './mock-data.mjs';
import {memoryStore} from './fan-store.mjs';

const require = createRequire(import.meta.url);
const {compute, PUBLIC_KINDS, PERF_KINDS} = require('../api/models.js');
const fanApi = require('../api/fans.js');
const profileApi = require('../api/profiles.js');
const newsApi = require('../api/news.js');
const pagesApi = require('../api/pages.js'), pagesLib = require('../api/_lib/pages.js');
const {publicInvite} = require('../api/_lib/fanleagues.js');
const authApi = require('../api/auth.js');
const betaApi = require('../api/beta.js');
const accounts = require('../api/_lib/accounts.js');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PASSWORD = 'smoke-test';
const ADMIN_PASSWORD = 'smoke-admin';

const data = mockData();
// Captures facultatives (SHOTS=dossier) pour les PR ; jamais committées.
const shots = process.env.SHOTS || '';
// Mode public simulé (équivalent de PUBLIC_ACCESS=1 côté Vercel), activé pour la seconde passe.
let publicMode = false;
// Espace fans en mémoire, « maintenant » figé 2 jours après la dernière journée validée ; un match à venir.
const fanStore = memoryStore(data);
// Envoi d'e-mails simulé : le dernier code par adresse.
const fanCodes = new Map(), fanMail = {daily: 90, async send(to, code) { fanCodes.set(to, code); }};

const fanNow = Date.parse(data.matches.filter(m => m.verified).at(-1).played_on + 'T12:00:00Z') + 2 * 86400000;
fanStore.tables.fixtures.push({id: 'fx-seed', season_code: '2026-2027', round_no: 25, home_team: 'JSK', away_team: 'EST', tipoff_at: new Date(fanNow + 3 * 86400000).toISOString()});
// Actualités fictives : une analyse publiée (français + arabe, pas d'anglais) liée à un match, un brouillon.
{
  const g = data.matches.filter(m => m.verified).at(-1);
  fanStore.tables.news_articles.push(
    {id: '00000000-0000-4000-8000-00000000a001', slug: 'analyse-fictive', status: 'published', kind: 'analyse', origin: 'synthese', title_fr: 'Analyse fictive : le tournant du match', title_ar: 'تحليل تجريبي: منعطف المباراة', summary_fr: 'Chapeau fictif de l’analyse.', body_fr: '## Le tournant\n\nTexte fictif de **test** pour la rubrique.\n\n- point un\n- point deux', body_ar: '## المنعطف\n\nنص تجريبي.', author: 'Rédaction test', season_code: g.season_code, round_no: g.round_no, match_id: g.id, team_codes: [g.home_team, g.away_team], player_keys: [], sources: ['https://exemple.org/source'], cover_rights_ok: false, published_at: '2026-12-02T10:00:00.000Z', updated_at: '2026-12-02T10:00:00.000Z', created_at: '2026-12-02T09:00:00.000Z'},
    {id: '00000000-0000-4000-8000-00000000a003', slug: 'actualite-six-clubs', status: 'published', kind: 'international', origin: 'redaction', title_fr: 'Actualité fictive concernant six clubs', summary_fr: 'Chapeau fictif.', body_fr: 'Texte fictif concernant plusieurs clubs pour le test.', author: 'Rédaction test', team_codes: [...new Set([...data.matches.flatMap(m => [m.home_team, m.away_team]), 'ZZA', 'ZZB', 'ZZC', 'ZZD', 'ZZE', 'ZZF'])].slice(0, 6), player_keys: [], sources: [], cover_rights_ok: false, published_at: '2026-12-01T10:00:00.000Z', updated_at: '2026-12-01T10:00:00.000Z', created_at: '2026-12-01T09:00:00.000Z'},
    {id: '00000000-0000-4000-8000-00000000a002', slug: 'brouillon-fictif', status: 'draft', kind: 'actualite', origin: 'redaction', title_fr: 'Brouillon fictif non publié', body_fr: 'Texte du brouillon fictif pour le test.', author: 'Rédaction test', team_codes: [], player_keys: [], sources: [], cover_rights_ok: false, published_at: null, updated_at: '2026-12-03T10:00:00.000Z', created_at: '2026-12-03T09:00:00.000Z'});
}
// Comptes fictifs de l'espace pro : une organisation « Essentiel » et un membre (Supabase Auth simulé).
const clubStore = memoryStore({matches: [], playerStats: [], teams: []});
const clubUser = {id: '00000000-0000-4000-8000-000000000001', email: 'coach@exemple.org'};
let clubPassword = 'mot-de-passe-test';
const clubTokens = new Map();
const clubDeps = {store: clubStore, auth: {
  async signIn(email, password) { if (email !== clubUser.email || password !== clubPassword) return null; const tk = 'jeton-' + Math.random().toString(36).slice(2) + 'x'.repeat(20); clubTokens.set(tk, clubUser); return {access_token: tk, refresh_token: 'renouvellement-test', expires_at: Math.floor(Date.now() / 1000) + 3600, user: clubUser}; },
  async refresh(r) { if (r !== 'renouvellement-test') return null; const tk = 'jeton-' + Math.random().toString(36).slice(2) + 'y'.repeat(20); clubTokens.set(tk, clubUser); return {access_token: tk, refresh_token: r, expires_at: Math.floor(Date.now() / 1000) + 3600, user: clubUser}; },
  async getUser(tk) { return clubTokens.get(tk) ?? null; },
  async updateOwnPassword(tk, p) { clubPassword = p; },
  async signOut(tk) { clubTokens.delete(tk); },
  async listUsers() { return [clubUser]; }, async createUser() { return null; }, async setPassword() {},
}};
clubStore.tables.organizations.push({id: '00000000-0000-4000-8000-0000000000aa', name: 'Club fictif', kind: 'club', team_code: 'JSK', plan: 'essentiel', seats: 3, starts_on: '2020-01-01', ends_on: null, active: true});
clubStore.tables.memberships.push({org_id: '00000000-0000-4000-8000-0000000000aa', user_id: clubUser.id, role: 'entraineur'});
// Filtres de l'accueil repliés dans <details> : on les ouvre avant de choisir.
async function pick(page, sel, v) {
  await page.$$eval('details.filters-fold', d => d.forEach(x => { x.open = true; }));
  return page.selectOption(sel, v);
}
// Connexion depuis l'espace public : menu « HoopSalla Pro » (grand écran) ou « Plus » (téléphone).
async function openLogin(page) {
  if (await page.isVisible('#bottom-nav')) { await page.click('#bottom-nav [data-nav="more"]'); await page.click('#more-sheet [data-pro-login]'); }
  else { await page.click('.nav-menu-btn[data-menu="pro"]'); await page.click('[data-nav-login]'); }
  return page.waitForSelector('#login:not([hidden])');
}
// Onglet par la navigation visible : en-tête sur grand écran, barre du bas puis « Plus » sur téléphone.
async function goTab(page, k) {
  // Stats : une seule entrée de menu, deux vues (leaders, tableau complet).
  if (k === 'stats') { await goTab(page, 'leader'); return page.click('[data-stat-view="stats"]'); }
  if (await page.isVisible(`#tabs [data-tab="${k}"]`)) return page.click(`#tabs [data-tab="${k}"]`);
  // Grand écran : Lexique, Méthode et outils pro sont dans les menus « Plus » et « Espace pro ».
  const menu = await page.$(`#tabs .nav-menu:has([data-tab="${k}"]) .nav-menu-btn`);
  if (menu && await menu.isVisible()) { await menu.click(); return page.click(`#tabs [data-tab="${k}"]`); }
  if (await page.isVisible(`#bottom-nav [data-nav="${k}"]`)) return page.click(`#bottom-nav [data-nav="${k}"]`);
  await page.click('#bottom-nav [data-nav="more"]');
  if (await page.$(`#more-sheet [data-more="${k}"]`)) return page.click(`#more-sheet [data-more="${k}"]`);
  // Outils pro d'un visiteur sur téléphone : absents du menu, atteints par un lien direct.
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.evaluate(x => { location.hash = 'tab=' + x; }, k); await page.waitForTimeout(100);
}
const types = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png'};
// Mêmes en-têtes de sécurité qu'en production (vercel.json) : un script ou une image bloqués font échouer le parcours.
// Seul ajout : l'adresse de la régie fictive, absente de la politique tant qu'aucune publicité n'est activée.
const security = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, '..', 'vercel.json'), 'utf8')).headers[0].headers.map(h => [h.key, h.value.replace("script-src 'self'", "script-src 'self' https://pagead2.googlesyndication.com")]));
const PAGE_ROUTES = JSON.parse(fs.readFileSync(path.join(root, '..', 'vercel.json'), 'utf8')).rewrites.filter(r => r.destination.startsWith('/api/pages')).map(r => [new RegExp('^' + r.source.replace(/\./g, '\\.').replace(':slug', '([^/]+)') + '$'), r.destination]);
const server = http.createServer(async (req, res) => {
  const adm = req.headers.authorization === 'Basic ' + Buffer.from('admin:' + ADMIN_PASSWORD).toString('base64');
  const pro = adm || req.headers.authorization === 'Basic ' + Buffer.from('basketball:' + PASSWORD).toString('base64');
  const pub = publicMode && !req.headers.authorization;
  const bearer = String(req.headers.authorization || '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  const club = bearer ? await accounts.verify(clubDeps, bearer) : null;
  const level = adm ? 'admin' : pro ? 'pro' : club ? 'club' : 'public';
  // Réglages publics fictifs : une régie configurée (les pubs ne doivent apparaître qu'en public).
  if (req.url.startsWith('/api/site')) {
    res.writeHead(200, {'content-type': 'application/json'});
    return res.end(JSON.stringify({ads: {client: 'ca-pub-1234567890123456', slots: {top: '1111111111', feed: '2222222222', standings: '3333333333'}}, contact: 'contact@exemple.org', analytics: false}));
  }
  // Bêta : inactive pendant le parcours (pas de BETA_CODE), avis stockés en mémoire.
  if (req.url.startsWith('/api/beta')) {
    let raw = ''; req.on('data', c => { raw += c; });
    return req.on('end', () => betaApi.handle({store: fanStore, salt: 'sel-smoke', env: {}, delay: 0,
      access: async () => (pro || pub || club ? {level} : {error: [401, 'Mot de passe incorrect']}), guard: async () => (adm ? null : [401, 'Mot de passe administrateur requis'])},
    {method: req.method, url: req.url, headers: req.headers, socket: req.socket, body: raw ? JSON.parse(raw) : undefined})
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); }));
  }
  if (req.url.startsWith('/api/auth')) {
    let raw = ''; req.on('data', c => { raw += c; });
    return req.on('end', () => authApi.handle(clubDeps, {method: req.method, headers: req.headers, socket: req.socket, body: raw ? JSON.parse(raw) : undefined})
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); }));
  }
  if (req.url.startsWith('/api/models')) {
    const q = new URL(req.url, 'http://local').searchParams;
    if (club && !club.perf && PERF_KINDS.has(q.get('kind'))) { res.writeHead(403, {'content-type': 'application/json'}); return res.end('{"error":"Inclus dans la formule Performance"}'); }
    if (!pro && !club && !(pub && PUBLIC_KINDS.has(q.get('kind')))) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"error":"Mot de passe incorrect"}'); }
    return compute(q.get('kind'), {season: q.get('season') || undefined, phase: q.get('phase') || undefined, home: q.get('home') || undefined, away: q.get('away') || undefined, min_minutes: q.get('min_minutes') || undefined, k: q.get('k') || undefined}, async () => data)
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); });
  }
  if (req.url.startsWith('/api/fans')) {
    if (!pro && !pub && !club) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"error":"Mot de passe incorrect"}'); }
    return fanApi.handle(fanStore, 'sel-smoke', req, level, fanNow, fanMail)
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); });
  }
  if (req.url.startsWith('/api/news')) {
    if (!pro && !pub && !club) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"error":"Mot de passe incorrect"}'); }
    let raw = ''; req.on('data', c => { raw += c; });
    return req.on('end', () => newsApi.handle(fanStore, {method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : undefined}, level)
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); }));
  }
  // Pages d'article : mêmes réécritures qu'en production.
  const rw = PAGE_ROUTES.map(([re, dest]) => { const m = re.exec(req.url.split(/[?#]/)[0]); return m && dest.replace(':slug', m[1]); }).find(Boolean);
  if (rw) {
    const q = Object.fromEntries(new URL(rw, 'http://local').searchParams);
    return pagesLib.handle(q, {load: pagesApi.load(fanStore), loadLeague: pagesApi.loadLeague(fanStore, async () => data), loadInvite: code => publicInvite(fanStore, code), ui: pagesApi.ui}).then(([status, type, body, location]) => { res.writeHead(status, {...security, 'content-type': type, ...(location ? {location} : {})}); res.end(body); })
      .catch(e => { res.writeHead(500); res.end(e.stack); });
  }
  if (req.url.startsWith('/api/profiles')) {
    if (!pro && !pub && !club) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"error":"Mot de passe incorrect"}'); }
    let raw = ''; req.on('data', c => { raw += c; });
    return req.on('end', () => profileApi.handle(fanStore, {method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : undefined}, level)
      .then(([status, out]) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(out)); }));
  }
  if (req.url.startsWith('/api/stats')) {
    if (bearer && !club) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"error":"Session expirée ou abonnement inactif"}'); }
    res.writeHead(pro || pub || club ? 200 : 401, {'content-type': 'application/json'});
    return res.end(pro || pub || club ? JSON.stringify({access: level, ...(club ? {account: {...club.org, role: club.role, perf: club.perf, email: club.email}} : {}), ...data}) : '{"error":"Mot de passe incorrect"}');
  }
  const file = path.join(root, req.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {...security, 'content-type': types[path.extname(file)] ?? 'application/octet-stream'});
    res.end(data);
  });
});

let chromium;
try { ({chromium} = await import('playwright')); } catch {
  // Repli : installation globale résolue par require (NODE_PATH).
  try { ({chromium} = (await import('node:module')).createRequire(import.meta.url)('playwright')); } catch {}
}
if (!chromium) {
  console.error('Le paquet "playwright" est requis : npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

await new Promise(r => server.listen(0, r));
const base = 'http://localhost:' + server.address().port + '/';
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const img = r => r.fulfill({status: 200, contentType: 'image/png', body: pixel});
const failures = [];
const fail = msg => { failures.push(msg); console.error('ÉCHEC', msg); };
const browser = await chromium.launch();
try {
  for (const viewport of [{width: 1400, height: 1000}, {width: 390, height: 844}]) {
    // Logos fictifs : JSK publié (droits vérifiés), EST non vérifié (doit rester masqué).
    fanStore.tables.team_profiles = [{team_code: 'JSK', logo_url: 'https://exemple.org/logo-ok.png', logo_credit: 'Test', logo_rights_ok: true, sources: ['https://exemple.org/']}, {team_code: 'EST', logo_url: 'https://exemple.org/logo-cache.png', logo_credit: 'Test', logo_rights_ok: false, sources: ['https://exemple.org/']}];
    const page = await browser.newPage({viewport});
    // Images fictives des fiches (exemple.org) servies localement : aucun accès réseau.
    await page.route('https://exemple.org/**', img);
    // Espace pro : aucune requête vers la régie publicitaire.
    await page.route('https://pagead2.googlesyndication.com/**', r => { fail(`${viewport.width}px · pro : script publicitaire demandé`); return r.fulfill({status: 200, body: ''}); });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Le 401 du test « mauvais mot de passe » est attendu.
    page.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    await page.goto(base);
    // Accès public fermé (401) : état privé explicite, aucun outil de navigation affiché.
    await page.waitForSelector('#private-note:not([hidden])', {timeout: 5000}).catch(() => fail(`${viewport.width}px · état privé : message absent`));
    if (await page.isVisible('#bottom-nav') || await page.isVisible('#tabs')) fail(`${viewport.width}px · état privé : navigation visible`);
    await page.fill('#password', 'faux');
    await page.click('#login-form button');
    await page.waitForFunction(() => document.querySelector('#login-error').textContent.includes('incorrect'));
    await page.fill('#password', PASSWORD);
    await page.click('#login-form button');
    await page.waitForSelector('#dashboard:not([hidden])');
    // Accueil supporters (lot 3) : bandeau + « À la une » d'abord, filtres repliés.
    if (await page.isVisible('#private-note')) fail(`${viewport.width}px · état privé resté affiché après connexion`);
    if (!(await page.$('.home-strip .hs-card'))) fail(`${viewport.width}px · accueil : bandeau de la journée absent`);
    if (!(await page.$('.featured .ft-acts button, .featured .ft-acts a'))) fail(`${viewport.width}px · accueil : « À la une » sans action`);
    if (await page.$eval('details.filters-fold', d => d.open).catch(() => true)) fail(`${viewport.width}px · accueil : filtres non repliés`);
    // Lot 2 (#65) : « Voter MVP » / « Voir le MVP des fans » mène à la carte du match dans l'Espace fans.
    // Dernière journée non validée (données fictives) : pas de vote ; la précédente l'est.
    const vr = await page.$$eval('#f-round option', o => o.map(x => Number(x.value)).filter(Boolean).sort((a, b) => b - a));
    if (await page.$('.featured [data-goto-mvp]')) fail(`${viewport.width}px · Voter MVP proposé sur une feuille non validée`);
    // Journées à venir (calendrier seul) et non validées d'abord : on descend jusqu'à une journée validée.
    let mvpBtn = null;
    for (const r of vr.slice(0, 4)) {
      await pick(page, '#f-round', String(r));
      mvpBtn = await page.waitForSelector('.featured [data-goto-mvp]', {timeout: 1500}).catch(() => null);
      if (mvpBtn) break;
    }
    if (mvpBtn) {
      const id = await mvpBtn.getAttribute('data-goto-mvp');
      await mvpBtn.click();
      await page.waitForSelector(`#mvp-${id}`, {timeout: 5000}).catch(() => fail(`${viewport.width}px · Voter MVP : carte du match absente`));
      if (!(await page.waitForFunction(i => document.getElementById('mvp-' + i)?.contains(document.activeElement), id, {timeout: 4000}).catch(() => null))) fail(`${viewport.width}px · Voter MVP : focus hors de la carte du match`);
      await goTab(page, 'home');
      await page.waitForSelector('.home-strip');
    } else fail(`${viewport.width}px · accueil : match validé à la une sans lien de vote`);
    await pick(page, '#f-round', '');
    await page.$$eval('details.filters-fold', d => d.forEach(x => { x.open = false; }));
    if (viewport.width === 390) {
      const box = await page.$eval('.home-strip .hs-card', c => { const r = c.getBoundingClientRect(); return r.bottom + scrollY; });
      const nav = await page.$eval('#bottom-nav', n => n.getBoundingClientRect().height);
      if (box > 844 - nav) fail(`${viewport.width}px · accueil : première carte sous la ligne de flottaison (${Math.round(box)}px)`);
      if (!(await page.isVisible('#bottom-nav')) || await page.isVisible('#tabs')) fail(`${viewport.width}px · navigation du bas absente`);
      if (!(await page.$('#bottom-nav [data-nav="home"].on'))) fail(`${viewport.width}px · navigation du bas : onglet actif absent`);
      await page.click('#bottom-nav [data-nav="more"]');
      if (!(await page.isVisible('#more-sheet [data-more="team"]'))) fail(`${viewport.width}px · « Plus » : feuille non ouverte`);
      // Retour du téléphone : ferme la fenêtre et laisse la page en place ; un onglet choisi ensuite garde un retour simple.
      const before = await page.evaluate(() => location.hash);
      await page.goBack(); await page.waitForTimeout(150);
      if (await page.isVisible('#more-sheet') || await page.evaluate(() => location.hash) !== before) fail(`${viewport.width}px · « Plus » : retour ne ferme pas la fenêtre sur place`);
      await goTab(page, 'team'); await page.goBack(); await page.waitForTimeout(150);
      if (await page.evaluate(() => location.hash) !== before || await page.isVisible('#more-sheet')) fail(`${viewport.width}px · « Plus » : retour depuis un onglet du menu inattendu`);
      if (!(await page.isVisible('#bottom-nav [data-nav="fans"]'))) fail(`${viewport.width}px · navigation du bas : Fans absent`);
      await page.click('#bottom-nav [data-nav="more"]');
      await page.keyboard.press('Escape');
      if (await page.isVisible('#more-sheet')) fail(`${viewport.width}px · « Plus » : Échap ne ferme pas`);
      if (!(await page.evaluate(() => document.activeElement?.dataset?.nav === 'more'))) fail(`${viewport.width}px · « Plus » : focus non restauré`);
      // Lot 7 (#65) : focus gardé dans les fenêtres, arrière-plan inerte, puis rendu au déclencheur.
      for (const [open, sheet, back] of [['#bottom-nav [data-nav="more"]', '#more-sheet', '[data-nav="more"]'], ['#search-btn', '#search-sheet', '#search-btn']]) {
        await page.click(open);
        for (let i = 0; i < 25; i++) await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab');
        if (!(await page.evaluate(sel => document.querySelector(sel).contains(document.activeElement), sheet))) fail(`${viewport.width}px · ${sheet} : le focus sort de la fenêtre`);
        if (!(await page.evaluate(() => document.querySelector('main').inert))) fail(`${viewport.width}px · ${sheet} : arrière-plan non inerte`);
        await page.keyboard.press('Escape');
        if (await page.evaluate(() => document.querySelector('main').inert)) fail(`${viewport.width}px · ${sheet} : arrière-plan resté inerte`);
        if (!(await page.evaluate(sel => document.activeElement?.matches(sel), back))) fail(`${viewport.width}px · ${sheet} : focus non rendu au bouton`);
      }
    } else if (await page.isVisible('#bottom-nav')) fail(`${viewport.width}px · navigation du bas visible sur grand écran`);
    if (shots) {
      await page.screenshot({path: `${shots}/accueil-${viewport.width}.png`});
      await page.screenshot({path: `${shots}/accueil-${viewport.width}-complet.png`, fullPage: true});
      await page.click('[data-lang="ar"]'); await page.waitForTimeout(150);
      await page.screenshot({path: `${shots}/accueil-${viewport.width}-ar.png`});
      await page.screenshot({path: `${shots}/accueil-${viewport.width}-ar-complet.png`, fullPage: true});
      await page.click('[data-lang="fr"]');
    }
    // Journée archivée : le classement affiché est celui d'aujourd'hui, et le titre le dit.
    const rounds = await page.$$eval('#f-round option', o => o.map(x => x.value).filter(Boolean)).catch(() => []);
    if (rounds.length > 1) {
      await pick(page, '#f-round', String(Math.min(...rounds.map(Number))));
      if (!/Classement actuel/.test(await page.textContent('#content'))) fail(`${viewport.width}px · accueil : « Classement actuel » absent sur une journée archivée`);
      await pick(page, '#f-round', '');
    }
    const tabs = await page.$$eval('#tabs [data-tab]', b => b.map(x => x.dataset.tab)).then(x => [...x, 'stats']);
    // Administration séparée : aucun lien d'administration dans l'espace pro (mot de passe pro).
    if (await page.$('#tabs .validation-link')) fail(`${viewport.width}px · espace pro : liens d'administration dans le menu`);
    if (await page.isVisible('.admin-link')) fail(`${viewport.width}px · espace pro : lien Administration visible avec le mot de passe pro`);
    for (const tab of tabs) {
      await goTab(page, tab);
      await page.waitForTimeout(120);
      const text = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(text)) fail(`${viewport.width}px · ${tab} : valeur invalide affichée`);
      if (text.trim().length < 40) fail(`${viewport.width}px · ${tab} : contenu vide`);
      // Parcourt les premières options de chaque filtre.
      for (const id of await page.$$eval('#filters select', s => s.map(x => x.id))) {
        const values = await page.$$eval(`#${id} option`, o => o.filter(x => !x.disabled).map(x => x.value)).catch(() => []);
        for (const v of values.slice(0, 3)) { if (await page.$(`#${id}`)) { await pick(page, `#${id}`, v); } }
      }
      const t2 = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(t2)) fail(`${viewport.width}px · ${tab} (après filtres) : valeur invalide affichée`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fail(`${viewport.width}px · ${tab} : débordement horizontal de ${overflow}px`);
    }
    // Habillage visuel : en-tête héros (équipe, joueur), blason du match, médailles des leaders.
    for (const [tabName, sel] of [['team', '.hero-card .crest'], ['player', '.hero-card .crest'], ['game', '.sb-card .crest'], ['leader', '.rank .medal'], ['standings', 'table.standings .medal']]) {
      await goTab(page, tabName);
      if (!(await page.$(sel))) fail(`${viewport.width}px · ${tabName} : habillage visuel absent (${sel})`);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (ov > 1) fail(`${viewport.width}px · ${tabName} : débordement horizontal de ${ov}px`);
    }
    // Leaders : trois catégories d'abord, les neuf sur demande. Lexique : index des catégories.
    await goTab(page, 'leader');
    const nCat = async () => page.$$eval('#content .grid > .panel', x => x.length);
    if ((await nCat()) !== 3) fail(`${viewport.width}px · leaders : 3 catégories attendues par défaut`);
    await page.click('[data-lfull="1"]');
    if ((await nCat()) < 9) fail(`${viewport.width}px · leaders : Toutes les catégories inopérant`);
    await page.click('[data-lfull=""]');
    // Sans choix du visiteur, les leaders couvrent tout le championnat, pas un seul club.
    if ((await page.$eval('#f-sclub', e => e.value)) !== 'all') fail(`${viewport.width}px · leaders : un club est présélectionné`);
    await pick(page, '#f-mode', 'player'); await pick(page, '#f-min', '1');
    if ((await page.$$eval('#content .grid .rank .crest', x => new Set(x.map(e => e.outerHTML)).size)) < 2) fail(`${viewport.width}px · leaders : un seul club affiché par défaut`);
    await pick(page, '#f-min', '3'); await pick(page, '#f-mode', 'team');
    await goTab(page, 'glossary');
    if (await page.$('#filters select')) fail(`${viewport.width}px · lexique : filtres sans effet affichés`);
    if (!(await page.$('.gl-index [data-gl-jump]'))) fail(`${viewport.width}px · lexique : index des catégories absent`);
    await page.click('.gl-index [data-gl-jump]:last-child');
    if (!(await page.evaluate(() => document.activeElement?.classList.contains('gl-section')))) fail(`${viewport.width}px · lexique : saut de catégorie inopérant`);
    // Tableau des scores façon NBA : bandeau des journées, cartes, masquer les scores, fiche puis retour.
    await goTab(page, 'game');
    if ((await page.$$('.round-strip button')).length < 2) fail(`${viewport.width}px · matchs : bandeau des journées absent`);
    await page.click('.round-strip button:first-child');
    if (!(await page.$eval('.round-strip button:first-child', b => b.classList.contains('on')))) fail(`${viewport.width}px · matchs : changement de journée inopérant`);
    if (!(await page.$('.sb-card .sb-leaders li'))) fail(`${viewport.width}px · matchs : meilleurs marqueurs absents des cartes`);
    await page.click('[data-hide-scores]');
    if (!(await page.$$eval('.sb-team strong', xs => xs.every(x => x.textContent === '•••' || x.textContent === '')))) fail(`${viewport.width}px · matchs : scores non masqués`);
    await page.click('[data-hide-scores]');
    await page.click('.sb-card [data-game]');
    if (!(await page.$('.match-hero .crest'))) fail(`${viewport.width}px · matchs : fiche du match non ouverte`);
    // Fiche match en quatre vues (lot 4) : onglets, Leaders RO avec filtre, fiche rapide puis retour au même filtre.
    for (const v of ['sheet', 'analysis', 'leaders', 'summary']) {
      await page.click(`[data-gview="${v}"]`);
      if (!(await page.$(`[data-gview="${v}"].on`))) fail(`${viewport.width}px · fiche match : vue ${v} non activée`);
      const tx = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(tx)) fail(`${viewport.width}px · fiche match ${v} : valeur invalide`);
      const ovv = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ovv > 1) fail(`${viewport.width}px · fiche match ${v} : débordement de ${ovv}px`);
      if (shots && viewport.width === 390 && v !== 'summary') await page.screenshot({path: `${shots}/match-${v}-390.png`, fullPage: true});
    }
    await page.click('[data-gview="leaders"]'); await page.click('[data-lcat="oreb"]');
    const homeCode = await page.$eval('[data-lteam]:nth-child(2)', b => b.dataset.lteam); await page.click(`[data-lteam="${homeCode}"]`);
    if (!(await page.evaluate(() => location.hash.includes('lcat=oreb')))) fail(`${viewport.width}px · leaders : catégorie absente du lien`);
    const qpId = await page.$eval('.ld-top [data-qp], .ld-list [data-qp]', b => b.dataset.qp).catch(() => null);
    if (!qpId) fail(`${viewport.width}px · leaders RO : aucun joueur cliquable`);
    else {
      await page.click(`.ld-top [data-qp="${qpId}"], .ld-list [data-qp="${qpId}"]`);
      await page.waitForSelector('.qp-sheet', {timeout: 3000}).catch(() => fail(`${viewport.width}px · fiche rapide non ouverte`));
      if (!(await page.$('.qp-sheet .qp-score'))) fail(`${viewport.width}px · fiche rapide : score absent`);
      if (shots && viewport.width === 390) await page.screenshot({path: `${shots}/match-fiche-rapide-390.png`});
      await page.keyboard.press('Escape');
      if (await page.$('.qp-sheet')) fail(`${viewport.width}px · fiche rapide : Échap ne ferme pas`);
      if (!(await page.evaluate(id => document.activeElement?.dataset?.qp === id, qpId))) fail(`${viewport.width}px · fiche rapide : focus non restauré`);
      if (!(await page.$('[data-lcat="oreb"].on'))) fail(`${viewport.width}px · fiche rapide : catégorie perdue au retour`);
    }
    // Les équipes changent de côté en arabe. Les scores par période doivent suivre le score final.
    const periods = () => page.$$eval('.mh-periods span', els => els.map(el => el.lastChild.textContent.trim()));
    const frPeriods = await periods();
    await page.click('[data-lang="ar"]'); await page.click('[data-gview="summary"]');
    const arPeriods = await periods();
    if (!frPeriods.length || arPeriods.join('|') !== frPeriods.map(pair => pair.split('–').reverse().join('–')).join('|'))
      fail(`${viewport.width}px · ordre des scores par quart en arabe`);
    if (shots && viewport.width === 390) {
      await page.screenshot({path: `${shots}/match-resume-390-ar.png`, fullPage: true});
      await page.click('[data-gview="leaders"]'); await page.screenshot({path: `${shots}/match-leaders-390-ar.png`, fullPage: true});
    }
    await page.click('[data-lang="fr"]');
    if (shots && viewport.width === 1400) { await page.click('[data-gview="leaders"]'); await page.screenshot({path: `${shots}/match-leaders-1400.png`, fullPage: true}); }
    await page.click('[data-gview="summary"]');
    await page.click('[data-board]');
    if (!(await page.$('.sb-card'))) fail(`${viewport.width}px · matchs : retour au tableau inopérant`);
    // Lot 2 (#56) : affiche à venir → « Pronostiquer » → formulaire visé ; retour et avance du navigateur ; lien collé.
    await page.evaluate(() => { location.hash = '#tab=game&phase=all&gameView=board&gameRound=25'; });
    await page.waitForSelector('.sb-card.upcoming [data-goto-fans]', {timeout: 5000}).catch(() => fail(`${viewport.width}px · matchs : affiche à venir absente (J25)`));
    if (await page.$('.sb-card.upcoming [data-goto-fans]')) {
      await page.click('.sb-card.upcoming [data-goto-fans]');
      await page.waitForFunction(() => document.activeElement?.closest?.('#fx-fx-seed'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · pronostic : le formulaire visé n'a pas le focus`));
      if (!(await page.evaluate(() => location.hash.includes('fixture=fx-seed')))) fail(`${viewport.width}px · pronostic : affiche absente du lien`);
      await page.goBack();
      await page.waitForSelector('.sb-card.upcoming', {timeout: 5000}).catch(() => fail(`${viewport.width}px · historique : retour au tableau des scores inopérant`));
      await page.goForward();
      await page.waitForSelector('#fx-fx-seed', {timeout: 5000}).catch(() => fail(`${viewport.width}px · historique : avance vers l'espace fans inopérante`));
      await goTab(page, 'game');
    }
    { const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 1) fail(`${viewport.width}px · matchs : débordement horizontal de ${ov}px`); }
    // Logo devant le code dans le classement.
    await goTab(page, 'standings');
    // Classement (lot 5) : liste dépliable sur téléphone, bascule Domicile recalculée, retour au général.
    if (viewport.width === 390) {
      if (!(await page.isVisible('.st-list')) || await page.isVisible('.st-table')) fail(`${viewport.width}px · classement : liste mobile absente`);
      await page.click('.st-list li:first-child summary');
      if (!(await page.isVisible('.st-list li:first-child .st-more'))) fail(`${viewport.width}px · classement : détail non déplié`);
      if (shots) await page.screenshot({path: `${shots}/classement-390.png`, fullPage: true});
    } else if (await page.isVisible('.st-list')) fail(`${viewport.width}px · classement : liste mobile visible sur grand écran`);
    const gpAll = await page.$$eval('.st-list summary', xs => xs.reduce((s, x) => s + Number(x.querySelector('.st-n').textContent.replace(/\D/g, '')), 0));
    await page.click('[data-split="home"]');
    const gpHome = await page.$$eval('.st-list summary', xs => xs.reduce((s, x) => s + Number(x.querySelector('.st-n').textContent.replace(/\D/g, '')), 0));
    if (!(gpHome > 0 && gpHome < gpAll)) fail(`${viewport.width}px · classement domicile non recalculé (${gpHome} / ${gpAll})`);
    if (!(await page.evaluate(() => location.hash.includes('split=home')))) fail(`${viewport.width}px · classement : bascule absente du lien`);
    await page.click('[data-split="all"]');
    if (!(await page.$('table.standings img.team-logo[src*="logo-ok"]'))) fail(`${viewport.width}px · classement : logo JSK absent`);
    if (await page.$('img[src*="logo-cache"]')) fail(`${viewport.width}px · classement : logo non vérifié affiché`);
    // Fiche du club : logo sans légende de crédit (choix de l'utilisateur).
    await goTab(page, 'team');
    await page.waitForSelector('.profile-panel', {timeout: 5000}).catch(() => {});
    if (await page.$('.profile-panel figcaption')) fail(`${viewport.width}px · fiche club : crédit du logo affiché`);
    // Page club (lot 5) : sections, suivi local, rang avec voisins.
    if (!(await page.$('.club-tabs [data-csec="overview"].on'))) fail(`${viewport.width}px · club : section Vue d’ensemble non active`);
    if (!(await page.$('.follow-box [data-follow]'))) fail(`${viewport.width}px · club : bouton Suivre absent`);
    await page.click('.follow-box [data-follow]');
    if (!(await page.evaluate(() => localStorage.getItem('btn-fav-team')))) fail(`${viewport.width}px · club : favori non enregistré`);
    if (!(await page.$('.follow-box [data-follow][aria-pressed="true"]'))) fail(`${viewport.width}px · club : état suivi absent`);
    if (shots) await page.screenshot({path: `${shots}/club-${viewport.width}.png`, fullPage: true});
    await page.click('.follow-box [data-follow]');
    if (await page.evaluate(() => localStorage.getItem('btn-fav-team'))) fail(`${viewport.width}px · club : retrait du favori inopérant`);
    await page.click('.club-tabs [data-csec="records"]');
    const otherClub = await page.$eval('.club-strip [data-club]:not(.on)', b => b.dataset.club);
    await page.click(`.club-strip [data-club="${otherClub}"]`);
    if (!(await page.$('.club-tabs [data-csec="records"].on'))) fail(`${viewport.width}px · club : section perdue au changement d’équipe`);
    if (!(await page.evaluate(() => location.hash.includes('csec=records')))) fail(`${viewport.width}px · club : section absente du lien`);
    // Temps fort de la journée sur l'accueil, puis centre des statistiques.
    await goTab(page, 'home');
    // Dernière journée sans feuille validée : pas de temps fort ; on remonte à une journée validée.
    for (const r of await page.$$eval('#f-round option', o => o.map(x => x.value).filter(Boolean))) {
      if (await page.$('.highlight')) break;
      await pick(page, '#f-round', r);
    }
    if (!(await page.$('.highlight .hl-eval strong'))) fail(`${viewport.width}px · accueil : temps fort absent`);
    else {
      if (!/évaluation FIBA/i.test(await page.textContent('.highlight'))) fail(`${viewport.width}px · temps fort : mesure non nommée`);
      if (shots) await page.screenshot({path: `${shots}/temps-fort-${viewport.width}.png`, fullPage: true});
    }
    await pick(page, '#f-round', '');
    await goTab(page, 'stats');
    await page.click('.stat-fold > summary');
    if ((await page.$$('.stat-center .stat-card')).length !== 3) fail(`${viewport.width}px · stats : 3 cartes attendues`);
    const sk = await page.$eval('.stat-card:nth-child(2) [data-stat-sort]', b => b.dataset.statSort);
    const cardTop = await page.$eval('.stat-card:nth-child(2) li.lead b bdi', b => b.textContent);
    await page.click('.stat-card:nth-child(2) [data-stat-sort]');
    if (!(await page.$(`.stats-table button.sort.on[data-sort="${sk}"]`))) fail(`${viewport.width}px · stats : « Voir le classement » ne trie pas sur ${sk}`);
    const tableTop = await page.$eval('.stats-table tbody tr:first-child td.sorted', td => td.textContent);
    if (tableTop !== cardTop) fail(`${viewport.width}px · stats : carte (${cardTop}) et tableau (${tableTop}) divergent`);
    await page.click('[data-scat="all"]');
    if ((await page.$$('.stat-center .stat-card')).length <= 3) fail(`${viewport.width}px · stats : « Toutes les catégories » inopérant`);
    if (shots) await page.screenshot({path: `${shots}/stats-centre-${viewport.width}.png`});
    await page.click('[data-scat=""]');
    // Recherche globale (lot 5/6) : sigle → club, puis nom → joueur.
    await page.click('#search-btn');
    if (!(await page.isVisible('#search-sheet'))) fail(`${viewport.width}px · recherche : fenêtre non ouverte`);
    await page.fill('#search-input', 'est');
    await page.waitForSelector('#search-results [data-sr-type="club"][data-sr-key="EST"]', {timeout: 3000}).catch(() => fail(`${viewport.width}px · recherche : club EST introuvable par sigle`));
    await page.keyboard.press('Escape');
    if (await page.isVisible('#search-sheet')) fail(`${viewport.width}px · recherche : Échap ne ferme pas`);
    if (!(await page.evaluate(() => document.activeElement?.id === 'search-btn'))) fail(`${viewport.width}px · recherche : focus non restauré`);
    await page.click('#search-btn'); await page.fill('#search-input', 'joueur');
    await page.waitForSelector('#search-results [data-sr-type="player"]', {timeout: 3000}).catch(() => fail(`${viewport.width}px · recherche : aucun joueur`));
    await page.click('#search-results [data-sr-type="player"]');
    if (!(await page.evaluate(() => location.hash.includes('tab=player')))) fail(`${viewport.width}px · recherche : le joueur ne s’ouvre pas`);
    // Page joueur : dernières apparitions cliquables, suivi local, comparateur partageable.
    if (!(await page.$('.ap-list .ap-open[data-game]'))) fail(`${viewport.width}px · joueur : dernières apparitions absentes`);
    const followBtn = await page.$('[data-follow-player]');
    if (followBtn) {
      await followBtn.click();
      if (!(await page.$('[data-follow-player][aria-pressed="true"]'))) fail(`${viewport.width}px · joueur : suivi non enregistré`);
      await goTab(page, 'home');
      if (!(await page.$('.favs .fav-name'))) fail(`${viewport.width}px · accueil : joueur suivi absent`);
      await page.click('.favs .fav-name');
      await page.click('[data-follow-player]');
      if (await page.evaluate(() => JSON.parse(localStorage.getItem('btn-fav-players') || '[]').length)) fail(`${viewport.width}px · joueur : retrait du suivi inopérant`);
    } else fail(`${viewport.width}px · joueur : bouton Suivre absent`);
    // Sous-navigation joueur : Résumé par défaut, Comparer ouvre le choix de l'adversaire.
    if (!(await page.$('.player-tabs [data-psec="summary"].on'))) fail(`${viewport.width}px · joueur : section Résumé non active`);
    if (await page.$('#f-opponent')) fail(`${viewport.width}px · joueur : filtre Comparer affiché hors section Comparer`);
    await page.click('.player-tabs [data-psec="games"]');
    if (!(await page.$('.player-tabs [data-psec="games"].on')) || !(await page.textContent('#content')).includes('Splits')) fail(`${viewport.width}px · joueur : section Matchs vide`);
    await page.click('.player-tabs [data-psec="compare"]');
    const opp = await page.$$eval('#f-opponent option', o => o.map(x => x.value).filter(Boolean)[0]).catch(() => null);
    if (opp) {
      const me = await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('player'));
      await pick(page, '#f-opponent', opp);
      await page.click('[data-cmp="swap"]');
      const q = await page.evaluate(() => Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
      if (q.player !== opp || q.opponent !== me) fail(`${viewport.width}px · comparateur : Inverser inopérant`);
      if (shots) await page.screenshot({path: `${shots}/joueur-${viewport.width}.png`, fullPage: true});
      await page.click('[data-cmp="reset"]');
      if (await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('opponent'))) fail(`${viewport.width}px · comparateur : Réinitialiser inopérant`);
    }
    // Le panneau ACP/clusters (section Statistiques) est servi par /api/models et ne doit pas tomber en erreur.
    await goTab(page, 'team');
    await page.click('.club-tabs [data-csec="stats"]');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('Profils de jeu') && !t.includes('Calcul en cours'); }, null, {timeout: 10000}).catch(() => fail(`${viewport.width}px · ACP : calcul jamais terminé`));
    const dnaText = await page.textContent('#content');
    if (dnaText.includes('n’a pas abouti')) fail(`${viewport.width}px · ACP : erreur de l'endpoint`);
    if (!/Clusters de matchs|Données insuffisantes/.test(dnaText)) fail(`${viewport.width}px · ACP : résultat absent`);
    // Profils joueurs (ACP/clusters) : même contrat, puis k imposé via le filtre.
    await goTab(page, 'player');
    await page.click('.player-tabs [data-psec="trends"]');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('Profils joueurs') && !t.includes('Calcul en cours'); }, null, {timeout: 10000}).catch(() => fail(`${viewport.width}px · ACP joueurs : calcul jamais terminé`));
    const pText = await page.textContent('#content');
    if (pText.includes('n’a pas abouti')) fail(`${viewport.width}px · ACP joueurs : erreur de l'endpoint`);
    if (!/Clusters de joueurs|Données insuffisantes/.test(pText)) fail(`${viewport.width}px · ACP joueurs : résultat absent`);
    if (/NaN|undefined|Infinity/.test(pText)) fail(`${viewport.width}px · ACP joueurs : valeur invalide`);
    await pick(page, '#f-pdnaK', '4');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('k = 4') && !t.includes('Calcul en cours'); }, null, {timeout: 10000}).catch(() => fail(`${viewport.width}px · ACP joueurs : k imposé non appliqué`));
    await pick(page, '#f-pdnaK', '');
    // Probabilité avant match : validation (Coaching) et duel (Scouting) servis par /api/models.
    for (const [tabName, needle] of [['coach', 'validation'], ['scout', 'hypothèse']]) {
      await goTab(page, tabName);
      await page.waitForFunction(() => !document.querySelector('#content').textContent.includes('Calcul en cours'), null, {timeout: 10000}).catch(() => fail(`${viewport.width}px · ${tabName} : prédiction jamais calculée`));
      const t = await page.textContent('#content');
      if (!t.includes('Probabilité avant match · ' + needle)) fail(`${viewport.width}px · ${tabName} : panneau de probabilité absent`);
      if (t.includes('n’a pas abouti')) fail(`${viewport.width}px · ${tabName} : erreur de l'endpoint de prédiction`);
      if (/NaN|undefined|Infinity/.test(t)) fail(`${viewport.width}px · ${tabName} : valeur invalide dans la prédiction`);
    }
    // Facteurs de victoire (Coaching) : modèle servi par /api/models, leviers de l'équipe choisie.
    await goTab(page, 'coach');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('Facteurs de victoire') && !t.includes('Calcul en cours'); }, null, {timeout: 15000}).catch(() => fail(`${viewport.width}px · facteurs de victoire : calcul jamais terminé`));
    const wfText = await page.textContent('#content');
    if (wfText.includes('n’a pas abouti')) fail(`${viewport.width}px · facteurs de victoire : erreur de l'endpoint`);
    if (!/Ton plus gros levier|Données insuffisantes/.test(wfText)) fail(`${viewport.width}px · facteurs de victoire : résultat absent`);
    if (/NaN|undefined|Infinity/.test(wfText)) fail(`${viewport.width}px · facteurs de victoire : valeur invalide`);
    // Espace fans : vote MVP, équipe type (5 joueurs), pronostic, puis ajout d'un match au calendrier (pro).
    await goTab(page, 'fans');
    await pick(page, '#f-fanRound', {index: 0}).catch(() => fail(`${viewport.width}px · fans : filtre Journée absent`));
    await page.waitForSelector('form[data-fan-form="mvp"]', {state: 'attached', timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : formulaire MVP absent`));
    if (await page.$('form[data-fan-form="mvp"]')) {
      // Un geste suffit : toucher un joueur enregistre le vote.
      await page.click('.fan-nav [data-fan-view="mvp"]');
      await page.click('.fan-mvp-card:not([hidden]) form[data-fan-form="mvp"] .fan-cand');
      await page.waitForFunction(() => document.querySelector('.fan-note.ok')?.textContent.includes('Vote enregistré'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : vote MVP non enregistré`));
      // « Ton vote » arrive après le rechargement des votes de l'appareil (requête distincte) : on l'attend.
      await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Ton vote'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : vote MVP non affiché`));
      await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Premier vote'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : badges absents`));
    }
    await page.click('.fan-nav [data-fan-view="team"]');
    if (await page.$$eval('.fans > .fan-panel', xs => xs.filter(x => !x.hidden && x.id !== 'fan-admin').length) !== 1) fail(`${viewport.width}px · fans : une seule vue doit être visible`);
    for (let i = 0; i < 6; i++) { const b = (await page.$$('[data-fan-pick]'))[i]; if (b && !(await b.isDisabled())) await b.check({force: true}).catch(() => {}); }
    if ((await page.textContent('#fan-counter').catch(() => '')) !== '5 / 5') fail(`${viewport.width}px · fans : plus de 5 joueurs sélectionnables`);
    await page.click('#fan-team-submit').catch(() => fail(`${viewport.width}px · fans : bouton équipe type absent`));
    await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Équipe type enregistrée'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : équipe type non enregistrée`));
    // Partage du 5 : une image est bien produite (téléchargée quand le navigateur ne sait pas partager un fichier).
    {
      const [img] = await Promise.all([page.waitForEvent('download', {timeout: 10000}).catch(() => null), page.click('[data-fan-share="five"]').catch(() => {})]);
      if (img?.suggestedFilename() !== 'hoopsalla-five.png') fail(`${viewport.width}px · fans : image « Mon 5 » non produite`);
    }
    await page.click('.fan-nav [data-fan-view="pred"]');
    await page.click('form[data-fan-form="predict"] .fan-winner label:first-of-type > span').catch(() => fail(`${viewport.width}px · fans : pronostic absent`));
    await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Pronostic enregistré'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : pronostic non enregistré`));
    await page.click('form[data-fan-form="predict"] .fan-chips label:nth-child(2) span').catch(() => fail(`${viewport.width}px · fans : écarts absents`));
    await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Changement enregistré'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : écart non enregistré`));
    // Le dernier choix (équipe et écart) est bien celui gardé par le serveur.
    if (!fanStore.tables.fan_predictions.some(x => x.winner === 'home' && x.margin === 3)) fail(`${viewport.width}px · fans : pronostic (vainqueur et écart) absent du stockage`);
    await page.click('form[data-fan-form="predict"] ~ .fan-more summary').catch(() => fail(`${viewport.width}px · fans : duel en chiffres absent`));
    await page.waitForSelector('.fan-duel', {timeout: 3000}).catch(() => fail(`${viewport.width}px · fans : duel en chiffres non déplié`));
    // Mini-ligue : création avec pseudo, puis un ami la rejoint par le lien sur un autre appareil.
    {
      const w = viewport.width, name = 'Ligue fictive ' + w, see = (p, text) => p.waitForFunction(x => document.querySelector('#fan-league')?.textContent.includes(x), text, {timeout: 5000}).catch(() => fail(`${w}px · ligues : « ${text} » absent`));
      await page.click('.fan-nav [data-fan-view="league"]');
      await page.waitForSelector('#lg-name', {timeout: 5000}).catch(() => fail(`${w}px · ligues : formulaire absent`));
      await page.fill('#lg-name', name);
      if (await page.isVisible('#lg-nick')) await page.fill('#lg-nick', 'Capitaine ' + w);
      await page.click('[data-lg-form="create"] button[type=submit]');
      await see(page, 'Ligue créée');
      const code = await page.textContent('.lg-code').catch(() => '');
      const ctx = await browser.newContext({viewport}), friend = await ctx.newPage();
      friend.on('pageerror', e => errors.push('ligues, ami : ' + e.message));
      publicMode = true;
      await friend.goto(base + 'ligue/' + code);
      await friend.waitForSelector('[data-lg-form="join"]', {timeout: 15000}).catch(() => fail(`${w}px · ligues : invitation absente`));
      await see(friend, name);
      if (shots) await friend.screenshot({path: path.join(shots, `ligue-invitation-${w}.png`)});
      await friend.fill('#lg-nick', 'Invité ' + w); await friend.click('[data-lg-form="join"] button[type=submit]');
      await see(friend, 'Bienvenue dans la ligue'); await see(friend, 'Capitaine ' + w);
      if (/ligue=/.test(friend.url())) fail(`${w}px · ligues : invitation encore dans l'adresse`);
      const wide = await friend.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 1) fail(`${w}px · ligues : débordement horizontal de ${wide}px`);
      await friend.click('[data-lg-manage] summary'); await friend.click('[data-ask="leave"]'); await friend.click('[data-lg="leave"]');
      await see(friend, 'Tu as quitté la ligue');
      publicMode = false; await ctx.close();
      if (fanStore.tables.fan_league_members.filter(m => m.code === code).length !== 1) fail(`${w}px · ligues : départ non enregistré`);
    }
    // Profil : pseudo refusé puis accepté, avatar et club gardés après rechargement des votes.
    await page.click('.fan-nav [data-fan-view="me"]');
    await page.click('[data-fan-edit="1"]').catch(() => fail(`${viewport.width}px · fans : bouton de modification du profil absent`));
    await page.fill('#fan-nick', 'Hoop Salla'); await page.click('[data-fan-form="profile"] .fan-avas label:nth-child(6) span'); await page.selectOption('#fan-club', 'JSK');
    await page.click('[data-fan-form="profile"] button[type=submit]');
    await page.waitForFunction(() => document.querySelector('.fan-edit .fan-note.error'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : pseudo réservé accepté`));
    // Refus voulu : le navigateur consigne un seul 400, retiré ici ; toute autre erreur reste signalée.
    { const i = errors.findIndex(x => /status of 400/.test(x)); if (i < 0) fail(`${viewport.width}px · fans : refus du pseudo sans réponse 400`); else errors.splice(i, 1); }
    if (await page.inputValue('#fan-nick') !== 'Hoop Salla' || !(await page.isChecked('.fan-avas input[value=lion]'))) fail(`${viewport.width}px · fans : saisie du profil perdue après un refus`);
    await page.fill('#fan-nick', 'Victoire ' + viewport.width); await page.click('[data-fan-form="profile"] button[type=submit]');
    await page.waitForFunction(w => document.querySelector('.fan-id b')?.textContent === 'Victoire ' + w && document.querySelector('.fan-id').textContent.includes('JSK'), viewport.width, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : profil non enregistré`));
    if (!fanStore.tables.fan_profiles.some(x => x.nickname === 'Victoire ' + viewport.width && x.avatar === 'lion' && x.team_code === 'JSK')) fail(`${viewport.width}px · fans : profil absent du stockage`);
    // E-mail : association, déconnexion, puis profil retrouvé avec la même adresse.
    {
      const email = `fan${viewport.width}@exemple.org`, named = () => page.waitForFunction(w => document.querySelector('.fan-id b')?.textContent === 'Victoire ' + w, viewport.width, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : profil non retrouvé avec l'e-mail`));
      const link = async () => { await page.fill('#fan-email', email); await page.click('#fan-account button[type=submit]'); await page.waitForSelector('#fan-code', {timeout: 5000}); await page.fill('#fan-code', fanCodes.get(email) ?? ''); await page.click('#fan-account button[type=submit]'); await page.waitForSelector('[data-fan-ask="logout"]', {timeout: 5000}); };
      await link(); await named();
      await page.click('[data-fan-ask="logout"]'); await page.click('[data-fan-account="logout"]');
      await page.waitForSelector('#fan-email', {timeout: 5000});
      if ((await page.textContent('.fan-id b')).startsWith('Victoire')) fail(`${viewport.width}px · fans : profil encore affiché après déconnexion`);
      await link(); await named();
    }
    await page.click('.fan-nav [data-fan-view="pred"]');
    // Calendrier : outil d'administration, jamais visible avec le mot de passe pro (testé plus bas avec l'administration).
    if ((await page.textContent('#content')).includes('Calendrier des matchs à venir')) fail(`${viewport.width}px · fans : calendrier d'administration visible en pro`);
    const fansText = await page.textContent('#content');
    // Logos : pastille JSK avec logo dans le pronostic JSK–EST, logo non vérifié jamais affiché.
    const fanLogos = await page.$$eval('.fan-card:has(form[data-fan-form="predict"]) .fan-logo', xs => xs.map(x => x.getAttribute('src')));
    if (!fanLogos.some(u => u.includes('logo-ok'))) fail(`${viewport.width}px · fans : logo absent du pronostic`);
    if (await page.$('img[src*="logo-cache"]')) fail(`${viewport.width}px · fans : logo non vérifié affiché`);
    // Pastilles logo : taille fixe quel que soit le conteneur (le prochain match du bandeau compris), image visible.
    const badBadges = await page.$$eval('.fan-badge.logo', xs => xs.filter(x => x.offsetParent).filter(x => { const b = x.getBoundingClientRect(), i = x.querySelector('img').getBoundingClientRect(); return b.width > 60 || Math.abs(b.width - b.height) > 1 || i.width < 10 || i.height < 10; }).length);
    if (badBadges) fail(`${viewport.width}px · fans : ${badBadges} pastille(s) logo déformée(s) ou vide(s)`);
    // Duel avant match : la ligne Forme (pastilles V/D) reste dans sa carte, y compris sur mobile.
    const duelOut = await page.$$eval('.fan-card', cards => cards.flatMap(c => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('.fan-form-dots i, .fan-duel-row > *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < r.left - 1 || b.right > r.right + 1); }).map(e => e.textContent); }));
    if (duelOut.length) fail(`${viewport.width}px · fans : duel avant match hors de la carte (${duelOut.length} éléments)`);
    // Forme sur une seule ligne, barres aux couleurs du club (JSK vert).
    const wrapped = await page.$$eval('.fan-form-dots', xs => xs.filter(x => new Set([...x.children].map(c => Math.round(c.getBoundingClientRect().top))).size > 1).length);
    if (wrapped) fail(`${viewport.width}px · fans : forme sur plusieurs lignes`);
    const jskBar = await page.$eval('.fan-duel-bar.l i', i => getComputedStyle(i).backgroundColor).catch(() => '');
    if (jskBar !== 'rgb(31, 122, 61)') fail(`${viewport.width}px · fans : couleur JSK absente des barres (${jskBar})`);
    if (/NaN|undefined|Infinity|\[object/.test(fansText)) fail(`${viewport.width}px · fans : valeur invalide affichée`);
    // Administration des fiches : fiche club + fait sourcé, puis affichage dans l'onglet Équipes.
    {
      fanStore.tables.team_profiles = []; fanStore.tables.profile_facts = [];
      const admin = await browser.newPage({viewport});
      await admin.route('https://exemple.org/**', img);
      admin.on('pageerror', e => errors.push('admin : ' + e.message));
      // Accueil de l'administration : le mot de passe pro est refusé, le mot de passe administrateur ouvre les outils,
      // et la session suit dans les autres pages d'administration (même onglet) sans redemander le mot de passe.
      await admin.goto(base + 'administration.html');
      await admin.fill('#hub-password', PASSWORD);
      await admin.click('#hub-login-form button');
      await admin.waitForFunction(() => /incorrect|requis/.test(document.querySelector('#hub-login-error').textContent), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · administration : mot de passe pro accepté`));
      if (await admin.isVisible('#hub-app')) fail(`${viewport.width}px · administration : ouverte avec le mot de passe pro`);
      await admin.fill('#hub-password', ADMIN_PASSWORD);
      await admin.click('#hub-login-form button');
      await admin.waitForSelector('#hub-app:not([hidden])', {timeout: 5000}).catch(() => fail(`${viewport.width}px · administration : connexion impossible`));
      if ((await admin.$$('.admin-tool')).length < 5) fail(`${viewport.width}px · administration : outils absents`);
      const hw = await admin.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (hw > 1) fail(`${viewport.width}px · administration : débordement horizontal de ${hw}px`);
      await admin.click('.admin-tool[href="/admin.html"]');
      await admin.waitForSelector('#admin-app:not([hidden])', {timeout: 5000}).catch(() => fail(`${viewport.width}px · admin : session d'administration non reprise`));
      await admin.click('#admin-list [data-key="JSK"]').catch(() => fail(`${viewport.width}px · admin : équipe JSK absente`));
      await admin.fill('#profile-form [name=city]', 'Ville test');
      await admin.click('#profile-form button');
      await admin.waitForFunction(() => document.querySelector('#profile-form .admin-msg.err'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · admin : source non exigée`));
      await admin.fill('#profile-form [name=sources]', 'https://exemple.org/club');
      // Envoi d'un fichier image : l'adresse stockée remplit le champ du logo, la saisie est conservée.
      await admin.setInputFiles('#image-file', {name: 'logo.png', mimeType: 'image/png', buffer: pixel});
      await admin.waitForFunction(() => document.querySelector('#profile-form [name=logo_url]')?.value.includes('/stockage/team/'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · admin : envoi d'image sans effet`));
      if ((await admin.inputValue('#profile-form [name=sources]').catch(() => '')) !== 'https://exemple.org/club') fail(`${viewport.width}px · admin : saisie perdue après envoi d'image`);
      await admin.fill('#profile-form [name=logo_url]', 'https://exemple.org/logo.png');
      await admin.click('#profile-form button');
      await admin.waitForFunction(() => document.querySelector('#profile-form .admin-msg.ok'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · admin : fiche non enregistrée`));
      await admin.fill('#fact-form [name=label]', 'Fait de test ' + viewport.width);
      await admin.fill('#fact-form [name=season]', '2024-2025');
      await admin.fill('#fact-form [name=source_url]', 'https://exemple.org/fait');
      await admin.click('#fact-form button');
      await admin.waitForFunction(w => document.querySelector('.admin-facts')?.textContent.includes('Fait de test ' + w), viewport.width, {timeout: 5000}).catch(() => fail(`${viewport.width}px · admin : fait non ajouté`));
      if (fanStore.tables.team_profiles.find(r => r.team_code === 'JSK')?.city !== 'Ville test') fail('admin : fiche absente du stockage');
      await admin.click('[data-kind="player"]');
      if ((await admin.$$('#admin-list [data-key]')).length < 10) fail(`${viewport.width}px · admin : liste des joueurs vide`);
      const aw = await admin.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (aw > 1) fail(`${viewport.width}px · admin : débordement horizontal de ${aw}px`);
      // Site ouvert depuis l'administration : tous les accès, badge et lien de retour vers l'administration.
      await admin.goto(base);
      await admin.waitForSelector('#dashboard:not([hidden])', {timeout: 5000}).catch(() => fail(`${viewport.width}px · site depuis l'administration : non ouvert`));
      if (!/Administration/.test(await admin.textContent('#access-badge'))) fail(`${viewport.width}px · site depuis l'administration : badge absent`);
      if (viewport.width > 1000 && !(await admin.isVisible('.admin-link'))) fail(`${viewport.width}px · site depuis l'administration : lien Administration absent`);
      await goTab(admin, 'fans');
      await admin.waitForFunction(() => document.querySelector('#content').textContent.includes('Calendrier des matchs à venir'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fans : calendrier absent pour l'administration`));
      if (viewport.width > 1000) {
        await admin.fill('#fx-round', '26');
        await pick(admin, '#fx-home', 'USM'); await pick(admin, '#fx-away', 'CA');
        await admin.fill('#fx-time', '2027-01-09T18:00');
        await admin.click('form[data-fan-form="fixture"] button[type=submit]');
        await admin.waitForFunction(() => document.querySelector('#content').textContent.includes('Match ajouté'), null, {timeout: 5000}).catch(() => fail('fans : ajout au calendrier impossible'));
        const fx = fanStore.tables.fixtures.find(f => f.round_no === 26);
        if (fx?.tipoff_at !== '2027-01-09T17:00:00.000Z') fail('fans : heure de Tunis mal convertie (' + fx?.tipoff_at + ')');
      }
      await goTab(admin, 'team'); await pick(admin, '#f-team', 'JSK'); await admin.click('.club-tabs [data-csec="overview"]');
      await admin.waitForFunction(() => document.querySelector('#content').textContent.includes('Fait de test'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · administration : fiche club absente`));
      if (!(await admin.$('.profile-panel img'))) fail(`${viewport.width}px · administration : logo non vérifié absent`);
      await admin.click('#logout');
      if (await admin.evaluate(() => sessionStorage.getItem('btn-admin'))) fail(`${viewport.width}px · déconnexion : session d'administration gardée`);
      await admin.close();
      await page.reload(); await page.fill('#password', PASSWORD); await page.click('#login-form button'); await page.waitForSelector('#dashboard:not([hidden])');
      await goTab(page, 'team'); await pick(page, '#f-team', 'JSK'); await page.click('.club-tabs [data-csec="overview"]');
      await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Fait de test'), null, {timeout: 5000}).catch(() => fail(`${viewport.width}px · fiche club absente de l'onglet Équipes`));
      // Logo aux droits non vérifiés : visible de l'administration seulement (vérifié plus haut), jamais d'un accès pro.
      if (await page.$('.profile-panel img')) fail(`${viewport.width}px · logo non vérifié visible en pro`);
    }
    // L'état est conservé dans l'URL.
    await goTab(page, 'stats');
    if (!(await page.evaluate(() => location.hash)).includes('tab=stats')) fail('état non conservé dans l’URL');
    // Sélecteur de compétition : Pro A active, compétition sans match proposée « bientôt » mais désactivée.
    const comp = await page.evaluate(() => [...document.querySelectorAll('#f-competition option')].map(o => [o.value, o.disabled]));
    if (JSON.stringify(comp) !== JSON.stringify([['TUN-PROA', false], ['TST-CUP', true]])) fail(`${viewport.width}px · sélecteur de compétition inattendu : ${JSON.stringify(comp)}`);
    if (!(await page.evaluate(() => location.hash)).includes('competition=TUN-PROA')) fail('compétition absente de l’URL');
    for (const e of errors) fail(`${viewport.width}px · erreur JS : ${e}`);
    console.log(`${viewport.width}px : ${tabs.length} onglets parcourus`);
    await page.close();
  }
  // Seconde passe : espace public sans mot de passe, onglets pro verrouillés, puis connexion pro et retour public.
  publicMode = true;
  for (const viewport of [{width: 1400, height: 1000}, {width: 390, height: 844}]) {
    const page = await browser.newPage({viewport, acceptDownloads: true});
    let adScript = 0;
    await page.route('https://pagead2.googlesyndication.com/**', r => { adScript++; return r.fulfill({status: 200, contentType: 'text/javascript', body: ''}); });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    // Ouverture : la connexion pro ne doit jamais apparaître avant l'espace public, seulement l'écran de chargement.
    await page.addInitScript(() => {
      window.loginSeen = false;
      window.draws = 0;
      addEventListener('DOMContentLoaded', () => new MutationObserver(m => { if (m.some(x => x.addedNodes.length)) window.draws++; }).observe(document.getElementById('content'), {childList: true}));
      const look = () => { const l = document.getElementById('login'); if (l && l.getClientRects().length) window.loginSeen = true; if (!document.querySelector('#dashboard:not([hidden])')) requestAnimationFrame(look); };
      requestAnimationFrame(look);
    });
    await page.goto(base);
    await page.waitForSelector('#dashboard:not([hidden])', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px : le dashboard ne s'ouvre pas sans mot de passe`));
    if (await page.evaluate(() => window.loginSeen)) fail(`public ${viewport.width}px : la connexion pro s'affiche à l'ouverture`);
    if (await page.isVisible('#boot')) fail(`public ${viewport.width}px : l'écran de chargement reste affiché`);
    // La page s'affiche complète : pas de redessin quand les logos, le calendrier ou les articles arrivent.
    await page.waitForTimeout(600);
    const draws = await page.evaluate(() => window.draws);
    if (draws !== 1) fail(`public ${viewport.width}px : ${draws} affichages successifs à l'ouverture au lieu d'un`);
    if ((await page.textContent('#access-badge')) !== 'Accès public') fail(`public ${viewport.width}px : badge d'accès absent`);
    if (await page.isVisible('.validation-link')) fail(`public ${viewport.width}px : lien Validation visible`);
    const locked = await page.$$eval('[data-tab].locked', b => b.map(x => x.dataset.tab).sort().join(','));
    if (locked !== 'coach,collective,scout') fail(`public ${viewport.width}px : onglets verrouillés inattendus (${locked})`);
    // Première visite de l’espace fans, avant la mise en cache des choix.
    {
      await goTab(page, 'game');
      await page.click('[data-round-pick="25"]', {timeout: 5000});
      // Faire arriver la réponse personnelle après le premier choix pour reproduire le second rendu.
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      const mineURL = /\/api\/fans\?.*mine=1/;
      await page.route(mineURL, async route => { await gate; await route.continue(); }, {times: 1});
      try {
        await page.click('.sb-card.upcoming [data-goto-fans]');
        await page.waitForFunction(() => document.activeElement?.closest?.('#fx-fx-seed'), null, {timeout: 5000});
        const choice = await page.waitForSelector('#fx-fx-seed input[value="away"]', {state:'attached', timeout:5000});
        await choice.evaluate(el => {el.focus(); el.click();});
        release();
        await page.waitForFunction(el => !el.isConnected, choice, {timeout:5000});
        if (!(await page.evaluate(() => document.activeElement?.matches('#fx-fx-seed input[value="away"]:checked'))))
          fail(`${viewport.width}px · pronostic : choix ou focus perdu après la réponse personnelle`);
      } finally { release(); }
    }
    for (const tab of [...await page.$$eval('[data-tab]', b => b.map(x => x.dataset.tab)), 'stats']) {
      await goTab(page, tab);
      await page.waitForTimeout(120);
      const text = await page.textContent('#content');
      const isLocked = ['coach', 'collective', 'scout'].includes(tab);
      if (isLocked !== text.includes('est réservé aux clubs')) fail(`public ${viewport.width}px · ${tab} : verrou ${isLocked ? 'absent' : 'inattendu'}`);
      if (/NaN|undefined|Infinity|\[object/.test(text)) fail(`public ${viewport.width}px · ${tab} : valeur invalide affichée`);
      if (text.includes('n’a pas abouti')) fail(`public ${viewport.width}px · ${tab} : modèle en erreur`);
      // Publicité : 3 emplacements au plus, jamais dans un tableau, aucun sur un écran verrouillé.
      const ads = await page.$$eval('#content .ad-slot', a => a.map(x => [x.className, !!x.closest('table')]));
      if (ads.length > 3) fail(`public ${viewport.width}px · ${tab} : ${ads.length} publicités`);
      if (ads.some(a => a[1])) fail(`public ${viewport.width}px · ${tab} : publicité dans un tableau`);
      if (isLocked && ads.length) fail(`public ${viewport.width}px · ${tab} : publicité sur l’écran verrouillé`);
      if (['home', 'standings', 'game', 'stats'].includes(tab) && !ads.some(a => a[0].includes('ad-top'))) fail(`public ${viewport.width}px · ${tab} : emplacement publicitaire du haut absent`);
      if (tab === 'standings' && !ads.some(a => a[0].includes('ad-standings'))) fail(`public ${viewport.width}px · classement : emplacement sous le classement absent`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fail(`public ${viewport.width}px · ${tab} : débordement horizontal de ${overflow}px`);
    }
    await goTab(page, 'team'); await pick(page, '#f-team', 'JSK');
    await page.waitForFunction(() => document.querySelector('#content').textContent.includes('Fait de test'), null, {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · fiche club absente`));
    if (await page.$('.profile-panel img')) fail(`public ${viewport.width}px · logo sans droits vérifiés affiché`);
    await goTab(page, 'fans');
    await page.waitForSelector('form[data-fan-form="predict"]', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · fans : pronostics absents`));
    if ((await page.textContent('#content')).includes('Calendrier des matchs à venir')) fail(`public ${viewport.width}px · fans : calendrier pro visible en public`);
    const fxStatus = await page.evaluate(() => fetch('/api/fans', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Fan-Id': 'f'.repeat(32)}, body: JSON.stringify({action: 'fixture', season: '2026-2027', round_no: 40, home_team: 'JSK', away_team: 'CA', tipoff_at: '2027-02-01T18:00:00+01:00'})}).then(r => r.status));
    if (fxStatus !== 401) fail(`public ${viewport.width}px : calendrier modifiable sans mot de passe (${fxStatus})`);
    await goTab(page, 'team');
    await page.click('.club-tabs [data-csec="stats"]');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('Profils de jeu') && !t.includes('Calcul en cours'); }, null, {timeout: 10000}).catch(() => fail(`public ${viewport.width}px · ACP : calcul jamais terminé`));
    // Accueil : carte partageable (téléchargée en headless) et lien vers la fiche du match.
    await goTab(page, 'home');
    if (await page.$('[data-share="top"]')) fail(`public ${viewport.width}px : partage proposé pour un Top 5 vide`);
    await pick(page, '#f-round', '23');
    const [dl] = await Promise.all([page.waitForEvent('download', {timeout: 8000}).catch(() => null), page.click('[data-share="top"]')]);
    if (!dl || !/\.png$/.test(dl.suggestedFilename())) fail(`public ${viewport.width}px : carte « Top 5 » non générée`);
    else { const size = (await fs.promises.stat(await dl.path())).size; if (size < 20000) fail(`public ${viewport.width}px : carte « Top 5 » vide (${size} o)`); }
    await goTab(page, 'player');
    const [pdl] = await Promise.all([page.waitForEvent('download', {timeout: 8000}).catch(() => null), page.click('[data-share="player"]')]);
    if (!pdl) fail(`public ${viewport.width}px : carte joueur non générée`);
    await goTab(page, 'home');
    await page.click('[data-game]');
    if (!(await page.evaluate(() => location.hash)).includes('tab=game')) fail(`public ${viewport.width}px : lien « Fiche du match » inopérant`);
    const status = await page.evaluate(() => fetch('/api/models?kind=win-factors&season=2026-2027').then(r => r.status));
    if (status !== 401) fail(`public ${viewport.width}px : facteurs de victoire servis sans mot de passe (${status})`);
    await goTab(page, 'coach');
    await page.click('[data-pro-login]');
    await page.waitForSelector('#login:not([hidden])');
    if (!(await page.isVisible('#login-back'))) fail(`public ${viewport.width}px : bouton retour absent`);
    await page.click('#login-back');
    await page.waitForSelector('#dashboard:not([hidden])');
    await openLogin(page);
    await page.fill('#password', PASSWORD);
    await page.click('#login-form button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#access-badge').textContent === 'HoopSalla Pro', null, {timeout: 5000}).catch(() => fail(`public ${viewport.width}px : connexion pro impossible`));
    await goTab(page, 'coach');
    await page.waitForFunction(() => { const t = document.querySelector('#content').textContent; return t.includes('Facteurs de victoire') && !t.includes('Calcul en cours'); }, null, {timeout: 15000}).catch(() => fail(`public ${viewport.width}px : Coaching indisponible après connexion`));
    await page.click('#logout');
    await page.waitForFunction(() => document.querySelector('#access-badge').textContent === 'Accès public', null, {timeout: 5000}).catch(() => fail(`public ${viewport.width}px : pas de retour à l'espace public après déconnexion`));
    // Arabe : sens droite à gauche, navigation traduite, pas de débordement sur les écrans publics.
    await page.click('[data-lang="ar"]');
    if ((await page.getAttribute('html', 'dir')) !== 'rtl') fail(`public ${viewport.width}px : arabe sans sens droite à gauche`);
    if ((await page.textContent('[data-tab="home"]')) !== 'الجولة') fail(`public ${viewport.width}px : navigation non traduite`);
    for (const tab of ['home', 'standings', 'method', 'coach', 'fans']) {
      await goTab(page, tab);
      await page.waitForTimeout(120);
      const text = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(text)) fail(`arabe ${viewport.width}px · ${tab} : valeur invalide affichée`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fail(`arabe ${viewport.width}px · ${tab} : débordement horizontal de ${overflow}px`);
    }
    await goTab(page, 'fans');
    await page.waitForSelector('.fan-hero', {timeout: 5000}).catch(() => {});
    if (!(await page.textContent('#content')).includes('فضاء المشجعين')) fail(`arabe ${viewport.width}px · fans : onglet non traduit`);
    // Anglais : sens gauche à droite, navigation traduite, pas de débordement.
    await page.click('[data-lang="en"]');
    if ((await page.getAttribute('html', 'dir')) !== 'ltr' || (await page.textContent('[data-tab="home"]')) !== 'Matchday') fail(`public ${viewport.width}px : anglais non appliqué`);
    for (const tab of ['home', 'standings', 'method', 'coach', 'fans']) {
      await goTab(page, tab);
      await page.waitForTimeout(120);
      const text = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(text)) fail(`anglais ${viewport.width}px · ${tab} : valeur invalide affichée`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fail(`anglais ${viewport.width}px · ${tab} : débordement horizontal de ${overflow}px`);
    }
    if (!(await page.textContent('#content')).includes('FAN ZONE')) fail(`anglais ${viewport.width}px · fans : onglet non traduit`);
    await page.click('[data-lang="fr"]');
    if ((await page.getAttribute('html', 'dir')) !== 'ltr' || (await page.textContent('[data-tab="home"]')) !== 'La journée') fail(`public ${viewport.width}px : retour au français impossible`);
    // Actualités : article publié seulement, lecture, repli français signalé en anglais, retour à la liste.
    {
      await goTab(page, 'news');
      await page.waitForSelector('.nw-card [data-article="analyse-fictive"]', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · actualités : article publié absent`));
      { const h = await page.$$eval('.nw-chips .chip-btn', b => b.map(x => Math.round(x.getBoundingClientRect().height))); if (h.length && Math.max(...h) > 48) fail(`public ${viewport.width}px · actualités : filtre sur plusieurs lignes (${h})`); }
      if (!(await page.$('.nw-card [data-article^="analyse-j"]'))) fail(`public ${viewport.width}px · actualités : analyses générées des matchs absentes`);
      if ((await page.textContent('#content')).includes('Brouillon fictif')) fail(`public ${viewport.width}px · actualités : brouillon visible du public`);
      // Carte d'un article lié à six clubs : 4 écussons au plus (+N), rien ne dépasse de la carte.
      {
        const c = await page.$eval('[data-article="actualite-six-clubs"]', b => { const card = b.closest('.nw-card'); return {more: card.querySelector('.nw-more-teams')?.textContent, codes: card.querySelectorAll('.nw-teams .team-code').length, over: card.scrollWidth - card.clientWidth}; }).catch(() => null);
        if (!c || c.more !== '+3' || c.codes !== 3 || c.over > 1) fail(`public ${viewport.width}px · actualités : clubs de la carte mal affichés (${JSON.stringify(c)})`);
      }
      const social = await page.$$eval('footer .foot-social a', x => x.map(a => new URL(a.href).hostname + ' ' + a.rel + ' ' + (a.getBoundingClientRect().height >= 40)));
      if (social.join() !== 'www.instagram.com noopener me true,www.facebook.com noopener me true') fail(`public ${viewport.width}px · pied de page : liens Instagram et Facebook incorrects (${social})`);
      // Rubrique International : son filtre n'affiche que ses articles.
      await page.click('[data-nkind="international"]');
      if ((await page.$$('.nw-card')).length !== 1 || !(await page.$('.nw-card .k-international'))) fail(`public ${viewport.width}px · actualités : filtre International incorrect`);
      if (shots) await page.screenshot({path: path.join(shots, `actualites-international-${viewport.width}.png`)});
      await page.click('[data-nkind="all"]');
      await page.click('[data-article="analyse-fictive"]');
      await page.waitForSelector('.nw-article .nw-body h3', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · actualités : article non affiché`));
      if (!(await page.textContent('.nw-article')).includes('Rédaction test') || !(await page.isVisible('.nw-match'))) fail(`public ${viewport.width}px · actualités : auteur ou match lié absent`);
      if (!(await page.isVisible('.ms-charts .ms-svg')) || !(await page.isVisible('.ms-duel'))) fail(`public ${viewport.width}px · actualités : graphiques du match absents`);
      if (!(await page.evaluate(() => location.hash.includes('article=analyse-fictive')))) fail(`public ${viewport.width}px · actualités : lien partageable absent`);
      await page.click('[data-lang="en"]');
      if (!(await page.isVisible('.nw-fallback'))) fail(`public ${viewport.width}px · actualités : repli français non signalé en anglais`);
      await page.click('[data-lang="ar"]');
      if ((await page.textContent('.nw-article h2')) !== 'تحليل تجريبي: منعطف المباراة' || await page.isVisible('.nw-fallback')) fail(`public ${viewport.width}px · actualités : titre arabe non affiché`);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (ov > 1) fail(`public ${viewport.width}px · actualités : débordement de ${ov}px`);
      if (shots) await page.screenshot({path: path.join(shots, `actualites-article-ar-${viewport.width}.png`), fullPage: true});
      await page.click('[data-lang="fr"]');
      if (shots) await page.screenshot({path: path.join(shots, `actualites-article-${viewport.width}.png`), fullPage: true});
      if ((await page.getAttribute('[data-copy-article]', 'data-copy-article')) !== '/article/analyse-fictive') fail(`public ${viewport.width}px · actualités : le lien partagé n'est pas la page de l'article`);
      // Page propre de l'article : lisible sans l'application, traduite, sans script bloqué ni débordement.
      {
        const pp = await browser.newPage({viewport}), errs = [];
        pp.on('pageerror', e => errs.push(e.message)); pp.on('console', m => { if (m.type() === 'error' && /Content Security|CSP/i.test(m.text())) errs.push(m.text()); });
        await pp.route(/exemple\.org|fonts\.g/, r => r.fulfill({status: 200, contentType: 'text/css', body: ''}));
        for (const [u, l, title] of [['article/analyse-fictive', 'fr', 'Analyse fictive : le tournant du match'], ['ar/article/analyse-fictive', 'ar', 'تحليل تجريبي: منعطف المباراة'], ['en/articles', 'en', 'Tunisian basketball analysis and news']]) {
          const r = await pp.goto(base + u);
          const got = await pp.evaluate(() => ({l: document.documentElement.lang, h: document.querySelector('h1')?.textContent, over: document.documentElement.scrollWidth - innerWidth, ld: [...document.querySelectorAll('[type="application/ld+json"]')].every(x => JSON.parse(x.textContent)), canonical: document.querySelector('link[rel=canonical]')?.getAttribute('href')}));
          if (r.status() !== 200 || got.l !== l || got.h !== title || got.over > 1 || !got.ld || !got.canonical?.endsWith('/' + u)) fail(`page ${u} ${viewport.width}px : ${r.status()} ${JSON.stringify(got)}`);
          if (shots) await pp.screenshot({path: path.join(shots, `page-${u.replace(/\//g, '-')}-${viewport.width}.png`), fullPage: true});
        }
        await pp.goto(base + 'en/article/analyse-fictive');
        if (new URL(pp.url()).pathname !== '/article/analyse-fictive') fail(`page ${viewport.width}px : article non traduit sans retour au français`);
        if ((await pp.goto(base + 'article/brouillon-inconnu')).status() !== 404) fail(`page ${viewport.width}px : article inconnu sans erreur 404`);
        for (const e of errs) fail(`page d'article ${viewport.width}px : ${e}`);
        await pp.close();
      }
      await page.click('[data-news-back]');
      await page.waitForSelector('.news .nw-card.big', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · actualités : retour à la liste impossible`));
      if (shots) await page.screenshot({path: path.join(shots, `actualites-liste-${viewport.width}.png`), fullPage: true});
      // Bilan de journée généré : chiffres clés et cinq de la journée.
      {
        const b = await page.$('.nw-card [data-article^="bilan-j"]');
        if (!b) fail(`public ${viewport.width}px · actualités : bilan de journée absent`);
        else {
          await b.click();
          await page.waitForSelector('.rs-charts .rs-tiles', {timeout: 5000}).catch(() => fail(`public ${viewport.width}px · actualités : chiffres clés du bilan absents`));
          if (!(await page.isVisible('.rs-margins')) || !(await page.textContent('.nw-body')).includes('Le cinq de la journée')) fail(`public ${viewport.width}px · actualités : bilan incomplet`);
          const t = await page.textContent('.nw-article');
          if (/NaN|undefined|Infinity|\[object/.test(t)) fail(`public ${viewport.width}px · bilan : valeur invalide`);
          const ovb = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (ovb > 1) fail(`public ${viewport.width}px · bilan : débordement de ${ovb}px`);
          if (shots) await page.screenshot({path: path.join(shots, `actualites-bilan-${viewport.width}.png`), fullPage: true});
          await page.click('[data-news-back]');
          await page.waitForSelector('.news .nw-card.big', {timeout: 5000});
        }
      }
    }
    for (const e of errors) fail(`public ${viewport.width}px · erreur JS : ${e}`);
    if (!adScript) fail(`public ${viewport.width}px : script publicitaire jamais chargé`);
    if (adScript > 1) fail(`public ${viewport.width}px : script publicitaire chargé ${adScript} fois`);
    // Page Confidentialité, trois langues.
    await page.click('#privacy-link'); await page.waitForSelector('#privacy h1');
    for (const [l, word] of [['fr', 'Publicité'], ['ar', 'الإعلانات'], ['en', 'Advertising']]) {
      await page.click(`[data-lang="${l}"]`);
      const tx = await page.textContent('#privacy');
      if (!tx.includes(word) || !tx.includes('contact@exemple.org')) fail(`public ${viewport.width}px · confidentialité ${l} incomplète`);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (ov > 1) fail(`public ${viewport.width}px · confidentialité ${l} : débordement de ${ov}px`);
    }
    await page.click('[data-lang="fr"]');
    console.log(`public ${viewport.width}px : parcours OK`);
    await page.close();
  }
  // Compte d'organisation (formule Essentiel) : connexion e-mail, coaching verrouillé, pas d'administration,
  // « Mon compte », changement de mot de passe, session retrouvée au rechargement, déconnexion.
  for (const viewport of [{width: 390, height: 844}]) {
    const page = await browser.newPage({viewport});
    await page.route('https://pagead2.googlesyndication.com/**', r => r.fulfill({status: 200, contentType: 'text/javascript', body: ''}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/status of 40[13]/.test(m.text())) errors.push(m.text()); });
    await page.goto(base);
    await page.waitForSelector('#dashboard:not([hidden])');
    await openLogin(page);
    await page.fill('#email', clubUser.email); await page.fill('#password', 'faux');
    await page.click('#login-form button[type=submit]');
    await page.waitForFunction(() => /incorrect/.test(document.querySelector('#login-error').textContent), null, {timeout: 5000}).catch(() => fail('club : mauvais mot de passe non signalé'));
    await page.fill('#email', clubUser.email); await page.fill('#password', clubPassword);
    await page.click('#login-form button[type=submit]');
    await page.waitForSelector('#dashboard:not([hidden])', {timeout: 5000}).catch(() => fail('club : connexion impossible'));
    if ((await page.textContent('#access-badge')) !== 'Club fictif') fail('club : nom de l’organisation absent du badge');
    for (const tb of ['home', 'standings', 'game']) { await goTab(page, tb); await page.waitForTimeout(100); if (await page.$('#content .ad-slot')) fail(`club : publicité affichée (${tb})`); }
    const locked = await page.$$eval('[data-tab].locked', b => b.map(x => x.dataset.tab).sort().join(','));
    if (locked !== 'coach') fail(`club : onglets verrouillés inattendus (${locked})`);
    if (await page.isVisible('.validation-link')) fail('club : liens d’administration visibles');
    await goTab(page, 'coach');
    if (!(await page.textContent('#content')).includes('Formule Performance')) fail('club : écran de formule absent sur Coaching');
    await goTab(page, 'scout'); await page.waitForTimeout(150);
    if ((await page.textContent('#content')).includes('réservé aux clubs')) fail('club : scouting verrouillé');
    await page.click('#access-badge');
    const acc = await page.textContent('#content');
    if (!acc.includes('Essentiel') || !acc.includes('Entraîneur') || !acc.includes(clubUser.email)) fail('club : écran Mon compte incomplet');
    await page.fill('#new-password', 'nouveau-mot-de-passe');
    await page.click('#password-form button');
    await page.waitForFunction(() => /enregistré/.test(document.querySelector('#password-note').textContent), null, {timeout: 5000}).catch(() => fail('club : changement de mot de passe'));
    if (clubPassword !== 'nouveau-mot-de-passe') fail('club : mot de passe non transmis');
    if (await page.evaluate(() => JSON.stringify(localStorage.getItem('btn-session')).includes('jeton-'))) fail('club : jeton d’accès gardé dans le navigateur');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#access-badge')?.textContent === 'Club fictif', null, {timeout: 5000}).catch(() => fail('club : session non retrouvée au rechargement'));
    await page.click('[data-lang="ar"]'); await page.click('#access-badge');
    if (!(await page.textContent('#content')).includes('حسابي') && !(await page.textContent('#page-title')).includes('حسابي')) fail('club : Mon compte non traduit');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) fail(`club : débordement horizontal de ${overflow}px`);
    await page.click('[data-lang="fr"]');
    await page.click('#logout');
    await page.waitForTimeout(200);
    if (await page.evaluate(() => localStorage.getItem('btn-session'))) fail('club : session conservée après déconnexion');
    for (const e of errors) fail(`club · erreur JS : ${e}`);
    console.log('compte club 390px : parcours OK');
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error(failures.length + ' échec(s)'); process.exit(1); }
console.log('Smoke test OK');
