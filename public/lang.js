/* ============================================================
   IDIOMA — el botón ES / EN del menú (22-dic-2026).

   El botón enseña el idioma en el que ESTÁS, con su bandera (30-dic-2026):
   en español dice ES con la de México, en inglés EN con la de USA. Al
   tocarlo te lleva al otro. La bandera va dibujada dentro de cada página.

   El sitio vive en dos carpetas: español en la raíz y inglés en /en/.
   Cualquier enlace con data-lang="es" o data-lang="en" lleva a la
   MISMA página en el otro idioma (con su ?query) y guarda la elección
   en la cookie `lang` por un año. middleware.js lee esa cookie: quien
   eligió idioma a mano ya no es redirigido por país.

   Páginas que existen en inglés: las de EN. Las demás no enseñan el
   botón EN (el <a> se esconde si su página no está en la lista).
   ============================================================ */
(function () {
  var EN = ['/', '/index.html', '/producto.html', '/checkout.html', '/mis-modelos.html', '/nfl.html', '/nba.html', '/nhl.html', '/mx.html', '/europa.html', '/reset.html'];
  var path = location.pathname;
  var enIngles = /^\/en(\/|$)/.test(path);
  var base = enIngles ? (path.replace(/^\/en/, '') || '/') : path;
  document.querySelectorAll('a[data-lang]').forEach(function (a) {
    var a_ = a.getAttribute('data-lang');
    if (a_ === 'en' && EN.indexOf(base) < 0) { a.style.display = 'none'; return; }
    a.href = (a_ === 'en' ? '/en' + (base === '/' ? '/' : base) : base) + location.search;
    a.addEventListener('click', function () {
      document.cookie = 'lang=' + a_ + '; path=/; max-age=31536000; SameSite=Lax';
    });
  });
})();
