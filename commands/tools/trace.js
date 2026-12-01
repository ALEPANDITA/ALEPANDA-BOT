const U = require('../../lib/gata-util');
const { caja } = require('../../lib/estilo');
const hora = (s) => { s = Math.floor(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
module.exports = {
  name: 'trace', aliases: ['tracemoe', 'sauce', 'animescene', 'quienanime'], category: 'tools',
  description: 'Descubre de qué anime es una captura (responde a la imagen con .trace)',
  execute: async (sock, jid, msg, { prefix }) => {
    const buf = await U.imagen(msg);
    if (!buf) return U.aviso(sock, jid, msg, `Responde a una captura de anime con *${prefix}trace*.`, 'FALTA LA IMAGEN');
    try {
      const r = await U.web('https://api.trace.moe/search?anilistInfo', { method: 'POST', body: buf, headers: { 'Content-Type': 'image/jpeg' }, timeout: 40000 });
      const d = await r.json();
      const x = d && d.result && d.result[0];
      if (!x) return U.aviso(sock, jid, msg, 'No encontré de qué anime es (prueba con una captura más clara).', 'SIN RESULTADO');
      const nom = (x.anilist && x.anilist.title && (x.anilist.title.romaji || x.anilist.title.native)) || x.filename || 'desconocido';
      const l = [`🎌 *${nom}*`, `📺 Episodio: ${x.episode == null ? '—' : x.episode}`, `⏱️ Escena: ${hora(x.from)} – ${hora(x.to)}`, `🎯 Parecido: ${(x.similarity * 100).toFixed(1)}%`, x.similarity < 0.85 ? '⚠️ Parecido bajo, puede no ser el correcto.' : ''].filter(Boolean);
      const texto = caja(l, { titulo: 'ANIME ENCONTRADO' });
      if (x.video) { try { return await sock.sendMessage(jid, { video: { url: x.video }, caption: texto }, { quoted: msg }); } catch (_) { /* manda solo texto */ } }
      return sock.sendMessage(jid, { text: texto }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'El buscador de anime no respondió, intenta en un rato.', 'ERROR'); }
  }
};
