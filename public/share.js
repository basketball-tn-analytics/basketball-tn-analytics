// Cartes à partager sur les réseaux (format portrait 1080 × 1350, Instagram et Facebook).
// Dessinées dans un canvas à partir des données affichées, puis partagées (mobile) ou téléchargées.
const W = 1080, H = 1350, NAVY = '#0a1530', RED = '#e8203a', INK = '#0a1530', MUTED = '#5b6270', RULE = '#e1e4e8';

// Adresse publique imprimée sur les cartes, même quand le partage part d'un aperçu Vercel.
const SITE = 'hoopsalla.xyz';

// Symbole de la marque (« Ballon H ») sur le bandeau bleu nuit, dans un carré de côté `size`.
function drawMark(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 200, size / 200);
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(100, 100, 92, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = 17; ctx.stroke(new Path2D('M38 14Q96 100 38 186M162 14Q104 100 162 186M66 100H134'));
  ctx.restore();
}

function fit(ctx, text, max) {
  let t = String(text);
  while (ctx.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…';
  return t;
}

// Demi-terrain « bleu nuit » avec cinq joueurs : [{name, team, color}].
function drawCourt(ctx, players) {
  const S = 3, x0 = 90, y0 = 420;
  ctx.save(); ctx.translate(x0, y0); ctx.scale(S, S);
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.roundRect(0, 0, 300, 250, 12); ctx.fill(); ctx.clip();
  ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 2; ctx.stroke(new Path2D('M100 250V146H200V250M22 250V194A128 128 0 0 1 278 194V250M114 146A36 36 0 0 1 186 146'));
  ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(150, 228, 7, 0, 2 * Math.PI); ctx.stroke();
  ctx.textAlign = 'center';
  [[150, 44], [62, 90], [238, 90], [96, 172], [204, 172]].forEach(([x, y], i) => {
    const p = players[i]; if (!p) return;
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, 22, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 13px "Barlow Condensed", Cairo, Arial, sans-serif'; ctx.fillText(String(p.team).slice(0, 4), x, y + 5);
    ctx.font = '700 13px Barlow, Cairo, Arial, sans-serif'; ctx.fillText(fit(ctx, p.name, 96), x, y + 40);
  });
  ctx.restore();
}

// card = {eyebrow, title, subtitle, rows: [{left, sub?, right, strong?}], court?, note?, slogan?}
export async function drawCard(card) {
  // Les polices de la carte ne servent pas toutes à la page (Outfit en arabe, par exemple) : on les charge avant de dessiner.
  try { await Promise.all(['800 48px Outfit', '800 84px "Barlow Condensed"', '500 26px Barlow', '600 24px Barlow', '700 30px Barlow'].map(f => document.fonts.load(f))); await document.fonts.ready; } catch {}
  const arabic = /[\u0600-\u06ff]/.test(card.title);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  // Bandeau « bleu nuit » de la marque.
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, 196);
  drawMark(ctx, 72, 54, 88);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = '800 48px Outfit, Cairo, Arial, sans-serif'; ctx.fillText('hoopsalla', 184, 96);
  ctx.fillStyle = '#c3cce0'; ctx.font = '600 24px Barlow, Cairo, Arial, sans-serif'; ctx.fillText(card.eyebrow ?? 'PRO A · TUNISIE', 184, 132);
  ctx.fillStyle = RED; ctx.font = '700 30px Barlow, Cairo, Arial, sans-serif'; ctx.fillText(fit(ctx, card.subtitle ?? '', W - 144), 72, 262);
  ctx.fillStyle = INK; ctx.font = (arabic ? '800 60px' : '800 84px') + ' "Barlow Condensed", Cairo, Arial, sans-serif'; ctx.fillText(fit(ctx, String(card.title).toUpperCase(), W - 144), 72, arabic ? 336 : 348);
  ctx.fillStyle = INK; ctx.fillRect(72, 384, W - 144, 6);
  if (card.court) drawCourt(ctx, card.court);
  const rows = card.rows.slice(0, 8), top = 420, step = Math.min(110, (H - 200 - top) / Math.max(rows.length, 1));
  rows.forEach((r, i) => {
    const y = top + i * step;
    if (i) { ctx.fillStyle = RULE; ctx.fillRect(72, y, W - 144, 2); }
    const mid = y + step / 2;
    ctx.fillStyle = r.strong ? INK : '#2a2f38'; ctx.font = (r.strong ? '700 ' : '600 ') + '40px Barlow, Cairo, Arial, sans-serif';
    ctx.textAlign = 'right'; const rw = ctx.measureText(String(r.right)).width; ctx.fillText(String(r.right), W - 72, mid + (r.sub ? 0 : 14));
    ctx.textAlign = 'left'; ctx.fillText(fit(ctx, r.left, W - 144 - rw - 40), 72, mid + (r.sub ? 0 : 14));
    if (r.sub) { ctx.fillStyle = MUTED; ctx.font = '500 26px Barlow, Cairo, Arial, sans-serif'; ctx.fillText(fit(ctx, r.sub, W - 144 - rw - 40), 72, mid + 36); }
  });
  ctx.fillStyle = RULE; ctx.fillRect(72, H - 150, W - 144, 2);
  ctx.fillStyle = MUTED; ctx.font = '500 26px Barlow, Cairo, Arial, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(fit(ctx, card.note ?? 'Stats officielles FIBA · feuilles de match', W - 144), 72, H - 100);
  ctx.fillStyle = NAVY; ctx.font = '700 28px Barlow, Cairo, Arial, sans-serif'; ctx.fillText(SITE, 72, H - 60);
  // Slogan de marque, à droite de l'adresse du site.
  ctx.textAlign = 'right'; ctx.fillStyle = RED; ctx.fillText(card.slogan ?? 'Le basket tunisien en chiffres', W - 72, H - 60); ctx.textAlign = 'left';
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
