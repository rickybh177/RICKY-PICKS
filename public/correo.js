/* ============================================================
   CORREO REAL (30-dic-2026): revisa el correo antes de crear una
   cuenta, en español e inglés (según <html lang>). La regla vive en el
   servidor (lib/correo.js); aquí solo se pregunta y se enseña.

     const r = await DattipCorreo.revisa(correo);
     if (!r.ok) DattipCorreo.avisa(cajaDeMensaje, campo, r);

   Si el servidor no contesta en 4 segundos se deja pasar.
   ============================================================ */
window.DattipCorreo = (function () {
  var EN = /^en/i.test(document.documentElement.lang || '');
  var T = EN ? {
    formato: 'That email doesn’t look right. Check it.',
    dominio: 'That email doesn’t exist. Check the spelling.',
    parecido: 'Is your email spelled right? If it is, tap the button again to continue.',
    usar: 'Use ',
  } : {
    formato: 'Ese correo no parece válido. Revísalo.',
    dominio: 'Ese correo no existe. Revisa que esté bien escrito.',
    parecido: '¿Tu correo está bien escrito? Si sí, toca el botón otra vez para seguir.',
    usar: 'Usar ',
  };
  var preguntado = {}; // correos "parecidos" por los que ya se preguntó

  function resultado(motivo, sugerencia) {
    return { ok: !motivo, motivo: motivo || null, sugerencia: sugerencia || null, mensaje: motivo ? T[motivo] : '' };
  }

  async function revisa(raw) {
    var e = String(raw || '').trim().toLowerCase(), i = e.lastIndexOf('@');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || /^\.|\.\.|\.@/.test(e)) return resultado('formato');
    var j = null, ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 4000);
    try {
      var r = await fetch('/api/correo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dominio: e.slice(i + 1) }), signal: ctl.signal });
      if (r.ok) j = await r.json();
    } catch (err) { /* sin respuesta: se deja pasar */ }
    clearTimeout(t);
    if (!j || j.ok !== false || !T[j.motivo]) return resultado();
    if (j.motivo === 'parecido') {
      if (preguntado[e]) return resultado();
      preguntado[e] = true;
    }
    return resultado(j.motivo, j.sugerencia ? e.slice(0, i + 1) + j.sugerencia : null);
  }

  /* Pinta el aviso y, si hay sugerencia, un botón que la escribe en el
     campo. `clase` es la clase completa de la caja de mensaje. */
  function avisa(caja, campo, r, clase) {
    caja.className = clase || 'msg bad';
    caja.textContent = r.mensaje;
    if (r.sugerencia) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = T.usar + r.sugerencia;
      b.style.cssText = 'display:block;margin-top:10px;padding:9px 14px;border:0;border-radius:10px;background:#2f7bff;color:#fff;font:inherit;font-weight:600;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left';
      b.addEventListener('click', function () { campo.value = r.sugerencia; caja.className = (clase || 'msg bad').replace(/\s*bad\b/, ''); caja.textContent = ''; });
      caja.appendChild(b);
    }
    campo.focus();
  }

  return { revisa: revisa, avisa: avisa };
})();
