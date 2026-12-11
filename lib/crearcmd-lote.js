const fs = require('fs');
const path = require('path');
const { advertencia, caja } = require('./estilo');
const { diagnosticarComando } = require('./diagnostico-red');
const plan = require('./crearcmd-plan');
const MARC = new RegExp('[' + String.fromCharCode(768) + '-' + String.fromCharCode(879) + ']', 'g');
const norm = (t) => String(t || '').normalize('NFD').replace(MARC, '').toLowerCase().trim();

function lotes(comandos) {
  const m = new Map();
  for (const c of comandos.values()) {
    if (!c || !c._rutaArchivo) continue;
    if (!m.has(c._rutaArchivo)) m.set(c._rutaArchivo, new Set());
    m.get(c._rutaArchivo).add(c);
  }
  return [...m].filter(([, s]) => s.size > 1).map(([ruta, s]) => ({
    ruta, nombre: path.basename(ruta, '.js'), cat: path.basename(path.dirname(ruta)), cmds: [...s]
  }));
}

async function editar({ sock, jid, msg, comandos, prefix, argumentos }) {
  const m = /^(?:editar\s+)?lote\s+(\S+)\s*([\s\S]*)$/i.exec(argumentos || '');
  if (!m) return false;
  const send = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
  let pedido = norm(m[1]);
  let cat = null;
  if (pedido.includes('/')) [cat, pedido] = pedido.split('/');
  const todos = lotes(comandos);
  const hallados = todos.filter((l) => (!cat || l.cat === cat) && (norm(l.nombre) === pedido || norm(l.nombre) === 'lote_' + pedido));
  if (!hallados.length) {
    const lista = todos.map((l) => `- ${l.cat}/${l.nombre} (${l.cmds.length} cmds)`).join('\n') || '(no hay lotes)';
    return send(caja([`No encontre el lote "${m[1]}". Lotes que existen:\n${lista}`], { titulo: 'LOTE NO ENCONTRADO', estilo: 'neon' }));
  }
  if (hallados.length > 1) {
    return send(advertencia(`Hay ${hallados.length} lotes con ese nombre:\n${hallados.map((l) => `- ${l.cat}/${l.nombre}`).join('\n')}\n\nEscribe ${prefix}crearcmd lote categoria/lote <cambio>`, { titulo: 'ELIGE CUAL', estilo: 'neon' }));
  }
  const lote = hallados[0];
  const cambio = m[2].trim();
  if (!cambio) {
    return send(caja([`Lote ${lote.cat}/${lote.nombre} (${lote.cmds.length} comandos):\n${lote.cmds.map((c) => c.name).join(', ')}\n\nDime que quieres cambiarle:\n${prefix}crearcmd lote ${lote.nombre} <cambio>\n\nEj: ${prefix}crearcmd lote ${lote.nombre} cambia el endpoint a https://... y agrega 5 reacciones mas`], { titulo: 'EDITAR LOTE', estilo: 'neon' }));
  }
  const pend = plan.obtenerPlan(jid);
  if (pend && pend.ocupado) return send('Todavia estoy terminando el comando anterior, dame un momento.');
  plan.descartarPlan(jid);
  const codigoActual = fs.readFileSync(lote.ruta, 'utf-8');
  await send(`Reviso el lote ${lote.cat}/${lote.nombre} completo (${lote.cmds.length} comandos) y te cuento que cambiaria...`);
  const diag = await diagnosticarComando(codigoActual);
  await sock.sendMessage(jid, { text: caja([diag.resumenTexto], { titulo: 'DIAGNOSTICO EN VIVO', estilo: 'neon' }) });
  return plan.iniciarPlanArreglo({
    sock, jid, msg, comandos, prefix, comando: lote.cmds[0], rutaOriginal: lote.ruta, codigoActual,
    diagnostico: diag.resumenTexto, descripcionProblema: `EDITA EL LOTE COMPLETO (${lote.cmds.length} comandos). Cambio pedido: ${cambio}`
  });
}

module.exports = { editar };
