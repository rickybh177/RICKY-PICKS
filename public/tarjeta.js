/* ============================================================
   Tarjeta de partido (dic-2026), compartida por TODAS las ligas.

   Qué ve el cliente, en este orden:
     1. El pick grande del partido, con su porqué.
     2. PICK y MAYBE: una barra por pick (qué tan seguido pasa) y la
        raya de lo que se necesita para que convenga.
     3. Los SKIP cerrados en un renglón.
     4. Un botón que abre lo demás: picks de jugador (donde hay),
        contexto, análisis y la tabla con todos los números.

   Cada pick, sea de equipo o de jugador, se convierte al mismo formato
   para pintarse igual:

     { id, verdict, p, raya, title, hero, dir, team | player | tag }

   - p    = qué tan seguido pasa, según el modelo.
   - raya = lo que se necesita: la probabilidad que cobra la casa en
            su precio. Sin precio publicado no hay raya.
   El veredicto NUNCA se decide aquí cuando el servidor ya lo mandó:
   solo se dibuja. Donde el servidor no manda veredicto (mercados sin
   momio), se usan las MISMAS barras que la tabla de cada página.

   Español e inglés viven en este archivo: el idioma sale del
   <html lang>. Un cambio aquí cambia NFL, NBA, NHL, Liga MX y Europa
   en los dos idiomas. Los estilos están en /tarjeta.css.

   Uso desde una página:
     Tarjeta.setup({ sport, unit, plan, unlockHref, games, meta, full, props, auth })
     Tarjeta.reset()                    antes de pintar
     Tarjeta.legend()                   la explicación de la barra
     Tarjeta.card(g, i, { isFree })     partido abierto
     Tarjeta.locked(g, i)               partido con candado
     Tarjeta.moreHead(n, hayAbiertos)   título antes de los candados
     Tarjeta.prices()                   pone el precio del catálogo
     Tarjeta.preload()                  adelanta los picks de jugador (CFG.propsAll)
     Tarjeta.update(id, { verdicts, odds, badge })   momios del cliente
   ============================================================ */
(function (root) {
  'use strict';

  const EN = String(document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;

  const T = EN ? {
    loc: 'en-US',
    legend: 'If the bar <b>clears the line</b>, your book is overpaying.',
    best: 'Best of the game', closest: 'Closest call of the game', closed: 'locked at tip-off',
    noPickK: 'No pick in this game', noPickT: 'Your book is underpaying across the board. Let it go.',
    letPass: 'Let this one go', noPick: 'No pick',
    propBest: 'Best player pick', propClosest: 'Closest player pick', propMore: 'More player picks',
    propNote: 'No pick on the final score. The value is in the players.',
    over: 'Over', under: 'Under',
    u: { pts: 'points', goals: 'goals', corners: 'corners' },
    tag: { pts: 'PTS', goals: 'GLS', corners: 'CRN', draw: 'X' },
    inGame: u => u + ' in the game', inH1: u => u + ' in the 1st half', inQ1: u => u + ' in the 1st quarter', inP1: u => u + ' in the 1st period',
    of: (u, n) => n + ' ' + u,
    wins: n => n + ' to win', winsH1: n => n + ' to win the 1st half', winsQ1: n => n + ' to win the 1st quarter',
    wins60: n => n + ' to win in regulation', draw60: 'Tied after regulation',
    draw: 'Draw', orDraw: n => n + ' or draw', noDraw: 'No draw', dnb: n => n + ' to win (a draw refunds you)',
    btts: y => 'Both teams score: ' + (y ? 'yes' : 'no'),
    scores: n => n + ' to score', cleanSheet: n => n + ' keeps a clean sheet',
    htLead: n => n + ' leads at halftime', htDraw: 'Draw at halftime', htGoal: 'A goal before halftime',
    heroTotal: (o, l, u) => (o ? 'Over ' : 'Under ') + l + ' ' + u,
    heroPart: (part, o, l, u) => ({ h1: '1st half', q1: '1st quarter', p1: '1st period' })[part] + ': ' + (o ? 'over ' : 'under ') + l + ' ' + u,
    heroOf: (n, o, l, u) => n + ': ' + (o ? 'over ' : 'under ') + l + ' ' + u,
    house: 'Your book', line: 'Line', need: 'You need', model: 'Model', needL: 'what you need',
    passes: n => 'Hits ' + n + ' times out of 100.',
    paysMore: 'Your book is overpaying.', even: 'Priced about right. Your call.', noPrice: 'No price yet: compare it with your book.',
    also: 'Also worth it', worth: 'Worth it', maybeH: 'Priced about right. Your call',
    skipN: n => n + ' not worth it', noLineN: n => n + ' with no line yet',
    noLine: 'No line posted yet.', modelOnly: 'Model line only: compare it with your book.', expects: 'Model projects',
    all: 'See all picks', allProps: 'See player props', allNoProps: 'See the full analysis', less: 'See less', players: 'Player picks',
    loadingP: 'Loading player picks…', noConn: 'No connection.', propsErr: 'Couldn\'t run the player picks.',
    propsLock: 'This game\'s player picks come with your plan.', noPlayers: 'No players with enough history.',
    td: 'Scores a touchdown', yn: (l, no) => l + (no ? ': no' : ''), q: 'Questionable', newTeam: 'New team',
    lockT: 'This game\'s picks come with your plan',
    unlock: { week: 'Unlock the week', slate: 'Unlock the slate', round: 'Unlock the matchday' },
    price: p => (p.price_usd == null ? null : { largo: '$' + p.price_usd + '/mo', corto: '$' + p.price_usd + '/mo', solo: '$' + p.price_usd }),
    moreH: { week: 'More games this week', slate: 'More games', round: 'More matches this matchday' },
    moreP: (n, arriba) => (arriba ? 'Your free pick is up top. ' : '') + (n === 1 ? 'This one opens with your plan.' : 'These ' + n + ' open with your plan.'),
    freeFlag: (unit, played, pre) => 'Free pick of the ' + ({ week: pre ? 'preseason' : 'week', slate: 'day', round: 'matchday' })[unit] + (played ? ' · already played' : ''),
    playedT: {
      week: 'This week\'s free pick has already been played. The rest of the week\'s games are still live in the full model.',
      slate: 'Today\'s free pick has already been played. The rest of the games are still live in the full model.',
      round: 'This matchday\'s free pick has already been played. The rest of the matches are still live in the full model.',
    },
    barAria: (p, r) => 'Hits ' + p + ' times out of 100.' + (r == null ? '' : ' You need ' + r + '.'),
    winAria: parts => 'The model gives ' + parts.join(', '),
    without: (names, more) => 'without ' + names + (more ? ' and ' + more + ' more' : ''),
    goalie: (n, s) => 'goalie ' + n + ' (' + s + ')', form: { W: 'W', D: 'D', L: 'L' },
    yourOdds: 'With YOUR book\'s odds', moreMk: 'More markets for this game', analysis: 'What the model sees',
  } : {
    loc: 'es-MX',
    legend: 'Si la barra <b>rebasa la raya</b>, tu casa paga de más.',
    best: 'La mejor del partido', closest: 'La más cercana del partido', closed: 'se cerró al inicio',
    noPickK: 'Sin pick en este partido', noPickT: 'Tu casa paga de menos en todo. Déjalo pasar.',
    letPass: 'Este partido se deja pasar', noPick: 'Sin pick',
    propBest: 'El mejor pick de jugador', propClosest: 'El pick de jugador más cercano', propMore: 'Más picks de jugador',
    propNote: 'En el marcador no hay pick. Lo bueno está en los jugadores.',
    over: 'Más de', under: 'Menos de',
    u: { pts: 'puntos', goals: 'goles', corners: 'córneres' },
    tag: { pts: 'PTS', goals: 'GOL', corners: 'CÓR', draw: 'X' },
    inGame: u => u + ' en el partido', inH1: u => u + ' en la 1ª mitad', inQ1: u => u + ' en el 1er cuarto', inP1: u => u + ' en el 1er periodo',
    of: (u, n) => u + ' de ' + n,
    wins: n => 'Gana ' + n, winsH1: n => n + ' gana la 1ª mitad', winsQ1: n => n + ' gana el 1er cuarto',
    wins60: n => n + ' gana en 60 minutos', draw60: 'Empate en 60 minutos',
    draw: 'Empate', orDraw: n => n + ' o empate', noDraw: 'No hay empate', dnb: n => 'Gana ' + n + ' (si empatan, te devuelven)',
    btts: y => 'Ambos anotan: ' + (y ? 'sí' : 'no'),
    scores: n => 'Anota ' + n, cleanSheet: n => n + ' no recibe gol',
    htLead: n => n + ' gana al descanso', htDraw: 'Empate al descanso', htGoal: 'Gol antes del descanso',
    heroTotal: (o, l, u) => (o ? 'Más de ' : 'Menos de ') + l + ' ' + u,
    heroPart: (part, o, l, u) => ({ h1: '1ª mitad', q1: '1er cuarto', p1: '1er periodo' })[part] + ': ' + (o ? 'más de ' : 'menos de ') + l + ' ' + u,
    heroOf: (n, o, l, u) => n + ': ' + (o ? 'más de ' : 'menos de ') + l + ' ' + u,
    house: 'Tu casa', line: 'Línea', need: 'Necesitas', model: 'Modelo', needL: 'lo que necesitas',
    passes: n => 'Pasa ' + n + ' de cada 100.',
    paysMore: 'Tu casa paga de más.', even: 'Está parejo con lo que paga. Tú decides.', noPrice: 'Aún sin precio: compáralo con tu casa.',
    also: 'También valen la pena', worth: 'Valen la pena', maybeH: 'Está parejo. Tú decides',
    skipN: n => n + (n === 1 ? ' que no vale la pena' : ' que no valen la pena'), noLineN: n => n + ' sin línea todavía',
    noLine: 'Las casas aún no ponen línea.', modelOnly: 'Solo la línea del modelo: compárala con tu casa.', expects: 'El modelo espera',
    all: 'Ver todos los picks', allProps: 'Ver props de jugador', allNoProps: 'Ver todo el análisis', less: 'Ver menos', players: 'Picks de jugadores',
    loadingP: 'Cargando picks de jugadores…', noConn: 'Sin conexión.', propsErr: 'No se pudieron calcular los picks de jugadores.',
    propsLock: 'Los picks de jugadores de este partido están en tu plan.', noPlayers: 'Sin jugadores con historial suficiente.',
    td: 'Anota touchdown', yn: (l, no) => l + (no ? ': no' : ''), q: 'Questionable', newTeam: 'Nuevo equipo',
    lockT: 'Los picks de este partido están en tu plan',
    unlock: { week: 'Desbloquear la semana', slate: 'Desbloquear la cartelera', round: 'Desbloquear la jornada' },
    price: (p, d) => {
      if (d && d.moneda === 'USD' && p.price_usd != null) return { largo: '$' + p.price_usd + ' USD al mes', corto: '$' + p.price_usd + ' USD/mes', solo: '$' + p.price_usd + ' USD' };
      if (p.price == null) return null;
      const n = '$' + Number(p.price).toLocaleString('es-MX');
      return { largo: n + ' al mes', corto: n + '/mes', solo: n };
    },
    moreH: { week: 'Más partidos de la semana', slate: 'Más partidos', round: 'Más partidos de la jornada' },
    moreP: (n, arriba) => (arriba ? 'Tu pick gratis está arriba. ' : '') + (n === 1 ? 'Este se abre con tu plan.' : 'Estos ' + n + ' se abren con tu plan.'),
    freeFlag: (unit, played, pre) => 'Pick gratis ' + ({ week: pre ? 'de la pretemporada' : 'de la semana', slate: 'del día', round: 'de la jornada' })[unit] + (played ? ' · ya se jugó' : ''),
    playedT: {
      week: 'El pick gratis de esta semana ya se jugó. Los demás partidos de la semana siguen vivos en el modelo completo.',
      slate: 'El pick gratis de hoy ya se jugó. Los demás juegos siguen vivos en el modelo completo.',
      round: 'El pick gratis de esta jornada ya se jugó. Los demás partidos siguen vivos en el modelo completo.',
    },
    barAria: (p, r) => 'Pasa ' + p + ' de cada 100.' + (r == null ? '' : ' Necesitas ' + r + '.'),
    winAria: parts => 'El modelo le da ' + parts.join(', '),
    without: (names, more) => 'sin ' + names + (more ? ' y ' + more + ' más' : ''),
    goalie: (n, s) => 'portero ' + n + ' (' + s + ')', form: { W: 'G', D: 'E', L: 'P' },
    yourOdds: 'Con los momios de TU casa', moreMk: 'Más mercados del partido', analysis: 'Qué ve el modelo',
  };

  /* Etiqueta visible del veredicto. La LLAVE sigue siendo 'bet' (es el
     dato que manda el modelo); lo que lee el cliente es PICK. */
  const VCHIP = { bet: 'PICK', maybe: 'MAYBE', skip: 'SKIP' };
  const IMP110 = 110 / 210;
  const HEADSHOT = { nfl: 'nfl', nba: 'nba' };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = p => (p == null ? '—' : Math.round(p * 100) + '%');
  const imp = a => { const n = Number(a); if (a == null || !isFinite(n) || n === 0) return null; return n > 0 ? 100 / (n + 100) : -n / (-n + 100); };
  const sg = v => (v > 0 ? '+' : '') + v;
  const cl = v => Math.max(0, Math.min(100, v));
  const barV = (p, bet, maybe) => (p == null ? null : p >= bet ? 'bet' : p >= maybe ? 'maybe' : 'skip');
  const near = (x, a, b) => Math.abs(x - a) <= Math.abs(x - b);
  const has = (txt, name) => !!name && String(txt || '').indexOf(name) >= 0;

  let CFG = { sport: 'nfl', unit: 'week' };
  const CARDS = new Map(); // id del juego -> estado de su tarjeta

  const ICO = {
    up: 'M12 19V5M5 12l7-7 7 7', down: 'M12 5v14M5 12l7 7 7-7',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>',
  };
  function arrow(dir) {
    return '<svg role="img" aria-label="' + (dir === 'up' ? T.over : T.under) + '" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICO[dir] + '"></path></svg>';
  }

  /* ============================================================
     DE LOS DATOS DE CADA DEPORTE AL FORMATO COMÚN
     ============================================================ */
  const sv = (verdicts, k) => (verdicts || []).find(x => x.market === k) || null;
  /* A qué lado se refiere un veredicto del servidor: primero por el
     nombre en su etiqueta; si no se distingue, por su probabilidad. */
  function side2(v, pHome, g) {
    const h = has(v.label, g.home.name), a = has(v.label, g.away.name);
    if (h !== a) return h ? 'home' : 'away';
    return near(v.prob, pHome, 1 - pHome) ? 'home' : 'away';
  }
  /* En NBA y NHL un mercado SIN momio y sin inclinación no es un "no
     lo juegues": es solo la línea del modelo. Va en gris, no en rojo. */
  const soft = v => (v.verdict === 'skip' && v.edge == null ? 'lectura' : v.verdict);

  /* ---- NFL y NBA: hándicap, total, ganador, parciales ---- */
  function itemsPoints(g, ctx, R) {
    const m = g.markets;
    if (!m) return [];
    const U = T.u.pts, mo = m.market_odds || {};
    const vOf = R.soft ? soft : (v => v.verdict);
    const out = [];
    const push = o => { if (o.p != null && isFinite(o.p) && o.verdict) { if (o.verdict === 'lectura' && !o.note) o.note = T.modelOnly; out.push(o); } };

    const vsp = sv(ctx.verdicts, 'spread');
    if (vsp && m.spread && m.spread.home_cover != null && m.spread.line != null) {
      const home = side2(vsp, m.spread.home_cover, g) === 'home', hay = mo.spread != null;
      const team = home ? g.home : g.away, line = home ? m.spread.line : -m.spread.line;
      const fair = m.spread.fair_line == null ? null : (home ? m.spread.fair_line : -m.spread.fair_line);
      push({ id: 'spread', server: true, verdict: vOf(vsp), team, p: vsp.prob,
        raya: hay ? (imp(home ? mo.spread_home : mo.spread_away) || IMP110) : null,
        title: team.name + ' ' + sg(line), hero: team.name + ' ' + sg(line),
        scale: fair == null ? null : { house: line, model: fair, hl: hay ? T.house : T.line, fmt: sg, min: R.spreadMin } });
    }
    const vto = sv(ctx.verdicts, 'total');
    if (vto && m.total && m.total.over != null) {
      const over = near(vto.prob, m.total.over, 1 - m.total.over), hay = mo.total != null;
      push({ id: 'total', server: true, verdict: vOf(vto), dir: over ? 'up' : 'down', tag: T.tag.pts, p: vto.prob,
        raya: hay ? (imp(over ? mo.total_over : mo.total_under) || IMP110) : null,
        title: m.total.line + ' ' + T.inGame(U), hero: T.heroTotal(over, m.total.line, U),
        scale: { house: m.total.line, model: m.total.model_total, hl: hay ? T.house : T.line, min: R.totalMin } });
    }
    const vml = sv(ctx.verdicts, 'moneyline');
    if (vml && m.moneyline && m.moneyline.home != null) {
      const home = side2(vml, m.moneyline.home, g) === 'home';
      const team = home ? g.home : g.away, r = imp(home ? mo.ml_home : mo.ml_away);
      push({ id: 'ml', server: true, verdict: vOf(vml), team, p: vml.prob, raya: r, title: T.wins(team.name), hero: T.wins(team.name),
        scale: r == null ? null : { house: Math.round(r * 100), model: Math.round(vml.prob * 100), hl: T.need, fmt: v => v + '%', min: 30 } });
    }
    const fh = m.first_half, vh1 = sv(ctx.verdicts, 'h1_total');
    if (vh1 && fh && fh.over != null) {
      const over = near(vh1.prob, fh.over, 1 - fh.over);
      push({ id: 'h1', server: true, verdict: vOf(vh1), dir: over ? 'up' : 'down', tag: T.tag.pts, p: vh1.prob, raya: null,
        title: fh.total_line + ' ' + T.inH1(U), hero: T.heroPart('h1', over, fh.total_line, U),
        scale: { house: fh.total_line, model: fh.model_total, hl: T.line, min: R.halfMin } });
    }
    /* Sin momio publicado: probabilidad del modelo contra una barra
       (las mismas barras de la tabla "Todos los mercados"). */
    ['home', 'away'].forEach(k => {
      const tt = m.team_totals && m.team_totals[k];
      if (!tt || tt.over == null) return;
      const over = tt.over >= 0.5, p = over ? tt.over : 1 - tt.over;
      push({ id: 'tt_' + k, verdict: barV(p, R.tt[0], R.tt[1]), team: g[k], dir: over ? 'up' : 'down', p, raya: null,
        title: tt.line + ' ' + T.of(U, g[k].name), hero: T.heroOf(g[k].name, over, tt.line, U),
        scale: { house: tt.line, model: tt.mean, hl: T.line, min: R.halfMin } });
    });
    if (fh && fh.home_win != null) {
      const home = fh.home_win >= 0.5, p = home ? fh.home_win : 1 - fh.home_win, team = home ? g.home : g.away;
      push({ id: 'h1w', verdict: barV(p, R.h1w[0], R.h1w[1]), team, p, raya: null, title: T.winsH1(team.name), hero: T.winsH1(team.name) });
    }
    const fq = m.first_quarter;
    if (R.q1 && fq) {
      if (fq.home_win != null) {
        const home = fq.home_win >= 0.5, p = home ? fq.home_win : 1 - fq.home_win, team = home ? g.home : g.away;
        push({ id: 'q1w', verdict: barV(p, R.q1[0], R.q1[1]), team, p, raya: null, title: T.winsQ1(team.name), hero: T.winsQ1(team.name) });
      }
      if (fq.over != null && fq.total_line != null) {
        const over = fq.over >= 0.5, p = over ? fq.over : 1 - fq.over;
        push({ id: 'q1t', verdict: barV(p, R.q1t[0], R.q1t[1]), dir: over ? 'up' : 'down', tag: T.tag.pts, p, raya: null,
          title: fq.total_line + ' ' + T.inQ1(U), hero: T.heroPart('q1', over, fq.total_line, U) });
      }
    }
    return out;
  }

  /* ---- NHL: ganador, línea de gol, total, 60 minutos ---- */
  function itemsHockey(g, ctx) {
    const m = g.markets;
    if (!m) return [];
    const U = T.u.goals, mo = m.market_odds || {};
    const out = [];
    const push = o => { if (o.p != null && isFinite(o.p) && o.verdict) { if (o.verdict === 'lectura' && !o.note) o.note = T.modelOnly; out.push(o); } };

    const vml = sv(ctx.verdicts, 'moneyline');
    if (vml && m.moneyline && m.moneyline.home != null) {
      const home = side2(vml, m.moneyline.home, g) === 'home';
      const team = home ? g.home : g.away, r = imp(home ? mo.ml_home : mo.ml_away);
      push({ id: 'ml', server: true, verdict: soft(vml), team, p: vml.prob, raya: r, title: T.wins(team.name), hero: T.wins(team.name),
        scale: r == null ? null : { house: Math.round(r * 100), model: Math.round(vml.prob * 100), hl: T.need, fmt: v => v + '%', min: 30 } });
    }
    const vpl = sv(ctx.verdicts, 'puck_line'), pl = m.puck_line;
    if (vpl && pl && pl.home_plus != null && pl.home_minus != null) {
      /* cuatro lados posibles; el servidor ya eligió uno */
      const L = pl.line || 1.5;
      const opts = [
        { k: 'home', line: -L, p: pl.home_minus }, { k: 'home', line: L, p: pl.home_plus },
        { k: 'away', line: -L, p: 1 - pl.home_plus }, { k: 'away', line: L, p: 1 - pl.home_minus },
      ];
      const lab = String(vpl.label || '').replace('−', '-');
      let o = opts.find(x => has(lab, g[x.k].name + ' ' + sg(x.line)));
      if (!o) o = opts.slice().sort((a, b) => Math.abs(a.p - vpl.prob) - Math.abs(b.p - vpl.prob))[0];
      const team = g[o.k];
      let r = null;
      if (mo.pl != null) {
        if (o.k === 'home' && o.line === mo.pl) r = imp(mo.pl_home);
        if (o.k === 'away' && o.line === -mo.pl) r = imp(mo.pl_away);
      }
      push({ id: 'pl', server: true, verdict: soft(vpl), team, p: vpl.prob, raya: r, title: team.name + ' ' + sg(o.line), hero: team.name + ' ' + sg(o.line) });
    }
    const vto = sv(ctx.verdicts, 'total');
    if (vto && m.total && m.total.over != null) {
      const over = near(vto.prob, m.total.over, 1 - m.total.over), hay = mo.total != null && mo.total === m.total.line;
      push({ id: 'total', server: true, verdict: soft(vto), dir: over ? 'up' : 'down', tag: T.tag.goals, p: vto.prob,
        raya: hay ? imp(over ? mo.total_over : mo.total_under) : null,
        title: m.total.line + ' ' + T.inGame(U), hero: T.heroTotal(over, m.total.line, U),
        scale: { house: m.total.line, model: +Number(m.total.model_total).toFixed(1), hl: hay ? T.house : T.line, min: 1.5 } });
    }
    const v60 = sv(ctx.verdicts, 'reg60'), rg = m.regulation;
    if (v60 && rg) {
      const lab = String(v60.label || '').toLowerCase();
      let k = has(v60.label, g.home.name) ? 'home' : has(v60.label, g.away.name) ? 'away' : (lab.indexOf('empate') >= 0 || lab.indexOf('tie') >= 0 || lab.indexOf('draw') >= 0) ? 'draw' : null;
      if (!k) k = ['home', 'draw', 'away'].sort((a, b) => Math.abs(rg[a] - v60.prob) - Math.abs(rg[b] - v60.prob))[0];
      const r = imp(k === 'home' ? mo.reg_home : k === 'away' ? mo.reg_away : mo.reg_draw);
      const title = k === 'draw' ? T.draw60 : T.wins60(g[k].name);
      push({ id: 'reg60', server: true, verdict: soft(v60), team: k === 'draw' ? null : g[k], tag: T.tag.draw, p: v60.prob, raya: r, title, hero: title,
        scale: r == null ? null : { house: Math.round(r * 100), model: Math.round(v60.prob * 100), hl: T.need, fmt: v => v + '%', min: 30 } });
    }
    /* sin momio del consenso: MAYBE solo si el modelo se inclina claro;
       si no, es la línea del modelo (gris) */
    const lean = (p, bar) => (p >= bar ? 'maybe' : 'lectura');
    ['home', 'away'].forEach(k => {
      const tt = m.team_totals && m.team_totals[k];
      if (!tt || tt.over == null) return;
      const over = tt.over >= 0.5, p = over ? tt.over : 1 - tt.over;
      push({ id: 'tt_' + k, verdict: lean(p, 0.6), team: g[k], dir: over ? 'up' : 'down', p, raya: null,
        title: tt.line + ' ' + T.of(U, g[k].name), hero: T.heroOf(g[k].name, over, tt.line, U) });
    });
    const fp = m.first_period;
    if (fp && fp.over != null && fp.total_line != null) {
      const over = fp.over >= 0.5, p = over ? fp.over : 1 - fp.over;
      push({ id: 'p1t', verdict: lean(p, 0.58), dir: over ? 'up' : 'down', tag: T.tag.goals, p, raya: null,
        title: fp.total_line + ' ' + T.inP1(U), hero: T.heroPart('p1', over, fp.total_line, U) });
    }
    return out;
  }

  /* ---- futbol (Liga MX y Europa): 1X2, doble oportunidad, goles,
     ambos anotan. `ctx.odds` son los momios del cliente si los metió. */
  function itemsSoccer(g, ctx) {
    const m = g.markets;
    if (!m) return [];
    const U = T.u.goals, mo = ctx.odds || m.market_odds || {};
    const H = g.home, A = g.away, ml = m.moneyline || {};
    const out = [];
    const push = o => { if (o.p != null && isFinite(o.p) && o.verdict) out.push(o); };
    const needScale = (r, p) => (r == null ? null : { house: Math.round(r * 100), model: Math.round(p * 100), hl: T.need, fmt: v => v + '%', min: 30 });

    const v1 = sv(ctx.verdicts, '1x2');
    if (v1 && ml.home != null) {
      const h = has(v1.label, H.name), a = has(v1.label, A.name);
      let k = h && !a ? 'home' : a && !h ? 'away' : !h && !a ? 'draw' : null;
      if (!k) k = ['home', 'draw', 'away'].sort((x, y) => Math.abs(ml[x] - v1.prob) - Math.abs(ml[y] - v1.prob))[0];
      const r = imp(k === 'home' ? mo.ml_home : k === 'away' ? mo.ml_away : mo.ml_draw);
      const title = k === 'draw' ? T.draw : T.wins(g[k].name);
      push({ id: '1x2', server: true, verdict: v1.verdict, team: k === 'draw' ? null : g[k], tag: T.tag.draw, p: v1.prob, raya: r, title, hero: title, scale: needScale(r, v1.prob) });
    }
    const dc = m.double_chance || {}, vdc = sv(ctx.verdicts, 'double_chance');
    let dcKey = null;
    if (vdc) {
      const mm = /\b(1X|X2|12)\b/.exec((vdc.label || '') + ' ' + (vdc.line_txt || ''));
      dcKey = mm ? mm[1] : (has(vdc.label, H.name) ? '1X' : has(vdc.label, A.name) ? 'X2' : '12');
    }
    const dcItem = (key, p, verdict, server) => push({
      id: 'dc_' + key, server, verdict, team: key === '1X' ? H : key === 'X2' ? A : null, tag: T.tag.draw, p, raya: null,
      title: key === '1X' ? T.orDraw(H.name) : key === 'X2' ? T.orDraw(A.name) : T.noDraw,
      hero: key === '1X' ? T.orDraw(H.name) : key === 'X2' ? T.orDraw(A.name) : T.noDraw,
    });
    if (vdc) dcItem(dcKey, vdc.prob, vdc.verdict, true);

    const vt = sv(ctx.verdicts, 'total');
    let totLine = null;
    if (vt) {
      const mm = /^\s*([OU])\s+([\d.]+)/.exec(vt.line_txt || '');
      let over, line;
      if (mm) { over = mm[1] === 'O'; line = Number(mm[2]); }
      else {
        const best = (m.totals || []).map(t => [{ o: true, l: t.line, p: t.over }, { o: false, l: t.line, p: 1 - t.over }])
          .reduce((x, y) => x.concat(y), []).sort((x, y) => Math.abs(x.p - vt.prob) - Math.abs(y.p - vt.prob))[0];
        if (best) { over = best.o; line = best.l; }
      }
      if (line != null) {
        totLine = line;
        const hay = mo.total_line != null && Number(mo.total_line) === line;
        const r = hay ? imp(over ? mo.total_over : mo.total_under) : null;
        push({ id: 'total', server: true, verdict: vt.verdict, dir: over ? 'up' : 'down', tag: T.tag.goals, p: vt.prob, raya: r,
          title: line + ' ' + U, hero: T.heroTotal(over, line, U),
          scale: m.model_total == null ? null : { house: line, model: m.model_total, hl: r != null ? T.house : T.line, min: 1.5 } });
      }
    }
    const bt = m.btts || {}, vb = sv(ctx.verdicts, 'btts');
    if (vb && bt.yes != null) {
      const lab = String(vb.label || '').toUpperCase();
      const yes = bt.yes === bt.no ? !(/: ?NO\b/.test(lab)) : near(vb.prob, bt.yes, bt.no);
      const r = imp(yes ? mo.btts_yes : mo.btts_no);
      push({ id: 'btts', server: true, verdict: vb.verdict, tag: T.tag.goals, p: vb.prob, raya: r, title: T.btts(yes), hero: T.btts(yes), scale: needScale(r, vb.prob) });
    }

    /* Lo demás no trae veredicto del servidor: probabilidad del modelo
       contra las mismas barras de la tabla "Todos los mercados". */
    ['1X', 'X2', '12'].forEach(key => {
      if (key === dcKey) return;
      const p = key === '1X' ? dc.home_draw : key === 'X2' ? dc.away_draw : dc.home_away;
      if (p != null) dcItem(key, p, barV(p, 0.76, 0.70), false);
    });
    if (m.dnb && m.dnb.home != null) {
      const home = m.dnb.home >= 0.5, p = home ? m.dnb.home : 1 - m.dnb.home, team = home ? H : A;
      push({ id: 'dnb', verdict: barV(p, 0.62, 0.56), team, p, raya: null, title: T.dnb(team.name), hero: T.dnb(team.name) });
    }
    const ah = m.asian_handicap;
    if (ah && ah.line != null && ah.home_cover != null) {
      const home = ah.home_cover >= 0.5, p = home ? ah.home_cover : 1 - ah.home_cover, team = home ? H : A, line = home ? ah.line : -ah.line;
      push({ id: 'ah', verdict: barV(p, 0.58, 0.54), team, p, raya: null, title: team.name + ' ' + sg(line), hero: team.name + ' ' + sg(line) });
    }
    (m.totals || []).forEach(t => {
      if (t.line === totLine || t.over == null) return;
      push({ id: 'tot_' + t.line, verdict: barV(t.over, 1.01, 0.575), dir: 'up', tag: T.tag.goals, p: t.over, raya: null,
        title: t.line + ' ' + U, hero: T.heroTotal(true, t.line, U) });
    });
    ['home', 'away'].forEach(k => {
      const tt = m.team_totals && m.team_totals[k];
      if (tt && tt.over_05 != null) push({ id: 'sc_' + k, verdict: barV(tt.over_05, 0.82, 0.75), team: g[k], p: tt.over_05, raya: null, title: T.scores(g[k].name), hero: T.scores(g[k].name) });
      const cs = m.clean_sheet && m.clean_sheet[k];
      if (cs != null) push({ id: 'cs_' + k, verdict: barV(cs, 0.58, 0.52), team: g[k], p: cs, raya: null, title: T.cleanSheet(g[k].name), hero: T.cleanSheet(g[k].name) });
    });
    const fh = m.first_half;
    if (fh) {
      if (fh.home != null && fh.draw != null && fh.away != null) {
        const k = ['home', 'draw', 'away'].sort((x, y) => fh[y] - fh[x])[0];
        const title = k === 'draw' ? T.htDraw : T.htLead(g[k].name);
        push({ id: 'ht', verdict: barV(fh[k], 0.55, 0.48), team: k === 'draw' ? null : g[k], tag: T.tag.draw, p: fh[k], raya: null, title, hero: title });
      }
      if (fh.over_05 != null) push({ id: 'ht05', verdict: barV(fh.over_05, 0.80, 0.72), tag: T.tag.goals, p: fh.over_05, raya: null, title: T.htGoal, hero: T.htGoal });
      if (fh.over_15 != null) push({ id: 'ht15', verdict: barV(fh.over_15, 0.60, 0.55), dir: 'up', tag: T.tag.goals, p: fh.over_15, raya: null,
        title: '1.5 ' + T.inH1(U), hero: T.heroPart('h1', true, 1.5, U) });
    }
    const co = m.corners;
    if (co && co.over != null && co.line != null) {
      const over = co.over >= 0.5, p = over ? co.over : 1 - co.over;
      push({ id: 'corners', verdict: barV(p, 0.60, 0.55), dir: over ? 'up' : 'down', tag: T.tag.corners, p, raya: null,
        title: co.line + ' ' + T.u.corners, hero: T.heroTotal(over, co.line, T.u.corners) });
    }
    return out;
  }

  const SPORTS = {
    nfl: { items: (g, c) => itemsPoints(g, c, { tt: [0.60, 0.55], h1w: [0.62, 0.56], spreadMin: 8, totalMin: 8, halfMin: 6 }) },
    nba: { items: (g, c) => itemsPoints(g, c, { soft: true, tt: [1.01, 0.58], h1w: [1.01, 0.62], q1: [1.01, 0.60], q1t: [1.01, 0.56], spreadMin: 8, totalMin: 12, halfMin: 8 }), serverPick: true, propHero: true },
    nhl: { items: itemsHockey, serverPick: true },
    /* futbol trae muchos mercados secundarios sin momio: arriba van solo
       los cuatro que el modelo juzga de lleno; los demás, al abrir */
    soccer: { items: itemsSoccer, homeFirst: true, draw: true, extraInFull: true, fullNames: true },
  };

  /* ---- los picks de jugador (lo que devuelven /api/nfl-props y nba-props) ---- */
  const lowerFirst = s => (/^[A-ZÁÉÍÓÚ][a-záéíóúñ]/.test(s || '') ? s.charAt(0).toLowerCase() + s.slice(1) : (s || ''));
  function playerItems(d) {
    const out = [];
    (d.players || []).forEach(pl => (pl.markets || []).forEach(mk => {
      const it = { id: 'p' + pl.id + '_' + mk.key, player: pl, verdict: mk.verdict || 'lectura',
        p: mk.p != null ? mk.p : null, raya: mk.line && mk.line.price != null ? imp(mk.line.price) : null };
      const puntos = mk.line && mk.line.point != null;
      if (mk.key === 'anytime_td') it.title = T.td;
      else if (puntos) { it.dir = mk.side === 'under' ? 'down' : 'up'; it.title = mk.line.point + ' ' + lowerFirst(mk.label); }
      else it.title = T.yn(mk.label || '', mk.side === 'no');
      if (!mk.line) it.note = (mk.model && mk.model.mu != null ? T.expects + ' ' + mk.model.mu + '. ' : '') + T.noLine;
      out.push(it);
    }));
    return out;
  }

  /* Orden: primero lo que más rebasa su raya; sin raya, lo más probable. */
  const exc = it => (it.raya != null && it.p != null ? it.p - it.raya : null);
  function sortItems(a) {
    return a.slice().sort((x, y) => {
      const ex = exc(x), ey = exc(y);
      if ((ex != null) !== (ey != null)) return ex != null ? -1 : 1;
      return ex != null ? ey - ex : (y.p || 0) - (x.p || 0);
    });
  }
  /* El pick grande. NBA y NHL ya lo traen elegido del servidor
     (main_pick): se respeta, y si el servidor dice que no hay pick, no
     se inventa uno. En NFL y futbol se elige aquí: primero entre los
     mercados con veredicto del servidor, luego entre los demás. */
  function pickHero(g, items) {
    if (SPORTS[CFG.sport].serverPick) {
      if (!g.main_pick) return null;
      const id = { moneyline: 'ml', spread: 'spread', total: 'total', h1_total: 'h1', puck_line: 'pl', reg60: 'reg60' }[g.main_pick.market];
      return items.find(i => i.id === id) || null;
    }
    for (const v of ['bet', 'maybe']) {
      for (const srv of [true, false]) {
        const c = sortItems(items.filter(i => i.verdict === v && !!i.server === srv));
        if (c.length) return c[0];
      }
    }
    return null;
  }

  /* ============================================================
     DIBUJO
     ============================================================ */
  function barHTML(it, st) {
    if (it.p == null) return '';
    const p = cl(it.p * 100), r = it.raya != null ? cl(it.raya * 100) : null;
    const aria = ' role="img" aria-label="' + esc(T.barAria(Math.round(p), r == null ? null : Math.round(r))) + '"';
    if (r == null) return '<div class="pb"' + aria + '><i class="f2" style="flex:' + p.toFixed(1) + '"></i><i style="flex:' + (100 - p).toFixed(1) + '"></i></div>';
    let lab = '';
    if (st && !st.done) {
      st.done = true;
      lab = r <= 55 ? '<div class="pb-l" style="margin-left:calc(' + r.toFixed(1) + '% - 3px)">' + T.needL + '</div>'
        : '<div class="pb-l r" style="width:' + r.toFixed(1) + '%">' + T.needL + '</div>';
    }
    const segs = p >= r
      ? '<i class="f1" style="flex:' + r.toFixed(1) + '"></i><i class="tk"></i><i class="f2" style="flex:' + (p - r).toFixed(1) + '"></i><i style="flex:' + (100 - p).toFixed(1) + '"></i>'
      : '<i class="f1" style="flex:' + p.toFixed(1) + '"></i><i class="gp" style="flex:' + (r - p).toFixed(1) + '"></i><i class="tk"></i><i style="flex:' + (100 - r).toFixed(1) + '"></i>';
    return lab + '<div class="pb"' + aria + '>' + segs + '</div>';
  }
  function rowHTML(it, st) {
    return '<div class="pk ' + esc(it.verdict) + '">' +
      '<div class="pk-t"><span class="pk-n">' + (it.dir ? arrow(it.dir) : '') + '<span>' + esc(it.title) + '</span></span>' +
      (it.p != null ? '<span class="pk-p">' + Math.round(it.p * 100) + '%</span>' : '') + '</div>' +
      barHTML(it, st) + (it.note ? '<small class="pk-note">' + esc(it.note) + '</small>' : '') + '</div>';
  }
  function avatar(it) {
    if (it.player) {
      const ini = String(it.player.name || '').split(/\s+/).filter(Boolean).map(w => w.charAt(0)).filter(c => /[A-Za-zÁÉÍÓÚÑ]/.test(c));
      const txt = ((ini[0] || '') + (ini.length > 1 ? ini[ini.length - 1] : '')).toUpperCase();
      const liga = HEADSHOT[CFG.sport];
      return '<span class="pg-av" aria-hidden="true">' + esc(txt) +
        (liga && /^\d+$/.test(String(it.player.id)) ? '<img src="https://a.espncdn.com/i/headshots/' + liga + '/players/full/' + it.player.id + '.png" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
    }
    if (it.team && it.team.logo) return '<img class="pg-av" src="' + esc(it.team.logo) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
    return '<span class="pg-av pts" aria-hidden="true">' + esc(it.tag || '') + '</span>';
  }
  /* Lista de un veredicto, agrupada por jugador. */
  function listHTML(items, st) {
    const groups = [], by = new Map();
    sortItems(items).forEach(it => {
      const k = it.player ? 'p' + it.player.id : it.id;
      let gp = by.get(k);
      if (!gp) { gp = { it, rows: [] }; by.set(k, gp); groups.push(gp); }
      gp.rows.push(it);
    });
    return groups.map(gp => {
      const rows = gp.rows.map(it => rowHTML(it, st)).join('');
      const pl = gp.it.player;
      const estado = pl && (pl.status || (pl.questionable ? T.q : ''));
      const lab = pl ? '<span class="pg-l">' + esc(pl.name) + ' <small>' + esc(pl.pos || '') + (pl.pos && pl.team ? ' · ' : '') + esc(pl.team || '') + '</small>' +
        (estado ? '<span class="badge wx">' + esc(estado) + '</span>' : '') +
        (pl.team_changed ? '<span class="badge neutral">' + T.newTeam + '</span>' : '') + '</span>' : '';
      return '<div class="pg">' + avatar(gp.it) + '<div class="pg-b">' + lab + rows + '</div></div>';
    }).join('');
  }
  const CHEV = c => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>';
  /* PICK / MAYBE / SKIP de una lista de picks, cada uno con su barra.
     Lo que solo trae la línea del modelo va aparte, en gris. */
  function sectionsHTML(items, betTitle) {
    const of = v => items.filter(x => x.verdict === v);
    const mark = { done: false }; // "lo que necesitas" solo sobre la primera raya
    const bets = of('bet'), maybes = of('maybe'), skips = of('skip'), lect = of('lectura');
    let h = '';
    if (bets.length) h += '<div class="sec"><div class="sec-h bet"><span class="chip bet">' + VCHIP.bet + '</span>' + betTitle + '</div>' + listHTML(bets, mark) + '</div>';
    if (maybes.length) h += '<div class="sec"><div class="sec-h maybe"><span class="chip maybe">' + VCHIP.maybe + '</span>' + T.maybeH + '</div>' + listHTML(maybes, mark) + '</div>';
    if (skips.length) h += '<details class="skips"><summary><span class="chip skip">' + VCHIP.skip + '</span><span>' + T.skipN(skips.length) + '</span>' + CHEV('#b91c1c') + '</summary>' +
      '<div class="skips-b">' + listHTML(skips, mark) + '</div></details>';
    if (lect.length) h += '<details class="skips neu"><summary><span>' + T.noLineN(lect.length) + '</span>' + CHEV('#64748b') + '</summary>' +
      '<div class="skips-b">' + listHTML(lect, mark) + '</div></details>';
    return h;
  }

  /* El dibujo del pick grande: dónde puso la raya la casa y dónde cae
     el modelo, en la misma regla. */
  function scaleHTML(sc) {
    if (!sc || sc.house == null || sc.model == null || !isFinite(sc.house) || !isFinite(sc.model)) return '';
    const fmt = sc.fmt || (v => String(v));
    const d = sc.model - sc.house, R = Math.max(sc.min || 8, Math.abs(d) * 2);
    const ph = 50 - (d / 2) / R * 50, pm = 50 + (d / 2) / R * 50;
    const lo = Math.min(ph, pm), hi = Math.max(ph, pm);
    const lab = (pos, txt, c) => pos <= 60
      ? '<div class="sc-l ' + c + '" style="margin-left:' + pos.toFixed(1) + '%">' + esc(txt) + '</div>'
      : '<div class="sc-l r ' + c + '" style="width:' + pos.toFixed(1) + '%">' + esc(txt) + '</div>';
    const th = sc.hl + ' ' + fmt(sc.house), tm = T.model + ' ' + fmt(sc.model);
    return '<div class="sc" role="img" aria-label="' + esc(th + '. ' + tm + '.') + '">' + lab(ph, th, 'h') +
      '<div class="sc-t"><i style="flex:' + lo.toFixed(1) + '"></i><i class="on" style="flex:' + Math.max(hi - lo, 1).toFixed(1) + '"></i><i style="flex:' + (100 - hi).toFixed(1) + '"></i></div>' +
      lab(pm, tm, 'm') + '</div>';
  }
  function heroHTML(g, it) {
    const srv = SPORTS[CFG.sport].serverPick, started = g.state !== 'pre';
    if (!it) {
      /* NBA / NHL: el servidor explica por qué no hay pick */
      if (srv && g.conclusion) return '<div class="hero none"><div class="hero-h"><span class="hero-k">' + (started ? T.noPick : T.letPass) + '</span></div><p class="why">' + esc(g.conclusion) + '</p></div>';
      return '<div class="hero none"><div class="hero-h"><span class="hero-k">' + T.noPickK + '</span></div><p class="why">' + T.noPickT + '</p></div>';
    }
    const v = it.verdict === 'maybe' ? 'maybe' : 'bet';
    const why = srv && g.conclusion ? g.conclusion
      : T.passes(Math.round(it.p * 100)) + ' ' + (it.raya == null ? T.noPrice : v === 'bet' ? T.paysMore : T.even);
    return '<div class="hero ' + v + '">' +
      '<div class="hero-h"><span class="chip ' + v + '">' + VCHIP[v] + '</span><span class="hero-k">' + (v === 'bet' ? T.best : T.closest) + (srv && started ? ' · ' + T.closed : '') + '</span></div>' +
      '<h2>' + esc(it.hero) + '</h2>' + scaleHTML(it.scale) + '<span class="why">' + esc(why) + '</span></div>';
  }

  /* PARTIDO SIN PICK DE EQUIPO → PICK DE JUGADOR (NBA, 31-dic-2026).
     El dueño no quiere tarjetas que solo digan "se deja pasar": si el
     modelo no encuentra nada en el marcador, el pick grande es el mejor
     de jugador (el que más rebasa su raya), y debajo van otros dos de
     jugadores distintos. Solo antes de empezar y solo con línea real:
     si no hay ninguno en verde ni en amarillo, se queda el recuadro
     gris de siempre. Los props llegan con la carga adelantada. */
  function propPicks(st) {
    if (!SPORTS[CFG.sport].propHero || !st.props || st.g.state !== 'pre') return null;
    const items = playerItems(st.props).filter(i => i.p != null && i.raya != null);
    for (const v of ['bet', 'maybe']) {
      const c = sortItems(items.filter(i => i.verdict === v));
      if (!c.length) continue;
      const more = [], vistos = new Set([String(c[0].player.id)]);
      if (v === 'bet') c.slice(1).forEach(x => { const k = String(x.player.id); if (more.length < 2 && !vistos.has(k)) { vistos.add(k); more.push(x); } });
      return { hero: c[0], more };
    }
    return null;
  }
  function propHeroHTML(pp) {
    const it = pp.hero, v = it.verdict === 'maybe' ? 'maybe' : 'bet', pl = it.player;
    const titulo = (it.dir ? (it.dir === 'down' ? T.under : T.over) + ' ' : '') + it.title;
    const h = '<div class="hero ' + v + '">' +
      '<div class="hero-h"><span class="chip ' + v + '">' + VCHIP[v] + '</span><span class="hero-k">' + (v === 'bet' ? T.propBest : T.propClosest) + '</span></div>' +
      '<div class="hero-pl">' + avatar(it) + '<span class="pg-l">' + esc(pl.name) + ' <small>' + esc(pl.pos || '') + (pl.pos && pl.team ? ' · ' : '') + esc(pl.team || '') + '</small></span></div>' +
      '<h2>' + esc(titulo) + '</h2>' +
      '<div class="hero-b">' + barHTML(it, { done: false }) + '</div>' +
      '<span class="why">' + T.passes(Math.round(it.p * 100)) + ' ' + (v === 'bet' ? T.paysMore : T.even) + '</span>' +
      '<span class="hero-n">' + T.propNote + '</span></div>';
    return h + (pp.more.length
      ? '<div class="sec"><div class="sec-h bet"><span class="chip bet">' + VCHIP.bet + '</span>' + T.propMore + '</div>' + listHTML(pp.more, { done: false }) + '</div>' : '');
  }

  /* Equipos en un renglón. Abierto: el % de ganar del modelo y su barra.
     Bloqueado: solo el récord (el % es parte de lo que se paga). Con el
     juego empezado, el marcador va en lugar del %. En futbol el local
     va a la izquierda y el empate en medio de la barra. */
  function teamsHTML(g, locked) {
    const S = SPORTS[CFG.sport];
    const ml = !locked && g.markets && g.markets.moneyline;
    const fin = g.state !== 'pre' && g.score;
    const order = S.homeFirst ? ['home', 'away'] : ['away', 'home'];
    const long = String(g.home.name || '').length + String(g.away.name || '').length > 18 && g.home.abbr && g.away.abbr;
    const rec = t => (t.record && !/^0(-0)+$/.test(t.record) ? '<span class="tm-r">' + esc(t.record) + '</span>' : '');
    const side = (k, right) => {
      const t = g[k];
      const num = fin && g.score[k] != null ? '<b class="tm-n">' + esc(g.score[k]) + '</b>'
        : ml && ml[k] != null ? '<b class="tm-n">' + pct(ml[k]) + '</b>' : rec(t);
      const logo = '<img src="' + esc(t.logo) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
      const nm = '<span class="tm-nm"><span class="fu">' + esc(t.name) + '</span>' + (long && !S.fullNames ? '<span class="ab" aria-hidden="true">' + esc(t.abbr) + '</span>' : '') + '</span>';
      return '<div class="tm' + (right ? ' r' : '') + (long ? (S.fullNames ? ' sm' : ' long') : '') + '">' + (right ? num + nm + logo : logo + nm + num) + '</div>';
    };
    let bar = '', mid = '';
    if (ml && ml.away != null && ml.home != null) {
      const seg = (p, c) => '<i' + (c ? ' class="' + c + '"' : '') + ' style="flex:' + Math.max(p, 0.01).toFixed(3) + '"></i>';
      const draw = S.draw && ml.draw != null;
      const aria = [g[order[0]].name + ' ' + pct(ml[order[0]])].concat(draw ? [T.draw + ' ' + pct(ml.draw)] : [], [g[order[1]].name + ' ' + pct(ml[order[1]])]);
      bar = '<div class="tm-bar" role="img" aria-label="' + esc(T.winAria(aria)) + '">' + seg(ml[order[0]]) + (draw ? seg(ml.draw, 'd') : '') + seg(ml[order[1]], 'h') + '</div>';
      if (draw) mid = '<div class="tm-x">' + T.draw + ' ' + pct(ml.draw) + '</div>';
    }
    return '<div class="tmw"><div class="tms">' + side(order[0]) + side(order[1], true) + '</div>' + bar + mid + '</div>';
  }

  /* Contexto del partido, dentro de "ver todo": sede, bajas, porteros,
     descanso y forma reciente. Antes iba pegado al nombre del equipo. */
  function contextHTML(g) {
    const S = SPORTS[CFG.sport];
    const order = S.homeFirst ? ['home', 'away'] : ['away', 'home'];
    let h = g.venue ? '<div class="ctx-v">' + esc(g.venue) + '</div>' : '';
    order.forEach(k => {
      const parts = [], t = g[k];
      const abs = g.absences && g.absences[k];
      if (abs && abs.length) parts.push(esc(T.without(abs.slice(0, 3).map(p => p.name).join(', '), abs.length > 3 ? abs.length - 3 : 0)));
      const gk = g.goalies && g.goalies[k];
      if (gk && gk.name) parts.push(esc(T.goalie(gk.name, gk.status || 'probable')));
      if (g.rest && g.rest[k]) parts.push(esc(g.rest[k]));
      if (t.form) parts.push('<span class="form">' + String(t.form).slice(0, 5).split('').map(c => { const x = c === 'W' ? 'W' : c === 'D' ? 'D' : 'L'; return '<i class="' + x + '">' + T.form[x] + '</i>'; }).join('') + '</span>');
      if (parts.length) h += '<div class="ctx-r"><b>' + esc(t.name) + '</b> ' + parts.join(' · ') + '</div>';
    });
    return h ? '<div class="ctx">' + h + '</div>' : '';
  }

  /* ---- la zona de picks del partido: el grande y los demás ---- */
  function itemsOf(st) {
    const o = st.over || {}, S = SPORTS[CFG.sport];
    const all = S.items(st.g, { verdicts: o.verdicts || st.g.verdicts, odds: o.odds || null });
    return S.extraInFull ? { main: all.filter(i => i.server), extra: all.filter(i => !i.server) } : { main: all, extra: [] };
  }
  function zoneHTML(st) {
    const items = itemsOf(st).main;
    if (!items.length) return '';
    const hero = pickHero(st.g, items);
    const pp = hero ? null : propPicks(st); // sin pick de equipo: el de jugador
    return (st.over && st.over.badge ? '<span class="ubadge">' + T.yourOdds + '</span>' : '') +
      (pp ? propHeroHTML(pp) : heroHTML(st.g, hero)) + sectionsHTML(items.filter(x => x !== hero), hero && hero.verdict !== 'maybe' ? T.also : T.worth);
  }
  /* Mercados secundarios (futbol): al abrir, en su propio bloque. */
  function extraHTML(st) {
    const items = itemsOf(st).extra;
    return items.length ? '<div class="pl-zone"><div class="pl-h">' + T.moreMk + '</div>' + sectionsHTML(items, T.worth) + '</div>' : '';
  }
  /* Los picks de jugador: van DEBAJO del botón, en su propio bloque. */
  function playersHTML(st, ya) {
    if (st.loading && !(ya && st.props)) return '<div class="state-s">' + T.loadingP + '</div>';
    if (st.err) return '<div class="state-s">' + esc(st.err) + '</div>';
    if (!st.props) return '';
    return '<div class="pl-h">' + T.players + '</div>' + sectionsHTML(playerItems(st.props), T.worth);
  }
  const cardEl = id => document.getElementById('g-' + id);
  /* Llegaron los props de un partido sin pick de equipo: el recuadro gris
     se cambia por el pick de jugador. */
  function redrawZone(id) {
    const st = CARDS.get(id), card = cardEl(id), zone = card && card.querySelector('.pk-zone');
    if (!st || !zone || !SPORTS[CFG.sport].propHero || zone.querySelector('.hero.bet, .hero.maybe')) return;
    if (propPicks(st)) zone.innerHTML = zoneHTML(st);
  }
  function redrawPlayers(id, ya) {
    const st = CARDS.get(id), card = cardEl(id), zone = card && card.querySelector('.pl-zone[data-jug]');
    if (st && zone) zone.innerHTML = playersHTML(st, ya);
  }

  function unlockLink() {
    return '<a href="' + esc(CFG.unlockHref || '#') + '">' + T.unlock[CFG.unit] + '<span data-precio="largo"></span></a>';
  }

  /* El botón que abre la tarjeta dice lo que trae (30-dic-2026): con
     picks de jugador, "Ver props de jugador", igual que en NFL; con
     mercados secundarios, "Ver todos los picks"; si no, el análisis. */
  function openLabel(k) { return k === 'j' ? T.allProps : k ? T.all : T.allNoProps; }

  function card(g, i, opts) {
    opts = opts || {};
    const id = String(g.id);
    const st = { g, open: false, props: null, loading: false, err: null, noProps: false, over: null };
    CARDS.set(id, st);
    const zone = zoneHTML(st), extra = extraHTML(st);
    const propsUrl = CFG.props ? CFG.props(g) : null, more = propsUrl || extra;
    const played = opts.isFree && g.state === 'post';
    /* el pick gratis ya se jugó: decirlo de frente y mandar al modelo completo */
    const playedNote = played ? '<div class="played"><div>' + T.playedT[CFG.unit] + '</div>' + unlockLink() + '</div>' : '';
    const analysis = g.analysis ? '<div class="analysis-box"><div class="a-lbl">' + T.analysis + '</div>' + esc(g.analysis) + '</div>' : '';
    const full = contextHTML(g) + analysis + (CFG.full ? CFG.full(g) : '');
    return '<div class="card" id="g-' + esc(id) + '" style="--i:' + (i || 0) + '">' +
      (opts.isFree && opts.flag !== false ? '<span class="freeflag">' + T.freeFlag(CFG.unit, g.state === 'post', !!opts.pre) + '</span>' : '') +
      (CFG.meta ? CFG.meta(g) : '') + teamsHTML(g) +
      '<div class="pk-zone">' + zone + '</div>' + playedNote +
      (zone ? '<button type="button" class="allbtn" data-game="' + esc(id) + '" data-props="' + (propsUrl ? 'j' : more ? '1' : '') + '" aria-expanded="false">' + openLabel(propsUrl ? 'j' : more ? '1' : '') + '</button>' +
        '<div class="full" hidden>' + extra + '<div class="pl-zone" data-jug></div>' + full +
        '<button type="button" class="lessbtn" data-game="' + esc(id) + '">' + T.less + '</button></div>' : full) +
    '</div>';
  }

  /* Tarjeta censurada: se ve el partido y la hora, nunca los picks. Lo
     que hay detrás del candado es relleno fijo, no datos del juego. */
  const FAKE = (function () {
    const fila = (a, b, c1, c2) =>
      '<div><div class="fr" style="margin-bottom:6px"><b style="width:' + a + '%;height:14px;background:#14181e"></b><b style="width:34px;height:14px;background:' + c2 + '"></b></div>' +
      '<div class="pb"><i style="flex:' + b + ';background:' + c1 + '"></i><i style="flex:14;background:' + c2 + '"></i><i style="flex:' + (86 - b) + '"></i></div></div>';
    return '<div class="fh"><div class="fr" style="justify-content:flex-start"><b style="width:52px;height:22px;border-radius:999px;background:#15803d"></b><b style="width:130px;height:11px;background:#15803d"></b></div>' +
      '<b style="width:84%;height:26px;background:#0b1e3f"></b>' +
      '<div class="sc-t"><i style="flex:43"></i><i class="on" style="flex:14"></i><i style="flex:43"></i></div></div>' +
      fila(62, 52, '#86efac', '#15803d') + fila(48, 44, '#86efac', '#15803d') + fila(34, 50, '#a9c8ff', '#1d4ed8');
  })();
  function locked(g, i) {
    return '<div class="card locked" style="--i:' + (i || 0) + '">' +
      (CFG.meta ? CFG.meta(g) : '') + teamsHTML(g, true) +
      '<div class="lz"><div class="lz-b" aria-hidden="true">' + FAKE + '</div>' +
        '<div class="lz-c">' +
          '<span class="lz-k" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + ICO.lock + '</svg></span>' +
          '<div class="lz-t">' + T.lockT + '</div>' + unlockLink() +
        '</div>' +
      '</div>' +
    '</div>';
  }

  const legend = () => '<div class="legend"><div class="pb" aria-hidden="true"><i class="f1" style="flex:50"></i><i class="tk"></i><i class="f2" style="flex:30"></i><i style="flex:20"></i></div><span>' + T.legend + '</span></div>';
  const moreHead = (n, anyOpen) => '<div class="more-h"><h2>' + T.moreH[CFG.unit] + '</h2><p>' + T.moreP(n, anyOpen) + '</p></div>';

  /* El precio nunca va escrito a mano: sale del catálogo público. Si el
     catálogo no responde o el plan no está a la venta, el botón queda
     sin precio. */
  let _catalogo = null;
  function prices() {
    if (!CFG.plan) return;
    if (!_catalogo) _catalogo = fetch('/api/plans-public').then(r => (r.ok ? r.json() : null)).catch(() => null);
    const plan = CFG.plan;
    _catalogo.then(d => {
      const p = d && d.plans && d.plans[plan];
      const px = p ? T.price(p, d) : null;
      if (!px) return;
      document.querySelectorAll('[data-precio]').forEach(e => {
        const k = e.dataset.precio;   // 'solo' = nada más el número (la barra de abajo de NBA)
        e.textContent = k === 'largo' ? '\u00a0· ' + px.largo : '\u00a0' + (px[k] || px.corto);
      });
    });
  }

  /* ---- picks de jugador: bajo demanda (cuestan momios), por juego ----
     Se piden cuando el cliente toca "Ver todos los picks" y salen en su
     propio bloque DEBAJO del botón. Los picks del partido se quedan
     arriba, sin moverse. */
  async function fetchProps(st, url) {
    const headers = CFG.auth ? await CFG.auth() : {};
    let res;
    try { res = await fetch(url, { headers }); }
    catch (e) { st.err = T.noConn; return; }
    if (res.status === 403) { st.err = T.propsLock; st.noProps = true; return; }
    if (!res.ok) { st.err = T.propsErr; return; }
    const d = await res.json();
    if (!d.players || !d.players.length) { st.err = d.note || T.noPlayers; st.noProps = true; return; }
    st.props = d;
  }
  /* CARGA ADELANTADA (31-dic-2026): en cuanto la página pinta la
     cartelera pide de un jalón los picks de jugador de los partidos
     abiertos (CFG.propsAll arma la dirección) y los guarda en cada
     tarjeta. Así, al tocar el botón ya están y salen de inmediato. El
     servidor solo manda los que no cuestan momios nuevos; los que
     falten se piden al tocar, como siempre. */
  async function preload() {
    if (!CFG.props || !CFG.propsAll) return;
    const ids = [];
    CARDS.forEach((st, id) => { if (!st.props && !st.noProps && CFG.props(st.g)) ids.push(id); });
    if (!ids.length) return;
    let d;
    try {
      const headers = CFG.auth ? await CFG.auth() : {};
      const res = await fetch(CFG.propsAll(ids), { headers });
      if (!res.ok) return;
      d = await res.json();
    } catch (e) { return; }
    const pre = (d && d.previo) || {};
    Object.keys(pre).forEach(id => {
      const st = CARDS.get(id), v = pre[id];
      if (!st || st.props || !v || !v.players || !v.players.length) return;
      st.props = v;
      redrawZone(id);
      /* lo abrió mientras llegaba: se pinta ya, sin esperar su propio pedido */
      if (st.open) { st.err = null; redrawPlayers(id, true); }
    });
  }
  async function toggle(id) {
    const st = CARDS.get(id), el = cardEl(id);
    if (!st || !el) return;
    st.open = !st.open;
    const full = el.querySelector('.full'), btn = el.querySelector('.allbtn');
    if (full) full.hidden = !st.open;
    if (btn) { btn.textContent = st.open ? T.less : openLabel(btn.dataset.props); btn.setAttribute('aria-expanded', String(st.open)); }
    const url = st.open && !st.props && !st.loading && !st.noProps && CFG.props ? CFG.props(st.g) : null;
    if (url) {
      st.loading = true; st.err = null; redrawPlayers(id);
      await fetchProps(st, url);
      st.loading = false;
      if (CARDS.get(id) === st) { redrawPlayers(id); redrawZone(id); } // la página pudo repintarse mientras llegaba
    } else if (st.open && st.props) redrawPlayers(id, true); // ya estaban (carga adelantada): se pintan al abrir
  }
  function onClick(e) {
    const b = e.target.closest && e.target.closest('.allbtn, .lessbtn');
    if (!b) return;
    toggle(b.dataset.game);
    /* "Ver menos" está al final de la lista: al cerrar, regresar a los
       picks del partido en vez de dejar al cliente perdido más abajo. */
    if (b.classList.contains('lessbtn')) {
      const el = cardEl(b.dataset.game), top = el && el.querySelector('.allbtn');
      if (top) top.scrollIntoView({ block: 'center' });
    }
  }

  /* Momios del cliente (futbol): se repintan SOLO los picks del
     partido con los veredictos y precios que él metió. Sin argumentos,
     regresa a los del modelo. */
  function update(id, over) {
    const st = CARDS.get(String(id)), el = cardEl(id), zone = el && el.querySelector('.pk-zone');
    if (!st || !zone) return;
    st.over = over || null;
    zone.innerHTML = zoneHTML(st);
  }

  function setup(cfg) {
    const prev = CFG.games;
    CFG = Object.assign({ sport: 'nfl', unit: 'week' }, cfg);
    if (CFG.games && CFG.games !== prev) CFG.games.addEventListener('click', onClick);
  }

  root.Tarjeta = { setup, reset: () => CARDS.clear(), legend, card, locked, moreHead, prices, preload, update, T, VCHIP };
})(window);
