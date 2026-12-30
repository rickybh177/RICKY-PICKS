/* GET /api/stripe-capture?session_id=XXX
   Verifica la sesión de Stripe y otorga el plan al usuario.

   Compra sin cuenta (lib/invitado.js): el dueño es la cuenta del correo
   que el cliente dio en Stripe. La respuesta trae `invitado: { email,
   estado }` para que el checkout le pida crear su contraseña ('nueva')
   o iniciar sesión ('existente'). */
const Stripe = require('stripe');
const { grantEntitlement } = require('../lib/supabaseAdmin');
const { cancelOtherRecurring, cancelCoveredRecurring } = require('../lib/cancel-recurring');
const { FULL_PASS_PLANS, isSubscription, extraDeMeta } = require('../lib/plans');
const { duenoDeSesion } = require('../lib/invitado');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

module.exports = async function handler(req, res) {
  require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido.' });

  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id requerido.' });

    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.payment_status !== 'paid') {
      return res.status(402).json({ error: 'Pago no completado.' });
    }

    const plan   = session.metadata && session.metadata.plan;
    const { userId, invitado } = await duenoDeSesion(stripe, session);
    if (!userId || !plan) return res.status(400).json({ error: 'Metadatos inválidos.' });

    // "a elegir": los modelos vienen en la metadata (models: "a,b,c")
    const models = session.metadata && session.metadata.models ? String(session.metadata.models).split(',') : undefined;
    const granted = await grantEntitlement(userId, plan, { products: models });
    const email = (session.customer_details && session.customer_details.email) || session.customer_email;
    /* Upgrade al Combo Total: cancelar la suscripción anterior
       (combo legado o mensual individual) para no cobrar doble. */
    if (plan === 'combo_total') {
      await cancelOtherRecurring(userId, email, 'combo_total');
    }
    /* Pase completo comprado: cualquier mensualidad que cubra se
       cancela sola (upgrade mensual → pase por $199). */
    if (FULL_PASS_PLANS.includes(plan)) {
      await cancelCoveredRecurring(userId, email, plan);
    }
    /* Mensual nuevo comprado: las mensualidades ANTERIORES que cubra se
       cancelan solas (mlb_mensual → combo_mensual, o un doble clic que
       creó dos suscripciones iguales), conservando la recién creada.
       Sin esto el cliente pagaría $349 + $549 cada mes. */
    if (isSubscription(plan)) {
      const nueva = typeof session.subscription === 'string' ? session.subscription
        : (session.subscription && session.subscription.id) || null;
      await cancelCoveredRecurring(userId, email, plan, { stripeSubId: nueva, products: granted && granted.products });
    }
    /* Paquete (NFL + NBA): además de la mensualidad, el pase que se cobró
       en esta misma compra. Se otorga igual que si lo hubiera comprado
       solo, y cancela la mensualidad que ese pase cubra. */
    const paq = extraDeMeta(session.metadata);
    if (paq) {
      await grantEntitlement(userId, paq.extra);
      if (FULL_PASS_PLANS.includes(paq.extra)) await cancelCoveredRecurring(userId, email, paq.extra);
    }
    /* `value` = lo realmente cobrado (Stripe da centavos); solo lo usa
       el Pixel de Meta para reportar la compra. */
    const value = Number.isFinite(session.amount_total) ? session.amount_total / 100 : null;
    const currency = (session.currency || 'mxn').toUpperCase();
    /* con paquete, el checkout regresa a la página del paquete */
    return res.status(200).json({ ok: true, plan: paq ? paq.paquete : plan, value, currency, ...(invitado ? { invitado } : {}) });
  } catch (e) {
    console.error('stripe-capture:', e);
    return res.status(500).json({ error: 'Error interno: ' + e.message });
  }
};
