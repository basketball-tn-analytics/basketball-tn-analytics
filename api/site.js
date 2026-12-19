// GET /api/site : réglages publics (publicité, contact, mesure d'audience). Sans authentification, mis en cache.
// GET /api/site?file=ads.txt : contenu de /ads.txt (réécriture dans vercel.json).
'use strict';
const {siteConfig, adsTxt} = require('./_lib/site.js');

module.exports = function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed'});
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
  const q = new URL(req.url, 'http://local').searchParams;
  if (q.get('file') === 'ads.txt') {
    const txt = adsTxt();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return txt ? res.status(200).send(txt) : res.status(404).send('');
  }
  return res.status(200).json(siteConfig());
};
