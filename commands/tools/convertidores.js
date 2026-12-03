// Convertidores: .tovn (nota de voz), .togif, .tts (texto a voz), .tourl (subir archivo y dar enlace)
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const tmp = (suf) => path.join(os.tmpdir(), `conv_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${suf}`);
const borrar = (...fs_) => fs_.forEach((f) => fs.unlink(f, () => {}));
function ffmpeg(args) {
  return new Promise((ok, mal) => execFile('ffmpeg', args, { timeout: 120000, maxBuffer: 1 << 24 }, (e, so, se) => (e ? mal(new Error(String(se || e.message).slice(-300))) : ok())));
}
function medioDe(msg, tipos) {
  const c = msg.message || {};
  const ctx = (c.extendedTextMessage || c.imageMessage || c.videoMessage || c.audioMessage || c.documentMessage || {}).contextInfo || {};
  const q = ctx.quotedMessage;
  const ok = (m) => m && tipos.some((t) => m[t]);
  if (ok(q)) return { message: q };
  if (ok(c)) return msg;
  return null;
}
const aviso = (sock, jid, msg, t) => sock.sendMessage(jid, { text: t }, { quoted: msg });

const tovn = {
  name: 'tovn',
  aliases: ['toptt', 'avoz', 'anotadevoz'],
  category: 'tools',
  description: 'Convierte un audio o video en nota de voz. Responde a un audio/video con .tovn',
  execute: async (sock, jid, msg, { prefix }) => {
    const m = medioDe(msg, ['audioMessage', 'videoMessage']);
    if (!m) return aviso(sock, jid, msg, `🎙️ Responde a un audio o video con ${prefix}tovn`);
    const ent = tmp('_in'), sal = tmp('_out.ogg');
    try {
      fs.writeFileSync(ent, await downloadMediaMessage(m, 'buffer', {}));
      await ffmpeg(['-y', '-i', ent, '-t', '300', '-vn', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1', sal]);
      await sock.sendMessage(jid, { audio: fs.readFileSync(sal), mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: msg });
    } catch (e) { console.error('[tovn]', e.message); await aviso(sock, jid, msg, '❌ No pude convertirlo a nota de voz.'); }
    finally { borrar(ent, sal); }
  }
};

const togif = {
  name: 'togif',
  aliases: ['agif', 'avideogif'],
  category: 'tools',
  description: 'Manda un video como GIF. Responde a un video con .togif',
  execute: async (sock, jid, msg, { prefix }) => {
    const m = medioDe(msg, ['videoMessage']);
    if (!m) return aviso(sock, jid, msg, `🎞️ Responde a un video con ${prefix}togif`);
    const ent = tmp('_in'), sal = tmp('_out.mp4');
    try {
      fs.writeFileSync(ent, await downloadMediaMessage(m, 'buffer', {}));
      await ffmpeg(['-y', '-i', ent, '-t', '15', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', sal]);
      await sock.sendMessage(jid, { video: fs.readFileSync(sal), gifPlayback: true, mimetype: 'video/mp4' }, { quoted: msg });
    } catch (e) { console.error('[togif]', e.message); await aviso(sock, jid, msg, '❌ No pude convertirlo a GIF.'); }
    finally { borrar(ent, sal); }
  }
};

const IDIOMAS = /^(es|en|pt|fr|it|de|ja|ko|ru|ar|hi|zh|tr|nl|pl|ca|la|id|vi|th|sv|el|uk|ro|cs|no|da|fi|hu)(-[A-Za-z]{2})?$/;
const tts = {
  name: 'tts',
  aliases: ['texto2voz', 'hablar', 'voztexto'],
  category: 'tools',
  description: 'Texto a voz. Uso: .tts hola mundo   o   .tts en hello (idioma al inicio)',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    let t = String(texto || '').trim().split(/\s+/).slice(1).join(' '), lang = 'es'; // texto trae el comando al inicio
    const c = msg.message || {};
    const q = ((c.extendedTextMessage || {}).contextInfo || {}).quotedMessage;
    const partes = t.split(/\s+/);
    if (partes[0] && IDIOMAS.test(partes[0]) && partes.length > 1) { lang = partes.shift(); t = partes.join(' '); }
    if (!t && q) t = String(q.conversation || (q.extendedTextMessage && q.extendedTextMessage.text) || '').trim();
    if (!t) return aviso(sock, jid, msg, `🗣️ Uso: ${prefix}tts hola cómo estás\nCon idioma: ${prefix}tts en hello there\n(o responde a un texto con ${prefix}tts)`);
    t = t.slice(0, 600);
    const trozos = t.match(/[\s\S]{1,180}(?:\s|$)/g).map((x) => x.trim()).filter(Boolean);
    const ficheros = [], lista = tmp('_lista.txt'), sal = tmp('_out.ogg');
    try {
      for (const tr of trozos) {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(tr)}`;
        const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) throw new Error('Google TTS respondió ' + r.status);
        const f = tmp('_p.mp3'); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); ficheros.push(f);
      }
      fs.writeFileSync(lista, ficheros.map((f) => `file '${f}'`).join('\n'));
      await ffmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', lista, '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1', sal]);
      await sock.sendMessage(jid, { audio: fs.readFileSync(sal), mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: msg });
    } catch (e) { console.error('[tts]', e.message); await aviso(sock, jid, msg, '❌ No pude generar la voz. ' + String(e.message).slice(0, 100)); }
    finally { borrar(lista, sal, ...ficheros); }
  }
};

async function subir(buf, nombre, mime) {
  const errores = [];
  const intentos = [
    async () => { // catbox
      const f = new FormData(); f.append('reqtype', 'fileupload'); f.append('fileToUpload', new Blob([buf], { type: mime }), nombre);
      const r = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: f }); const t = (await r.text()).trim();
      if (!/^https?:\/\//.test(t)) throw new Error('catbox: ' + t.slice(0, 60)); return t;
    },
    async () => { // uguu
      const f = new FormData(); f.append('files[]', new Blob([buf], { type: mime }), nombre);
      const r = await fetch('https://uguu.se/upload', { method: 'POST', body: f }); const j = await r.json();
      const u = j && j.files && j.files[0] && j.files[0].url; if (!u) throw new Error('uguu sin url'); return u;
    }
  ];
  for (const i of intentos) { try { return await i(); } catch (e) { errores.push(e.message); } }
  throw new Error(errores.join(' | '));
}

const tourl = {
  name: 'tourl',
  aliases: ['upload', 'subir'],
  category: 'tools',
  description: 'Sube una imagen, video, audio o documento y te da un enlace. Responde al archivo con .tourl',
  execute: async (sock, jid, msg, { prefix }) => {
    const m = medioDe(msg, ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage']);
    if (!m) return aviso(sock, jid, msg, `🔗 Responde a una imagen, video, audio, sticker o documento con ${prefix}tourl`);
    try {
      const nodo = Object.values(m.message).find((v) => v && typeof v === 'object' && (v.mimetype || v.url)) || {};
      const mime = String(nodo.mimetype || 'application/octet-stream').split(';')[0];
      const ext = (nodo.fileName && path.extname(nodo.fileName)) || '.' + (mime.split('/')[1] || 'bin').replace('jpeg', 'jpg').replace('octet-stream', 'bin');
      const buf = await downloadMediaMessage(m, 'buffer', {});
      if (!buf || !buf.length) throw new Error('descarga vacía');
      if (buf.length > 100 * 1024 * 1024) throw new Error('pesa más de 100 MB');
      const url = await subir(buf, 'archivo' + ext, mime);
      await aviso(sock, jid, msg, `🔗 *Enlace listo*\n${url}\n\n📦 ${(buf.length / 1024).toFixed(1)} KB`);
    } catch (e) { console.error('[tourl]', e.message); await aviso(sock, jid, msg, '❌ No pude subir el archivo. ' + String(e.message).slice(0, 120)); }
  }
};

module.exports = [tovn, togif, tts, tourl];
