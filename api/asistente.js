/* ============================================================
   /api/asistente — la IA de Dattip (lib/asistente.js).

   GET   → ¿se le enseña el botón a este visitante?
           { activo, ligas, quedan, tope }. Solo clientes con al menos
           un modelo vigente. Sin ANTHROPIC_API_KEY en el servidor todo
           queda apagado y el sitio no cambia.
   POST  → { mensajes: [{ role, content }], liga, lang, tz }
           Contesta por partes, un JSON por renglón:
             {"t":"texto"}        un pedazo de la respuesta
             {"fin":true,"quedan":n}
             {"error":"tope"|"saturado"|"falla"}

   Variables de entorno:
     ANTHROPIC_API_KEY   la llave de la Claude API (obligatoria)
     ASISTENTE_MODELO    por defecto claude-opus-5-6
     ASISTENTE_TOPE      mensajes por cliente por día (30)

   Desarrollo local sin llave: modo demostración (respuesta fija) para
   poder probar la ventana. ?as=nba,nfl simula a un cliente con solo
   esas ligas.
   ============================================================ */
const AnthropicSdk = require('@anthropic-ai/sdk');
const Anthropic = AnthropicSdk.default || AnthropicSdk;
const { getUserFromToken, getEntitlements } = require('../lib/supabaseAdmin');
const { entitlementGrants } = require('../lib/plans');
const { ADMIN_EMAILS, IS_DEV } = require('../lib/auth-cron');
const { getJson, baseUrl } = require('../lib/ig/plan');
const ia = require('../lib/asistente');

const MODELO = process.env.ASISTENTE_MODELO || 'claude-opus-5-6';
const MAX_TURNOS = 12, MAX_LETRAS = 1200;

let _cliente = null;
const cliente = () => (_cliente = _cliente || new Anthropic({ timeout: 90_000, maxRetries: 1 }));

async function quien(req) {
  const todas = new Set(ia.ORDEN);
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (IS_DEV) {
    const as = req.query && req.query.as;
    if (as === 'guest') return null;
    const tiene = as ? new Set(String(as).split(',').filter(l => ia.LIGAS[l])) : todas;
    return { uid: 'dev', tiene };
  }
  const user = token ? await getUserFromToken(token).catch(() => null) : null;
  if (!user) return null;
  if (ADMIN_EMAILS.includes(user.email)) return { uid: user.id, tiene: todas };
  const ents = await getEntitlements(user.id, user.email);
  const tiene = new Set(ia.ORDEN.filter(l => {
    const e = ents.find(x => x.product === l && x.active);
    return !!(e && entitlementGrants(e, l));
  }));
  return { uid: user.id, tiene };
}

function limpia(mensajes) {
  const out = [];
  for (const m of Array.isArray(mensajes) ? mensajes.slice(-MAX_TURNOS) : []) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') continue;
    const content = m.content.trim().slice(0, MAX_LETRAS);
    if (content) out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.length && out[out.length - 1].role === 'user' ? out : null;
}

/* El tablero recién pedido de la liga donde está el cliente: ahí es
   donde más importa que el pick sea el que está viendo en pantalla. */
const interno = () => (process.env.CRON_SECRET ? { 'x-internal-auth': process.env.CRON_SECRET } : {});
async function tableroVivo(liga) {
  try {
    const d = await getJson(baseUrl() + ia.LIGAS[liga].api, 8000, interno());
    if (d.access && d.access !== 'full') return null;
    return d.games || [];
  } catch (e) { return null; }
}
/* Picks de jugador de NBA y NFL, con la misma llamada que hace la
   página al cargar (misma regla de créditos de momios: casi todo sale
   de lo ya guardado). Los ids salen de la foto para no esperar al
   tablero. */
async function propsVivos(liga, foto) {
  if ((liga !== 'nba' && liga !== 'nfl') || !foto) return null;
  const hasta = Date.now() + 36 * 3600e3;
  const ids = (foto.games || []).filter(g => Date.parse(g.date) <= hasta).map(g => g.id).slice(0, 20);
  if (!ids.length) return null;
  const q = new URLSearchParams({ previo: ids.join(',') });
  if (liga === 'nfl') { if (!foto.meta || !foto.meta.week) return null; q.set('week', foto.meta.week); q.set('st', foto.meta.st || 2); }
  try {
    const d = await getJson(`${baseUrl()}/api/${liga}-props?${q}`, 8000, interno());
    const out = {};
    for (const [id, v] of Object.entries(d.previo || {})) { const p = ia.propsDe(v); if (p.length) out[id] = p; }
    return out;
  } catch (e) { return null; }
}

const DEMO = (ctx, tiene) => {
  const falta = ia.ORDEN.find(l => !tiene.has(l));
  return 'MODO DEMOSTRACIÓN (falta la llave de la IA).\n\n' +
    `En el tablero de este cliente hay ${ctx.abiertos} PICK abiertos y ${ctx.candados} con candado.\n\n` +
    '• **Clippers +11.5** (Clippers en Cavaliers, hoy 6:00 pm) · pasa 60 de cada 100\n' +
    '• **Menos de 224.5 puntos** (Nets en Kings, hoy 5:00 pm) · pasa 57 de cada 100\n\n' +
    'Juntos pasan unas 34 de cada 100.' + (falta ? `\n\n[[modelo:${falta}]]` : '');
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const conLlave = !!process.env.ANTHROPIC_API_KEY;
  const demo = !conLlave && IS_DEV;
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Método no permitido.' }); }

  /* Apagada (sin llave): ni siquiera se pregunta quién es. */
  if (!conLlave && !demo) return req.method === 'GET' ? res.status(200).json({ activo: false }) : res.status(403).json({ error: 'La IA no está encendida.' });

  let yo = null;
  try { yo = await quien(req); } catch (e) { console.error('asistente quien:', e.message); }
  const activo = (conLlave || demo) && !!yo && yo.tiene.size > 0;

  if (req.method === 'GET') {
    if (!activo) return res.status(200).json({ activo: false });
    const uso = await ia.usoDe(yo.uid);
    return res.status(200).json({ activo: true, ligas: [...yo.tiene], quedan: Math.max(0, ia.TOPE_DIA - uso.n), tope: ia.TOPE_DIA });
  }

  if (!activo) return res.status(403).json({ error: 'La IA viene con tu modelo.' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const mensajes = limpia(b.mensajes);
  if (!mensajes) return res.status(400).json({ error: 'Falta la pregunta.' });
  const lang = b.lang === 'en' ? 'en' : 'es';
  const tz = typeof b.tz === 'string' ? b.tz.slice(0, 64) : undefined;

  const uso = await ia.usoDe(yo.uid);
  if (uso.n >= ia.TOPE_DIA) return res.status(429).json({ error: 'tope', tope: ia.TOPE_DIA });

  const liga = ia.LIGAS[b.liga] && yo.tiene.has(b.liga) ? b.liga : null;
  const tablero = await ia.leeTablero();
  const [games, props] = liga ? await Promise.all([tableroVivo(liga), propsVivos(liga, tablero[liga])]) : [null, null];
  const ctx = ia.contexto({ tablero, tiene: yo.tiene, lang, tz, vivo: liga ? { liga, games, props } : null });
  const quedan = await ia.cuenta(yo.uid);

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('X-Accel-Buffering', 'no');
  const manda = o => res.write(JSON.stringify(o) + '\n');

  if (demo) {
    for (const parte of DEMO(ctx, yo.tiene).match(/[\s\S]{1,14}/g)) { manda({ t: parte }); await new Promise(r => setTimeout(r, 25)); }
    manda({ fin: true, quedan });
    return res.end();
  }

  const params = {
    model: MODELO,
    max_tokens: 8000,
    output_config: { effort: 'low' },   // chat corto: pensar poco es suficiente y cuesta menos
    system: ia.sistema({ lang, tz, ctx, tiene: yo.tiene }),
    messages: mensajes,
  };
  /* Si el filtro de seguridad rechaza una pregunta, que otro modelo la
     conteste en la misma llamada. Haiku no tiene esa opción. */
  const conRespaldo = !/haiku/.test(MODELO);
  const abre = respaldo => (respaldo
    ? cliente().beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : cliente().messages.stream(params));

  let escrito = false, stream = null;
  const corta = () => { try { if (stream) stream.abort(); } catch (e) {} };
  /* Si el cliente cierra la ventana a media respuesta, se corta la
     llamada para no pagar el resto. (`res`, no `req`: el 'close' de la
     petición salta en cuanto se termina de leer el cuerpo.) */
  if (typeof res.on === 'function') res.on('close', () => { if (!res.writableEnded) corta(); });

  const corre = async respaldo => {
    stream = abre(respaldo);
    for await (const ev of stream) {
      if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta' && ev.delta.text) { escrito = true; manda({ t: ev.delta.text }); }
    }
    return stream.finalMessage();
  };

  try {
    let final;
    try { final = await corre(conRespaldo); }
    catch (e) {
      /* La opción de respaldo es beta: si la API la rechaza antes de
         escribir nada, se intenta una vez sin ella. */
      if (!(conRespaldo && !escrito && e instanceof Anthropic.BadRequestError)) throw e;
      console.error('asistente: sin respaldo →', e.message);
      final = await corre(false);
    }
    const u = final.usage || {};
    console.log('asistente uso', JSON.stringify({ modelo: final.model, in: u.input_tokens, cache_w: u.cache_creation_input_tokens, cache_r: u.cache_read_input_tokens, out: u.output_tokens, stop: final.stop_reason }));
    if (final.stop_reason === 'refusal' && !escrito) manda({ t: lang === 'en' ? 'I can only help with the picks on your models.' : 'Solo puedo ayudarte con los picks de tus modelos.' });
    manda({ fin: true, quedan });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('asistente: llave inválida o sin permiso:', e.message); manda({ error: 'falla' }); }
    else if (e instanceof Anthropic.RateLimitError) { console.error('asistente: límite de la API:', e.message); manda({ error: 'saturado' }); }
    else if (e instanceof Anthropic.APIUserAbortError) { /* el cliente cerró la ventana */ }
    else if (e instanceof Anthropic.APIError) { console.error('asistente: API', e.status, e.message); manda({ error: e.status >= 500 ? 'saturado' : 'falla' }); }
    else { console.error('asistente:', e); manda({ error: 'falla' }); }
  }
  res.end();
};
