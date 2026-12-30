/* ============================================================
   Planes y precios — fuente de verdad en el servidor.
   El precio JAMÁS se toma del navegador.
   ============================================================ */

/* Arranque de la temporada regular NFL 26-27 (Patriots @ Seahawks).
   Los planes de NFL con `starts_at` NO empiezan a consumir su
   vigencia antes de esta fecha — así "la pretemporada va gratis" es
   real y no una promesa de marketing: quien compra en agosto ve toda
   la pretemporada y su mes (o su temporada) arranca hasta el kickoff. */
const NFL_KICKOFF = '2026-09-10T00:20:00Z';

const PLANS = {
  mexico: {
    id: 'mexico',
    title: 'Partido de México',
    price: 199,       // MXN
    currency: 'MXN',
  },
  torneo: {
    id: 'torneo',
    title: 'Partidos finales del Mundial',
    price: 299,       // MXN
    currency: 'MXN',
  },
  final: {
    id: 'final',
    title: 'La final del Mundial — Argentina vs España',
    price: 99,        // MXN
    currency: 'MXN',
  },

  /* ---- BANDERAS DE VENTA ----
     `retired: true`  — ya NO se vende. El plan se queda en el catálogo
                        para que los entitlements de quienes SÍ lo
                        compraron sigan calculando su vigencia
                        (days) y sus renovaciones por webhook sigan
                        funcionando. Bloquea compras nuevas en
                        stripe-create / create-payment y lo esconde
                        de /api/plans-public.
     `upcoming: true` — TODAVÍA no se vende. Es el espejo de `retired`
                        hacia adelante: el plan ya existe completo
                        (producto, vigencia, checkout, rutas de
                        regreso) pero el dueño aún no lo pone a la
                        venta. Mismo trato que retired en las
                        pasarelas (rechazo con "todavía no está a la
                        venta") y en plans-public (oculto). Ponerlo
                        a la venta = borrar la bandera, nada más.
                        Sirve para dejar cableado un modelo que sigue
                        en beta privada (Europa, sep-2026). */

  /* ---- MODELO MLB (preventa fundador) ----
     Vigencias en días (validez del entitlement desde la compra).
     Cuando existan suscripciones reales, el fundador migra a
     cobro recurrente; mientras, es acceso renovable. */
  /* RETIRADO: ya no se puede comprar. Se queda aquí para que los
     entitlements de quienes SÍ lo compraron sigan calculando su
     vigencia (api/mlb-picks.js lee PLANS[ent.plan].days). */
  mlb_pase: {
    id: 'mlb_pase',
    title: 'Modelo MLB — Pase del día',
    price: 99,        // MXN
    currency: 'MXN',
    days: 1,
    retired: true,    // bloquea la compra en stripe-create / create-payment
  },
  /* RETIRADO 28-ago-2026 (pricing por suscripción): el mensual
     cancelable reemplaza a la semana como plan de entrada. */
  mlb_semana: {
    id: 'mlb_semana',
    title: 'Modelo MLB — Semana de prueba',
    price: 199,       // MXN
    currency: 'MXN',
    days: 7,
    retired: true,    // bloquea compras nuevas
  },
  /* RETIRADO 27-jul-2026: se eliminó el modelo de suscripción del
     sitio (decisión del dueño). Los suscriptores existentes conservan
     su plan y sus renovaciones vía webhook; solo se bloquean compras
     nuevas. */
  mlb_fundador: {
    id: 'mlb_fundador',
    title: 'Modelo MLB — Mensual Fundador',
    price: 399,       // MXN
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
    retired: true,    // bloquea compras nuevas
  },
  mlb_temporada: {
    id: 'mlb_temporada',
    upcoming: true,   // MLB fuera de temporada (2-nov-2026): no se vende ni se puede elegir en el plan de tres hasta marzo; quien ya lo tiene lo conserva
    title: 'Modelo MLB — Temporada 2026',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en TODOS los modelos (menú escondido junto a "Un modelo")
    // sin `anchor`: a la MLB le quedan ~2 meses (regular + postemporada), mes a mes saldría en menos — no se tacha nada
    currency: 'MXN',
    days: 150,        // hasta el final de la Serie Mundial
    full: true,       // modelo COMPLETO pagado (cuenta para el combo a $799)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },

  /* ---- MODELO LIGA MX + COMBO ----
     El combo otorga DOS entitlements (mlb + mx) en filas separadas;
     grantEntitlement lo divide vía `products`. */
  /* RETIRADO 27-jul-2026 (fin de las suscripciones). */
  mx_fundador: {
    id: 'mx_fundador',
    title: 'Modelo Liga MX — Mensual Fundador',
    price: 399,       // MXN
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
    retired: true,    // bloquea compras nuevas
  },
  /* RETIRADO 28-ago-2026 (pricing por suscripción). */
  mx_semana: {
    id: 'mx_semana',
    title: 'Modelo Liga MX — Semana de prueba',
    price: 249,       // MXN
    currency: 'MXN',
    days: 7,
    retired: true,    // bloquea compras nuevas
  },
  /* LEGADO: el combo de 2 modelos ya no se vende. Sigue aquí para que
     quienes lo contrataron conserven exactamente lo que compraron
     (MLB + Liga MX a $499) — NO incluye NFL. A ellos se les ofrece
     el upgrade al Combo Total pagando la diferencia. */
  combo_fundador: {
    id: 'combo_fundador',
    title: 'Combo MLB + Liga MX (legado)',
    price: 499,       // MXN
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx'],
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
    retired: true,    // bloquea compras nuevas
  },

  /* RETIRADO 27-jul-2026 (fin de las suscripciones): lo reemplaza
     combo_2026 (pago único). Suscriptores existentes conservan todo. */
  combo_total: {
    id: 'combo_total',
    title: 'Combo Total — MLB + Liga MX + NFL (mensual, legado)',
    price: 799,       // MXN
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx', 'nfl'],
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
    retired: true,    // bloquea compras nuevas
  },

  /* Combo 2026: los TRES modelos en pago único — el combo publicado.
     Ancla = suma real de los tres pases completos:
     599 (MLB temporada) + 699 (MX apertura) + 799 (NFL temporada)
     = 2,097. days 365 cubre las tres temporadas completas (la última
     en terminar es la NFL, feb-2027). */
  /* RETIRADO 28-ago-2026 (pricing por suscripción): lo reemplaza
     combo_mensual. OJO: sigue siendo comprable SOLO para quien tiene
     una oferta prometida vigente — el upgrade de $199 de los mensuales
     legado y el precio de $799 con un modelo completo pagado (ambas
     pasarelas lo permiten en ese caso; ver stripe-create /
     create-payment). Para el público general ya no se vende. */
  combo_2026: {
    id: 'combo_2026',
    title: 'Combo Total — MLB + Liga MX + NFL (pago único)',
    price: 1199,      // MXN (por separado: 599+699+799 = 2,097)
    currency: 'MXN',
    days: 365,
    products: ['mlb', 'mx', 'nfl'],
    retired: true,    // solo comprable con oferta legado (upgrade $199 / combo $799)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },
  mx_apertura: {
    id: 'mx_apertura',
    title: 'Modelo Liga MX — Apertura 2026 completo',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en todos los modelos
    anchor: 1396,     // valor real pagando mes a mes desde septiembre: 4 × $349 (sep → final de la liguilla)
    currency: 'MXN',
    days: 170,        // jornada 1 → final de la liguilla (dic 2026)
    full: true,       // modelo COMPLETO pagado (cuenta para el combo a $799)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },

  /* ---- MODELO NFL (temporada 26-27) ----
     Misma estructura que MLB. Ojo: la NFL es SEMANAL (16 juegos por
     jornada, ~5 meses), así que la "semana" cubre una jornada
     completa y la temporada llega hasta el Super Bowl. */
  /* RETIRADO 28-ago-2026 (pricing por suscripción). */
  nfl_semana: {
    id: 'nfl_semana',
    title: 'Modelo NFL — Semana de prueba',
    price: 249,       // MXN
    currency: 'MXN',
    days: 7,
    retired: true,    // bloquea compras nuevas
  },
  /* RETIRADO 27-jul-2026 (fin de las suscripciones). */
  nfl_fundador: {
    id: 'nfl_fundador',
    title: 'Modelo NFL — Mensual Fundador',
    price: 599,       // MXN
    currency: 'MXN',
    days: 30,
    starts_at: NFL_KICKOFF, // la pretemporada NO consume el mes pagado
    recurring: true,  // suscripción mensual
    retired: true,    // bloquea compras nuevas
  },
  nfl_temporada: {
    id: 'nfl_temporada',
    /* 29-dic-2026: con la temporada por acabar, NFL sola se vende como
       "resto de la temporada" en un pago (pedido del dueño). Sustituye en
       pantalla al mensual de NFL, que sigue vivo para quien ya lo tiene. */
    title: 'Modelo NFL — Resto de la temporada 26-27',
    price: 499,       // MXN — 29-dic-2026 (antes $899)
    anchor: 899,      // lo que costaba el pase hasta el 29-dic-2026: es lo que se tacha
    currency: 'MXN',
    days: 180,        // arranque + 180 días = 9-mar-2027 (cubre el Super Bowl)
    starts_at: NFL_KICKOFF,
    full: true,       // modelo COMPLETO pagado (cuenta para el combo a $799)
    // PAGO ÚNICO: sin `recurring`.
  },

  /* ---- PRICING POR SUSCRIPCIÓN (28-ago-2026) ----
     La estructura publicada: mensual de un modelo ($349), mensual de
     los tres ($549, el más elegido) y la temporada completa de un
     modelo en pago único ($1,399 ≈ 4 meses de mensual). La semana de
     prueba y el combo de pago único quedan retirados. */
  mlb_mensual: {
    id: 'mlb_mensual',
    upcoming: true,   // MLB fuera de temporada (2-nov-2026): no se vende ni se puede elegir en el plan de tres hasta marzo; quien ya lo tiene lo conserva
    title: 'Suscripción mensual — Modelo MLB',
    price: 349,       // MXN
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  mx_mensual: {
    id: 'mx_mensual',
    title: 'Suscripción mensual — Modelo Liga MX',
    price: 349,       // MXN
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  nfl_mensual: {
    id: 'nfl_mensual',
    title: 'Suscripción mensual — Modelo NFL',
    price: 349,       // MXN
    currency: 'MXN',
    days: 30,
    starts_at: NFL_KICKOFF, // la pretemporada NO consume el mes pagado
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  combo_mensual: {
    id: 'combo_mensual',
    title: 'Suscripción mensual — Los 3 modelos',
    price: 549,       // MXN ($183 por modelo)
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx', 'nfl'],
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
    retired: true,    // 8-sep-2026: lo sustituye tres_mensual (3 a elegir); quienes lo tienen conservan $549 y sus 3 modelos (renovaciones por webhook siguen)
  },

  /* ---- FÚTBOL EUROPEO: Premier League, LaLiga, Bundesliga y Champions ----
     CUATRO modelos independientes, cada uno con su producto (`epl`,
     `laliga`, `bundesliga`, `ucl`) y sus propios planes, exactamente
     como MLB / Liga MX / NFL. NO existe un paquete "Europa": el dueño
     decidió el 8-sep-2026 que cada modelo se comunica y se vende por
     separado (se retiraron europa_mensual / europa_temporada /
     europa_permanente antes de venderse; nadie los tuvo).

     A LA VENTA desde el 8-sep-2026 con la escalera de tres tiers
     (decisión del dueño): Un modelo $349 (cada *_mensual) · Tres
     modelos a elegir $599 (tres_mensual) · Todos $899 (todo_mensual),
     todo suscripción — más UNA salida de pago único por modelo: la
     temporada completa a $899 (`*_temporada` / `mx_apertura`), que en
     producto.html vive como menú escondido a la derecha de "Un modelo"
     y se despliega al elegir el mensual; en el checkout del mensual se
     vuelve a ofrecer. Precios espejados en checkout.html y
     meta-purchase.js.

     Ninguno lleva `full` ni entra a COMBO_PRODUCTS: las ofertas
     legado ($799 con un modelo completo pagado, upgrade de $199 de
     los mensuales) son exclusivas de MLB / Liga MX / NFL. */
  epl_mensual: {
    id: 'epl_mensual',
    title: 'Suscripción mensual — Modelo Premier League',
    price: 349,       // MXN — tier "Un modelo" (8-sep-2026)
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  laliga_mensual: {
    id: 'laliga_mensual',
    title: 'Suscripción mensual — Modelo LaLiga',
    price: 349,       // MXN — tier "Un modelo" (8-sep-2026)
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  bundesliga_mensual: {
    id: 'bundesliga_mensual',
    title: 'Suscripción mensual — Modelo Bundesliga',
    price: 349,       // MXN — tier "Un modelo" (8-sep-2026)
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  ucl_mensual: {
    id: 'ucl_mensual',
    title: 'Suscripción mensual — Modelo Champions League',
    price: 349,       // MXN — tier "Un modelo" (8-sep-2026)
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  /* ---- NBA 2026-27 ----
     Nació el 26-oct-2026 en beta privada (planes con `upcoming`) y se
     ABRIÓ al público el 27-oct-2026: misma escalera que los demás
     (Un modelo $349 · Tres a elegir $599 · Todos $899 · temporada $899
     de pago único). Es el octavo modelo de `todo_*` y de "tres a
     elegir". Ver NBA-README.md. */
  nba_mensual: {
    id: 'nba_mensual',
    title: 'Suscripción mensual — Modelo NBA',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  nba_temporada: {
    id: 'nba_temporada',
    title: 'Modelo NBA — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único a $899 como en los demás modelos
    anchor: 2792,     // valor real pagando mes a mes: 8 × $349 (oct→jun)
    currency: 'MXN',
    days: 245,        // hasta el final de las Finales (~20-jun-2027)
    // PAGO ÚNICO: sin `recurring`.
  },
  /* ---- SEIS MODELOS NUEVOS (11-nov-2026): Serie A, Ligue 1, MLS,
     Europa League, Conference League y NHL ----
     PUBLICADOS el mismo 11-nov-2026 por decisión del dueño ("publica
     todo"): a la venta, dentro de "tres a elegir" y de "todos" (ancla
     14 × $349 = $4,886). Lo de abajo cuenta cómo nacieron.
     Nacieron en BETA PRIVADA, como nacieron MLB, Liga MX, Europa y NBA:
     todos sus planes llevan `upcoming: true` (cableados completos —
     producto, vigencia, rutas de regreso — pero fuera del catálogo
     público y rechazados por las dos pasarelas) y sus endpoints solo
     le contestan al admin. Misma escalera que los demás: mensual $349
     y temporada completa $899 de pago único. La MLS no tiene
     temporada: su 2026 termina en diciembre (se agrega con la 2027).
     NO están en `todo_mensual`, ni en ALL_MODELS (tres a elegir), ni
     en EURO_PRODUCTS: abrirlos es decisión del dueño y mueve el ancla
     de "todos" (N × $349). Pasos en EURO-README.md → "Cómo publicar
     los modelos del 11-nov-2026" y NHL-README.md. */
  seriea_mensual: {
    id: 'seriea_mensual',
    title: 'Suscripción mensual — Modelo Serie A',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  seriea_temporada: {
    id: 'seriea_temporada',
    title: 'Modelo Serie A — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único, como en los demás modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,
    // PAGO ÚNICO: sin `recurring`.
  },
  seriea_permanente: {
    id: 'seriea_permanente',
    title: 'Modelo Serie A — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  ligue1_mensual: {
    id: 'ligue1_mensual',
    title: 'Suscripción mensual — Modelo Ligue 1',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  ligue1_temporada: {
    id: 'ligue1_temporada',
    title: 'Modelo Ligue 1 — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único, como en los demás modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,
    // PAGO ÚNICO: sin `recurring`.
  },
  ligue1_permanente: {
    id: 'ligue1_permanente',
    title: 'Modelo Ligue 1 — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  uel_mensual: {
    id: 'uel_mensual',
    title: 'Suscripción mensual — Modelo Europa League',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  uel_temporada: {
    id: 'uel_temporada',
    title: 'Modelo Europa League — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único, como en los demás modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,
    // PAGO ÚNICO: sin `recurring`.
  },
  uel_permanente: {
    id: 'uel_permanente',
    title: 'Modelo Europa League — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  uecl_mensual: {
    id: 'uecl_mensual',
    title: 'Suscripción mensual — Modelo Conference League',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  uecl_temporada: {
    id: 'uecl_temporada',
    title: 'Modelo Conference League — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único, como en los demás modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,
    // PAGO ÚNICO: sin `recurring`.
  },
  uecl_permanente: {
    id: 'uecl_permanente',
    title: 'Modelo Conference League — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  nhl_mensual: {
    id: 'nhl_mensual',
    title: 'Suscripción mensual — Modelo NHL',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  nhl_temporada: {
    id: 'nhl_temporada',
    title: 'Modelo NHL — Temporada 2026-27 completa',
    price: 899,       // MXN — temporada de pago único, como en los demás modelos
    anchor: 2792,     // valor real pagando mes a mes: 8 × $349 (oct→jun)
    currency: 'MXN',
    days: 245,
    // PAGO ÚNICO: sin `recurring`.
  },
  nhl_permanente: {
    id: 'nhl_permanente',
    title: 'Modelo NHL — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  mls_mensual: {
    id: 'mls_mensual',
    title: 'Suscripción mensual — Modelo MLS',
    price: 349,       // MXN — tier "Un modelo"
    currency: 'MXN',
    days: 30,
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  mls_permanente: {
    id: 'mls_permanente',
    title: 'Modelo MLS — acceso permanente',
    price: 0,         // solo por código/soporte: jamás comprable
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  /* TRES MODELOS A ELEGIR (8-sep-2026): el cliente escoge 3 de los 8 (NBA desde el 27-oct-2026)
     en el checkout. `choose: 3` = los productos NO son fijos: viajan
     con la compra (metadata de Stripe; lib/choices.js y el concepto
     del cobro en Mercado Pago) y desde el primer cobro la verdad son
     sus filas de entitlements (una por modelo elegido, plan
     tres_mensual), que cada renovación refresca. Un cambio de modelo
     por periodo de cobro desde Mis modelos (api/swap-model.js). */
  tres_mensual: {
    id: 'tres_mensual',
    title: 'Tres modelos a elegir — Suscripción mensual',
    price: 599,       // MXN ($200 por modelo)
    currency: 'MXN',
    days: 30,
    choose: 3,        // productos elegidos por el cliente (ver validChoice)
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  /* CINCO MODELOS A ELEGIR (20-nov-2026, lo pidieron los clientes):
     igual que tres_mensual pero con cinco. Quien ya tiene el de tres
     sube desde Mis modelos sin perder su elección: conserva sus tres,
     agrega dos y paga la diferencia prorrateada (api/upgrade-cinco.js,
     solo Stripe; en Mercado Pago compra el de cinco y el de tres se
     cancela solo, ver coveredBy en lib/cancel-recurring.js). */
  cinco_mensual: {
    id: 'cinco_mensual',
    title: 'Cinco modelos a elegir — Suscripción mensual',
    price: 699,       // MXN ($140 por modelo)
    currency: 'MXN',
    days: 30,
    choose: 5,
    recurring: true,
  },
  /* TODOS LOS MODELOS: los ocho en una sola mensualidad (NBA desde el 27-oct-2026). */
  todo_mensual: {
    id: 'todo_mensual',
    title: 'Todos los modelos — Suscripción mensual',
    price: 899,       // MXN ($64 por modelo; por separado 14 × $349 = $4,886)
    anchor: 4886,     // 11-nov-2026: 14 modelos (antes 8 → $2,792); el precio NO sube
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx', 'nfl', 'epl', 'laliga', 'bundesliga', 'ucl', 'nba', 'seriea', 'ligue1', 'mls', 'uel', 'uecl', 'nhl'],
    recurring: true,  // suscripción mensual (se re-cobra cada mes)
  },
  /* Temporada completa de cada liga en pago único: agosto → mayo. */
  epl_temporada: {
    id: 'epl_temporada',
    title: 'Modelo Premier League — Temporada 2026-27 completa',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en todos los modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,        // 1-ago → ~3-may: alcanza la última jornada (y la final de la Champions)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },
  laliga_temporada: {
    id: 'laliga_temporada',
    title: 'Modelo LaLiga — Temporada 2026-27 completa',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en todos los modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,        // 1-ago → ~3-may: alcanza la última jornada (y la final de la Champions)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },
  bundesliga_temporada: {
    id: 'bundesliga_temporada',
    title: 'Modelo Bundesliga — Temporada 2026-27 completa',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en todos los modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,        // 1-ago → ~3-may: alcanza la última jornada (y la final de la Champions)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },
  ucl_temporada: {
    id: 'ucl_temporada',
    title: 'Modelo Champions League — Temporada 2026-27 completa',
    price: 899,       // MXN — 8-sep-2026: temporada de pago único a $899 en todos los modelos
    anchor: 3141,     // valor real pagando mes a mes: 9 × $349 (sep→may)
    currency: 'MXN',
    days: 275,        // 1-ago → ~3-may: alcanza la última jornada (y la final de la Champions)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },
  /* PASE DE LAS CUATRO LIGAS EUROPEAS — solo por código (8-sep-2026).
     Premier + LaLiga + Bundesliga + Champions completas en UN pago,
     hasta el final de la 2026-27. `retired` a propósito: NO aparece en
     el catálogo público ni en producto.html, porque la decisión del
     dueño sigue siendo que cada modelo se comunica y se vende por
     separado. Solo se puede comprar con un código de descuento válido
     para este plan (hoy DAYOG, $2,399), que es como se cierran los
     tratos uno a uno. El precio de lista es la suma real de las cuatro
     temporadas sueltas (4 × $899): sirve de ancla honesta y el código
     baja desde ahí. */
  europa_temporada: {
    id: 'europa_temporada',
    title: 'Las 4 ligas de Europa — Temporada 2026-27 completa',
    price: 3596,      // MXN = 4 × $899 (lo que costarían por separado)
    currency: 'MXN',
    days: 275,        // igual que cada temporada europea: alcanza la final de la Champions
    products: ['epl', 'laliga', 'bundesliga', 'ucl'],
    retired: true,    // fuera del catálogo público: solo con código
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra otra vez.
  },

  /* Acceso permanente por modelo: solo por código/soporte (price 0 =
     jamás comprable), igual que mlb/mx/nfl_permanente. */
  epl_permanente: {
    id: 'epl_permanente',
    title: 'Modelo Premier League — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  laliga_permanente: {
    id: 'laliga_permanente',
    title: 'Modelo LaLiga — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  bundesliga_permanente: {
    id: 'bundesliga_permanente',
    title: 'Modelo Bundesliga — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  ucl_permanente: {
    id: 'ucl_permanente',
    title: 'Modelo Champions League — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },

  /* ---- TODOS LOS MODELOS POR UN MES (solo por código) ----
     El equivalente REGALADO de todo_mensual: los mismos 7 modelos y
     la misma vigencia de 30 días, pero `price: 0` (jamás comprable en
     las pasarelas: ambas exigen precio > 0) y SIN `recurring`, porque
     detrás no hay suscripción — no se le cobra nada a nadie y el
     acceso se apaga solo al mes.

     Es un plan aparte y no `todo_mensual` a propósito: así en el panel
     de admin se distingue a quien entró por código de quien pagó, y el
     cliente no ve mensajes de "se renueva cada mes" ni de cancelar una
     suscripción que no existe. */
  full_mes: {
    id: 'full_mes',
    title: 'Todos los modelos — un mes (código)',
    price: 0,         // no tiene precio: solo se otorga por código
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx', 'nfl', 'epl', 'laliga', 'bundesliga', 'ucl', 'nba', 'seriea', 'ligue1', 'mls', 'uel', 'uecl', 'nhl'],
    // PAGO ÚNICO regalado: sin `recurring`. Nunca se cobra ni se renueva.
  },

  /* ---- COMBO PERMANENTE (solo por código, no se vende) ----
     Acceso a MLB + Liga MX que no expira: `days` es ~100 años porque
     la vigencia de cualquier entitlement se calcula como
     updated_at + days (ver api/mlb-picks.js / api/mx-picks.js). No
     hay forma de marcar "sin vencimiento" salvo un número enorme. */
  combo_permanente: {
    id: 'combo_permanente',
    title: 'Combo MLB + Liga MX — acceso permanente (código)',
    price: 0,         // no tiene precio: solo se otorga por código
    currency: 'MXN',
    days: 36500,      // ~100 años
    products: ['mlb', 'mx'],
    permanent: true,  // acceso de por vida (cuenta para el precio especial del Combo)
    // PAGO ÚNICO: sin `recurring`. Nunca se cobra.
  },

  /* Todos los modelos de por vida (23-dic-2026, código DANI). Si nace un
     modelo nuevo hay que sumarlo a esta lista; scripts/verify-plans.js
     avisa si falta alguno. */
  todo_permanente: {
    id: 'todo_permanente',
    title: 'Todos los modelos — acceso permanente (código)',
    price: 0,         // no tiene precio: solo se otorga por código
    currency: 'MXN',
    days: 36500,      // ~100 años
    products: ['mlb', 'mx', 'nfl', 'epl', 'laliga', 'bundesliga', 'ucl', 'nba', 'seriea', 'ligue1', 'mls', 'uel', 'uecl', 'nhl'],
    permanent: true,
  },

  /* ---- PERMANENTES INDIVIDUALES (solo soporte/código, no se venden) ----
     Un solo modelo de por vida. price 0 = jamás comprable en las
     pasarelas (ambas exigen price > 0); se otorgan con grantEntitlement
     o un código en api/redeem.js. */
  mlb_permanente: {
    id: 'mlb_permanente',
    title: 'Modelo MLB — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,      // ~100 años
    permanent: true,
  },
  mx_permanente: {
    id: 'mx_permanente',
    title: 'Modelo Liga MX — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,
    permanent: true,
  },
  nfl_permanente: {
    id: 'nfl_permanente',
    title: 'Modelo NFL — acceso permanente',
    price: 0,
    currency: 'MXN',
    days: 36500,
    permanent: true,
  },

  /* ---- CÍRCULO FUNDADOR (ancla premium, Anchor Upsell) ----
     Tier real 5x el Fundador: todos los modelos + línea directa con
     Ricky por Telegram. Se presenta PRIMERO en el pricing para
     anclar el precio; las pocas ventas que haga son utilidad
     desproporcionada. */
  /* RETIRADO: ya no se puede comprar. Se queda aquí para que los
     entitlements de quienes SÍ lo compraron sigan calculando su
     vigencia (ver entitlementGrants más abajo). */
  circulo_fundador: {
    id: 'circulo_fundador',
    title: 'Círculo Fundador — todos los modelos + línea directa',
    price: 1999,      // MXN (5x mlb_fundador)
    currency: 'MXN',
    days: 30,
    products: ['mlb', 'mx', 'nfl'], // "todos los modelos" incluye NFL
    recurring: true,  // suscripción mensual
    retired: true,    // bloquea la compra en stripe-create / create-payment
  },
};

/* ============================================================
   PRECIOS EN USD (16-sep-2026)

   El sitio MUESTRA dólares. Quien paga con tarjeta (Stripe) se le
   cobra en USD; quien paga con Mercado Pago se le cobra en MXN,
   porque una cuenta mexicana de MP no procesa dólares.

   Los importes NO son una conversión automática: son puntos de precio
   redondos elegidos por el dueño ($19.99 / $34.99 / $49.99). La tasa
   implícita anda en 17.5-18.5 MXN/USD. Si el peso se mueve fuerte, se
   ajustan A MANO aquí — nunca se calculan al vuelo, porque un tipo de
   cambio vivo haría que el precio publicado cambiara solo.

   REGLA DURA: un plan sin `usd` NO se puede cobrar con tarjeta (ver
   montoDe). Es a propósito: más vale rechazar la compra que cobrar el
   número de PESOS en dólares — serían 17 veces de más.
   ============================================================ */
const USD = {
  /* mensuales */
  mlb_mensual: 19.99, mx_mensual: 19.99, nfl_mensual: 19.99,
  epl_mensual: 19.99, laliga_mensual: 19.99, bundesliga_mensual: 19.99, ucl_mensual: 19.99,
  tres_mensual: 34.99,
  cinco_mensual: 39.99,
  todo_mensual: 49.99,
  /* temporadas de pago único */
  mlb_temporada: 49.99, mx_apertura: 49.99,
  nfl_temporada: 24.99,        // 29-dic-2026: resto de la temporada (antes 49.99); el dueño lo fijó en 24.99
  epl_temporada: 49.99, laliga_temporada: 49.99, bundesliga_temporada: 49.99, ucl_temporada: 49.99,
  nba_mensual: 19.99, nba_temporada: 49.99,
  /* beta privada (11-nov-2026): mismos precios que el resto */
  seriea_mensual: 19.99, ligue1_mensual: 19.99, mls_mensual: 19.99, uel_mensual: 19.99, uecl_mensual: 19.99, nhl_mensual: 19.99,
  seriea_temporada: 49.99, ligue1_temporada: 49.99, uel_temporada: 49.99, uecl_temporada: 49.99, nhl_temporada: 49.99,
  /* legado: solo comprables con una oferta prometida o por código */
  combo_2026: 64.99,
  europa_temporada: 199.99,
  /* Mundial (torneo terminado, se dejan por si acaso) */
  mexico: 10.99, torneo: 16.99, final: 5.99,
};

/* Anclas "por separado": múltiplos del mensual, igual que en MXN
   (2792 = 8 × 349 → 8 × 19.99). */
const USD_ANCHOR = {
  todo_mensual: 279.86,        // 14 × 19.99
  nba_temporada: 159.92,       // 8 × 19.99 (oct→jun)
  mx_apertura: 79.96,          // 4 × 19.99
  nfl_temporada: 49.99,        // lo que costaba el pase hasta el 29-dic-2026
  epl_temporada: 179.91, laliga_temporada: 179.91,
  bundesliga_temporada: 179.91, ucl_temporada: 179.91,   // 9 × 19.99
  seriea_temporada: 179.91, ligue1_temporada: 179.91, uel_temporada: 179.91, uecl_temporada: 179.91,
  nhl_temporada: 159.92,       // 8 × 19.99
};

for (const [id, def] of Object.entries(PLANS)) {
  if (USD[id] != null) def.usd = USD[id];
  if (USD_ANCHOR[id] != null) def.anchor_usd = USD_ANCHOR[id];
}

/* Moneda que cobra cada pasarela. */
/* MONEDA (17-sep-2026). El sitio publica y cobra en PESOS por defecto:
   con dólares, a la mayoría de los clientes mexicanos su banco les
   rechazaba el cargo o les cobraba comisión por compra internacional.
   El dólar se queda como OPCIÓN explícita, y solo con tarjeta —
   Mercado Pago México no procesa dólares. */
const MONEDA_DEFAULT = 'MXN';
const MONEDAS = ['MXN', 'USD'];
/* Qué monedas acepta cada pasarela (la primera es su default). */
const MONEDA_PASARELA = { stripe: ['MXN', 'USD'], mercadopago: ['MXN'] };

/* Normaliza lo que llegue del navegador a una moneda que de verdad
   existe. Cualquier cosa rara cae al peso: cobrar de más por un
   parámetro mal escrito sería el peor default posible. */
function normalizaMoneda(m, pasarela) {
  const M = String(m == null ? '' : m).trim().toUpperCase();
  const permitidas = pasarela ? (MONEDA_PASARELA[pasarela] || [MONEDA_DEFAULT]) : MONEDAS;
  return permitidas.includes(M) ? M : permitidas[0];
}

/* Importe de un plan en una moneda. Devuelve null si ese plan no tiene
   precio en esa moneda — el llamador debe RECHAZAR la compra, nunca
   caer al número de la otra. */
function montoDe(planId, moneda) {
  const def = PLANS[planId];
  if (!def) return null;
  if (moneda === 'USD') return def.usd != null ? def.usd : null;
  return def.price > 0 ? def.price : null;
}

/* ¿Este plan es suscripción (cobro recurrente)? ÚNICA fuente de verdad.
   Solo los planes con `recurring: true` crean suscripción/preapproval en
   las pasarelas. Cualquier plan de temporada / pago único (sin la bandera)
   se cobra UNA sola vez — nunca se re-cobra. */
function isSubscription(planId) {
  return !!(PLANS[planId] && PLANS[planId].recurring);
}

/* ¿Este plan todavía NO está a la venta? (bandera `upcoming`). Las
   pasarelas lo rechazan y /api/plans-public lo esconde, igual que a
   un plan retirado — pero el mensaje al cliente es distinto ("todavía
   no" vs "ya no"). */
function isUpcoming(planId) {
  return !!(PLANS[planId] && PLANS[planId].upcoming);
}

/* ---- planes "a elegir" (tres_mensual) ----
   Los 8 modelos vendibles, en orden canónico. */
const ALL_MODELS = ['mlb', 'mx', 'nfl', 'epl', 'laliga', 'bundesliga', 'ucl', 'nba', 'seriea', 'ligue1', 'mls', 'uel', 'uecl', 'nhl'];
function isChoosePlan(planId) { return !!(PLANS[planId] && PLANS[planId].choose); }
function chooseCount(planId) { return (PLANS[planId] && PLANS[planId].choose) || 0; }
/* Normaliza una elección: acepta array o "a,b,c"; exige exactamente
   `choose` modelos válidos y distintos; regresa la lista en orden
   canónico o null si no cumple (nunca se adivina). */
function validChoice(planId, products) {
  const n = chooseCount(planId);
  if (!n) return null;
  const raw = Array.isArray(products) ? products : String(products || '').split(',');
  const set = new Set(raw.map(x => String(x || '').trim().toLowerCase()).filter(Boolean));
  if (set.size !== n) return null;
  for (const x of set) if (!ALL_MODELS.includes(x)) return null;
  /* un modelo cuyo mensual sigue en `upcoming` (beta privada, p. ej.
     NBA) todavía no se puede elegir en el plan de tres */
  for (const x of set) if (PLANS[x + '_mensual'] && PLANS[x + '_mensual'].upcoming) return null;
  return ALL_MODELS.filter(x => set.has(x));
}

/* ¿Este plan cubre este producto? ÚNICA fuente de verdad del acceso.

   Antes cada endpoint lo resolvía por prefijo del nombre del plan
   (`mlb_`, `combo_`…), lo que dejaba fuera cualquier plan cuyo nombre
   no siguiera esa convención — `circulo_fundador` incluido, que es el
   plan MÁS caro y se quedaba sin acceso a nada. Ahora manda la lista
   `products` del plan cuando existe, y el prefijo solo es el respaldo. */
function planCoversProduct(planId, product, row) {
  const plan = PLANS[planId];
  if (!plan || !product) return false;
  /* "a elegir": el plan no dice qué cubre, lo dice la FILA del
     usuario (una por modelo elegido). Sin fila no hay cobertura. */
  if (plan.choose) return !!(row && row.product === product);
  if (Array.isArray(plan.products)) return plan.products.includes(product);
  return planId.startsWith(product + '_');
}

/* Vencimiento (ms desde época) de un entitlement: updated_at + days.
   El reloj arranca al comprar, salvo que el plan tenga `starts_at`
   (NFL: la pretemporada no consume la vigencia). En una renovación
   updated_at ya es posterior al kickoff, así que manda la compra.
   Con updated_at = ahora dice hasta cuándo duraría un plan que se
   comprara hoy. Regresa 0 si la fecha no se puede leer (= vencido). */
function entitlementExpiry(planId, updatedAt) {
  const plan = PLANS[planId] || {};
  const days = plan.days || 30;
  const bought = updatedAt ? Date.parse(updatedAt) : 0;
  if (!Number.isFinite(bought)) return 0;
  const floor = plan.starts_at ? Date.parse(plan.starts_at) : 0;
  const since = Math.max(bought, Number.isFinite(floor) ? floor : 0);
  return since + days * 86400e3;
}

/* ¿El entitlement da acceso VIGENTE a este producto?
   Combina cobertura del plan + vigencia (days desde updated_at). */
function entitlementGrants(ent, product) {
  if (!ent || !ent.active || !ent.plan) return false;
  if (!planCoversProduct(ent.plan, product, ent)) return false;
  return Date.now() <= entitlementExpiry(ent.plan, ent.updated_at);
}

/* ¿Lo que el cliente YA tiene le gana a un plan que se otorgaría
   ahora? Regla de oro del otorgamiento: nunca se le quita a un
   cliente algo que ya pagó. La fila existente ({ plan, active,
   updated_at }) se CONSERVA (no se pisa) cuando:
     - está activa y sigue vigente,
     - es de OTRO plan (el mismo plan siempre se renueva: así
       extienden su mes las mensualidades), y
     - vence DESPUÉS de lo que vencería el plan nuevo comprado hoy.
   Así el permanente siempre gana, un pase de temporada le gana a
   cualquier mensual mientras le queden más de 30 días, y un mensual
   al que le quedan 10 días sí se pisa por otro de 30 (el cliente
   sale ganando). Lección del 5-sep-2026: sin esta regla un
   todo_mensual pisaba mlb_temporada y epl_temporada (pases
   pagados de $1,199 / $1,999) con 30 días de mensual. */
function coverageBeats(existing, planId, nowMs) {
  if (!existing || !existing.active || !existing.plan) return false;
  if (existing.plan === planId) return false;
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const cur = entitlementExpiry(existing.plan, existing.updated_at);
  if (cur <= now) return false;
  return cur > entitlementExpiry(planId, new Date(now).toISOString());
}

/* Productos de `planId` que el usuario YA tiene cubiertos por algo
   que dura más (coverageBeats). Recibe la lista de getEntitlements
   (filas ya expandidas por producto). Las pasarelas lo usan para no
   cobrar un plan que no agregaría NADA (todos sus productos ya
   cubiertos); si cubre solo algunos, la compra sigue y
   grantEntitlement conserva esas filas. */
function productsAlreadyCovered(ents, planId, nowMs, chosen) {
  const covered = new Set();
  /* plan "a elegir": lo que cubre es la elección de ESTA compra */
  const covers = p => (Array.isArray(chosen) ? chosen.includes(p) : planCoversProduct(planId, p));
  for (const e of ents || []) {
    if (!e || !e.product || !covers(e.product)) continue;
    if (coverageBeats(e, planId, nowMs)) covered.add(e.product);
  }
  return [...covered];
}

/* Precio del Combo 2026 para clientes que YA PAGARON un modelo entero.

   Regla del dueño (18-ago-2026, ampliada el mismo día): quien tiene
   EXACTAMENTE UN modelo completo pagado — temporada de pago único
   (`full`, con vigencia) o acceso de por vida (`permanent`) — compra el
   Combo 2026 a $799 en vez de $1,199: ya pagó una de las tres patas.
   Con DOS o más modelos completos no aplica. Las semanas de prueba y
   los mensuales NO cuentan (no son un modelo entero pagado).
   Recibe la lista de getEntitlements (filas ya expandidas por producto)
   y regresa { price, product } o null. */
/* Precios legados en las DOS monedas. El sitio cobra en dólares con
   tarjeta y en pesos con Mercado Pago (ver MONEDA_PASARELA), así que
   cualquier monto que antes era "un número de pesos" necesita su par
   en USD: si el número de pesos se colara al cobro en dólares se
   cobrarían ~17 veces de más. */
const COMBO_PERM_PRICE = 799;      // MXN (combo_2026 $1,199 menos $400)
const COMBO_PERM_USD = 42.99;      // el mismo salto sobre los $64.99
const COMBO_PRODUCTS = ['mlb', 'mx', 'nfl'];

function comboPermanentDiscount(ents) {
  const owned = new Set();
  for (const e of ents || []) {
    if (!e || !e.active) continue;
    const plan = PLANS[e.plan];
    if (!plan || !(plan.permanent || plan.full)) continue;
    const prods = Array.isArray(plan.products) ? plan.products
      : [e.product || String(e.plan).split('_')[0]];
    for (const p of prods) {
      if (!COMBO_PRODUCTS.includes(p)) continue;       // el Mundial no es pata del combo
      if (!entitlementGrants(e, p)) continue;          // solo cuenta si sigue vigente
      owned.add(p);
    }
  }
  if (owned.size !== 1) return null;
  return { price: COMBO_PERM_PRICE, usd: COMBO_PERM_USD, product: [...owned][0] };
}

/* Upgrade de los MENSUALES al pase completo por $199 (18-ago-2026).

   Regla del dueño: quien tiene CUALQUIER plan mensual vigente puede
   llevarse el pase completo de su modelo por $199 en un solo pago —
   no importa qué modelo sea, pero SOLO gente con mensualidad activa.
   Al pagar, su suscripción mensual se cancela en ambas pasarelas
   (ver cancelCoveredRecurring) y se queda con el pase completo.

   Mensual individual → su temporada; cualquier combo mensual (o dos
   mensuales distintos) → Combo 2026. */
const MONTHLY_UPGRADE_PRICE = 199; // MXN
const MONTHLY_UPGRADE_USD = 10.99; // su par en dólares
const MONTHLY_UPGRADE_TARGET = {
  mlb_fundador: 'mlb_temporada',
  mx_fundador: 'mx_apertura',
  nfl_fundador: 'nfl_temporada',
  combo_fundador: 'combo_2026',
  combo_total: 'combo_2026',
  circulo_fundador: 'combo_2026',
};

function monthlyUpgradeFor(ents) {
  const targets = new Set();
  let from = null;
  for (const e of ents || []) {
    if (!e || !e.active) continue;
    const plan = PLANS[e.plan];
    if (!plan || !plan.recurring) continue;
    const target = MONTHLY_UPGRADE_TARGET[e.plan];
    if (!target) continue;
    const prods = Array.isArray(plan.products) ? plan.products
      : [e.product || String(e.plan).split('_')[0]];
    if (!prods.some(p => entitlementGrants(e, p))) continue; // mensual vencido: sin oferta
    targets.add(target);
    if (!from) from = e.plan;
  }
  if (!targets.size) return null;
  const target = targets.size === 1 ? [...targets][0] : 'combo_2026';
  return { target, price: MONTHLY_UPGRADE_PRICE, usd: MONTHLY_UPGRADE_USD, from };
}

/* ============================================================
   PRECIO DE FUNDADOR — "Todos los modelos" para clientes antiguos
   (decisión del dueño, 9-sep-2026).

   Quien YA era cliente de los modelos previos (MLB / Liga MX / NFL)
   antes de que existiera esta oferta se lleva todo_mensual más barato,
   de por vida mientras no cancele:
     2 o 3 modelos previos → $549/mes
     exactamente 1        → $699/mes
     ninguno              → $899 de lista

   Los de DOS entran al mejor precio porque casi todos lo tienen por
   `combo_fundador`, que en su momento era el catálogo entero (todavía
   no existía NFL): compraron todo lo que había.

   Cuenta aunque el acceso ya se les haya vencido — son clientes
   antiguos igual, y son justo a quienes se quiere recuperar.

   El corte usa `granted_at` (alta original del acceso), NO `updated_at`:
   updated_at se refresca en cada renovación, así que con él un
   fundador perdería su precio al mes siguiente. Y el corte impide
   regalarlo: quien compre a partir de hoy no se vuelve fundador
   comprando un modelo suelto para luego "subir" barato.

   Si CANCELA lo pierde (decisión del dueño, 27-oct-2026): al volver paga
   la lista. `sinFundador` lo decide quien llama, con el registro de
   cancelaciones (lib/cancelaciones · perdioFundador). */
const FOUNDER_PLAN = 'todo_mensual';
const FOUNDER_PRODUCTS = ['mlb', 'mx', 'nfl'];   // los modelos previos
const FOUNDER_CUTOFF = '2026-09-09T00:00:00Z';   // clientes anteriores a la oferta
const FOUNDER_PRICES = { varios: { MXN: 549, USD: 29.99 }, uno: { MXN: 699, USD: 38.99 } };

function founderPriceFor(ents, opts) {
  if (opts && opts.sinFundador) return null;
  const corte = Date.parse(FOUNDER_CUTOFF);
  const previos = new Set();
  for (const e of ents || []) {
    if (!e || !e.active) continue;
    const alta = e.granted_at ? Date.parse(e.granted_at) : NaN;
    if (!Number.isFinite(alta) || alta >= corte) continue;   // compró después: no es fundador
    const prods = e.product ? [e.product]
      : (Array.isArray((PLANS[e.plan] || {}).products) ? PLANS[e.plan].products
         : [String(e.plan).split('_')[0]]);
    for (const p of prods) if (FOUNDER_PRODUCTS.includes(p)) previos.add(p);
  }
  if (!previos.size) return null;
  return {
    plan: FOUNDER_PLAN,
    precios: previos.size >= 2 ? FOUNDER_PRICES.varios : FOUNDER_PRICES.uno,
    models: [...previos],
    count: previos.size,
  };
}

/* ============================================================
   UPGRADE PARA QUIEN YA TIENE UN MODELO (16-sep-2026).

   Regla del dueño: al cliente con UNA mensualidad viva se le abaratan
   los dos planes grandes, para que dar el salto cueste poco:
     Tres modelos a elegir   $599 → $499
     Todos los modelos       $899 → $699

   Es permanente mientras no cancele, igual que el precio de fundador:
   si al segundo mes le saltara a $899 se sentiría a engaño y cancelaría.

   Condiciones: la mensualidad tiene que estar VIGENTE (no sirve una
   vencida — eso ya no es "tener un modelo") y cubrir EXACTAMENTE UN
   modelo. Quien ya trae los tres o todos no entra: no es un upgrade.
   ============================================================ */
const UPGRADE_UN_MODELO = { tres_mensual: { MXN: 499, USD: 27.99 }, cinco_mensual: { MXN: 599, USD: 34.99 }, todo_mensual: { MXN: 699, USD: 38.99 } };

/* Quien ya trae el plan de TRES paga $898 por subir a todos: los $599
   que ya paga más $299 (decisión del dueño, 16-sep). Es casi el precio
   de lista, así que aquí NO se vende como descuento — el mensaje va por
   el incremento ("por $299 más"), que es como él lo quiere contar. */
const UPGRADE_TRES = { todo_mensual: { MXN: 898, USD: 48.99 } };

function upgradeSuscriptor(ents) {
  let tres = null;
  for (const e of ents || []) {
    if (!e || !e.active) continue;
    const def = PLANS[e.plan];
    if (!def || !def.recurring) continue;                 // solo mensualidades
    if (def.choose) {                                      // "a elegir": tres o cinco
      /* solo el de TRES tiene precio de subida a todos; el de cinco paga
         la lista (son $200 más) y de tres a cinco se sube en su lugar
         con api/upgrade-cinco */
      if (e.plan === 'tres_mensual' && entitlementGrants(e, e.product)) tres = e.plan;
      continue;
    }
    const prods = Array.isArray(def.products) ? def.products
      : [e.product || String(e.plan).split('_')[0]];
    if (prods.length !== 1) continue;                      // exactamente UN modelo
    if (!entitlementGrants(e, prods[0])) continue;         // y que siga vigente
    return { tipo: 'un_modelo', from: e.plan, model: prods[0], precios: { ...UPGRADE_UN_MODELO } };
  }
  if (tres) return { tipo: 'tres_modelos', from: tres, precios: { ...UPGRADE_TRES } };
  return null;
}

/* Precio de ESTE plan para ESTE cliente: el mejor de los que le tocan
   (nunca el peor). Un fundador con dos modelos previos paga $549 por
   "todos"; ese precio le gana al $699 del upgrade, y así debe ser.

   ÚNICO lugar donde se decide: de aquí leen stripe-create,
   create-payment y my-access, para que lo que se pinta y lo que se
   cobra no puedan discrepar. Devuelve null si paga precio de lista.
   opts.sinFundador: canceló alguna vez → sin precio de fundador. */
function precioDe(planId, ents, moneda, opts) {
  const M = moneda === 'USD' ? 'USD' : MONEDA_DEFAULT;  // el sitio habla pesos por defecto
  const def = PLANS[planId];
  const lista = montoDe(planId, M);
  if (!def || lista == null) return null;
  const opciones = [];

  const f = founderPriceFor(ents, opts);
  if (f && f.plan === planId && f.precios[M] != null) {
    opciones.push({ price: f.precios[M], motivo: 'fundador', models: f.models, count: f.count });
  }
  const u = upgradeSuscriptor(ents);
  if (u && u.precios[planId] && u.precios[planId][M] != null) {
    opciones.push({ price: u.precios[planId][M], motivo: u.tipo, from: u.from, model: u.model,
      /* lo que ya paga hoy: el mensaje del upgrade se cuenta por el
         incremento, no por el descuento. */
      pagaHoy: montoDe(u.from, M) });
  }
  if (!opciones.length) return null;

  const mejor = opciones.reduce((a, b) => (b.price < a.price ? b : a));
  if (!(mejor.price < lista)) return null;                // no se "descuenta" hacia arriba
  const r2 = n => Math.round(n * 100) / 100;
  return { ...mejor, plan: planId, moneda: M, lista, ahorro: r2(lista - mejor.price),
    /* sube: cuánto MÁS pagaría al mes respecto a su plan de hoy. */
    sube: mejor.pagaHoy != null ? r2(mejor.price - mejor.pagaHoy) : null };
}

/* Pases completos de pago único: al otorgarlos, cualquier mensualidad
   que quede CUBIERTA por ellos se cancela (para no cobrar doble).
   las temporadas de Europa entran por lo mismo: quien las compra deja de pagar
   epl/laliga/bundesliga/europa mensual. NO dispara las ofertas legado
   (monthlyUpgradeFor solo apunta a MLB/MX/NFL y comboPermanentDiscount
   solo se consulta para combo_2026). */
const FULL_PASS_PLANS = ['mlb_temporada', 'mx_apertura', 'nfl_temporada', 'combo_2026', 'epl_temporada', 'laliga_temporada', 'bundesliga_temporada', 'ucl_temporada', 'nba_temporada', 'seriea_temporada', 'ligue1_temporada', 'uel_temporada', 'uecl_temporada', 'nhl_temporada'];

/* Productos del fútbol de Europa (uno por liga). Los combos europeos
   los listan en `products`; aquí viven para que my-access, el panel y
   los scripts no repitan la lista a mano. */
/* Lista interna de los modelos de fútbol europeo. NO es un paquete
   comercial (cada uno se vende por separado): la usan admin, my-access
   y todo_* para recorrer los productos. */
const EURO_PRODUCTS = ['epl', 'laliga', 'bundesliga', 'ucl'];

/* Modelos del 11-nov-2026 (publicados ese mismo día; ya están en
   ALL_MODELS y en todo_mensual). El nombre BETA_PRODUCTS es histórico:
   hoy solo sirve para recorrerlos. Nació como lista aparte A PROPÓSITO:
   EURO_PRODUCTS alimenta la expansión de `todo_*` y el plan de tres,
   y meterlos ahí se los daría a quien paga "todos" antes de que el
   dueño decida abrirlos. Aquí solo sirven para que admin, my-access y
   los scripts los recorran. Al publicar uno: quitar `upcoming` a sus
   planes y pasarlo a ALL_MODELS / todo_mensual.products. */
const BETA_PRODUCTS = ['seriea', 'ligue1', 'mls', 'uel', 'uecl', 'nhl'];

/* ============================================================
   PAQUETES (29-dic-2026, pedido del dueño): NFL + NBA.

   Un paquete NO es un plan: es una mensualidad que ya existe (`base`)
   más un pase que ya existe (`extra`) cobrado UNA sola vez en la primera
   factura. Hoy: $349 de NBA + $350 del resto de NFL = $699; después
   sigue solo la mensualidad de NBA ($349).

   Por eso no vive en PLANS: el cliente queda con dos accesos normales
   (nba_mensual que renueva y nfl_temporada que vence) y todo lo demás
   —renovaciones, cancelar, retener, cambiar de modelo— funciona igual
   que para cualquier suscriptor de NBA.

   Solo con tarjeta: Mercado Pago no permite un primer cobro distinto al
   de los meses siguientes.
   ============================================================ */
const PAQUETES = {
  nfl_nba: {
    id: 'nfl_nba',
    title: 'NFL + NBA',
    base: 'nba_mensual',      // lo que se cobra cada mes
    extra: 'nfl_temporada',   // lo que se suma una vez, en el primer cobro
    extra_price: 350,         // MXN: 349 + 350 = $699 hoy
    extra_usd: 20,            // USD: 19.99 + 20 = $39.99 hoy
    /* El precio que se tacha en rojo lo fijó el dueño (29-dic-2026). Sin
       estos dos, se tacha la suma de las piezas por separado. */
    anchor: 999,
    anchor_usd: 59.99,
    solo_tarjeta: true,
  },
};
const _dos = n => Math.round(n * 100) / 100;
/* El paquete, solo si sus dos piezas siguen a la venta. */
function paqueteDe(id) {
  const q = Object.prototype.hasOwnProperty.call(PAQUETES, id) ? PAQUETES[id] : null;
  if (!q) return null;
  const b = PLANS[q.base], x = PLANS[q.extra];
  if (!b || !x || b.retired || b.upcoming || x.retired || x.upcoming) return null;
  if (!b.recurring || x.recurring || !(b.price > 0) || !(q.extra_price > 0)) return null;
  return q;
}
/* Lo que se cobra de más en la primera factura, en una moneda. */
function extraDePaquete(q, moneda) {
  if (!q) return null;
  if (moneda === 'USD') return q.extra_usd != null && PLANS[q.base].usd != null ? q.extra_usd : null;
  return q.extra_price;
}
/* Como lo ve el sitio (api/plans-public): `price` es lo de HOY y `then`
   lo de cada mes después; `anchor` es lo que costarían por separado. */
function paquetePublico(id) {
  const q = paqueteDe(id);
  if (!q) return null;
  const b = PLANS[q.base], x = PLANS[q.extra];
  const usd = b.usd != null && q.extra_usd != null;
  return {
    id: q.id, title: q.title, currency: 'MXN',
    price: b.price + q.extra_price, then: b.price, anchor: q.anchor || (x.price + b.price),
    price_usd: usd ? _dos(b.usd + q.extra_usd) : null,
    then_usd: usd ? b.usd : null,
    anchor_usd: !usd ? null : q.anchor_usd || (x.usd != null ? _dos(x.usd + b.usd) : null),
    days: b.days || null,
    products: [...(x.products || []), ...(b.products || [])],
    choose: null, recurring: true,
    paquete: true, solo_tarjeta: !!q.solo_tarjeta, base: q.base, extra: q.extra,
  };
}
/* De la metadata de una sesión de pago: el pase que hay que otorgar
   además del plan, o null. Solo vale la combinación exacta del paquete. */
function extraDeMeta(meta) {
  const q = meta && meta.paquete && Object.prototype.hasOwnProperty.call(PAQUETES, meta.paquete) ? PAQUETES[meta.paquete] : null;
  return q && meta.plan === q.base && meta.extra === q.extra ? { paquete: q.id, extra: q.extra } : null;
}

module.exports = { PLANS, PAQUETES, paqueteDe, extraDePaquete, paquetePublico, extraDeMeta, USD, montoDe, MONEDA_PASARELA, MONEDA_DEFAULT, MONEDAS, normalizaMoneda, founderPriceFor, FOUNDER_PLAN, upgradeSuscriptor, precioDe, UPGRADE_UN_MODELO, UPGRADE_TRES, ALL_MODELS, isChoosePlan, chooseCount, validChoice, isSubscription, isUpcoming, planCoversProduct, entitlementGrants, entitlementExpiry, coverageBeats, productsAlreadyCovered, comboPermanentDiscount, monthlyUpgradeFor, FULL_PASS_PLANS, EURO_PRODUCTS, BETA_PRODUCTS };
