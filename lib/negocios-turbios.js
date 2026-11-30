// BAJO MUNDO: negocios "turbios" de broma (todo es juego). Rinden ~60% más por hora que un negocio normal del mismo precio.
// Se agregan AL FINAL de la lista (los números de las propiedades que ya existen no cambian).
const CATEGORIA = { id: 'bajomundo', emoji: '🕶️', nombre: 'Bajo Mundo', color: '#a21caf' };
const FACTOR = 1.6;
// [id, emoji, nombre, precio, 'mejora 1|mejora 2']
const DATOS = [
  ['barclandestino', '🍺', 'Antro clandestino', 6500, 'Antro sin Licencia'],
  ['dvdpirata', '💿', 'Puesto de películas pirata', 9500, 'Tianguis Pirata'],
  ['fayuca', '👟', 'Bodega de fayuca', 15000, 'Importadora sin Aduana'],
  ['motelcarretera', '🛏️', 'Motel de paso', 28000, 'Motel de Lujo'],
  ['cabaret', '💃', 'Table dance', 46000, 'Table Dance VIP|Cabaret de Lujo'],
  ['softpirata', '💾', 'Venta de software pirata', 72000, 'Red de Descargas Ilegales|Portal de Descargas Ilegales'],
  ['tragamonedas', '🎰', 'Maquinitas tragamonedas', 115000, 'Casino de Barrio'],
  ['casacitas', '💋', 'Burdel', 175000, 'Casa de Citas de Lujo|Club Privado'],
  ['streamingpirata', '📺', 'Página de streaming pirata', 270000, 'Plataforma Pirata|Red de Streaming Ilegal'],
  ['carreras', '🏎️', 'Carreras clandestinas', 420000, 'Liga de Arrancones'],
  ['desmanchadora', '🔧', 'Deshuesadero de autos robados', 650000, 'Red de Autopartes Robadas'],
  ['contrabando', '🚢', 'Contrabando de mercancía', 1100000, 'Red de Contrabando'],
  ['casinosub', '🃏', 'Casino clandestino', 2000000, 'Casino Privado de Apuestas'],
  ['lavadora', '💼', 'Lavado de dinero', 4500000, 'Empresa Fachada|Red de Empresas Fantasma'],
  ['redpirata', '🏴‍☠️', 'Red de piratería internacional', 180e6, 'Piratería Organizada|Mafia de Piratería'],
  ['clubnocturno', '🌃', 'Club nocturno de lujo', 240e6, 'Cadena de Clubes|Imperio Nocturno'],
  ['casinoflotante', '🛳️', 'Casino flotante', 330e6, 'Casino en Yate de Lujo|Flota de Casinos'],
  ['hackers', '🕵️', 'Banda de hackers', 480e6, 'Ciberdelincuentes|Red de Ciberdelincuencia'],
  ['puertoclandestino', '⚓', 'Contrabando por puerto', 720e6, 'Puerto Controlado|Red de Puertos Controlados'],
  ['mercadonegro', '🏺', 'Mercado negro de arte', 1.2e9, 'Tráfico de Arte|Red de Coleccionistas Ilegales'],
  ['resortprohibido', '🏝️', 'Resort VIP privado', 2.5e9, 'Resort de Élite|Complejo Exclusivo'],
  ['bancosombra', '🏦', 'Banco offshore', 6e9, 'Banca Paralela|Paraíso Fiscal'],
  ['imperiocontra', '📦', 'Mafia de contrabando', 14e9, 'Red Intercontinental|Monopolio Ilegal'],
  ['islapirata', '🦜', 'Isla privada de la mafia', 32e9, 'Fortaleza Privada|Reino Criminal'],
  ['sindicato', '🕴️', 'Organización criminal', 75e9, 'Gran Organización|Organización Mundial'],
  ['padrino', '🎩', 'El Padrino', 160e9, 'Familia Soberana|Dinastía del Padrino']
];
const ratio = (precio) => 26 + 5 * Math.max(0, Math.log10(precio / 1e4));
const hora = (precio) => Math.max(1, Math.round(precio / ratio(precio) * FACTOR));
module.exports = { CATEGORIA, DATOS, hora };
