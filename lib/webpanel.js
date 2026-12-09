// WEBPANEL de ALEPANDA-BOT: sitio publico (comandos, musica, subbots) + panel del super owner.
// Sin dependencias. Corre dentro del proceso del bot (usa el mismo mapa de comandos).
// Variables de entorno: WEB_PORT (3100), WEB_ADMIN_PASS (obligatoria para activar el panel owner), WEB_HOST (127.0.0.1)
'use strict';
const http = require('http'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const subbots = require('./subbots');

const PORT = +process.env.WEB_PORT || 3100;
const HOST = process.env.WEB_HOST || '127.0.0.1'; // detras de nginx/caddy con HTTPS
const PASS = process.env.WEB_ADMIN_PASS || '';
const TMP = path.join(os.tmpdir(), 'alepanda-web'); fs.mkdirSync(TMP, { recursive: true });
// Desde la web se pueden usar TODOS los comandos normales (economia, casino, gacha, perfil, arcade, NSFW con verificacion de edad, descargas, IA...).
// Se excluyen: categorias de owner/admin/config/subbot (el subbot tiene su pestaña propia) y cualquier comando que toque cosas solo-WhatsApp
// (administrar grupos, apagar/bloquear, ejecutar codigo del servidor).
const CAT_BLOQUEADAS = new Set(['owner', 'admin', 'config', 'subbot']);
const SOLO_WHATSAPP = /groupParticipantsUpdate|groupSettingUpdate|groupInviteCode|groupLeave|updateBlockStatus|child_process|process\.exit/;
const cacheOk = new Map();
const permitido = (c) => {
  if (CAT_BLOQUEADAS.has(c.category) || c.name === 'web') return false; // .web es solo para WhatsApp (liga la sesion)
  if (!cacheOk.has(c)) { let ok = true; try { if (c._rutaArchivo) ok = !SOLO_WHATSAPP.test(fs.readFileSync(c._rutaArchivo, 'utf8')); } catch {} cacheOk.set(c, ok); }
  return cacheOk.get(c);
};

const sesiones = require('./webauth').mapaOwner(); // PARCHE-WEBLOGIN   // token -> expira (solo owner)
const sesionesUsr = require('./webauth').mapaUsuarios(); // PARCHE-WEBLOGIN // token -> { numero, jid, exp } (usuarios que entraron con codigo de WhatsApp)
const pend = new Map();       // codigo -> { t, exp, v: {jid, numero} cuando el usuario lo manda al bot con .web
const pendNum = new Map();    // PARCHE-LOGIN-NUMERO: token -> { codigo, numero, jid, exp, intentos } (login poniendo el numero; el bot manda el codigo por WhatsApp)
let sockPrincipal = null;     // socket del bot principal (para mandar el codigo por WhatsApp)
const { esComandoNsfw } = require('./nsfw');
const leerCookie = (req, n) => (new RegExp('(?:^|; )' + n + '=([A-Za-z0-9]*)').exec(req.headers.cookie || '') || [])[1];
const cookie = (n, v, seg) => `${n}=${v}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seg}${HOST === '127.0.0.1' ? '; Secure' : ''}`;
// 521XXXXXXXXXX (formato viejo de Mexico) -> 52XXXXXXXXXX, que es como lo guarda WhatsApp hoy
const normalizar = (n) => { n = String(n || '').replace(/\D/g, ''); if (/^521\d{10}$/.test(n)) n = '52' + n.slice(3); return n.length >= 8 && n.length <= 15 ? n : null; };
function quien(req, res) {
  const t = leerCookie(req, 'st'), u = t && sesionesUsr.get(t);
  if (u && u.exp > Date.now()) { try { const c = require('./webauth').renovar(req); if (c) res.setHeader('Set-Cookie', c); } catch (_) { /* sin renovar */ } return { numero: u.numero, jid: u.jid, adulto: leerCookie(req, 'adulto') === '1', nombre: 'Web ' + u.numero.slice(-4) }; }
  let wid = leerCookie(req, 'wid');
  if (!/^[a-f0-9]{16}$/.test(wid || '')) { wid = crypto.randomBytes(8).toString('hex'); res.setHeader('Set-Cookie', cookie('wid', wid, 31536000)); }
  return { numero: null, jid: `web${wid}@s.whatsapp.net`, adulto: false, nombre: 'Invitado' };
}
const limites = new Map();    // ip -> [timestamps]
const medios = new Map();     // id -> { file, mime, exp }
let comandos = new Map();
const stats = { comandos: 0, errores: 0, porComando: {}, inicio: Date.now() };

const limitar = (ip, max, ms) => {
  const ahora = Date.now(), l = (limites.get(ip + max) || []).filter(t => ahora - t < ms);
  if (l.length >= max) return false;
  l.push(ahora); limites.set(ip + max, l); return true;
};
const ipDe = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const leerBody = (req) => new Promise((ok, no) => { let d = ''; req.on('data', c => { d += c; if (d.length > 20000) { req.destroy(); no(new Error('grande')); } }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); });
const esOwner = (req) => { const t = /(?:^|; )wt=([a-f0-9]+)/.exec(req.headers.cookie || ''); return !!(t && sesiones.has(t[1]) && sesiones.get(t[1]) > Date.now()); };

// ---- Ejecutor de comandos: un "sock" falso que captura lo que el comando mandaria a WhatsApp
async function ejecutar(texto, q, menciones) { // PARCHE-CHATGLOBAL-BOT: menciones = numeros etiquetados con @ (para .abrazar @num, NSFW, etc.)
  const prefix = '.', m = /^[.!#/]?(\S+)\s*(.*)$/.exec(texto.trim());
  if (!m) return { salida: [{ tipo: 'texto', texto: 'Escribe un comando.' }] };
  const cmd = comandos.get(m[1].toLowerCase());
  if (!cmd) return { salida: [{ tipo: 'texto', texto: `El comando "${m[1]}" no existe.` }] };
  if (!permitido(cmd)) return { salida: [{ tipo: 'texto', texto: 'Ese comando solo funciona dentro de WhatsApp.' }] };
  const salida = [], jid = q.jid;
  const capturar = async (c) => {
    if (c.text) salida.push({ tipo: 'texto', texto: c.text });
    for (const k of ['image', 'video', 'audio', 'document']) {
      if (!c[k]) continue;
      let url = c[k].url;
      if (!url && Buffer.isBuffer(c[k])) {
        const id = crypto.randomBytes(12).toString('hex'), ext = { image: 'jpg', video: 'mp4', audio: 'mp3', document: /html/.test(c.mimetype || '') ? 'html' : 'bin' }[k];
        const file = path.join(TMP, `${id}.${ext}`); fs.writeFileSync(file, c[k]);
        medios.set(id, { file, mime: c.mimetype || undefined, exp: Date.now() + 3600e3 }); url = `/media/${id}`;
      }
      if (url) salida.push({ tipo: k, url, texto: c.caption || c.fileName || '', mime: c.mimetype || '' });
    }
    return { key: { id: crypto.randomUUID(), remoteJid: jid } };
  };
  const sock = new Proxy({ sendMessage: (_j, c) => capturar(c), user: { id: 'web@s.whatsapp.net' }, relayMessage: async () => { throw new Error('web'); } }, {
    get: (t, p) => (p in t ? t[p] : async () => undefined)
  });
  const mencJids = (Array.isArray(menciones) ? menciones : []).map((n) => String(n).replace(/\D/g, '') + '@s.whatsapp.net');
  const msg = { key: { remoteJid: jid, fromMe: false, id: crypto.randomUUID() }, pushName: q.nombre, message: mencJids.length ? { extendedTextMessage: { text: texto, contextInfo: { mentionedJid: mencJids } } } : { conversation: texto } };
  stats.comandos++; stats.porComando[cmd.name] = (stats.porComando[cmd.name] || 0) + 1;
  if (cmd.name === 'play' && !/\s(video|vid)\s*$/i.test(texto)) { // PARCHE-MUSICA: la musica de la web se guarda en la biblioteca del usuario y SI suena
    try { return await require('./webmusica').comandoPlay(texto, q); } catch (e) { stats.errores++; return { salida: [{ tipo: 'texto', texto: '❌ ' + e.message }] }; }
  }
  if (esComandoNsfw(cmd)) { // mismas reglas de edad del bot: sin menores registrados, y hay que confirmar y estar registrado como mayor de 18
    let ok = false;
    try {
      if (q.numero && q.adulto) {
        const reg = await require('./registro').obtenerRegistro(sockPrincipal || sock, msg, jid);
        ok = Number(reg && reg.usuario && reg.usuario.registro && reg.usuario.registro.edad) >= 18;
      }
    } catch { ok = false; }
    if (!ok) return { salida: [{ tipo: 'texto', texto: '🔞 Contenido solo para mayores de 18. Entra con tu número, confirma tu edad en "Mi cuenta" y regístrate con: registrar tunombre tuedad' }] };
  }
  try {
    await Promise.race([cmd.execute(sock, jid, msg, { prefix, texto: prefix + texto.trim().replace(/^[.!#/]/, ''), comandos }),
      new Promise((_, no) => setTimeout(() => no(new Error('El comando tardo demasiado.')), 120000))]);
  } catch (e) { stats.errores++; salida.push({ tipo: 'texto', texto: 'Error: ' + e.message }); }
  return { salida: salida.length ? salida : [{ tipo: 'texto', texto: '(sin respuesta)' }], nsfw: !!esComandoNsfw(cmd) };
}

// ---- Rutas
async function api(req, res, ruta, ip) {
  const b = req.method === 'POST' ? await leerBody(req) : {};
  if (ruta.startsWith('/api/musica/')) return await require('./webmusica').manejar(req, res, ruta, ip, quien(req, res), b, limitar); // PARCHE-MUSICA
  if (ruta.startsWith('/api/casino/')) return await require('./webcasino').manejar(req, res, ruta, ip, quien(req, res), b); // PARCHE-CASINO-WEB
  if (ruta.startsWith('/api/global/')) return await require('./webchat').manejar(req, res, ruta, ip, quien(req, res), b); // PARCHE-CHATGLOBAL
  if (ruta === '/api/cmd') {
    if (!limitar(ip, 12, 60e3)) return json(res, 429, { error: 'Demasiadas peticiones, espera un minuto.' });
    return json(res, 200, await ejecutar(String(b.texto || '').slice(0, 300), quien(req, res)));
  }
  if (ruta === '/api/comandos') return json(res, 200, [...new Set([...comandos.values()])].filter(permitido).map(c => ({ n: c.name, c: c.category, d: c.description || '' })));
  if (ruta === '/api/login/iniciar') {
    if (!limitar(ip, 10, 600e3)) return json(res, 429, { error: 'Demasiados intentos, espera un poco.' });
    const codigo = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase(), t = crypto.randomBytes(16).toString('hex');
    pend.set(codigo, { t, exp: Date.now() + 300e3, v: null });
    return json(res, 200, { codigo, t });
  }
  if (ruta === '/api/login/estado') {
    const t = new URL(req.url, 'http://x').searchParams.get('t') || '';
    const e = [...pend.entries()].find(([, p]) => p.t === t && p.exp > Date.now());
    if (!e || !e[1].v) return json(res, 200, { ok: false });
    pend.delete(e[0]);
    const tok = crypto.randomBytes(24).toString('hex');
    sesionesUsr.set(tok, { numero: e[1].v.numero, jid: e[1].v.jid, exp: Date.now() + 30 * 864e5 });
    res.setHeader('Set-Cookie', cookie('st', tok, 30 * 86400));
    return json(res, 200, { ok: true });
  }
  if (ruta === '/api/login/numero') { // PARCHE-LOGIN-NUMERO: pones tu numero, el bot te manda el codigo por WhatsApp
    if (!limitar(ip, 5, 600e3)) return json(res, 429, { error: 'Demasiados intentos, espera un poco.' });
    const numero = normalizar(b.numero);
    if (!numero) return json(res, 400, { error: 'Número inválido. Escríbelo con código de país, ej. 521XXXXXXXXXX.' });
    if (!limitar('num' + numero, 3, 3600e3)) return json(res, 429, { error: 'Ya se mandó un código a ese número hace poco, espera antes de pedir otro.' });
    if (!sockPrincipal) return json(res, 503, { error: 'El bot no está conectado ahora mismo, intenta en un rato.' });
    const jid = numero + '@s.whatsapp.net';
    try {
      if (sockPrincipal.onWhatsApp) {
        const r = await sockPrincipal.onWhatsApp(numero);
        if (!r || !r[0] || !r[0].exists) return json(res, 400, { error: 'Ese número no tiene WhatsApp.' });
      }
    } catch {}
    const codigo = String(Math.floor(100000 + Math.random() * 900000));
    try {
      await sockPrincipal.sendMessage(jid, { text: `🐼 Este es tu código de ALEPANDAWEB, ingresa el siguiente código en la página:\n\n*${codigo}*\n\nVence en 5 minutos. Si tú no lo pediste, ignora este mensaje.` });
    } catch (e) { return json(res, 500, { error: 'No se pudo enviar el mensaje por WhatsApp. Verifica el número.' }); }
    const t = crypto.randomBytes(16).toString('hex');
    pendNum.set(t, { codigo, numero, jid, exp: Date.now() + 300e3, intentos: 0 });
    return json(res, 200, { t });
  }
  if (ruta === '/api/login/numero/confirmar') { // PARCHE-LOGIN-NUMERO
    const t = String(b.t || ''), p = pendNum.get(t);
    if (!p || p.exp < Date.now()) { pendNum.delete(t); return json(res, 400, { error: 'El código venció, pide uno nuevo.' }); }
    p.intentos++;
    if (p.intentos > 6) { pendNum.delete(t); return json(res, 400, { error: 'Demasiados intentos, pide un código nuevo.' }); }
    if (String(b.codigo || '').trim() !== p.codigo) return json(res, 200, { ok: false, error: 'Código incorrecto.' });
    pendNum.delete(t);
    const tok = crypto.randomBytes(24).toString('hex');
    sesionesUsr.set(tok, { numero: p.numero, jid: p.jid, exp: Date.now() + 30 * 864e5 });
    res.setHeader('Set-Cookie', cookie('st', tok, 30 * 86400));
    return json(res, 200, { ok: true });
  }
  if (ruta === '/api/yo') { const q = quien(req, res); return json(res, 200, { numero: q.numero, adulto: q.adulto }); }
  if (ruta === '/api/salir') { sesionesUsr.delete(leerCookie(req, 'st')); res.setHeader('Set-Cookie', cookie('st', '', 0)); return json(res, 200, { ok: true }); }
  if (ruta === '/api/adulto') {
    const q = quien(req, res);
    if (!q.numero || !b.ok) return json(res, 401, { error: 'Entra con tu número primero y confirma que eres mayor de 18.' });
    res.setHeader('Set-Cookie', cookie('adulto', '1', 31536000)); return json(res, 200, { ok: true });
  }
  if (ruta === '/api/subbot/slots') { // PARCHE-SUBBOTS: contador general de slots (no expone numeros de nadie)
    const q = quien(req, res), reg = subbots.leerRegistro().subbots, total = subbots.SLOTS_TOTALES;
    api._pm2 = api._pm2 || { t: 0, v: {} };
    if (Date.now() - api._pm2.t > 8000) api._pm2 = { t: Date.now(), v: await subbots.obtenerEstadosPM2().catch(() => ({})) };
    const pm2 = api._pm2.v, hayPm2 = Object.keys(pm2).length > 0;
    const lista = Object.entries(reg).sort((a, b) => (a[1].creado || 0) - (b[1].creado || 0)).map(([id, s]) => {
      const rep = (subbots.leerStatus(id) || {}).estado || s.estado || 'iniciando';
      let estado = rep === 'conectado' ? 'conectado' : rep === 'esperando_codigo' ? 'esperando' : (rep === 'iniciando' || rep === 'reconectando') ? 'iniciando' : rep === 'desconectado' ? 'desconectado' : 'error';
      if (hayPm2 && pm2[s.nombreProceso] !== 'online') estado = 'caido';
      return { id, estado, mio: !!(q.jid && s.creadoPor === q.jid) };
    });
    const slots = lista.map((x, i) => ({ n: i + 1, estado: x.estado, mio: x.mio }));
    for (let i = slots.length; i < total; i++) slots.push({ n: i + 1, estado: 'libre', mio: false });
    const mio = lista.findIndex((x) => x.mio);
    const cuenta = (f) => lista.filter(f).length;
    return json(res, 200, { total: slots.length, ocupados: lista.length, libres: Math.max(0, total - lista.length), conectados: cuenta((x) => x.estado === 'conectado'), enProceso: cuenta((x) => ['esperando', 'iniciando'].includes(x.estado)), caidos: cuenta((x) => ['caido', 'error', 'desconectado'].includes(x.estado)), slots, mio: mio >= 0 ? { n: mio + 1, estado: lista[mio].estado } : null, logueado: !!q.numero });
  }
  if (ruta === '/api/subbot') { // tu subbot = tu numero ya verificado; te da el codigo de vinculacion
    const q = quien(req, res); if (!q.numero) return json(res, 401, { error: 'Entra con tu número primero.' });
    const reg = subbots.leerRegistro().subbots, mio = Object.entries(reg).find(([, x]) => x.creadoPor === q.jid);
    if (mio) return json(res, 200, { id: mio[0], existente: true });
    if (!limitar(ip, 3, 3600e3)) return json(res, 429, { error: 'Límite por hora alcanzado.' });
    if (subbots.buscarSubbotActivoDeNumero(q.numero)) return json(res, 400, { error: 'Tu número ya tiene un subbot activo.' });
    if (Object.keys(reg).length >= subbots.SLOTS_TOTALES) return json(res, 400, { error: 'No hay slots libres.' });
    const { id } = await subbots.crearSubbotCompleto(q.numero, q.jid, 'serbot');
    return json(res, 200, { id });
  }
  if (ruta === '/api/subbot/estado') {
    const q = quien(req, res), id = new URL(req.url, 'http://x').searchParams.get('id') || '', x = subbots.leerRegistro().subbots[id];
    if (!q.numero || !x || x.creadoPor !== q.jid) return json(res, 403, { error: 'Ese no es tu subbot.' });
    const st = subbots.leerStatus(id); return json(res, 200, st ? { estado: st.estado, codigo: st.codigo || null } : { estado: 'iniciando' });
  }
  if (ruta === '/api/admin/login') {
    if (!PASS || !limitar(ip, 5, 600e3)) return json(res, 429, { error: 'Bloqueado o panel desactivado.' });
    if (!igual(b.pass || '', PASS)) return json(res, 401, { error: 'Contraseña incorrecta.' });
    const t = crypto.randomBytes(24).toString('hex'); sesiones.set(t, Date.now() + 8 * 3600e3);
    res.setHeader('Set-Cookie', `wt=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${HOST === '127.0.0.1' ? '; Secure' : ''}`);
    return json(res, 200, { ok: true });
  }
  if (ruta.startsWith('/api/admin/')) { // ---- SOLO SUPER OWNER
    if (!esOwner(req)) return json(res, 401, { error: 'No autorizado.' });
    if (ruta === '/api/admin/resumen') {
      const reg = subbots.leerRegistro().subbots, pm2 = await subbots.obtenerEstadosPM2();
      const lista = Object.entries(reg).map(([id, s]) => ({ id, numero: s.numero, origen: s.origen, creadoPor: s.creadoPor, creado: s.creado, proceso: pm2[s.nombreProceso] || 'caido', estado: (subbots.leerStatus(id) || {}).estado || s.estado }));
      return json(res, 200, { subbots: lista, slots: subbots.SLOTS_TOTALES, stats, ram: Math.round(process.memoryUsage().rss / 1048576), carga: os.loadavg()[0].toFixed(2), uptime: Math.round(process.uptime() / 60) });
    }
    if (ruta.startsWith('/api/admin/subbot/')) { // PARCHE-ACTIVIDAD: revisar la actividad de un subbot (solo owner)
      const act = require('./subbot-actividad'), U = new URL(req.url, 'http://x').searchParams, regA = subbots.leerRegistro().subbots;
      if (ruta === '/api/admin/subbot/lista') {
        const pm = await subbots.obtenerEstadosPM2();
        return json(res, 200, { subbots: Object.entries(regA).map(([id, x], i) => ({ id, n: i + 1, numero: x.numero, estado: (subbots.leerStatus(id) || {}).estado || x.estado || '?', proceso: pm[x.nombreProceso] || 'caido', ...act.resumen(id) })) });
      }
      if (ruta === '/api/admin/subbot/sistema') { // PARCHE-PANEL-PRO: CPU/RAM por proceso y del servidor
        api._ps = api._ps || { t: 0, v: [] };
        if (Date.now() - api._ps.t > 4000) { let v = []; try { const { stdout } = await require('util').promisify(require('child_process').execFile)('pm2', ['jlist'], { maxBuffer: 8 * 1048576 }); v = JSON.parse(stdout); } catch (_) { /* sin pm2 */ } api._ps = { t: Date.now(), v }; }
        const pm = api._ps.v.map((p) => ({ name: p.name, estado: p.pm2_env && p.pm2_env.status, cpu: p.monit && p.monit.cpu, mem: p.monit && p.monit.memory, rest: p.pm2_env && p.pm2_env.restart_time, up: p.pm2_env && p.pm2_env.pm_uptime }));
        const porSubbot = {}; for (const [sid, x] of Object.entries(regA)) { const p = pm.find((q) => q.name === x.nombreProceso); if (p) porSubbot[sid] = p; }
        return json(res, 200, { procesos: pm, porSubbot, os: { total: os.totalmem(), libre: os.freemem(), cpus: os.cpus().length, carga: os.loadavg(), up: os.uptime() } });
      }
      const idA = String(U.get('id') || b.id || '');
      if (!regA[idA]) return json(res, 404, { error: 'Subbot no existe.' });
      if (ruta === '/api/admin/subbot/actividad') return json(res, 200, act.leer(idA, { q: U.get('q') || '', chat: U.get('chat') || '', marcados: U.get('marcados') === '1', limite: +U.get('limite') || 300 }));
      if (ruta === '/api/admin/subbot/media') { // PARCHE-IMAGENES
        const f = act.rutaMedia(idA, U.get('f'));
        if (!f) return json(res, 404, { error: 'Sin imagen.' });
        res.writeHead(200, { 'Content-Type': f.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'private, max-age=600' });
        return res.end(fs.readFileSync(f));
      }
      if (ruta === '/api/admin/subbot/cmd') { // PARCHE-PANEL-PRO: ejecutar un comando DENTRO del subbot elegido
        const txt = String(b.texto || '').slice(0, 500).trim();
        if (!txt) return json(res, 400, { error: 'Escribe un comando.' });
        if ((subbots.leerStatus(idA) || {}).estado !== 'conectado') return json(res, 400, { error: 'Ese subbot no está conectado ahora mismo.' });
        const rid = crypto.randomBytes(8).toString('hex'), dirP = path.join(__dirname, '..', 'subbots', idA, 'panel');
        fs.mkdirSync(dirP, { recursive: true });
        fs.writeFileSync(path.join(dirP, rid + '.req.json'), JSON.stringify({ t: Date.now(), texto: txt }));
        const fin = Date.now() + 100000, fr = path.join(dirP, rid + '.res.json');
        while (Date.now() < fin) {
          await new Promise((r) => setTimeout(r, 350));
          if (fs.existsSync(fr)) { try { const o = JSON.parse(fs.readFileSync(fr, 'utf8')); fs.unlinkSync(fr); return json(res, 200, o); } catch (_) { /* aun escribiendo */ } }
        }
        try { fs.unlinkSync(path.join(dirP, rid + '.req.json')); } catch (_) { /* ya lo tomo */ }
        return json(res, 504, { error: 'El subbot no respondió. Si acabas de aplicar el parche, reinicia con: pm2 restart all' });
      }
      if (ruta === '/api/admin/subbot/pmedia') {
        const f = String(U.get('f') || '');
        if (!/^[a-f0-9]{16}-\d{1,2}\.[a-z0-9]{2,5}$/.test(f)) return json(res, 404, { error: 'No encontrado' });
        const fp = path.join(__dirname, '..', 'subbots', idA, 'panel', f);
        if (!fs.existsSync(fp)) return json(res, 404, { error: 'Ya no está (se borra a los 15 min)' });
        const ext = f.split('.').pop(), mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4' }[ext];
        res.writeHead(200, { 'Content-Type': mime || 'application/octet-stream', 'Content-Disposition': mime ? 'inline' : 'attachment', 'Cache-Control': 'private, max-age=600', 'Content-Security-Policy': 'sandbox' });
        return fs.createReadStream(fp).pipe(res);
      }
      if (ruta === '/api/admin/subbot/marcar') { act.marcar(idA, +b.t, !!b.marca); return json(res, 200, { ok: true }); }
      if (ruta === '/api/admin/subbot/bloquear') {
        const n = String(b.numero || '').replace(/\D/g, '');
        if (n.length < 8) return json(res, 400, { error: 'Número inválido.' });
        require('./bloqueos').bloquear({ ids: [n], jid: n + '@s.whatsapp.net', nombre: String(b.nombre || '').slice(0, 40), ms: null, por: 'panel web (owner)' });
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'No encontrado' });
    }
    const reg = subbots.leerRegistro(), s = reg.subbots[b.id];
    if (!s) return json(res, 404, { error: 'Subbot no existe.' });
    if (ruta === '/api/admin/reiniciar') { await subbots.reiniciarProcesoSubbot(s.nombreProceso); return json(res, 200, { ok: true }); }
    if (ruta === '/api/admin/eliminar') { await subbots.detenerProcesoSubbot(s.nombreProceso); delete reg.subbots[b.id]; subbots.guardarRegistro(reg); return json(res, 200, { ok: true }); }
  }
  json(res, 404, { error: 'No encontrado' });
}

const CABECERAS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };
async function manejar(req, res) {
  const ip = ipDe(req), ruta = req.url.split('?')[0];
  for (const k in CABECERAS) res.setHeader(k, CABECERAS[k]);
  try { if (await require('./cuentas').manejar(req, res, ruta, ip)) return; } catch (e) { console.error('[cuentas]', e.message); try { res.writeHead(500); } catch (_) {} return res.end(); } // PARCHE-CUENTAS
  try { if (await require('./webauth').manejar(req, res, ruta, ip)) return; } catch (e) { console.error('[webauth]', e.message); try { res.writeHead(500); } catch (_) {} return res.end(); } // PARCHE-WEBLOGIN
  try {
    if (ruta.startsWith('/api/')) return await api(req, res, ruta, ip);
    if (ruta.startsWith('/media/')) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN'); // los juegos html se muestran en un iframe de la misma pagina
      const f = medios.get(ruta.slice(7)); if (!f || f.exp < Date.now()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': f.mime || 'application/octet-stream', 'Content-Disposition': 'inline', 'Content-Security-Policy': 'sandbox allow-scripts' }); return fs.createReadStream(f.file).pipe(res);
    }
    const arch = { '/': ['index.html', 'text/html; charset=utf-8'], '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'], '/musica.js': ['musica.js', 'text/javascript'], '/owner.js': ['owner.js', 'text/javascript'], '/owner.css': ['owner.css', 'text/css'], '/casino.js': ['casino.js', 'text/javascript'], '/casino.css': ['casino.css', 'text/css'], '/icon.svg': ['icon.svg', 'image/svg+xml'], '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'] }[ruta];
    if (!arch) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': arch[1], 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src * data: blob:; media-src * blob:; connect-src 'self'; frame-src 'self'" });
    res.end(fs.readFileSync(path.join(__dirname, '..', 'web', arch[0])));
  } catch (e) { console.error('[web]', e.message); json(res, 500, { error: 'Error interno.' }); }
}

function iniciar(mapaComandos) {
  comandos = mapaComandos;
  setInterval(() => { for (const [id, m] of medios) if (m.exp < Date.now()) { try { fs.unlinkSync(m.file); } catch {} medios.delete(id); } for (const [t, p] of pendNum) if (p.exp < Date.now()) pendNum.delete(t); }, 600e3).unref();
  http.createServer(manejar).listen(PORT, HOST, () => console.log(`[web] panel en http://${HOST}:${PORT}${PASS ? '' : ' (panel owner OFF: falta WEB_ADMIN_PASS)'}`));
}
function setSock(s) { sockPrincipal = s; try { require('./webauth').setSock(s); } catch (_) {} } // PARCHE-WEBLOGIN
// Lo llama el comando .web CODIGO: liga la sesion de la pagina con el id real de WhatsApp de quien lo escribio
function vincular(codigo, jid, numero) { const p = pend.get(codigo); if (!p || p.exp < Date.now() || p.v) return false; p.v = { jid, numero }; return true; }
module.exports = { iniciar, setSock, vincular, ejecutar };
