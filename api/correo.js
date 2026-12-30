/* ============================================================
   POST /api/correo { dominio } → { ok, motivo, sugerencia }
   ¿Ese dominio recibe correo? Lo usa public/correo.js antes de crear
   una cuenta. Solo viaja el dominio ("gmail.com"), nunca el correo
   completo del cliente. La regla vive en lib/correo.js.
   ============================================================ */
const { revisaDominio } = require('../lib/correo');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método no permitido.' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  try {
    return res.status(200).json(await revisaDominio(String((b && b.dominio) || '').slice(0, 260)));
  } catch (e) {
    console.error('correo:', e.message);
    return res.status(200).json({ ok: true, motivo: null, sugerencia: null }); // una falla nuestra no frena a nadie
  }
};
