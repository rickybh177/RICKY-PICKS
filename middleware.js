/* ============================================================
   IDIOMA POR PAÍS — Vercel Routing Middleware (22-dic-2026).

   Corre ANTES de servir la página, solo en las rutas de `matcher`
   (las páginas en español que ya tienen gemela en /en/). Decide si
   el visitante se va a la versión en inglés:

   1. Si ya eligió idioma con el botón ES/EN (cookie `lang`, la pone
      public/lang.js), se respeta: `en` → a /en/, `es` → se queda.
   2. Sin cookie: se manda a /en/ SOLO si está en Estados Unidos
      (encabezado x-vercel-ip-country, lo pone Vercel) Y su navegador
      está en inglés. El hispano que vive en USA con el navegador en
      español se queda en español: es el público natural del sitio.
   3. Los robots nunca se redirigen. Googlebot rastrea desde USA y sin
      idioma: si se le redirigiera, dejaría de ver el sitio en español.
      Cada idioma tiene su propia dirección y sus etiquetas hreflang.

   La redirección es temporal (307) y conserva el ?query, así un
   anuncio con ?m=nfl o ?fbclid=… llega completo.

   Para apagarlo: borrar este archivo (el sitio en /en/ sigue vivo y
   se entra con el botón EN o con la dirección directa).
   Para sumar una página: agregarla a `matcher` y a public/lang.js.
   ============================================================ */
export const config = {
  matcher: ['/', '/index.html', '/producto.html', '/checkout.html', '/mis-modelos.html', '/nfl.html', '/nba.html', '/nhl.html', '/mx.html', '/europa.html'],
};

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|whatsapp|telegram|twitter|linkedin|pinterest|preview|lighthouse|pagespeed|headless|curl|wget|python|vercel/i;

/* true = mandar a /en/. Aparte para poder probarla (scripts/test-en.js). */
export function vaAIngles({ pais, idioma, cookie, agente }) {
  const m = /(?:^|;\s*)lang=(en|es)\b/.exec(cookie || '');
  if (m) return m[1] === 'en';
  if (!agente || BOT.test(agente)) return false;
  if (String(pais || '').toUpperCase() !== 'US') return false;
  /* idioma principal del navegador: lo primero de Accept-Language */
  return /^\s*en\b/i.test(idioma || '');
}

export default function middleware(request) {
  const h = request.headers;
  const ir = vaAIngles({
    pais: h.get('x-vercel-ip-country'),
    idioma: h.get('accept-language'),
    cookie: h.get('cookie'),
    agente: h.get('user-agent'),
  });
  if (!ir) return new Response(null, { headers: { 'x-middleware-next': '1' } });
  const url = new URL(request.url);
  url.pathname = '/en' + (url.pathname === '/index.html' ? '/' : url.pathname);
  return new Response(null, { status: 307, headers: { Location: url.toString(), 'Cache-Control': 'no-store' } });
}
