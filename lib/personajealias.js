// Atajos del sistema .personaje: cada uno llama a ".personaje <sub> <resto>"
module.exports = function alias({ name, aliases = [], sub, description }) {
  return {
    name, aliases, category: 'economia', description,
    execute: (sock, jid, msg, ctx) => {
      const partes = String(ctx.texto || '').trim().split(/\s+/);
      const resto = partes.slice(1).join(' ');
      return require('../commands/economia/personaje').execute(sock, jid, msg, { ...ctx, texto: `${ctx.prefix}personaje ${sub} ${resto}`.trim() });
    }
  };
};
