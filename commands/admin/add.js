const U = require('../../lib/gata-util');
const { exito } = require('../../lib/estilo');
module.exports = {
  name: 'add', aliases: ['agregar', 'añadir'], category: 'admin', groupOnly: true,
  description: 'Agrega gente al grupo: .add 5217771234567',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    if (!(await U.exigirAdmin(sock, jid, msg))) return;
    const nums = [...new Set((U.args(texto).match(/\d[\d\s+\-()]{6,}\d/g) || []).map((n) => n.replace(/\D/g, '')))];
    if (!nums.length) return U.aviso(sock, jid, msg, `Escribe el número con lada: *${prefix}add 5217771234567* (puedes poner varios).`, 'FALTA EL NÚMERO');
    const ok = [], invitados = [], fallo = [];
    for (const n of nums.slice(0, 10)) {
      try {
        const r = await sock.groupParticipantsUpdate(jid, [n + '@s.whatsapp.net'], 'add');
        const st = String((r && r[0] && r[0].status) || '200');
        if (st === '200') ok.push(n);
        else if (st === '403' || st === '408') {
          try { const code = await sock.groupInviteCode(jid); await sock.sendMessage(n + '@s.whatsapp.net', { text: `Te invitan a unirte a un grupo 🐼\nhttps://chat.whatsapp.com/${code}` }); invitados.push(n); } catch (_) { fallo.push(n); }
        } else fallo.push(`${n} (${st === '409' ? 'ya está' : st === '401' ? 'me bloqueó' : st})`);
      } catch (_) { fallo.push(n); }
      await U.dormir(600);
    }
    const l = [];
    if (ok.length) l.push('Agregados: ' + ok.map((n) => '+' + n).join(', '));
    if (invitados.length) l.push('📩 Les mandé el link por privado (tienen la privacidad cerrada): ' + invitados.map((n) => '+' + n).join(', '));
    if (fallo.length) l.push('⚠️ No pude: ' + fallo.join(', '));
    return sock.sendMessage(jid, { text: exito(l.join('\n'), { titulo: 'AGREGAR' }) }, { quoted: msg });
  }
};
