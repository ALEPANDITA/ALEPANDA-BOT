'use strict';
// PARCHE-CHATGLOBAL: chat en vivo entre todos los que entraron a la pagina con su numero de WhatsApp.
// En vivo con Server-Sent Events (SSE): sin librerias nuevas, el navegador reconecta solo si se corta.
// Se engancha en lib/webpanel.js dentro de api(), pasando a este modulo el "q" (quien pregunta, ya resuelto) y "b" (el POST ya leido).
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const ARCH = path.join(__dirname, '..', 'database', 'web-chat-global.json');
const ARCH_MUTES = path.join(__dirname, '..', 'database', 'web-chat-mutes.json');
const MAX_GUARDADOS = 300, MAX_LARGO = 400, HISTORIAL = 80;

function leerJson(f, def) { try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return d == null ? def : d; } catch (_) { return def; } }
let guardarT = null;
function guardarMsgs() {
  clearTimeout(guardarT);
  guardarT = setTimeout(() => { try { fs.mkdirSync(path.dirname(ARCH), { recursive: true }); const t = ARCH + '.tmp'; fs.writeFileSync(t, JSON.stringify(mensajes)); fs.renameSync(t, ARCH); } catch (e) { console.error('[webchat] no pude guardar', e.message); } }, 250);
  if (guardarT.unref) guardarT.unref();
}
function guardarMutes() { try { fs.mkdirSync(path.dirname(ARCH_MUTES), { recursive: true }); fs.writeFileSync(ARCH_MUTES, JSON.stringify(mutes)); } catch (e) { console.error('[webchat] no pude guardar mutes', e.message); } }

let mensajes = leerJson(ARCH, []); if (!Array.isArray(mensajes)) mensajes = [];
const ARCH_CFG = path.join(__dirname, '..', 'database', 'web-chat-config.json');
function ttlMin() { const c = leerJson(ARCH_CFG, {}); const m = Number(c.ttl_min); return c.ttl_min === 0 ? 0 : (m > 0 ? m : 30); }
function purgar(avisar) {
  const t = ttlMin() * 60000; if (!t) return;
  const lim = Date.now() - t, viejos = mensajes.filter((m) => (m.ts || 0) < lim);
  if (!viejos.length) return;
  mensajes = mensajes.filter((m) => (m.ts || 0) >= lim); guardarMsgs();
  if (avisar) for (const v of viejos) difundir('borrado', { id: v.id });
}
purgar(false); setInterval(() => purgar(true), 30000).unref();
let mutes = leerJson(ARCH_MUTES, {}); if (!mutes || typeof mutes !== 'object') mutes = {};
const muteado = (numero) => !!(mutes[numero] && mutes[numero] > Date.now());

// ---- clientes SSE conectados: se les manda cada mensaje/borrado nuevo en cuanto pasa ----
const clientes = new Set();
const enLinea = new Map(); // res -> numero (para saber quien esta conectado)
function difundir(evento, datos) {
  const linea = `event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`;
  for (const res of clientes) { try { res.write(linea); } catch (_) { clientes.delete(res); } }
}

// ---- limite: no mas de 6 mensajes cada 10s por numero, ni mas de 10 por IP (frena flood sin pedirle nada a quien escribe normal) ----
const ventanas = new Map();
function limite(clave, max, ms) {
  const ahora = Date.now(), l = (ventanas.get(clave) || []).filter((t) => ahora - t < ms);
  if (l.length >= max) { ventanas.set(clave, l); return false; }
  l.push(ahora); ventanas.set(clave, l); return true;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of ventanas) { const f = v.filter((t) => a - t < 60000); if (f.length) ventanas.set(k, f); else ventanas.delete(k); } }, 60000).unref();

function nombreDe(numero) {
  try { const db0 = require('./db'), db = db0.leerDB(), u = db0.getUsuario(db, numero + '@s.whatsapp.net'); return (u && (u.nombre || (u.registro && u.registro.nombre))) || null; } catch (_) { return null; }
}
function esOwner(numero) { try { return require('./webauth').esOwnerWeb(numero); } catch (_) { return false; } }

// ---- PARCHE-CHATGLOBAL-BOT: miembros del chat (para el @) y comandos del bot dentro del chat ----
const ARCH_MIEMBROS = path.join(__dirname, '..', 'database', 'web-chat-miembros.json');
let miembros = leerJson(ARCH_MIEMBROS, {}); if (!miembros || typeof miembros !== 'object' || Array.isArray(miembros)) miembros = {};
for (const m of mensajes) if (m.numero && m.numero !== 'bot' && !miembros[m.numero]) miembros[m.numero] = { nombre: m.nombre || null, ultimo: m.ts || 0 };
let guardaM = null;
function anotar(numero) {
  if (!numero) return; const n = String(numero), prev = miembros[n] || {};
  miembros[n] = { nombre: nombreDe(n) || prev.nombre || null, ultimo: Date.now() };
  clearTimeout(guardaM); guardaM = setTimeout(() => { try { fs.mkdirSync(path.dirname(ARCH_MIEMBROS), { recursive: true }); fs.writeFileSync(ARCH_MIEMBROS, JSON.stringify(miembros)); } catch (_) { /* sin guardar */ } }, 1000);
  if (guardaM.unref) guardaM.unref();
}
function listaMiembros() {
  const on = new Set(enLinea.values());
  return Object.entries(miembros).map(([numero, m]) => ({ numero, nombre: m.nombre || nombreDe(numero), en_linea: on.has(numero), ultimo: m.ultimo || 0 }))
    .sort((a, b) => (b.en_linea - a.en_linea) || (b.ultimo - a.ultimo)).slice(0, 200);
}
const esComando = (t) => /^[.!#/]\S/.test(t);
async function correrComando(q, texto) {
  let r;
  try {
    const WP = require('./webpanel');
    if (!limite('cmd:' + q.numero, 6, 60000)) r = { salida: [{ tipo: 'texto', texto: '⏳ Muchos comandos seguidos, espera un momento.' }] };
    else {
      const menc = [...new Set((texto.match(/@(\d{8,15})/g) || []).map((x) => x.slice(1)))].slice(0, 5);
      r = await WP.ejecutar(texto.slice(0, 300), q, menc);
    }
  } catch (e) { r = { salida: [{ tipo: 'texto', texto: 'Error: ' + e.message }] }; }
  const msg = { id: crypto.randomBytes(8).toString('hex'), numero: 'bot', bot: true, nombre: 'ALEPANDA', para: q.numero, paraNombre: nombreDe(q.numero), nsfw: !!(r && r.nsfw), salida: (r && r.salida) || [], t: '', ts: Date.now() };
  mensajes.push(msg); if (mensajes.length > MAX_GUARDADOS) mensajes = mensajes.slice(-MAX_GUARDADOS);
  guardarMsgs(); difundir('msg', msg);
}

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

// manejar(req, res, ruta, ip, q, b): q = quien pregunta (de quien() en webpanel.js), b = el cuerpo POST ya leido (no se vuelve a leer aqui)
async function manejar(req, res, ruta, ip, q, b) {
  if (!ruta.startsWith('/api/global/')) return false;

  if (ruta === '/api/global/miembros' && req.method === 'GET') { if (!q || !q.numero) { json(res, 401, { error: 'Entra con tu número primero.' }); return true; } json(res, 200, { miembros: listaMiembros() }); return true; }

  if (ruta === '/api/global/historial' && req.method === 'GET') { purgar(true); json(res, 200, { mensajes: mensajes.slice(-HISTORIAL), ttl_min: ttlMin() }); return true; }

  if (ruta === '/api/global/stream' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    clientes.add(res);
    if (q && q.numero) { enLinea.set(res, q.numero); anotar(q.numero); }
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) { clearInterval(ping); clientes.delete(res); } }, 25000);
    req.on('close', () => { clearInterval(ping); clientes.delete(res); enLinea.delete(res); });
    return true;
  }

  if (ruta === '/api/global/enviar' && req.method === 'POST') {
    if (!q || !q.numero) { json(res, 401, { error: 'Entra con tu número primero.' }); return true; }
    if (muteado(q.numero)) { json(res, 403, { error: 'Un owner te silenció en el chat global.' }); return true; }
    if (!limite('env:' + q.numero, 6, 10000) || !limite('ip:' + ip, 10, 10000)) { json(res, 429, { error: 'Más despacio 🙂' }); return true; }
    const texto = String((b && b.texto) || '').trim().slice(0, MAX_LARGO);
    if (!texto) { json(res, 400, { error: 'Escribe algo.' }); return true; }
    const msg = { id: crypto.randomBytes(8).toString('hex'), numero: q.numero, nombre: nombreDe(q.numero), owner: esOwner(q.numero), t: texto, ts: Date.now() };
    mensajes.push(msg); if (mensajes.length > MAX_GUARDADOS) mensajes = mensajes.slice(-MAX_GUARDADOS);
    guardarMsgs(); difundir('msg', msg); anotar(q.numero);
    if (esComando(texto)) correrComando(q, texto).catch((e) => console.error('[webchat] comando:', e.message));
    json(res, 200, { ok: true }); return true;
  }

  if (ruta === '/api/global/borrar' && req.method === 'POST') {
    if (!q || !esOwner(q.numero)) { json(res, 403, { error: 'Solo owners pueden borrar mensajes.' }); return true; }
    const id = String((b && b.id) || '');
    const antes = mensajes.length;
    mensajes = mensajes.filter((m) => m.id !== id);
    if (mensajes.length !== antes) { guardarMsgs(); difundir('borrado', { id }); }
    json(res, 200, { ok: true }); return true;
  }

  if (ruta === '/api/global/mutear' && req.method === 'POST') {
    if (!q || !esOwner(q.numero)) { json(res, 403, { error: 'Solo owners pueden silenciar.' }); return true; }
    const numero = String((b && b.numero) || '').replace(/\D/g, '');
    if (!numero) { json(res, 400, { error: 'Número inválido.' }); return true; }
    if (b && b.accion === 'quitar') delete mutes[numero];
    else { const min = Number(b && b.minutos) > 0 ? Number(b.minutos) : 30; mutes[numero] = Date.now() + min * 60000; }
    guardarMutes(); json(res, 200, { ok: true, hasta: mutes[numero] || null }); return true;
  }

  return false;
}

module.exports = { manejar };
