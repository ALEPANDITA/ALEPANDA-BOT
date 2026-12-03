const fs = require('fs');
const path = require('path');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const { advertencia, exito } = require('../../lib/estilo');

// Aqui es donde .delcmd manda los comandos que quita (no los borra, los guarda por si te arrepientes).
const CARPETA_ELIMINADOS = path.join(__dirname, '..', '_eliminados');
const MAX_EN_LISTA = 12;

function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function tamano(bytes) {
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function hace(ms) {
  const min = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
}

// Solo los .js sueltos que dejo .delcmd (categoria__nombre__fecha.js). Las subcarpetas de respaldo
// (mantenimiento, duplicados...) no se tocan.
function leerEliminados() {
  const archivos = [];
  const carpetas = [];
  if (!fs.existsSync(CARPETA_ELIMINADOS)) return { archivos, carpetas };
  for (const entrada of fs.readdirSync(CARPETA_ELIMINADOS, { withFileTypes: true })) {
    if (entrada.isDirectory()) { carpetas.push(entrada.name); continue; }
    if (!entrada.isFile() || !entrada.name.endsWith('.js')) continue;
    const ruta = path.join(CARPETA_ELIMINADOS, entrada.name);
    const stat = fs.statSync(ruta);
    const m = entrada.name.match(/^(.+?)__(.+)__(\d{10,})\.js$/);
    const fechaNombre = m ? Number(m[3]) : 0;
    archivos.push({
      ruta,
      bytes: stat.size,
      etiqueta: m ? `${m[1]}/${m[2]}` : entrada.name.replace(/\.js$/, ''),
      cuando: fechaNombre > 1e12 && fechaNombre <= Date.now() ? fechaNombre : stat.mtimeMs
    });
  }
  archivos.sort((a, b) => b.cuando - a.cuando);
  return { archivos, carpetas };
}

module.exports = {
  name: 'limpiareliminados',
  aliases: ['vaciareliminados', 'limpiardelcmd', 'vaciarpapelera'],
  category: 'owner',
  description: 'Vacia la carpeta donde .delcmd guarda lo que quita. Te muestra la lista y pide confirmacion (solo owner).',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const config = leerConfig();
    const autorizado = await esOwnerBot(sock, config, msg);
    if (!autorizado) {
      return sock.sendMessage(jid, { text: advertencia('Solo un owner del bot puede usar este comando.', { titulo: 'SIN PERMISOS', estilo: 'neon' }) });
    }

    const args = (texto || '').trim().split(/\s+/).slice(1).map(normalizar);
    const confirmado = ['si', 'confirmar', 'confirmo', 'ok'].includes(args[0]);

    const { archivos, carpetas } = leerEliminados();
    const notaCarpetas = carpetas.length
      ? `\n\nLas carpetas de respaldo (${carpetas.join(', ')}) no se tocan.`
      : '';

    if (!archivos.length) {
      return sock.sendMessage(jid, {
        text: exito(`No hay nada que limpiar: .delcmd no tiene comandos guardados en la carpeta de eliminados.${notaCarpetas}`, { titulo: 'LIMPIAR ELIMINADOS', estilo: 'neon' })
      });
    }

    const total = archivos.reduce((suma, a) => suma + a.bytes, 0);

    if (!confirmado) {
      const lista = archivos.slice(0, MAX_EN_LISTA).map((a) => `• ${a.etiqueta} (${hace(a.cuando)})`);
      if (archivos.length > MAX_EN_LISTA) lista.push(`• ...y ${archivos.length - MAX_EN_LISTA} mas`);
      return sock.sendMessage(jid, {
        text: advertencia(
          `Hay ${archivos.length} comando${archivos.length === 1 ? '' : 's'} guardado${archivos.length === 1 ? '' : 's'} por .delcmd (${tamano(total)}):\n\n${lista.join('\n')}\n\nSi los borras ya no se pueden recuperar.\nPara borrarlos escribe: ${prefix}limpiareliminados si${notaCarpetas}`,
          { titulo: 'LIMPIAR ELIMINADOS', estilo: 'neon' }
        )
      });
    }

    let borrados = 0;
    let liberado = 0;
    const fallos = [];
    for (const archivo of archivos) {
      try {
        fs.unlinkSync(archivo.ruta);
        borrados++;
        liberado += archivo.bytes;
      } catch (err) {
        fallos.push(`${archivo.etiqueta} (${err.message})`);
      }
    }

    const resultado = [`Se borraron ${borrados} de ${archivos.length} comandos eliminados (${tamano(liberado)} liberados).`];
    if (fallos.length) resultado.push(`\nNo pude borrar:\n${fallos.map((f) => `• ${f}`).join('\n')}`);
    await sock.sendMessage(jid, {
      text: exito(`${resultado.join('\n')}${notaCarpetas}`, { titulo: 'LIMPIAR ELIMINADOS', estilo: 'neon' })
    });
  }
};
