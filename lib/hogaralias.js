// Atajos del sistema .hogar: cada uno llama a ".hogar <subcomando> <resto>"
module.exports = function alias({ name, aliases = [], sub, description }) {
  return {
    name,
    aliases,
    category: 'economia',
    description,
    execute: (sock, jid, msg, ctx) => {
      const partes = String(ctx.texto || '').trim().split(/\s+/);
      const resto = partes.slice(1).join(' ');
      return require('../commands/economia/hogar').execute(sock, jid, msg, { ...ctx, texto: `${ctx.prefix}hogar ${sub} ${resto}`.trim() });
    }
  };
};
