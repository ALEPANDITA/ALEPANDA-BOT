'use strict';
// BIBLIOTECA DE MUSICA DE LA WEB (ALEPANDA)
// database/web-musica/<numero>/<id>.mp3  -> una carpeta por usuario (invitados: inv-xxxx, se limpian a las 24 h)
// database/web-musica/_almacen/<id>.mp3  -> la unica copia real. Las carpetas de usuario son ENLACES DUROS a ella:
//   si otro usuario pide la misma cancion NO se descarga ni se gasta mas disco, solo se enlaza.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'database', 'web-musica'), ALM = path.join(DIR, '_almacen');
const MAX_CANCIONES = 150, MAX_BYTES = 800 * 1024 * 1024, MAX_SEG = 15 * 60;
const enVuelo = new Map(); // id -> promesa (si dos piden la misma a la vez, se descarga una sola vez)
try { fs.mkdirSync(ALM, { recursive: true }); } catch (_) { /* se crea al usar */ }

const esId = (s) => /^[A-Za-z0-9_-]{6,60}$/.test(String(s || ''));
const clave = (q) => q.numero ? String(q.numero).replace(/\D/g, '') : 'inv-' + String(q.jid || '').replace(/^web/, '').split('@')[0].replace(/[^a-f0-9]/g, '');
const carpeta = (q) => { const k = clave(q); if (!/^[a-z0-9-]{3,40}$/.test(k)) throw new Error('Identidad inválida.'); return path.join(DIR, k); };
const leerMeta = (id) => { try { return JSON.parse(fs.readFileSync(path.join(ALM, id + '.json'), 'utf8')); } catch (_) { return { titulo: id, canal: '', duracion: 0, miniatura: '', bytes: 0, creado: 0 }; } };
function enlazar(src, dst) { try { fs.linkSync(src, dst); } catch (e) { if (e.code === 'EEXIST') return; fs.copyFileSync(src, dst, fs.constants.COPYFILE_FICLONE); } }
function mover(a, b) { try { fs.renameSync(a, b); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(a, b); fs.unlinkSync(a); } }
function uso(dir) { let n = 0, bytes = 0; try { for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3')) { n++; bytes += fs.statSync(path.join(dir, f)).size; } } catch (_) { /* carpeta nueva */ } return { n, bytes }; }
function liberar(id) { // cuando ya nadie la tiene, se borra la unica copia
  try { const f = path.join(ALM, id + '.mp3'); if (fs.statSync(f).nlink <= 1) { fs.unlinkSync(f); try { fs.unlinkSync(path.join(ALM, id + '.json')); } catch (_) { /* sin meta */ } } } catch (_) { /* ya no estaba */ }
}
const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;

async function asegurarEnAlmacen(id, video, api) {
  const f = path.join(ALM, id + '.mp3'); if (fs.existsSync(f)) return;
  if (!enVuelo.has(id)) {
    enVuelo.set(id, (async () => {
      const datos = await api.obtenerDatosDescarga('ytmp3', video.url);
      const tmp = await api.descargarArchivo(datos.remoteUrl, 'mp3');
      mover(tmp, f + '.parcial');
      const bytes = fs.statSync(f + '.parcial').size;
      if (bytes < 20 * 1024) { fs.unlinkSync(f + '.parcial'); throw new Error('La descarga llegó vacía, intenta de nuevo.'); }
      fs.renameSync(f + '.parcial', f);
      fs.writeFileSync(path.join(ALM, id + '.json'), JSON.stringify({ titulo: datos.title || video.title || id, canal: video.author || '', duracion: Number(video.duration) || 0, miniatura: video.thumbnail || '', bytes, creado: Date.now() }));
    })().finally(() => enVuelo.delete(id)));
  }
  await enVuelo.get(id);
}

async function agregar(q, query) {
  if (!query) throw new Error('Escribe qué canción buscas.');
  const api = require('./dvyerapi'), ytd = require('./ytdirecto');
  const video = await api.buscarYoutube(query);
  if (!video) throw new Error('No encontré resultados para esa búsqueda.');
  if (Number(video.duration) > MAX_SEG) throw new Error('Esa canción es muy larga (máximo 15 minutos).');
  const id = String(ytd.idDeUrl(video.url) || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!esId(id)) throw new Error('No pude identificar el video.');
  const dir = carpeta(q); fs.mkdirSync(dir, { recursive: true });
  const propia = path.join(dir, id + '.mp3'), ya = fs.existsSync(propia);
  if (!ya) {
    const u = uso(dir);
    if (u.n >= MAX_CANCIONES || u.bytes >= MAX_BYTES) throw new Error('Tu biblioteca está llena. Borra alguna canción para agregar más.');
    await asegurarEnAlmacen(id, video, api);
    enlazar(path.join(ALM, id + '.mp3'), propia);
  }
  return { ...leerMeta(id), id, ya };
}

function lista(q) {
  const dir = carpeta(q); let fs_ = [];
  try { fs_ = fs.readdirSync(dir).filter((f) => f.endsWith('.mp3')); } catch (_) { /* sin carpeta aun */ }
  return fs_.map((f) => { const id = f.slice(0, -4), m = leerMeta(id); return { id, titulo: m.titulo, canal: m.canal, duracion: m.duracion, miniatura: m.miniatura, bytes: m.bytes, creado: m.creado }; }).sort((a, b) => b.creado - a.creado);
}

function borrar(q, id) {
  if (!esId(id)) throw new Error('Canción inválida.');
  fs.unlinkSync(path.join(carpeta(q), id + '.mp3')); liberar(id);
}

function compartir(q, id, numero) {
  if (!q.numero) throw new Error('Entra con tu número para compartir canciones.');
  if (!esId(id)) throw new Error('Canción inválida.');
  const destino = String(numero || '').replace(/\D/g, '');
  if (destino.length < 8 || destino.length > 15) throw new Error('Número inválido (con código de país, sin +).');
  if (destino === q.numero) throw new Error('Esa ya es tu cuenta.');
  if (!fs.existsSync(path.join(carpeta(q), id + '.mp3'))) throw new Error('Esa canción no está en tu biblioteca.');
  const dir = carpeta({ numero: destino }); fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(path.join(dir, id + '.mp3'))) return { ya: true };
  const u = uso(dir); if (u.n >= MAX_CANCIONES || u.bytes >= MAX_BYTES) throw new Error('Esa persona tiene su biblioteca llena.');
  enlazar(path.join(ALM, id + '.mp3'), path.join(dir, id + '.mp3'));
  return { ya: false };
}

function servir(req, res, q, id) { // con soporte de "Range" para poder adelantar/atrasar la cancion
  if (!esId(id)) return false;
  const f = path.join(carpeta(q), id + '.mp3'); let st; try { st = fs.statSync(f); } catch (_) { return false; }
  const nombre = encodeURIComponent((leerMeta(id).titulo || id).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 90)) + '.mp3';
  const h = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': `inline; filename*=UTF-8''${nombre}` };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let a = m[1] === '' ? Math.max(0, st.size - Number(m[2])) : Number(m[1]);
    let b = m[1] === '' || m[2] === '' ? st.size - 1 : Math.min(Number(m[2]), st.size - 1);
    if (a > b || a >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
    fs.createReadStream(f, { start: a, end: b }).pipe(res); return true;
  }
  res.writeHead(200, { ...h, 'Content-Length': st.size }); fs.createReadStream(f).pipe(res); return true;
}

// Lo que antes hacia el comando .play en la web: ahora busca, descarga a la biblioteca del usuario y devuelve audio que SI suena.
async function comandoPlay(texto, q) {
  const query = String(texto || '').trim().replace(/^[.!#/]?\S+\s*/, '').trim();
  if (!query) return { salida: [{ tipo: 'texto', texto: 'Uso: play <canción o artista>\nEjemplo: play bad bunny' }] };
  const c = await agregar(q, query);
  const ficha = `🐼 ALEPANDA PLAY\n\n🎵 ${c.titulo}\n👤 Canal: ${c.canal || 'Desconocido'}\n⏱️ Duración: ${mmss(c.duracion)}\n💾 ${c.ya ? 'Ya estaba en tu biblioteca' : 'Guardada en tu biblioteca (bolita 🎵)'}`;
  const salida = [];
  if (c.miniatura) salida.push({ tipo: 'image', url: c.miniatura, texto: ficha }); else salida.push({ tipo: 'texto', texto: ficha });
  salida.push({ tipo: 'audio', url: '/api/musica/archivo/' + c.id, texto: c.titulo, musica: { id: c.id, titulo: c.titulo } });
  return { salida };
}

async function manejar(req, res, ruta, ip, q, b, limitar) {
  const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); return true; };
  try {
    if (ruta.startsWith('/api/musica/archivo/')) return servir(req, res, q, decodeURIComponent(ruta.slice(20))) || json(404, { error: 'Esa canción no está en tu biblioteca.' });
    if (ruta === '/api/musica/lista') return json(200, { cuenta: q.numero ? 'cuenta' : 'invitado', max: MAX_CANCIONES, canciones: lista(q) });
    if (ruta === '/api/musica/buscar') {
      if (!limitar(ip, 7, 60e3)) return json(429, { error: 'Muchas búsquedas seguidas, espera un minuto.' });
      return json(200, { cancion: await agregar(q, String(b.q || '').slice(0, 120).trim()) });
    }
    if (ruta === '/api/musica/borrar') { borrar(q, String(b.id || '')); return json(200, { ok: true }); }
    if (ruta === '/api/musica/compartir') {
      if (!limitar(ip, 20, 3600e3)) return json(429, { error: 'Límite de envíos por hora alcanzado.' });
      return json(200, { ok: true, ...compartir(q, String(b.id || ''), b.numero) });
    }
  } catch (e) { return json(400, { error: e.message }); }
  return json(404, { error: 'No encontrado' });
}

// invitados: sus canciones se borran a las 24 h para no llenar el disco
setInterval(() => {
  try {
    const lim = Date.now() - 24 * 3600e3;
    for (const d of fs.readdirSync(DIR)) {
      if (!d.startsWith('inv-')) continue; const dir = path.join(DIR, d);
      for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).mtimeMs < lim) { fs.unlinkSync(p); liberar(f.replace(/\.mp3$/, '')); } }
      try { fs.rmdirSync(dir); } catch (_) { /* aun tiene canciones */ }
    }
  } catch (_) { /* nada que limpiar */ }
}, 3600e3).unref();

// PARCHE-MUSICA-BOT: lo que se baja con .play/.ytmp3 en WhatsApp tambien se guarda en la biblioteca web del usuario (si tiene cuenta en la pagina).
function numeroWeb(numero) {
  const canon = (n) => { const d = String(n || '').replace(/\D/g, ''); return /^521\d{10}$/.test(d) ? '52' + d.slice(3) : d; };
  try {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, '..', 'web-usuarios.json'), 'utf8'));
    const c = canon(numero); if (!c) return null;
    return Object.keys(d.usuarios || {}).find((k) => canon(k) === c) || null;
  } catch (_) { return null; }
}
async function numeroDeMensaje(sock, msg) {
  const k = (msg && msg.key) || {};
  const c = [k.participantPn, k.senderPn, k.participant, k.remoteJid].filter(Boolean).map(String);
  const tel = c.find((j) => /@s\.whatsapp\.net$/.test(j));
  if (tel) return tel.split('@')[0].split(':')[0].replace(/\D/g, '');
  const lid = c.find((j) => /@lid$/.test(j));
  if (lid) {
    try {
      const pn = await Promise.race([Promise.resolve(sock.signalRepository?.lidMapping?.getPNForLID?.(lid)), new Promise((r) => setTimeout(() => r(null), 2000))]);
      if (pn) return String(pn).split('@')[0].split(':')[0].replace(/\D/g, '');
    } catch (_) { /* sin mapeo */ }
  }
  return null;
}
// Nunca lanza error ni frena al comando: si algo falla, el audio ya salio por WhatsApp y listo.
async function guardarDeBot(sock, msg, video, fuente) {
  try {
    if (!video || !video.url) return;
    const num = numeroWeb(await numeroDeMensaje(sock, msg)); if (!num) return; // solo si tiene cuenta en la pagina
    const ytd = require('./ytdirecto');
    const id = String(ytd.idDeUrl(video.url) || '').replace(/[^A-Za-z0-9_-]/g, ''); if (!esId(id)) return;
    if (Number(video.duration) > MAX_SEG) return;
    const dir = carpeta({ numero: num }); fs.mkdirSync(dir, { recursive: true });
    const propia = path.join(dir, id + '.mp3'); if (fs.existsSync(propia)) return;
    const u = uso(dir); if (u.n >= MAX_CANCIONES || u.bytes >= MAX_BYTES) return;
    const f = path.join(ALM, id + '.mp3');
    if (!fs.existsSync(f)) {
      if (fuente && fuente.buffer && fuente.buffer.length > 20 * 1024) {
        if (enVuelo.has(id)) await enVuelo.get(id).catch(() => {});
        if (!fs.existsSync(f)) {
          fs.writeFileSync(f + '.parcial', fuente.buffer); fs.renameSync(f + '.parcial', f);
          fs.writeFileSync(path.join(ALM, id + '.json'), JSON.stringify({ titulo: video.title || id, canal: video.author || '', duracion: Number(video.duration) || 0, miniatura: video.thumbnail || '', bytes: fuente.buffer.length, creado: Date.now() }));
        }
      } else await asegurarEnAlmacen(id, video, require('./dvyerapi'));
    }
    if (fs.existsSync(f)) enlazar(f, propia);
  } catch (e) { console.error('[webmusica] no se pudo guardar en la biblioteca:', e.message); }
}

module.exports = { manejar, comandoPlay, guardarDeBot };
