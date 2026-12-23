/* ============================================================
   GET /api/mx-free
   PÚBLICO. Devuelve UN solo partido de Liga MX — el pick con más
   convicción de la jornada — con datos mínimos para la card del
   landing. Solo probabilidades; la cartelera completa sigue
   gated en /api/mx-picks.
   ============================================================ */
const { buildBoard } = require('../lib/mx/model');
const { featuredGame, overrideDe } = require('../lib/mx/featured');
const { veredictoDeCard } = require('../lib/free-pick');

let _cache = null; // { at, value }
const TTL = 10 * 60 * 1000;

module.exports = async function handler(req, res) {
  require('../lib/en').wrap(req, res); // sitio en inglés: ?lang=en traduce la respuesta
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  try {
    let value;
    if (_cache && Date.now() - _cache.at < TTL) {
      value = _cache.value;
    } else {
      const board = await buildBoard();
      /* MISMA elección que /api/mx-picks (incluye overrides manuales):
         si divergen, el landing muestra un partido gratis y la página
         del modelo otro. */
      const best = featuredGame(board.games || []);
      if (!best) {
        value = { jornada: board.jornada, game: null };
      } else {
        /* Si el partido está fijado a mano con `mercado`, la card enseña
           ESE veredicto; si no, el mejor BET (y de último, el primero). */
        const ov = overrideDe(best);
        /* UNA sola función decide el veredicto de la card (lib/free-pick):
           el forzado por override si lo hay, y si no el mejor de los
           REGALABLES —la doble oportunidad queda fuera por regla—. Antes
           este endpoint tenía su propia cadena y se habría saltado la
           regla en cuanto cambiara la de allá. */
        const topPick = veredictoDeCard(best.verdicts, ov && ov.mercado);
        value = {
          jornada: board.jornada,
          tournament: board.tournament,
          game: {
            id: best.id,
            date: best.date,
            venue: best.venue,
            home: { abbr: best.home.abbr, name: best.home.name, logo: best.home.logo, form: best.home.form },
            away: { abbr: best.away.abbr, name: best.away.name, logo: best.away.logo, form: best.away.form },
            moneyline: best.markets ? best.markets.moneyline : null,
            pick: topPick ? { label: topPick.label, verdict: topPick.verdict, prob: topPick.prob, line_txt: topPick.line_txt } : null,
            /* Igual que en MLB: el partido gratis completo (veredictos y
               distribución del margen). /api/mx-picks ya lo sirve entero
               a invitados; aquí evita pedir toda la jornada. */
            verdicts: best.verdicts || [],
            margin_dist: (best.markets && best.markets.margin_dist) || [],
          },
        };
      }
      _cache = { at: Date.now(), value };
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(value);
  } catch (e) {
    console.error('mx-free:', e);
    return res.status(500).json({ error: 'Sin datos por ahora.' });
  }
};
