// Cartes à partager sur les réseaux (format portrait 1080 × 1350, Instagram et Facebook).
// Charte HoopSalla : bandeau bleu nuit avec le ballon en filigrane, corps « glace », logos des clubs, chiffres rouges.
// Dessinées dans un canvas à partir des données affichées, puis partagées (mobile) ou téléchargées.
const W = 1080, H = 1350, NAVY = '#0a1530', RED = '#e8203a', MUTED = '#5b6270', RULE = '#d9dfeb', ICE = '#f3f5f9', FADED = '#8b94a8', PALE = '#c3cce0', ACCENT = '#d0142d';

// Adresse publique imprimée sur les cartes, même quand le partage part d'un aperçu Vercel.
const SITE = 'hoopsalla.xyz';

// Symbole de la marque (« Ballon H ») sur le bandeau bleu nuit, dans un carré de côté `size`.
function drawMark(ctx, x, y, size, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(size / 200, size / 200);
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(100, 100, 92, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = 17; ctx.stroke(new Path2D('M38 14Q96 100 38 186M162 14Q104 100 162 186M66 100H134'));
  ctx.restore();
}

const HEAD = '"Barlow Condensed", Cairo, Arial, sans-serif', BODY = 'Barlow, Cairo, Arial, sans-serif', PAD = 72;
const isArabic = s => /[\u0600-\u06ff]/.test(String(s));

// Pinceau d'une carte : `x` part du bord de lecture (gauche en français et anglais, droite en arabe).
function pen(ctx, rtl) {
  const X = x => rtl ? W - x : x;
  const font = (weight, size, family) => { ctx.font = `${weight} ${size}px ${family}`; };
  return {
    rtl, X,
    // Texte réduit (jusqu'à 60 %) puis coupé s'il dépasse `max`.
    text(value, x, y, {size = 32, weight = 700, family = BODY, color = NAVY, align = 'start', max = W - 2 * PAD} = {}) {
      // En arabe, chaque segment garde son sens de lecture (« DSG · 25 نقاط »).
      let s = String(value), z = size; if (isArabic(s)) s = s.split(' · ').map(x => '\u2068' + x + '\u2069').join(' · ');
      ctx.direction = isArabic(s) ? 'rtl' : 'ltr'; ctx.fillStyle = color;
      ctx.textAlign = align === 'center' ? 'center' : (align === 'start') === !rtl ? 'left' : 'right';
      font(weight, z, family); while (ctx.measureText(s).width > max && z > size * .6) font(weight, --z, family);
      while (ctx.measureText(s).width > max && s.length > 1) s = s.replace(/.…?\u2069?$/u, '') + '…';
      ctx.fillText(s, X(x), y);
      return ctx.measureText(s).width;
    },
    box(x, y, w, h, color, radius = 0) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(rtl ? W - x - w : x, y, w, h, radius); ctx.fill(); },
  };
}

// Logo d'un club dans un disque blanc cerclé, ou son code sur sa couleur si le logo manque. `cx` est absolu.
function drawCrest(ctx, team, cx, cy, d, ring = RULE) {
  const {code, color = NAVY, image} = team ?? {};
  ctx.save();
  ctx.fillStyle = image ? '#ffffff' : color; ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = ring; ctx.lineWidth = Math.max(2, d / 40); ctx.stroke();
  if (image) {
    const k = d * .7 / Math.hypot(image.naturalWidth, image.naturalHeight) * 1.28, w = image.naturalWidth * k, h = image.naturalHeight * k;
    ctx.beginPath(); ctx.arc(cx, cy, d / 2 - 2, 0, 2 * Math.PI); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(image, cx - w / 2, cy - h / 2, w, h);
  } else { ctx.fillStyle = '#ffffff'; ctx.direction = 'ltr'; ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(d * .32)}px ${HEAD}`; ctx.fillText(String(code ?? '').slice(0, 4), cx, cy + d * .11); }
  ctx.restore();
}

// Logos chargés avant de dessiner. Un logo du site est lu sur la même origine ; un logo illisible laisse le code du club.
function loadLogo(url) {
  if (!url) return Promise.resolve(null);
  let src = url; try { const u = new URL(url); if (u.hostname.endsWith(SITE)) src = u.pathname; } catch { return Promise.resolve(null); }
  return new Promise(done => {
    const img = new Image(), end = v => { clearTimeout(timer); done(v); }, timer = setTimeout(() => end(null), 4000);
    img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer'; img.onload = () => end(img.naturalWidth ? img : null); img.onerror = () => end(null); img.src = src;
  });
}

// ---- Corps des cartes, entre TOP et BOTTOM ----
const TOP = 420, BOTTOM = H - 160;

// Résultats [{home, away, homeScore, awayScore}] ou pronostics [{home, away, pick: 'home'|'away', label, when}].
function drawGames(ctx, p, games) {
  const step = Math.min(132, (BOTTOM - TOP - 20) / games.length), d = Math.min(98, step - 22), y0 = TOP + (BOTTOM - TOP - step * games.length) / 2;
  games.forEach((g, i) => {
    const mid = y0 + step * (i + .5), picks = g.pick != null, played = g.homeScore != null && g.awayScore != null;
    const homeWins = picks ? g.pick === 'home' : !played || g.homeScore >= g.awayScore, awayWins = picks ? g.pick === 'away' : !played || g.awayScore >= g.homeScore;
    if (i) p.box(PAD, y0 + step * i - 1, W - 2 * PAD, 2, RULE);
    for (const [team, wins, side] of [[g.home, homeWins, 0], [g.away, awayWins, 1]]) {
      const at = x => side ? W - x : x;
      ctx.globalAlpha = wins ? 1 : picks ? .4 : .75; drawCrest(ctx, team, p.X(at(PAD + d / 2)), mid, d); ctx.globalAlpha = 1;
      p.text(team.code, at(PAD + d + 22), mid + 20, {size: 58, weight: 800, family: HEAD, color: wins ? NAVY : FADED, align: side ? 'end' : 'start', max: 170});
    }
    if (picks) {
      p.box(W / 2 - 130, mid - 42, 260, 58, RED, 29);
      p.text(g.label, W / 2, mid, {size: 38, weight: 800, family: HEAD, color: '#ffffff', align: 'center', max: 230});
      p.text(g.when ?? '', W / 2, mid + 46, {size: 23, weight: 600, color: MUTED, align: 'center', max: 280});
    } else if (played) {
      p.text(g.homeScore, W / 2 - 24, mid + 24, {size: 68, weight: 800, family: HEAD, color: homeWins ? ACCENT : FADED, align: 'end'});
      p.text(g.awayScore, W / 2 + 24, mid + 24, {size: 68, weight: 800, family: HEAD, color: awayWins ? ACCENT : FADED});
      p.box(W / 2 - 8, mid - 2, 16, 5, FADED, 2);
    } else p.text('—', W / 2, mid + 20, {size: 50, color: FADED, align: 'center'});
  });
}

// Classement [{team, w, l, diff}], ligne rouge sous les qualifiés. columns = [victoires, défaites, différentiel].
function drawTable(ctx, p, {rows, cut, columns, cutLabel}) {
  const y0 = TOP + 44, step = Math.min(96, (BOTTOM - y0 - 8) / rows.length), d = Math.min(64, step - 8), cols = [W - PAD - 250, W - PAD - 165, W - PAD - 48];
  columns.forEach((c, i) => p.text(c, cols[i], TOP + 24, {size: 24, weight: 700, color: MUTED, align: 'center'}));
  rows.forEach((r, i) => {
    const top = y0 + step * i, mid = top + step / 2, first = i === 0, on = first ? '#ffffff' : NAVY;
    if (first) p.box(PAD - 24, top + 1, W - 2 * PAD + 48, step - 2, NAVY, 16);
    else if (i > 1) p.box(PAD, top - 1, W - 2 * PAD, i === cut ? 4 : 2, i === cut ? RED : RULE);
    p.text(i + 1, PAD + 22, mid + 14, {size: 40, weight: 800, family: HEAD, color: first ? '#ffffff' : i < cut ? ACCENT : FADED, align: 'center'});
    drawCrest(ctx, r.team, p.X(PAD + 100), mid, d);
    p.text(r.team.code, PAD + 152, mid + 16, {size: 46, weight: 800, family: HEAD, color: on});
    p.text(r.w, cols[0], mid + 15, {size: 42, weight: 800, family: HEAD, color: on, align: 'center'});
    p.text(r.l, cols[1], mid + 15, {size: 42, weight: 700, family: HEAD, color: first ? PALE : MUTED, align: 'center'});
    p.text(r.diff, cols[2], mid + 13, {size: 34, weight: 700, color: first ? PALE : MUTED, align: 'center'});
    if (i === cut - 1 && cutLabel) p.text(cutLabel, W / 2 + 20, mid + 11, {size: 24, weight: 700, color: ACCENT, align: 'center', max: 260});
  });
}

// Joueurs classés [{team, name, sub, value}] : le premier sur un panneau bleu nuit, les suivants en lignes.
function drawRanking(ctx, p, {rows, unit}) {
  const [first, ...rest] = rows, big = 230, y1 = TOP + 24;
  p.box(PAD - 24, y1, W - 2 * PAD + 48, big, NAVY, 24);
  drawCrest(ctx, first.team, p.X(PAD + 92), y1 + big / 2, 170);
  p.text(first.name, PAD + 204, y1 + 112, {size: 60, weight: 800, family: HEAD, color: '#ffffff', max: 520});
  p.text(first.sub, PAD + 204, y1 + 162, {size: 29, weight: 600, color: PALE, max: 520});
  p.text(first.value, W - PAD - 72, y1 + 144, {size: 124, weight: 800, family: HEAD, color: RED, align: 'center', max: 170});
  p.text(unit, W - PAD - 72, y1 + 186, {size: 25, weight: 700, color: PALE, align: 'center', max: 170});
  const y2 = y1 + big + 14, step = Math.min(142, (BOTTOM - y2 - 6) / Math.max(rest.length, 1));
  rest.forEach((r, i) => {
    const mid = y2 + step * (i + .5);
    if (i) p.box(PAD, y2 + step * i - 1, W - 2 * PAD, 2, RULE);
    p.text(i + 2, PAD + 12, mid + 17, {size: 48, weight: 800, family: HEAD, color: FADED, align: 'center'});
    drawCrest(ctx, r.team, p.X(PAD + 96), mid, Math.min(98, step - 24));
    p.text(r.name, PAD + 168, mid + 2, {size: 40, weight: 700, max: 600});
    p.text(r.sub, PAD + 168, mid + 38, {size: 26, weight: 500, color: MUTED, max: 600});
    p.text(r.value, W - PAD - 48, mid + 22, {size: 68, weight: 800, family: HEAD, color: ACCENT, align: 'center', max: 120});
  });
}

// Joueur seul : {team, main: [valeur, libellé, rang?], stats: [[valeur, libellé, rang?]…]} (6 tuiles au plus).
function drawPlayer(ctx, p, {team, main, stats}) {
  const y1 = TOP + 24, big = stats.length > 3 ? 330 : 400;
  p.box(PAD - 24, y1, W - 2 * PAD + 48, big, NAVY, 24);
  drawCrest(ctx, team, p.X(PAD + 160), y1 + big / 2, 256);
  const cx = W - PAD - 270, dy = (big - 330) / 2;
  p.text(main[0], cx, y1 + 188 + dy, {size: 210, weight: 800, family: HEAD, color: RED, align: 'center', max: 460});
  p.text(main[1], cx, y1 + 246 + dy, {size: 38, weight: 700, color: '#ffffff', align: 'center', max: 500});
  if (main[2]) p.text(main[2], cx, y1 + 290 + dy, {size: 27, weight: 600, color: PALE, align: 'center', max: 500});
  const list = stats.slice(0, 6), n = list.length === 4 ? 2 : Math.min(3, list.length), lines = Math.ceil(list.length / n), gap = 20, y2 = y1 + big + gap;
  const w = (W - 2 * PAD + 48 - gap * (n - 1)) / n, h = Math.min(lines > 1 ? 230 : 280, (BOTTOM - y2 - 16 - gap * (lines - 1)) / lines);
  list.forEach(([value, label, rank], i) => {
    const x = PAD - 24 + (i % n) * (w + gap), y = y2 + Math.floor(i / n) * (h + gap), mid = x + w / 2;
    p.box(x, y, w, h, '#ffffff', 20);
    p.text(value, mid, y + h * .5, {size: lines > 1 ? 84 : 116, weight: 800, family: HEAD, align: 'center', max: w - 24});
    p.text(label, mid, y + h * .5 + (lines > 1 ? 42 : 54), {size: lines > 1 ? 28 : 34, weight: 700, color: MUTED, align: 'center', max: w - 24});
    if (rank && lines > 1) p.text(rank, mid, y + h * .5 + 78, {size: 24, weight: 700, color: ACCENT, align: 'center', max: w - 24});
  });
}

// Demi-terrain « bleu nuit » avec cinq joueurs : [{name, team}].
function drawCourt(ctx, players) {
  const S = 3, x0 = (W - 300 * S) / 2, y0 = TOP + 16;
  ctx.save(); ctx.translate(x0, y0); ctx.scale(S, S);
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.roundRect(0, 0, 300, 250, 10); ctx.fill(); ctx.clip();
  ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 2; ctx.stroke(new Path2D('M100 250V146H200V250M22 250V194A128 128 0 0 1 278 194V250M114 146A36 36 0 0 1 186 146'));
  ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(150, 228, 7, 0, 2 * Math.PI); ctx.stroke();
  ctx.restore();
  const p = pen(ctx, false);
  [[150, 38], [58, 84], [242, 84], [92, 166], [208, 166]].forEach(([x, y], i) => {
    const j = players[i]; if (!j) return;
    const cx = x0 + x * S, cy = y0 + y * S;
    drawCrest(ctx, j.team, cx, cy, 148, '#ffffff');
    p.text(j.name, cx, cy + 118, {size: 42, weight: 800, family: HEAD, color: '#ffffff', align: 'center', max: 300});
  });
}

const teamsOf = card => [...(card.games ?? []).flatMap(g => [g.home, g.away]), ...(card.table?.rows ?? []).map(r => r.team), ...(card.ranking?.rows ?? []).map(r => r.team), ...(card.court ?? []).map(j => j.team), card.player?.team].filter(Boolean);

// card = {title, subtitle, eyebrow, note?, slogan, rtl?} + un corps : games, table, ranking, player ou court.
// Une équipe = {code, color, logo?} (logo : adresse publiée, droits vérifiés).
export async function drawCard(card) {
  // Les polices de la carte ne servent pas toutes à la page : on les charge avant de dessiner, arabe compris.
  const latin = ['800 48px Outfit', '700 40px "Barlow Condensed"', '800 84px "Barlow Condensed"', '500 26px Barlow', '600 24px Barlow', '700 30px Barlow'], arabic = ['600 24px Cairo', '700 30px Cairo', '800 60px Cairo'];
  try { await Promise.all([...latin.map(f => document.fonts.load(f)), ...(card.rtl ? arabic.map(f => document.fonts.load(f, 'هوب سلة')) : [])]); await document.fonts.ready; } catch {}
  const teams = teamsOf(card), urls = [...new Set(teams.map(x => x.logo).filter(Boolean))], images = new Map(await Promise.all(urls.map(async u => [u, await loadLogo(u)])));
  for (const x of teams) x.image = images.get(x.logo) ?? null;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), p = pen(ctx, Boolean(card.rtl));
  ctx.fillStyle = ICE; ctx.fillRect(0, 0, W, H);
  // Bandeau bleu nuit, ballon en filigrane du côté opposé au texte.
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 400); ctx.clip(); ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, 400);
  drawMark(ctx, p.rtl ? -170 : W - 430, -100, 600, .3); ctx.restore();
  // Signature : symbole et nom toujours dans cet ordre.
  ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = '800 56px Outfit, Arial, sans-serif';
  const nameW = ctx.measureText('hoopsalla').width, x0 = p.rtl ? W - PAD - nameW - 88 : PAD;
  ctx.fillText('hoopsalla', x0 + 88, 114); drawMark(ctx, x0, 60, 72);
  p.text(card.eyebrow ?? '', W - PAD, 108, {size: 26, weight: 700, color: '#ffffff', align: 'end', max: 380});
  p.text(String(card.title).toUpperCase(), PAD, 274, {size: card.rtl ? 86 : 112, weight: 800, family: HEAD, color: '#ffffff'});
  p.text(card.subtitle ?? '', PAD, 340, {size: 34, weight: 700, color: PALE});
  if (card.games?.length) drawGames(ctx, p, card.games.slice(0, 8));
  else if (card.table) drawTable(ctx, p, card.table);
  else if (card.ranking) drawRanking(ctx, p, card.ranking);
  else if (card.player) drawPlayer(ctx, p, card.player);
  else if (card.court) drawCourt(ctx, card.court);
  if (card.note) p.text(card.note, W / 2, H - 122, {size: 24, weight: 600, color: MUTED, align: 'center'});
  // Pied bleu nuit : adresse du site et slogan de la marque.
  ctx.fillStyle = NAVY; ctx.fillRect(0, H - 96, W, 96); ctx.fillStyle = RED; ctx.fillRect(0, H - 96, W, 6);
  p.text(SITE, PAD, H - 32, {size: 40, weight: 800, color: '#ffffff'});
  p.text(card.slogan ?? '', W - PAD, H - 33, {size: 30, weight: 700, color: PALE, align: 'end', max: 560});
  return new Promise(res => c.toBlob(res, 'image/png'));
}

// Partage natif quand le navigateur sait partager un fichier (mobile), sinon téléchargement.
export async function shareCard(card, filename) {
  const blob = await drawCard(card);
  if (!blob) throw Error('Image indisponible');
  const file = new File([blob], filename, {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) {
    try { await navigator.share({files: [file], title: card.title}); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}
