// Prueba rapida (solo diagnostico): mide ytmp3.ge con 2 canciones recientes al azar. Uso: node tools/probar-ytge.js
const { buscar } = require('../lib/ytdirecto');
const consultas = ['corridos tumbados nuevo', 'reggaeton estreno', 'cumbia sonidera nueva', 'pop latino estreno', 'banda estreno'];
const seg = (t) => ((Date.now() - t) / 1000).toFixed(1) + 's';
(async () => {
  for (let i = 0; i < 2; i++) {
    const q = consultas[Math.floor(Math.random() * consultas.length)];
    const lista = (await buscar(q, 10)).filter((v) => v.duration > 90 && v.duration < 400);
    const v = lista[Math.floor(Math.random() * lista.length)];
    if (!v) { console.log('no encontre video para', q); continue; }
    let t = Date.now();
    try {
      const r = await fetch('https://ytmp3.ge/api/convert', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'youtube_url=' + encodeURIComponent(v.url) + '&quality=128', signal: AbortSignal.timeout(60000) });
      const j = await r.json();
      const api = seg(t);
      if (!j.success || !j.downloadUrl) { console.log('FALLO:', v.title.slice(0, 40), '|', api, '|', String(j.error || JSON.stringify(j)).slice(0, 80)); continue; }
      t = Date.now();
      const d = await fetch(j.downloadUrl, { signal: AbortSignal.timeout(60000) });
      const b = Buffer.from(await d.arrayBuffer());
      console.log('OK:', v.title.slice(0, 40), '| link en', api, '| archivo', (b.length / 1048576).toFixed(1) + 'MB en', seg(t), '| esperado ~' + (v.duration * 16000 / 1048576).toFixed(1) + 'MB');
    } catch (e) { console.log('ERROR:', v.title.slice(0, 40), '|', String(e.message).slice(0, 80), '|', seg(t)); }
  }
})();
