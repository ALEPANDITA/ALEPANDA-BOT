const U = require('../../lib/gata-util');
module.exports = {
  name: 'gitclone', aliases: ['clonarrepo', 'clonarepo', 'repozip'], category: 'tools',
  description: 'Descarga un repositorio de GitHub en .zip: .gitclone https://github.com/usuario/repo',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const m = U.args(texto).match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+)/i);
    if (!m) return U.aviso(sock, jid, msg, `Pon el link del repo: *${prefix}gitclone https://github.com/usuario/repo*`, 'FALTA EL LINK');
    const dueno = m[1], repo = m[2].replace(/\.git$/i, '');
    try {
      const info = await U.web(`https://api.github.com/repos/${dueno}/${repo}`);
      if (info.status === 404) return U.aviso(sock, jid, msg, 'No encontré ese repositorio (¿es privado?).', 'NO ENCONTRADO');
      const d = await info.json();
      if ((d.size || 0) > 90000) return U.aviso(sock, jid, msg, `El repo pesa ${(d.size / 1024).toFixed(0)} MB, WhatsApp solo deja mandar hasta ~100 MB.`, 'MUY GRANDE');
      await sock.sendMessage(jid, { text: `⏳ Descargando *${dueno}/${repo}*...` }, { quoted: msg });
      const z = await U.web(`https://api.github.com/repos/${dueno}/${repo}/zipball`, { timeout: 120000 });
      if (!z.ok) throw new Error('zip ' + z.status);
      const buf = Buffer.from(await z.arrayBuffer());
      return sock.sendMessage(jid, { document: buf, mimetype: 'application/zip', fileName: `${repo}.zip`, caption: `📦 ${d.full_name}\n⭐ ${d.stargazers_count} · 🍴 ${d.forks_count}\n${d.description || ''}` }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'No pude descargar ese repositorio ahora.', 'ERROR'); }
  }
};
