/* ============================================================
   POST /api/crear-cuenta
   El último paso de una compra sin cuenta (lib/invitado.js): el
   cliente YA PAGÓ y aquí le pone contraseña y teléfono a su cuenta.

   Tres entradas, según de dónde viene:
     { via: 'stripe', session_id }                    regreso de la tarjeta
     { via: 'mp', u, k, preapproval_id?, payment_id? } regreso de Mercado Pago
     { via: 'alta', email }                            alta normal que chocó con
                                                       una cuenta pendiente
   Con tarjeta, el correo se escribió en Stripe y pudo salir mal: aquí
   se acepta `email` para corregirlo ANTES de fijar la cuenta (cambia
   en la cuenta y en el cliente de Stripe; nunca a uno que ya tenga
   cuenta).
   Sin `password` solo informa: { ok, email, estado, pagado }.
   Con `password` + `telefono` fija la cuenta y regresa { ok, email };
   el navegador inicia sesión enseguida con esa contraseña.

   Seguridad: solo se toca una cuenta PENDIENTE (la creó el servidor y
   nadie le ha puesto contraseña), y solo con la prueba de un pago
   hecho con ese correo —la sesión de Stripe pagada, o el enlace de
   Mercado Pago más su cobro aprobado—. Una cuenta normal nunca cambia
   de contraseña aquí. La vía 'alta' es para quien dejó su correo en
   Mercado Pago, no pagó y después quiere registrarse: se permite solo
   si esa cuenta no tiene NINGÚN acceso (equivale a un alta nueva);
   si ya tiene una compra, entra por "olvidé mi contraseña".
   ============================================================ */
const Stripe = require('stripe');
const { getAdmin } = require('../lib/supabaseAdmin');
const { rechazoDe } = require('../lib/correo');
const { limpia, esPendiente, buscaPorCorreo, usuarioPorId, fijaCuenta, claimDe } = require('../lib/invitado');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

const TEL = /^\+\d{8,15}$/;

/* ¿El cobro de Mercado Pago que respalda este enlace está pagado?
   Suscripción: el preapproval guardado con el enlace, autorizado.
   Pago único: el payment_id del regreso, aprobado y de ESTE usuario. */
async function pagadoMp(user, claim, body) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return false;
  const h = { Authorization: `Bearer ${token}` };
  if (claim.pre) {
    const r = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(claim.pre)}`, { headers: h });
    if (!r.ok) return false;
    const pre = await r.json();
    return pre.status === 'authorized' && String(pre.external_reference || '').startsWith(user.id + ':');
  }
  const pid = String(body.payment_id || '').trim();
  if (!/^\d{5,20}$/.test(pid)) return false;
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${pid}`, { headers: h });
  if (!r.ok) return false;
  const pay = await r.json();
  return pay.status === 'approved' && String(pay.external_reference || '').startsWith(user.id + ':');
}

async function tieneAcceso(userId) {
  const { data, error } = await getAdmin().from('entitlements').select('plan').eq('user_id', userId).limit(1);
  if (error) throw error;
  return !!(data && data.length);
}

module.exports = async function handler(req, res) {
  require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};
    const via = String(body.via || '');

    /* ---- quién es y si su pago está hecho ---- */
    let user = null, pagado = false, sesion = null;
    if (via === 'stripe') {
      const sid = String(body.session_id || '');
      if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ error: 'Enlace inválido.' });
      const session = sesion = await stripe.checkout.sessions.retrieve(sid);
      const meta = session.metadata || {};
      if (!meta.guest) return res.status(400).json({ error: 'Enlace inválido.' });
      pagado = session.payment_status === 'paid';
      if (!pagado) return res.status(402).json({ error: 'Todavía no vemos tu pago.', pagado: false });
      /* La cuenta la deja lista stripe-capture o el webhook; aquí solo
         se busca. Debe ser la del correo de ESTE pago. */
      const email = limpia((session.customer_details && session.customer_details.email) || session.customer_email);
      /* el user_id de una compra de invitado solo lo escribe el servidor
         (lib/invitado); con él la cuenta es la suya aunque ya haya
         corregido el correo */
      user = (meta.user_id && await usuarioPorId(meta.user_id)) || await buscaPorCorreo(email);
      if (!user) return res.status(409).json({ error: 'Tu pago se está activando. Intenta de nuevo en unos segundos.', reintenta: true });
    } else if (via === 'mp') {
      const u = String(body.u || '');
      if (!/^[0-9a-f-]{36}$/i.test(u) || !body.k) return res.status(400).json({ error: 'Enlace inválido.' });
      user = await usuarioPorId(u);
      if (!user) return res.status(400).json({ error: 'Enlace inválido.' });
      if (esPendiente(user)) {
        const claim = claimDe(user, String(body.k));
        if (!claim) return res.status(400).json({ error: 'Enlace inválido.' });
        pagado = await pagadoMp(user, claim, body);
      } else {
        /* ya le puso contraseña (o el enlace es viejo): que inicie sesión */
        return res.status(200).json({ ok: true, email: user.email, estado: 'existente', pagado: true });
      }
    } else if (via === 'alta') {
      user = await buscaPorCorreo(body.email);
      /* Mismo mensaje exista o no, para no decir qué correos tienen cuenta
         más de lo que ya dice el alta normal. */
      const NO = { error: 'Ese correo ya tiene cuenta. Si no recuerdas tu contraseña, usa "¿Olvidaste tu contraseña?".', existente: true };
      if (!user || !esPendiente(user)) return res.status(409).json(NO);
      if (await tieneAcceso(user.id)) return res.status(409).json(NO);
      pagado = false;
    } else {
      return res.status(400).json({ error: 'Enlace inválido.' });
    }

    const estado = esPendiente(user) ? 'nueva' : 'existente';

    /* ---- solo informar ---- */
    if (body.password == null) {
      return res.status(200).json({ ok: true, email: user.email, estado, pagado });
    }

    /* ---- fijar la cuenta ---- */
    if (estado !== 'nueva') {
      return res.status(409).json({ error: 'Ese correo ya tiene cuenta. Inicia sesión.', existente: true, email: user.email });
    }
    if (via === 'mp' && !pagado) {
      return res.status(402).json({ error: 'Todavía no vemos tu pago.', pagado: false });
    }
    const password = String(body.password || '');
    const telefono = String(body.telefono || '').trim();
    if (password.length < 6) return res.status(400).json({ error: 'Tu contraseña debe tener al menos 6 caracteres.' });
    if (password.length > 72) return res.status(400).json({ error: 'Tu contraseña es demasiado larga.' });
    if (!TEL.test(telefono)) return res.status(400).json({ error: 'Escribe un teléfono válido.' });

    /* ---- correo corregido ---- */
    const correo = via === 'stripe' && body.email ? limpia(body.email) : limpia(user.email);
    const cambia = correo !== limpia(user.email);
    const OCUPADO = { error: 'Ese correo ya tiene cuenta. Escribe otro, o mándanos mensaje en Instagram (@dattip.ai) y pasamos tu compra a esa cuenta.' };
    if (via === 'stripe') {
      const mal = await rechazoDe(correo);
      if (mal) return res.status(400).json({ error: mal });
    }
    if (cambia) {
      if (await buscaPorCorreo(correo)) return res.status(409).json(OCUPADO);
      /* Primero Stripe: la sesión debe apuntar a la cuenta por id (ya no
         va a coincidir por correo) y el cliente de Stripe lleva el correo
         nuevo, que es como se le encuentra para cancelar. Si algo de esto
         falla, no se cambia nada y el cliente reintenta. */
      if ((sesion.metadata || {}).user_id !== user.id) await stripe.checkout.sessions.update(sesion.id, { metadata: { user_id: user.id } });
      const cus = typeof sesion.customer === 'string' ? sesion.customer : (sesion.customer && sesion.customer.id);
      if (cus) await stripe.customers.update(cus, { email: correo });
    }

    try { await fijaCuenta(user.id, { password, telefono, email: cambia ? correo : undefined }); }
    catch (e) {
      if (cambia && (e.code === 'email_exists' || /already been registered/i.test(e.message || ''))) return res.status(409).json(OCUPADO);
      throw e;
    }
    console.log('crear-cuenta: cuenta lista', user.id, via, cambia ? '(correo corregido)' : '');
    return res.status(200).json({ ok: true, email: correo });
  } catch (e) {
    console.error('crear-cuenta:', e);
    const debil = /password/i.test((e && e.message) || '');
    return res.status(debil ? 400 : 500).json({ error: debil ? 'Esa contraseña no sirve. Prueba con otra más larga.' : 'No se pudo crear tu cuenta. Intenta de nuevo.' });
  }
};
