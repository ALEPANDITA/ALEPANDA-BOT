'use strict';
// "Portapapeles" de audio por persona: .copiaraudio guarda un audio (de un sticker con sonido o de una
// nota de voz) y .pegaraudio se lo pone despues a cualquier sticker, las veces que quieras mientras no venza.
const MINUTOS_VIGENCIA = 15;
const clip = new Map(); // remitente -> { ogg, segundos, origen, exp }

function guardar(remitente, { ogg, segundos, origen }) {
  clip.set(remitente, { ogg, segundos, origen, exp: Date.now() + MINUTOS_VIGENCIA * 60000 });
}
function obtener(remitente) {
  const c = clip.get(remitente);
  if (!c) return null;
  if (c.exp < Date.now()) { clip.delete(remitente); return null; }
  return c;
}
function limpiar(remitente) { clip.delete(remitente); }

setInterval(() => { const ahora = Date.now(); for (const [k, v] of clip) if (v.exp < ahora) clip.delete(k); }, 5 * 60000).unref();

module.exports = { guardar, obtener, limpiar, MINUTOS_VIGENCIA };
