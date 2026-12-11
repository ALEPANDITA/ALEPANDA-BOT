const { enviarReaccion } = require("../../lib/animereact");
const { getApiKey } = require("../../lib/apikeys");

const reaccionesNSFW = [
  { name: 'spank', con: (yo, el) => `@${yo} le da una nalgada fuerte y con ganas a @${el}, dejando su piel roja y caliente. 💢`, sin: (yo) => `@${yo} se da unas buenas nalgadas con desesperación. 💢` },
  { name: 'undress', con: (yo, el) => `@${yo} le quita la ropa lentamente a @${el}, dejando su cuerpo completamente desnudo y expuesto. 🥵`, sin: (yo) => `@${yo} se quita la ropa de golpe, quedando sin nada puesto. 🥵` },
  { name: 'yuri', con: (yo, el) => `@${yo} abraza y besa apasionadamente a @${el}, frotando sus cuerpos y sus genitales en un acto lésbico muy íntimo. 🔥`, sin: (yo) => `@${yo} se masturba pensando en un encuentro lésbico intenso. 🔥` },
  { name: 'sixnine', con: (yo, el) => `@${yo} y @${el} se ponen en posición 69, estimulándose los genitales con la boca al mismo tiempo sin parar. 👅`, sin: (yo) => `@${yo} suspira deseando una buena sesión en 69. 👅` },
  { name: 'anal', con: (yo, el) => `@${yo} penetra duramente por el ano a @${el}, haciéndole gemir con cada embestida profunda. 🍑`, sin: (yo) => `@${yo} se prepara buscando algo con qué estimularse analmente. 🍑` },
  { name: 'fuck', con: (yo, el) => `@${yo} penetra con muchísima fuerza y pasión a @${el}, llenando la habitación de gemidos y sudor. 💦`, sin: (yo) => `@${yo} se muerde los labios con ganas de tener sexo duro. 💦` },
  { name: 'cummoth', con: (yo, el) => `@${yo} se viene con fuerza dentro de la boca de @${el}, tragándose todo el semen caliente. 💧`, sin: (yo) => `@${yo} eyacula con fuerza sobre su propia mano. 💧` },
  { name: 'suckboobs', con: (yo, el) => `@${yo} chupa y muerde con desesperación los pechos de @${el}, haciendo que se arquee de placer. 🍈`, sin: (yo) => `@${yo} se exita apretando y masajeando sus propios pechos. 🍈` },
  { name: 'cumshot', con: (yo, el) => `@${yo} eyacula de forma intensa y le llena el pecho y el rostro de semen caliente a @${el}. 💦`, sin: (yo) => `@${yo} se viene con fuerza, salpicando todo a su alrededor. 💦` },
  { name: 'lickpussy', con: (yo, el) => `@${yo} le lame la vulva con tanta intensidad y lengua a @${el} que la hace temblar de placer. 👅`, sin: (yo) => `@${yo} se toca y se estimula la zona baja con desesperación. 👅` },
  { name: 'lickdick', con: (yo, el) => `@${yo} mete todo el pene de @${el} en su boca, lambiéndolo y succionándolo con baba y lujuria. 🍆`, sin: (yo) => `@${yo} se relame los labios pensando en un buen miembro. 🍆` },
  { name: 'lickass', con: (yo, el) => `@${yo} le lame el ano con lujuria y desesperación a @${el}, haciéndole estremecer por completo. 🍑`, sin: (yo) => `@${yo} se relame con picardía. 🍑` },
  { name: 'handjob', con: (yo, el) => `@${yo} le masturba con la mano firmemente y con aceite el miembro a @${el} hasta hacerlo jadear. ✊`, sin: (yo) => `@${yo} se masturba intensamente con su propia mano. ✊` },
  { name: 'grope', con: (yo, el) => `@${yo} le aprieta y agarra las nalgas con muchísima fuerza y deseo a @${el}. 🍑`, sin: (yo) => `@${yo} se toca las nalgas con una sonrisa muy picara. 🍑` },
  { name: 'cum', con: (yo, el) => `@${yo} se vino fuerte fuertemente dentro de @${el}, llenándolo por completo de semen caliente. 💦`, sin: (yo) => `@${yo} llega al clímax y eyacula con muchísima fuerza y cantidad. 💦` },
  { name: 'grabboobs', con: (yo, el) => `@${yo} le agarra los pechos con las dos manos con fuerza y desesperación a @${el}. 🍈`, sin: (yo) => `@${yo} se aprieta los pechos con lujuria. 🍈` },
  { name: 'blowjob', con: (yo, el) => `@${yo} le hace una mamada profunda y babosa a @${el} hasta dejarlo al borde del orgasmo. 🤤`, sin: (yo) => `@${yo} se muerde los labios deseando chupar un buen miembro. 🤤` },
  { name: 'boobjob', con: (yo, el) => `@${yo} frota y aprieta el pene de @${el} fuertemente entre sus pechos en un rico paizuri. 🍈`, sin: (yo) => `@${yo} se acomoda los pechos con picardía. 🍈` },
  { name: 'fap', con: (yo, el) => `@${yo} se masturba intensamente enfrente de @${el} sin poder aguantar las ganas. ✊`, sin: (yo) => `@${yo} se masturba a solas con mucha desesperación y lujuria. ✊` },
  { name: 'footjob', con: (yo, el) => `@${yo} le estimula el miembro con los pies descalzos a @${el} con mucha malicia. 👣`, sin: (yo) => `@${yo} juega con sus pies con una sonrisa traviesa. 👣` },
  { name: 'fingering', con: (yo, el) => `@${yo} le introduce los dedos con ritmo y profundidad a @${el}, haciéndole segregar jugos sin parar. ✌️`, sin: (yo) => `@${yo} se mete los dedos con desesperación buscando excitarse. ✌️` },
  { name: 'creampie', con: (yo, el) => `@${yo} le penetra con furia y le deja un creampie bien caliente y lleno dentro a @${el}. 🤰`, sin: (yo) => `@${yo} fantasea con recibir un buen creampie bien hondo. 🤰` },
  { name: 'facesitting', con: (yo, el) => `@${yo} se sienta con todo el peso sobre la cara de @${el}, ahogándolo de placer mientras le lame la vulva o el ano. 💺`, sin: (yo) => `@${yo} se acomoda con ganas de sentarse sobre alguien. 💺` },
  { name: 'futanari', con: (yo, el) => `@${yo} usa su miembro de futanari para penetrar con fuerza y placer a @${el}. 🔥`, sin: (yo) => `@${yo} presume su cuerpo de futanari con mucha excitación. 🔥` },
  { name: 'pegging', con: (yo, el) => `@${yo} le pone un arnés a @${el} y lo penetra analmente con un dildo gigante. 🍑`, sin: (yo) => `@${yo} se prepara con un arnés y un dildo bien grande. 🍑` },
  { name: 'bondage', con: (yo, el) => `@${yo} ata y deja completamente inmovilizado con cuerdas y esposas a @${el} para dominarlo a placer. ⛓️`, sin: (yo) => `@${yo} se ata las manos con cadenas y cuerdas deseando ser dominado. ⛓️` },
  { name: 'deepthroat', con: (yo, el) => `@${yo} se traga todo el miembro hasta la garganta de @${el} sin poder respirar, sacándome arcadas y baba. 🗣️`, sin: (yo) => `@${yo} abre la boca con ganas de meter algo bien hondo. 🗣️` },
  { name: 'thighjob', con: (yo, el) => `@${yo} aprieta y frota con fuerza el pene de @${el} entre sus muslos cerrados y calientes. 🦵`, sin: (yo) => `@${yo} cruza y frota sus muslos con mucha desesperación. 🦵` },
  { name: 'yaoi', con: (yo, el) => `@${yo} y @${el} se besan con pasión y se frotan los cuerpos en un intenso encuentro gay. 👬`, sin: (yo) => `@${yo} se masturba pensando en una escena yaoi muy caliente. 👬` },
  { name: 'bukkake', con: (yo, el) => `@${yo} y otros más le vacían todo el semen caliente en la cara y el cuerpo a @${el}. 💦`, sin: (yo) => `@${yo} se imagina cubierto de semen por todas partes. 💦` },
  { name: 'orgy', con: (yo, el) => `@${yo} participa en una orgía salvaje y sin freno junto a @${el} y más personas. 🌀`, sin: (yo) => `@${yo} suspira deseando participar en una orgía caliente. 🌀` },
  { name: 'squirting', con: (yo, el) => `@${yo} hace que @${el} tenga un orgasmo tan fuerte que expulsa chorros de líquido por todos lados. 🌊`, sin: (yo) => `@${yo} se toca tan fuerte que termina expulsando líquido de la emoción. 🌊` }
];

module.exports = reaccionesNSFW.map((r) => ({
  name: r.name,
  category: 'nsfw',
  description: `Ejecuta una acción nsfw (${r.name}). Uso: .${r.name} @usuario`,
  execute: async (sock, jid, msg) => {
    const apiKey = getApiKey('evogb') || 'evogb-WPHlBOdu';

    return enviarReaccion(sock, jid, msg, {
      tipo: r.name,
      emoji: '🔞',
      conObjetivo: (yo, el) => r.con(yo, el),
      sinObjetivo: (yo) => r.sin(yo),
      obtener: async () => {
        try {
          const res = await fetch(`https://api.evogb.org/nsfw/interaction?key=${apiKey}&type=${r.name}`);
          const json = await res.json();
          if (json && json.status && json.url) {
            return { url: json.url };
          }
          if (json && json.result) {
            return { url: json.result };
          }
        } catch (e) {
          // Si falla la API principal, intentamos con nekobot como respaldo seguro
        }

        try {
          const resB = await fetch(`https://api.nekobot.xyz/api/image?type=${r.name}`);
          const jsonB = await resB.json();
          if (jsonB && jsonB.message) {
            return { url: jsonB.message };
          }
        } catch (e) {
          // Si todo falla, retornamos una URL válida por defecto
        }

        return { url: 'https://nekos.best/api/v2/hug' };
      }
    });
  }
}));