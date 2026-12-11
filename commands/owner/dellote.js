const fs = require('fs');
const path = require('path');
const { leerConfig } = require('../../lib/config');
const { esOwnerBot } = require('../../lib/permisos');
const { advertencia, exito, error: cajaError, caja } = require('../../lib/estilo');
const RAIZ = path.join(__dirname, '..');
const PAPELERA = path.join(RAIZ, '_eliminados');
const MARC = new RegExp('[' + String.fromCharCode(768) + '-' + String.fromCharCode(879) + ']', 'g');
const norm = (t) => String(t || '').normalize('NFD').replace(MARC, '').toLowerCase().trim();
function porArchivo(comandos) {
  const m = new Map();
  for (const c of comandos.values()) {
    if (!c || !c._rutaArchivo) continue;
    if (!m.has(c._rutaArchivo)) m.set(c._rutaArchivo, new Set());
    m.get(c._rutaArchivo).add(c);
  }
  return m;
}
function lotesDe(comandos, cat) {
  const out = [];
  for (const [ruta, set] of porArchivo(comandos)) {
    if (path.basename(path.dirname(ruta)) !== cat) continue;
    if (set.size > 1) out.push({ ruta, nombre: path.basename(ruta, '.js'), cmds: [...set] });
  }
  return out;
}
function quitarMemoria(comandos, test) {
  for (const [k, c] of [...comandos.entries()]) if (c && c._rutaArchivo && test(c._rutaArchivo)) comandos.delete(k);
}
module.exports = {
  name: 'dellote',
  aliases: ['lotes', 'borrarlote', 'dellotes'],
  category: 'owner',
  description: 'Lista y elimina lotes de comandos (varios comandos creados juntos con crearcmd) por categoria. Siempre pide confirmacion.',
  execute: async (sock, jid, msg, { prefix, texto, comandos }) => {
    const send = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    if (!(await esOwnerBot(sock, leerConfig(), msg))) return send(advertencia('Solo un owner del bot puede usar este comando.', { titulo: 'SIN PERMISOS', estilo: 'neon' }));
    const a = (texto || '').trim().split(/\s+/).slice(1).map(norm).filter(Boolean);
    const cat = a[0];
    if (!cat) return send(advertencia(`Uso:\n${prefix}dellote <categoria>  (lista los lotes)\n${prefix}dellote <categoria> <lote>  (pide confirmacion)\n${prefix}dellote <categoria> todo  (toda la categoria, pide confirmacion)`, { titulo: 'LOTES', estilo: 'neon' }));
    if (cat === 'owner') return send(advertencia('La categoria owner esta protegida.', { titulo: 'PROTEGIDO', estilo: 'neon' }));
    if (!fs.existsSync(path.join(RAIZ, cat))) return send(cajaError(`No existe la categoria "${cat}".`));
    const lotes = lotesDe(comandos, cat);
    if (!a[1]) {
      const total = new Set([...comandos.values()].filter((c) => c._rutaArchivo && path.basename(path.dirname(c._rutaArchivo)) === cat)).size;
      if (!lotes.length) return send(caja([`Categoria "${cat}": no hay lotes (${total} comandos sueltos).\n\nSi quieres borrar la categoria completa:\n${prefix}dellote ${cat} todo`], { titulo: 'LOTES', estilo: 'neon' }));
      const l = lotes.map((x) => `- ${x.nombre} (${x.cmds.length} cmds): ${x.cmds.slice(0, 4).map((c) => c.name).join(', ')}${x.cmds.length > 4 ? '...' : ''}`).join('\n');
      return send(caja([`Lotes en "${cat}":\n${l}\n\nBorrar uno:\n${prefix}dellote ${cat} <lote>\nBorrar todo:\n${prefix}dellote ${cat} todo`], { titulo: 'LOTES', estilo: 'neon' }));
    }
    const ok = a[a.length - 1] === 'confirmar';
    const objetivo = a[1];
    if (objetivo === 'todo') {
      const n = new Set([...comandos.values()].filter((c) => c._rutaArchivo && path.basename(path.dirname(c._rutaArchivo)) === cat)).size;
      if (!ok) return send(advertencia(`Vas a quitar TODA la categoria "${cat}" (${n} comandos). Se mueve a commands/_eliminados, no se borra para siempre.\n\nPara confirmar:\n${prefix}dellote ${cat} todo confirmar`, { titulo: 'CONFIRMA', estilo: 'neon' }));
      const dir = path.join(RAIZ, cat);
      fs.mkdirSync(PAPELERA, { recursive: true });
      fs.renameSync(dir, path.join(PAPELERA, `${cat}__${Date.now()}`));
      quitarMemoria(comandos, (r) => path.dirname(r) === dir);
      return send(exito(`Categoria "${cat}" quitada (${n} comandos).`, { titulo: 'DELLOTE', estilo: 'neon' }));
    }
    const lote = lotes.find((x) => norm(x.nombre) === objetivo || norm(x.nombre) === 'lote_' + objetivo);
    if (!lote) return send(cajaError(`No hay un lote "${objetivo}" en "${cat}". Usa ${prefix}dellote ${cat} para ver la lista.`));
    if (!ok) return send(advertencia(`Vas a quitar el lote "${lote.nombre}" (${lote.cmds.length} comandos: ${lote.cmds.map((c) => c.name).join(', ')}).\n\nPara confirmar:\n${prefix}dellote ${cat} ${lote.nombre} confirmar`, { titulo: 'CONFIRMA', estilo: 'neon' }));
    fs.mkdirSync(PAPELERA, { recursive: true });
    fs.renameSync(lote.ruta, path.join(PAPELERA, `${cat}__${lote.nombre}__${Date.now()}.js`));
    quitarMemoria(comandos, (r) => r === lote.ruta);
    return send(exito(`Lote "${lote.nombre}" quitado (${lote.cmds.length} comandos). Respaldo en commands/_eliminados.`, { titulo: 'DELLOTE', estilo: 'neon' }));
  }
};
