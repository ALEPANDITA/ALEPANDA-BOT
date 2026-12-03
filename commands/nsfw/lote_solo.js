const { enviarReaccion } = require('../../lib/animereact');

const COMANDOS_NSFW = [
  {
    name: 'solo',
    emoji: '🔞',
    description: 'Muestra una reacción NSFW en solo',
    endpoint: 'https://api.purrbot.site/v2/img/nsfw/solo/gif',
    conObjetivo: (yo, el) => `@${yo} se divierte a solas pensando en @${el}`,
    sinObjetivo: (yo) => `@${yo} se divierte a solas`
  },
  {
    name: 'solomale',
    emoji: '🔞',
    description: 'Muestra una reacción solo male NSFW',
    endpoint: 'https://api.purrbot.site/v2/img/nsfw/solo_male/gif',
    conObjetivo: (yo, el) => `@${yo} se divierte a solas pensando en @${el}`,
    sinObjetivo: (yo) => `@${yo} se divierte a solas`
  },
  {
    name: 'threesomefff',
    emoji: '🔞',
    description: 'Muestra una reacción trío FFF NSFW',
    endpoint: 'https://api.purrbot.site/v2/img/nsfw/threesome_fff/gif',
    conObjetivo: (yo, el) => `@${yo} inicia un trío FFF junto a @${el}`,
    sinObjetivo: (yo) => `@${yo} está en un trío FFF`
  },
  {
    name: 'threesomeffm',
    emoji: '🔞',
    description: 'Muestra una reacción trío FFM NSFW',
    endpoint: 'https://api.purrbot.site/v2/img/nsfw/threesome_ffm/gif',
    conObjetivo: (yo, el) => `@${yo} inicia un trío FFM junto a @${el}`,
    sinObjetivo: (yo) => `@${yo} está en un trío FFM`
  },
  {
    name: 'threesomemmf',
    emoji: '🔞',
    description: 'Muestra una reacción trío MMF NSFW',
    endpoint: 'https://api.purrbot.site/v2/img/nsfw/threesome_mmf/gif',
    conObjetivo: (yo, el) => `@${yo} inicia un trío MMF junto a @${el}`,
    sinObjetivo: (yo) => `@${yo} está en un trío MMF`
  }
];

module.exports = COMANDOS_NSFW.map((cmd) => ({
  name: cmd.name,
  category: 'nsfw',
  description: cmd.description,
  execute: (sock, jid, msg) => enviarReaccion(sock, jid, msg, {
    tipo: cmd.name,
    emoji: cmd.emoji,
    conObjetivo: cmd.conObjetivo,
    sinObjetivo: cmd.sinObjetivo,
    obtener: async () => {
      const res = await fetch(cmd.endpoint);
      const data = await res.json();
      return { url: data.link };
    }
  })
}));