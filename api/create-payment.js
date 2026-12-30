/* ============================================================
   POST /api/create-payment  { plan }   (requiere sesión)
   Crea una preferencia de pago en Mercado Pago y devuelve la URL
   del checkout. El precio se toma del servidor, nunca del cliente.
   El acceso se concede en /api/mp-webhook cuando el pago se aprueba.

   COMPRA SIN CUENTA (24-dic-2026, lib/invitado.js): Mercado Pago exige
   un correo para la suscripción, así que el invitado manda SOLO su
   correo (`guest: 1, email`). Con él se crea la cuenta pendiente y el
   resto corre igual que siempre. Al volver del pago aterriza en el
   checkout con su enlace de reclamo (`u` + `k`) y ahí le pone
   contraseña (api/crear-cuenta.js). Si el correo ya tenía cuenta de
   verdad, se le pide iniciar sesión: sus precios y su acceso viven ahí.
   ============================================================ */
const { PLANS, isSubscription, isUpcoming, isChoosePlan, chooseCount, validChoice, comboPermanentDiscount, monthlyUpgradeFor, precioDe, productsAlreadyCovered, FULL_PASS_PLANS } = require('../lib/plans');
const { saveChoice, reasonWith } = require('../lib/choices');
const { getUserFromToken, getEntitlements, productsForPlan } = require('../lib/supabaseAdmin');
const { regresoPara, marcaOfertaUsada, anotaRestauracionMP } = require('../lib/retencion');
const { perdioFundador } = require('../lib/cancelaciones');
const { discountFor, priceWith, labelWith } = require('../lib/discounts');
const { cuentaPorCorreo, esPendiente, nuevaLlave, guardaClaim } = require('../lib/invitado');
const { rechazoDe } = require('../lib/correo');

function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

/* A qué página regresa el cliente después de pagar: cada producto a
   SU modelo. Regresa la ruta relativa al dominio, que puede traer su
   propio query (Europa: /europa.html?liga=<liga>) — por eso quien la
   use debe pegar los parámetros de pago con `sep`, nunca con "?".
     mlb_*   -> mlb.html            nfl_*   -> nfl.html
     mx_* / combo_* -> mx.html      epl_/laliga_/bundesliga_ -> europa.html?liga=<liga>
     ucl_* -> europa.html?liga=ucl
     todo_*  -> mis-modelos.html (seis modelos: que elija)
     Mundial -> mis-modelos.html */
function destForPlanEs(planId) {
  const p = String(planId || '');
  if (p.startsWith('mlb_') || p === 'circulo_fundador') return 'mlb.html';
  if (p.startsWith('nfl_')) return 'nfl.html';
  if (p.startsWith('mx_') || p.startsWith('combo_')) return 'mx.html';
  if (p.startsWith('epl_')) return 'europa.html?liga=epl';
  if (p.startsWith('laliga_')) return 'europa.html?liga=laliga';
  if (p.startsWith('bundesliga_')) return 'europa.html?liga=bundesliga';
  if (p.startsWith('ucl_')) return 'europa.html?liga=ucl';
  for (const l of ['seriea', 'ligue1', 'mls', 'uel', 'uecl']) if (p.startsWith(l + '_')) return 'europa.html?liga=' + l;
  if (p.startsWith('nhl_')) return 'nhl.html';
  if (p.startsWith('europa_')) return 'europa.html';
  return 'mis-modelos.html';
}
/* Sitio en inglés (?lang=en): las páginas que ya existen en /en/ regresan ahí. */
function destForPlan(planId, en) {
  const d = destForPlanEs(planId);
  return en && /^(nfl|nba|nhl|mx|europa|mis-modelos)\.html/.test(d) ? 'en/' + d : d;
}
const sep = dest => (dest.includes('?') ? '&' : '?');

/* Dominio del sitio: PRIMERO el host real de la petición (igual que
   stripe-create) y la env como respaldo. Lección del 25-jul-2026:
   SITE_URL quedó apuntando al dominio viejo ricky-picks.vercel.app
   (hoy 404) y TODAS las notificaciones de pago de Mercado Pago
   murieron ahí — pagos aprobados sin acceso otorgado. */
function siteUrl(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host && !host.includes('localhost')) return `${proto}://${host}`;
  const env = process.env.SITE_URL || process.env.PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, '');
  return `${proto}://${host}`;
}

module.exports = async function handler(req, res) {
  const EN = require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) {
    return res.status(500).json({ error: 'El cobro no está configurado todavía.' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }

  // El acceso se asocia a la cuenta del comprador: la de su sesión o,
  // si compra sin cuenta, la pendiente de su correo.
  let user = await getUserFromToken(bearer(req));
  let llave = null; // solo invitados: su enlace de reclamo
  if (!user && body && body.guest) {
    const mal = await rechazoDe(body.email);
    if (mal) return res.status(400).json({ error: mal });
    let c;
    try { c = await cuentaPorCorreo(body.email); }
    catch (e) {
      if (!e.publico) console.error('create-payment invitado:', e);
      return res.status(e.publico ? 400 : 502).json({ error: e.publico || 'No se pudo abrir el pago. Intenta de nuevo.' });
    }
    if (!esPendiente(c.user)) {
      return res.status(409).json({ error: 'Ese correo ya tiene cuenta. Inicia sesión para comprar.', login: true });
    }
    user = c.user;
    llave = nuevaLlave();
  }
  if (!user) {
    return res.status(401).json({ error: 'Inicia sesión para comprar.' });
  }
  const planId = body && body.plan;
  const plan = PLANS[planId];
  /* price > 0 también excluye los planes permanentes (price 0): esos
     solo se otorgan por código/soporte, jamás se venden. */
  if (!plan || !(plan.price > 0)) {
    return res.status(400).json({ error: 'Plan no válido.' });
  }
  /* Plan cableado pero todavía no a la venta (Europa en beta privada):
     se rechaza ANTES de tocar Mercado Pago, sin excepciones. */
  if (isUpcoming(planId)) {
    return res.status(400).json({ error: 'Ese plan todavía no está a la venta.' });
  }
  /* Accesos actuales de ESTE usuario (filas expandidas por producto):
     deciden la excepción de los retirados, el candado de "ya lo
     tienes" y los precios especiales. Nunca lo que diga el navegador. */
  const ents = await getEntitlements(user.id, user.email);

  /* Plan "a elegir" (tres_mensual): la elección se valida aquí y se
     GUARDA antes de crear la suscripción (el preapproval de MP no
     lleva metadata y su external_reference es fijo): el webhook la
     lee de ahí en el alta; además va en el concepto del cobro. Si no
     se pudo guardar, no se abre el pago. */
  let models = null;
  if (isChoosePlan(planId)) {
    models = validChoice(planId, body && body.models);
    if (!models) return res.status(400).json({ error: `Elige exactamente ${chooseCount(planId)} modelos.` });
    try { await saveChoice(user.id, planId, models); }
    catch (e) { console.error('create-payment: elección no guardada', e.message); return res.status(500).json({ error: e.message }); }
  }

  /* Un plan retirado no se vende — salvo ofertas prometidas vigentes
     (el upgrade de $199 de los mensuales fundador a su temporada, y
     combo_2026 con $799 por un modelo completo pagado) o un código
     válido para ese plan (europa_temporada con DAYOG). */
  if (plan.retired) {
    const upRet = monthlyUpgradeFor(ents);
    let permitido = !!(upRet && upRet.target === planId);
    if (planId === 'combo_2026') permitido = permitido || !!comboPermanentDiscount(ents);
    /* Igual que en stripe-create: un código válido para ESTE plan abre
       la compra de un pase fuera del catálogo (europa_temporada). */
    permitido = permitido || !!discountFor(((body && body.discount_code) || ''), planId);
    if (!permitido) return res.status(400).json({ error: 'Ese plan ya no está a la venta.' });
  }

  /* Ya tiene TODO lo que incluye este plan con un acceso que dura más
     (pase de temporada o permanente vigente): no se le cobra algo que
     no le agrega nada. Si solo cubre ALGUNOS productos (tiene
     mlb_temporada y compra todo_mensual) la compra sigue y
     grantEntitlement conserva ese pase (coverageBeats). */
  const yaCubiertos = productsAlreadyCovered(ents, planId, undefined, models);
  if (yaCubiertos.length && yaCubiertos.length >= (models || productsForPlan(planId)).length) {
    return res.status(400).json({ error: 'Ya tienes todo lo que incluye ese plan con un acceso vigente que dura más. No hace falta comprarlo.', covered: true });
  }
  /* Precio de fundador: en Mercado Pago va en transaction_amount del
     preapproval, o sea el monto de TODOS los meses (MP cobra siempre lo
     mismo), que es justo lo que se quiere. */
  /* Mercado Pago cobra en MXN: una cuenta mexicana no procesa dólares.
     El sitio muestra USD, pero aquí el importe es el de pesos. */
  const MONEDA = 'MXN';
  /* quien canceló alguna vez ya no tiene precio de fundador */
  const sinFundador = await perdioFundador(user.id).catch(() => false);
  const oferta = precioDe(planId, ents, MONEDA, { sinFundador });
  const precioBase = oferta ? oferta.price : plan.price;
  const discountCode = ((body && body.discount_code) || '').toString().trim().toUpperCase();
  const discount = discountFor(discountCode, planId);
  let finalPrice = priceWith(discount, precioBase, MONEDA);
  let finalTitle = `DATTIP — ${plan.title}`
    + (oferta ? (oferta.motivo === 'fundador' ? ' (precio de fundador)' : ' (precio por ser cliente)') : '')
    + (discount ? ` (${labelWith(discount)})` : '');

  /* Precios especiales de los pases completos (manda el más fuerte):
     1) Upgrade del MENSUAL: con cualquier mensualidad vigente, el pase
        que le corresponde cuesta $199 y su suscripción se cancela sola
        al pagar (monthlyUpgradeFor).
     2) Combo con UN modelo completo pagado: $799. */
  if (FULL_PASS_PLANS.includes(planId)) {
    const up = monthlyUpgradeFor(ents);
    if (up && up.target === planId) {
      finalPrice = up.price;
      finalTitle = `DATTIP — ${plan.title} (upgrade de tu plan mensual; tu mensualidad se cancela sola)`;
    } else if (planId === 'combo_2026') {
      const permDisc = comboPermanentDiscount(ents);
      if (permDisc) {
        finalPrice = permDisc.price;
        finalTitle = `DATTIP — ${plan.title} (precio especial: ya tienes uno de los modelos)`;
      }
    }
  }

  const base = siteUrl(req);
  /* Invitado: vuelve al checkout a crear su cuenta, no al modelo (sin
     sesión no vería nada). `cola` son los mismos parámetros de pago que
     llevaría al modelo; el checkout se los pasa al entrar. */
  const reclamo = cola => `${base}${EN ? '/en' : ''}/checkout.html?plan=${planId}&via=mp&u=${user.id}&k=${llave}&${cola}`;

  /* ---- Mensuales (MLB, Liga MX, Combo): SUSCRIPCIÓN de Mercado
     Pago (preapproval). Cargo automático cada mes; el alta y las
     renovaciones llegan a /api/mp-webhook como eventos de
     suscripción. Nota: MP cobra el mismo monto todos los meses, así
     que el crédito del Pase del día solo aplica con tarjeta (Stripe). */
  // Suscripción vs pago único: ÚNICA fuente de verdad en lib/plans.js
  // (bandera `recurring`). Temporada/pago único nunca crea preapproval.
  if (isSubscription(planId)) {
    if (discount) {
      // MP cobra el mismo monto todos los meses: no hay "primer mes con
      // descuento" en un preapproval. El código sí funciona con tarjeta.
      return res.status(400).json({ error: 'Ese código de descuento solo aplica pagando con tarjeta.' });
    }
    /* Misma ruta de regreso que el pago único (destForPlan). Antes el
       mensual de MLB caía en mx.html salvo el fundador; ahora cada
       producto vuelve a su modelo, Europa incluida. */
    const subDest = destForPlan(planId, EN);
    /* Oferta de regreso (lib/retencion): quien canceló o se le venció su
       mensualidad vuelve con el PRIMER cobro al 50% y luego su precio de
       antes. MP no tiene "primer cobro distinto": el preapproval nace al
       50% y api/mp-webhook lo sube a `regreso.precio` en cuanto entra
       ese primer cobro. Solo si es el mismo plan que se le ofrece. */
    const regreso = body && body.regreso
      ? await regresoPara(user.id, ents, MONEDA).catch(e => { console.error('create-payment regreso:', e.message); return null; })
      : null;
    const conRegreso = regreso && regreso.plan === planId ? regreso : null;
    const montoMensual = conRegreso ? conRegreso.precioOferta : finalPrice;
    /* regreso = precio de lista: sin la leyenda de fundador o cliente */
    if (conRegreso) finalTitle = `DATTIP — ${plan.title} (primer mes con ${conRegreso.pct}% de descuento)`;
    try {
      const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // "a elegir": la elección también va en el concepto (respaldo del webhook)
          reason: models ? reasonWith(plan.title, models) : `DATTIP — ${plan.title}`,
          external_reference: `${user.id}:${plan.id}`,
          payer_email: user.email,
          auto_recurring: {
            frequency: 1,
            frequency_type: 'months',
            /* finalPrice, NO plan.price: aquí vive el precio de
               fundador y el de upgrade. Con plan.price se le cobraba
               a un fundador $899 en vez de $549 CADA MES —el precio
               se calculaba arriba y nunca llegaba al preapproval. */
            transaction_amount: montoMensual,
            currency_id: MONEDA,
          },
          back_url: llave ? reclamo('pago=ok') : `${base}/${subDest}${sep(subDest)}pago=ok`,
          status: 'pending',
        }),
      });
      const data = await mpRes.json();
      if (!mpRes.ok || !data.init_point) {
        console.error('Mercado Pago preapproval error:', data);
        return res.status(502).json({ error: 'No se pudo abrir la suscripción. Intenta con tarjeta.' });
      }
      if (llave) {
        /* Sin el enlace guardado el invitado pagaría y no podría crear
           su cuenta: mejor no abrir el pago. */
        try { await guardaClaim(user, llave, { pre: data.id, plan: planId }); }
        catch (e) { console.error('create-payment: reclamo no guardado', e.message); return res.status(502).json({ error: 'No se pudo abrir la suscripción. Intenta con tarjeta.' }); }
      }
      if (conRegreso) {
        /* Lo que el webhook necesita para regresar el precio tras el
           primer cobro, y la marca de que la oferta ya se usó (si no paga,
           lib/retencion se la devuelve: ver ofertaDisponible). */
        await anotaRestauracionMP(data.id, { completo: conRegreso.precio, descuento: conRegreso.precioOferta, moneda: MONEDA });
        await marcaOfertaUsada(user.id, { tipo: 'regreso', via: 'mp', ...conRegreso, suscripcion: data.id });
        console.log('create-payment: regreso con descuento', user.id, planId, conRegreso.precioOferta, '→', conRegreso.precio, data.id);
      }
      return res.status(200).json({ checkout_url: data.init_point });
    } catch (e) {
      console.error('create-payment preapproval:', e);
      return res.status(502).json({ error: 'No se pudo conectar con el servidor de pagos. Intenta de nuevo.' });
    }
  }
  // Al volver del pago, cada producto regresa a SU modelo (ver
  // destForPlan arriba). `dest` puede traer query propio (Europa), por
  // eso los parámetros de pago se pegan con sep(dest).
  const dest = destForPlan(plan.id, EN);
  const q = sep(dest);
  const preference = {
    items: [{
      id: plan.id,
      title: finalTitle,
      quantity: 1,
      unit_price: finalPrice,
      currency_id: MONEDA,
    }],
    payer: { email: user.email },
    // user_id:plan -> el webhook lo lee para otorgar el acceso correcto.
    external_reference: `${user.id}:${plan.id}`,
    metadata: { user_id: user.id, plan: plan.id },
    back_urls: {
      // `plan` viaja de vuelta para que el Pixel de Meta pueda
      // reportar la compra (public/meta-purchase.js).
      success: llave ? reclamo(`pago=ok&val=${finalPrice}`) : `${base}/${dest}${q}pago=ok&plan=${plan.id}&val=${finalPrice}`,
      pending: llave ? reclamo('pago=pendiente') : `${base}/${dest}${q}pago=pendiente`,
      failure: `${base}${EN ? '/en' : ''}/checkout.html?plan=${plan.id}&pago=error`,
    },
    // auto_return solo funciona con URLs HTTPS públicas (no localhost)
    ...(base.startsWith('https://') ? { auto_return: 'approved' } : {}),
    notification_url: `${base}/api/mp-webhook`,
    /* Lo que aparece en el estado de cuenta del cliente. Si no coincide
       con el nombre que conoce, la primera reacción es desconocer el
       cargo — por eso el cambio de marca se avisa ANTES de tocarlo. */
    statement_descriptor: 'DATTIP',
  };

  try {
    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(preference),
    });
    const data = await mpRes.json();
    if (!mpRes.ok) {
      console.error('Mercado Pago error:', data);
      return res.status(502).json({ error: 'No se pudo abrir el pago. Intenta de nuevo.' });
    }
    const checkout_url = data.init_point || data.sandbox_init_point;
    if (!checkout_url) {
      return res.status(502).json({ error: 'No se pudo abrir el pago. Intenta de nuevo.' });
    }
    if (llave) {
      try { await guardaClaim(user, llave, { pre: null, plan: planId }); }
      catch (e) { console.error('create-payment: reclamo no guardado', e.message); return res.status(502).json({ error: 'No se pudo abrir el pago. Intenta de nuevo.' }); }
    }
    return res.status(200).json({ checkout_url });
  } catch (e) {
    console.error('create-payment:', e);
    return res.status(502).json({ error: 'No se pudo conectar con el servidor de pagos. Intenta de nuevo.' });
  }
};
