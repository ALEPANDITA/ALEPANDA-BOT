// Temas visuales de .menu y .menuowner: normal (pandas), halloween y navidad.
// Prioridad: navidad > halloween > normal. Los nombres de categoria de pandas se conservan en los tres.
'use strict';

const { halloweenActivo, navidadActivo } = require('./estilo');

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
  economia: 'BOVEDA DE BAMBU (Economia)',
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
  economia: 'BOVEDA DE CALABAZAS (Economia)',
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
  economia: 'BOVEDA DE REGALOS (Economia)',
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

// ---------- Estilo "barra lateral" (lo comparten normal y navidad) ----------
const L = '━━━━━━━━━━━━━━━━━━━━';

function estiloBarra(d) {
  return {
    emojiCat: d.emojiCat,
    nombreCat: d.nombreCat,
    lema: d.lema,
    ic: d.ic,
    tituloDatos: d.tituloDatos,
    saludo: d.saludo,
    cuenta: d.cuenta,
    banner: (t, s, conEdicion) => [
      `╭${L}${d.cap}`,
      `┃  ${d.t[0]} *${t}* ${d.t[1]}`,
      `┃  ${d.s[0]} _${s}_ ${d.s[1]}`,
      ...(conEdicion && d.edicion ? [`┃  ${d.e[0]} _${d.edicion}_ ${d.e[1]}`] : []),
      `╰${L}${d.cap}`
    ].join('\n'),
    caja: (titulo, lineas) => [`╭━━〔 ${titulo} 〕━━${d.cap}`, ...lineas.map((l) => `┃ ${l}`), `╰${L}${d.cap}`].join('\n'),
    catHead: (emoji, titulo, n) => [`╭━━〔 ${emoji} *${titulo}* 〕`, `┃ ${d.nota(n)}`, `┣${L}${d.cap}`].join('\n'),
    item: (i, e, nombre, alias, desc) => `┃ ${e} *${nombre}*${alias}\n┃    ╰ _${desc}_`,
    catFoot: `╰${L}${d.cap}`,
    pagina: (n, total) => `${d.pag} *Pagina ${n} de ${total}*`,
    sepNav: d.sepNav,
    nav: d.nav,
    cierre: () => `${d.sepNav}\n✧ Escribe el comando tal como aparece arriba (con el prefijo incluido).\n🐼 Con garra y sin miedo.${d.firma ? `\n${d.firma}` : ''}`,
    cierreCorto: () => `${d.sepNav}\n🐼 Con garra y sin miedo.${d.firma ? `\n${d.firma}` : ''}`
  };
}

// NORMAL-V4: diseño nuevo del menu normal (mismos nombres y orden de categorias)
function fancy(t) {
  return String(t).replace(/[A-Za-z]/g, (c) => String.fromCodePoint(c <= 'Z' ? 0x1D5D4 + c.charCodeAt(0) - 65 : 0x1D5EE + c.charCodeAt(0) - 97));
}
const DBL = '═══════════════════';
const BAM = '🎋 ' + DBL + ' 🎋';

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

const NORMAL = {
  emojiCat: EMOJI_BASE,
  nombreCat: NOMBRE_BASE,
  lema: '"No hace falta ser el mas grande de la manada, solo el mas correoso."',
  ic: { prefijo: '🐾', tecnicas: '⚔️', cats: '📚', alfa: '👑', contacto: '📞', partes: '📖' },
  tituloDatos: '🎋 ' + fancy('DATOS DEL CLAN'),
  saludo: () => porHora('☀️ Buenos dias, cachorro de la manada', '🌤️ Buenas tardes, panda guerrero', '🌙 Buenas noches, hasta los pandas rudos duermen'),
  cuenta: () => '',
  banner: (t, s, conEdicion) => [
    `🎋 ${DBL} 🎋`,
    `      🐼 ${fancy(t)} 🐼`,
    `   ⋆｡°✩ _${s}_ ✩°｡⋆`,
    ...(conEdicion ? ['  ᴅᴇꜱᴄᴀʀɢᴀꜱ • ᴇᴄᴏɴᴏᴍɪᴀ • ᴄᴀꜱɪɴᴏ • ɢᴀᴄʜᴀ'] : []),
    `🎋 ${DBL} 🎋`
  ].join('\n'),
  caja: (titulo, lineas) => [`╔═══ ${titulo} ═══`, ...lineas.map((l) => `║ ${l}`), '║ ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈', ...lineasEstado().map((l) => `║ ${l}`), `╚${DBL}═══`].join('\n'),
  indice: (cats, prefix) => [
    `╔═══ 🧭 ${fancy('INDICE')} ═══`,
    ...cats.map((c) => `║ ${String(c.n).padStart(2, '0')} ❯ ${EMOJI_BASE[c.cat] || '📜'} ${nombreCorto(c.cat)} ┈ ${c.cant}`),
    '║ ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈',
    `║ 📖 ${prefix}menu1 hasta ${prefix}menu${cats.length}`,
    `╚${DBL}═══`
  ].join('\n'),
  catHead: (emoji, titulo, n) => `${BAM}\n  ${emoji}  *${titulo}*\n  ╰─➤ 🐾 _${n} comando${n === 1 ? '' : 's'}_\n${BAM}`,
  item: (i, e, nombre, alias, desc) => `  ◈ ${e} *${nombre}*${alias}\n  ┗ _${desc}_`,
  catFoot: '        ⋆｡°✩°｡⋆',
  pagina: (n, total) => `🎋 *Pagina ${n} de ${total}*`,
  sepNav: BAM,
  nav: { ant: '◂', sig: '▸', todo: '☰' },
  cierre: (prefix = '.') => `${BAM}\n💡 *Tip:* ${TIPS[new Date().getDate() % TIPS.length](prefix)}\n✧ Escribe el comando tal como aparece arriba (con el prefijo incluido).\n🐼 Con garra y sin miedo.\n🎋 ᴀʟᴇᴘᴀɴᴅᴀ ʙᴏᴛ • ʜᴇᴄʜᴏ ᴘᴏʀ ᴀʟᴇᴘᴀɴᴅɪᴛᴀ 🎋`,
  cierreCorto: () => `${BAM}\n🐼 Con garra y sin miedo.`
};

function cuentaNavidad() {
  const dias = diasHasta(12, 25);
  if (dias === null) return '';
  if (dias === 0) return '🎄 *¡HOY ES NAVIDAD!* La manada abre los regalos 🎁';
  if (dias === 1) return '🎄 Mañana es Navidad... ¿ya dejaste galletas para Santa? 🍪';
  if (dias > 1 && dias <= 31) return `🎄 Faltan *${dias} dias* para Navidad ⛄`;
  return '';
}

const NAVIDAD = estiloBarra({
  emojiCat: EMOJI_NAV,
  nombreCat: NOMBRE_NAV,
  lema: '"Hasta el panda mas rudo se pone tierno en Navidad."',
  ic: { prefijo: '🎁', tecnicas: '⭐', cats: '🎄', alfa: '🎅', contacto: '📞', partes: '❄️' },
  tituloDatos: '🔔 *DATOS DEL CLAN* 🔔',
  saludo: () => porHora('🌅 Buenos dias, cachorro de la manada... ya huele a chocolate caliente ☕', '🌤️ Buenas tardes, panda guerrero... ¡a envolver regalos! 🎁', '🌙 Buenas noches, la manada duerme bajo la nieve ❄️'),
  cuenta: cuentaNavidad,
  cap: '❄️',
  t: ['🎄', '🎄'],
  s: ['🐼', '🎅'],
  e: ['⛄', '⛄'],
  edicion: 'Edicion Navidad',
  nota: (n) => `🎁 _${n} comando${n === 1 ? '' : 's'} bajo el arbol_`,
  pag: '🎄',
  sepNav: '❄️─────────────────────❄️',
  nav: { ant: '🎁', sig: '🎁', todo: '🎄' },
  firma: '🎄🎁⛄ _Feliz Navidad de parte de la manada_ ⛄🎁🎄'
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

function estiloMenu(id) {
  return ESTILOS[id] || NORMAL;
}

// Bloque de una lista de comandos (categoria del menu o seccion del menu owner).
// limpiar: funcion opcional para limpiar la descripcion (menu owner).
function bloque(E, emoji, titulo, lista, prefix, emojiCmd, limpiar) {
  let b = `${E.catHead(emoji, titulo, lista.length)}\n`;
  lista.forEach((c, i) => {
    const alias = c.aliases?.length ? ` _(${c.aliases.map((a) => prefix + a).join(', ')})_` : '';
    const desc = recortar((limpiar ? limpiar(c.description) : c.description) || 'Sin descripcion');
    b += `${E.item(i, emojiCmd, prefix + c.name, alias, desc)}\n`;
  });
  return `${b}${E.catFoot}\n\n`;
}

function categoria(E, cat, lista, prefix, emojiCmd) {
  const emoji = E.emojiCat[cat] || EMOJI_BASE[cat] || '📜';
  const titulo = E.nombreCat[cat] || NOMBRE_BASE[cat] || cat.toUpperCase();
  return bloque(E, emoji, titulo, lista, prefix, emojiCmd);
}

module.exports = { temaMenuActual, estiloMenu, bloque, categoria, recortar };
