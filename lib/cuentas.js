// PARCHE-CUENTAS: gestion de TUS numeros conectados (cuenta.js) y puente seguro hacia la pagina.
// Solo el SUPER OWNER (con sesion iniciada con su numero Y sesion de owner) puede usar estas rutas.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');
const util = require('util');
const execFileAsync = util.promisify(execFile);
const { SUPER_OWNER } = require('./superowner');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'cuentas');
const REG = path.join(DIR, 'registro.json'), CFG_GLOBAL = path.join(DIR, 'config.json');
const MAX_CUENTAS = 5, CODIGO_DEFECTO = 'AP4ND4M3', PUERTO_BASE = 3201;
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: https:; media-src 'self' blob:; connect-src 'self'";

const canon = (n) => { const d = String(n || '').replace(/\D/g, ''); return /^521\d{10}$/.test(d) ? '52' + d.slice(3) : d; };
const leerReg = () => { try { const r = JSON.parse(fs.readFileSync(REG, 'utf8')); r.cuentas = r.cuentas || {}; return r; } catch (_) { return { cuentas: {} }; } };
const guardarReg = (r) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(REG, JSON.stringify(r, null, 2)); };
const cfgDe = (id) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, id, 'config.json'), 'utf8')); } catch (_) { return null; } };
const statusDe = (id) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, id, 'status.json'), 'utf8')); } catch (_) { return null; } };
// El codigo de vinculacion EXCLUSIVO tuyo (8 letras/numeros). Se cambia en cuentas/config.json: {"codigo":"XXXXXXXX"}
function codigoPropio() { try { const c = String(JSON.parse(fs.readFileSync(CFG_GLOBAL, 'utf8')).codigo || '').toUpperCase(); if (/^[A-Z0-9]{8}$/.test(c)) return c; } catch (_) { /* usa el de defecto */ } return CODIGO_DEFECTO; }

// ---- permisos ----
function autorizado(req) {
  try {
    const wa = require('./webauth');
    const sd = wa.sesionDe(req);
    if (!sd || canon(sd.ses.numero) !== canon(SUPER_OWNER)) return false;
    const m = /(?:^|; )wt=([a-f0-9]+)/.exec(req.headers.cookie || '');
    const t = m && wa.mapaOwner().get(m[1]);
    return !!(t && t > Date.now());
  } catch (_) { return false; }
}

// ---- gestion ----
async function pm2(...args) { return execFileAsync('pm2', args, { maxBuffer: 4 * 1048576 }); }
async function crear(numero, alias) {
  let n = canon(numero); if (n.length === 10) n = '52' + n;
  if (n.length < 10 || n.length > 15) throw new Error('Escribe el número con código de país. Ej: 5217712345678');
  const reg = leerReg();
  if (Object.keys(reg.cuentas).length >= MAX_CUENTAS) throw new Error('Máximo ' + MAX_CUENTAS + ' cuentas.');
  if (Object.values(reg.cuentas).some((c) => canon(c.numero) === n)) throw new Error('Ese número ya está conectado aquí.');
  const id = 'c' + Date.now().toString(36);
  const usados = new Set(Object.values(reg.cuentas).map((c) => c.puerto)); let puerto = PUERTO_BASE; while (usados.has(puerto)) puerto++;
  fs.mkdirSync(path.join(DIR, id), { recursive: true });
  fs.writeFileSync(path.join(DIR, id, 'config.json'), JSON.stringify({ puerto, clave: crypto.randomBytes(24).toString('hex'), numero: n, alias: String(alias || '').slice(0, 30), codigo: codigoPropio() }), { mode: 0o600 });
  const nombreProceso = 'cuenta-' + id;
  await pm2('start', path.join(RAIZ, 'cuenta.js'), '--name', nombreProceso, '--', id, n);
  try { await pm2('save'); } catch (_) { /* no es critico */ }
  reg.cuentas[id] = { numero: n, alias: String(alias || '').slice(0, 30), puerto, nombreProceso, creado: Date.now() };
  guardarReg(reg);
  return { id };
}
async function eliminar(id) {
  const reg = leerReg(), c = reg.cuentas[id]; if (!c) throw new Error('Esa cuenta no existe.');
  try { await pm2('delete', c.nombreProceso); await pm2('save'); } catch (_) { /* ya no existia */ }
  try { fs.rmSync(path.join(DIR, id), { recursive: true, force: true }); } catch (_) { /* sin carpeta */ }
  delete reg.cuentas[id]; guardarReg(reg);
}
async function reintentar(id) {
  const reg = leerReg(), c = reg.cuentas[id]; if (!c) throw new Error('Esa cuenta no existe.');
  try { await pm2('restart', c.nombreProceso); } catch (_) { await pm2('start', path.join(RAIZ, 'cuenta.js'), '--name', c.nombreProceso, '--', id, c.numero); }
}
async function lista() {
  const reg = leerReg(); let pm = {};
  try { pm = await require('./subbots').obtenerEstadosPM2(); } catch (_) { /* sin pm2 */ }
  return Object.entries(reg.cuentas).map(([id, c]) => {
    const st = statusDe(id) || {}; const vivo = !Object.keys(pm).length || pm[c.nombreProceso] === 'online';
    return { id, numero: c.numero, alias: c.alias || '', creado: c.creado, estado: vivo ? (st.estado || 'iniciando') : 'caida', codigo: st.estado === 'esperando_codigo' ? st.codigo || null : null, expira: st.expira || null, error: st.error || null, nombre: st.nombre || '' };
  });
}

// ---- puente HTTP ----
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const leerRaw = (req, max) => new Promise((ok, no) => { const p = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); no(Object.assign(new Error('Archivo demasiado grande'), { codigo: 413 })); return; } p.push(c); }); req.on('end', () => ok(Buffer.concat(p))); req.on('error', no); });
function proxy(id, metodo, rutaLocal, cuerpo, res) {
  const cfg = cfgDe(id); if (!cfg) return json(res, 404, { error: 'Esa cuenta no existe.' });
  const h = { 'x-cuenta-key': cfg.clave }; if (cuerpo) { h['content-type'] = 'application/json'; h['content-length'] = cuerpo.length; }
  const pr = http.request({ host: '127.0.0.1', port: cfg.puerto, path: rutaLocal, method: metodo, headers: h, timeout: 120000 }, (pres) => {
    const o = { 'Cache-Control': pres.headers['cache-control'] || 'no-store' };
    for (const k of ['content-type', 'content-length', 'content-disposition']) if (pres.headers[k]) o[k] = pres.headers[k];
    res.writeHead(pres.statusCode || 502, o); pres.pipe(res);
  });
  pr.on('timeout', () => pr.destroy(new Error('tiempo')));
  pr.on('error', () => { if (!res.headersSent) json(res, 503, { error: 'La cuenta no responde. ¿Está encendida? Prueba "Reintentar".' }); else res.end(); });
  if (cuerpo) pr.end(cuerpo); else pr.end();
}
const GET_PROXY = { '/api/cuentas/chats': '/chats', '/api/cuentas/msgs': '/msgs', '/api/cuentas/media': '/media', '/api/cuentas/estado-wa': '/estado' };
const POST_PROXY = { '/api/cuentas/enviar': ['/enviar', 70000], '/api/cuentas/enviar-media': ['/enviar-media', 58 * 1048576], '/api/cuentas/leido': ['/leido', 5000], '/api/cuentas/cerrar': ['/cerrar', 2000] };

async function manejar(req, res, ruta, ip) {
  if (req.method === 'GET' && (ruta === '/cuentas.js' || ruta === '/cuentas.css')) {
    const f = path.join(RAIZ, 'web', ruta.slice(1)); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return true; }
    res.writeHead(200, { 'Content-Type': ruta.endsWith('.js') ? 'text/javascript' : 'text/css', 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP }); res.end(fs.readFileSync(f)); return true;
  }
  if (!ruta.startsWith('/api/cuentas/')) return false;
  if (!autorizado(req)) { json(res, 403, { error: 'Solo para el super owner, con la sesión iniciada con su número.' }); return true; }
  const u = new URL(req.url, 'http://x'), id = String(u.searchParams.get('cuenta') || '');
  try {
    if (req.method === 'POST') {
      if (!/^application\/json/i.test(req.headers['content-type'] || '')) { json(res, 415, { error: 'Tipo no válido' }); return true; }
      const o = req.headers.origin; if (o) { let h = ''; try { h = new URL(o).host; } catch (_) { /* origen raro */ } if (h !== (req.headers['x-forwarded-host'] || req.headers.host)) { json(res, 403, { error: 'Origen no permitido' }); return true; } }
    }
    if (req.method === 'GET' && ruta === '/api/cuentas/lista') { json(res, 200, { cuentas: await lista(), codigo: codigoPropio() }); return true; }
    if (req.method === 'POST' && ruta === '/api/cuentas/crear') {
      const b = JSON.parse((await leerRaw(req, 5000)).toString('utf8') || '{}');
      try { json(res, 200, await crear(b.numero, b.alias)); } catch (e) { json(res, 400, { error: e.message }); } return true;
    }
    if (req.method === 'POST' && (ruta === '/api/cuentas/eliminar' || ruta === '/api/cuentas/reintentar')) {
      await leerRaw(req, 2000);
      try { if (ruta.endsWith('eliminar')) await eliminar(id); else await reintentar(id); json(res, 200, { ok: true }); } catch (e) { json(res, 400, { error: e.message }); } return true;
    }
    if (req.method === 'GET' && ruta === '/api/cuentas/estado') { const c = (await lista()).find((x) => x.id === id); if (!c) json(res, 404, { error: 'Esa cuenta no existe.' }); else json(res, 200, c); return true; }
    if (req.method === 'GET' && GET_PROXY[ruta]) { proxy(id, 'GET', GET_PROXY[ruta] + (u.search ? u.search.replace(/([?&])cuenta=[^&]*&?/, '$1').replace(/[?&]$/, '') : ''), null, res); return true; }
    if (req.method === 'POST' && POST_PROXY[ruta]) {
      const [destino, max] = POST_PROXY[ruta];
      let raw; try { raw = await leerRaw(req, max); } catch (e) { json(res, e.codigo || 400, { error: e.message }); return true; }
      proxy(id, 'POST', destino, raw, res); return true;
    }
  } catch (e) { console.error('[cuentas]', e && e.message || e); if (!res.headersSent) json(res, 500, { error: 'Error interno' }); return true; }
  json(res, 404, { error: 'No encontrado' }); return true;
}
module.exports = { manejar, autorizado, lista, crear, eliminar, reintentar, codigoPropio };
