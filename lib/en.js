/* ============================================================
   INGLÉS — traduce lo que el servidor manda al sitio en /en/ (22-dic-2026).

   Las páginas de /en/ piden todo con `?lang=en`. Los modelos siguen
   escribiendo en español y se calculan UNA sola vez (la simulación y
   su caché no se duplican por idioma, así los dos sitios enseñan
   exactamente los mismos números); la respuesta se traduce al salir.

   Uso, primera línea de un handler:
       require('../lib/en').wrap(req, res);
   Con `lang=en` envuelve res.json y traduce todos los TEXTOS de la
   respuesta. Sin `lang=en` no hace nada: el sitio en español no pasa
   por aquí.

   Cómo traduce: cada frase del servidor sale de una plantilla fija
   ("Total: Más de 44.5 puntos"), así que se reconoce con una regla y
   se reescribe. Una frase que ninguna regla reconoce se queda como
   está — en español, nunca rota. SI AGREGAS O CAMBIAS UN TEXTO en
   lib/nfl, lib/nba, los props o los errores de pago, agrega aquí su
   regla (scripts/test-en.js avisa de lo que quedó sin traducir).

   Nunca toca llaves ni valores que el front compara ('bet', 'valor',
   'pretemporada', ids): solo frases completas o plantillas largas.
   ============================================================ */

/* ---- frases exactas ---- */
const EXACTAS = {
  // ciudades (lib/nfl/teams.js, lib/nba/teams.js)
  'Indianápolis': 'Indianapolis', 'Nueva Inglaterra': 'New England', 'Nueva Orleans': 'New Orleans', 'Nueva York': 'New York',
  'Filadelfia': 'Philadelphia', 'Los Ángeles': 'Los Angeles',
  // etiquetas de mercado
  'Empate': 'Draw',
  'Ambos anotan': 'Both teams to score',
  'Ambos anotan: Sí': 'Both teams to score: Yes',
  'Ambos anotan: No': 'Both teams to score: No',
  // props NFL
  'Yardas por pase': 'Passing yards', 'TDs de pase': 'Passing TDs', 'Pases completos': 'Completions',
  'Yardas por carrera': 'Rushing yards', 'Yardas por recepción': 'Receiving yards', 'Recepciones': 'Receptions',
  'Anota TD (anytime)': 'Anytime TD',
  // props NBA
  'Puntos': 'Points', 'Rebotes': 'Rebounds', 'Asistencias': 'Assists', 'Triples': '3-pointers',
  'Puntos + rebotes + asistencias': 'Points + rebounds + assists', 'Doble-doble': 'Double-double',
  // notas de props
  'línea muy lejos del historial: posible cambio de rol': 'line far from his history: possible role change',
  'línea muy lejos del historial: posible cambio de rol o minutos': 'line far from his history: possible change in role or minutes',
  'otro mercado suyo está lejos del historial: rol en duda': 'another of his markets is far from his history: role in doubt',
  'cambió de equipo: historial de otra ofensiva': 'changed teams: his history is from another offense',
  'cambió de equipo: historial de otro sistema': 'changed teams: his history is from another system',
  'edge demasiado grande para ser real: el mercado sabe algo': 'edge too big to be real: the market knows something',
  'Sin props en pretemporada: los titulares juegan un cuarto.': 'No props in preseason: starters play one quarter.',
  'Sin props para este juego.': 'No props for this game.',
  'El juego ya terminó.': 'The game is over.',
  // descanso / clima
  'semana corta': 'short week', 'viene de descanso largo': 'coming off extra rest',
  'segundo juego en dos noches': 'second night of a back-to-back', 'tercer juego en cuatro noches': 'third game in four nights',
  'altitud de Denver': 'Denver altitude', 'probable lluvia': 'rain likely', 'frío extremo': 'extreme cold',
  // fase 2: hockey y fútbol
  '60 minutos: empate': '60 minutes: draw',
  // fase del torneo (phase_label de las ligas europeas y MLS)
  'Octavos de final': 'Round of 16', 'Cuartos de final': 'Quarterfinals', 'Semifinales': 'Semifinals', 'Eliminatoria': 'Knockout round',
  'Playoffs · Primera ronda': 'Playoffs · First round', 'Playoffs · Semifinales de conferencia': 'Playoffs · Conference semifinals',
  'Playoffs · Final de conferencia': 'Playoffs · Conference final',
  'confirmado': 'confirmed', // estado del portero (games[].goalies.*.status)
  'Matriz exacta de marcadores (Dixon-Coles) — sin simulación, probabilidad exacta de cada marcador': 'Exact score matrix (Dixon-Coles) — no simulation, the exact probability of every score',
  'consenso del mercado (multi-casas)': 'market consensus (multiple books)',
  '1X2 empate': '1X2 draw',
  'doble jornada (descanso corto)': 'midweek double-header (short rest)',
  'jornada entre semana (descanso corto)': 'midweek game (short rest)',
  'Sin pick: el mercado está muy lejos de lo que calcula el modelo. Casi siempre es un portero o una baja que el modelo todavía no ve. Mejor dejarlo pasar.':
    'No pick: the market is far from the model’s number. That is almost always a goalie or an absence the model doesn’t see yet. Better to pass.',
  'Liga no válida.': 'Invalid league.',
  // NBA: sin pick
  'Sin pick: el mercado está muy lejos de lo que calcula el modelo. Casi siempre es una baja que el reporte de lesiones aún no trae. Mejor dejarlo pasar.':
    'No pick: the market is far from the model’s number. That is almost always an absence the injury report doesn’t show yet. Better to pass.',
  'El partido ya empezó: el modelo no alcanzó a dejar un pick con momios.': 'The game already started: the model didn’t get a pick in with odds.',
  'Probabilidad conjunta honesta: producto de las probabilidades encogidas hacia el mercado. Un parlay multiplica el riesgo, no la ventaja.':
    'Honest joint probability: the product of each leg’s probability, shrunk toward the market. A parlay multiplies the risk, not the edge.',
  // errores
  'Método no permitido.': 'Method not allowed.',
  'Inicia sesión primero.': 'Log in first.',
  'Inicia sesión para comprar.': 'Log in to buy.',
  'Inicia sesión para canjear un código.': 'Log in to redeem a code.',
  // compra sin cuenta (lib/invitado.js, api/crear-cuenta.js)
  'Ese correo no parece válido. Revísalo.': 'That email doesn’t look right. Check it.',
  'Ese correo no existe. Revisa que esté bien escrito.': 'That email doesn’t exist. Check the spelling.',
  'Ese correo ya tiene cuenta. Escribe otro, o mándanos mensaje en Instagram (@dattip.ai) y pasamos tu compra a esa cuenta.': 'That email already has an account. Enter another one, or message us on Instagram (@dattip.ai) and we’ll move your purchase to that account.',
  'Ese correo ya tiene cuenta. Inicia sesión para comprar.': 'That email already has an account. Log in to buy.',
  'Ese correo ya tiene cuenta. Inicia sesión.': 'That email already has an account. Log in.',
  'Ese correo ya tiene cuenta. Si no recuerdas tu contraseña, usa "¿Olvidaste tu contraseña?".': 'That email already has an account. If you don’t remember your password, use "Forgot your password?".',
  'Enlace inválido.': 'Invalid link.',
  'Todavía no vemos tu pago.': 'We don’t see your payment yet.',
  'Tu pago se está activando. Intenta de nuevo en unos segundos.': 'Your payment is being activated. Try again in a few seconds.',
  'Tu contraseña debe tener al menos 6 caracteres.': 'Your password must be at least 6 characters.',
  'Tu contraseña es demasiado larga.': 'Your password is too long.',
  'Escribe un teléfono válido.': 'Enter a valid phone number.',
  'Esa contraseña no sirve. Prueba con otra más larga.': 'That password won’t work. Try a longer one.',
  'No se pudo crear tu cuenta. Intenta de nuevo.': 'Could not create your account. Please try again.',
  'Error interno.': 'Internal error.',
  'Equipo no reconocido.': 'Team not recognized.',
  'Modelo en beta privada.': 'This model is in private beta.',
  'Error al correr el modelo NFL.': 'Could not run the NFL model.',
  'Error al correr el modelo NBA.': 'Could not run the NBA model.',
  'Sin datos por ahora.': 'No data right now.',
  'Faltan game/week.': 'Missing game/week.',
  'Falta game.': 'Missing game.',
  'Los props de este juego están en tu plan.': 'Props for this game come with your plan.',
  'Juego no encontrado en esa semana.': 'Game not found in that week.',
  'Juego no encontrado en la cartelera.': 'Game not found on the slate.',
  'Error al calcular los props.': 'Could not calculate the props.',
  'Ya tienes todo lo que incluye ese plan con un acceso vigente que dura más. No hace falta comprarlo.':
    'You already have everything in that plan, with access that lasts longer. No need to buy it.',
  'Pago con PayPal no disponible. Usa tarjeta o Mercado Pago.': 'PayPal is not available. Pay by card.',
  'No se pudo conectar con el servidor de pagos. Intenta de nuevo.': 'Could not reach the payment server. Try again.',
  'No se pudo abrir el pago. Intenta de nuevo.': 'Could not open the payment. Try again.',
  'No pudimos aplicar el descuento. Intenta de nuevo.': 'We could not apply the discount. Try again.',
  'Ese plan ya no está a la venta.': 'That plan is no longer for sale.',
  'Ese plan todavía no está a la venta.': 'That plan is not for sale yet.',
  'Tu suscripción ya está cancelada: no se te volverá a cobrar.': 'Your subscription is already canceled: you won’t be charged again.',
  'No encontramos una suscripción activa en esta cuenta. Si compraste un pase o acceso de pago único, no se renueva solo — no hay nada que cancelar.':
    'We couldn’t find an active subscription on this account. If you bought a pass or one-time access, it doesn’t renew — there’s nothing to cancel.',
  'session_id requerido.': 'session_id required.',
  'Tu banco no aprobó el cobro de la diferencia. Revisa tu tarjeta e intenta de nuevo; tu plan de tres sigue igual.':
    'Your bank declined the charge for the difference. Check your card and try again; your three-model plan is unchanged.',
  'Plan no válido.': 'Invalid plan.', 'Plan inválido.': 'Invalid plan.',
  'Pago no completado.': 'Payment not completed.',
  'No se pudo subir tu plan. Intenta de nuevo.': 'Could not upgrade your plan. Try again.',
  'No se pudo hacer el cambio. Intenta de nuevo.': 'Could not make the swap. Try again.',
  'No se pudo abrir la suscripción. Intenta con tarjeta.': 'Could not start the subscription. Try paying by card.',
  'No encontramos una suscripción de tres modelos activa. Si la cancelaste, puedes contratar el de cinco desde los planes.':
    'We couldn’t find an active three-model subscription. If you canceled it, you can get the five-model plan from the plans page.',
  'Metadatos inválidos.': 'Invalid metadata.',
  'Esto es para quien tiene el plan de tres modelos vigente.': 'This is for customers with an active three-model plan.',
  'Este cambio es para los planes de modelos a elegir, y no tienes uno vigente.': 'Swaps are for pick-your-models plans, and you don’t have an active one.',
  'Ese plan no está disponible en tu moneda.': 'That plan is not available in your currency.',
  'Ese plan no está disponible en esa moneda. Intenta de nuevo o paga con Mercado Pago.': 'That plan is not available in that currency. Try again.',
  'Ese código de descuento solo aplica pagando con tarjeta.': 'That discount code only works when paying by card.',
  'Elige qué modelo quitas y cuál metes.': 'Choose which model to drop and which to add.',
  'Elige dos modelos que no tengas.': 'Choose two models you don’t have.',
  'El cobro no está configurado todavía.': 'Payments are not set up yet.',
  'Código requerido.': 'Code required.',
  'Código inválido o expirado.': 'Invalid or expired code.',
  'Alguno de esos modelos no se puede elegir ahora.': 'One of those models can’t be chosen right now.',
  'Acción no válida.': 'Invalid action.',
};

/* "In the Premier League, the" / "In LaLiga, the" / "The" */
const enLiga = l => (l ? `In ${/League$|^Bundesliga$/.test(l) ? 'the ' : ''}${l}, the` : 'The');
const OU = s => (s === 'Más' ? 'Over' : 'Under');
const STATUS = { 'fuera': 'out', 'duda seria': 'doubtful', 'en duda': 'questionable', 'día a día': 'day-to-day', 'se decide al tiro': 'game-time decision', 'suspendido': 'suspended' };

/* ---- plantillas: [regex, reemplazo]. Se aplican TODAS, en orden,
   porque el análisis es varias frases pegadas en un solo texto. ---- */
const REGLAS = [
  // --- etiquetas de mercado (texto completo) ---
  [/^Hándicap: /, 'Spread: '],
  [/^Total 1ª mitad: (Más|Menos) de ([\d.]+) puntos$/, (_, s, n) => `1st half total: ${OU(s)} ${n} points`],
  [/^Total: (Más|Menos) de ([\d.]+) (puntos|goles)$/, (_, s, n, u) => `Total: ${OU(s)} ${n} ${u === 'goles' ? 'goals' : 'points'}`],
  [/^(Más|Menos) de ([\d.]+) goles$/, (_, s, n) => `${OU(s)} ${n} goals`],
  /* "Moneyline: <equipo>" conserva el nombre tal cual: nfl.html busca
     el nombre del equipo dentro de la etiqueta. */
  [/^Ganador: /, 'Moneyline: '],
  [/^Línea de gol: /, 'Puck line: '],
  [/^Gana (.+)$/, '$1 to win'],
  [/^(.+) o empate \((1X|X2)\)$/, '$1 or draw ($2)'],
  [/^consenso (\d+) casas$/, 'consensus of $1 books'],
  [/^Jornada (\d+) de (\d+)$/, 'Matchday $1 of $2'],
  // fútbol y hockey (lo que enseña la card del pick gratis en el inicio)
  [/^Ambos equipos anotan: (SÍ|NO)$/, (_, x) => `Both teams to score: ${x === 'NO' ? 'NO' : 'YES'}`],
  [/^60 minutos: gana (.+)$/, '60 minutes: $1 to win'],
  [/, con tiempo extra y penales/, ', overtime and shootout included'],
  [/^entre los dos, con tiempo extra/, 'both teams combined, overtime included'],
  [/^solo tiempo reglamentario, sin tiempo extra/, 'regulation only, no overtime'],
  [/ · modelo espera /, ' · model expects '],
  [/ · modelo (?=[+-]?\d)/, ' · model '],
  [/^viento (\d+) mph$/, 'wind $1 mph'],

  // --- la línea chica bajo cada mercado ---
  [/entre los dos equipos/, 'both teams combined'],
  [/solo los 2 primeros cuartos/, 'first 2 quarters only'],
  [/ gana, o pierde por (\d+) o menos/, ' wins, or loses by $1 or fewer'],
  [/ gana por (\d+) o más goles/, ' wins by $1 or more goals'],
  [/ gana por (\d+) o más/, ' wins by $1 or more'],
  [/ gana el juego/, ' wins the game'],
  [/ · línea del modelo, aún sin momios/, ' · model line, no odds yet'],
  [/ · aún sin momios/, ' · no odds yet'],
  [/ · el mercado se movió lejos del modelo/, ' · the market moved far from the model'],
  [/ · lo más probable; el precio es justo/, ' · most likely outcome; fair price'],
  [/ · pick por probabilidad del modelo/, ' · pick on model probability'],

  // --- hockey: línea chica ---
  [/ gana, o pierde por 1 gol \(también vale si pierde en tiempo extra\)/, ' wins, or loses by 1 goal (also cashes on an overtime loss)'],
  [/ · empate (\d+)% · /, ' · draw $1% · '],
  [/ · el mercado está lejos del modelo/, ' · the market is far from the model'],
  [/^1X2 empate /, '1X2 draw '],

  // --- hockey: análisis ---
  [/El modelo ve un juego de volado entre (.+?) y (.+?) \((\d+)% para (.+?)\), con ([\d.]+) goles esperados entre los dos\./,
    'The model sees a coin flip between $1 and $2 ($3% for $4), with $5 expected goals between them.'],
  [/El modelo le da a (.+?) (\d+)% de ganar contra (.+?) y espera un marcador de ([\d.]+) a ([\d.]+) goles\./,
    'The model gives $1 a $2% chance to beat $3 and expects a $4 to $5 score.'],
  [/Hay (\d+)% de probabilidad de que lleguen empatados al final de los 60 minutos; ahí el tiempo extra es casi un volado\./,
    'There’s a $1% chance it’s tied after 60 minutes; from there overtime is close to a coin flip.'],
  [/El mercado le da (\d+)% a (.+?): está muy lejos del modelo\. Casi siempre es un portero o una baja que el modelo todavía no ve\. Mejor esperar\./,
    'The market gives $2 $1%: that’s far from the model. It’s almost always a goalie or an absence the model doesn’t see yet. Better to wait.'],
  [/La casa lo paga como si (.+?) ganara (\d+)% de las veces; el modelo ve (\d+)%: (?:el precio de (.+?) está barato|el valor está del lado de (.+?))\.(?= |$)/,
    (_, f, pm, pp, barato, otro) => `The book prices it as if ${f} wins ${pm}% of the time; the model sees ${pp}%: ${barato ? `${barato} is cheap at that price` : `the value is on ${otro}`}.`],
  [/El mercado y el modelo ven casi lo mismo en el ganador: sin ventaja clara ahí\./, 'The market and the model see the moneyline almost the same: no clear edge there.'],
  [/En goles totales el modelo espera ([\d.]+), (ARRIBA|ABAJO) de la línea de ([\d.]+)\./,
    (_, a, d, b) => `On total goals, the model expects ${a}, ${d === 'ARRIBA' ? 'OVER' : 'UNDER'} the line of ${b}.`],
  [/Era el pick antes de empezar \((\d+)%\)\./, 'It was the pick before puck drop ($1%).'],
  [/ sale con (.+?) en la portería \((confirmado|probable)?([^)]*)\)/g, (_, n, st, rel) =>
    ` start ${n} in goal (${st === 'confirmado' ? 'confirmed' : (st || '')}${rel
      .replace(', mejor que el portero habitual del equipo', ', better than the team’s usual goalie')
      .replace(', por debajo del portero habitual del equipo', ', below the team’s usual goalie')})`],

  // --- fútbol: análisis ---
  [/(?:En (.+?) el|El) modelo ve un partido cerrado: (\d+%) (.+?), (\d+%) empate, (\d+%) (.+?)\.(?= |$)/,
    (_, liga, a, h, d, b, v) => `${enLiga(liga)} model sees a tight match: ${a} ${h}, ${d} draw, ${b} ${v}.`],
  [/(?:En (.+?) el|El) modelo favorece a (.+?) \((\d+%) de ganar, con (\d+%) de empate\)\./,
    (_, liga, f, p, d) => `${enLiga(liga)} model favors ${f} (${p} to win, ${d} for the draw).`],
  [/(.+?) y (.+?) son (?:recién ascendidos|debutante en Europas): el modelo los arranca con el perfil típico del (ascendido|debutante) y aprende partido a partido\./,
    (_, a, b, q) => `${a} and ${b} are ${q === 'ascendido' ? 'newly promoted' : 'new to European competition'}: the model starts them on the typical ${q === 'ascendido' ? 'promoted-side' : 'newcomer'} profile and learns game by game.`],
  [/([^.]+?) es (recién ascendido|debutante en Europa): arranca con el perfil típico del (?:ascendido|debutante) y el modelo lo va ajustando (?:con cada jornada|con cada partido, también los de su liga)\./,
    (_, a, q) => q === 'recién ascendido'
      ? `${a} is newly promoted: it starts on the typical promoted-side profile and the model adjusts it every matchday.`
      : `${a} is new to European competition: it starts on the typical newcomer profile and the model adjusts it with every match, league games included.`],
  [/Goles esperados: ([\d.]+) del local vs ([\d.]+) de la visita\./, 'Expected goals: $1 home vs $2 away.'],
  [/Contra los momios, el valor está en (.+?): el mercado le da (\d+%) y el modelo (\d+%)\./,
    (_, x, a, b) => `Against the odds, the value is on ${x === 'el empate' ? 'the draw' : x.replace(/ gana$/, ' to win')}: the market gives it ${a} and the model ${b}.`],
  [/Los momios están muy alineados con el modelo: sin ventaja clara en el 1X2\./, 'The odds line up closely with the model: no clear edge on the 3-way moneyline.'],
  [/En goles, el modelo espera ([\d.]+) en total: partido para (MÁS|MENOS) de 2\.5 \((\d+%)\)\./,
    (_, t, s, p) => `On goals, the model expects ${t} total: a game for ${s === 'MÁS' ? 'OVER' : 'UNDER'} 2.5 (${p}).`],
  [/Factores: /, 'Factors: '],
  [/Marcador más probable: (\S+) \((\d+%)\)\./, 'Most likely score: $1 ($2).'],
  [/la sede está (\d+) m por encima de la casa de (.+?) — la altitud pesa/, 'the venue sits $1 m above $2’s home — altitude matters'],
  [/: doble jornada \(descanso corto\)/g, ': midweek double-header (short rest)'],
  [/: jornada entre semana \(descanso corto\)/g, ': midweek game (short rest)'],
  [/^Error al correr el modelo (.+)\.$/, 'Could not run the $1 model.'],

  // --- análisis ---
  [/Pretemporada: aquí mandan los suplentes y qué coach se toma agosto en serio — el modelo usa ratings históricos de pretemporada \(2021-2025\), no los de la temporada\./,
    'Preseason: backups run the show and it comes down to which coach takes August seriously — the model uses historical preseason ratings (2021-2025), not regular-season ones.'],
  [/El modelo ve un juego muy parejo entre (.+?) y (.+?) \(margen esperado de ([\d.]+) puntos\)\./,
    'The model sees a near coin flip between $1 and $2 (expected margin of $3 points).'],
  [/El modelo favorece a (.+?) por ([\d.]+) puntos sobre (.+?)\.(?= |$)/, 'The model favors $1 by $2 points over $3.'],
  [/Se espera un juego (rápido|lento) \((\d+) posesiones contra (\d+) de promedio\), con (?:más tiros y más puntos|menos posesiones y menos puntos)\./,
    (_, r, a, b) => r === 'rápido'
      ? `Expect a fast game (${a} possessions vs. a league average of ${b}), with more shots and more points.`
      : `Expect a slow game (${a} possessions vs. a league average of ${b}), with fewer possessions and fewer points.`],
  [/La línea del mercado \(([^)]+) al local\) está a ([\d.]+) puntos de la del modelo: el mercado sabe algo que el reporte de lesiones aún no dice\. Mejor esperar\./,
    'The market line ($1 on the home team) is $2 points away from the model’s: the market knows something the injury report doesn’t show yet. Better to wait.'],
  [/La línea del mercado \(([^)]+) al local\) está ([\d.]+) puntos (corta|larga) contra lo que calcula el modelo(?: —|:) ahí está el valor\./,
    (_, l, n, c) => `The market line (${l} on the home team) is ${n} points ${c === 'corta' ? 'short of' : 'beyond'} the model’s number — that’s where the value is.`],
  [/La línea del mercado está muy cerca de la del modelo: sin ventaja clara en el (?:spread|hándicap)\./,
    'The market line is very close to the model’s: no clear edge on the spread.'],
  [/En puntos totales el modelo espera ([\d.]+), (ARRIBA|ABAJO) de la línea de ([\d.]+)\./,
    (_, a, d, b) => `On the total, the model expects ${a}, ${d === 'ARRIBA' ? 'OVER' : 'UNDER'} the line of ${b}.`],
  [/Factores del día: /, 'Factors today: '],
  // notas que viajan dentro de "Factores del día" y en listas
  [/\((fuera|duda seria|en duda|día a día|se decide al tiro|suspendido)\)/g, (_, s) => `(${STATUS[s]})`],
  [/ sin (?=[^;]*?\([a-z -]+\))/g, ' without '],
  [/ — le cuesta ~([\d.]+) puntos/g, ' — costs them ~$1 points'],
  [/: semana corta/g, ': short week'],
  [/: viene de descanso largo/g, ': coming off extra rest'],
  [/: segundo juego en dos noches/g, ': second night of a back-to-back'],
  [/: tercer juego en cuatro noches/g, ': third game in four nights'],
  [/altitud de Denver/, 'Denver altitude'],
  [/viento (\d+) mph/, 'wind $1 mph'],
  [/probable lluvia/, 'rain likely'],
  [/frío extremo/, 'extreme cold'],

  // --- conclusión del partido (NBA) ---
  [/El modelo le da (\d+)% y la casa lo paga como si fuera (\d+)%: ahí está la ventaja\./,
    'The model gives it $1% and the book prices it like $2%: that’s the edge.'],
  [/Es el resultado más probable \((\d+)%\)\. El precio es justo: no paga de más, pero es la jugada clara del partido\./,
    'It’s the most likely outcome ($1%). The price is fair: the book isn’t overpaying, but it’s the clear play of the game.'],
  [/Es el resultado más probable \((\d+)%\)\. Aún sin momios: cuando salgan, el modelo revisa si hay algo mejor\./,
    'It’s the most likely outcome ($1%). No odds yet: once they post, the model checks for something better.'],
  [/Era el resultado más probable antes de empezar \((\d+)%\)\./, 'It was the most likely outcome before tip-off ($1%).'],
  [/Sin pick: el modelo y el mercado ven el partido igual, y nada paga de más\. Este se deja pasar\./,
    'No pick: the model and the market see this game the same way, and nothing is overpaying. Pass on this one.'],
  [/Sin pick todavía: el partido es parejo y aún no hay momios\. En cuanto se publiquen, el modelo vuelve a calcular\./,
    'No pick yet: it’s an even game and there are no odds yet. As soon as they post, the model recalculates.'],
  [/ Si tuviera que elegir, el modelo se inclina por (.+?) \((\d+)% de ganar\)\./, ' If it had to choose, the model leans $1 ($2% to win).'],

  // --- cuenta y pagos ---
  [/^Error interno: /, 'Internal error: '],
  [/^Elige exactamente (\d+) modelos\.$/, 'Choose exactly $1 models.'],
  [/^Ya hiciste tu cambio de este periodo\. El siguiente se abre con tu renovación \((.+)\)\.$/, 'You already used your swap for this period. The next one opens when you renew ($1).'],
  [/^(.+) no está en tu plan\.$/, '$1 is not in your plan.'],
  [/^(.+) ya está en tu plan\.$/, '$1 is already in your plan.'],
  [/^(.+) ya lo tienes con (.+): elige otro\.$/, (_, a, b) => `You already have ${a} with ${titulo(b)}: choose another.`],
  [/^Listo: ya tienes cinco modelos\. (.+) entran desde hoy\.$/, (_, a) => `Done: you now have five models. ${a.replace(' y ', ' and ')} start today.`],
  [/^Listo: (.+) entra y (.+) sale\. Tu siguiente cambio se abre con tu renovación\.$/, 'Done: $1 is in and $2 is out. Your next swap opens when you renew.'],
  [/^Listo, te quedas\. Tu siguiente cobro será de (.+) en vez de (.+); después vuelve a tu precio normal\.$/,
    'Done, you’re staying. Your next charge will be $1 instead of $2; after that it goes back to your regular price.'],
  [/^Listo: cancelaste tu suscripción y no se te volverá a cobrar\. ?/, 'Done: you canceled your subscription and won’t be charged again. '],
];

/* ---- títulos de planes (lib/plans.js) ---- */
/* En inglés el dueño quiere "Bundesleague" (30-dic-2026). El servidor
   sigue hablando de "Bundesliga": aquí se cambia lo que se enseña. */
const bundes = s => (typeof s === 'string' ? s.replace(/\bBundesliga\b/g, 'Bundesleague') : s);

function tituloBase(t) {
  let s = String(t || '');
  const fijos = {
    'Suscripción mensual — Los 3 modelos': 'All 3 models — Monthly subscription',
    'Tres modelos a elegir — Suscripción mensual': 'Pick three models — Monthly subscription',
    'Cinco modelos a elegir — Suscripción mensual': 'Pick five models — Monthly subscription',
    'Todos los modelos — Suscripción mensual': 'All models — Monthly subscription',
    'Todos los modelos — un mes (código)': 'All models — one month (code)',
    'Todos los modelos — acceso permanente (código)': 'All models — lifetime access (code)',
    'Partido de México': 'Mexico match', 'Partidos finales del Mundial': 'World Cup final rounds',
    'La final del Mundial — Argentina vs España': 'The World Cup final — Argentina vs Spain',
  };
  if (fijos[s]) return fijos[s];
  let m;
  if ((m = /^Suscripción mensual — Modelo (.+)$/.exec(s))) return `Monthly subscription — ${m[1]} model`; // mismo orden que en español: producto.html lee lo que va después de la raya
  if ((m = /^Modelo (.+) — Temporada (\S+) completa$/.exec(s))) return `${m[1]} model — Full ${m[2]} season`;
  if ((m = /^Modelo (.+) — Resto de la temporada (\S+)$/.exec(s))) return `${m[1]} model — Rest of the ${m[2]} season`;
  if ((m = /^Modelo (.+) — (.+)$/.exec(s))) {
    const resto = { 'acceso permanente': 'Lifetime access', 'Semana de prueba': 'Trial week', 'Mensual Fundador': 'Founder monthly',
      'Pase del día': 'Day pass', 'Temporada 2026': '2026 season', 'Apertura 2026 completo': 'Full Apertura 2026' }[m[2]];
    if (resto) return `${m[1]} model — ${resto}`;
  }
  if ((m = /^Las 4 ligas de Europa — Temporada (\S+) completa$/.exec(s))) return `All 4 European leagues — Full ${m[1]} season`;
  return s;
}
const titulo = t => bundes(tituloBase(t));

function frase(s) {
  if (typeof s !== 'string' || s.length < 3) return s;
  if (Object.prototype.hasOwnProperty.call(EXACTAS, s)) return bundes(EXACTAS[s]);
  let out = s;
  for (const [re, rep] of REGLAS) out = out.replace(re, rep);
  return bundes(out);
}

/* Llaves cuyo valor es un TÍTULO DE PLAN. */
const LLAVES_TITULO = new Set(['title', 'plan_title']);

/* Copia traducida de cualquier respuesta JSON. No modifica el original
   (que casi siempre es el objeto que vive en la caché del modelo). */
function translate(v, key) {
  if (typeof v === 'string') return LLAVES_TITULO.has(key) ? titulo(v) : frase(v);
  if (Array.isArray(v)) return v.map(x => translate(x, key));
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = translate(v[k], k);
    return o;
  }
  return v;
}

const esIngles = req => !!(req && req.query && String(req.query.lang || '').toLowerCase() === 'en');

/* Prefijo de las páginas según el idioma del pedido: '' o '/en'.
   Solo para páginas que EXISTEN en inglés (ver public/lang.js). */
const prefijo = req => (esIngles(req) ? '/en' : '');

function wrap(req, res) {
  if (!esIngles(req) || res.__en) return false;
  res.__en = true;
  const json = res.json.bind(res);
  res.json = body => json(translate(body));
  return true;
}

module.exports = { wrap, translate, frase, titulo, esIngles, prefijo };
