// Temas visuales de .menu y .menuowner: normal (pandas), halloween y navidad.
// Prioridad: navidad > halloween > normal. Los nombres de categoria de pandas se conservan en los tres.
'use strict';

const { halloweenActivo, navidadActivo } = require('./estilo');
const MEJ = require('./menu-ejemplo');

function temaMenuActual() {
  if (navidadActivo()) return 'navidad';
  if (halloweenActivo()) return 'halloween';
  return 'normal';
}

// ---------- Fecha y hora (Tijuana) ----------
function partesFecha() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tijuana', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).reduce((o, x) => ({ ...o, [x.type]: x.value }), {});
  return { y: +p.year, m: +p.month, d: +p.day };
}

function diasHasta(mes, dia) {
  try {
    const { y, m, d } = partesFecha();
    return Math.round((Date.UTC(y, mes - 1, dia) - Date.UTC(y, m - 1, d)) / 86400000);
  } catch (_) { return null; }
}

function horaTijuana() {
  try {
    return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Tijuana', hour: 'numeric', hour12: false }).format(new Date())) % 24;
  } catch (_) { return new Date().getHours(); }
}

function porHora(m, t, n) {
  const h = horaTijuana();
  return h >= 5 && h < 12 ? m : (h >= 12 && h < 19 ? t : n);
}

function recortar(texto = '', max = 90) {
  const t = String(texto || '').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

// ---------- Categorias (nombres de pandas) ----------
const EMOJI_BASE = {
  general: '🏠', subbot: '🤖', download: '⬇️', casino: '🎲', arcade: '🕹️', gacha: '🎁', 'gacha-anime': '🎴',
  fun: '🎉', admin: '🛡️', owner: '👑', economia: '💰', perfil: '🪪', anime: '🎌', ia: '🔮', tools: '🧰',
  logo: '🎨', logovideo: '🎬', config: '⚙️', interaction: '🤝', niveles: '🏅', nsfw: '🔞'
};

const NOMBRE_BASE = {
  general: 'GUARIDA PANDA (General)',
  subbot: 'CLAN DE SOMBRAS (Subbots)',
  download: 'ARSENAL DE GARRAS (Descargas)',
  casino: 'CALLEJON DEL BAMBU NEGRO (Casino)',
  arcade: 'SALA ARCADE DE LA MANADA (Juegos web)',
  gacha: 'RULETA DEL DESTINO (Gacha)',
  'gacha-anime': 'GACHA ANIME',
  fun: 'MANADA SALVAJE (Diversion)',
  owner: 'ALFA DEL CLAN (Owner)',
  anime: 'ANIME',
  admin: 'GUARDIANES DEL BAMBU (Administracion)',
  economia: 'BOVEDA DE BAMBU (Economia y Casino)',
  perfil: 'FICHA DE GUERRERO (Perfil)',
  ia: 'ORACULO PANDA (IA)',
  tools: 'HERRAMIENTAS',
  logo: 'TALLER DE LOGOS (Logos)',
  logovideo: 'LOGOS EN VIDEO (Animados)',
  config: 'CONFIGURACION DEL CLAN (Config)',
  interaction: 'CONTACTO DE MANADA (Interacciones)',
  niveles: 'SENDERO DEL GUERRERO (Niveles)',
  nsfw: 'RINCON PROHIBIDO (NSFW)'
};

const EMOJI_HW = {
  general: '🏚️', subbot: '🦇', download: '⚰️', casino: '🎰', arcade: '👾', gacha: '🧪', 'gacha-anime': '🎴',
  fun: '👻', owner: '👑', economia: '🎃', perfil: '💀', anime: '🎌', admin: '🧙', ia: '🔮',
  tools: '🕯️', logo: '🎨', logovideo: '🎬', config: '📜', interaction: '🧛', niveles: '🏆', nsfw: '🔞'
};

const NOMBRE_HW = {
  general: 'GUARIDA PANDA EMBRUJADA (General)',
  subbot: 'CLAN DE SOMBRAS (Subbots)',
  download: 'ARSENAL DE GARRAS MALDITAS (Descargas)',
  casino: 'CALLEJON DEL BAMBU MALDITO (Casino)',
  arcade: 'ARCADE DE LOS PANDAS FANTASMA (Juegos web)',
  gacha: 'RULETA DEL DESTINO OSCURO (Gacha)',
  'gacha-anime': 'GACHA ANIME DE TERROR',
  fun: 'MANADA DE LA NOCHE (Diversion)',
  owner: 'ALFA DEL CLAN (Owner)',
  anime: 'ANIME NOCTURNO',
  admin: 'GUARDIANES DEL CEMENTERIO (Administracion)',
  economia: 'BOVEDA DE CALABAZAS (Economia y Casino)',
  perfil: 'FICHA DE GUERRERO NOCTURNO (Perfil)',
  ia: 'ORACULO PANDA DE LA BRUJA (IA)',
  tools: 'HERRAMIENTAS DE BRUJERIA',
  logo: 'TALLER DE LOGOS MALDITOS (Logos)',
  logovideo: 'LOGOS MALDITOS EN VIDEO (Animados)',
  config: 'GRIMORIO DEL CLAN (Config)',
  interaction: 'RITUAL DE MANADA (Interacciones)',
  niveles: 'SENDERO NOCTURNO DEL GUERRERO (Niveles)',
  nsfw: 'CRIPTA PROHIBIDA (NSFW)'
};

const EMOJI_NAV = {
  general: '🏡', subbot: '🧝', download: '🛷', casino: '🎰', arcade: '🕹️', gacha: '🎁', 'gacha-anime': '🎴',
  fun: '⛄', owner: '👑', economia: '💰', perfil: '🎅', anime: '🎌', admin: '🛡️', ia: '🔮',
  tools: '🧰', logo: '🎨', logovideo: '🎬', config: '🎄', interaction: '🤝', niveles: '🏅', nsfw: '🔞'
};

const NOMBRE_NAV = {
  general: 'GUARIDA PANDA NEVADA (General)',
  subbot: 'CLAN DE DUENDES (Subbots)',
  download: 'TRINEO DE GARRAS (Descargas)',
  casino: 'CALLEJON DEL BAMBU NEVADO (Casino)',
  arcade: 'ARCADE NAVIDEÑO DE LA MANADA (Juegos web)',
  gacha: 'RULETA DE REGALOS (Gacha)',
  'gacha-anime': 'GACHA ANIME NAVIDEÑO',
  fun: 'MANADA FESTIVA (Diversion)',
  owner: 'ALFA DEL CLAN (Owner)',
  anime: 'ANIME DE INVIERNO',
  admin: 'GUARDIANES DEL POLO (Administracion)',
  economia: 'BOVEDA DE REGALOS (Economia y Casino)',
  perfil: 'FICHA DE GUERRERO NAVIDEÑO (Perfil)',
  ia: 'ORACULO PANDA DE LA AURORA (IA)',
  tools: 'TALLER DE SANTA (Herramientas)',
  logo: 'TALLER DE LOGOS NAVIDEÑOS (Logos)',
  logovideo: 'LOGOS NAVIDEÑOS EN VIDEO (Animados)',
  config: 'ARBOL DEL CLAN (Config)',
  interaction: 'ABRAZO DE MANADA (Interacciones)',
  niveles: 'SENDERO NEVADO DEL GUERRERO (Niveles)',
  nsfw: 'RINCON PROHIBIDO (NSFW)'
};

// ---------- Utilidades de texto ----------
function fancy(t) {
  return String(t).replace(/[A-Za-z]/g, (c) => String.fromCodePoint(c <= 'Z' ? 0x1D5D4 + c.charCodeAt(0) - 65 : 0x1D5EE + c.charCodeAt(0) - 97));
}
// 'GUARIDA PANDA (General)' -> { main: 'GUARIDA PANDA', sub: 'General' }
function partesNombre(titulo) {
  const m = String(titulo).match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return m ? { main: m[1], sub: m[2] } : { main: String(titulo), sub: '' };
}
// Descripcion corta para una sola linea: primera oracion y maximo ~70 letras (corta en una palabra completa).
function resumen(desc = '', max = 70) {
  let t = String(desc).trim();
  const m = t.match(/^(.{18,}?)\.(\s|$)/);
  if (m) t = m[1];
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1).replace(/\s+\S*$/, '');
  return `${corte.length >= 20 ? corte : t.slice(0, max - 1)}…`;
}
const plural = (n) => `${n} comando${n === 1 ? '' : 's'}`;

function nombreCorto(cat) {
  const nombre = NOMBRE_BASE[cat];
  if (!nombre) return cat.toUpperCase();
  const m = nombre.match(/\(([^)]+)\)/);
  return m ? m[1] : nombre.charAt(0) + nombre.slice(1).toLowerCase();
}

function lineasEstado() {
  const l = [];
  try {
    const ahora = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Tijuana', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date());
    l.push(`🕒 ${ahora}`);
  } catch (_) { /* sin hora */ }
  const s = Math.floor(process.uptime());
  l.push(`⏳ Activo: ${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m`);
  l.push(`💾 Memoria: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB`);
  return l;
}

const TIPS = [
  (p) => `Ve una sola categoria con ${p}menu1, ${p}menu2...`,
  (p) => `Mide mi velocidad con ${p}ping`,
  (p) => `Mira mi tarjeta de info con ${p}botinfo`,
  (p) => `Manda sugerencias o bugs con ${p}reporte <texto>`,
  (p) => `Traduce rapido: ${p}traducir en|es <texto>`
];

// ---------- Estilo "riel" (normal, navidad y owner lo comparten; cada uno pone sus adornos) ----------
// Solo hay riel a la izquierda: WhatsApp no usa letra de ancho fijo, asi que un borde derecho nunca queda alineado.
function estiloRiel(d) {
  const tituloCat = (emoji, titulo) => { const { main, sub } = partesNombre(titulo); return { cab: `${emoji} ${fancy(main)}`, sub }; };
  return {
    emojiCat: d.emojiCat,
    nombreCat: d.nombreCat,
    emojiItem: d.emojiItem,
    lema: d.lema,
    ic: d.ic,
    tituloDatos: d.tituloDatos,
    saludo: d.saludo,
    cuenta: d.cuenta || (() => ''),
    banner: (t, s, conEdicion) => [
      d.techo,
      `  ${d.marca[0]} ${fancy(t)} ${d.marca[1]}`,
      `  ${d.adorno[0]} ${conEdicion && d.edicion ? d.edicion : s} ${d.adorno[1]}`,
      ...(d.nieve ? [`  ${d.nieve}`] : []),
      d.techo
    ].join('\n'),
    caja: (titulo, lineas) => [`┏━━ ${titulo} ━━${d.cabFin || ''}`, ...lineas.map((l) => `┃ ${l}`), ...(d.estado ? ['┣' + d.riel, ...lineasEstado().map((l) => `┃ ${l}`)] : []), `┗${d.cola}`].join('\n'),
    indice: d.indice ? (cats, prefix) => [
      `┏━━ 🧭 ${fancy('INDICE')} ━━${d.cabFin || ''}`,
      ...cats.map((c) => `┃ ${String(c.n).padStart(2, '0')} ${d.emojiCat[c.cat] || '📜'} ${nombreCorto(c.cat)} ➜ ${c.cant}`),
      `┣${d.riel}`,
      `┃ 📖 ${prefix}menu1 hasta ${prefix}menu${cats.length}`,
      `┗${d.cola}`
    ].join('\n') : null,
    catHead: (emoji, titulo, n) => { const { cab, sub } = tituloCat(emoji, titulo); return [`┏━━ ${cab} ━━${d.cabFin || ''}`, `┃ ${d.punto} ${sub ? `${sub} · ` : ''}${d.nota(n)}`, `┣${d.riel}`].join('\n'); },
    item: (i, e, nombre, alias, desc) => `┃ ${e} ${nombre} ➜ ${resumen(desc)}${alias ? `\n┃    ↳${alias}` : ''}`,
    catFoot: `┗${d.pie}${d.nieveFoot ? `\n${d.nieveFoot}` : ''}`,
    pagina: (n, total) => `${d.pag} *Pagina ${n} de ${total}* ${d.pag}`,
    sepNav: d.sepNav,
    nav: d.nav,
    cierre: (prefix = '.') => [d.sepNav, `💡 *Tip:* ${TIPS[new Date().getDate() % TIPS.length](prefix)}`, '✧ Escribe el comando tal como aparece arriba (con el prefijo incluido).', ...d.firma].join('\n'),
    cierreCorto: () => [d.sepNav, ...d.firma].join('\n')
  };
}

const FIRMA_NORMAL = ['🐼 Con garra y sin miedo.', '🎋 ᴀʟᴇᴘᴀɴᴅᴀ ʙᴏᴛ • ʜᴇᴄʜᴏ ᴘᴏʀ ᴀʟᴇᴘᴀɴᴅɪᴛᴀ 🎋'];

const NORMAL = estiloRiel({
  emojiCat: EMOJI_BASE,
  nombreCat: NOMBRE_BASE,
  lema: '"No hace falta ser el mas grande de la manada, solo el mas correoso."',
  ic: { prefijo: '🐾', tecnicas: '⚔️', cats: '📚', alfa: '👑', contacto: '📞', partes: '📖' },
  tituloDatos: '🎋 ' + fancy('DATOS DEL CLAN'),
  saludo: () => porHora('☀️ Buenos dias, cachorro de la manada', '🌤️ Buenas tardes, panda guerrero', '🌙 Buenas noches, hasta los pandas rudos duermen'),
  techo: '🎋━━━━━━━━━━━━━━━━━━━━🎋',
  marca: ['🐼', '🐼'],
  adorno: ['⋆｡°✩', '✩°｡⋆'],
  edicion: '_Modo Panda Rudo_',
  emojiItem: '🐾',
  estado: true,
  cola: '━━━━━━━━━━━━━━━━━━━🎋',
  riel: '━━━━━━━━━━━━━━━━━━',
  pie: '━━━━━━━━━━━━━━━━━━━🐾',
  punto: '🎋',
  flecha: '❯',
  indice: true,
  nota: (n) => plural(n),
  pag: '🎋',
  sepNav: '🎋━━━━━━━━━━━━━━━━━━━━🎋',
  nav: { ant: '◂', sig: '▸', todo: '☰' },
  firma: FIRMA_NORMAL
});

function cuentaNavidad() {
  const dias = diasHasta(12, 25);
  if (dias === null) return '';
  if (dias === 0) return '🎄 *¡HOY ES NAVIDAD!* La manada abre los regalos 🎁';
  if (dias === 1) return '🎄 Mañana es Navidad... ¿ya dejaste galletas para Santa? 🍪';
  if (dias > 1 && dias <= 31) {
    // barra que avanza desde el 1 de diciembre (24 dias) hasta el 25
    const hechos = Math.max(0, Math.min(10, Math.ceil(((25 - dias) / 24) * 10)));
    return `🎁 Faltan *${dias} días* para Navidad\n🎅 ${'▰'.repeat(hechos)}${'▱'.repeat(10 - hechos)} 🎄`;
  }
  return '';
}

const LUCES = '🎄━🎁━⭐━🔔━❄️━🔔━⭐━🎁━🎄';
const NIEVE = '❄️ ･ ｡ ﾟ ☆ ﾟ ｡ ･ ❄️';
const PIE_NAVIDAD = '━🎄━🎁━⭐━🔔━❄️';
// bullets que se van alternando en cada comando
const REGALOS = ['🎁', '🎄', '⭐', '🔔', '❄️', '⛄', '🍪', '🦌'];
const FIRMA_NAVIDAD = ['🐼 Con garra y sin miedo.', '🎅🎄🎁 _Feliz Navidad de parte de la manada_ 🎁🎄🎅'];

const NAVIDAD = estiloRiel({
  emojiCat: EMOJI_NAV,
  nombreCat: NOMBRE_NAV,
  lema: '"Hasta el panda mas rudo se pone tierno en Navidad."',
  ic: { prefijo: '🎁', tecnicas: '⭐', cats: '🎄', alfa: '🎅', contacto: '📞', partes: '❄️' },
  tituloDatos: '🔔 ' + fancy('DATOS DEL CLAN'),
  saludo: () => porHora('🌅 Buenos dias, cachorro de la manada... ya huele a chocolate caliente ☕', '🌤️ Buenas tardes, panda guerrero... ¡a envolver regalos! 🎁', '🌙 Buenas noches, la manada duerme bajo la nieve ❄️'),
  cuenta: cuentaNavidad,
  techo: LUCES,
  marca: ['⭐', '⭐'],
  adorno: ['🎅', '🎅'],
  edicion: '_Edición Navidad_',
  nieve: NIEVE,
  emojiItem: REGALOS,
  estado: true,
  cabFin: ' ❄️',
  cola: PIE_NAVIDAD,
  riel: '━━━━━━━━━━━━━━━━━━',
  pie: PIE_NAVIDAD,
  nieveFoot: `   ${NIEVE}`,
  punto: '🎁',
  flecha: '🎄',
  indice: true,
  nota: (n) => plural(n),
  pag: '🎄',
  sepNav: LUCES,
  nav: { ant: '⛄', sig: '🎁', todo: '🎄' },
  firma: FIRMA_NAVIDAD
});

// ---------- Menu del owner: mismo riel pero en dorado ----------
const OWNER_NORMAL = estiloRiel({
  emojiCat: EMOJI_BASE,
  nombreCat: NOMBRE_BASE,
  lema: '',
  ic: { prefijo: '🐾', tecnicas: '⚔️', cats: '📚', alfa: '👑', contacto: '📞', partes: '📖' },
  tituloDatos: '⚜️ ' + fancy('PANEL DEL ALFA'),
  saludo: () => '',
  techo: '👑━━━━━━━━━━━━━━━━━━━━👑',
  marca: ['🐼', '🐼'],
  adorno: ['⚜️', '⚜️'],
  emojiItem: '⚜️',
  cola: '━━━━━━━━━━━━━━━━━━━⚜️',
  riel: '━━━━━━━━━━━━━━━━━━',
  pie: '━━━━━━━━━━━━━━━━━━━⚜️',
  punto: '◆',
  flecha: '❯',
  indice: false,
  nota: (n) => plural(n),
  pag: '👑',
  sepNav: '👑━━━━━━━━━━━━━━━━━━━━👑',
  nav: { ant: '◂', sig: '▸', todo: '☰' },
  firma: ['🐼 Con garra y sin miedo.', '👑 ᴀʟᴇᴘᴀɴᴅᴀ ʙᴏᴛ • ᴍᴏᴅᴏ ᴀʟꜰᴀ 👑']
});

const OWNER_NAVIDAD = estiloRiel({
  emojiCat: EMOJI_NAV,
  nombreCat: NOMBRE_NAV,
  lema: '',
  ic: { prefijo: '🎁', tecnicas: '⭐', cats: '🎄', alfa: '🎅', contacto: '📞', partes: '❄️' },
  tituloDatos: '👑 ' + fancy('PANEL DEL ALFA'),
  saludo: () => '',
  techo: LUCES,
  marca: ['⭐', '⭐'],
  adorno: ['👑', '👑'],
  nieve: NIEVE,
  emojiItem: REGALOS,
  cabFin: ' ❄️',
  cola: PIE_NAVIDAD,
  riel: '━━━━━━━━━━━━━━━━━━',
  pie: PIE_NAVIDAD,
  nieveFoot: `   ${NIEVE}`,
  punto: '⭐',
  flecha: '🎄',
  indice: false,
  nota: (n) => plural(n),
  pag: '🎄',
  sepNav: LUCES,
  nav: { ant: '⛄', sig: '🎁', todo: '🎄' },
  firma: FIRMA_NAVIDAD
});

// ---------- Halloween (igual que antes) ----------
const SEP_HW = '🕸️━━━━━━━━━━━━━━━━━━━🕸️';
const CIERRE_HW = '🦇━━━━━━━━━━━━━━━━━━━🦇';
const BULLETS_HW = ['🎃', '👻', '🦇', '🕷️', '💀', '🕯️'];

function cuentaHalloween() {
  const dias = diasHasta(10, 31);
  if (dias === null) return '';
  if (dias === 0) return '🎃 *¡HOY ES HALLOWEEN!* La manada sale a pedir dulces 🍬';
  if (dias === 1) return '🎃 Mañana es Halloween... ¿ya tienes tu disfraz? 🧛';
  if (dias > 1 && dias <= 31) return `🎃 Faltan *${dias} dias* para Halloween 🕯️`;
  return '';
}

const HALLOWEEN = {
  emojiCat: EMOJI_HW,
  nombreCat: NOMBRE_HW,
  lema: '"No hace falta ser el mas grande de la manada, solo el mas correoso."',
  ic: { prefijo: '🦇', tecnicas: '🕷️', cats: '💀', alfa: '👑', contacto: '📞', partes: '👻' },
  tituloDatos: '🔮 *DATOS DEL CLAN* 🔮',
  saludo: () => porHora('🌅 Buenos dias, cachorro de la manada... los fantasmas aun duermen', '🌤️ Buenas tardes, panda guerrero... ya huele a calabaza', '🌙 Buenas noches, que salgan los pandas fantasma 👻'),
  cuenta: cuentaHalloween,
  banner: (t, s, conEdicion) => {
    const w = '🕸️'.repeat(11);
    return [w, `      🎃 *${t}* 🎃`, `   🐼 _${s}_ 🐼`, ...(conEdicion ? [' 🦇 _Edicion Noche de Brujas_ 🦇'] : []), w].join('\n');
  },
  caja: (titulo, lineas) => [`╭─── ${titulo} ───╮`, ...lineas.map((l) => `│ ${l}`), '╰────────────────────────╯'].join('\n'),
  catHead: (emoji, titulo, n) => `${SEP_HW}\n${emoji} *${titulo}*\n🎃 _${n} comando${n === 1 ? '' : 's'} en esta cripta_ 🦇\n${SEP_HW}`,
  item: (i, e, nombre, alias, desc) => `${BULLETS_HW[i % BULLETS_HW.length]} ${e} *${nombre}*${alias}\n    ↳ _${desc}_`,
  catFoot: CIERRE_HW,
  pagina: (n, total) => `👻 *Pagina ${n} de ${total}* 🎃`,
  sepNav: '🕯️─────────────────────🕯️',
  nav: { ant: '🦇', sig: '🦇', todo: '🎃' },
  cierre: () => `🕯️━━━━━━━━━━━━━━━━━━━🕯️\n✧ Escribe el comando tal como aparece arriba (con el prefijo incluido).\n🐼 Con garra y sin miedo.\n🎃🦇👻 _Feliz Halloween de parte de la manada_ 👻🦇🎃`,
  cierreCorto: () => '🕯️━━━━━━━━━━━━━━━━━━━🕯️\n🐼 Con garra y sin miedo.'
};

const ESTILOS = { normal: NORMAL, navidad: NAVIDAD, halloween: HALLOWEEN };
const ESTILOS_OWNER = { normal: OWNER_NORMAL, navidad: OWNER_NAVIDAD, halloween: HALLOWEEN };

// soloOwner = true -> el estilo dorado del .menuowner
function estiloMenu(id, soloOwner = false) {
  return (soloOwner ? ESTILOS_OWNER : ESTILOS)[id] || (soloOwner ? OWNER_NORMAL : NORMAL);
}

// Bloque de una lista de comandos (categoria del menu o seccion del menu owner).
// limpiar: funcion opcional para limpiar la descripcion (menu owner).
const FLECHA = String.fromCodePoint(0x279C);
const SUBE = String.fromCodePoint(0x21B3);
const BARRA = String.fromCodePoint(0x2503);
const ICO_INFO = String.fromCodePoint(0x2139, 0xFE0F);
const ICO_VARITA = String.fromCodePoint(0x1FA84);
const ICO_ROLLO = String.fromCodePoint(0x1F4DC);

function bloque(E, emoji, titulo, lista, prefix, emojiCmd, limpiar, opciones) {
  opciones = opciones || {};
  const modo = opciones.modo || 'ejemplo';
  const pistas = opciones.pistas || {};
  const porDefecto = Array.isArray(E.emojiItem) ? E.emojiItem : [E.emojiItem || ICO_VARITA];
  let b = `${E.catHead(emoji, titulo, lista.length)}\n`;
  lista.forEach((c, i) => {
    const alias = c.aliases && c.aliases.length ? ` _(${c.aliases.map((a) => prefix + a).join(', ')})_` : '';
    const ej = MEJ.ejemplo(c, prefix);
    let desc = '';
    if (modo === 'info') desc = MEJ.resumen(c);
    else if (modo === 'owner') desc = ej ? `ej: ${ej}` : MEJ.resumen(c);
    else desc = ej ? `ej: ${ej}` : '';
    let item = E.item(i, emojiCmd || porDefecto[i % porDefecto.length], prefix + c.name, alias, desc);
    if (!desc) item = item.split('\n').map((l) => l.replace(new RegExp(' ' + FLECHA + ' *$'), '')).filter((l) => !/^[^A-Za-z0-9_]*__$/.test(l.trim())).join('\n');
    const pre = item.charAt(0) === BARRA ? BARRA + '    ' : '    ';
    if (modo === 'info' && ej) item += `\n${pre}${SUBE} ej: ${ej}`;
    if (pistas[c.name]) item += `\n${pre}${ICO_INFO} ${pistas[c.name]}`;
    b += `${item}\n`;
  });
  return `${b}${E.catFoot}\n\n`;
}

function categoria(E, cat, lista, prefix, emojiCmd, pistas) {
  const emoji = E.emojiCat[cat] || EMOJI_BASE[cat] || ICO_ROLLO;
  const titulo = E.nombreCat[cat] || NOMBRE_BASE[cat] || cat.toUpperCase();
  return bloque(E, emoji, titulo, lista, prefix, emojiCmd, null, { pistas: pistas });
}

module.exports = { temaMenuActual, estiloMenu, bloque, categoria, recortar };
