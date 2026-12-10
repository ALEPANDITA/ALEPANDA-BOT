// Envio secreto dentro del grupo (solo lo ven los dispositivos del jugador elegido).
// Requiere el parche scripts/patch-ghost-send.cjs aplicado a Ultra Baileys.
// NUNCA cae a un mensaje normal de grupo: si falla, devuelve via:'failed'.

function dispositivosPropios(sock) {
  return new Set([
    sock.user && sock.user.id, sock.user && sock.user.lid,
    sock.authState && sock.authState.creds && sock.authState.creds.me && sock.authState.creds.me.id,
    sock.authState && sock.authState.creds && sock.authState.creds.me && sock.authState.creds.me.lid
  ].filter(Boolean));
}

function filtrarPorModo(targets, modo) {
  if (modo === 'lid') { const x = targets.filter((t) => t.endsWith('@lid')); if (x.length) return x; }
  else if (modo === 'pn') { const x = targets.filter((t) => t.endsWith('@s.whatsapp.net')); if (x.length) return x; }
  return targets;
}

function esperarAck(sock, messageId, ms) {
  const ws = sock && sock.ws;
  if (!ws || typeof ws.on !== 'function' || typeof ws.off !== 'function' || ms <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    let listo = false;
    const fin = (err) => {
      if (listo) return; listo = true; clearTimeout(timer);
      try { ws.off('frame', onFrame); ws.off('CB:ack,class:message', onAck); } catch (_) {}
      resolve(err);
    };
    const onAck = (node) => {
      const a = node && node.attrs;
      if (!a || a.id !== messageId) return;
      fin(a.error ? `WA ACK error=${a.error}` : null);
    };
    const onFrame = (f) => { if (f && f.attrs && f.attrs.id === messageId && f.tag === 'ack') onAck(f); };
    const timer = setTimeout(() => fin(null), ms);
    ws.on('frame', onFrame);
    ws.on('CB:ack,class:message', onAck);
  });
}

// Un envio secreto a la vez por grupo (el parche toca las claves del remitente)
const colas = new Map();
async function conCandado(grupo, fn) {
  const previo = colas.get(grupo) || Promise.resolve();
  const sig = previo.catch(() => undefined).then(fn);
  const marca = sig.catch(() => undefined);
  colas.set(grupo, marca);
  try { return await sig; } finally { if (colas.get(grupo) === marca) colas.delete(grupo); }
}

async function enviarSecretoAlGrupo(sock, grupo, targets, mensaje, opciones = {}) {
  if (!sock.user || !sock.user.id) throw new Error('Socket sin sesion');
  if (!String(grupo).endsWith('@g.us')) throw new Error('JID de grupo invalido');
  const crudos = Array.from(new Set(targets.map((t) => String(t || '').trim()).filter(Boolean)));
  if (!crudos.length) throw new Error('Sin destinatarios');
  const limpios = filtrarPorModo(crudos, opciones.addressingMode);
  const propios = dispositivosPropios(sock);
  const { generateMessageIDV2 } = require('@whiskeysockets/baileys');

  return conCandado(grupo, async () => {
    if (typeof sock.getUSyncDevices !== 'function' || typeof sock.assertSessions !== 'function') {
      throw new Error('Esta version de Baileys no expone getUSyncDevices/assertSessions');
    }
    const devs = await sock.getUSyncDevices(limpios, true, false);
    const destinos = [...new Set(devs.map((d) => d && d.jid).filter((j) => j && !propios.has(j)))];
    if (!destinos.length) throw new Error('No encontre dispositivos del jugador');

    const messageId = generateMessageIDV2(sock.user.id);
    const ack = esperarAck(sock, messageId, opciones.ackTimeoutMs == null ? 1200 : opciones.ackTimeoutMs);
    try {
      await sock.assertSessions(destinos, false);
      await sock.relayMessage(grupo, mensaje, { messageId, ghostTargets: destinos });
      const errAck = await ack;
      if (errAck) throw new Error(errAck);
    } catch (e) {
      await ack.catch(() => null);
      throw new Error(`No se pudo entregar en secreto: ${e && e.message || e}`);
    }
    return { messageId, dispositivos: destinos.length };
  });
}

// Entrega un texto secreto. Devuelve { via: 'ghost' | 'failed', error? }. Nunca manda el texto al grupo.
async function entregarSecreto(sock, grupo, candidatos, texto, opciones = {}) {
  try {
    const r = await enviarSecretoAlGrupo(sock, grupo, candidatos, { conversation: texto }, opciones);
    return { via: 'ghost', messageId: r.messageId, dispositivos: r.dispositivos };
  } catch (e) {
    // el log NO incluye el texto secreto
    console.warn(`[ghostsend] fallo grupo=${String(grupo).split('@')[0]} motivo=${e && e.message || 'desconocido'}`);
    return { via: 'failed', error: e && e.message || 'error' };
  }
}

module.exports = { enviarSecretoAlGrupo, entregarSecreto };
