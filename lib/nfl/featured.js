/* ============================================================
   Elección del juego DESTACADO de NFL (el pick gratis de la semana).

   Por defecto lo elige lib/free-pick.js: seguridad + intriga, y sin
   regalar el partidazo (ver ahí el porqué). El dueño puede fijar uno
   a mano con OVERRIDES.

   Vive aquí —y no suelto dentro de api/nfl-picks.js— para que los
   overrides de los cuatro modelos estén en el mismo lugar: cuando hay
   que quitarlos, se quitan de un solo jalón. El clavado en el KV (que
   el destacado no brinque a media semana) se queda en el endpoint,
   que es quien tiene la máquina de estados de la semana.
   ============================================================ */

const { elegir, puntaje, veredictoDeCard } = require('../free-pick');

/* Overrides manuales, mismo formato que Liga MX y Europa:
     home / away  el matchup (el orden no importa)
     team         alternativa: el próximo juego de ese equipo
     mercado      OPCIONAL: qué veredicto enseña la card, por texto
                  dentro del label. Si no existe, cae al normal.

   Vacío = manda la regla automática (lib/free-pick.js). */
const OVERRIDES = [
  /* Vacío desde el 20-nov-2026: el dueño pidió quitar el de los
     Steelers (salía siempre) y dejar que la regla varíe cada semana.
     Los de Bears–Eagles (sem. 3) y Bears–Buccaneers (sem. 9) ya se
     jugaron. */
  // Semana 17: el dueño lo quiere de domingo (27-dic-2026). Entre los
  // del domingo 3-ene es el mejor según la regla de lib/free-pick.js.
  { home: 'Cardinals', away: 'Raiders' },
];

/* Semanas que ya no regalan pick: el gratis pasa a la siguiente.
   27-dic-2026: de la 16 solo quedaba Giants @ Lions del lunes y el
   dueño no lo quiere de gratis. Caduca sola: al acabar la 16 el sitio
   avanza a la 17. */
const SIN_REGALO = [{ season: 2026, seasontype: 2, week: 16 }];
function sinRegalo(v) {
  return !!v && SIN_REGALO.some(s => s.season === Number(v.season) && s.seasontype === v.seasontype && s.week === v.week);
}

const norm = s => String(s || '').trim().toLowerCase();

function coincide(g, ov) {
  if (!g || !g.home || !g.away) return false;
  if (ov.team) return norm(g.home.name) === norm(ov.team) || norm(g.away.name) === norm(ov.team);
  return (norm(g.home.name) === norm(ov.home) && norm(g.away.name) === norm(ov.away)) ||
         (norm(g.home.name) === norm(ov.away) && norm(g.away.name) === norm(ov.home));
}

/* El juego fijado a mano dentro de esta lista, o null. */
function forzado(pool) {
  for (const ov of OVERRIDES) {
    const hit = (pool || []).find(g => coincide(g, ov));
    if (hit) return hit;
  }
  return null;
}

/* ¿Este juego está fijado a mano? Devuelve el override (con su
   `mercado`) o null. */
function overrideDe(g) {
  return OVERRIDES.find(ov => coincide(g, ov)) || null;
}

/* El veredicto que debe enseñar la card de este juego: el que fija el
   override si existe, o el que manda por rango y probabilidad. */
function pickDeCard(g) {
  if (!g) return null;
  const ov = overrideDe(g);
  const v = veredictoDeCard(g.verdicts, ov && ov.mercado);
  return v ? { verdict: v.verdict, label: v.label, prob: v.prob } : null;
}

/* El destacado de una lista: manda el override; si no, la regla
   compartida (seguridad + intriga). Devuelve el id. */
function pickBest(list) {
  if (!list || !list.length) return null;
  const g = forzado(list) || elegir(list, x => ({
    liga: 'nfl', home: x.home.name, away: x.away.name, verdicts: x.verdicts,
  }));
  return g ? g.id : null;
}

/* Puntaje suelto (lo usa el endpoint para comparar contra el clavado). */
function score(g) {
  return puntaje({ liga: 'nfl', home: g.home.name, away: g.away.name, verdicts: g.verdicts });
}

module.exports = { pickBest, forzado, overrideDe, pickDeCard, score, OVERRIDES, sinRegalo };
