const fs = require('fs'); const ts = Date.now();
function cambiar(archivo, viejo, nuevo, marca) {
  const t = fs.readFileSync(archivo, 'utf8');
  if (t.includes(marca)) { console.log('ya estaba: ' + archivo); return; }
  const n = t.split(viejo).length - 1;
  if (n !== 1) throw new Error(archivo + ': esperaba 1 coincidencia y hay ' + n);
  fs.copyFileSync(archivo, archivo + '.bak-bajomundo2-' + ts);
  fs.writeFileSync(archivo, t.replace(viejo, () => nuevo));
  console.log('ok: ' + archivo);
}
cambiar('lib/negocios-turbios.js',
  "  ['lavadora', '💼', 'Lavadora de dinero', 4500000, 'Banco Fantasma|Paraíso Fiscal']\n];",
  "  ['lavadora', '💼', 'Lavadora de dinero', 4500000, 'Banco Fantasma|Paraíso Fiscal'],\n" +
  "  ['redpirata', '🏴‍☠️', 'Red pirata mundial', 180e6, 'Flota Pirata|Armada Pirata'],\n" +
  "  ['clubnocturno', '🌃', 'Club nocturno de lujo', 240e6, 'Cadena de Clubes|Imperio de la Noche'],\n" +
  "  ['casinoflotante', '🛳️', 'Casino flotante', 330e6, 'Crucero Casino|Flota de Casinos'],\n" +
  "  ['hackers', '🕵️', 'Mafia de hackers', 480e6, 'Ciber Sindicato|Red Fantasma Global'],\n" +
  "  ['puertoclandestino', '⚓', 'Puerto clandestino', 720e6, 'Puerto Sin Ley|Red de Puertos Negros'],\n" +
  "  ['mercadonegro', '🏺', 'Mercado negro de arte', 1.2e9, 'Subasta Prohibida|Casa de Subastas Negra'],\n" +
  "  ['resortprohibido', '🏝️', 'Resort prohibido', 2.5e9, 'Isla de Placer|Paraíso Prohibido'],\n" +
  "  ['bancosombra', '🏦', 'Banco en la sombra', 6e9, 'Banca Offshore|Reserva Fantasma'],\n" +
  "  ['imperiocontra', '📦', 'Imperio de contrabando', 14e9, 'Red Intercontinental|Monopolio Negro'],\n" +
  "  ['islapirata', '🦜', 'Isla pirata', 32e9, 'Fortaleza Pirata|Reino Pirata'],\n" +
  "  ['sindicato', '🕴️', 'Sindicato del crimen', 75e9, 'Gran Sindicato|Sindicato Mundial'],\n" +
  "  ['padrino', '🎩', 'El Padrino', 160e9, 'Familia Soberana|Dinastía del Padrino']\n];",
  "'redpirata'");
cambiar('lib/mapa-mundo.js', "'deportes', 'bajomundo']", "'deportes']", "['comida', 'turismo', 'arte', 'bajomundo'");
cambiar('lib/mapa-mundo.js', "['comida', 'turismo', 'arte', 'elite']", "['comida', 'turismo', 'arte', 'bajomundo', 'elite']", "['comida', 'turismo', 'arte', 'bajomundo'");
const e = fs.readFileSync('lib/mapa-edificios.js', 'utf8');
if (!e.includes('BAJOMUNDO-MAPA2')) {
  fs.copyFileSync('lib/mapa-edificios.js', 'lib/mapa-edificios.js.bak-bajomundo2-' + ts);
  const bloque = "// BAJOMUNDO-MAPA2\nObject.assign(ASIGNACION, {\n  redpirata: ['puerto', {}], clubnocturno: ['neon', {}], casinoflotante: ['crucero', {}], hackers: ['torre', { antena: true }], puertoclandestino: ['puerto', {}], mercadonegro: ['teatro', {}],\n  resortprohibido: ['isla', {}], bancosombra: ['banco', { bolsa: true }], imperiocontra: ['fabrica', {}], islapirata: ['isla', {}], sindicato: ['castillo', {}], padrino: ['castillo', {}]\n});\nObject.assign(ICONO, {\n  redpirata: 'llave', clubnocturno: 'nota', casinoflotante: 'dado', hackers: 'chip', puertoclandestino: 'llave', mercadonegro: 'diamante',\n  resortprohibido: 'corazon', bancosombra: 'moneda', imperiocontra: 'engranaje', islapirata: 'estrella', sindicato: 'corona', padrino: 'corona'\n});\n";
  const i = e.indexOf('const API = {');
  if (i < 0) throw new Error('mapa-edificios: no encontre API');
  fs.writeFileSync('lib/mapa-edificios.js', e.slice(0, i) + bloque + e.slice(i));
  console.log('ok: lib/mapa-edificios.js');
} else console.log('ya estaba: lib/mapa-edificios.js');
