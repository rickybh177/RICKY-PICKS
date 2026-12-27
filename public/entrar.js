/* ============================================================
   INICIAR SESIÓN en las páginas de modelo (27-dic-2026).

   Pone el botón en dos lugares: arriba a la derecha (nav) y junto al
   precio de la barra de abajo (#plansBanner). Solo lo ve quien no
   tiene sesión. Lleva a /checkout.html?entrar=1 y de ahí regresa a la
   misma página. Lo comparten nfl, nba, nhl, mx y europa, en español y
   en inglés: el texto sale de la carpeta en la que está la página.
   ============================================================ */
(function () {
  var en = /^\/en(\/|$)/.test(location.pathname);
  var TXT = en ? 'Log in' : 'Iniciar sesión';
  var nav = document.querySelector('nav .nav-actions');
  var acts = document.querySelector('#plansBanner .acts');

  var css = document.createElement('style');
  css.textContent =
    '.entrar-nav{display:inline-flex;align-items:center;text-decoration:none;font-size:.78rem;font-weight:700;color:#fff;background:var(--blue-deep);padding:8px 13px;border-radius:9px;white-space:nowrap}' +
    '.plans-banner .acts a.entrar-bar{background:var(--g0,#fff);color:var(--text);border:1px solid var(--line-2)}' +
    '@media (max-width:620px){' +
      '.entrar-nav{padding:8px 10px;font-size:.74rem}' +
      /* para que quepa: fuera la etiqueta de la liga (ya está en la barra de abajo) y flechas más juntas */
      'nav.con-entrar .logo .tag{display:none}' +
      'nav.con-entrar .weeknav button,nav.con-entrar .daynav button,nav.con-entrar .datenav button{width:28px}' +
      'nav.con-entrar .weeknav .cur,nav.con-entrar .daynav .cur,nav.con-entrar .datenav .cur{min-width:0;padding:0 2px}' +
      'nav.con-entrar .refresh{padding:8px 10px}' +
      /* un solo botón de compra: van lado a lado */
      '.plans-banner .acts.con-entrar{grid-template-columns:1fr 1fr}' +
      /* dos botones de compra: entrar baja a su propia línea, delgada */
      '.plans-banner .acts.con-entrar.tres{display:grid;grid-template-columns:1fr 1fr}' +
      '.plans-banner .acts.con-entrar.tres a.entrar-bar{grid-column:1/-1;background:none;border:0;padding:4px 8px;color:var(--blue-deep)}' +
    '}';
  document.head.appendChild(css);

  function destino() {
    return (en ? '/en' : '') + '/checkout.html?entrar=1&next=' + encodeURIComponent(location.pathname + location.search);
  }
  function boton(clase) {
    var a = document.createElement('a');
    a.className = clase;
    a.textContent = TXT;
    a.href = destino();
    /* europa.html cambia ?liga= sin recargar: el regreso se calcula al tocar */
    a.addEventListener('click', function () { a.href = destino(); });
    return a;
  }

  var arriba = null, abajo = null, activo = false;
  function ponerAbajo() {
    if (!activo || !acts || (abajo && abajo.parentNode === acts)) return;
    abajo = abajo || boton('entrar-bar');
    acts.insertBefore(abajo, acts.firstChild);
    acts.classList.add('con-entrar');
    acts.classList.toggle('tres', acts.children.length > 2);
    if (acts.children.length > 2) acts.appendChild(abajo);
  }
  function mostrar(si) {
    activo = si;
    if (si) {
      if (nav && !arriba) {
        nav.appendChild(arriba = boton('entrar-nav'));
        nav.closest('nav').classList.add('con-entrar');
      }
      ponerAbajo();
    } else {
      if (arriba) { arriba.remove(); arriba = null; nav.closest('nav').classList.remove('con-entrar'); }
      if (abajo) { abajo.remove(); acts.classList.remove('con-entrar', 'tres'); }
    }
  }
  /* europa.html repinta los botones de la barra al cargar cada liga */
  if (acts) new MutationObserver(ponerAbajo).observe(acts, { childList: true });

  /* `sb` es el cliente de Supabase que ya creó la página */
  var cliente = null;
  try { cliente = sb; } catch (e) {}
  if (!cliente) return mostrar(true);
  cliente.auth.getSession()
    .then(function (r) { mostrar(!(r && r.data && r.data.session)); })
    .catch(function () { mostrar(true); });
  cliente.auth.onAuthStateChange(function (_e, sesion) { mostrar(!sesion); });
})();
