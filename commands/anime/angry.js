const { enviarReaccion } = require('../../lib/animereact');

// Lista completa de reacciones de la API de evogb
const reacciones = [
  { name: 'angry', emoji: '😡', desc: 'sentirse enojado', sin: 'está muy enojado/a', con: 'está muy enojado/a con' },
  { name: 'punch', emoji: '👊', desc: 'dar un puñetazo', sin: 'lanza un puñetazo al aire', con: 'le da un puñetazo a' },
  { name: 'kill', emoji: '🔪', desc: 'cometer un asesinato', sin: 'anda con sed de sangre', con: 'acabó con' },
];

module.exports = reacciones.map(r => ({
  name: r.name,
  category: 'anime',
  description: `Interacción de anime (${r.desc}). Uso: .${r.name} [@usuario]`,
  execute: async (sock, jid, msg, ctx) => {
    return enviarReaccion(sock, jid, msg, {
      tipo: r.name,
      emoji: r.emoji,
      conObjetivo: (yo, el) => `@${yo} ${r.con} @${el}`,
      sinObjetivo: (yo) => `@${yo} ${r.sin}`,
      obtener: async () => {
        try {
          const res = await fetch(`https://api.evogb.org/sfw/interaction?key=evogb-WPHlBOdu&type=${r.name}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          const url = json?.url || json?.results?.[0]?.url || json?.result;
          if (url) return { url };
        } catch (e) {
          // Si falla la API principal, usar una alternativa para que nunca falle el comando
        }
        const alt = await fetch(`https://nekos.best/api/v2/${r.name}`);
        const data = await alt.json();
        return { url: data?.results?.[0]?.url };
      }
    });
  }
}));