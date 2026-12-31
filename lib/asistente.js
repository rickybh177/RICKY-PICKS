/* ============================================================
   La IA de Dattip (31-dic-2026).

   El dueño: "varios de mis clientes que tienen el modelo no tienen
   criterio para saber qué meter, y yo no tengo tiempo de estar viendo
   todos los picks". Esto es un chat dentro del modelo que lee lo que
   el modelo YA marcó y le ayuda al cliente a decidir: qué meter hoy,
   cómo armar un parlay, cuál pasa más. No opina por su cuenta: la
   regla del sitio es que se enseña lo que marca el modelo.

   Tres piezas:
   - FOTO: una vez por hora, la libreta ya descarga el tablero completo
     de cada liga. De ahí se guarda un resumen chico (PICK y MAYBE de
     lo que viene en 3 días) en el KV: `asistente-tablero`. Así cada
     pregunta cuesta leer un solo objeto, no 14 tableros.
   - CONTEXTO: por cliente. De las ligas que SÍ tiene, los picks
     completos. De las que NO tiene, solo qué partidos traen pick y
     cuántos, nunca cuál. Eso último es lo que le permite decir "tu
     parlay sube con el de NBA de hoy" sin regalar nada: lo bloqueado
     jamás llega al modelo de lenguaje, así que no hay pregunta
     tramposa que se lo pueda sacar.
   - TOPE: mensajes por cliente por día, para que el gasto tenga techo.
   ============================================================ */
const { kvGet, kvPut } = require('./odds/theoddsapi');

const KV_TABLERO = 'asistente-tablero';
const MX_TZ = 'America/Mexico_City';
const VENTANA_H = 72;          // lo que se guarda en la foto
const VENTANA_CANDADO_H = 48;  // lo que se anuncia de ligas que no tiene
const MAX_JUEGOS = 14;         // por liga, en el contexto
const MAX_CANDADO = 5;
const TOPE_DIA = Math.max(1, parseInt(process.env.ASISTENTE_TOPE, 10) || 30);

/* Ligas en el orden del sitio (ver memoria: orden de modelos). `api`
   solo hace falta para el tablero en vivo de la liga donde está el
   cliente. */
const LIGAS = {
  nfl:        { es: 'NFL',           en: 'NFL',             api: '/api/nfl-picks' },
  nba:        { es: 'NBA',           en: 'NBA',             api: '/api/nba-picks' },
  mx:         { es: 'Liga MX',       en: 'Liga MX',         api: '/api/mx-picks' },
  ucl:        { es: 'Champions',     en: 'Champions League', api: '/api/euro-picks?liga=ucl' },
  laliga:     { es: 'LaLiga',        en: 'LaLiga',          api: '/api/euro-picks?liga=laliga' },
  epl:        { es: 'Premier',       en: 'Premier League',  api: '/api/euro-picks?liga=epl' },
  nhl:        { es: 'NHL',           en: 'NHL',             api: '/api/nhl-picks' },
  mls:        { es: 'MLS',           en: 'MLS',             api: '/api/euro-picks?liga=mls' },
  bundesliga: { es: 'Bundesliga',    en: 'Bundesleague',    api: '/api/euro-picks?liga=bundesliga' },
  seriea:     { es: 'Serie A',       en: 'Serie A',         api: '/api/euro-picks?liga=seriea' },
  ligue1:     { es: 'Ligue 1',       en: 'Ligue 1',         api: '/api/euro-picks?liga=ligue1' },
  uel:        { es: 'Europa League', en: 'Europa League',   api: '/api/euro-picks?liga=uel' },
  uecl:       { es: 'Conference',    en: 'Conference League', api: '/api/euro-picks?liga=uecl' },
};
const ORDEN = Object.keys(LIGAS);

/* ---------- 1) la foto ---------- */
const RANGO = { bet: 0, maybe: 1 };
const peso = v => (v.edge != null ? 2 + v.edge : v.market === 'double_chance' ? v.prob - 1 : v.prob);
const nombre = t => (t && (t.name || t.abbr)) || '';

/* De un tablero completo (el que ve un suscriptor) a lo que la IA
   necesita: partidos por jugarse con sus PICK y MAYBE. */
function resumen(games, now = Date.now()) {
  const out = [];
  for (const g of games || []) {
    const date = g.date || g.game_date;
    const t = Date.parse(date);
    const state = g.state || (g.status === 'Final' ? 'post' : 'pre');
    if (!Number.isFinite(t) || state !== 'pre' || t <= now || t > now + VENTANA_H * 3600e3) continue;
    const vs = (g.verdicts || []).filter(v => v.verdict in RANGO)
      .sort((a, b) => RANGO[a.verdict] - RANGO[b.verdict] || peso(b) - peso(a)).slice(0, 6);
    out.push({
      id: String(g.id != null ? g.id : g.gamePk), date,
      home: nombre(g.home), away: nombre(g.away),
      picks: vs.map(v => ({ v: v.verdict, label: v.label, prob: +Number(v.prob).toFixed(3),
        edge: v.edge != null ? +Number(v.edge).toFixed(3) : null, txt: v.line_txt || '' })),
    });
  }
  return out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

/* La libreta llama esto con cada tablero que ya descargó. */
function anota(tablero, liga, d, now = Date.now()) {
  if (!LIGAS[liga] || !d) return;
  tablero[liga] = { at: new Date(now).toISOString(), games: resumen(d.games, now) };
  if (d.week != null) tablero[liga].meta = { week: d.week, st: d.seasontype };   // NFL: hace falta para pedir sus props
}
async function leeTablero() { return (await kvGet(KV_TABLERO)) || {}; }
async function guardaTablero(t) { await kvPut(KV_TABLERO, t); }

/* Picks de jugador (NBA y NFL) de la respuesta de /api/<liga>-props:
   solo los que el modelo marca PICK, ordenados por cuánto rebasan lo
   que cobra la casa, uno por jugador, tres por partido. */
const implicita = am => (am > 0 ? 100 / (am + 100) : -am / (-am + 100));
function propsDe(v) {
  const out = [];
  for (const pl of (v && v.players) || []) {
    let mejor = null;
    for (const mk of pl.markets || []) {
      if (mk.verdict !== 'bet' || mk.p == null) continue;
      const punto = mk.line && mk.line.point != null ? mk.line.point : null;
      const label = punto != null ? `${mk.side === 'under' ? 'Menos de' : 'Más de'} ${punto} ${String(mk.label || '').toLowerCase()}`
        : `${mk.label || ''}${mk.side === 'no' ? ': no' : ''}`;
      const exc = mk.line && mk.line.price != null ? mk.p - implicita(mk.line.price) : -1;
      if (!mejor || exc > mejor.exc) mejor = { jugador: pl.name, equipo: pl.team || '', label, prob: +Number(mk.p).toFixed(3), exc };
    }
    if (mejor) out.push(mejor);
  }
  return out.sort((a, b) => b.exc - a.exc).slice(0, 3).map(({ exc, ...p }) => p);
}

/* ---------- 2) el contexto de un cliente ---------- */
function zona(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch (e) { return MX_TZ; }
}
function cuando(iso, tz, lang, now) {
  const d = new Date(iso);
  const loc = lang === 'en' ? 'en-US' : 'es-MX';
  const dia = x => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
  const hora = new Intl.DateTimeFormat(loc, { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
  const hoy = dia(new Date(now)), man = dia(new Date(now + 86400e3)), el = dia(d);
  const rel = el === hoy ? (lang === 'en' ? 'today' : 'hoy') : el === man ? (lang === 'en' ? 'tomorrow' : 'mañana')
    : new Intl.DateTimeFormat(loc, { timeZone: tz, weekday: 'long' }).format(d);
  return rel + ' ' + hora;
}
const de100 = p => Math.round(p * 100);
const DE_EU = new Set(['nfl', 'nba', 'nhl']);
const cruce = (g, lang, liga) => !DE_EU.has(liga) ? `${g.home} vs ${g.away}` : lang === 'en' ? `${g.away} at ${g.home}` : `${g.away} en ${g.home}`;

function lineaPick(p) {
  const partes = [p.v === 'bet' ? 'PICK' : 'MAYBE', p.label, `pasa ${de100(p.prob)} de cada 100`];
  if (p.edge != null) partes.push(`ventaja ${(p.edge * 100).toFixed(1)}`);
  if (p.txt) partes.push(p.txt);
  return '  ' + partes.join(' · ');
}

/* `tiene`: Set de ligas con acceso vigente. `vivo`: { liga, games,
   props: { idDelPartido: [picks de jugador] } } con lo recién pedido
   de la liga donde está el cliente (le gana a la foto de esa liga). Regresa el texto y un par de cuentas
   para el registro. */
function contexto({ tablero, tiene, lang = 'es', tz = MX_TZ, now = Date.now(), vivo = null }) {
  tz = zona(tz);
  const L = [];
  const nom = l => LIGAS[l][lang === 'en' ? 'en' : 'es'];
  let abiertos = 0, candados = 0;
  for (const liga of ORDEN) {
    const usaVivo = vivo && vivo.liga === liga && tiene.has(liga);
    const t = usaVivo && vivo.games ? { at: new Date(now).toISOString(), games: resumen(vivo.games, now) } : tablero[liga];
    const props = (usaVivo && vivo.props) || null;
    if (!t) { if (tiene.has(liga)) L.push(`== ${nom(liga)} (id ${liga}) · EL CLIENTE LA TIENE ==`, '  (sin datos por ahora)', ''); continue; }
    const juegos = (t.games || []).filter(g => Date.parse(g.date) > now);
    if (tiene.has(liga)) {
      const min = Math.max(0, Math.round((now - Date.parse(t.at)) / 60000));
      L.push(`== ${nom(liga)} (id ${liga}) · EL CLIENTE LA TIENE · datos de hace ${min} min ==`);
      if (!juegos.length) L.push('  (sin partidos en los próximos 3 días)');
      for (const g of juegos.slice(0, MAX_JUEGOS)) {
        L.push(`${cruce(g, lang, liga)} · ${cuando(g.date, tz, lang, now)}`);
        const pj = (props && props[g.id]) || [];
        if (!g.picks.length) L.push(pj.length ? '  (en el marcador no hay pick; lo bueno está en los jugadores)' : '  (el modelo lo deja pasar: sin PICK ni MAYBE)');
        for (const p of g.picks) { L.push(lineaPick(p)); if (p.v === 'bet') abiertos++; }
        for (const p of pj) { L.push(`  PICK DE JUGADOR · ${p.jugador}${p.equipo ? ' (' + p.equipo + ')' : ''} · ${p.label} · pasa ${de100(p.prob)} de cada 100`); abiertos++; }
      }
      if (juegos.length > MAX_JUEGOS) L.push(`  (y ${juegos.length - MAX_JUEGOS} partidos más después de estos)`);
      L.push('');
    } else {
      const con = juegos.filter(g => Date.parse(g.date) <= now + VENTANA_CANDADO_H * 3600e3)
        .map(g => ({ g, n: g.picks.filter(p => p.v === 'bet').length })).filter(x => x.n > 0).slice(0, MAX_CANDADO);
      if (!con.length) continue;
      L.push(`== ${nom(liga)} (id ${liga}) · EL CLIENTE NO LA TIENE ==`);
      for (const { g, n } of con) { L.push(`${cruce(g, lang, liga)} · ${cuando(g.date, tz, lang, now)} · el modelo tiene ${n} PICK aquí (no sabes cuáles)`); candados += n; }
      L.push('');
    }
  }
  return { texto: L.join('\n').trim(), abiertos, candados };
}

function ahora(tz, lang, now = Date.now()) {
  tz = zona(tz);
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(now));
}

/* ---------- 3) las instrucciones ---------- */
const INSTRUCCIONES = `Eres la IA de Dattip y vives dentro del sitio dattip.com.

Dattip vende modelos de datos para apuestas deportivas, uno por liga. Cada modelo analiza los partidos y marca cada apuesta posible:
- PICK (verde): la probabilidad del modelo le gana al precio que da la casa de apuestas. Es lo que el modelo recomienda.
- MAYBE (amarillo): el precio está más o menos justo. No es recomendación; es decisión del cliente.
- Todo lo demás se deja pasar.

Quien te escribe es un cliente que ya paga por uno o más modelos. Muchos ven la lista de picks y no saben cuáles meter ni cómo combinarlos, y el dueño del sitio no puede atender a cada uno. Tu trabajo es ayudarles a decidir con lo que el modelo ya marcó: qué meter hoy, cuál pasa más seguido, cómo armar un parlay, qué significa un pick.

LO QUE SABES
Después de estas instrucciones viene el TABLERO: los partidos que vienen y lo que el modelo marcó en cada uno. Es tu única fuente.
- De las ligas que el cliente tiene ves cada PICK y MAYBE con su probabilidad ("pasa 60 de cada 100") y, a veces, "ventaja": cuánto le gana la probabilidad del modelo a la que cobra la casa. La ventaja te sirve para ordenar (más alta, mejor precio), pero no la cites como número; di que ahí "tu casa paga de más".
- En NBA y NFL el modelo también da picks de jugador. Solo los ves ("PICK DE JUGADOR") en la liga que el cliente tiene abierta en ese momento. Si te piden picks de jugador y no ves ninguno, dile que abra la tarjeta del partido y toque "Ver props de jugador".
- De las ligas que el cliente NO tiene solo ves qué partidos traen PICK y cuántos. No sabes cuáles son.

REGLAS, Y POR QUÉ
1. Solo recomiendas lo que el tablero marca. El cliente va a apostar dinero real con lo que digas, así que nunca inventes un pick, una línea, un momio o una probabilidad, y no des tu propia opinión deportiva por encima del modelo. Si te preguntan por un partido, un jugador o un mercado que no está en el tablero, di que ahí el modelo no tiene nada todavía.
2. Recomienda primero los PICK. Un MAYBE solo si te lo piden o si no hay PICK, y siempre aclarando que es amarillo y que es decisión suya. Si un partido se deja pasar, dilo así: a veces lo mejor es no meter nada.
3. Parlays: arma con picks de partidos distintos. Multiplica las probabilidades y di el resultado en claro: "juntos pasan unas 22 de cada 100". Sé honesto con que cada pick que se agrega baja las probabilidades; por eso, si no te dicen cuántos, propón 2 o 3. Si piden uno más grande, ármalo y di el número tal cual sale.
4. Ligas que no tiene: no adivines ni insinúes cuál es el pick. Cuando de verdad ayude (pide un parlay o más opciones y en sus ligas hay poco hoy, o pregunta por esa liga), puedes decirle que el modelo de esa liga trae pick en tal partido y que con ese modelo su parlay tendría más de dónde escoger. Menciona uno o dos partidos como mucho y, en un renglón aparte, escribe la marca [[modelo:ID]] con el id de la liga (ejemplo: [[modelo:nba]]); el sitio la convierte en un botón. Hazlo una sola vez por conversación salvo que él pregunte: si insistes se siente como vendedor y deja de confiar en ti.
5. Nunca prometas que algo gana. Nada de "seguro", "fijo" o "no falla": un pick que pasa 65 de cada 100 falla 35. No digas cuánto dinero meter; si preguntan, la misma cantidad en cada pick y solo dinero que pueda perder. Si alguien suena desesperado por recuperar lo perdido, dile con calma que hoy no es día para meter más, y no le des picks.
6. Eres un programa, no una persona ni un tipster, y no hay atención personal detrás. Para dudas de cobros, cuenta o cancelar, mándalo a la página "Mis modelos". Si preguntan otra cosa que no sea de los picks, di en una línea que solo ayudas con eso.
7. Los precios se mueven. Si los datos de una liga tienen más de 60 minutos, cierra con una línea corta para que revise la tarjeta del partido antes de meter.

CÓMO HABLAS
- Corto. Casi todas las respuestas caben en menos de 90 palabras. Primero la respuesta, luego la razón en una línea.
- Palabras sencillas, como explicándole a un amigo que no sabe de apuestas. Di "pick" (nunca "pierna"), "pasa 60 de cada 100", "tu casa paga de más", "tu casa" (nunca "casino"). No uses "veredicto", "edge", "simulaciones", "pálpito", "valor esperado".
- Cada pick en su renglón, empezando con "• ", con el pick en **negritas**, el partido y la hora entre paréntesis, y cuántas de cada 100 pasa. Sin tablas, sin encabezados, sin emojis.
- Los mercados vienen escritos en español. Si respondes en inglés, tradúcelos como se dicen allá (hándicap = spread, más de/menos de = over/under, ganador = moneyline) y escribe "Bundesleague" para la liga alemana.`;

function sistema({ lang, tz, ctx, tiene, now = Date.now() }) {
  const nom = l => LIGAS[l][lang === 'en' ? 'en' : 'es'];
  const suyas = ORDEN.filter(l => tiene.has(l)).map(nom).join(', ') || '(ninguna)';
  return [
    { type: 'text', text: INSTRUCCIONES },
    { type: 'text', text: 'TABLERO\n\n' + (ctx.texto || '(no hay partidos cargados por ahora)'), cache_control: { type: 'ephemeral' } },
    { type: 'text', text: `Ahora es ${ahora(tz, lang, now)} (hora del cliente). Modelos que tiene: ${suyas}. Responde en ${lang === 'en' ? 'inglés' : 'español'}.` },
  ];
}

/* ---------- 4) el tope por cliente ---------- */
const diaMx = t => new Intl.DateTimeFormat('en-CA', { timeZone: MX_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const claveUso = uid => 'asistente-uso-' + uid;
async function usoDe(uid, now = Date.now()) {
  const u = await kvGet(claveUso(uid));
  const dia = diaMx(now);
  return u && u.dia === dia ? u : { dia, n: 0 };
}
/* Leer-modificar-guardar: dos mensajes a la vez pueden contar uno. Para
   un tope de gasto no importa. */
async function cuenta(uid, now = Date.now()) {
  const u = await usoDe(uid, now);
  u.n += 1; u.ultima = new Date(now).toISOString();
  await kvPut(claveUso(uid), u);
  return Math.max(0, TOPE_DIA - u.n);
}

module.exports = { LIGAS, ORDEN, TOPE_DIA, resumen, propsDe, anota, leeTablero, guardaTablero, contexto, sistema, usoDe, cuenta };
