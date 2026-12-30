/* Prueba de la compra sin cuenta con Stripe, Supabase y Mercado Pago
   simulados: no toca nada real ni necesita el servidor local.
       node scripts/test-invitado.js
   Cubre abrir el cobro sin cuenta, el regreso del pago, crear la
   cuenta (api/crear-cuenta.js) y que una compra CON cuenta siga igual. */
const path = require('path');
const Module = require('module');
const ROOT = path.resolve(__dirname, '..');
process.env.STRIPE_SECRET_KEY = 'sk_test_simulada';
process.env.SUPABASE_URL = 'https://simulada.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-simulada';
process.env.MP_ACCESS_TOKEN = 'TEST-simulado';
process.env.SITE_URL = 'https://dattip.com';

/* DNS simulado: todo dominio recibe correo menos estos. */
const dnsP = require('dns').promises;
const NO_EXISTE = new Set(['gmail.comcom', 'no-existe-nada.mx']);
const nx = () => Promise.reject(Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }));
let dnsCaido = false;
dnsP.resolveMx = async d => (dnsCaido ? Promise.reject(Object.assign(new Error('x'), { code: 'ESERVFAIL' })) : NO_EXISTE.has(d) ? nx() : [{ exchange: 'mx.' + d, priority: 1 }]);
dnsP.resolve4 = dnsP.resolve6 = async d => (NO_EXISTE.has(d) ? nx() : ['1.1.1.1']);

/* ---------- estado simulado ---------- */
let users, entRows, sessions, subs, mp, grants, stripeCalls, tokens, nextId;
function reset() {
  users = []; entRows = []; sessions = {}; subs = {}; mp = { pre: {}, pay: {}, created: [] }; grants = []; stripeCalls = []; tokens = {}; nextId = 1;
}
const uuid = () => '00000000-0000-4000-8000-' + String(nextId++).padStart(12, '0');
function mkUser(email, extra) { const u = { id: uuid(), email, app_metadata: { provider: 'email' }, user_metadata: {}, ...extra }; users.push(u); return u; }

const fakeAdmin = {
  auth: { admin: {
    async createUser(a) {
      if (users.some(u => u.email === a.email)) return { data: { user: null }, error: Object.assign(new Error('A user with this email address has already been registered'), { status: 422 }) };
      const u = mkUser(a.email, { app_metadata: { provider: 'email', ...(a.app_metadata || {}) }, _password: a.password });
      return { data: { user: u }, error: null };
    },
    async getUserById(id) { const u = users.find(x => x.id === id); return u ? { data: { user: u }, error: null } : { data: { user: null }, error: new Error('not found') }; },
    async updateUserById(id, a) {
      const u = users.find(x => x.id === id); if (!u) return { data: null, error: new Error('not found') };
      if (a.email && users.some(x => x !== u && x.email === a.email)) return { data: null, error: Object.assign(new Error('A user with this email address has already been registered'), { code: 'email_exists' }) };
      if (a.email) u.email = a.email;
      if (a.password) u._password = a.password;
      if (a.user_metadata) Object.assign(u.user_metadata, a.user_metadata);
      if (a.app_metadata) for (const [k, v] of Object.entries(a.app_metadata)) { if (v === null) delete u.app_metadata[k]; else u.app_metadata[k] = v; }
      return { data: { user: u }, error: null };
    },
    async listUsers({ page, perPage }) { return { data: { users: users.slice((page - 1) * perPage, page * perPage) }, error: null }; },
  } },
  from(tabla) {
    const q = { _f: {}, select() { return q; }, eq(k, v) { q._f[k] = v; return q; }, limit() { return Promise.resolve({ data: entRows.filter(r => Object.entries(q._f).every(([k, v]) => r[k] === v)), error: null }); } };
    return q;
  },
};

const stubs = {
  stripe: () => ({
    checkout: { sessions: {
      async create(p) { stripeCalls.push(['sessions.create', p]); return { url: 'https://checkout.stripe.com/c/pay/simulada', id: 'cs_test_nueva' }; },
      async retrieve(id) { if (!sessions[id]) throw new Error('No such session'); return JSON.parse(JSON.stringify(sessions[id])); },
      async update(id, p) { stripeCalls.push(['sessions.update', id, p]); Object.assign(sessions[id].metadata, p.metadata); return sessions[id]; },
    } },
    subscriptions: {
      async update(id, p) { stripeCalls.push(['subscriptions.update', id, p]); subs[id] = subs[id] || { id, metadata: {} }; Object.assign(subs[id].metadata, p.metadata); return subs[id]; },
      async retrieve(id) { return JSON.parse(JSON.stringify(subs[id])); },
    },
    coupons: { async create() { return { id: 'coupon_x' }; } },
    customers: { async update(id, p) { stripeCalls.push(['customers.update', id, p]); if (stubs._cusFalla) throw new Error('stripe caído'); return { id, ...p }; } },
    events: { async retrieve(id) { return stubs._events[id]; } },
  }),
  _events: {},
};
const real = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === 'stripe') return stubs.stripe;
  const full = id.startsWith('.') ? path.resolve(path.dirname(this.filename), id) : id;
  if (full === ROOT + '/lib/supabaseAdmin') {
    const r = real.call(this, id);
    return { ...r, getAdmin: () => fakeAdmin,
      getUserFromToken: async t => tokens[t] || null,
      getEntitlements: async uid => entRows.filter(r => r.user_id === uid && r.active),
      getEntitlement: async () => null,
      grantEntitlement: async (uid, plan, opts) => { grants.push({ uid, plan, products: opts && opts.products }); entRows.push({ user_id: uid, plan, active: true }); return { granted: [], kept: [], products: (opts && opts.products) || [] }; } };
  }
  if (full === ROOT + '/lib/cancel-recurring') return { cancelOtherRecurring: async () => {}, cancelCoveredRecurring: async () => {} };
  if (full === ROOT + '/lib/choices') { const r = real.call(this, id); return { ...r, saveChoice: async () => {}, loadChoice: async () => null }; }
  if (full === ROOT + '/lib/cancelaciones') return { perdioFundador: async () => false };
  if (full === ROOT + '/lib/retencion') return { regresoPara: async () => null, marcaOfertaUsada: async () => {}, anotaRestauracionMP: async () => {}, restauraSiToca: async () => {} };
  if (full === ROOT + '/lib/cobros') return { avisa: async () => ({ ok: true }) };
  return real.call(this, id);
};

global.fetch = async (url, opts) => {
  url = String(url);
  const json = (status, body, headers) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: k => (headers || {})[k] || null } });
  if (url.startsWith('https://simulada.test/auth/v1/admin/users')) {
    const f = decodeURIComponent(/filter=([^&]*)/.exec(url)[1]);
    const hit = users.filter(u => u.email.includes(f));
    return json(200, { users: hit }, { 'x-total-count': String(hit.length) });
  }
  if (url === 'https://api.mercadopago.com/preapproval' && opts && opts.method === 'POST') {
    const b = JSON.parse(opts.body); const id = 'pre_' + (nextId++); mp.pre[id] = { id, status: 'pending', ...b }; mp.created.push(mp.pre[id]);
    return json(201, { id, init_point: 'https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_id=' + id });
  }
  if (url === 'https://api.mercadopago.com/checkout/preferences') {
    const b = JSON.parse(opts.body); mp.created.push(b); return json(201, { id: 'pref_1', init_point: 'https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=pref_1' });
  }
  let m = /^https:\/\/api\.mercadopago\.com\/preapproval\/(.+)$/.exec(url);
  if (m) return mp.pre[decodeURIComponent(m[1])] ? json(200, mp.pre[decodeURIComponent(m[1])]) : json(404, {});
  m = /^https:\/\/api\.mercadopago\.com\/v1\/payments\/(.+)$/.exec(url);
  if (m) return mp.pay[m[1]] ? json(200, mp.pay[m[1]]) : json(404, {});
  throw new Error('fetch no simulado: ' + url);
};

/* ---------- utilidades ---------- */
async function call(file, { method = 'POST', body, query = {}, headers = {} } = {}) {
  const handler = require(ROOT + '/api/' + file);
  return new Promise((resolve, reject) => {
    const res = { _s: 200, _h: {}, setHeader(k, v) { this._h[k] = v; }, status(s) { this._s = s; return this; }, json(b) { resolve({ status: this._s, body: b }); return this; }, end() { resolve({ status: this._s, body: null }); } };
    Promise.resolve(handler({ method, body, query, headers: { host: 'dattip.com', 'x-forwarded-proto': 'https', ...headers } }, res)).catch(reject);
  });
}
let ok = 0, bad = 0;
function t(nombre, cond, extra) { if (cond) { ok++; console.log('  ✓', nombre); } else { bad++; console.log('  ✗', nombre, extra !== undefined ? JSON.stringify(extra) : ''); } }
const quiet = f => async (...a) => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return await f(...a); } finally { console.error = e; console.log = l; } };
const C = quiet(call);

(async () => {
  /* ===== A. stripe-create ===== */
  console.log('A. Abrir el cobro con tarjeta');
  reset();
  let r = await C('stripe-create.js', { body: { plan: 'nfl_mensual' } });
  t('sin sesión y sin pedirlo como invitado → 401', r.status === 401, r);
  r = await C('stripe-create.js', { body: { plan: 'nfl_mensual', guest: 1 } });
  let p = stripeCalls.find(c => c[0] === 'sessions.create')[1];
  t('invitado: abre el pago', r.status === 200 && /stripe\.com/.test(r.body.url), r);
  t('invitado: suscripción, sin correo fijo (lo pide Stripe)', p.mode === 'subscription' && !('customer_email' in p), p);
  t('invitado: metadata guest + plan, sin user_id', p.metadata.guest === '1' && p.metadata.plan === 'nfl_mensual' && !p.metadata.user_id && p.subscription_data.metadata.guest === '1', p.metadata);
  t('invitado: precio de lista $349', p.line_items[0].price_data.unit_amount === 34900 && p.line_items[0].price_data.currency === 'mxn', p.line_items[0].price_data);
  t('invitado: regresa al checkout con session_id', /\/checkout\.html\?plan=nfl_mensual&via=stripe&session_id=\{CHECKOUT_SESSION_ID\}$/.test(p.success_url), p.success_url);
  stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'tres_mensual', guest: 1, models: ['nfl', 'nba', 'mx'] } });
  p = stripeCalls[0][1];
  t('invitado: plan de tres lleva sus modelos', r.status === 200 && p.metadata.models.split(',').sort().join() === 'mx,nba,nfl' && p.subscription_data.metadata.models === p.metadata.models, p.metadata);
  r = await C('stripe-create.js', { body: { plan: 'tres_mensual', guest: 1, models: ['nfl'] } });
  t('invitado: plan de tres con un solo modelo → 400', r.status === 400, r);
  r = await C('stripe-create.js', { body: { plan: 'mlb_fundador', guest: 1 } });
  t('invitado: plan retirado → 400', r.status === 400, r);
  r = await C('stripe-create.js?x', { body: { plan: 'nfl_mensual', guest: 1, moneda: 'USD' } }).catch(() => null);
  stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'nfl_mensual', guest: 1, moneda: 'USD' } });
  t('invitado: en dólares cobra dólares', stripeCalls[0][1].line_items[0].price_data.currency === 'usd', stripeCalls[0][1].line_items[0].price_data);
  const cliente = mkUser('cliente@correo.mx'); tokens.tok = cliente; stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'nfl_mensual' }, headers: { authorization: 'Bearer tok' } });
  p = stripeCalls[0][1];
  t('con cuenta: igual que antes (user_id + su correo, sin guest)', r.status === 200 && p.metadata.user_id === cliente.id && p.customer_email === 'cliente@correo.mx' && !p.metadata.guest, p.metadata);
  stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'nfl_mensual', guest: 1 }, headers: { authorization: 'Bearer tok' } });
  t('con cuenta aunque mande guest: manda la sesión', stripeCalls[0][1].metadata.user_id === cliente.id && !stripeCalls[0][1].metadata.guest);

  /* ===== B. stripe-capture ===== */
  console.log('B. Volver del pago con tarjeta');
  reset();
  sessions.cs_test_1 = { id: 'cs_test_1', payment_status: 'paid', status: 'complete', amount_total: 34900, currency: 'mxn', subscription: 'sub_1', metadata: { guest: '1', plan: 'nfl_mensual' }, customer_details: { email: 'Nuevo@Correo.mx' } };
  subs.sub_1 = { id: 'sub_1', metadata: { guest: '1', plan: 'nfl_mensual' } };
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_1' } });
  let u = users[0];
  t('invitado: responde ok con invitado nueva', r.status === 200 && r.body.ok && r.body.invitado && r.body.invitado.estado === 'nueva' && r.body.invitado.email === 'nuevo@correo.mx', r);
  t('invitado: se creó UNA cuenta pendiente', users.length === 1 && u.app_metadata.pendiente === true && u.email === 'nuevo@correo.mx', users);
  t('invitado: el acceso se le dio a esa cuenta', grants.length === 1 && grants[0].uid === u.id && grants[0].plan === 'nfl_mensual', grants);
  t('invitado: la suscripción quedó con su user_id (renovaciones)', subs.sub_1.metadata.user_id === u.id && subs.sub_1.metadata.plan === 'nfl_mensual', subs.sub_1);
  t('invitado: la sesión quedó con su user_id', sessions.cs_test_1.metadata.user_id === u.id);
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_1' } });
  t('recargar no crea otra cuenta', users.length === 1 && r.body.invitado.estado === 'nueva');
  // correo que ya tenía cuenta de verdad
  const viejo = mkUser('viejo@correo.mx', { _password: 'la-suya' });
  sessions.cs_test_2 = { id: 'cs_test_2', payment_status: 'paid', amount_total: 34900, currency: 'mxn', subscription: 'sub_2', metadata: { guest: '1', plan: 'nba_mensual' }, customer_details: { email: 'viejo@correo.mx' } };
  subs.sub_2 = { id: 'sub_2', metadata: { guest: '1', plan: 'nba_mensual' } };
  grants = [];
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_2' } });
  t('correo con cuenta: estado existente, sin cuenta nueva', r.body.invitado.estado === 'existente' && users.length === 2, r);
  t('correo con cuenta: el acceso va a su cuenta de siempre', grants[0].uid === viejo.id && viejo._password === 'la-suya', grants);
  // compra normal con cuenta
  sessions.cs_test_3 = { id: 'cs_test_3', payment_status: 'paid', amount_total: 34900, currency: 'mxn', subscription: 'sub_3', metadata: { user_id: viejo.id, plan: 'nfl_mensual' }, customer_email: 'viejo@correo.mx' };
  grants = []; stripeCalls = [];
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_3' } });
  t('compra con cuenta: igual que antes, sin "invitado"', r.status === 200 && r.body.ok && !('invitado' in r.body) && grants[0].uid === viejo.id && stripeCalls.length === 0, r);
  sessions.cs_test_4 = { id: 'cs_test_4', payment_status: 'unpaid', metadata: { guest: '1', plan: 'nfl_mensual' }, customer_details: { email: 'x@y.mx' } };
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_4' } });
  t('sin pagar → 402 y no crea cuenta', r.status === 402 && users.length === 2, r);
  // pago único de invitado
  sessions.cs_test_5 = { id: 'cs_test_5', payment_status: 'paid', amount_total: 89900, currency: 'mxn', subscription: null, metadata: { guest: '1', plan: 'nfl_temporada' }, customer_details: { email: 'unico@correo.mx' } };
  grants = [];
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_5' } });
  t('pago único de invitado: cuenta pendiente + acceso', r.body.ok && r.body.invitado.estado === 'nueva' && grants[0].plan === 'nfl_temporada' && users.length === 3, r);

  // paquete NFL + NBA (29-dic-2026): la mensualidad de NBA más el pase de NFL en el primer cobro
  sessions.cs_test_6 = { id: 'cs_test_6', payment_status: 'paid', status: 'complete', amount_total: 69900, currency: 'mxn', subscription: 'sub_6', metadata: { guest: '1', plan: 'nba_mensual', paquete: 'nfl_nba', extra: 'nfl_temporada' }, customer_details: { email: 'paquete@correo.mx' } };
  subs.sub_6 = { id: 'sub_6', metadata: { guest: '1', plan: 'nba_mensual', paquete: 'nfl_nba' } };
  grants = [];
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_6' } });
  t('paquete NFL + NBA: da NBA mensual y el pase de NFL a la misma cuenta', r.body.ok && grants.length === 2 && grants[0].plan === 'nba_mensual' && grants[1].plan === 'nfl_temporada' && grants[0].uid === grants[1].uid, [r, grants]);
  t('paquete NFL + NBA: regresa como paquete y reporta los $699 cobrados', r.body.plan === 'nfl_nba' && r.body.value === 699, r);
  sessions.cs_test_7 = { id: 'cs_test_7', payment_status: 'paid', amount_total: 34900, currency: 'mxn', subscription: 'sub_2', metadata: { user_id: viejo.id, plan: 'nba_mensual', paquete: 'nfl_nba', extra: 'todo_permanente' }, customer_email: 'viejo@correo.mx' };
  grants = [];
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_7' } });
  t('paquete con un extra que no es el suyo: solo da el plan', grants.length === 1 && grants[0].plan === 'nba_mensual' && r.body.plan === 'nba_mensual', [r, grants]);

  /* ===== C. crear-cuenta vía tarjeta ===== */
  console.log('C. Crear la cuenta después de pagar con tarjeta');
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_1' } });
  t('informa: nueva + correo', r.status === 200 && r.body.estado === 'nueva' && r.body.email === 'nuevo@correo.mx' && r.body.pagado === true, r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_1', password: '123', telefono: '+525512345678' } });
  t('contraseña corta → 400', r.status === 400, r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_1', password: 'secreta1', telefono: '5512345678' } });
  t('teléfono sin formato → 400', r.status === 400, r);
  u = users[0];
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_1', password: 'secreta1', telefono: '+525512345678' } });
  t('fija contraseña y teléfono, deja de ser pendiente', r.status === 200 && r.body.ok && u._password === 'secreta1' && u.user_metadata.telefono === '+525512345678' && u.app_metadata.pendiente === false, [r, u]);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_1', password: 'otra-clave', telefono: '+525512345678' } });
  t('segundo intento NO cambia la contraseña → 409', r.status === 409 && r.body.existente && u._password === 'secreta1', r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_2', password: 'robada', telefono: '+525512345678' } });
  t('cuenta que ya existía: jamás se le cambia la contraseña', r.status === 409 && viejo._password === 'la-suya', r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_3', password: 'robada', telefono: '+525512345678' } });
  t('sesión de una compra CON cuenta → 400', r.status === 400 && viejo._password === 'la-suya', r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_4', password: 'secreta1', telefono: '+525512345678' } });
  t('sesión sin pagar → 402', r.status === 402, r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_inexistente', password: 'secreta1', telefono: '+525512345678' } });
  t('sesión que no existe → error, sin tocar nada', r.status >= 400, r);
  r = await C('crear-cuenta.js', { body: { via: 'stripe', session_id: "cs_test_1' OR 1" } });
  t('session_id raro → 400', r.status === 400, r);

  /* ----- correo mal escrito en Stripe (30-dic-2026) ----- */
  console.log('C2. Corregir el correo que se escribió mal en Stripe');
  reset();
  const TELOK = '+525512345678';
  sessions.cs_test_mal = { id: 'cs_test_mal', payment_status: 'paid', status: 'complete', amount_total: 1999, currency: 'usd', subscription: 'sub_mal', customer: 'cus_mal', metadata: { guest: '1', plan: 'nba_mensual' }, customer_details: { email: 'ana@gmail.comcom' } };
  subs.sub_mal = { id: 'sub_mal', metadata: { guest: '1', plan: 'nba_mensual' } };
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_mal' } });
  t('correo malo: el pago NO se pierde, la cuenta y el acceso existen', r.body.ok && users.length === 1 && grants.length === 1, r);
  const ana = users[0];
  const pide = (email, extra) => C('crear-cuenta.js', { body: { via: 'stripe', session_id: 'cs_test_mal', password: 'secreta1', telefono: TELOK, email, ...extra } });
  r = await pide('ana@gmail.comcom');
  t('con el correo malo no deja crear la cuenta', r.status === 400 && ana.app_metadata.pendiente === true && !ana.user_metadata.telefono, r);
  r = await pide(undefined);
  t('sin mandar correo tampoco (es el malo)', r.status === 400 && ana.app_metadata.pendiente === true, r);
  const ocupada = mkUser('ya@gmail.com', { _password: 'suya' });
  r = await pide('ya@gmail.com');
  t('a un correo que ya tiene cuenta → 409 y nada cambia', r.status === 409 && !r.body.existente && ana.email === 'ana@gmail.comcom' && ocupada._password === 'suya' && !stripeCalls.some(c => c[0] === 'customers.update'), r);
  stubs._cusFalla = true;
  r = await pide('ana@gmail.com');
  t('si Stripe falla no se cambia la cuenta', r.status === 500 && ana.email === 'ana@gmail.comcom' && ana.app_metadata.pendiente === true, r);
  stubs._cusFalla = false;
  r = await pide(' Ana@Gmail.com ');
  t('corregido: cuenta con el correo bueno y su contraseña', r.status === 200 && r.body.email === 'ana@gmail.com' && ana.email === 'ana@gmail.com' && ana._password === 'secreta1' && ana.app_metadata.pendiente === false, [r, ana]);
  t('corregido: el cliente de Stripe también', stripeCalls.some(c => c[0] === 'customers.update' && c[1] === 'cus_mal' && c[2].email === 'ana@gmail.com'));
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_mal' } });
  t('recargar la página: misma cuenta, no nace otra con el correo malo', users.length === 2 && r.body.invitado.estado === 'existente' && r.body.invitado.email === 'ana@gmail.com', r);
  r = await pide('otro@gmail.com', { password: 'robada1' });
  t('ya creada: no se puede volver a cambiar', r.status === 409 && ana.email === 'ana@gmail.com' && ana._password === 'secreta1', r);
  dnsCaido = true;
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'sin@dns-lento.mx' } });
  t('si el DNS no contesta, la compra sigue', r.status === 200, r);
  dnsCaido = false;
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'x@no-existe-nada.mx' } });
  t('Mercado Pago con dominio que no existe → 400 y no crea cuenta', r.status === 400 && !users.some(x => /no-existe/.test(x.email)), r);
  stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'nfl_mensual', guest: 1 } });
  t('Stripe le recuerda revisar su correo', /correo/.test(stripeCalls[0][1].custom_text.submit.message));
  stripeCalls = [];
  r = await C('stripe-create.js', { body: { plan: 'nfl_temporada', guest: 1 }, query: { lang: 'en' } });
  t('…y en inglés en el pago único', /email/.test(stripeCalls[0][1].custom_text.submit.message));

  /* ===== D. webhook de Stripe ===== */
  console.log('D. Aviso de Stripe (por si el cliente cierra la pestaña)');
  reset();
  sessions.cs_test_9 = { id: 'cs_test_9', payment_status: 'paid', status: 'complete', subscription: 'sub_9', metadata: { guest: '1', plan: 'nhl_mensual' }, customer_details: { email: 'cerro@pestana.mx' } };
  subs.sub_9 = { id: 'sub_9', metadata: { guest: '1', plan: 'nhl_mensual' } };
  stubs._events.evt_1 = { id: 'evt_1', type: 'checkout.session.completed', data: { object: JSON.parse(JSON.stringify(sessions.cs_test_9)) } };
  r = await C('stripe-webhook.js', { body: { id: 'evt_1' } });
  t('checkout.session.completed de invitado: cuenta + acceso', r.status === 200 && users.length === 1 && grants[0].uid === users[0].id && grants[0].plan === 'nhl_mensual' && subs.sub_9.metadata.user_id === users[0].id, [r, grants]);
  r = await C('stripe-capture.js', { method: 'GET', query: { session_id: 'cs_test_9' } });
  t('y cuando sí vuelve: misma cuenta, todavía por reclamar', users.length === 1 && r.body.invitado.estado === 'nueva');
  // el cobro avisa ANTES que la sesión y la suscripción aún no tiene dueño
  reset();
  subs.sub_8 = { id: 'sub_8', metadata: { guest: '1', plan: 'nba_mensual' } };
  stubs._events.evt_2 = { id: 'evt_2', type: 'invoice.paid', api_version: '2026-05-27', data: { object: { id: 'in_1', billing_reason: 'subscription_create', subscription: 'sub_8', customer_email: 'primero@cobro.mx' } } };
  r = await C('stripe-webhook.js', { body: { id: 'evt_2' } });
  t('invoice.paid de invitado sin dueño: lo resuelve por correo', r.status === 200 && users.length === 1 && subs.sub_8.metadata.user_id === users[0].id && grants[0].uid === users[0].id, [r, grants]);
  stubs._events.evt_3 = { id: 'evt_3', type: 'invoice.paid', data: { object: { id: 'in_2', billing_reason: 'subscription_cycle', subscription: 'sub_8', customer_email: 'primero@cobro.mx' } } };
  grants = [];
  r = await C('stripe-webhook.js', { body: { id: 'evt_3' } });
  t('renovación del mes siguiente: se otorga a la misma cuenta', r.status === 200 && grants.length === 1 && grants[0].uid === users[0].id && users.length === 1, grants);
  const conCuenta = mkUser('con@cuenta.mx'); subs.sub_7 = { id: 'sub_7', metadata: { user_id: conCuenta.id, plan: 'nfl_mensual' } };
  stubs._events.evt_4 = { id: 'evt_4', type: 'invoice.paid', data: { object: { id: 'in_3', billing_reason: 'subscription_cycle', subscription: 'sub_7', customer_email: 'con@cuenta.mx' } } };
  grants = []; stripeCalls = [];
  r = await C('stripe-webhook.js', { body: { id: 'evt_4' } });
  t('renovación de un cliente con cuenta: igual que antes', grants.length === 1 && grants[0].uid === conCuenta.id && stripeCalls.length === 0, grants);

  // paquete NFL + NBA por el aviso de Stripe, y su renovación del mes siguiente
  reset();
  sessions.cs_test_10 = { id: 'cs_test_10', payment_status: 'paid', status: 'complete', subscription: 'sub_10', metadata: { guest: '1', plan: 'nba_mensual', paquete: 'nfl_nba', extra: 'nfl_temporada' }, customer_details: { email: 'paquete@aviso.mx' } };
  subs.sub_10 = { id: 'sub_10', metadata: { guest: '1', plan: 'nba_mensual', paquete: 'nfl_nba' } };
  stubs._events.evt_5 = { id: 'evt_5', type: 'checkout.session.completed', data: { object: JSON.parse(JSON.stringify(sessions.cs_test_10)) } };
  r = await C('stripe-webhook.js', { body: { id: 'evt_5' } });
  t('aviso del paquete: NBA mensual + pase de NFL', r.status === 200 && grants.length === 2 && grants[0].plan === 'nba_mensual' && grants[1].plan === 'nfl_temporada' && grants[1].uid === users[0].id, [r, grants]);
  stubs._events.evt_6 = { id: 'evt_6', type: 'invoice.paid', data: { object: { id: 'in_6', billing_reason: 'subscription_cycle', subscription: 'sub_10', customer_email: 'paquete@aviso.mx' } } };
  grants = [];
  r = await C('stripe-webhook.js', { body: { id: 'evt_6' } });
  t('renovación del paquete: solo NBA, el pase de NFL no se vuelve a dar', r.status === 200 && grants.length === 1 && grants[0].plan === 'nba_mensual', grants);

  /* ===== E. Mercado Pago ===== */
  console.log('E. Mercado Pago con solo el correo');
  reset();
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual' } });
  t('sin sesión y sin pedirlo como invitado → 401', r.status === 401, r);
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'no-es-correo' } });
  t('correo mal escrito → 400 y no crea cuenta', r.status === 400 && users.length === 0, r);
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: ' Compra@MP.mx ' } });
  u = users[0];
  let pre = mp.created[0];
  t('invitado: abre Mercado Pago', r.status === 200 && /mercadopago/.test(r.body.checkout_url), r);
  t('invitado: cuenta pendiente con ese correo', users.length === 1 && u.email === 'compra@mp.mx' && u.app_metadata.pendiente === true, u);
  t('invitado: la suscripción va ligada a su cuenta', pre.external_reference === u.id + ':nfl_mensual' && pre.payer_email === 'compra@mp.mx' && pre.auto_recurring.transaction_amount === 349, pre);
  const back = new URL(pre.back_url);
  t('invitado: vuelve al checkout con su enlace', back.pathname === '/checkout.html' && back.searchParams.get('via') === 'mp' && back.searchParams.get('u') === u.id && back.searchParams.get('k').length >= 30 && back.searchParams.get('pago') === 'ok' && back.searchParams.get('plan') === 'nfl_mensual', pre.back_url);
  t('invitado: el enlace se guardó como huella, no en claro', u.app_metadata.claims.length === 1 && u.app_metadata.claims[0].pre === pre.id && !JSON.stringify(u.app_metadata).includes(back.searchParams.get('k')), u.app_metadata);
  t('la respuesta al navegador NO trae el enlace', !JSON.stringify(r.body).includes(back.searchParams.get('k')));
  const K = back.searchParams.get('k');
  // inglés
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'compra@mp.mx' }, query: { lang: 'en' } });
  t('segundo intento: misma cuenta, y en inglés vuelve a /en/', users.length === 1 && new URL(mp.created[1].back_url).pathname === '/en/checkout.html' && u.app_metadata.claims.length === 2);
  const real1 = mkUser('real@cuenta.mx');
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'real@cuenta.mx' } });
  t('correo que ya tiene cuenta → 409 "inicia sesión"', r.status === 409 && r.body.login === true && mp.created.length === 2, r);
  tokens.tok = real1;
  r = await C('create-payment.js', { body: { plan: 'nfl_mensual' }, headers: { authorization: 'Bearer tok' } });
  t('con cuenta: igual que antes (vuelve a su modelo)', r.status === 200 && mp.created[2].back_url === 'https://dattip.com/nfl.html?pago=ok' && mp.created[2].external_reference === real1.id + ':nfl_mensual', mp.created[2]);
  // pago único
  r = await C('create-payment.js', { body: { plan: 'nfl_temporada', guest: 1, email: 'unico@mp.mx' } });
  const pref = mp.created[3]; const u2 = users.find(x => x.email === 'unico@mp.mx');
  t('pago único de invitado: éxito y pendiente vuelven al checkout', r.status === 200 && /\/checkout\.html\?plan=nfl_temporada&via=mp&u=/.test(pref.back_urls.success) && /pago=ok&val=\d+$/.test(pref.back_urls.success) && /pago=pendiente$/.test(pref.back_urls.pending) && pref.external_reference === u2.id + ':nfl_temporada', pref.back_urls);
  const K2 = new URL(pref.back_urls.success).searchParams.get('k');

  console.log('F. Crear la cuenta después de pagar con Mercado Pago');
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: K } });
  t('sin pagar todavía: pagado = false', r.status === 200 && r.body.estado === 'nueva' && r.body.pagado === false && r.body.email === 'compra@mp.mx', r);
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: K, password: 'secreta1', telefono: '+525512345678' } });
  t('sin pagar no se puede fijar la cuenta → 402', r.status === 402 && u.app_metadata.pendiente === true, r);
  mp.pre[pre.id].status = 'authorized';
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: 'llave-inventada', password: 'secreta1', telefono: '+525512345678' } });
  t('llave inventada → 400', r.status === 400 && u.app_metadata.pendiente === true, r);
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: real1.id, k: K } });
  t('llave de otro usuario: la cuenta real solo dice "inicia sesión"', r.status === 200 && r.body.estado === 'existente' && !real1._password, r);
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: K } });
  t('ya pagado: pagado = true', r.body.pagado === true, r);
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: K, password: 'secreta1', telefono: '+525512345678' } });
  t('fija la cuenta', r.status === 200 && r.body.ok && u._password === 'secreta1' && u.app_metadata.pendiente === false && !u.app_metadata.claims, [r, u.app_metadata]);
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u.id, k: K, password: 'otra-clave', telefono: '+525512345678' } });
  t('el enlace ya no sirve para cambiar la contraseña', r.status !== 200 || !r.body.ok ? u._password === 'secreta1' : (r.body.estado === 'existente' && u._password === 'secreta1'), r);
  // pago único: se prueba con el payment_id del regreso
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u2.id, k: K2 } });
  t('pago único sin payment_id: no pagado', r.body.pagado === false, r);
  mp.pay['900001'] = { status: 'approved', external_reference: real1.id + ':nfl_temporada' };
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u2.id, k: K2, payment_id: '900001' } });
  t('pago aprobado de OTRO usuario no cuenta', r.body.pagado === false, r);
  mp.pay['900002'] = { status: 'approved', external_reference: u2.id + ':nfl_temporada' };
  r = await C('crear-cuenta.js', { body: { via: 'mp', u: u2.id, k: K2, payment_id: '900002', password: 'secreta2', telefono: '+525512345678' } });
  t('pago único aprobado: fija la cuenta', r.status === 200 && u2._password === 'secreta2', r);

  /* ===== G. alta normal que choca con una cuenta pendiente ===== */
  console.log('G. Dejó su correo en Mercado Pago, no pagó y luego se registra');
  reset();
  await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'abandono@mp.mx' } });
  u = users[0];
  r = await C('crear-cuenta.js', { body: { via: 'alta', email: 'abandono@mp.mx', password: 'secreta1', telefono: '+525512345678' } });
  t('sin ninguna compra: puede registrarse normal', r.status === 200 && u._password === 'secreta1' && u.app_metadata.pendiente === false, r);
  await C('create-payment.js', { body: { plan: 'nfl_mensual', guest: 1, email: 'pago@mp.mx' } });
  const pagador = users[1]; entRows.push({ user_id: pagador.id, plan: 'nfl_mensual', active: true });
  const antes = pagador._password;
  r = await C('crear-cuenta.js', { body: { via: 'alta', email: 'pago@mp.mx', password: 'robada', telefono: '+525512345678' } });
  t('con una compra hecha: NO se puede tomar solo con el correo', r.status === 409 && pagador._password === antes && pagador.app_metadata.pendiente === true, r);
  const normal = mkUser('normal@correo.mx', { _password: 'la-suya' });
  r = await C('crear-cuenta.js', { body: { via: 'alta', email: 'normal@correo.mx', password: 'robada', telefono: '+525512345678' } });
  t('cuenta normal: intocable', r.status === 409 && normal._password === 'la-suya', r);
  r = await C('crear-cuenta.js', { body: { via: 'alta', email: 'nadie@correo.mx', password: 'x12345', telefono: '+525512345678' } });
  t('correo sin cuenta: mismo mensaje', r.status === 409, r);
  r = await C('crear-cuenta.js', { body: { via: 'otra' } });
  t('vía desconocida → 400', r.status === 400, r);
  r = await C('crear-cuenta.js', { method: 'GET' });
  t('GET → 405', r.status === 405, r);

  console.log(`\n${ok} bien, ${bad} mal`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('TRONÓ', e); process.exit(2); });
