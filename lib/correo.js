/* ============================================================
   ¿ESTE CORREO PUEDE RECIBIR CORREO? (30-dic-2026, lo pidió el dueño
   después de que una clienta pagó con "…@gmail.comcom" y se quedó sin
   avisos y sin poder recuperar su contraseña).

   Revisa tres cosas: que esté bien escrito, que el dominio exista y
   reciba correo (registros MX, o A si no tiene MX), y que no sea un
   error de dedo de un dominio conocido (gmial.com, hotmail.con).

   Lo que NO puede saber: si el buzón existe. "juanito123@gmail.com"
   pasa aunque nadie lo tenga; para eso habría que mandar un código.

   Si el DNS no contesta se ACEPTA el correo: una falla de red nunca
   debe frenar una compra.

   Regresa { ok, motivo, sugerencia }:
     formato  — mal escrito
     dominio  — el dominio no existe o no recibe correo
     parecido — existe, pero se parece mucho a uno conocido: se
                pregunta una vez y el cliente puede confirmar
   ============================================================ */
const dns = require('dns').promises;

/* Dominios que se dan por buenos sin consultar y contra los que se
   comparan los errores de dedo. */
const COMUNES = ['gmail.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'yahoo.com', 'live.com', 'msn.com', 'aol.com',
  'yahoo.com.mx', 'hotmail.es', 'outlook.es', 'live.com.mx', 'prodigy.net.mx', 'me.com', 'mac.com', 'proton.me', 'protonmail.com',
  'googlemail.com', 'ymail.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net', 'bellsouth.net', 'cox.net'];
/* Reales pero a una letra de los de arriba: que no se confundan. */
const REALES = new Set(['mail.com', 'email.com', 'gmx.com', 'yahoo.es', 'hotmail.fr', 'hotmail.it', 'yahoo.fr', 'live.ca', 'live.fr', 'aim.com', 'outlook.fr', 'outlook.cl', 'yahoo.ca']);
/* Contra estos sí se busca parecido (los cortos dan falsas alarmas). */
const GRANDES = ['gmail.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'yahoo.com', 'yahoo.com.mx', 'hotmail.es', 'outlook.es', 'live.com.mx', 'protonmail.com'];
/* Errores de dedo que SÍ tienen dueño y a veces hasta reciben correo:
   se rechazan sin preguntar. */
const ERRORES = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmil.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.es': 'gmail.com', 'gmail.com.mx': 'gmail.com', 'gmail.mx': 'gmail.com', 'gmail.net': 'gmail.com',
  'hotmai.com': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmil.com': 'hotmail.com', 'hotmaill.com': 'hotmail.com', 'hormail.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.cm': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.co': 'outlook.com', 'iclod.com': 'icloud.com', 'icoud.com': 'icloud.com', 'icloud.co': 'icloud.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.co': 'yahoo.com',
};

/* Antes de la arroba, sin acentos ni ñ: ningún proveedor común los da. */
const FORMATO = /^[a-z0-9.!#$%&'*+/=?^_`{|}~\-]{1,64}@(?:[a-z0-9\u00a1-\uffff](?:[a-z0-9\-\u00a1-\uffff]{0,61}[a-z0-9\u00a1-\uffff])?\.)+(?:[a-z\u00a1-\uffff]{2,24}|xn--[a-z0-9-]{2,59})$/i;
const bienEscrito = e => e.length <= 254 && FORMATO.test(e) && !/^\.|\.\.|\.@/.test(e);

/* Letras de diferencia (una letra cambiada de lugar cuenta como 1). */
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function parecidoA(dom, max, existe) {
  /* "gmail.comcom": empieza con uno conocido y trae algo pegado. Si el
     dominio existe no aplica: yahoo.com.ar y hotmail.com.ar son reales. */
  const pegado = !existe && GRANDES.filter(c => dom.startsWith(c)).sort((a, b) => b.length - a.length)[0];
  if (pegado) return pegado;
  let mejor = null, min = max + 1;
  for (const c of GRANDES) { const n = distancia(dom, c); if (n < min) { min = n; mejor = c; } }
  return mejor;
}

const LIMITE = 2500; // ms: nadie espera más por esta revisión
const NO_HAY = new Set(['ENOTFOUND', 'ENODATA', 'NXDOMAIN']);
async function pregunta(f) {
  let t;
  try {
    const v = await Promise.race([f(), new Promise((_, r) => { t = setTimeout(() => r(Object.assign(new Error('lento'), { code: 'LENTO' })), LIMITE); })]);
    return { v };
  } catch (e) { return { code: e.code || 'ERROR' }; } finally { clearTimeout(t); }
}
/* true / false, o null si no se pudo saber. */
async function recibeCorreo(dom) {
  const mx = await pregunta(() => dns.resolveMx(dom));
  if (mx.v && mx.v.length) return mx.v.some(x => x.exchange && x.exchange !== '.'); // MX vacío = "aquí no se recibe correo"
  if (mx.code && !NO_HAY.has(mx.code)) return null;
  /* sin MX el correo se entrega a la dirección del dominio */
  const [a, a6] = await Promise.all([pregunta(() => dns.resolve4(dom)), pregunta(() => dns.resolve6(dom))]);
  if ((a.v && a.v.length) || (a6.v && a6.v.length)) return true;
  if ((a.code && !NO_HAY.has(a.code)) || (a6.code && !NO_HAY.has(a6.code))) return null;
  return false;
}

async function revisaDominio(raw) {
  const dom = String(raw || '').trim().toLowerCase();
  if (!bienEscrito('x@' + dom)) return { ok: false, motivo: 'formato', sugerencia: null };
  if (COMUNES.includes(dom)) return { ok: true, motivo: null, sugerencia: null };
  if (ERRORES[dom]) return { ok: false, motivo: 'dominio', sugerencia: ERRORES[dom] };
  const recibe = await recibeCorreo(dom);
  if (recibe === false) return { ok: false, motivo: 'dominio', sugerencia: parecidoA(dom, 2) };
  if (!REALES.has(dom)) { const p = parecidoA(dom, 1, true); if (p) return { ok: false, motivo: 'parecido', sugerencia: p }; }
  return { ok: true, motivo: null, sugerencia: null };
}

/* Correo completo; `sugerencia` sale ya como correo completo. */
async function revisaCorreo(raw) {
  const e = String(raw || '').trim().toLowerCase();
  if (!bienEscrito(e)) return { ok: false, motivo: 'formato', sugerencia: null };
  const i = e.lastIndexOf('@');
  const r = await revisaDominio(e.slice(i + 1));
  return { ...r, sugerencia: r.sugerencia ? e.slice(0, i + 1) + r.sugerencia : null };
}

/* Para el servidor: el texto del rechazo, o null si pasa. Lo "parecido"
   pasa: al cliente ya se le preguntó en la página. */
async function rechazoDe(raw) {
  const r = await revisaCorreo(raw);
  if (r.ok || r.motivo === 'parecido') return null;
  return r.motivo === 'formato' ? 'Ese correo no parece válido. Revísalo.' : 'Ese correo no existe. Revisa que esté bien escrito.';
}

module.exports = { revisaCorreo, revisaDominio, rechazoDe, bienEscrito };
