/* ============================================================
   luego(promesa): trabajo que puede terminar DESPUÉS de contestar.

   En Vercel la función se congela al mandar la respuesta, así que lo
   que no se espera puede quedarse a medias. Su runtime ofrece
   waitUntil para eso; si está, la respuesta sale ya y el trabajo
   termina después. Si no está (local, pruebas), se espera como
   siempre. Uso: `await luego(kvPut(llave, valor))`.

   Solo para lo que no cambia la respuesta (guardar un caché). Nunca
   para algo que cueste dinero si se pierde.
   ============================================================ */
module.exports = function luego(promesa) {
  try {
    const ctx = globalThis[Symbol.for('@vercel/request-context')];
    const c = ctx && typeof ctx.get === 'function' ? ctx.get() : null;
    if (c && typeof c.waitUntil === 'function') { c.waitUntil(Promise.resolve(promesa).catch(() => {})); return Promise.resolve(); }
  } catch (e) {}
  return promesa;
};
