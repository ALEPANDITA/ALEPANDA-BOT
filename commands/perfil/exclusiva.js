// PARCHE-EXCLUSIVA: personalizar la tarjeta exclusiva (solo owner o quien tenga acceso)
const { leerDB, guardarDB, getUsuario } = require('../../lib/db');
const EX = require('../../lib/exclusiva');

module.exports = {
  name: 'exclusiva',
  aliases: ['perfilexclusivo', 'tarjetaexclusiva'],
  category: 'perfil',
  description: 'Tarjeta de perfil exclusiva: .exclusiva | on | off | estilo corona/diamante/estrellas/corazones | marca <texto>',
  execute: async (sock, jid, msg, { prefix, texto }) => {
    const remitente = msg.key.participant || msg.key.remoteJid;
    const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
    const db = leerDB();
    const usuario = getUsuario(db, remitente);
    if (!(await EX.tieneAcceso(sock, usuario, remitente, msg, remitente))) {
      return responder('👑 La tarjeta exclusiva es solo para quien el owner autorice. Pídele acceso al owner del bot.');
    }
    const partes = String(texto || '').trim().split(/\s+/).slice(1);
    const op = (partes[0] || '').toLowerCase();
    const valor = partes.slice(1).join(' ').trim();
    const e = EX.datos(usuario);

    if (op === 'off' || op === 'apagar') { e.activa = false; guardarDB(db); return responder('Tarjeta exclusiva apagada: tu perfil sale con el diseño normal. Para volver: ' + prefix + 'exclusiva on'); }
    if (op === 'on' || op === 'encender') { e.activa = true; guardarDB(db); return responder('👑 Tarjeta exclusiva encendida. Mírala con ' + prefix + 'perfil'); }
    if (op === 'estilo') {
      const v = valor.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (!EX.ESTILOS.includes(v)) return responder('Elige un estilo: ' + EX.ESTILOS.join(', ') + '\nEj: ' + prefix + 'exclusiva estilo diamante');
      e.estilo = v; e.activa = true; guardarDB(db);
      return responder('👑 Estilo *' + v + '* guardado. Mírala con ' + prefix + 'perfil');
    }
    if (op === 'marca') {
      if (!valor || /^(quitar|borrar|reset)$/i.test(valor)) { e.marca = ''; guardarDB(db); return responder('Marca del pie quitada (sale "PERFIL EXCLUSIVO").'); }
      if (valor.length > 24) return responder('La marca es muy larga (maximo 24 caracteres).');
      e.marca = valor; guardarDB(db);
      return responder('👑 Marca guardada: *' + valor + '*. Mírala con ' + prefix + 'perfil');
    }
    return responder([
      '👑 *TARJETA EXCLUSIVA*',
      'Estado: ' + (e.activa === false ? 'apagada' : 'encendida') + '  ·  Estilo: ' + (EX.ESTILOS.includes(e.estilo) ? e.estilo : 'corona') + '  ·  Marca: ' + (e.marca || 'PERFIL EXCLUSIVO'),
      '',
      prefix + 'exclusiva on / off',
      prefix + 'exclusiva estilo corona | diamante | estrellas | corazones',
      prefix + 'exclusiva marca <texto>',
      '',
      'Además sirven todos los ' + prefix + 'editarperfil (tema, foto, marco, banner...) y funciona también en la tarjeta de casados.'
    ].join('\n'));
  }
};

// PARCHE-EXCLUSIVA-CORAZONES
