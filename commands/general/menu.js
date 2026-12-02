const { leerConfig } = require('../../lib/config');
const { caja } = require('../../lib/estilo');
const { temaMenuActual, estiloMenu, categoria } = require('../../lib/menu-temas');
const { esComandoOwner } = require('../../lib/menuowner');
const fs = require('fs');
const path = require('path');

const menuMedia = require('../../lib/menumedia');

// Cache en memoria del buffer del menu (video o imagen), para no releer el
// archivo del disco entero en CADA .menu que pidan. Se invalida solo si el
// archivo cambia (por .setmenuvideo/.setmenuimg/.delmenuvideo/.delmenuimg),
// comparando la fecha de modificacion, asi que sigue actualizandose bien.
const cacheMenuMedia = new Map(); // ruta -> { tipo: 'video'|'imagen', buffer, mtimeMs, ruta }

// jid: chat donde se pidio el menu (cada grupo puede tener su propia imagen/video)
function obtenerBufferMenu(jid) {
  const rutaActual = menuMedia.rutaParaMenu(jid);
  if (!rutaActual) return null;

  const stat = fs.statSync(rutaActual);
  const guardado = cacheMenuMedia.get(rutaActual);
  if (guardado && guardado.mtimeMs === stat.mtimeMs) return guardado;

  const nuevo = {
    tipo: menuMedia.esVideo(rutaActual) ? 'video' : 'imagen',
    buffer: fs.readFileSync(rutaActual),
    mtimeMs: stat.mtimeMs,
    ruta: rutaActual
  };
  cacheMenuMedia.set(rutaActual, nuevo);
  return nuevo;
}

// 'owner' ya no va aqui: los comandos de owner solo salen en .menuowner
const ordenCategorias = ['general', 'subbot', 'perfil', 'admin', 'download', 'fun', 'economia', 'casino', 'arcade', 'gacha', 'gacha-anime', 'niveles', 'anime', 'interaction', 'ia', 'tools', 'logo', 'logovideo', 'config', 'nsfw'];

// Cuantos alias numerados (.menu1, .menu2, ...) se registran de entrada.
const MAX_PAGINAS_ALIAS = 30;

module.exports = {
  name: 'menu',
  // Ojo: estos van en 'aliasesOcultas' (no en 'aliases') a proposito. El bot los
  // registra igual para que .menu2, .menu3, etc funcionen, pero al no estar en
  // 'aliases' no aparecen listados junto a .menu en el propio .menu.
  aliasesOcultas: Array.from({ length: MAX_PAGINAS_ALIAS }, (_, i) => `menu${i + 1}`),
  category: 'general',
  description: 'Muestra el menu de comandos (o una categoria a la vez con .menu1, .menu2, etc)',
  execute: async (sock, jid, msg, { prefix, texto, comandos }) => {
    // Registro obligatorio: sin registrarse (.registrar <nombre> <edad> <hombre/mujer>) no se muestra el menu.
    // Los owners pasan sin registrarse. Si el chequeo falla por algo raro, se muestra el menu igual (no se bloquea a nadie por un error).
    try {
      const { esOwnerBot } = require('../../lib/permisos');
      const { obtenerRegistro } = require('../../lib/registro');
      let metadata = null;
      if (String(jid).endsWith('@g.us')) { try { metadata = await sock.groupMetadata(jid); } catch (_) { metadata = null; } }
      if (!(await esOwnerBot(sock, leerConfig(), msg)) && !(await obtenerRegistro(sock, msg, jid, metadata))) {
        return sock.sendMessage(jid, {
          text: caja([
            'Para usar el menu primero tienes que registrarte.', '',
            `Escribe: ${prefix}registrar <nombre> <edad> <hombre o mujer>`,
            `Ejemplo: ${prefix}registrar Ale 20 mujer`
          ], { titulo: 'REGISTRO', estilo: 'neon' })
        }, { quoted: msg });
      }
    } catch (err) { console.error('[registro] No pude revisar el registro para el menu:', err && err.message ? err.message : err); }

    const categorias = {};
    const emojiComando = leerConfig().menuEmoji || null; // null = el emoji por defecto de cada tema

    for (const comando of comandos.values()) {
      if (esComandoOwner(comando)) continue; // los de owner van en .menuowner
      const cat = comando.category || 'general';
      if (!categorias[cat]) categorias[cat] = [];
      if (!categorias[cat].some((c) => c.name === comando.name)) {
        categorias[cat].push(comando);
      }
    }

    const categoriasOrdenadas = [
      ...ordenCategorias.filter((cat) => categorias[cat]),
      ...Object.keys(categorias).filter((cat) => !ordenCategorias.includes(cat))
    ];

    for (const cat of Object.keys(categorias)) {
      categorias[cat].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }

    const totalComandos = Object.values(categorias).reduce((acc, arr) => acc + arr.length, 0);
    const totalPaginas = categoriasOrdenadas.length;

    // Detecta el numero de pagina de dos formas: pegado (.menu2) o como
    // argumento separado con espacio (.menu 2) - las dos deben funcionar igual.
    const partesTexto = (texto || '').trim().split(/\s+/);
    const primeraPalabra = partesTexto[0] || '';
    const segundaPalabra = partesTexto[1] || '';

    const matchPegado = primeraPalabra.match(/menu(\d+)$/i);
    const numeroSuelto = /^\d+$/.test(segundaPalabra) ? parseInt(segundaPalabra, 10) : null;
    const paginaSolicitada = matchPegado ? parseInt(matchPegado[1], 10) : numeroSuelto;

    if (paginaSolicitada !== null) {
      if (paginaSolicitada < 1 || paginaSolicitada > totalPaginas) {
        return sock.sendMessage(jid, {
          text: `No hay una categoria numero ${paginaSolicitada}. Hay ${totalPaginas} en total: ${prefix}menu1 hasta ${prefix}menu${totalPaginas}.\n\nEscribe ${prefix}menu para ver todas de un jalon.`
        }, { quoted: msg });
      }

      const E = estiloMenu(temaMenuActual());
      const cat = categoriasOrdenadas[paginaSolicitada - 1];
      let texto2 = `${E.pagina(paginaSolicitada, totalPaginas)}\n\n`;
      texto2 += categoria(E, cat, categorias[cat], prefix, emojiComando);
      texto2 += `${E.sepNav}\n`;
      if (paginaSolicitada > 1) texto2 += `${E.nav.ant} Anterior: ${prefix}menu${paginaSolicitada - 1}\n`;
      if (paginaSolicitada < totalPaginas) texto2 += `${E.nav.sig} Siguiente: ${prefix}menu${paginaSolicitada + 1}\n`;
      texto2 += `${E.nav.todo} Menu completo: ${prefix}menu`;

      return sock.sendMessage(jid, { text: texto2 }, { quoted: msg });
    }

    const E = estiloMenu(temaMenuActual());
    let texto3 = `${E.banner('ALEPANDA BOT', 'Modo Panda Rudo', true)}\n\n`;
    texto3 += `${E.saludo()}\n`;
    texto3 += `_${E.lema}_\n`;
    const cuenta = E.cuenta();
    if (cuenta) texto3 += `${cuenta}\n`;
    texto3 += `\n${E.caja(E.tituloDatos, [
      `${E.ic.prefijo} Prefijo de combate: [ ${prefix} ]`,
      `${E.ic.tecnicas} Tecnicas disponibles: ${totalComandos}`,
      `${E.ic.cats} Categorias: ${totalPaginas}`,
      `${E.ic.alfa} Alfa del clan: *ALEPANDITA*`,
      `${E.ic.contacto} Contacto directo: https://wa.me/527732654942`
    ])}\n\n`;
    if (E.indice) texto3 += `${E.indice(categoriasOrdenadas.map((c, i) => ({ n: i + 1, cat: c, cant: categorias[c].length })), prefix)}\n\n`;
    texto3 += `${E.ic.partes} ¿Prefieres verlo por partes? Escribe ${prefix}menu1 hasta ${prefix}menu${totalPaginas} (una categoria a la vez).\n\n`;

    for (const cat of categoriasOrdenadas) {
      texto3 += categoria(E, cat, categorias[cat], prefix, emojiComando);
    }

    texto3 += E.cierre(prefix);

    const media = obtenerBufferMenu(jid);
    if (media?.tipo === 'video') {
      await sock.sendMessage(jid, { video: media.buffer, caption: texto3, gifPlayback: true });
    } else if (media?.tipo === 'imagen') {
      await sock.sendMessage(jid, { image: media.buffer, caption: texto3 });
    } else {
      await sock.sendMessage(jid, { text: texto3 });
    }
  }
};
