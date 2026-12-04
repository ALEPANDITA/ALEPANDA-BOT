// lib/ytdirecto.js
// Busqueda y descarga de YouTube DIRECTA con yt-dlp (sin API externa).
// Requiere en el servidor: yt-dlp y ffmpeg. Opcional: cookies.txt en la raiz del bot.
// Seguridad: se usa execFile (sin shell) y la URL va despues de "--", asi que
// nada de lo que escriba un usuario puede ejecutarse como comando.

const { execFile, spawn } = require('child_process'); // PARCHE-PLAY-RAPIDO
const fs = require('fs');
const os = require('os');
const path = require('path');

const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const COOKIES = path.join(__dirname, '..', 'cookies.txt');

const MAX_DURACION_SEG = 60 * 60;       // no baja videos de mas de 60 min ni directos
const MAX_MB = 95;                      // limite de tamaño por archivo
const ALTURA_VIDEO = 720;               // calidad maxima de video (para no pasarse del limite de WhatsApp)
const TIMEOUT_BUSQUEDA_MS = 30 * 1000;
const TIMEOUT_DESCARGA_MS = 4 * 60 * 1000;
const CLIENTES_RESPALDO = ['tv', 'android_vr', 'web_safari', 'mweb', 'ios']; // se prueban si YouTube bloquea el cliente normal
const MAX_REINTENTOS_MS = 150 * 1000;   // tope de tiempo probando clientes
const MAX_SIMULTANEAS = 2;              // descargas a la vez (cuida la RAM del VPS)

// ---------- Cola simple para no saturar el servidor ----------
let activas = 0;
const espera = [];
function tomarTurno() {
  return new Promise((resolve) => {
    const entrar = () => { activas++; resolve(); };
    if (activas < MAX_SIMULTANEAS) entrar(); else espera.push(entrar);
  });
}
function soltarTurno() {
  activas--;
  const siguiente = espera.shift();
  if (siguiente) siguiente();
}

// ---------- Utilidades ----------
function urlYoutubeValida(texto) {
  try {
    const u = new URL(String(texto || '').trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    if (h === 'youtube.com' || h === 'music.youtube.com' || h === 'youtu.be') return u.toString();
  } catch (_) {}
  return null;
}

let soportaJsRuntimes = null;
let soportaRemoto = false;
function detectarJsRuntimes() {
  if (soportaJsRuntimes !== null) return Promise.resolve(soportaJsRuntimes);
  return new Promise((resolve) => {
    execFile(YTDLP, ['--help'], { timeout: 15000, maxBuffer: 5 * 1024 * 1024 }, (err, out) => {
      soportaJsRuntimes = !err && /--js-runtimes/.test(out || '');
      soportaRemoto = !err && /--remote-components/.test(out || '');
      resolve(soportaJsRuntimes);
    });
  });
}

// Calienta yt-dlp poco despues de arrancar el bot: la primera descarga tras un reinicio ya no paga
// la deteccion del runtime de JS (corre yt-dlp --help) y yt-dlp ya queda en la cache del disco.
const calentar = setTimeout(() => { detectarJsRuntimes(); }, 5000);
if (calentar.unref) calentar.unref();

// conCookies=false: ejecutarConClientes decide en cada intento si lleva cookies o no
async function argsBase(conCookies = true) {
  const a = ['--ignore-config', '--no-playlist', '--no-progress', '--no-colors'];
  if (conCookies && fs.existsSync(COOKIES)) a.push('--cookies', COOKIES);
  if (await detectarJsRuntimes()) a.push('--js-runtimes', 'node'); // YouTube nuevo necesita un runtime de JS
  if (soportaRemoto && !process.env.YT_SIN_EJS) a.push('--remote-components', 'ejs:github'); // baja (una vez) el solucionador de retos: sin el, YouTube frena la descarga
  return a;
}

function ejecutar(args, timeout) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const marcas = {};
    let out = ''; let err = ''; let cancelado = false;
    const hijo = spawn(YTDLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const reloj = setTimeout(() => { cancelado = true; hijo.kill('SIGKILL'); }, timeout);
    hijo.stdout.on('data', (d) => {
      const t = String(d);
      if (out.length < 50 * 1024 * 1024) out += t;
      for (const l of t.split('\n')) if (l.startsWith('@@')) marcas[l.trim()] = Date.now() - t0;
    });
    hijo.stderr.on('data', (d) => { err = (err + d).slice(-20000); });
    hijo.on('error', (e) => {
      clearTimeout(reloj);
      if (e.code === 'ENOENT') { const x = new Error('yt-dlp no esta instalado en el servidor.'); x.definitivo = false; return reject(x); }
      reject(e);
    });
    hijo.on('close', (code, signal) => {
      clearTimeout(reloj);
      if (cancelado || signal === 'SIGKILL') return reject(new Error('Se tardo demasiado y se cancelo.'));
      if (code !== 0) return reject(traducirError(err || ('yt-dlp salio con codigo ' + code)));
      let fases = '';
      const total = Date.now() - t0;
      if (marcas['@@ANTES_DL'] !== undefined) {
        const a = marcas['@@ANTES_DL']; const p = marcas['@@POST'] !== undefined ? marcas['@@POST'] : total;
        const sg = (ms) => (ms / 1000).toFixed(1) + 's';
        fases = 'extraccion ' + sg(a) + ' | descarga ' + sg(p - a) + ' | conversion ' + sg(total - p);
      }
      if (/challenge|nsig|throttl|po token|js runtime|ejs/i.test(err)) console.log('[ytdirecto] aviso de yt-dlp:', err.split('\n').filter((x) => /challenge|nsig|throttl|po token|js runtime|ejs/i.test(x)).slice(0, 2).join(' || ').slice(0, 300));
      resolve({ stdout: out, stderr: err, fases });
    });
  });
}

// Orden en que se prueban las formas de hablar con YouTube.
// - rapido (solo mp3): primero android_vr SIN cookies. No necesita resolver el JS de YouTube ni
//   PO token, asi que extrae en ~1-2 s; con cookies yt-dlp usa clientes web/tv, bastante mas lentos.
// - Despues el cliente normal y los de respaldo CON cookies (las cookies quedan de respaldo,
//   se usan en cuanto lo rapido falla o YouTube lo bloquea).
function listaIntentos(rapido) {
  const hayCookies = fs.existsSync(COOKIES);
  const sufijo = hayCookies ? ' +cookies' : '';
  const respaldo = CLIENTES_RESPALDO.filter((c) => !rapido || c !== 'android_vr');
  const normales = [null, ...respaldo].map((c) => ({ cliente: c, cookies: hayCookies, rapido: false, etiqueta: `${c || 'normal'}${sufijo}` }));
  if (!rapido) return normales;
  return [{ cliente: 'android_vr', cookies: false, rapido: true, etiqueta: 'android_vr sin cookies' }, ...normales];
}

// Recuerda cual forma funciono por ultima vez (por tipo: mp3, mp4, busqueda) para probarla
// PRIMERO la siguiente vez, en vez de fallar con la normal cada cancion nueva (cada intento
// fallido es una extraccion completa de yt-dlp). A los 30 min se vuelve al orden de siempre.
// Solo se recuerda cuando lo anterior fallo por BLOQUEO de YouTube; si fallo por culpa de ese
// video en particular (privado, con edad...) no se cambia nada.
const MEMORIA_CLIENTE_MS = 30 * 60 * 1000;
let memoriaCliente = null; // clave -> { etiqueta, t }  (se guarda en disco: sobrevive a reiniciar el bot)
function memoriaArchivo() { return path.join(CACHE_DIR, 'clientes.json'); }
function memoriaCargar() {
  if (memoriaCliente) return memoriaCliente;
  try { memoriaCliente = JSON.parse(fs.readFileSync(memoriaArchivo(), 'utf8')) || {}; } catch (_) { memoriaCliente = {}; }
  return memoriaCliente;
}
function memoriaDisco() { try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(memoriaArchivo(), JSON.stringify(memoriaCliente)); } catch (_) { /* solo es una ayuda */ } }
function memoriaLeer(clave) { return memoriaCargar()[clave]; }
function memoriaGuardar(clave, etiqueta) { memoriaCargar()[clave] = { etiqueta, t: Date.now() }; memoriaDisco(); }
function memoriaOlvidar(clave) { delete memoriaCargar()[clave]; memoriaDisco(); }

async function ejecutarConClientes(args, timeout, limpiar, clave = 'general', opciones = {}) {
  const inicio = Date.now();
  const todos = listaIntentos(Boolean(opciones.rapido));
  const memo = memoriaLeer(clave);
  const recordado = memo && Date.now() - memo.t < MEMORIA_CLIENTE_MS ? memo.etiqueta : null;
  const orden = recordado
    ? [...todos.filter((a) => a.etiqueta === recordado), ...todos.filter((a) => a.etiqueta !== recordado)]
    : todos;
  const seg = (ms) => (ms / 1000).toFixed(1) + 's';
  let ultimo;
  let soloBloqueos = true;
  for (const intento of orden) {
    const i = args.indexOf('--');
    const extra = [];
    if (intento.cliente) extra.push('--extractor-args', `youtube:player_client=${intento.cliente}`);
    if (intento.cookies) extra.push('--cookies', COOKIES);
    const intentoIni = Date.now();
    try {
      const r = await ejecutar([...args.slice(0, i), ...extra, ...args.slice(i)], timeout);
      console.log(`[ytdirecto] ${clave}: ${intento.etiqueta} ok en ${seg(Date.now() - intentoIni)} (total ${seg(Date.now() - inicio)})${r.fases ? ' -> ' + r.fases : ''}`);
      if (soloBloqueos && (!recordado || memo.etiqueta !== intento.etiqueta)) memoriaGuardar(clave, intento.etiqueta);
      return r;
    } catch (err) {
      ultimo = err;
      if (!err.bloqueo) soloBloqueos = false;
      console.log(`[ytdirecto] ${clave}: ${intento.etiqueta} fallo en ${seg(Date.now() - intentoIni)}: ${err.message}`);
      // Si la recordada falla se olvida; si falla la rapida se sigue con las demas aunque no sea bloqueo
      const eraRecordado = Boolean(recordado) && intento.etiqueta === recordado;
      if (eraRecordado) memoriaOlvidar(clave);
      if (!(err.bloqueo || intento.rapido || eraRecordado) || Date.now() - inicio > MAX_REINTENTOS_MS) break;
      if (limpiar) limpiar();
    }
  }
  throw ultimo;
}

function traducirError(txt) {
  const t = txt.toLowerCase();
  let msg;
  let bloqueo = false;
  if (/sign in to confirm|not a bot|confirm you.re not a bot/.test(t)) {
    msg = 'YouTube bloqueo la IP del servidor (pide verificar que no eres un bot). Hace falta un archivo cookies.txt.';
    bloqueo = true;
  } else if (/http error 403|forbidden/.test(t)) {
    msg = 'YouTube rechazo la descarga (403). Puede que haya bloqueado la IP del servidor; prueba con un cookies.txt o espera un rato.';
    bloqueo = true;
  } else if (/private video|video unavailable|this video is not available|has been removed/.test(t)) {
    msg = 'Ese video no esta disponible (privado, borrado o bloqueado en tu region).';
  } else if (/age|confirm your age|inappropriate/.test(t) && /sign in|login/.test(t)) {
    msg = 'Ese video tiene restriccion de edad y necesita cookies.txt para bajarse.';
  } else if (/requested format is not available|no video formats/.test(t)) {
    msg = 'No hay un formato disponible para ese video.';
  } else if (/ffmpeg|ffprobe/.test(t) && /not found|not installed|no such file/.test(t)) {
    msg = 'Falta ffmpeg en el servidor.';
  } else if (/http error 429|too many requests/.test(t)) {
    msg = 'YouTube esta limitando las peticiones, intenta en unos minutos.';
  } else {
    msg = 'yt-dlp fallo: ' + txt.split('\n').filter(Boolean).slice(-1)[0].slice(0, 200);
  }
  const e = new Error(msg);
  e.bloqueo = bloqueo;
  return e;
}

// ---------- Cache de canciones y busquedas ----------
// Cada cancion/video que se baja se guarda en cache-musica/<id>.mp3|mp4. Si alguien
// pide lo mismo otra vez, se manda al instante sin volver a descargar de YouTube.
// Las busquedas repetidas (mismo texto) tambien se recuerdan unos dias.
const CACHE_DIR = path.join(__dirname, '..', 'cache-musica');
const CACHE_MAX_MB = Number(process.env.CACHE_MAX_MB) || 10240; // espacio maximo de la cache (10 GB). Al llenarse YA NO guarda nada nuevo, pero sigue mandando lo guardado
const CACHE_MAX_ARCHIVO_MB = 40;        // no guarda archivos mas grandes que esto
const BUSQUEDA_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const BUSQUEDA_ARCHIVO = path.join(CACHE_DIR, 'busquedas.json');
const BUSQUEDA_MAX = 500;

function idDeUrl(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase().replace(/^www\.|^m\.|^music\./, '');
    let id = '';
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (u.pathname.startsWith('/shorts/')) id = u.pathname.split('/')[2] || '';
    else id = u.searchParams.get('v') || '';
    return /^[\w-]{11}$/.test(id) ? id : null;
  } catch (_) { return null; }
}

function copiarRapido(origen, destino) {
  try { fs.linkSync(origen, destino); } catch (_) { fs.copyFileSync(origen, destino); }
}

function cacheLeer(id, ext) {
  if (!id) return null;
  try {
    const archivo = path.join(CACHE_DIR, `${id}.${ext}`);
    if (!fs.statSync(archivo).size) return null;
    const meta = JSON.parse(fs.readFileSync(archivo + '.json', 'utf8'));
    const ahora = new Date();
    try { fs.utimesSync(archivo, ahora, ahora); } catch (_) {}
    // Se entrega una copia temporal (el resto del bot la lee y la borra, la original se queda en cache)
    const copia = path.join(os.tmpdir(), `play_ytd_cache_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`);
    copiarRapido(archivo, copia);
    return {
      remoteUrl: copia,
      title: String(meta.title || '').trim(),
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      author: String(meta.uploader || '').trim(),
      duration: Number(meta.duration || 0),
      fileName: String(meta.title || 'descarga').trim(),
      desdeCache: true
    };
  } catch (_) { return null; }
}

function cacheUsado() {
  let total = 0;
  try {
    for (const f of fs.readdirSync(CACHE_DIR)) {
      if (!/\.(mp3|mp4)$/.test(f)) continue;
      try { total += fs.statSync(path.join(CACHE_DIR, f)).size; } catch (_) {}
    }
  } catch (_) {}
  return total;
}

let avisoCacheLlena = false;

function cacheGuardar(id, ext, origen, meta) {
  if (!id) return;
  try {
    const tam = fs.statSync(origen).size;
    if (!tam || tam > CACHE_MAX_ARCHIVO_MB * 1024 * 1024) return;
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    // Cache llena: no se guarda nada nuevo (lo que ya esta guardado se sigue mandando)
    if (cacheUsado() + tam > CACHE_MAX_MB * 1024 * 1024) {
      if (!avisoCacheLlena) { avisoCacheLlena = true; console.log('[cache-musica] cache llena, ya no se guardan canciones nuevas (usa .limpiarcache para vaciarla)'); }
      return;
    }
    avisoCacheLlena = false;
    const destino = path.join(CACHE_DIR, `${id}.${ext}`);
    const tmp = `${destino}.tmp${process.pid}`;
    fs.copyFileSync(origen, tmp);
    fs.renameSync(tmp, destino);
    fs.writeFileSync(destino + '.json', JSON.stringify({ ...meta, guardado: Date.now() }));
  } catch (err) {
    console.error('[cache-musica] no se pudo guardar:', err.message);
  }
}

let busquedas = null;
let busquedasPendiente = null;
function busquedasCargar() {
  if (busquedas) return busquedas;
  try { busquedas = JSON.parse(fs.readFileSync(BUSQUEDA_ARCHIVO, 'utf8')) || {}; } catch (_) { busquedas = {}; }
  return busquedas;
}
function claveBusqueda(q, n) {
  return n + '|' + q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function busquedaLeer(q, n) {
  const e = busquedasCargar()[claveBusqueda(q, n)];
  if (!e || Date.now() - e.t > BUSQUEDA_TTL_MS || !Array.isArray(e.r) || !e.r.length) return null;
  return JSON.parse(JSON.stringify(e.r));
}
function busquedaGuardar(q, n, resultados) {
  if (!resultados.length) return;
  const todas = busquedasCargar();
  todas[claveBusqueda(q, n)] = { t: Date.now(), r: resultados };
  const claves = Object.keys(todas);
  if (claves.length > BUSQUEDA_MAX) {
    claves.sort((a, b) => todas[a].t - todas[b].t).slice(0, claves.length - BUSQUEDA_MAX).forEach((k) => delete todas[k]);
  }
  if (busquedasPendiente) return;
  busquedasPendiente = setTimeout(() => {
    busquedasPendiente = null;
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(BUSQUEDA_ARCHIVO + '.tmp', JSON.stringify(todas));
      fs.renameSync(BUSQUEDA_ARCHIVO + '.tmp', BUSQUEDA_ARCHIVO);
    } catch (_) {}
  }, 5000);
  if (busquedasPendiente.unref) busquedasPendiente.unref();
}

function cacheEstado() {
  let canciones = 0, videos = 0, bytes = 0;
  try {
    for (const f of fs.readdirSync(CACHE_DIR)) {
      if (!/\.(mp3|mp4)$/.test(f)) continue;
      try { bytes += fs.statSync(path.join(CACHE_DIR, f)).size; } catch (_) { continue; }
      if (f.endsWith('.mp3')) canciones++; else videos++;
    }
  } catch (_) {}
  return { canciones, videos, bytes, busquedas: Object.keys(busquedasCargar()).length, maxMB: CACHE_MAX_MB, llena: avisoCacheLlena || bytes >= CACHE_MAX_MB * 1024 * 1024 * 0.98 };
}

// Borra TODO lo guardado (canciones, videos y busquedas) y empieza desde cero.
function cacheBorrarTodo() {
  let archivos = 0, bytes = 0;
  try {
    for (const f of fs.readdirSync(CACHE_DIR)) {
      const ruta = path.join(CACHE_DIR, f);
      try {
        const st = fs.lstatSync(ruta);
        if (!st.isFile()) continue;
        if (/\.(mp3|mp4)$/.test(f)) { archivos++; bytes += st.size; }
        fs.unlinkSync(ruta);
      } catch (_) {}
    }
  } catch (_) {}
  busquedas = {};
  avisoCacheLlena = false;
  if (busquedasPendiente) { clearTimeout(busquedasPendiente); busquedasPendiente = null; }
  return { archivos, bytes };
}

// ---------- Busqueda directa (rapida) ---------- PARCHE-BUSQUEDA-DIRECTA
// Pregunta a YouTube por HTTP (menos de 1 s). Si falla por lo que sea, se usa yt-dlp como antes.
function segundosDe(texto) {
  const p = String(texto || '').split(':').map((x) => parseInt(x, 10));
  if (!p.length || p.some((x) => !Number.isFinite(x))) return 0;
  return p.reduce((t, x) => t * 60 + x, 0);
}
function recorrer(o, salida) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) recorrer(x, salida); return; }
  if (o.videoRenderer && o.videoRenderer.videoId) salida.push(o.videoRenderer);
  for (const k of Object.keys(o)) if (k !== 'videoRenderer') recorrer(o[k], salida);
}
async function buscarDirecto(q, n) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'es-MX,es;q=0.9' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20260101.00.00', hl: 'es', gl: 'MX' } }, query: q }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const datos = await res.json();
  const videos = [];
  recorrer(datos, videos);
  const vistos = new Set();
  const resultados = [];
  for (const v of videos) {
    if (vistos.has(v.videoId)) continue;
    vistos.add(v.videoId);
    const vistas = String((v.viewCountText && (v.viewCountText.simpleText || (v.viewCountText.runs && v.viewCountText.runs[0] && v.viewCountText.runs[0].text))) || '').replace(/\D/g, '');
    resultados.push({
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      title: String((v.title && v.title.runs && v.title.runs[0] && v.title.runs[0].text) || '').replace(/\s+/g, ' ').trim(),
      thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      duration: segundosDe(v.lengthText && v.lengthText.simpleText),
      author: String((v.ownerText && v.ownerText.runs && v.ownerText.runs[0] && v.ownerText.runs[0].text) || (v.longBylineText && v.longBylineText.runs && v.longBylineText.runs[0] && v.longBylineText.runs[0].text) || '').trim(),
      views: Number(vistas) || 0
    });
    if (resultados.length >= n) break;
  }
  return resultados.filter((r) => r.title);
}

// ---------- Busqueda ----------
async function buscar(query, limit = 5) {
  const q = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return [];
  const n = Math.max(1, Math.min(Number(limit) || 5, 25));
  const guardada = busquedaLeer(q, n);
  if (guardada) return guardada;
  try {
    const rapidos = await buscarDirecto(q, n);
    if (rapidos.length) { busquedaGuardar(q, n, rapidos); return rapidos; }
  } catch (err) {
    console.error('[ytdirecto] busqueda directa fallo, uso yt-dlp:', err && err.message ? err.message : err);
  }
  const args = [...(await argsBase(false)), '--flat-playlist', '--dump-json', '--', `ytsearch${n}:${q}`];
  const { stdout } = await ejecutarConClientes(args, TIMEOUT_BUSQUEDA_MS, null, 'busqueda');

  const resultados = [];
  for (const linea of stdout.split('\n')) {
    if (!linea.trim()) continue;
    let v;
    try { v = JSON.parse(linea); } catch (_) { continue; }
    if (!v.id) continue;
    resultados.push({
      url: `https://www.youtube.com/watch?v=${v.id}`,
      title: String(v.title || '').replace(/\s+/g, ' ').trim(),
      thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      duration: Number(v.duration || 0),
      author: String(v.channel || v.uploader || '').trim(),
      views: Number(v.view_count || 0)
    });
  }
  busquedaGuardar(q, n, resultados);
  return resultados;
}

// ---------- Descarga ----------
// Devuelve el mismo formato que la API vieja. En "remoteUrl" va la RUTA del
// archivo local ya descargado (dvyerapi.descargarBuffer / descargarArchivo la reconocen).
// YTMP3-RAPIDO: si dos personas piden la misma cancion a la vez, se baja UNA sola vez y las dos
// reciben su copia desde la cache (en vez de bajarla dos veces y ocupar los 2 turnos).
const enVuelo = new Map();
async function descargar(videoUrl, formato) {
  const url = urlYoutubeValida(videoUrl);
  const id = url ? idDeUrl(url) : null;
  const ext = formato === 'mp4' ? 'mp4' : 'mp3';
  if (!id) return _descargar(videoUrl, formato);
  const clave = id + ':' + ext;
  if (enVuelo.has(clave)) {
    await enVuelo.get(clave);
    const copia = cacheLeer(id, ext);
    if (copia) return copia;
  }
  const p = _descargar(videoUrl, formato);
  const aviso = p.then(() => {}, () => {});
  enVuelo.set(clave, aviso);
  try { return await p; } finally { if (enVuelo.get(clave) === aviso) enVuelo.delete(clave); }
}

async function _descargar(videoUrl, formato) {
  const url = urlYoutubeValida(videoUrl);
  if (!url) { const e = new Error('Solo se pueden descargar links de YouTube.'); e.definitivo = true; throw e; }

  const base = path.join(os.tmpdir(), `play_ytd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const ext = formato === 'mp4' ? 'mp4' : 'mp3';

  const idCache = idDeUrl(url);
  const guardada = cacheLeer(idCache, ext);
  if (guardada) return guardada;

  const filtro = `!is_live & duration<=${MAX_DURACION_SEG}`;
  const args = [...(await argsBase(false)),
    '--match-filter', filtro,
    '--max-filesize', `${MAX_MB}M`,
    '--throttled-rate', '100K', // si YouTube frena la descarga por debajo de esto, yt-dlp pide el link de nuevo en vez de arrastrarse
    '-o', `${base}.%(ext)s`,
    '--no-simulate',
    '-N', '4', // fragmentos en paralelo (acelera cuando YouTube entrega el audio por partes)
    '--print', 'before_dl:@@ANTES_DL', '--print', 'post_process:@@POST',
    '--print', 'after_move:%(title)s\t%(uploader)s\t%(duration)s\t%(id)s'
  ];
  if (ext === 'mp3') {
    args.push('-f', '140/bestaudio[ext=m4a]/bestaudio/best', '-x', '--audio-format', 'mp3', '--audio-quality', '128K',
      '--postprocessor-args', 'ExtractAudio:-compression_level 7'); // codificacion MP3 mas rapida, misma calidad a 128K // 140 = AAC 128k: pesa menos que opus y ya se iba a recomprimir a 128k
  } else {
    args.push('-f', `bv*[height<=${ALTURA_VIDEO}][vcodec^=avc1]+ba[acodec^=mp4a]/b[height<=${ALTURA_VIDEO}][ext=mp4]/b[height<=${ALTURA_VIDEO}]/b`,
      '--merge-output-format', 'mp4');
  }
  args.push('--', url);

  await tomarTurno();
  try {
    const { stdout } = await ejecutarConClientes(args, TIMEOUT_DESCARGA_MS, () => limpiarRestos(base), ext, { rapido: ext === 'mp3' });

    const archivo = fs.readdirSync(os.tmpdir())
      .filter((f) => f.startsWith(path.basename(base) + '.') && f.endsWith('.' + ext))
      .map((f) => path.join(os.tmpdir(), f))[0];

    if (!archivo || fs.statSync(archivo).size === 0) {
      const e = new Error(`No se pudo bajar: el video dura mas de ${MAX_DURACION_SEG / 60} min, es un directo o pesa mas de ${MAX_MB}MB.`);
      e.definitivo = true;
      throw e;
    }

    const [title, uploader, duration, id] = (stdout.trim().split('\n').pop() || '').split('\t');
    cacheGuardar(idCache || id, ext, archivo, { title: (title || '').trim(), uploader: (uploader || '').trim(), duration: Number(duration || 0) });
    return {
      remoteUrl: archivo,
      title: (title || '').trim(),
      thumbnail: id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '',
      author: (uploader || '').trim(),
      duration: Number(duration || 0),
      fileName: (title || 'descarga').trim()
    };
  } catch (err) {
    limpiarRestos(base);
    throw err;
  } finally {
    soltarTurno();
    // Quita intermedios (.webm, .m4a, .part...) que yt-dlp pudo dejar; el archivo final se conserva.
    limpiarRestos(base, ext);
  }
}

function limpiarRestos(base, conservarExt) {
  try {
    const prefijo = path.basename(base) + '.';
    for (const f of fs.readdirSync(os.tmpdir())) {
      if (!f.startsWith(prefijo)) continue;
      if (conservarExt && f.endsWith('.' + conservarExt)) continue;
      try { fs.unlinkSync(path.join(os.tmpdir(), f)); } catch (_) {}
    }
  } catch (_) {}
}

// ---------- Ayudas para dvyerapi.js ----------
function esRutaLocal(valor) {
  return typeof valor === 'string' && path.isAbsolute(valor) && path.basename(valor).startsWith('play_ytd_');
}

function leerYBorrar(ruta) {
  const buffer = fs.readFileSync(ruta);
  try { fs.unlinkSync(ruta); } catch (_) {}
  return buffer;
}

// Prueba rapida (para .apistatustest): resuelve el primer resultado de una busqueda
// y pide sus formatos de audio, SIN descargar nada.
async function probar() {
  const args = [...(await argsBase()), '--simulate', '--print', '%(title)s', '-f', 'bestaudio', '--', 'ytsearch1:musica'];
  const { stdout } = await ejecutar(args, 45 * 1000);
  return stdout.trim().split('\n')[0] || 'ok';
}

module.exports = { buscar, descargar, esRutaLocal, leerYBorrar, urlYoutubeValida, probar, cacheEstado, cacheBorrarTodo, idDeUrl };
