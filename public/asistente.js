/* ============================================================
   La IA de Dattip en la página (31-dic-2026). Servidor: /api/asistente.

   Un botón flotante que abre un chat. Solo aparece si el servidor
   dice que este visitante es cliente con al menos un modelo y que la
   IA está encendida; si no, la página queda igual que siempre.

   Un solo archivo para las dos lenguas: en /en/ habla inglés.
   En local, ?ia=nba,nfl simula a un cliente con solo esas ligas.
   ============================================================ */
(function () {
  var EN = location.pathname.indexOf('/en/') === 0;
  var RUTA = EN ? location.pathname.slice(3) : location.pathname;
  var LIGA_PAGINA = { '/nfl.html': 'nfl', '/mx.html': 'mx', '/nba.html': 'nba', '/nhl.html': 'nhl' };
  var NOMBRE = EN
    ? { nfl: 'NFL', nba: 'NBA', mx: 'Liga MX', ucl: 'Champions League', laliga: 'LaLiga', epl: 'Premier League', nhl: 'NHL', mls: 'MLS', bundesliga: 'Bundesleague', seriea: 'Serie A', ligue1: 'Ligue 1', uel: 'Europa League', uecl: 'Conference League' }
    : { nfl: 'NFL', nba: 'NBA', mx: 'Liga MX', ucl: 'Champions', laliga: 'LaLiga', epl: 'Premier', nhl: 'NHL', mls: 'MLS', bundesliga: 'Bundesliga', seriea: 'Serie A', ligue1: 'Ligue 1', uel: 'Europa League', uecl: 'Conference' };
  var T = EN ? {
    boton: 'Ask the AI', titulo: 'Dattip AI', sub: 'Reads the picks on your models',
    hola: 'Not sure what to bet? Ask me. I read what the model marked and help you choose.',
    ideas: ['What should I bet today?', 'Build me a 3-pick parlay', 'Which pick hits most often?', 'What does MAYBE mean?'],
    pon: 'Ask about today\u2019s picks', manda: 'Send', cierra: 'Close', nuevo: 'New chat',
    nota: 'It reads what the model marks. No pick is a sure thing.',
    quedan: function (n) { return n + (n === 1 ? ' question left today' : ' questions left today'); },
    ver: function (l) { return 'See the ' + l + ' model'; },
    tope: function (n) { return 'You reached today\u2019s limit (' + n + ' questions). It resets tomorrow.'; },
    saturado: 'The AI is busy. Try again in a moment.', falla: 'I couldn\u2019t answer. Try again.'
  } : {
    boton: 'Preg\u00fantale a la IA', titulo: 'Dattip IA', sub: 'Lee los picks de tus modelos',
    hola: '\u00bfNo sabes qu\u00e9 meter? Preg\u00fantame. Leo lo que marc\u00f3 el modelo y te ayudo a escoger.',
    ideas: ['\u00bfQu\u00e9 meto hoy?', '\u00c1rmame un parlay de 3', '\u00bfCu\u00e1l pick pasa m\u00e1s?', '\u00bfQu\u00e9 significa MAYBE?'],
    pon: 'Pregunta por los picks de hoy', manda: 'Enviar', cierra: 'Cerrar', nuevo: 'Chat nuevo',
    nota: 'Lee lo que marca el modelo. Ning\u00fan pick es seguro.',
    quedan: function (n) { return 'Te ' + (n === 1 ? 'queda 1 pregunta' : 'quedan ' + n + ' preguntas') + ' hoy'; },
    ver: function (l) { return 'Ver el modelo de ' + l; },
    tope: function (n) { return 'Llegaste al tope de hoy (' + n + ' preguntas). Ma\u00f1ana se renueva.'; },
    saturado: 'La IA est\u00e1 ocupada. Intenta en un momento.', falla: 'No pude contestar. Intenta otra vez.'
  };

  var simula = new URLSearchParams(location.search).get('ia');
  var API = '/api/asistente' + (simula ? '?as=' + encodeURIComponent(simula) : '');
  var GUARDA = 'dattip_ia';
  var token = null, tope = 30, quedan = null, ocupado = false, abierto = false;
  var chat = [];   // [{ role, content }]
  var $boton, $panel, $lista, $texto, $manda, $pie;

  function liga() {
    if (LIGA_PAGINA[RUTA]) return LIGA_PAGINA[RUTA];
    if (RUTA === '/europa.html') return new URLSearchParams(location.search).get('liga') || 'epl';
    return null;
  }
  function cabeceras() {
    var h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return h;
  }

  /* ---------- el texto de la IA, a HTML seguro ---------- */
  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pinta(txt) {
    var html = [], parrafo = [];
    var suelta = function () { if (parrafo.length) { html.push('<p>' + parrafo.join('<br>') + '</p>'); parrafo = []; } };
    txt.split('\n').forEach(function (cruda) {
      var l = cruda.trim();
      var m = l.match(/^\[\[modelo:([a-z0-9]+)\]\]$/);
      if (m) {
        suelta();
        if (NOMBRE[m[1]]) html.push('<a class="ia-cta" href="' + (EN ? '/en' : '') + '/producto.html?m=' + m[1] + '">' + esc(T.ver(NOMBRE[m[1]])) + '<span aria-hidden="true">\u203a</span></a>');
        return;
      }
      if (!l) { suelta(); return; }
      var e = esc(l.replace(/\[\[[^\]]*\]?\]?$/, '')).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      if (/^[\u2022\-]\s+/.test(l)) { suelta(); html.push('<div class="ia-pick">' + e.replace(/^[\u2022\-]\s+/, '') + '</div>'); }
      else parrafo.push(e);
    });
    suelta();
    return html.join('');
  }

  /* ---------- la ventana ---------- */
  var CSS = '' +
    '.ia-boton{position:fixed;right:16px;bottom:16px;z-index:60;display:inline-flex;align-items:center;gap:9px;padding:12px 17px 12px 14px;border:0;border-radius:999px;background:#0b1e3f;color:#fff;font:600 .9rem/1 "Inter Tight",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer;box-shadow:0 10px 28px rgba(11,30,63,.28),0 2px 6px rgba(11,30,63,.18);transition:transform .15s ease,bottom .2s ease}' +
    '.ia-boton:hover{transform:translateY(-1px)}.ia-boton:focus-visible,.ia-x:focus-visible,.ia-idea:focus-visible,.ia-manda:focus-visible{outline:2px solid #2f7bff;outline-offset:2px}' +
    '.ia-bola{flex:none;width:15px;height:15px;border-radius:50%;background:linear-gradient(90deg,#2f7bff 50%,#fff 50%)}' +
    '.ia-boton.oculto{display:none}' +
    '.ia-panel{position:fixed;right:16px;bottom:16px;z-index:70;width:392px;max-width:calc(100vw - 32px);height:min(620px,calc(100dvh - 32px));display:none;flex-direction:column;background:#fff;border:1px solid #e7ebf1;border-radius:20px;box-shadow:0 24px 64px rgba(11,30,63,.22),0 4px 14px rgba(11,30,63,.1);overflow:hidden;font-family:"Inter Tight",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14181e}' +
    '.ia-panel.abierto{display:flex}' +
    '.ia-top{display:flex;align-items:center;gap:10px;padding:14px 12px 13px 16px;border-bottom:1px solid #e7ebf1}' +
    '.ia-top .ia-bola{width:22px;height:22px;background:linear-gradient(90deg,#2f7bff 50%,#0b1e3f 50%)}' +
    '.ia-nom{flex:1;min-width:0}.ia-nom b{display:block;font-size:.98rem;line-height:1.2;color:#0b1e3f}.ia-nom span{display:block;font-size:.76rem;color:#667084;line-height:1.3}' +
    '.ia-x{flex:none;height:34px;min-width:34px;padding:0 9px;border:0;border-radius:10px;background:transparent;color:#667084;font:500 .78rem "Inter Tight",sans-serif;cursor:pointer}.ia-x:hover{background:#f5f7fa;color:#0b1e3f}.ia-x.eq{font-size:1.25rem;line-height:1}' +
    '.ia-lista{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}' +
    '.ia-m{max-width:88%;padding:10px 13px;border-radius:16px;font-size:.92rem;line-height:1.45;overflow-wrap:anywhere}' +
    '.ia-m.yo{align-self:flex-end;background:#2f7bff;color:#fff;border-bottom-right-radius:5px;white-space:pre-wrap}' +
    '.ia-m.ia{align-self:flex-start;background:#f5f7fa;border-bottom-left-radius:5px;max-width:94%}' +
    '.ia-m.ia p{margin:0 0 8px}.ia-m.ia p:last-child{margin-bottom:0}.ia-m.ia b{color:#0b1e3f}' +
    '.ia-pick{margin:0 0 7px;padding:8px 11px;background:#ecfdf3;border:1px solid #bbf7d0;border-radius:11px;font-size:.88rem;line-height:1.4}.ia-pick b{color:#14532d}.ia-pick:last-child{margin-bottom:0}' +
    '.ia-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0 0;padding:11px 14px;border-radius:12px;background:#0b1e3f;color:#fff;font-weight:600;font-size:.88rem;text-decoration:none}.ia-cta:hover{background:#12306a}.ia-cta span{font-size:1.2rem;line-height:1}' +
    '.ia-m.err{align-self:flex-start;background:#fff4f4;border:1px solid #fecaca;color:#991b1b;font-size:.86rem}' +
    '.ia-hola{font-size:.95rem;line-height:1.45;color:#14181e;margin:4px 2px 6px}' +
    '.ia-ideas{display:flex;flex-direction:column;gap:8px}' +
    '.ia-idea{text-align:left;padding:11px 14px;border:1px solid #d8dfe9;border-radius:13px;background:#fff;color:#0b1e3f;font:500 .9rem "Inter Tight",sans-serif;cursor:pointer}.ia-idea:hover{border-color:#2f7bff;background:rgba(47,123,255,.06)}' +
    '.ia-pts{display:inline-flex;gap:4px;padding:3px 0}.ia-pts i{width:6px;height:6px;border-radius:50%;background:#8a93a3;animation:iaPts 1s infinite ease-in-out}.ia-pts i:nth-child(2){animation-delay:.15s}.ia-pts i:nth-child(3){animation-delay:.3s}' +
    '@keyframes iaPts{0%,80%,100%{opacity:.25}40%{opacity:1}}' +
    '.ia-caja{display:flex;align-items:flex-end;gap:8px;padding:10px 12px 8px;border-top:1px solid #e7ebf1}' +
    '.ia-texto{flex:1;min-width:0;resize:none;max-height:96px;padding:10px 13px;border:1px solid #d8dfe9;border-radius:14px;background:#fff;color:#14181e;font:400 16px/1.35 "Inter Tight",-apple-system,sans-serif;outline:none}.ia-texto:focus{border-color:#2f7bff;box-shadow:0 0 0 3px rgba(47,123,255,.14)}' +
    '.ia-manda{flex:none;width:42px;height:42px;border:0;border-radius:50%;background:#2f7bff;color:#fff;cursor:pointer;display:grid;place-items:center}.ia-manda:disabled{background:#c9d3e3;cursor:default}' +
    '.ia-pie{padding:0 14px 10px;font-size:.7rem;color:#8a93a3;text-align:center;line-height:1.35}' +
    '@media (max-width:600px){.ia-panel{right:0;left:0;bottom:0;width:auto;max-width:none;height:min(86dvh,680px);border-radius:20px 20px 0 0;border-width:1px 0 0}.ia-boton{right:12px}}' +
    '@media (prefers-reduced-motion:reduce){.ia-boton{transition:none}.ia-pts i{animation:none;opacity:.6}}';

  function arma() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

    $boton = document.createElement('button');
    $boton.type = 'button'; $boton.className = 'ia-boton';
    $boton.innerHTML = '<i class="ia-bola"></i>' + esc(T.boton);
    $boton.addEventListener('click', abre);

    $panel = document.createElement('div');
    $panel.className = 'ia-panel'; $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', T.titulo);
    $panel.innerHTML =
      '<div class="ia-top"><i class="ia-bola"></i><div class="ia-nom"><b>' + esc(T.titulo) + '</b><span>' + esc(T.sub) + '</span></div>' +
      '<button type="button" class="ia-x" data-ia="nuevo">' + esc(T.nuevo) + '</button>' +
      '<button type="button" class="ia-x eq" data-ia="cierra" aria-label="' + esc(T.cierra) + '">\u00d7</button></div>' +
      '<div class="ia-lista" aria-live="polite"></div>' +
      '<form class="ia-caja"><textarea class="ia-texto" rows="1" maxlength="600" placeholder="' + esc(T.pon) + '" aria-label="' + esc(T.pon) + '"></textarea>' +
      '<button type="submit" class="ia-manda" aria-label="' + esc(T.manda) + '"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>' +
      '<div class="ia-pie"></div>';
    document.body.appendChild($boton); document.body.appendChild($panel);

    $lista = $panel.querySelector('.ia-lista'); $texto = $panel.querySelector('.ia-texto');
    $manda = $panel.querySelector('.ia-manda'); $pie = $panel.querySelector('.ia-pie');
    $panel.querySelector('[data-ia="cierra"]').addEventListener('click', cierra);
    $panel.querySelector('[data-ia="nuevo"]').addEventListener('click', function () { if (ocupado) return; chat = []; guarda(); dibuja(); $texto.focus(); });
    $panel.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); envia($texto.value); });
    $texto.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); envia($texto.value); } });
    $texto.addEventListener('input', function () { $texto.style.height = 'auto'; $texto.style.height = Math.min(96, $texto.scrollHeight) + 'px'; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && abierto) cierra(); });
    $lista.addEventListener('click', function (e) { var b = e.target.closest('.ia-idea'); if (b) envia(b.textContent); });

    acomoda(); window.addEventListener('resize', acomoda); window.addEventListener('scroll', acomoda, { passive: true });
    setTimeout(acomoda, 1500); setTimeout(acomoda, 4000);
    try { var barra = document.getElementById('plansBanner'); if (barra && window.ResizeObserver) new ResizeObserver(acomoda).observe(barra); } catch (e) {}
    dibuja();
  }

  /* La barra de planes se pega abajo de la pantalla: el botón va encima. */
  function acomoda() {
    var b = document.getElementById('plansBanner'), sube = 0;
    if (b && b.offsetParent !== null) {
      var r = b.getBoundingClientRect();
      if (r.height > 0 && r.top < innerHeight && r.bottom > innerHeight - 4) sube = innerHeight - r.top;
    }
    $boton.style.bottom = (16 + Math.max(0, sube)) + 'px';
  }

  function abre() { abierto = true; $panel.classList.add('abierto'); $boton.classList.add('oculto'); baja(); if (innerWidth > 600) $texto.focus(); }
  function cierra() { abierto = false; $panel.classList.remove('abierto'); $boton.classList.remove('oculto'); $boton.focus(); }
  function baja() { $lista.scrollTop = $lista.scrollHeight; }
  function guarda() { try { sessionStorage.setItem(GUARDA, JSON.stringify(chat.slice(-12))); } catch (e) {} }

  function burbuja(clase, html) { var d = document.createElement('div'); d.className = 'ia-m ' + clase; d.innerHTML = html; $lista.appendChild(d); return d; }
  function pie() { $pie.textContent = quedan != null && quedan <= 5 ? T.quedan(quedan) + '. ' + T.nota : T.nota; }
  function dibuja() {
    $lista.innerHTML = '';
    if (!chat.length) {
      var h = document.createElement('div'); h.className = 'ia-hola'; h.textContent = T.hola; $lista.appendChild(h);
      var w = document.createElement('div'); w.className = 'ia-ideas';
      T.ideas.forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.className = 'ia-idea'; b.textContent = t; w.appendChild(b); });
      $lista.appendChild(w);
    }
    chat.forEach(function (m) { if (m.role === 'user') burbuja('yo', esc(m.content)); else burbuja('ia', pinta(m.content)); });
    pie(); baja();
  }

  async function envia(crudo) {
    var q = String(crudo || '').trim();
    if (!q || ocupado) return;
    ocupado = true; $manda.disabled = true; $texto.value = ''; $texto.style.height = 'auto';
    if (!chat.length) $lista.innerHTML = '';
    chat.push({ role: 'user', content: q }); guarda();
    burbuja('yo', esc(q));
    var $r = burbuja('ia', '<span class="ia-pts"><i></i><i></i><i></i></span>'); baja();
    var texto = '', falla = null;
    try {
      var tz; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
      await sesion();
      var res = await fetch(API, { method: 'POST', headers: cabeceras(), body: JSON.stringify({ mensajes: chat.slice(-12), liga: liga(), lang: EN ? 'en' : 'es', tz: tz }) });
      if (!res.ok || !res.body) {
        var j = {}; try { j = await res.json(); } catch (e) {}
        falla = j.error === 'tope' ? T.tope(j.tope || tope) : T.falla;
        if (j.error === 'tope') quedan = 0;
      } else {
        var lector = res.body.getReader(), dec = new TextDecoder(), resto = '';
        for (;;) {
          var paso = await lector.read();
          if (paso.done) break;
          resto += dec.decode(paso.value, { stream: true });
          var renglones = resto.split('\n'); resto = renglones.pop();
          for (var i = 0; i < renglones.length; i++) {
            if (!renglones[i]) continue;
            var o; try { o = JSON.parse(renglones[i]); } catch (e) { continue; }
            if (o.t) { var pegado = $lista.scrollHeight - $lista.scrollTop - $lista.clientHeight < 60; texto += o.t; $r.innerHTML = pinta(texto); if (pegado) baja(); }
            else if (o.fin) { if (o.quedan != null) quedan = o.quedan; }
            else if (o.error) falla = T[o.error] || T.falla;
          }
        }
      }
    } catch (e) { falla = T.falla; }
    if (texto.trim()) { chat.push({ role: 'assistant', content: texto }); $r.innerHTML = pinta(texto); }
    else { $r.remove(); chat.pop(); if (!falla) falla = T.falla; }
    if (falla) burbuja('err', esc(falla));
    guarda(); pie(); baja();
    ocupado = false; $manda.disabled = false;
    if (innerWidth > 600) $texto.focus();
  }

  /* La sesión: el cliente de Supabase que la página ya tiene (`sb`) la
     mantiene fresca; si la página no lo expone, se lee la guardada. */
  async function sesion() {
    token = null;
    try {
      if (typeof sb !== 'undefined' && sb && sb.auth) {
        var r = await sb.auth.getSession();
        token = r && r.data && r.data.session ? r.data.session.access_token : null;
      }
    } catch (e) {}
    if (!token) token = tokenGuardado();
  }

  /* ---------- arranque ---------- */
  async function arranca() {
    await sesion();
    /* Sin sesión no hay nada que preguntar (en local sí: el servidor simula al cliente). */
    if (!token && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    var d;
    try { d = await (await fetch(API, { headers: cabeceras() })).json(); } catch (e) { return; }
    if (!d || !d.activo) return;
    tope = d.tope || tope; quedan = d.quedan;
    try { var g = JSON.parse(sessionStorage.getItem(GUARDA) || '[]'); if (Array.isArray(g)) chat = g.filter(function (m) { return m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'); }); } catch (e) {}
    arma();
  }
  /* La sesión de Supabase vive en localStorage (sb-<proyecto>-auth-token). */
  function tokenGuardado() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^sb-.*-auth-token$/.test(k)) continue;
        var v = JSON.parse(localStorage.getItem(k));
        var s = v && (v.access_token ? v : v.currentSession || v.session);
        if (s && s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now() + 5000)) return s.access_token;
      }
    } catch (e) {}
    return null;
  }

  if (document.readyState === 'complete') arranca(); else window.addEventListener('load', arranca);
})();
