// Subbot independiente: cada subbot corre en su PROPIO proceso (levantado por PM2),
// con su propia sesion de WhatsApp y su propio config.json, totalmente separado
// del bot principal y de los demas subbots.
const path = require('path');
const fs = require('fs');
// Mismo fix que en index.js: fsociety-Baileys exporta makeWASocket como
// nombrado (sin "default"), a diferencia del fsociety-Baileys clasico.
const _baileysModSub = require('@whiskeysockets/baileys');
const _baileysSub = _baileysModSub.makeWASocket ? _baileysModSub : (_baileysModSub.default || _baileysModSub);
const { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, Browsers } = _baileysSub;
if (typeof makeWASocket !== 'function') {
  console.error('ERROR CRITICO: makeWASocket no se pudo importar de fsociety-Baileys en subbot.js.');
  process.exit(1);
}
const pino = require('pino');
process.env.SUBBOT_ID = process.argv[2] || ''; // PARCHE-SUBBOT2: lib/config.js usa el config.json de ESTE subbot
const { leerRegistro, guardarRegistro, detenerProcesoSubbot, registrarPresenciaYDecidir } = require('./lib/subbots');
const { verificarLimiteDescarga, registrarDescarga } = require('./lib/subbot-limits');

const SUBBOT_ID = process.argv[2];
const NUMERO_PARA_CODIGO = process.argv[3];

if (!SUBBOT_ID) {
  console.error('Falta el ID del subbot. Uso: node subbot.js <id> [numero]');
  process.exit(1);
}

const CARPETA_SUBBOT = path.join(__dirname, 'subbots', SUBBOT_ID);
const CARPETA_AUTH = path.join(CARPETA_SUBBOT, 'auth_info');
const RUTA_STATUS = path.join(CARPETA_SUBBOT, 'status.json');
const RUTA_CONFIG = path.join(CARPETA_SUBBOT, 'config.json');

fs.mkdirSync(CARPETA_AUTH, { recursive: true });

function escribirStatus(data) {
  fs.writeFileSync(RUTA_STATUS, JSON.stringify({ ...data, actualizado: Date.now() }, null, 2));
}

function leerConfigSubbot() {
  if (!fs.existsSync(RUTA_CONFIG)) {
    const inicial = { prefix: '.', owners: [], mainOwner: null };
    fs.writeFileSync(RUTA_CONFIG, JSON.stringify(inicial, null, 2));
    return inicial;
  }
  return JSON.parse(fs.readFileSync(RUTA_CONFIG, 'utf-8'));
}

// Estos comandos solo tiene sentido usarlos desde el bot principal.
// Si un subbot pudiera usarlos, cualquiera podria crear/borrar subbots en cadena
// desde dentro de otro subbot, sin control.
const COMANDOS_BLOQUEADOS_EN_SUBBOT = new Set(['addsubbot', 'delsubbot', 'listsubbots', 'code', 'serbot', 'subbot', 'crearsubbot']);

// Busca archivos .js dentro de una carpeta, incluyendo subcarpetas (para las
// carpetas por API dentro de cada categoria, ej: download/dvyer/*.js)
function listarJsRecursivo(dir) {
  let resultado = [];
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const rutaCompleta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      resultado = resultado.concat(listarJsRecursivo(rutaCompleta));
    } else if (entrada.name.endsWith('.js')) {
      resultado.push(rutaCompleta);
    }
  }
  return resultado;
}

function cargarComandos() {
  const comandos = new Map();
  const basePath = path.join(__dirname, 'commands');
  const categorias = fs.readdirSync(basePath);

  for (const categoria of categorias) {
    if (categoria.startsWith('_')) continue; // _eliminados / _staging no son comandos activos
    const catPath = path.join(basePath, categoria);
    if (!fs.statSync(catPath).isDirectory()) continue;

    // Los subbots creados con .code/.serbot (autoservicio: cualquiera puede
    // pedir uno para si mismo) nunca cargan la categoria 'owner' completa.
    // Los subbots creados con .addsubbot (el owner se lo entrega directamente
    // a alguien de confianza) SI cargan 'owner' con normalidad -- solo se les
    // quita eval y exec, filtrando esos dos archivos puntuales mas abajo.
    if (categoria === 'owner' && origenSubbot === 'serbot') continue;

    const archivos = listarJsRecursivo(catPath)
      .filter(ruta => !(categoria === 'owner' && (path.basename(ruta) === 'eval.js' || path.basename(ruta) === 'exec.js')));
    for (const rutaArchivo of archivos) {
      const archivo = path.basename(rutaArchivo);
      try {
        const exportado = require(rutaArchivo);
        const lista = Array.isArray(exportado) ? exportado : [exportado];
        for (const comando of lista) {
          if (!comando?.name || typeof comando.execute !== 'function') continue;
          if (COMANDOS_BLOQUEADOS_EN_SUBBOT.has(comando.name)) continue;
          comandos.set(comando.name, comando);
          if (comando.aliases) {
            for (const alias of comando.aliases) {
              if (COMANDOS_BLOQUEADOS_EN_SUBBOT.has(alias)) continue;
              comandos.set(alias, comando);
            }
          }
          // Alias que funcionan pero no se listan en el menu (ej. .menu1, .menu2, ...)
          if (Array.isArray(comando.aliasesOcultas)) {
            for (const alias of comando.aliasesOcultas) comandos.set(alias, comando);
          }
        }
      } catch (err) {
        console.error(`[subbot ${SUBBOT_ID}] Error cargando ${archivo}:`, err.message);
      }
    }
  }
  return comandos;
}

const registroInicial = leerRegistro();
const origenSubbot = registroInicial.subbots[SUBBOT_ID]?.origen || 'addsubbot';

const comandos = cargarComandos();
try { require('./lib/subbot-panel').arrancar({ id: SUBBOT_ID, comandos, getSock: () => sockActual, getConfig: leerConfigSubbot }); } catch (e) { console.error('[panel]', e.message); } // PARCHE-PANEL-PRO

let autoEliminado = false;

// Borra este subbot solo: su registro, su carpeta (sesion incluida) y su
// propio proceso de PM2. Se usa tanto si nunca lo vincularon a tiempo como
// si mas tarde alguien cierra sesion desde su telefono (sin usar .desconectar).
async function autoEliminarSubbot(motivo) {
  if (autoEliminado) return;
  autoEliminado = true;

  console.log(`[subbot ${SUBBOT_ID}] Auto-eliminando (${motivo})...`);

  const registro = leerRegistro();
  const info = registro.subbots[SUBBOT_ID];
  if (info) {
    delete registro.subbots[SUBBOT_ID];
    guardarRegistro(registro);
  }

  setTimeout(() => {
    if (fs.existsSync(CARPETA_SUBBOT)) fs.rmSync(CARPETA_SUBBOT, { recursive: true, force: true });
    if (info?.nombreProceso) detenerProcesoSubbot(info.nombreProceso).catch(() => {});
  }, 1000);
}

// PARCHE-CUENTAS-SUBBOT: cuenta personal = tiene personal.json (codigo exclusivo + acceso a chats desde la pagina)
let PERSONAL = null, CODIGO_PERSONAL = null;
try { const pj = path.join(CARPETA_SUBBOT, 'personal.json'); if (fs.existsSync(pj)) { CODIGO_PERSONAL = JSON.parse(fs.readFileSync(pj, 'utf-8')).codigo || null; PERSONAL = require('./lib/cuenta-web').arrancar({ id: SUBBOT_ID, dir: CARPETA_SUBBOT }); } } catch (e) { console.error('[cuenta-web]', e.message); }
const CODIGO_PROPIO = CODIGO_PERSONAL || 'ALEPANDA';          // codigo de vinculacion personalizado (8 letras/numeros)
const MINUTOS_PARA_VINCULAR = 5;            // tiempo para meter el codigo en WhatsApp antes de borrar el subbot
const MAX_EDAD_MENSAJE_S = 90;              // mensajes mas viejos (historial) se ignoran para no repetir comandos

let sockActual = null;
let vinculado = false;
let timerVinculacion = null;
let intentosReconexion = 0;
let reinicioPendiente = null;

process.on('unhandledRejection', (e) => console.error(`[subbot ${SUBBOT_ID}] Promesa sin manejar:`, e?.message || e));
process.on('uncaughtException', (e) => console.error(`[subbot ${SUBBOT_ID}] Error sin manejar:`, e?.message || e));

function programarReinicio(ms) {
  if (autoEliminado || reinicioPendiente) return;
  reinicioPendiente = setTimeout(() => {
    reinicioPendiente = null;
    iniciarSubbot().catch((err) => {
      console.error(`[subbot ${SUBBOT_ID}] No pude reiniciar el socket:`, err?.message || err);
      escribirStatus({ estado: 'reconectando', error: err?.message || String(err) });
      intentosReconexion++;
      programarReinicio(Math.min(30000, 2000 * 2 ** intentosReconexion));
    });
  }, ms);
}

async function iniciarSubbot() {
  const { state, saveCreds } = await useMultiFileAuthState(CARPETA_AUTH);
  const necesitaVincular = !state.creds.registered;

  // Si no se puede consultar la ultima version de WhatsApp Web, se usa la que trae la libreria (antes el subbot se caia aqui)
  let version = null;
  try { version = (await fetchLatestWaWebVersion()).version; } catch (err) { console.error(`[subbot ${SUBBOT_ID}] Version de WhatsApp no disponible, uso la de la libreria:`, err?.message || err); }

  // El socket anterior (si habia uno) se suelta por completo: asi nunca quedan 2 sockets vivos peleando
  if (sockActual) { try { sockActual.ev.removeAllListeners(); } catch (_) { /* ya cerrado */ } try { sockActual.end(undefined); } catch (_) { /* ya cerrado */ } }

  const sock = makeWASocket({
    auth: state,
    ...(version ? { version } : {}),
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    browser: Browsers.ubuntu('Chrome'),
    defaultQueryTimeoutMs: 60000,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 10000,
    ...(PERSONAL ? { syncFullHistory: true, markOnlineOnConnect: false } : {})
  });
  sockActual = sock;
  try { require('./lib/subbot-actividad').envolver(sock, SUBBOT_ID); } catch (e) { console.error('[actividad]', e.message); } // PARCHE-ACTIVIDAD
  try { if (PERSONAL) PERSONAL.enganchar(sock); } catch (e) { console.error('[cuenta-web]', e.message); } // PARCHE-CUENTAS-SUBBOT

  let pidiendoCodigo = false;
  let codigoPedido = false;

  async function pedirCodigoDeVinculacion() {
    if (pidiendoCodigo || codigoPedido || vinculado) return;
    pidiendoCodigo = true;
    let codigo = null;
    let ultimoError = null;

    for (let intento = 1; intento <= 6 && !codigo; intento++) {
      try {
        if (intento > 1) await new Promise((r) => setTimeout(r, 2500 * intento));
        if (sockActual !== sock) { pidiendoCodigo = false; return; } // este socket ya no es el vigente
        // Primero el codigo ALEPANDA; si esta version de la libreria no lo acepta, se pide uno normal para no quedarte sin vincular
        codigo = intento <= 3 ? await sock.requestPairingCode(NUMERO_PARA_CODIGO.trim(), CODIGO_PROPIO) : await sock.requestPairingCode(NUMERO_PARA_CODIGO.trim());
      } catch (err) {
        ultimoError = err;
        console.error(`[subbot ${SUBBOT_ID}] Intento ${intento} de pedir codigo fallo:`, err?.message || err);
      }
    }
    pidiendoCodigo = false;

    if (!codigo) {
      escribirStatus({ estado: 'error', error: ultimoError?.message || 'No se pudo obtener el codigo despues de varios intentos' });
      return;
    }
    codigoPedido = true;
    escribirStatus({ estado: 'esperando_codigo', codigo, expira: Date.now() + MINUTOS_PARA_VINCULAR * 60000 });
    console.log(`[subbot ${SUBBOT_ID}] Codigo de vinculacion: ${codigo}`);

    // Un solo reloj para toda la vinculacion (no se reinicia si el socket se reconecta)
    if (!timerVinculacion) {
      timerVinculacion = setTimeout(() => { if (!vinculado) autoEliminarSubbot(`no se vinculo dentro de ${MINUTOS_PARA_VINCULAR} minutos`); }, MINUTOS_PARA_VINCULAR * 60000);
    }
  }

  sock.ev.on('creds.update', saveCreds);

  let procesoDeVinculacionIniciado = false;
  const arrancarVinculacion = () => { if (necesitaVincular && NUMERO_PARA_CODIGO && !procesoDeVinculacionIniciado) { procesoDeVinculacionIniciado = true; pedirCodigoDeVinculacion(); } };
  // Normalmente el codigo se pide cuando llega el "qr" interno. Si por alguna razon nunca llega, a los 8 s se intenta igual.
  if (necesitaVincular) setTimeout(() => { if (sockActual === sock) arrancarVinculacion(); }, 8000);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) arrancarVinculacion();

    if (connection === 'open') {
      vinculado = true;
      intentosReconexion = 0;
      if (timerVinculacion) { clearTimeout(timerVinculacion); timerVinculacion = null; }
      escribirStatus({ estado: 'conectado', numero: sock.user?.id?.split(':')[0]?.split('@')[0] || null });
      console.log(`[subbot ${SUBBOT_ID}] Conectado correctamente.`);
      try { require('./lib/cierre-grupos').iniciarVigilanteCierres(sock); } catch (err) { console.error(`[subbot ${SUBBOT_ID}] No pude iniciar el vigilante de cierres:`, err.message); }
    }

    if (connection === 'close') {
      const codigoError = lastDisconnect?.error?.output?.statusCode;
      console.log(`[subbot ${SUBBOT_ID}] Conexion cerrada (codigo ${codigoError || '?'}): ${lastDisconnect?.error?.message || ''}`);
      if (codigoError === DisconnectReason.loggedOut) {
        autoEliminarSubbot('sesion cerrada (logout)');
        return;
      }
      if (codigoError === DisconnectReason.connectionReplaced) {
        escribirStatus({ estado: 'error', error: 'Ese numero se abrio en otro lugar (conexion reemplazada).' });
        return;
      }
      let previo = {}; try { previo = JSON.parse(fs.readFileSync(RUTA_STATUS, 'utf-8')); } catch (_) { /* sin status previo */ }
      escribirStatus({ ...previo, estado: vinculado || !necesitaVincular ? 'reconectando' : 'esperando_codigo' });
      intentosReconexion++;
      programarReinicio(codigoError === DisconnectReason.restartRequired ? 500 : Math.min(30000, 1500 * 2 ** Math.min(intentosReconexion, 5)));
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages || []) {
      try { await manejarMensaje(sock, msg); } catch (err) { console.error(`[subbot ${SUBBOT_ID}] Error con un mensaje:`, err); }
    }
  });
}

async function manejarMensaje(sock, msg) {
    if (!msg?.message) return;
    // Mensajes viejos (historial que llega al conectar) no se ejecutan otra vez
    const ts = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp ?? 0);
    if (ts && Date.now() / 1000 - ts > MAX_EDAD_MENSAJE_S) return;

    // Usuarios bloqueados con .bloquear: se ignoran (los mensajes del propio dueño del subbot no)
    try {
      if (!msg.key.fromMe && require('./lib/bloqueos').estaBloqueado(msg)) return;
    } catch (e) { console.error('[bloqueos]', e); }

    const jid = msg.key.remoteJid;
    const texto = (
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      msg.message.imageMessage?.caption ||
      msg.message.videoMessage?.caption ||
      ''
    ).trim();

    const config = leerConfigSubbot();
    let prefix = config.prefix || '.';
    // PARCHE-MULTIPREFIX: cualquier prefijo (. / ! # ...) funciona siempre
    try { prefix = require('./lib/multiprefix').detectar(texto, prefix, comandos, normalizarComando) || prefix; } catch (e) { /* prefijo normal */ }

    // En un subbot, el owner vincula su PROPIO numero, asi que sus comandos
    // llegan marcados como "fromMe". Ya no descartamos esos mensajes por
    // default -- solo ignoramos cualquier mensaje (sea fromMe o no) que no
    // empiece con el prefijo, para no reprocesar las respuestas del bot.
    if (!texto.startsWith(prefix)) {
      // Juegos que esperan una respuesta escrita (trivia, adivina, ppt, 3 en raya...). Se ignoran los mensajes del propio
      // numero (fromMe) porque ahi llegan tambien los textos que manda el bot y se confundirian con respuestas.
      if (!texto || msg.key.fromMe) return;
      try {
        const { obtenerJuego, terminarJuego } = require('./lib/juegos');
        const juego = obtenerJuego(jid);
        if (juego) {
          try { await juego.manejarRespuesta(sock, jid, msg, texto); } catch (err) { console.error(`[subbot ${SUBBOT_ID}] Error en el juego:`, err); terminarJuego(jid); }
        } else if (jid.endsWith('@g.us')) {
          const tresRaya = comandos.get('3raya');
          if (tresRaya && tresRaya.manejarNumeroSuelto) await tresRaya.manejarNumeroSuelto(sock, jid, msg, texto);
          // El Impostor: "yo", "iniciar", pistas, votos y ultimo intento (sin prefijo; solo actua si hay partida en el grupo)
          const impostor = comandos.get('impostor');
          if (impostor && impostor.manejarMensaje) await impostor.manejarMensaje(sock, jid, msg, texto);
        }
      } catch (err) { console.error(`[subbot ${SUBBOT_ID}] Error leyendo respuesta de juego:`, err); }
      return;
    }

    const args = texto.slice(prefix.length).trim().split(/\s+/);
    const nombreComando = (args[0] || '').toLowerCase();
    const comando = comandos.get(nombreComando);
    if (!comando) return;
    try { require('./lib/subbot-actividad').entrada(SUBBOT_ID, msg, jid, texto, { sock }); } catch (_) { /* sin registro */ } // PARCHE-ACTIVIDAD

    // Si 3 o mas subbots propios estan activos en este mismo grupo, solo uno
    // (elegido de forma consistente entre todos los procesos) responde --
    // asi evitamos que el mismo comando se conteste varias veces. El bot
    // principal nunca pasa por aqui, siempre responde normal.
    if (jid.endsWith('@g.us')) {
      const debeResponder = registrarPresenciaYDecidir(jid, SUBBOT_ID);
      if (!debeResponder) return;
    }

    // NSFW: la misma regla que el bot principal (apagado por defecto, solo mayores de 18 registrados)
    if (!(await require('./lib/nsfw').permitirNsfw(sock, jid, msg, comando, { prefix }))) return;

    if (comando.category === 'download') {
      const registro = leerRegistro();
      const infoSubbot = registro.subbots[SUBBOT_ID];

      if (infoSubbot?.origen === 'serbot') {
        const { permitido, restantes } = verificarLimiteDescarga(SUBBOT_ID);

        if (!permitido) {
          await sock.sendMessage(jid, {
            text: '⚠️ Este subbot alcanzo su limite de 100 descargas de hoy. Se reinicia automaticamente mañana.'
          }, { quoted: msg });
          return;
        }

        registrarDescarga(SUBBOT_ID);

        if (restantes <= 10) {
          await sock.sendMessage(jid, {
            text: `ℹ️ Te quedan ${restantes - 1} descargas hoy en este subbot.`
          }, { quoted: msg });
        }
      }
    }

    try {
      await comando.execute(sock, jid, msg, { prefix, texto, comandos, esSubbot: true, subbotId: SUBBOT_ID });
    } catch (err) {
      console.error(`[subbot ${SUBBOT_ID}] Error en comando "${nombreComando}":`, err);
    }
}

iniciarSubbot().catch((err) => {
  console.error(`[subbot ${SUBBOT_ID}] Error al iniciar (se reintenta):`, err);
  escribirStatus({ estado: 'reconectando', error: err.message });
  programarReinicio(5000);
});
