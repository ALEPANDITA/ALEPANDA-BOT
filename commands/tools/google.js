const U = require('../../lib/gata-util');
const { caja } = require('../../lib/estilo');
const limpia = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
module.exports = {
  name: 'google', aliases: ['googlef', 'buscarweb', 'ddg'], category: 'tools',
  description: 'Busca en internet: .google qué es un panda',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const q = U.args(texto);
    if (!q) return U.aviso(sock, jid, msg, `Escribe qué buscar: *${prefix}google receta de pozole*`, 'FALTA LA BÚSQUEDA');
    try {
      const r = await U.web('https://html.duckduckgo.com/html/?kl=es-es&q=' + encodeURIComponent(q));
      const html = await r.text();
      const bloques = html.split('class="result__a"').slice(1, 7);
      const res = [];
      for (const b of bloques) {
        const href = (b.match(/href="([^"]+)"/) || [])[1] || '';
        const titulo = limpia((b.match(/>([\s\S]*?)<\/a>/) || [])[1]);
        const desc = limpia((b.match(/result__snippet[^>]*>([\s\S]*?)<\/a>/) || [])[1]);
        let url = href; const u = href.match(/uddg=([^&]+)/); if (u) { try { url = decodeURIComponent(u[1]); } catch (_) { /* queda igual */ } }
        if (titulo && /^https?:/.test(url)) res.push(`*${titulo}*\n${desc.slice(0, 160)}\n🔗 ${url}`);
        if (res.length >= 5) break;
      }
      if (!res.length) return U.aviso(sock, jid, msg, 'No encontré resultados.', 'SIN RESULTADOS');
      return sock.sendMessage(jid, { text: caja([`🔎 _${q}_`, '', ...res.flatMap((x) => [x, ''])].slice(0, -1), { titulo: 'BÚSQUEDA' }) }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'El buscador no respondió, intenta en un rato.', 'ERROR'); }
  }
};
