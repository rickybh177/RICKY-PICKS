/* POST /api/redeem  { code }
   Canjea un código de acceso (gratis) o valida un código de descuento. */
const { getUserFromToken, grantEntitlement, getAdmin } = require('../lib/supabaseAdmin');
const { DISCOUNTS, priceWith, labelWith } = require('../lib/discounts');
const { PLANS, montoDe } = require('../lib/plans');

// Códigos válidos: código -> plan que otorga
const CODES = {
  'TEST1':   'torneo',
  'RAFAVIP': 'torneo',
  'NOTVIP':  'torneo',
  'EDUVIP':  'torneo',
  'JERSONVIP': 'torneo',
  'OVIEDO':    'torneo',
  'SAUVIP':    'individual',
  'SAUVIP1':   'torneo',
  'LAMERAPOLVORAVIP': 'torneo',
  'REYES6': 'individual',
  'CESAR1': 'individual',
  'DAVID1': 'individual',
  'IGNACIO1': 'torneo',
  'MUGUELVIP': 'torneo',
  'MIGUELVIP': 'torneo',
  'JOSHVIP':   'torneo',
  'PLATA100':  'torneo',
  'FINOVIP':   'torneo',
  'MLBPLATA': 'mlb_fundador', // código de soporte: desbloqueo manual de MLB mensual
  'SAUMLB': 'mlb_semana', // código semanal de MLB
  'MLBSEM': 'mlb_semana', // código semanal de MLB
  'ARTUROF': 'mx_apertura', // acceso completo Liga MX (Apertura 2026 + liguilla)
  'LORDI': 'final', // acceso solo a la gran final del Mundial (Argentina vs España)
  'MLBFULL': 'mlb_temporada', // código de acceso completo MLB (temporada 2026)
  'COMBOMES': 'combo_fundador', // pago por transferencia: MLB + Liga MX por 30 días (sin suscripción; expira solo)
  'SAUTOP': 'combo_permanente', // acceso permanente MLB + Liga MX (código de soporte)
  'FULLMOD': 'full_mes', // TODOS los modelos por 30 días, sin cobro (expira solo)
  'DANI': 'todo_permanente', // TODOS los modelos de por vida; solo sirve para UNA cuenta (ver UNA_CUENTA)
};

/* Códigos que solo puede usar una cuenta: la primera que lo canjea se lo
   queda. DANI es corto, fácil de adivinar y regala todo para siempre, así
   que no puede quedar abierto como los demás. Se sabe si ya se usó porque
   existe una fila de su plan en otra cuenta; por eso cada código de esta
   lista necesita su propio plan. */
const UNA_CUENTA = ['DANI'];
async function usadoPorOtro(plan, userId) {
  const { data, error } = await getAdmin().from('entitlements')
    .select('user_id').eq('plan', plan).neq('user_id', userId).limit(1);
  if (error) throw error;
  return !!(data && data.length);
}

function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

module.exports = async function handler(req, res) {
  require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const code = ((body && body.code) || '').toString().trim().toUpperCase();

    if (!code) return res.status(400).json({ error: 'Código requerido.' });

    // ¿Es código de descuento?
    const discount = DISCOUNTS[code];
    if (discount) {
      /* El precio final lo calcula el servidor (lib/plans.js es la
         fuente de verdad); el checkout solo lo pinta. */
      /* Las DOS monedas: el sitio publica en pesos (lo que se cobra por
         default en ambas pasarelas) y el dólar queda para quien lo
         elija con tarjeta. Mandar una sola dejaría al checkout pintando
         un número que no corresponde a lo que va a cobrar la pasarela. */
      const conCodigo = (M) => {
        const lista = montoDe(discount.plan, M);
        return lista != null ? priceWith({ ...discount, code }, lista, M) : null;
      };
      return res.status(200).json({
        ok: true, type: 'discount', plan: discount.plan,
        pct: discount.pct || null,
        price: conCodigo('MXN'),      // el precio que se publica y se cobra
        price_usd: conCodigo('USD'),  // si el cliente elige pagar en dólares
        lista: montoDe(discount.plan, 'MXN'),
        lista_usd: montoDe(discount.plan, 'USD'),
        currency: 'MXN',
        label: labelWith({ ...discount, code }),
      });
    }

    const plan = CODES[code];
    if (!plan) return res.status(400).json({ error: 'Código inválido o expirado.' });

    const user = await getUserFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Inicia sesión para canjear un código.' });

    if (UNA_CUENTA.includes(code) && await usadoPorOtro(plan, user.id)) {
      return res.status(400).json({ error: 'Código inválido o expirado.' });
    }

    await grantEntitlement(user.id, plan);
    return res.status(200).json({ ok: true, type: 'access', plan });
  } catch (e) {
    console.error('redeem error:', e);
    return res.status(500).json({ error: 'Error interno: ' + (e.message || JSON.stringify(e)) });
  }
};
