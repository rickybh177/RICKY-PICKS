#!/usr/bin/env node
/* Revisa que lo que el servidor manda al sitio en inglés ya no traiga
   español. Con el servidor local corriendo (node dev-server.js):
       node scripts/test-en.js [http://localhost:3000]
   Lista cada texto sospechoso con su ruta; hay que agregarle regla en
   lib/en.js. Nombres propios (estadios, equipos) pueden salir aquí sin
   ser un problema. */
const base = process.argv[2] || 'http://localhost:3000';
const RUTAS = [
  '/api/plans-public', '/api/nfl-picks', '/api/nfl-picks?as=guest', '/api/nba-picks', '/api/nba-free',
  '/api/mx-free', '/api/nhl-free',
  ...['ucl', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'uel', 'uecl', 'mls'].map(l => '/api/euro-free?liga=' + l),
];
const ES = /[áéíóúñ¿¡]|\b(de|del|la|el|los|las|con|sin|por|para|que|más|menos|gana|empate|ambos|puntos|goles|modelo|línea|aún|momios|casa|juego|partido|semana|equipo|sí)\b/i;
/* llaves con nombres propios o datos, no texto para traducir */
const SALTA = new Set(['name', 'venue', 'city', 'logo', 'abbr', 'id', 'match', 'record', 'league_name', 'date', 'day_mx', 'short', 'pos', 'team']);
(async () => {
  let malos = 0;
  for (const r of RUTAS) {
    const u = base + r + (r.includes('?') ? '&' : '?') + 'lang=en';
    let d; try { d = await (await fetch(u)).json(); } catch (e) { console.log('✗', r, e.message); continue; }
    const vistos = new Set();
    (function anda(v, ruta, k) {
      if (typeof v === 'string') { if (!SALTA.has(k) && ES.test(v) && !vistos.has(v)) { vistos.add(v); malos++; console.log('  ', ruta, '→', v.slice(0, 160)); } }
      else if (Array.isArray(v)) v.forEach((x, i) => anda(x, ruta + '[]', k));
      else if (v && typeof v === 'object') for (const kk of Object.keys(v)) anda(v[kk], ruta + '.' + kk, kk);
    })(d, r, '');
    console.log(vistos.size ? '✗' : '✓', r);
  }
  console.log(malos ? `\n${malos} textos por revisar` : '\nTodo en inglés.');
})();
