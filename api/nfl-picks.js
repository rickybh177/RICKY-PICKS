/* ============================================================
   GET /api/nfl-picks?week=N
   MODELO NFL 26-27 — FREEMIUM con paywall server-side (mismo
   esquema que MLB):

   - Invitado (sin sesión o sin plan): el juego DESTACADO de la
     jornada va completo (es el pick gratis); el resto llega SIN
     veredictos, sin mercados, sin props y sin análisis
     (locked: true). El candado es real: esos datos nunca salen
     del servidor; el blur del frontend es solo cosmético.
   - Plan nfl_* / combo_* vigente (o admin): jornada completa.

   Vigencia del plan = PLANS[plan].days desde entitlements.updated_at.
   ============================================================ */
const { buildWeek } = require('../lib/nfl/model');
const { getUserFromToken, getEntitlement } = require('../lib/supabaseAdmin');
const { entitlementGrants } = require('../lib/plans');
const { kvGet, kvPut } = require('../lib/odds/theoddsapi');
const { pickBest, pickDeCard, forzado, sinRegalo } = require('../lib/nfl/featured');

const ADMIN_EMAILS = ['rickybh17@gmail.com'];
const IS_DEV = !process.env.VERCEL && process.env.NODE_ENV !== 'production';

const _cache = new Map(); // week -> { at, value }
const TTL = 5 * 60 * 1000;

/* ---- pick gratis de la semana ----
   El destacado es el juego con el pick más probable estadísticamente
   (los BET mandan) entre los que NO han arrancado, y se persiste en
   el bucket de Supabase Storage para que no baile entre corridas.

   Estados:
   - por empezar: puede re-elegirse si llegan momios que revelen uno
     mejor;
   - EN JUEGO: congelado (la línea previa ya no se puede tomar, pero
     el usuario está siguiendo ese partido);
   - TERMINADO: pasa al siguiente juego sin empezar de la semana.
     Antes se quedaba congelado hasta el lunes y el landing mostraba
     un pick ya jugado —y perdido— como si fuera apostable (reportado
     el 28-ago-2026: Falcons @ Dolphins, perdió 17-12, seguía en
     portada). Si ya NO queda ningún juego por empezar, se conserva el
     último: ahí sí la semana terminó y el frontend avisa "ya se jugó"
     y manda al modelo completo. */
/* La elección (regla compartida + overrides manuales) vive en
   lib/nfl/featured.js, junto a la de los otros tres modelos. Aquí
   se queda solo el clavado en el KV, que necesita la máquina de
   estados de la semana. */

async function resolveFeatured(value) {
  const games = (value.games || []).filter(g => !g.error);
  if (!games.length) return null;
  const kvKey = `nfl-free-${value.season}-st${value.seasontype}-w${value.week}`;
  const saved = await kvGet(kvKey);
  /* Semana sin pick gratis (el gratis ya es de la siguiente): se borra
     el clavado para que /api/nfl-props tampoco le abra ese juego. */
  if (sinRegalo(value)) {
    if (saved && saved.id) await kvPut(kvKey, { id: null });
    return null;
  }
  const savedGame = saved && saved.id ? games.find(g => g.id === saved.id) : null;
  /* Un override manual manda por encima de todo, incluido el congelado
     de abajo: es una decisión explícita del dueño ("ponlo YA") y no
     debe esperar a que termine el partido que estaba destacado. Se
     guarda en el KV para que /api/nfl-props le abra los props de ESTE
     juego al invitado. Un override de un juego ya terminado no cuenta. */
  const fijado = forzado(games.filter(g => g.state !== 'post'));
  if (fijado) {
    if (!savedGame || savedGame.id !== fijado.id) await kvPut(kvKey, { id: fijado.id });
    return fijado.id;
  }
  // en juego: congelado (aunque sus momios ya hayan desaparecido)
  if (savedGame && savedGame.state === 'in') return savedGame.id;
  const pool = games.filter(g => g.state === 'pre');
  // terminado y sin nada por empezar: la semana acabó, se conserva
  if (savedGame && savedGame.state === 'post' && !pool.length) return savedGame.id;
  const id = pickBest(pool.length ? pool : games);
  if (id && (!savedGame || savedGame.id !== id)) await kvPut(kvKey, { id });
  return id || (savedGame ? savedGame.id : null);
}

/* Versión censurada de un juego para invitados: se queda lo que
   ya es público (equipos, hora, sede, marcador) y se va TODO lo
   que produce el modelo. */
function lockGame(g) {
  return {
    id: g.id,
    date: g.date,
    venue: g.venue,
    neutral: g.neutral,
    preseason: g.preseason,
    home: g.home,
    away: g.away,
    state: g.state,
    score: g.score,
    rest: g.rest,
    locked: true,
  };
}

module.exports = async function handler(req, res) {
  require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  // ---- nivel de acceso ----
  let access = 'guest';
  /* Llamada interna de la cola de Instagram (api/ig-queue.js): el cron
     no tiene sesión de Supabase, se identifica con el CRON_SECRET en
     x-internal-auth y recibe el tablero completo, como el admin. */
  if (process.env.CRON_SECRET && req.headers['x-internal-auth'] === process.env.CRON_SECRET) access = 'full';
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (token && access !== 'full') {
    const user = await getUserFromToken(token);
    if (user) {
      if (ADMIN_EMAILS.includes(user.email)) access = 'full';
      else {
        const ent = await getEntitlement(user.id, user.email, 'nfl');
        if (entitlementGrants(ent, 'nfl')) access = 'full';
      }
    }
  }
  // dev local: acceso completo, salvo que se pida ver como invitado
  if (IS_DEV && access === 'guest' && req.query.as !== 'guest') access = 'full';

  const week = req.query && req.query.week ? Number(req.query.week) : null;
  // st: 1 pretemporada · 2 regular · vacío = fase actual del calendario
  const st = req.query && req.query.st ? Number(req.query.st) : null;
  const refresh = req.query && req.query.refresh === '1' && access === 'full';

  const semana = async (week, st) => {
    const key = (st || 'auto') + ':' + (week || 'auto');
    const hit = _cache.get(key);
    if (!refresh && hit && Date.now() - hit.at < TTL) return hit.value;
    const value = await buildWeek(week, st);
    value.featured_id = await resolveFeatured(value);
    _cache.set(key, { at: Date.now(), value });
    if (key === 'auto:auto') _cache.set(value.seasontype + ':' + value.week, { at: Date.now(), value });
    return value;
  };

  try {
    let value = await semana(week, st);
    /* El invitado que llega sin pedir semana entra directo a la
       siguiente, que es donde está el pick gratis. Quien tiene plan
       sigue viendo la semana en curso con el juego que falta. */
    if (!week && access === 'guest' && sinRegalo(value)) value = await semana(value.week + 1, value.seasontype);
    res.setHeader('Cache-Control', 'no-store');
    /* Veredicto que debe enseñar la card del destacado. Viaja resuelto
       desde aquí porque el front de NFL lo calculaba por su cuenta y
       así no habría forma de fijar un mercado a mano. */
    const destacado = (value.games || []).find(g => g.id === value.featured_id) || null;
    const featured_pick = pickDeCard(destacado);
    if (access === 'full') {
      return res.status(200).json({ ...value, featured_pick, access: 'full' });
    }
    // invitado: destacado completo, el resto bloqueado
    const games = (value.games || []).map(g =>
      g.id === value.featured_id ? g : lockGame(g));
    return res.status(200).json({
      ...value,
      featured_pick,
      access: 'guest',
      locked_count: games.filter(g => g.locked).length,
      games,
    });
  } catch (e) {
    console.error('nfl-picks:', e);
    return res.status(500).json({ error: 'Error al correr el modelo NFL.' });
  }
};
