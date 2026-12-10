'use strict';
// Palabras de El Impostor. Cada entrada es "palabra|palabra parecida":
//  - modo clasico: los civiles reciben la palabra, el impostor solo la categoria.
//  - modo undercover: el "impostor" recibe la palabra parecida sin saber que es el distinto.
// Para agregar palabras solo hay que sumar "Palabra|Parecida" a una categoria (o crear otra categoria nueva).

const CATEGORIAS = {
  Comida: ['Tacos|Burritos', 'Pizza|Lasaña', 'Hamburguesa|Hot dog', 'Sushi|Ceviche', 'Helado|Paleta', 'Pozole|Menudo', 'Tamales|Gorditas', 'Spaghetti|Fideos', 'Palomitas|Papitas', 'Chocolate|Caramelo', 'Quesadilla|Sincronizada', 'Pastel|Pay', 'Elote|Esquites', 'Café|Té', 'Sandía|Melón', 'Mango|Papaya', 'Alitas|Nuggets', 'Enchiladas|Chilaquiles', 'Cerveza|Vino', 'Refresco|Jugo'],
  Animales: ['Perro|Lobo', 'Gato|Tigre', 'Elefante|Rinoceronte', 'Jirafa|Camello', 'Delfín|Tiburón', 'Pingüino|Pato', 'León|Leopardo', 'Tortuga|Caracol', 'Mono|Gorila', 'Águila|Halcón', 'Cocodrilo|Lagarto', 'Conejo|Liebre', 'Murciélago|Búho', 'Pulpo|Calamar', 'Panda|Oso', 'Caballo|Burro', 'Vaca|Toro', 'Abeja|Avispa', 'Mariposa|Polilla', 'Rana|Sapo'],
  Lugares: ['Playa|Alberca', 'Escuela|Universidad', 'Hospital|Clínica', 'Aeropuerto|Central de autobuses', 'Cine|Teatro', 'Panadería|Pastelería', 'Gimnasio|Cancha', 'Biblioteca|Librería', 'Estadio|Arena', 'Iglesia|Capilla', 'Zoológico|Acuario', 'Mercado|Supermercado', 'Banco|Cajero', 'Parque|Jardín', 'Casino|Bar', 'Hotel|Hostal', 'Restaurante|Cafetería', 'Museo|Galería', 'Farmacia|Consultorio', 'Gasolinera|Taller'],
  Objetos: ['Celular|Tablet', 'Paraguas|Sombrilla', 'Espejo|Ventana', 'Llave|Candado', 'Reloj|Pulsera', 'Mochila|Maleta', 'Lentes|Lupa', 'Cuchara|Tenedor', 'Control remoto|Mouse', 'Cobija|Sábana', 'Escoba|Trapeador', 'Tijeras|Navaja', 'Cargador|Audífonos', 'Almohada|Colchón', 'Vela|Foco', 'Silla|Banco', 'Lápiz|Pluma', 'Taza|Vaso', 'Cepillo|Peine', 'Ventilador|Aire acondicionado'],
  Profesiones: ['Doctor|Enfermero', 'Bombero|Policía', 'Maestro|Director', 'Cocinero|Mesero', 'Piloto|Chofer', 'Plomero|Electricista', 'Cantante|Bailarín', 'Mecánico|Soldador', 'Veterinario|Biólogo', 'Astronauta|Científico', 'Panadero|Carnicero', 'Youtuber|Streamer', 'Abogado|Juez', 'Payaso|Mago', 'Arquitecto|Ingeniero', 'Fotógrafo|Pintor', 'Barbero|Estilista', 'Cartero|Repartidor'],
  Deportes: ['Fútbol|Rugby', 'Box|Lucha libre', 'Natación|Clavados', 'Basquetbol|Voleibol', 'Tenis|Pádel', 'Béisbol|Softbol', 'Ciclismo|Motociclismo', 'Golf|Billar', 'Karate|Judo', 'Ajedrez|Damas', 'Surf|Skate', 'Atletismo|Maratón', 'Gimnasia|Yoga', 'Hockey|Patinaje', 'Esgrima|Tiro con arco', 'Boliche|Dardos'],
  Fútbol: ['Messi|Cristiano Ronaldo', 'Mundial|Copa América', 'Penal|Tiro libre', 'Portero|Defensa', 'Árbitro|Juez de línea', 'Gol|Autogol', 'Tarjeta roja|Tarjeta amarilla', 'Barcelona|Real Madrid', 'América|Chivas', 'Champions League|Europa League', 'Cancha|Estadio', 'Delantero|Mediocampista', 'Balón|Pelota de rugby', 'Neymar|Mbappé', 'Liga MX|Premier League', 'Tiempo extra|Descuento'],
  Anime: ['Naruto|Sasuke', 'Goku|Vegeta', 'Luffy|Zoro', 'Pikachu|Charmander', 'Totoro|Ponyo', 'Gojo|Sukuna', 'Tanjiro|Zenitsu', 'Eren|Levi', 'Light Yagami|L', 'Saitama|Genos', 'Deku|Bakugo', 'Sailor Moon|Sakura Card Captor', 'Dragon Ball|One Piece', 'Attack on Titan|Demon Slayer', 'Doraemon|Shin Chan', 'Hello Kitty|My Melody', 'Death Note|Code Geass', 'Hunter x Hunter|Fullmetal Alchemist'],
  Películas: ['Titanic|Avatar', 'Shrek|Madagascar', 'Toy Story|Cars', 'Frozen|Moana', 'El Rey León|Bambi', 'Harry Potter|El Señor de los Anillos', 'Star Wars|Star Trek', 'Avengers|Liga de la Justicia', 'Batman|Superman', 'Spider-Man|Iron Man', 'Jurassic Park|King Kong', 'Coco|Encanto', 'Matrix|Inception', 'Joker|Venom', 'Barbie|Oppenheimer', 'Minions|Kung Fu Panda', 'Rápidos y Furiosos|Misión Imposible', 'Terminator|Robocop', 'Los Increíbles|Big Hero 6'],
  Países: ['México|Colombia', 'España|Portugal', 'Argentina|Chile', 'Brasil|Perú', 'Estados Unidos|Canadá', 'Francia|Italia', 'Japón|Corea del Sur', 'China|India', 'Alemania|Suiza', 'Inglaterra|Escocia', 'Rusia|Ucrania', 'Egipto|Marruecos', 'Australia|Nueva Zelanda', 'Cuba|República Dominicana', 'Venezuela|Ecuador', 'Turquía|Grecia', 'Tailandia|Vietnam'],
  Tecnología: ['iPhone|Samsung', 'WhatsApp|Telegram', 'Instagram|TikTok', 'YouTube|Twitch', 'Netflix|Disney Plus', 'Google|Bing', 'Facebook|X', 'Spotify|YouTube Music', 'Alexa|Siri', 'Laptop|PC de escritorio', 'Audífonos|Bocina', 'Mouse|Teclado', 'Wifi|Bluetooth', 'PlayStation|Xbox', 'ChatGPT|Gemini', 'Cámara|Drone', 'Discord|Zoom', 'Android|iOS'],
  Videojuegos: ['Minecraft|Roblox', 'Fortnite|Free Fire', 'Mario|Luigi', 'Zelda|Pokémon', 'GTA|Red Dead Redemption', 'FIFA|PES', 'Call of Duty|Battlefield', 'Pac-Man|Space Invaders', 'Sonic|Crash Bandicoot', 'League of Legends|Dota', 'Clash Royale|Clash of Clans', 'Candy Crush|Tetris', 'Genshin Impact|Honkai Star Rail', 'Counter-Strike|Valorant', 'Animal Crossing|Stardew Valley', 'Fall Guys|Mario Party', 'Among Us|Goose Goose Duck', 'Pou|Tamagotchi']
};

// "Fútbol" -> "futbol" (se compara sin acentos ni mayusculas)
function normalizarTexto(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

const ENTRADAS = [];
for (const [categoria, lista] of Object.entries(CATEGORIAS)) {
  for (const par of lista) {
    const [palabra, parecida] = par.split('|');
    ENTRADAS.push({ word: palabra, undercover: parecida, category: categoria, catKey: normalizarTexto(categoria) });
  }
}

const CATEGORIAS_CLAVES = Object.keys(CATEGORIAS).map(normalizarTexto);
// "futbol" -> "Fútbol" (para mostrarla en los mensajes)
const nombreCategoria = (clave) => Object.keys(CATEGORIAS).find((n) => normalizarTexto(n) === normalizarTexto(clave)) || String(clave || '');

// Elige una palabra al azar (de la categoria pedida si hay) evitando las ultimas usadas en el grupo
function elegirPalabra(categoria, recientes = new Set()) {
  const clave = categoria ? normalizarTexto(categoria) : '';
  let pool = clave ? ENTRADAS.filter((e) => e.catKey === clave) : ENTRADAS;
  if (!pool.length) pool = ENTRADAS;
  const nuevas = pool.filter((e) => !recientes.has(e.word));
  const base = nuevas.length ? nuevas : pool;
  return base[Math.floor(Math.random() * base.length)];
}

function distancia(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// ¿Lo que escribio coincide con la palabra secreta? Acepta plural/singular y un error de dedo en palabras largas
function coincidePalabra(texto, entrada) {
  const intento = normalizarTexto(texto);
  const secreta = normalizarTexto(entrada && entrada.word);
  if (!intento || !secreta) return false;
  if (intento === secreta) return true;
  const sinS = (x) => x.replace(/(es|s)$/, '');
  if (sinS(intento) === sinS(secreta)) return true;
  return secreta.length >= 5 && distancia(intento, secreta) <= 1;
}

module.exports = {
  IMPOSTOR_CATEGORIES: CATEGORIAS_CLAVES,
  nombreCategoria,
  normalizarTexto,
  elegirPalabra,
  coincidePalabra,
  ENTRADAS
};
