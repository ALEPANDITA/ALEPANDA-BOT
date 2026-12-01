const U = require('../../lib/gata-util');
const TAM = { ssweb: [1280, 800], sspc: [1280, 800], captura: [1280, 800], sstablet: [820, 1100], sshp: [390, 844] };
module.exports = {
  name: 'ssweb', aliases: ['sspc', 'sstablet', 'sshp', 'captura'], category: 'tools',
  description: 'Captura de pantalla de una página: .ssweb google.com (.sshp = celular, .sstablet = tablet)',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    const cmd = String(texto || '').trim().split(/\s+/)[0].replace(prefix, '').toLowerCase();
    let url = U.args(texto).split(/\s+/)[0];
    if (!url) return U.aviso(sock, jid, msg, `Pon la página: *${prefix}ssweb google.com*`, 'FALTA EL LINK');
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    if (!/^https?:\/\/[^\s/]+\.[a-z]{2,}/i.test(url)) return U.aviso(sock, jid, msg, 'Ese link no parece válido.', 'LINK INVÁLIDO');
    const [w, h] = TAM[cmd] || TAM.ssweb;
    try {
      const r = await U.web(`https://image.thum.io/get/width/${w}/crop/${h}/noanimate/${url}`, { timeout: 45000 });
      const tipo = r.headers.get('content-type') || '';
      if (!r.ok || !/image/.test(tipo)) throw new Error('sin imagen');
      const buf = Buffer.from(await r.arrayBuffer());
      return sock.sendMessage(jid, { image: buf, caption: `🖥️ ${url}` }, { quoted: msg });
    } catch (_) { return U.aviso(sock, jid, msg, 'No pude sacar la captura de esa página (puede estar caída o bloquear robots).', 'SIN CAPTURA'); }
  }
};
