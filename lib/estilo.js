// Estilo visual centralizado de ALEPANDA BOT.
// Soporta varios "temas" de decoracion distintos que puedes elegir por comando.

const MARCA = 'ALEPANDA BOT';

const TEMAS = {
  clasico: {
    arriba: (t) => t ? `╭━━━〔 🐼 *${t}* 🐼 〕━━━⬣` : '╭━━━━━━━━━━━━━━━━━━━━━━⬣',
    linea: (l) => `┃ ${l}`,
    medio: '┣━━━━━━━━━━━━━━━━━━━━━━⬣',
    abajo: (pie) => [`┃ 🐾 ${pie}`, '╰━━━━━━━━━━━━━━━━━━━━━━⬣']
  },
  neon: {
    arriba: (t) => t ? `⚡『 *${t}* 』⚡` : '⚡━━━━━━━━━━━━━━━━━━━━━⚡',
    linea: (l) => `▸ ${l}`,
    medio: '┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈',
    abajo: (pie) => [`✦ ${pie} ✦`, '⚡━━━━━━━━━━━━━━━━━━━━━⚡']
  },
  kawaii: {
    arriba: (t) => t ? `♡｡°✩ *${t}* ✩°｡♡` : '｡°✩━━━━━━━━━━━━━━✩°｡',
    linea: (l) => `🌸 ${l}`,
    medio: '˚ ༘ ೀ⋆｡˚ ⋆',
    abajo: (pie) => [`♡ ${pie} ♡`, '｡°✩━━━━━━━━━━━━━━✩°｡']
  },
  gamer: {
    arriba: (t) => t ? `[ ▮▮ *${t}* ▮▮ ]` : '[ ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮ ]',
    linea: (l) => `> ${l}`,
    medio: '----------------------',
    abajo: (pie) => [`[SYSTEM] ${pie}`, '[ ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮ ]']
  },
  minimal: {
    arriba: (t) => t ? `— ${t} —` : '',
    linea: (l) => l,
    medio: '',
    abajo: (pie) => [`— ${pie} —`]
  },
  rudo: {
    arriba: (t) => t ? `▰▰▰ 🐼 *${t}* 🐼 ▰▰▰` : '▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰',
    linea: (l) => `⚔️ ${l}`,
    medio: '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬',
    abajo: (pie) => [`💢 ${pie}`, '▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰']
  }
};

// --- Modo Halloween (.halloween on/off): cambia la decoracion de TODAS las cajas ---
// Conserva a Panda (🐼) y la marca; solo cambia el marco y los adornos.
const TEMA_HALLOWEEN = {
  arriba: (t) => t ? `🕸️━━〔 🎃 *${t}* 🎃 〕━━🕸️` : '🕸️━━━━━━━━━━━━━━━━━━━━━━🕸️',
  linea: (l) => `🦇 ${l}`,
  medio: '🕯️━━━━━━━━━━━━━━━━━━━━━━🕯️',
  abajo: (pie) => [`🐼🎃 ${pie}`, '👻━━━━━━━━━━━━━━━━━━━━━━👻']
};

let cacheHalloween = { t: 0, v: false };
function halloweenActivo() {
  const ahora = Date.now();
  if (ahora - cacheHalloween.t < 2000) return cacheHalloween.v;
  let v = false;
  try { const cfg = require('./config').leerConfig(); v = cfg.navidad !== true && cfg.halloween !== false; } catch (_) { v = false; }
  cacheHalloween = { t: ahora, v };
  return v;
}
function refrescarHalloween() { cacheHalloween = { t: 0, v: false }; cacheNavidad = { t: 0, v: false }; }

// --- Modo Navidad (.navidad on/off): igual que Halloween pero de navidad. Viene APAGADO por defecto. ---
const TEMA_NAVIDAD = {
  arriba: (t) => t ? `❄️━━〔 🎄 *${t}* 🎄 〕━━❄️` : '❄️━━━━━━━━━━━━━━━━━━━━━━❄️',
  linea: (l) => `🎁 ${l}`,
  medio: '⭐━━━━━━━━━━━━━━━━━━━━━━⭐',
  abajo: (pie) => [`🐼🎅 ${pie}`, '⛄━━━━━━━━━━━━━━━━━━━━━━⛄']
};

let cacheNavidad = { t: 0, v: false };
function navidadActivo() {
  const ahora = Date.now();
  if (ahora - cacheNavidad.t < 2000) return cacheNavidad.v;
  let v = false;
  try { v = require('./config').leerConfig().navidad === true; } catch (_) { v = false; }
  cacheNavidad = { t: ahora, v };
  return v;
}
function refrescarNavidad() { refrescarHalloween(); }

function caja(lineas = [], { titulo, pie = MARCA, estilo = 'clasico' } = {}) {
  const tema = estilo === 'minimal' ? TEMAS.minimal : navidadActivo() ? TEMA_NAVIDAD : halloweenActivo() ? TEMA_HALLOWEEN : (TEMAS[estilo] || TEMAS.clasico);
  const partes = [];

  const encabezado = tema.arriba(titulo);
  if (encabezado) partes.push(encabezado);

  for (const linea of lineas) {
    partes.push(tema.linea(linea));
  }

  if (tema.medio) partes.push(tema.medio);
  partes.push(...tema.abajo(pie));

  return partes.filter(Boolean).join('\n');
}

function temaAleatorio() {
  const claves = Object.keys(TEMAS);
  return claves[Math.floor(Math.random() * claves.length)];
}

const TEMA_POR_CATEGORIA = {
  casino: 'gamer',
  gacha: 'rudo',
  fun: 'rudo',
  admin: 'clasico',
  owner: 'neon',
  economia: 'clasico',
  general: 'rudo',
  download: 'rudo',
  perfil: 'rudo'
};

function porCategoria(categoria) {
  return TEMA_POR_CATEGORIA[categoria] || 'clasico';
}

function exito(mensaje, opciones = {}) {
  return caja([`✅ ${mensaje}`], { titulo: opciones.titulo || 'LISTO', ...opciones });
}

function error(mensaje, opciones = {}) {
  return caja([`❌ ${mensaje}`], { titulo: opciones.titulo || 'ERROR', ...opciones });
}

function info(mensaje, opciones = {}) {
  return caja([`ℹ️ ${mensaje}`], { titulo: opciones.titulo || 'INFO', ...opciones });
}

function cargando(mensaje, opciones = {}) {
  return caja([`⏳ ${mensaje}`], { titulo: opciones.titulo || 'PROCESANDO', ...opciones });
}

function advertencia(mensaje, opciones = {}) {
  return caja([`⚠️ ${mensaje}`], { titulo: opciones.titulo || 'ATENCION', ...opciones });
}

function lista(titulo, items = [], opciones = {}) {
  const lineas = items.map(item => `▸ ${item}`);
  return caja(lineas, { titulo, ...opciones });
}

module.exports = { caja, exito, error, info, cargando, advertencia, lista, temaAleatorio, porCategoria, TEMAS, MARCA, halloweenActivo, refrescarHalloween, navidadActivo, refrescarNavidad };
