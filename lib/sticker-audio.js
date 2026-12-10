// PARCHE-GIF-SA: .sa respondiendo a un sticker + nombre de un audio -> sticker CON SONIDO.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { advertencia, error: cajaError } = require('./estilo');
const SS = require('./stickersonido');
const { addExif, PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO } = require('./stickerlib'); // FIX-EXIF

const AUDIO_MAX_MB = 4;
const MAX_SEG_AUDIO = SS.SEGUNDOS_MAX; // 15
const UA = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', 'Accept-Language': 'es-MX,es;q=0.9' };
const BITRATES = [32, 24, 16, 12];
let ytd = null; try { ytd = require('./ytdirecto'); } catch (_) { /* sin youtube */ }

const tmp = (ext) => path.join(os.tmpdir(), 'sa_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex') + '.' + ext);
const borrar = (...a) => { for (const f of a) { try { if (f) fs.unlinkSync(f); } catch (_) { /* ya no estaba */ } } };
function ff(args, ms = 60000) { return new Promise((res, rej) => execFile('ffmpeg', ['-y', '-v', 'error', ...args], { timeout: ms }, (e, so, se) => e ? rej(new Error(String(se || e.message).slice(0, 200))) : res())); }
function ffprobeDur(file) { return new Promise((res) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { timeout: 20000 }, (e, so) => { const d = parseFloat(so); res(Number.isFinite(d) && d > 0 ? d : 0); })); }

// ---- 1) buscar el audio ----
const limpiaHtml = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// MyInstants: botones de sonido cortos (memes, efectos). Devuelve [{ titulo, url, fuente }]
async function buscarMyInstants(q) {
  const res = await fetch('https://www.myinstants.com/en/search/?name=' + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error('myinstants HTTP ' + res.status);
  const html = await res.text();
  const out = []; const vistos = new Set();
  const re = /play\('(\/media\/sounds\/[^']+\.mp3)'/g;
  let m;
  while ((m = re.exec(html))) {
    const url = 'https://www.myinstants.com' + m[1];
    if (vistos.has(url)) continue; vistos.add(url);
    const resto = html.slice(m.index, m.index + 1500);
    const t = resto.match(/instant-link[^>]*>([^<]+)</);
    out.push({ titulo: limpiaHtml(t ? t[1] : decodeURIComponent(m[1].split('/').pop()).replace(/\.mp3$/i, '')), url, fuente: 'MyInstants' });
    if (out.length >= 8) break;
  }
  return out;
}

async function bajarUrl(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('descarga HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > AUDIO_MAX_MB * 1024 * 1024) throw new Error('audio muy grande');
  const f = tmp('mp3'); fs.writeFileSync(f, buf); return f;
}

// Respaldo: YouTube (primer resultado corto)
async function audioDeYoutube(q, cancion) {
  if (!ytd) throw new Error('sin youtube');
  const r = await ytd.buscar(cancion ? q : q + ' sonido', 6);
  const cand = r.find((x) => x.duration && x.duration <= (cancion ? 600 : 120)) || r[0];
  if (!cand) throw new Error('sin resultados');
  const d = await ytd.descargar(cand.url, 'mp3'); // PARCHE-SA-YT
  const ruta = typeof d === 'string' ? d : (d && (d.remoteUrl || d.path || d.archivo));
  if (!ruta || !fs.existsSync(ruta)) throw new Error('sin resultados');
  return { archivo: ruta, titulo: (d && d.title) || cand.title, fuente: 'YouTube', cache: false };
}

// Devuelve { archivo, titulo, fuente, cache }
async function conseguirAudio(q, indice, inicio, cancion) {
  if (inicio > 0 || cancion) return audioDeYoutube(q, true); // con inicio o "cancion" = YouTube
  let lista = [];
  try { lista = await buscarMyInstants(q); } catch (e) { console.error('[sa] myinstants:', e.message); }
  // solo sirven los resultados cuyo titulo trae TODAS las palabras pedidas; si no hay, se busca la cancion en YouTube
  const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pal = norm(q).split(/\s+/).filter((w) => w.length > 1);
  lista = lista.filter((c) => pal.every((w) => norm(c.titulo).includes(w)));
  if (lista.length) {
    const orden = [lista[Math.min(indice, lista.length) - 1], ...lista.filter((_, i) => i !== Math.min(indice, lista.length) - 1)];
    for (const c of orden.slice(0, 3)) {
      try { return { archivo: await bajarUrl(c.url), titulo: c.titulo, fuente: c.fuente, cache: false }; } catch (e) { console.error('[sa] no pude bajar', c.url, e.message); }
    }
  }
  return audioDeYoutube(q, true);
}

// ---- 2) audio -> ogg opus (lo que acepta el sticker con sonido) ----
async function aOgg(archivo, inicio = 0) {
  const total = (await ffprobeDur(archivo)) || MAX_SEG_AUDIO;
  const ini = inicio > 0 && inicio < total - 1 ? inicio : 0;
  const dur = Math.min(MAX_SEG_AUDIO, total - ini);
  const out = tmp('ogg');
  try {
    const filtro = 'asetpts=PTS-STARTPTS,aformat=channel_layouts=mono,aresample=48000:async=1:first_pts=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000';
    for (const kbps of BITRATES) {
      await ff(['-ss', String(ini), '-i', archivo, '-t', dur.toFixed(3), '-vn', '-af', filtro, '-c:a', 'libopus', '-application', 'voip', '-b:a', kbps + 'k', '-vbr', 'on', '-compression_level', '10', '-ac', '1', '-ar', '48000', '-map_metadata', '-1', '-f', 'ogg', out]);
      const b = fs.readFileSync(out);
      if (b.length <= 128 * 1024 && SS.leerOggOpus(b)) return { ogg: b, dur };
    }
    throw new Error('El audio quedo muy pesado.');
  } finally { borrar(out); }
}

// ---- 3) el sticker: si es fijo se vuelve animado; si ya es animado se deja tal cual (con su fondo transparente) ----
async function prepararSticker(webp, segAudio) {
  const an = SS.analizarWebp(webp);
  if (!an.esWebp) throw new Error('NO_WEBP');
  if (an.animado && an.cuadros > 1) return webp;
  const ent = tmp('webp'); const sal = tmp('webp');
  try {
    fs.writeFileSync(ent, webp);
    const dur = Math.max(1, Math.min(6, segAudio));
    for (const q of [70, 55, 40]) {
      await ff(['-loop', '1', '-t', dur.toFixed(2), '-i', ent, '-vf', 'fps=10,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba', '-vcodec', 'libwebp', '-lossless', '0', '-q:v', String(q), '-compression_level', '6', '-loop', '0', '-an', sal]);
      const b = fs.readFileSync(sal);
      if (b.length <= 900 * 1024) return b;
    }
    throw new Error('El sticker quedo muy pesado.');
  } finally { borrar(ent, sal); }
}

async function ejecutar(sock, jid, msg, { prefix, texto, alias, vip, stCitado, enviar }) {
  // FIX-CITADO: se guarda el sticker citado ANTES de cualquier await (despues msg ya no lo trae)
  const citado = (msg.message && msg.message.extendedTextMessage && msg.message.extendedTextMessage.contextInfo && msg.message.extendedTextMessage.contextInfo.quotedMessage) || (stCitado ? { stickerMessage: stCitado } : null);
  const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
  const { q, indice, inicio, cancion } = parsearConsulta(texto); // PARCHE-SA-AUDIO
  if (!q) {
    return responder(advertencia('Responde a un *sticker* con ' + prefix + alias + ' <audio a buscar>\nEj: ' + prefix + alias + ' correle gordo\nPara otra version del audio: ' + prefix + alias + ' 2 correle gordo', { titulo: 'FALTA EL AUDIO' }));
  }
  if (!enviar && !SS.parcheActivo()) return responder(cajaError('Falta activar el parche de la libreria para stickers con sonido (scripts/parche-sticker-sonido.js) y reiniciar el bot.'));
  let audio = null;
  try {
    await sock.sendMessage(jid, { text: '🔎 Buscando "' + q + '" y preparando tu sticker con sonido...' }, { quoted: msg });
    if (!citado) throw new Error('NO_WEBP');
    const stSon = citado.soundStickerMessage && citado.soundStickerMessage.message && citado.soundStickerMessage.message.stickerMessage;
    const webpOriginal = await downloadMediaMessage({ message: stSon ? { stickerMessage: stSon } : citado }, 'buffer', {});
    audio = await conseguirAudio(q, indice, inicio, cancion);
    const { ogg, dur } = await aOgg(audio.archivo, inicio);
    // FIX-EXIF: se quitan las credenciales del sticker original y se pone paquete/autor del bot (igual que .sa normal)
    const webp = await (vip ? require("./exifvip").addExifVip : addExif)(/* SV-VIP-AUDIO */ await prepararSticker(webpOriginal, dur), PACKNAME_POR_DEFECTO, AUTOR_POR_DEFECTO + ' ' + (msg.pushName || 'Usuario'));
    const an = SS.analizarWebp(webp);
    const info = SS.leerOggOpus(ogg);
    const msAudio = info ? info.duracionMs : dur * 1000;
    const segundos = Math.max(1, Math.ceil(Math.max(an.duracionMs || 0, msAudio) / 1000));
    await (enviar || SS.enviarSonoro)(sock, jid, { webp, ogg, segundos }, { vip: !!vip });
    await sock.sendMessage(jid, { text: '🎵 Audio: ' + audio.titulo + ' (' + audio.fuente + ')\nSi no es el que querias: ' + prefix + alias + ' 2 ' + q });
  } catch (err) {
    console.error('[sticker-audio]', err);
    let motivo = 'No se pudo armar el sticker con sonido.';
    if (err.message === 'NO_WEBP') motivo = 'Ese sticker no se pudo leer. Prueba con otro.';
    else if (err.message === 'SIN_PARCHE') motivo = 'Falta activar el parche de la libreria para stickers con sonido.';
    else if (err.code === 'ENOENT') motivo = 'No encontre ffmpeg en el servidor.';
    else if (/sin resultados|sin youtube/.test(err.message)) motivo = 'No encontre ningun audio de "' + q + '". Prueba con otras palabras.';
    else if (/muy pesado|muy grande/.test(err.message)) motivo = err.message;
    await responder(cajaError(motivo));
  } finally {
    if (audio && audio.archivo && !audio.cache) borrar(audio.archivo);
  }
}

// PARCHE-SA-AUDIO: separa "[indice] nombre [inicio]" (quita sinfondo/color si vienen). inicio: 1.20 / 1:20 / 1.20s = 1 min 20 s ; 80s = 80 s
function parsearConsulta(texto) { // PARCHE-SA-TIEMPO
  const p = String(texto || '').trim().split(/\s+/).slice(1);
  if (p.length && /^(sinfondo|quitarfondo|nofondo|fondo)$/i.test(p[0])) { p.shift(); if (p.length && /^(verde|azul|blanco|negro|rojo)$/i.test(p[0])) p.shift(); }
  let cancion = false; // PARCHE-SA-CANCION
  if (p.length > 1 && /^(cancion|canción|musica|música|yt|youtube)$/i.test(p[0])) { p.shift(); cancion = true; }
  let indice = 1;
  if (p.length > 1 && /^\d{1,2}$/.test(p[0])) indice = Math.max(1, Number(p.shift()));
  let inicio = 0;
  for (let i = p.length - 1; i >= 0 && p.length > 1; i--) {
    const t = p[i].toLowerCase(); let m; let seg = null;
    if ((m = t.match(/^(\d{1,3})[:.](\d{1,2})(?:s|seg|segs)?$/)) && Number(m[2]) < 60) seg = Number(m[1]) * 60 + Number(m[2]);
    else if ((m = t.match(/^(\d{1,3})m(?:in)?(\d{1,2})?(?:s|seg|segs)?$/))) seg = Number(m[1]) * 60 + Number(m[2] || 0);
    else if ((m = t.match(/^(\d{1,4})(?:s|seg|segs)$/))) seg = Number(m[1]);
    if (seg !== null) { inicio = seg; p.splice(i, 1); break; }
  }
  return { q: p.join(' ').trim(), indice, inicio, cancion };
}
// Para videos: baja el audio y devuelve { archivo, titulo, fuente, cache, inicio } (inicio ya validado)
async function audioParaVideo(q, indice, inicio, cancion) {
  const a = await conseguirAudio(q, indice, inicio, cancion);
  const total = await ffprobeDur(a.archivo);
  return { ...a, inicio: inicio > 0 && inicio < total - 1 ? inicio : 0 };
}
module.exports = { parsearConsulta, audioParaVideo, borrar, ejecutar, buscarMyInstants, aOgg, prepararSticker, conseguirAudio };
