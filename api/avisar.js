// Envía avisos al celular. Solo lo pueden usar cuentas de Court OS (token de Firebase).
const crypto = require('crypto');
const webpush = require('web-push');
const PROYECTO = 'courtos-e6762';
const PUBLICA = 'BJh6PSCyT-ctZAQVjYbaT0x9kJvO1JIsQECO5ApwTYTlL-Lx-X9O0fyG3cpbKFK4BFJoF79didy9qvAxGR4GFzk';  // la misma de avisos.js
// Solo servicios de notificaciones conocidos, para que no sirva para llamar a otras direcciones.
const SERVICIOS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

let certs = null, vence = 0;
async function usuario(token) {
  const [h, p, f] = String(token || '').split('.');
  if (!f) return null;
  const cab = JSON.parse(Buffer.from(h, 'base64url')), datos = JSON.parse(Buffer.from(p, 'base64url'));
  if (!certs || Date.now() > vence) {
    certs = await (await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com')).json();
    vence = Date.now() + 3600000;
  }
  const ahora = Date.now() / 1000;
  if (cab.alg !== 'RS256' || !certs[cab.kid] || datos.aud !== PROYECTO || datos.iss !== 'https://securetoken.google.com/' + PROYECTO || !(datos.exp > ahora) || !datos.sub) return null;
  return crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), certs[cab.kid], Buffer.from(f, 'base64url')) ? datos.sub : null;
}
function valida(s) {
  try { const u = new URL(s.endpoint); return u.protocol === 'https:' && SERVICIOS.test(u.hostname) && !!(s.keys && s.keys.p256dh && s.keys.auth); }
  catch (e) { return false; }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.VAPID_PRIVADA) return res.status(503).json({ error: 'Falta VAPID_PRIVADA en Vercel' });
  const uid = await usuario(String(req.headers.authorization || '').replace(/^Bearer /, '')).catch(() => null);
  if (!uid) return res.status(401).end();
  const b = req.body || {}, subs = (Array.isArray(b.subs) ? b.subs : []).filter(valida).slice(0, 500);
  const url = /^\/(?!\/)/.test(b.url || '') ? b.url : '/';
  const carga = JSON.stringify({ titulo: String(b.titulo || 'Court OS').slice(0, 80), texto: String(b.texto || '').slice(0, 160), url });
  webpush.setVapidDetails('https://court-os-chi.vercel.app', PUBLICA, process.env.VAPID_PRIVADA.trim());
  const r = await Promise.allSettled(subs.map(s => webpush.sendNotification(s, carga, { TTL: 86400 })));
  res.status(200).json({ enviados: r.filter(x => x.status === 'fulfilled').length, total: subs.length });
};
module.exports.valida = valida;
module.exports.usuario = usuario;
