/* ============================================================
   COMPRA SIN CUENTA (24-dic-2026, lo pidió el dueño): la cuenta se
   crea DESPUÉS de pagar, no antes.

   Cómo queda cada pasarela:
   - Tarjeta (Stripe): el invitado paga sin dar nada al sitio; el
     correo lo escribe en Stripe. Al volver (stripe-capture) o cuando
     Stripe avisa (stripe-webhook) se busca o se crea la cuenta de ese
     correo y ahí se otorga el acceso.
   - Mercado Pago: su suscripción exige un correo ANTES de cobrar, así
     que el invitado solo escribe su correo (sin contraseña ni
     teléfono). Con él se crea la cuenta "pendiente" y todo lo demás
     —external_reference, webhook, renovaciones— sigue igual.

   Una cuenta PENDIENTE (app_metadata.pendiente) es una que creó el
   servidor y a la que su dueño todavía no le pone contraseña. Solo
   esas se pueden "reclamar" en api/crear-cuenta.js, y solo con la
   prueba de un pago. Una cuenta normal JAMÁS se toca desde aquí: si
   el correo de la compra ya tenía cuenta, el acceso se le otorga y el
   cliente entra con su contraseña de siempre.
   ============================================================ */
const crypto = require('crypto');
const { getAdmin } = require('./supabaseAdmin');

const limpia = e => String(e || '').trim().toLowerCase();
const correoValido = e => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const esPendiente = u => !!(u && u.app_metadata && u.app_metadata.pendiente === true);
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');

/* Error con texto que sí se le puede enseñar al cliente. */
function publico(msg, status) {
  const e = new Error(msg);
  e.publico = msg;
  e.status = status || 400;
  return e;
}

/* Usuario por correo exacto, o null. La API de usuarios filtra por
   texto (`filter`); si algún día dejara de hacerlo, se recorre la
   lista completa, que es lento pero nunca miente. */
async function buscaPorCorreo(emailRaw) {
  const email = limpia(emailRaw);
  if (!email) return null;
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const r = await fetch(`${base}/auth/v1/admin/users?per_page=50&page=1&filter=${encodeURIComponent(email)}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (r.ok) {
      const j = await r.json();
      const u = (j.users || []).find(x => limpia(x.email) === email);
      if (u) return u;
      /* filtró y no está: la respuesta trae el total que casó */
      if (r.headers.get('x-total-count') === '0') return null;
    }
  } catch (e) { console.error('invitado: búsqueda por filtro falló', e.message); }
  const admin = getAdmin();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const lote = (data && data.users) || [];
    const u = lote.find(x => limpia(x.email) === email);
    if (u) return u;
    if (lote.length < 1000) break;
  }
  return null;
}

/* La cuenta de un correo: la que ya existe, o una pendiente recién
   creada. Primero se intenta crear —si dos avisos llegan a la vez, el
   segundo choca con "ya existe" y cae a la búsqueda—, así nunca nacen
   dos cuentas del mismo correo. */
async function cuentaPorCorreo(emailRaw) {
  const email = limpia(emailRaw);
  if (!correoValido(email)) throw publico('Ese correo no parece válido. Revísalo.');
  const admin = getAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: crypto.randomBytes(24).toString('base64url'), // nadie la conoce: la pone el dueño al reclamar
    email_confirm: true,
    app_metadata: { pendiente: true, alta: 'compra' },
  });
  if (!error && data && data.user) {
    let user = data.user;
    /* La marca de pendiente es lo que después deja al cliente ponerle
       contraseña: si el alta no la guardó, se pone aquí. Sin ella
       quedaría una cuenta con una contraseña que nadie conoce. */
    if (!esPendiente(user)) {
      const fix = await admin.auth.admin.updateUserById(user.id, { app_metadata: { pendiente: true, alta: 'compra' } });
      if (fix.error || !esPendiente(fix.data && fix.data.user)) throw fix.error || new Error('cuentaPorCorreo: la cuenta nueva no quedó marcada como pendiente');
      user = fix.data.user;
    }
    console.log('invitado: cuenta pendiente creada', user.id);
    return { user, creada: true };
  }
  const existente = await buscaPorCorreo(email);
  if (existente) return { user: existente, creada: false };
  throw error || new Error('No se pudo crear la cuenta.');
}

async function usuarioPorId(userId) {
  if (!userId) return null;
  const { data, error } = await getAdmin().auth.admin.getUserById(userId);
  if (error) return null;
  return (data && data.user) || null;
}

/* El dueño de la cuenta pendiente le pone contraseña y teléfono: deja
   de ser pendiente y sus enlaces de reclamo dejan de servir. */
async function fijaCuenta(userId, { password, telefono, email }) {
  const { data, error } = await getAdmin().auth.admin.updateUserById(userId, {
    ...(email ? { email, email_confirm: true } : {}), // corrigió el que escribió en Stripe
    password,
    user_metadata: { telefono },
    app_metadata: { pendiente: false, claims: null },
  });
  if (error) throw error;
  return data && data.user;
}

/* Enlace de reclamo para Mercado Pago. Viaja en la URL de regreso del
   pago (`u` + `k`); aquí solo se guarda su huella, junto con el cobro
   que lo respalda (`pre` = suscripción; null = pago único, que se
   prueba con el payment_id del regreso). La llave nace ANTES de crear
   el cobro (va en su URL de regreso) y se guarda después, ya con el id
   del cobro. Se conservan los últimos 5 para que un segundo intento no
   invalide el enlace del primero. */
const nuevaLlave = () => crypto.randomBytes(24).toString('base64url');
async function guardaClaim(user, k, { pre, plan }) {
  const previos = (user.app_metadata && Array.isArray(user.app_metadata.claims)) ? user.app_metadata.claims : [];
  const claims = previos.concat([{ h: sha(k), pre: pre || null, plan, t: Date.now() }]).slice(-5);
  const { error } = await getAdmin().auth.admin.updateUserById(user.id, { app_metadata: { claims } });
  if (error) throw error;
}

function claimDe(user, k) {
  const claims = (user && user.app_metadata && Array.isArray(user.app_metadata.claims)) ? user.app_metadata.claims : [];
  const h = sha(k || '');
  return claims.find(c => {
    try { return c && c.h && crypto.timingSafeEqual(Buffer.from(c.h), Buffer.from(h)); } catch (e) { return false; }
  }) || null;
}

/* Id de la suscripción de una sesión de Stripe (texto u objeto). */
const subDe = s => (typeof s.subscription === 'string' ? s.subscription : (s.subscription && s.subscription.id) || null);

/* De quién es una sesión de Stripe Checkout.
     - compra con cuenta: metadata.user_id, como siempre → invitado: null
     - compra de invitado (metadata.guest): la cuenta del correo que dio
       en Stripe. La primera vez se crea (o se encuentra) y su id se
       escribe en la SUSCRIPCIÓN —de ahí lo leen las renovaciones; si
       esa escritura falla se lanza para que se reintente— y en la sesión.
   Regresa { userId, invitado: null | { email, estado } } con estado
   'nueva' (pendiente: falta que le ponga contraseña) o 'existente'. */
async function duenoDeSesion(stripe, session) {
  const meta = session.metadata || {};
  if (!meta.guest) return { userId: meta.user_id || null, invitado: null };
  let user = meta.user_id ? await usuarioPorId(meta.user_id) : null;
  if (!user) {
    const email = limpia((session.customer_details && session.customer_details.email) || session.customer_email);
    if (!email) throw new Error('duenoDeSesion: compra de invitado sin correo — ' + session.id);
    user = (await cuentaPorCorreo(email)).user;
    const subId = subDe(session);
    if (subId) await stripe.subscriptions.update(subId, { metadata: { user_id: user.id } });
    try { await stripe.checkout.sessions.update(session.id, { metadata: { user_id: user.id } }); }
    catch (e) { console.error('duenoDeSesion: no se anotó el user_id en la sesión', session.id, e.message); }
    console.log('invitado: compra', session.id, '→', user.id, esPendiente(user) ? '(cuenta pendiente)' : '(cuenta que ya existía)');
  }
  return { userId: user.id, invitado: { email: user.email, estado: esPendiente(user) ? 'nueva' : 'existente' } };
}

module.exports = { limpia, correoValido, esPendiente, publico, buscaPorCorreo, cuentaPorCorreo, usuarioPorId, fijaCuenta, nuevaLlave, guardaClaim, claimDe, duenoDeSesion, subDe };
