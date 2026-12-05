// PARCHE-GIF-SA: .gif <tema> [cantidad]
const { advertencia, error: cajaError } = require('../../lib/estilo');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = {
  name: 'gif',
  aliases: ['gifs', 'vergifs'],
  category: 'search',
  description: 'Busca gifs y manda varios. Ej: .gif gato  |  .gif gato 6   (responde a uno con .s para hacerlo sticker)',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const partes = String(texto || '').trim().split(/\s+/).slice(1);
    let cantidad = 4;
    if (partes.length > 1 && /^\d{1,2}$/.test(partes[partes.length - 1])) cantidad = Math.max(1, Math.min(8, Number(partes.pop())));
    const query = partes.join(' ').trim();
    if (!query) return sock.sendMessage(jid, { text: advertencia('Uso: ' + prefix + 'gif <tema> [cantidad]\nEj: ' + prefix + 'gif gato   o   ' + prefix + 'gif gato 6', { titulo: 'FALTA EL TEMA' }) }, { quoted: msg });

    let medias;
    try {
      const url = 'https://api.evogb.org/search/tenor?key=evogb-WPHlBOdu&query=' + encodeURIComponent(query) + '&provider=klipy';
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      medias = (data && data.status && Array.isArray(data.medias)) ? data.medias : [];
    } catch (e) {
      console.error('[gif]', e.message);
      return sock.sendMessage(jid, { text: cajaError('No pude buscar gifs ahorita. Intenta de nuevo en un momento.') }, { quoted: msg });
    }
    const vistos = new Set(); const lista = [];
    for (const m of medias) { const u = m && m.data && m.data.url; if (u && !vistos.has(u)) { vistos.add(u); lista.push(u); } }
    if (!lista.length) return sock.sendMessage(jid, { text: cajaError('No encontre gifs de "' + query + '".') }, { quoted: msg });
    for (let i = lista.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lista[i], lista[j]] = [lista[j], lista[i]]; }
    const elegidos = lista.slice(0, cantidad);
    let enviados = 0;
    for (let i = 0; i < elegidos.length; i++) {
      try {
        await sock.sendMessage(jid, { video: { url: elegidos[i] }, gifPlayback: true, caption: '🎞️ ' + (i + 1) + '/' + elegidos.length + '  ·  ' + query }, i === 0 ? { quoted: msg } : undefined);
        enviados++;
      } catch (e) { console.error('[gif] no pude mandar uno:', e.message); }
      if (i < elegidos.length - 1) await esperar(700);
    }
    if (!enviados) await sock.sendMessage(jid, { text: cajaError('No pude enviar los gifs. Prueba con otro tema.') }, { quoted: msg });
    else await sock.sendMessage(jid, { text: 'Para hacer sticker: responde al gif que quieras con *' + prefix + 's*' });
  }
};
