// PARCHE-OWNER-REVISION aplicado (owner = numero exacto)
// PARCHE-WEBLOGIN: login de la pagina por WhatsApp (el bot MANDA el codigo), links personales que entran directo,
// usuarios de la pagina guardados en el VPS y owners de la pagina. Se engancha a lib/webpanel.js con 4 lineas.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'database');
const ARCH_USR = path.join(DIR, 'web-usuarios.json');      // { usuarios:{numero:{...}}, owners:[numero], links:{hash:{numero,jid,exp}} }
const ARCH_SES = path.join(DIR, 'web-sesiones-usr.json');  // token -> { numero, jid, exp }
const ARCH_OWN = path.join(DIR, 'web-sesiones-owner.json'); // token -> exp
const DIAS_SESION = 90;
const DIAS_LINK = 7;
const MAX_LINKS = 3;
const WEB_URL = () => (process.env.WEB_URL || 'https://alepandabot.duckdns.org').replace(/\/+$/, '');

const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const ult10 = (n) => String(n || '').replace(/\D/g, '').slice(-10);
// PARCHE-OWNER-REVISION: dos numeros son el mismo solo si son IGUALES completos (52 y 521 de Mexico cuentan como el mismo; otro pais, no).
const canon = (n) => { const d = String(n || '').replace(/\D/g, ''); return /^521\d{10}$/.test(d) ? '52' + d.slice(3) : d; };
const mismoNum = (a, b) => { const x = canon(a), y = canon(b); return !!x && x === y; };
const numeroDe = (id) => String(id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function leerJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return def; } }
function escribirJson(f, obj) { try { fs.mkdirSync(DIR, { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(obj)); fs.renameSync(t, f); } catch (e) { console.error('[webauth] no pude guardar', path.basename(f), e.message); } }

// ---- mapas que sobreviven a reinicios (webpanel.js los usa en lugar de new Map()) ----
// Las llaves se guardan como sha256 del token: si alguien lee el archivo no puede usar las sesiones.
// Las sesiones viejas (token en claro, 48 caracteres) se convierten solas al cargar.
const hashTok = (t) => (/^[a-f0-9]{64}$/.test(String(t)) ? String(t) : sha(t));
class MapaPersistente extends Map {
  constructor(archivo) {
    super();
    this._archivo = archivo; this._t = null;
    const ahora = Date.now();
    for (const [k, v] of Object.entries(leerJson(archivo, {}))) {
      const exp = typeof v === 'number' ? v : v && v.exp;
      if (exp > ahora) super.set(k.length === 64 ? k : sha(k), v);
    }
  }
  _guardar() { clearTimeout(this._t); this._t = setTimeout(() => escribirJson(this._archivo, Object.fromEntries(this)), 300); if (this._t.unref) this._t.unref(); }
  get(k) { return super.get(sha(k)); }
  has(k) { return super.has(sha(k)); }
  set(k, v) { super.set(sha(k), v); this._guardar(); return this; }
  delete(k) { const r = super.delete(sha(k)); this._guardar(); return r; }
  borrarHash(h) { const r = super.delete(h); this._guardar(); return r; }
  tocar() { this._guardar(); }
}
let mapaUsr = null; let mapaOwn = null;
const mapaUsuarios = () => (mapaUsr || (mapaUsr = new MapaPersistente(ARCH_SES)));
const mapaOwner = () => (mapaOwn || (mapaOwn = new MapaPersistente(ARCH_OWN)));

// ---- usuarios de la pagina ----
function datos() { const d = leerJson(ARCH_USR, {}); d.usuarios = d.usuarios || {}; d.owners = d.owners || []; d.links = d.links || {}; return d; }
const guardarDatos = (d) => escribirJson(ARCH_USR, d);

function esOwnerBot(numero) {
  try {
    const cfg = require('./config').leerConfig();
    const lista = [require('./superowner').SUPER_OWNER, cfg.mainOwner, ...(cfg.owners || [])];
    if (lista.some((o) => mismoNum(o, numero))) return true;
  } catch (_) { /* sin config */ }
  return false;
}
const esOwnerWeb = (numero) => esOwnerBot(numero) || datos().owners.some((o) => mismoNum(o, numero));

// ---- WhatsApp ----
let sock = null;
const setSock = (s) => { sock = s; };

// Devuelve el jid REAL de WhatsApp de un numero (o null si no existe en WhatsApp)
async function resolverJid(numero) {
  const n = numeroDe(numero);
  const variantes = [n];
  if (/^521\d{10}$/.test(n)) variantes.push('52' + n.slice(3)); else if (/^52\d{10}$/.test(n)) variantes.push('521' + n.slice(2));
  for (const v of variantes) {
    try {
      const r = await Promise.race([sock.onWhatsApp(v), new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), 8000))]);
      const hit = Array.isArray(r) && r.find((x) => x && x.exists);
      if (hit) { const destino = v + '@s.whatsapp.net'; console.log('[webauth] numero pedido:', n, '-> enviando a', destino, hit.jid && hit.jid !== destino ? `(onWhatsApp devolvio ${hit.jid}, SE IGNORA)` : ''); return destino; }
    } catch (e) { console.error('[webauth] onWhatsApp', v, e.message); }
  }
  return null;
}
async function mandar(numero, textos) {
  if (!sock) throw new Error('El bot no esta conectado a WhatsApp ahora mismo.');
  const jid = await resolverJid(numero);
  if (!jid) throw new Error('No encontre ese numero en WhatsApp.');
  for (let i = 0; i < textos.length; i++) { await sock.sendMessage(jid, { text: textos[i] }); if (i < textos.length - 1) await esperar(900); }
  return jid;
}

// ---- cuentas ----
// Crea (si no existe) la cuenta del bot y la de la pagina. Si trae nombre+edad+sexo la deja registrada igual que .registrar.
function asegurarCuenta(numero, { nombre, texto } = {}) {
  const n = numeroDe(numero);
  const db0 = require('./db');
  const db = db0.leerDB();
  const jidPN = n + '@s.whatsapp.net';
  const clave = db0.claveCanonica(db, jidPN);
  const u = db0.getUsuario(db, jidPN);
  let registrado = false;
  try {
    const R = require('./registro');
    if (texto) {
      const p = R.parsearRegistro(texto);
      if (p.ok) {
        u.registro = { nombre: p.nombre, edad: p.edad, sexo: p.sexo, fecha: Date.now(), actualizadoEn: Date.now() };
        u.genero = p.sexo; u.nombre = u.nombre || p.nombre; registrado = true;
        if (!db.registroIndice || typeof db.registroIndice !== 'object') db.registroIndice = {};
        db.registroIndice[n] = clave;
      } else if (!nombre) nombre = R.limpiarNombre(texto);
    }
    if (nombre && !u.nombre) u.nombre = R.limpiarNombre(nombre) || nombre;
    registrado = registrado || R.estaRegistrado(u);
  } catch (_) { if (nombre && !u.nombre) u.nombre = nombre; }
  db0.guardarDB(db);
  const d = datos();
  if (!d.usuarios[n]) d.usuarios[n] = { creado: Date.now() };
  d.usuarios[n].jid = clave; d.usuarios[n].ultimo = Date.now();
  guardarDatos(d);
  return { numero: n, jid: clave, nombre: u.nombre || null, registrado };
}

// ---- links personales: entran directo, sin codigo ----
function crearLink(numero) {
  const n = numeroDe(numero);
  const d = datos();
  const cuenta = d.usuarios[n] || null;
  const jid = (cuenta && cuenta.jid) || n + '@s.whatsapp.net';
  const token = crypto.randomBytes(24).toString('hex');
  const ahora = Date.now();
  for (const [h, l] of Object.entries(d.links)) if (l.exp < ahora) delete d.links[h];
  const suyos = Object.entries(d.links).filter(([, l]) => l.numero === n).sort((a, b) => a[1].creado - b[1].creado);
  while (suyos.length >= MAX_LINKS) delete d.links[suyos.shift()[0]];
  d.links[sha(token)] = { numero: n, jid, creado: ahora, exp: ahora + DIAS_LINK * 86400000 };
  guardarDatos(d);
  return WEB_URL() + '/entrar/' + token;
}
function revocar(numero) {
  const n = numeroDe(numero); const d = datos();
  for (const [h, l] of Object.entries(d.links)) if (l.numero === n) delete d.links[h];
  guardarDatos(d);
  for (const [h, s] of mapaUsuarios()) if (s && s.numero === n) mapaUsuarios().borrarHash(h);
}

// Crea las sesiones (usuario y, si es owner, panel) y devuelve las cookies a poner
function nombreDispositivo(req) {
  const ua = String((req && req.headers && req.headers['user-agent']) || '');
  const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Dispositivo';
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return so + ' - ' + nav;
}
function abrirSesion(req, numero, jid) {
  const n = numeroDe(numero);
  const seguro = String(req.headers['x-forwarded-proto'] || '') === 'https' ? '; Secure' : '';
  // si este navegador ya tenia una sesion (de esta u otra cuenta), se cierra: un navegador = una cuenta
  const previo = cookieDe(req, 'st');
  if (previo) mapaUsuarios().delete(previo);
  const tok = crypto.randomBytes(24).toString('hex');
  const ahora0 = Date.now();
  mapaUsuarios().set(tok, { numero: n, jid, exp: ahora0 + DIAS_SESION * 86400000, creado: ahora0, ultimo: ahora0, disp: nombreDispositivo(req) });
  const c = [`st=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DIAS_SESION * 86400}${seguro}`];
  if (esOwnerWeb(n)) {
    console.log('[webauth] sesion de OWNER abierta para +' + n);
    const wt = crypto.randomBytes(24).toString('hex');
    mapaOwner().set(wt, Date.now() + 30 * 86400000);
    c.push(`wt=${wt}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 86400}${seguro}`);
  }
  return c;
}

// ---- codigos que el BOT manda por WhatsApp ----
const tickets = new Map(); // ticket -> { numero, hash, exp, intentos }
const ventanas = new Map();
function limite(clave, max, ms) {
  const ahora = Date.now(); const l = (ventanas.get(clave) || []).filter((t) => ahora - t < ms);
  if (l.length >= max) { ventanas.set(clave, l); return false; }
  l.push(ahora); ventanas.set(clave, l); return true;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of tickets) if (v.exp < a) tickets.delete(k); for (const [k, v] of ventanas) { const f = v.filter((t) => a - t < 86400000); if (f.length) ventanas.set(k, f); else ventanas.delete(k); } }, 60000).unref();

function normalizar(t) {
  let n = String(t || '').replace(/\D/g, '');
  if (n.length === 10) n = '52' + n;
  return n.length >= 10 && n.length <= 15 ? n : null;
}
async function pedirCodigo(numeroCrudo, ip) {
  const n = normalizar(numeroCrudo);
  if (!n) return { status: 400, error: 'Escribe tu numero con codigo de pais. Ej: 5217712345678' };
  if (!limite('ip:' + ip, 8, 3600000) || !limite('num:' + ult10(n), 3, 3600000) || !limite('global', 60, 86400000)) return { status: 429, error: 'Pediste muchos codigos. Intenta mas tarde.' };
  const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const ticket = crypto.randomBytes(16).toString('hex');
  let real = n;
  try {
    const jid = await mandar(n, ['🐼 *ALEPANDA BOT*\nEste es tu código para entrar a la página. Vale 5 minutos. Copia el mensaje de abajo 👇 y pégalo en la página.', codigo]);
    real = numeroDe(jid) || n;
    console.log('[webauth] codigo enviado a', jid);
  } catch (e) {
    console.error('[webauth] no se pudo mandar el codigo a', n, '-', e.message);
    return { status: /conectado/.test(e.message) ? 503 : 404, error: e.message };
  }
  tickets.set(ticket, { numero: real, hash: sha(ticket + codigo), exp: Date.now() + 300000, intentos: 0 });
  return { status: 200, ok: true, ticket, enviadoA: '+' + n.slice(0, 2) + ' ••••••' + n.slice(-4) };
}
// Entrar con un toque: el bot manda un link personal por WhatsApp (solo llega al dueño del numero)
async function pedirLink(numeroCrudo, ip) {
  const n = normalizar(numeroCrudo);
  if (!n) return { status: 400, error: 'Escribe tu numero con codigo de pais. Ej: 5217712345678' };
  if (!limite('ip:' + ip, 8, 3600000) || !limite('num:' + ult10(n), 3, 3600000) || !limite('global', 60, 86400000)) return { status: 429, error: 'Pediste muchos links. Intenta mas tarde.' };
  try {
    const jid = await resolverJid(n);
    if (!sock) throw new Error('El bot no esta conectado a WhatsApp ahora mismo.');
    if (!jid) throw new Error('No encontre ese numero en WhatsApp.');
    const link = crearLink(numeroDe(jid));
    await mandar(numeroDe(jid), ['🐼 *ALEPANDA BOT*\nToca este link para entrar a tu cuenta en la página. No lo compartas: quien lo tenga entra como tú.', link]);
    console.log('[webauth] link enviado a', jid);
    return { status: 200, ok: true, enviadoA: '+' + n.slice(0, 2) + ' ••••••' + n.slice(-4) };
  } catch (e) {
    console.error('[webauth] no se pudo mandar el link a', n, '-', e.message);
    return { status: /conectado/.test(e.message) ? 503 : 404, error: e.message };
  }
}
function verificarCodigo(ticket, codigo) {
  const t = tickets.get(String(ticket || ''));
  if (!t || t.exp < Date.now()) return { error: 'El código venció. Pide uno nuevo.' };
  if (++t.intentos > 5) { tickets.delete(ticket); return { error: 'Demasiados intentos. Pide un código nuevo.' }; }
  const a = Buffer.from(t.hash), b = Buffer.from(sha(ticket + String(codigo || '').replace(/\D/g, '')));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { error: 'Código incorrecto.' };
  tickets.delete(ticket);
  return { numero: t.numero };
}

// ---- recordar el dispositivo: cada visita renueva la sesion (90 dias desde la ultima vez que entras) ----
function sesionDe(req) {
  const t = cookieDe(req, 'st');
  const s = t && mapaUsuarios().get(t);
  return s && s.exp > Date.now() ? { token: t, ses: s } : null;
}
// Devuelve la cookie renovada si hace falta (maximo una vez cada 10 minutos para no escribir el archivo todo el tiempo)
function renovar(req) {
  const x = sesionDe(req);
  if (!x) return null;
  const ahora = Date.now();
  if (ahora - (x.ses.ultimo || 0) < 600000) return null;
  x.ses.ultimo = ahora; x.ses.exp = ahora + DIAS_SESION * 86400000;
  mapaUsuarios().tocar();
  const seguro = String(req.headers['x-forwarded-proto'] || '') === 'https' ? '; Secure' : '';
  return `st=${x.token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DIAS_SESION * 86400}${seguro}`;
}
const cachePerfil = new Map();
function perfilWeb(numero) {
  const n = numeroDe(numero); const c = cachePerfil.get(n);
  if (c && Date.now() - c.t < 60000) return c.v;
  let v = { nombre: null, registrado: false };
  try {
    const db0 = require('./db'); const db = db0.leerDB(); const u = db0.getUsuario(db, n + '@s.whatsapp.net');
    v = { nombre: (u && (u.nombre || (u.registro && u.registro.nombre))) || null, registrado: !!(u && u.registro && u.registro.edad) };
  } catch (_) { /* sin base */ }
  cachePerfil.set(n, { t: Date.now(), v });
  return v;
}
function dispositivosDe(numero, tokenActual) {
  const n = numeroDe(numero); const actual = tokenActual ? sha(tokenActual) : '';
  const lista = [];
  for (const [h, s] of mapaUsuarios()) if (s && s.numero === n && s.exp > Date.now()) lista.push({ id: h.slice(0, 16), nombre: s.disp || 'Dispositivo', creado: s.creado || null, ultimo: s.ultimo || s.creado || null, actual: h === actual });
  return lista.sort((a, b) => (b.actual - a.actual) || ((b.ultimo || 0) - (a.ultimo || 0)));
}
function cerrarDispositivos(numero, tokenActual, id) {
  const n = numeroDe(numero); const actual = tokenActual ? sha(tokenActual) : ''; let k = 0;
  for (const [h, s] of [...mapaUsuarios()]) {
    if (!s || s.numero !== n) continue;
    if (id === 'otros' ? h !== actual : h.slice(0, 16) === id) { mapaUsuarios().borrarHash(h); k++; }
  }
  return k;
}

// ---- HTTP ----
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src * data: blob:; media-src * blob:; connect-src 'self'";
const cookieDe = (req, n) => (new RegExp('(?:^|; )' + n + '=([A-Za-z0-9]*)').exec(req.headers.cookie || '') || [])[1];
const json = (res, code, obj, cookies) => { const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }; if (cookies) h['Set-Cookie'] = cookies; res.writeHead(code, h); res.end(JSON.stringify(obj)); };
const leerBody = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 20000) { req.destroy(); ok({}); } }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch (_) { ok({}); } }); req.on('error', () => ok({})); });
const esOwnerReq = (req) => { const t = cookieDe(req, 'wt'); const e = t && mapaOwner().get(t); return !!(e && e > Date.now()); };
const paginaMsg = (titulo, texto) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALEPANDA BOT</title><link rel="stylesheet" href="/style.css"></head><body><header>🐼 <span>ALEPANDA BOT</span></header><main><div class="card"><b>${titulo}</b><p class="m">${texto}</p><a class="b p" href="/">Ir a la página</a></div></main></body></html>`;

function paginaOwners() {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owners · ALEPANDA BOT</title><link rel="stylesheet" href="/style.css"></head><body><header>🐼 <span>ALEPANDA BOT · Owners</span></header><main><div class="card"><b>Owners de la página</b><p class="m">Pueden abrir el panel de owner. Solo los owners del bot pueden agregar o quitar.</p><div id="l" class="m">Cargando…</div><div class="row"><input id="n" placeholder="Número con lada, ej: 5217712345678"><button class="b p" id="a">Dar owner</button></div><div id="e" class="m"></div><a class="b" href="/">← Volver</a></div></main><script src="/owners.js"></script></body></html>`;
}
const JS_OWNERS = `const $=s=>document.querySelector(s),esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=(b)=>fetch('/api/web/owners',b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}).then(r=>r.json());
async function ver(){const d=await api();if(d.error){$('#l').textContent=d.error;return}
$('#l').innerHTML=d.owners.map(o=>'<div class="row" style="justify-content:space-between;align-items:center"><span>+'+esc(o.numero)+' <span class="m">'+(o.fijo?'(owner del bot)':'')+'</span></span>'+(o.fijo||!d.puedeEditar?'':'<button class="b" data-n="'+esc(o.numero)+'">Quitar</button>')+'</div>').join('')||'Nadie todavía.';
document.querySelectorAll('button[data-n]').forEach(b=>b.onclick=async()=>{const r=await api({numero:b.dataset.n,accion:'quitar'});$('#e').textContent=r.error||'';ver()})}
$('#a').onclick=async()=>{const r=await api({numero:$('#n').value,accion:'add'});$('#e').textContent=r.error||'';$('#n').value='';ver()};ver();`;

async function manejar(req, res, ruta, ip) {
  const metodo = req.method;
  // static nuevos
  if (metodo === 'GET' && ruta === '/entrar.js') { res.writeHead(200, { 'Content-Type': 'text/javascript', 'Content-Security-Policy': CSP }); res.end(fs.readFileSync(path.join(__dirname, '..', 'web', 'entrar.js'))); return true; }
  if (metodo === 'GET' && ruta === '/owners.js') { res.writeHead(200, { 'Content-Type': 'text/javascript', 'Content-Security-Policy': CSP }); res.end(JS_OWNERS); return true; }
  if (metodo === 'GET' && ruta === '/owners') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP }); res.end(paginaOwners()); return true; }
  // link personal
  if (metodo === 'GET' && ruta.startsWith('/entrar/')) {
    const token = ruta.slice(8).replace(/[^a-f0-9]/g, '');
    const d = datos(); const l = d.links[sha(token)];
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!l || l.exp < Date.now() || !token) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP }); res.end(paginaMsg('Link no válido', 'Este link venció o ya no sirve. Escríbele <b>.web</b> al bot por WhatsApp y te manda uno nuevo.')); return true; }
    let jidSes = l.jid;
    try { if (!datos().usuarios[l.numero]) jidSes = asegurarCuenta(l.numero).jid || jidSes; } catch (_) { /* sigue con el jid del link */ }
    const cookies = abrirSesion(req, l.numero, jidSes);
    res.writeHead(302, { Location: '/', 'Set-Cookie': cookies, 'Cache-Control': 'no-store' }); res.end(); return true;
  }
  if (!ruta.startsWith('/api/web/')) return false;
  if (ruta === '/api/web/dispositivos') {
    const x = sesionDe(req);
    if (!x) { json(res, 401, { error: 'Entra con tu número primero.' }); return true; }
    if (metodo === 'POST') {
      const b = await leerBody(req);
      const k = cerrarDispositivos(x.ses.numero, x.token, String(b.id || ''));
      json(res, 200, { ok: true, cerrados: k, dispositivos: dispositivosDe(x.ses.numero, mapaUsuarios().get(x.token) ? x.token : '') }); return true;
    }
    json(res, 200, { dispositivos: dispositivosDe(x.ses.numero, x.token) }); return true;
  }
  if (ruta === '/api/web/perfil') {
    const x = sesionDe(req);
    if (!x) { json(res, 200, { numero: null }); return true; }
    const p = perfilWeb(x.ses.numero);
    json(res, 200, { numero: x.ses.numero, nombre: p.nombre, registrado: p.registrado, owner: esOwnerWeb(x.ses.numero), dispositivo: x.ses.disp || 'Dispositivo', desde: x.ses.creado || null }); return true;
  }
  if (ruta === '/api/web/codigo' && metodo === 'POST') {
    const b = await leerBody(req); const r = await pedirCodigo(b.numero, ip);
    json(res, r.status, r.ok ? { ok: true, ticket: r.ticket, enviadoA: r.enviadoA } : { error: r.error }); return true;
  }
  if (ruta === '/api/web/link' && metodo === 'POST') {
    const b = await leerBody(req); const r = await pedirLink(b.numero, ip);
    json(res, r.status, r.ok ? { ok: true, enviadoA: r.enviadoA } : { error: r.error }); return true;
  }
  if (ruta === '/api/web/verificar' && metodo === 'POST') {
    if (!limite('ver:' + ip, 30, 3600000)) { json(res, 429, { error: 'Demasiados intentos.' }); return true; }
    const b = await leerBody(req); const v = verificarCodigo(b.ticket, b.codigo);
    if (v.error) { json(res, 400, { error: v.error }); return true; }
    const c = asegurarCuenta(v.numero);
    json(res, 200, { ok: true, owner: esOwnerWeb(v.numero) }, abrirSesion(req, c.numero, c.jid)); return true;
  }
  if (ruta === '/api/web/owners') {
    if (!esOwnerReq(req)) { json(res, 401, { error: 'Solo para owners. Entra a la página con tu número.' }); return true; }
    const sesion = (() => { const s = mapaUsuarios().get(cookieDe(req, 'st')); return s && s.exp > Date.now() ? s : null; })();
    const puedeEditar = !!(sesion && esOwnerBot(sesion.numero));
    const d = datos();
    if (metodo === 'POST') {
      if (!puedeEditar) { json(res, 403, { error: 'Solo los owners del bot pueden cambiar esto.' }); return true; }
      const b = await leerBody(req); const n = normalizar(b.numero);
      if (!n) { json(res, 400, { error: 'Número inválido.' }); return true; }
      if (b.accion === 'quitar') d.owners = d.owners.filter((o) => !mismoNum(o, n));
      else if (!d.owners.some((o) => mismoNum(o, n))) d.owners.push(n);
      guardarDatos(d);
    }
    let fijos = [];
    try { const cfg = require('./config').leerConfig(); fijos = [require('./superowner').SUPER_OWNER, cfg.mainOwner, ...(cfg.owners || [])]; } catch (_) { /* sin config */ }
    const vistos = new Set(); const lista = [];
    for (const o of fijos.filter(Boolean)) { const n = numeroDe(o); if (!vistos.has(canon(n))) { vistos.add(canon(n)); lista.push({ numero: n, fijo: true }); } }
    for (const o of datos().owners) if (!vistos.has(canon(o))) { vistos.add(canon(o)); lista.push({ numero: o, fijo: false }); }
    json(res, 200, { owners: lista, puedeEditar }); return true;
  }
  json(res, 404, { error: 'No encontrado' }); return true;
}

// ---- comando .web ----
function numeroDeArgs(args) {
  for (const a of args) { const d = String(a).replace(/\D/g, ''); if (d.length >= 8 && d.length <= 15 && !/[a-zA-Z]/.test(String(a).replace(/[+\-() ]/g, ''))) return { numero: d, resto: args.filter((x) => x !== a) }; }
  return { numero: null, resto: args };
}
async function comando(socket, jid, msg, { prefix, args }) {
  if (socket) sock = socket;
  const responder = (t) => socket.sendMessage(jid, { text: t }, { quoted: msg });
  const crudo = msg.key.participant || msg.key.remoteJid;
  let real = crudo;
  try { real = (await require('./identidad').resolverJidReal(socket, crudo, null)) || crudo; } catch (_) { /* se queda con el crudo */ }
  const miNumero = numeroDe(real);
  const sub = String(args[0] || '').toLowerCase();
  const esGrupo = String(jid).endsWith('@g.us');
  let soyOwner = false;
  try { soyOwner = await require('./permisos').esOwnerBot(socket, require('./config').leerConfig(), msg); } catch (_) { soyOwner = esOwnerBot(miNumero); }

  const aMiPrivado = async (textos) => { // los links NUNCA se mandan a un grupo
    const dest = await resolverJid(miNumero).catch(() => null) || (String(real).endsWith('@s.whatsapp.net') ? real : null);
    if (!dest) return false;
    for (let i = 0; i < textos.length; i++) { await socket.sendMessage(dest, { text: textos[i] }); if (i < textos.length - 1) await esperar(700); }
    return true;
  };

  // .web  /  .web link  /  .web reiniciar  -> tu link personal
  if (!args.length || sub === 'link' || sub === 'reiniciar') {
    if (!miNumero) return responder('No pude saber tu número.');
    if (sub === 'reiniciar') revocar(miNumero);
    asegurarCuenta(miNumero, { nombre: msg.pushName });
    const link = crearLink(miNumero);
    const ok = await aMiPrivado([`🌐 *Tu link personal de ALEPANDA BOT*\nEntra directo a tu cuenta, sin códigos. No lo compartas: quien lo tenga entra como tú.\n(Si se filtra, escribe *${prefix}web reiniciar*)`, link]);
    if (!ok) return responder('No pude mandarte el link por privado. Escríbeme primero por privado y vuelve a intentar.');
    return responder(esGrupo ? '📩 Te mandé tu link personal por privado.' : '✅ Listo, te lo mandé arriba.');
  }

  if (!['entrar', 'owner', 'quitarowner', 'usuarios'].includes(sub)) return responder(`Uso:\n*${prefix}web* → link de la página\n*${prefix}web link* → tu link personal (por privado)\n*${prefix}web reiniciar* → link nuevo (el anterior deja de servir)${soyOwner ? `\n\nOwner:\n*${prefix}web entrar <número> [nombre edad sexo]* → registra y te da su link\n*${prefix}web entrar enviar <número> …* → además se lo manda a esa persona\n*${prefix}web owner <número>* / *quitarowner <número>*\n*${prefix}web usuarios*` : ''}`);
  if (!soyOwner) return responder('Ese subcomando es solo para owners.');

  if (sub === 'usuarios') {
    const d = datos(); const lista = Object.entries(d.usuarios).sort((a, b) => (b[1].ultimo || 0) - (a[1].ultimo || 0));
    return responder(`👥 *Usuarios de la página:* ${lista.length}\n` + (lista.slice(0, 15).map(([n]) => '• +' + n).join('\n') || 'Nadie todavía.') + `\n\n👑 Owners extra: ${d.owners.length ? d.owners.map((o) => '+' + o).join(', ') : 'ninguno'}`);
  }

  // objetivo: numero escrito, mencion o mensaje respondido
  const ctx = msg.message?.extendedTextMessage?.contextInfo || {};
  let { numero, resto } = numeroDeArgs(args.slice(1));
  if (!numero) {
    const idm = (ctx.mentionedJid || [])[0] || ctx.participant;
    if (idm) { let r2 = idm; try { r2 = (await require('./identidad').resolverJidReal(socket, idm, null)) || idm; } catch (_) { /* crudo */ } if (String(r2).endsWith('@s.whatsapp.net')) numero = numeroDe(r2); }
  }
  if (!numero) return responder(`Dime el número: *${prefix}web ${sub} 5217712345678*\n(o menciona/responde al usuario)`);
  numero = normalizar(numero) || numero;
  try { const jr = await resolverJid(numero); if (jr) numero = numeroDe(jr); } catch (_) { /* se queda con el escrito */ }

  if (sub === 'owner' || sub === 'quitarowner') {
    const d = datos();
    if (sub === 'owner') { if (!d.owners.some((o) => mismoNum(o, numero))) d.owners.push(numero); } else d.owners = d.owners.filter((o) => !mismoNum(o, numero));
    guardarDatos(d);
    return responder(sub === 'owner' ? `👑 +${numero} ahora es owner de la página (puede abrir el panel).` : `✅ +${numero} ya no es owner de la página.`);
  }

  // .web entrar [enviar] <numero> [nombre edad sexo]
  const enviar = args.some((x) => String(x).toLowerCase() === 'enviar');
  const textoReg = resto.filter((x) => String(x).toLowerCase() !== 'enviar').join(' ').trim();
  const c = asegurarCuenta(numero, { texto: textoReg || null });
  const link = crearLink(numero);
  const estado = c.registrado ? '✅ registrada' : '⚠️ sin edad/sexo (la persona los completa con .registrar, o repite el comando con: nombre edad sexo)';
  let lineas = [`🧾 *Cuenta de +${numero}*\nNombre: ${c.nombre || '(sin nombre)'}\nRegistro del bot: ${estado}`];
  if (enviar) {
    try {
      await mandar(numero, [`🌐 *ALEPANDA BOT*\nTe creamos tu cuenta en la página. Entra directo con este link, sin códigos. No lo compartas:`, link]);
      lineas.push('📨 Ya le mandé su link por WhatsApp.');
    } catch (e) { lineas.push('❌ No pude mandarle el link: ' + e.message); }
  }
  const dest = await resolverJid(miNumero).catch(() => null) || (String(real).endsWith('@s.whatsapp.net') ? real : null);
  if (dest) { await socket.sendMessage(dest, { text: lineas.join('\n') + `\n\n🔗 Link para entrar como esa persona (no lo compartas):\n${link}` }); return esGrupo ? responder('📩 Te mandé los datos y el link por privado.') : responder('✅ Listo. Te lo mandé arriba.'); }
  return responder(lineas.join('\n') + '\n\n(No pude mandarte el link por privado; escríbeme por privado y repite el comando.)');
}

module.exports = { renovar, sesionDe, perfilWeb, mapaUsuarios, mapaOwner, setSock, manejar, comando, pedirCodigo, verificarCodigo, asegurarCuenta, crearLink, esOwnerWeb };
