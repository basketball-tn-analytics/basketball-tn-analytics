// Test de non-régression du dashboard (navigateur headless + API simulée).
// Données 100 % synthétiques générées ici : aucune donnée réelle ni secret.
// Usage : npm run smoke   (nécessite le paquet "playwright" et un Chromium installé)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PASSWORD = 'smoke-test';

// Générateur pseudo-aléatoire déterministe (résultats reproductibles).
let seed = 42;
const rnd = (a, b) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + (seed % (b - a + 1)); };

function mockData() {
  const codes = ['JSK', 'EST', 'USM', 'CA'];
  const teams = codes.map(code => ({code, name: 'Équipe ' + code}));
  const matches = [], teamStats = [], playerStats = [], links = [];
  const fixtures = [['JSK', 'EST'], ['USM', 'CA'], ['JSK', 'USM'], ['EST', 'CA'], ['JSK', 'CA'], ['EST', 'USM']];
  let id = 0;
  for (let round = 1; round <= 8; round++) {
    for (const [a, b] of fixtures.slice(((round - 1) % 3) * 2, ((round - 1) % 3) * 2 + 2)) {
      const [home, away] = round % 2 ? [a, b] : [b, a];
      id++;
      const totals = {};
      for (const t of [home, away]) {
        const lines = [];
        for (let j = 1; j <= 9; j++) {
          const fg2 = rnd(0, 7), fg3 = rnd(0, 3), ft = rnd(0, 4);
          const line = {seconds_played: j <= 5 ? 1600 : 800, points: 2 * fg2 + 3 * fg3 + ft, fg2_made: fg2, fg2_attempted: fg2 + rnd(0, 6), fg3_made: fg3, fg3_attempted: fg3 + rnd(0, 4), ft_made: ft, ft_attempted: ft + rnd(0, 2), off_rebounds: rnd(0, 3), def_rebounds: rnd(0, 6), assists: rnd(0, 5), steals: rnd(0, 3), turnovers: rnd(0, 4), blocks: rnd(0, 2), fouls: rnd(0, 4), fouls_drawn: rnd(0, 4), efficiency: rnd(-2, 20)};
          lines.push(line);
          playerStats.push({match_id: id, team_code: t, player_id: t + '-' + j, jersey: j, source_name: t + ' Joueur ' + j, played: true, starter: j <= 5, plus_minus: rnd(-12, 12), ...line});
        }
        const sum = {};
        for (const k of Object.keys(lines[0])) sum[k] = lines.reduce((s, l) => s + l[k], 0);
        sum.seconds_played = 12000;
        totals[t] = sum;
        teamStats.push({match_id: id, team_code: t, ...sum});
      }
      let hs = totals[home].points, as = totals[away].points;
      if (hs === as) { totals[home].points++; teamStats.at(-2).points++; hs++; }
      const q = s => [Math.floor(s / 4), Math.floor(s / 4), Math.floor(s / 4), s - 3 * Math.floor(s / 4)];
      const hq = q(hs), aq = q(as);
      matches.push({id, season_code: '2026-2027', round_no: round, home_team: home, away_team: away, played_on: '2026-10-' + String(round + 1).padStart(2, '0'), home_score: hs, away_score: as, status: 'final', verified: round !== 8, periods: hq.map((h, i) => [h, aq[i]])});
    }
  }
  for (const c of codes) for (let j = 1; j <= 8; j++) links.push({player_id: c + '-' + j, canonical_key: c + '-c' + j, canonical_name: c + ' Joueur ' + j, team_code: c});
  const rounds = Array.from({length: 8}, (_, i) => ({season_code: '2026-2027', round_no: i + 1, phase: i < 6 ? 'regular' : 'playoffs'}));
  return {matches, teams, rounds, teamStats, playerStats, links};
}

const body = JSON.stringify(mockData());
const types = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html'};
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/stats')) {
    const ok = req.headers.authorization === 'Basic ' + Buffer.from('basketball:' + PASSWORD).toString('base64');
    res.writeHead(ok ? 200 : 401, {'content-type': 'application/json'});
    return res.end(ok ? body : '{"error":"Mot de passe incorrect"}');
  }
  const file = path.join(root, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'content-type': types[path.extname(file)] ?? 'application/octet-stream'});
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
const failures = [];
const fail = msg => { failures.push(msg); console.error('ÉCHEC', msg); };
const browser = await chromium.launch();
try {
  for (const viewport of [{width: 1400, height: 1000}, {width: 390, height: 844}]) {
    const page = await browser.newPage({viewport});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Le 401 du test « mauvais mot de passe » est attendu.
    page.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    await page.goto(base);
    await page.fill('#password', 'faux');
    await page.click('#login-form button');
    await page.waitForFunction(() => document.querySelector('#login-error').textContent.includes('incorrect'));
    await page.fill('#password', PASSWORD);
    await page.click('#login-form button');
    await page.waitForSelector('#dashboard:not([hidden])');
    const tabs = await page.$$eval('[data-tab]', b => b.map(x => x.dataset.tab));
    for (const tab of tabs) {
      await page.click(`[data-tab="${tab}"]`);
      await page.waitForTimeout(120);
      const text = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(text)) fail(`${viewport.width}px · ${tab} : valeur invalide affichée`);
      if (text.trim().length < 40) fail(`${viewport.width}px · ${tab} : contenu vide`);
      // Parcourt les premières options de chaque filtre.
      for (const id of await page.$$eval('#filters select', s => s.map(x => x.id))) {
        const values = await page.$$eval(`#${id} option`, o => o.map(x => x.value)).catch(() => []);
        for (const v of values.slice(0, 3)) { if (await page.$(`#${id}`)) await page.selectOption(`#${id}`, v); }
      }
      const t2 = await page.textContent('#content');
      if (/NaN|undefined|Infinity|\[object/.test(t2)) fail(`${viewport.width}px · ${tab} (après filtres) : valeur invalide affichée`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fail(`${viewport.width}px · ${tab} : débordement horizontal de ${overflow}px`);
    }
    // L'état est conservé dans l'URL.
    await page.click('[data-tab="stats"]');
    if (!(await page.evaluate(() => location.hash)).includes('tab=stats')) fail('état non conservé dans l’URL');
    for (const e of errors) fail(`${viewport.width}px · erreur JS : ${e}`);
    console.log(`${viewport.width}px : ${tabs.length} onglets parcourus`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error(failures.length + ' échec(s)'); process.exit(1); }
console.log('Smoke test OK');
