const U = require('../../lib/gata-util');
const { caja } = require('../../lib/estilo');
module.exports = {
  name: 'githubstalk', aliases: ['ghstalk', 'usergithub', 'githubuser'], category: 'tools',
  description: 'Perfil de un usuario de GitHub: .githubstalk usuario',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const u = U.args(texto).split(/\s+/)[0];
    if (!u) return U.aviso(sock, jid, msg, `Escribe el usuario: *${prefix}githubstalk torvalds*`, 'FALTA EL USUARIO');
    try {
      const r = await U.web('https://api.github.com/users/' + encodeURIComponent(u), { headers: { Accept: 'application/vnd.github+json' } });
      if (r.status === 404) return U.aviso(sock, jid, msg, 'Ese usuario no existe en GitHub.', 'NO ENCONTRADO');
      if (!r.ok) throw new Error('http ' + r.status);
      const d = await r.json();
      const l = [`👤 *${d.name || d.login}* (@${d.login})`, d.bio ? `📝 ${d.bio}` : '', d.company ? `🏢 ${d.company}` : '', d.location ? `📍 ${d.location}` : '', d.blog ? `🌐 ${d.blog}` : '',
        `📦 Repos: ${d.public_repos} · 📚 Gists: ${d.public_gists}`, `👥 Seguidores: ${d.followers} · Siguiendo: ${d.following}`, `📅 Creado: ${String(d.created_at).slice(0, 10)}`, `🔗 ${d.html_url}`].filter(Boolean);
      return sock.sendMessage(jid, { image: { url: d.avatar_url }, caption: caja(l, { titulo: 'GITHUB' }) }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'GitHub no respondió, intenta en un rato.', 'ERROR'); }
  }
};
