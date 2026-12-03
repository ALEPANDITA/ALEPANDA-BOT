'use strict';
const FUSION = { casino: 'economia', arcade: 'economia' };
const SUB_ORDEN = { economia: 0, casino: 1, arcade: 2 };
const ORDEN_CATEGORIAS = ['general', 'subbot', 'perfil', 'admin', 'download', 'fun', 'economia', 'casino', 'arcade', 'gacha', 'gacha-anime', 'niveles', 'anime', 'interaction', 'ia', 'tools', 'logo', 'logovideo', 'config', 'nsfw'];
const OCULTOS = new Set(['ytelegir', 'pptjugar', 'pelis_handler']);

const FAMILIAS = [
  { id: 'personaje', info: 'infopersonaje', titulo: 'PERSONAJES', emoji: '🧍', principal: 'personaje', hijos: ['tiendaropa', 'comprarropa', 'guardarropa', 'vestir', 'quitarropa'] },
  { id: 'hogar', info: 'infohogar', titulo: 'HOGAR', emoji: '🏡', principal: 'hogar', hijos: ['casas', 'comprarcasa', 'mudarse', 'tiendadeco', 'decorar', 'mejorar', 'quitardeco', 'bodega', 'cuadro', 'habitacion', 'compartircasa', 'expulsarcasa', 'salirdecasa', 'visitar', 'tophogar'] },
  { id: 'negocio', info: 'infonegocio', titulo: 'NEGOCIOS Y SUBASTAS', emoji: '🏢', principal: 'negocio', hijos: ['recolectar', 'mapa', 'subasta', 'pujar'] },
  { id: 'banco', info: 'infobanco', titulo: 'BANCO', emoji: '🏦', principal: 'banco', hijos: ['depositar', 'retirar', 'prestamo'] },
  { id: 'accesorios', info: 'infoaccesorios', titulo: 'ACCESORIOS DE PERFIL', emoji: '🎩', principal: 'accesorios', hijos: ['comprarac', 'equipar', 'desequipar'] },
  { id: 'arcade', info: 'infoarcade', titulo: 'ARCADE', emoji: '🕹️', principal: 'arcade', hijos: ['flappy', 'reclamar'] },
  { id: 'gacha', info: 'infogacha', titulo: 'GACHA DE PERSONAJES', emoji: '🎁', principal: 'rollwaifu', hijos: ['harem', 'album', 'topwaifus', 'vender'] },
  { id: 'gachaanime', info: 'infogachaanime', titulo: 'GACHA ANIME Y MERCADO', emoji: '🎴', principal: 'rollanime', hijos: ['claim', 'sobre', 'coleccionanime', 'mercado', 'mercadoanime', 'venderanime', 'compraranime', 'cancelarventaanime', 'subastaranime', 'subastasanime', 'pujaranime'] },
  { id: 'familia', info: 'infofamilia', titulo: 'MATRIMONIO Y FAMILIA', emoji: '💍', principal: 'casar', hijos: ['divorcio', 'adoptar', 'desadoptar', 'marryhistory'] },
  { id: 'perfil', info: 'infoperfil', titulo: 'PERFIL', emoji: '🪪', principal: 'perfil', hijos: ['editarperfil', 'setbirth', 'setdesc', 'setgenre'] },
  { id: 'welcome', info: 'infowelcome', titulo: 'BIENVENIDA Y DESPEDIDA', emoji: '👋', principal: 'welcome', hijos: ['bye', 'setwelcome', 'setbye', 'welcomemulti', 'byemulti', 'welcomeaudio', 'byeaudio'] },
  { id: 'proteccion', info: 'infoproteccion', titulo: 'PROTECCIONES DEL GRUPO', emoji: '🛡️', principal: 'antilink', hijos: ['antispam', 'antiflood', 'antifake', 'antiraid'] },
  { id: 'mute', info: 'infomute', titulo: 'SILENCIAR USUARIOS', emoji: '🔇', principal: 'mute', hijos: ['unmute', 'mutelist'] },
  { id: 'menciones', info: 'infomenciones', titulo: 'MENCIONAR A TODOS', emoji: '📣', principal: 'tagall', hijos: ['hidetag', 'n'] },
  { id: 'youtube', info: 'infoyoutube', titulo: 'YOUTUBE', emoji: '▶️', principal: 'play', hijos: ['ytsearch', 'ytmp3', 'ytmp4'] },
  { id: 'stickers', info: 'infosticker', titulo: 'STICKERS', emoji: '🖼️', principal: 'sticker', hijos: ['stickerneon', 'stickertexto', 'stickervideo', 'stickersonido', 'stickersonidovip', 'quitarvip', 'qc', 'brat', 'brat2', 'emojimix', 'ssearch', 'stickerpack', 'reacsticker'] },
  { id: 'audio', info: 'infoaudio', titulo: 'EFECTOS DE AUDIO', emoji: '🎧', principal: null, visible: true, categoria: 'tools', descripcion: 'Lista de efectos para tus audios (responde a un audio con el efecto)', hijos: ['audio8d', 'bass', 'blown', 'deep', 'demon', 'earrape', 'eco', 'fast', 'fat', 'nightcore', 'radio', 'reverse', 'robot', 'slow', 'smooth', 'tremolo', 'tupai', 'vibrato'] }
];

const HIJOS = new Map();
for (const f of FAMILIAS) for (const h of f.hijos) HIJOS.set(h, f);

function agrupar(comandos, esComandoOwner) {
  const categorias = {};
  const sub = new Map();
  const vistos = new Set();
  for (const c of new Set(comandos.values())) {
    if (!c || !c.name || vistos.has(c.name)) continue;
    vistos.add(c.name);
    if (esComandoOwner(c) || c.ocultoMenu || OCULTOS.has(c.name)) continue;
    const fam = HIJOS.get(c.name);
    if (fam && comandos.has(fam.info)) continue;
    const real = c.category || 'general';
    const cat = FUSION[real] || real;
    if (!categorias[cat]) categorias[cat] = [];
    categorias[cat].push(c);
    sub.set(c.name, SUB_ORDEN[real] ?? 0);
  }
  for (const cat of Object.keys(categorias)) {
    categorias[cat].sort((a, b) => (sub.get(a.name) - sub.get(b.name)) || a.name.localeCompare(b.name, 'es'));
  }
  const categoriasOrdenadas = [
    ...ORDEN_CATEGORIAS.filter((c) => categorias[c]),
    ...Object.keys(categorias).filter((c) => !ORDEN_CATEGORIAS.includes(c))
  ];
  return { categorias, categoriasOrdenadas };
}

function pistasDe(comandos, prefix) {
  const o = {};
  for (const f of FAMILIAS) if (f.principal && comandos.has(f.principal) && comandos.has(f.info)) o[f.principal] = `Mas: ${prefix}${f.info}`;
  return o;
}

module.exports = { FUSION, FAMILIAS, HIJOS, OCULTOS, ORDEN_CATEGORIAS, agrupar, pistasDe };
