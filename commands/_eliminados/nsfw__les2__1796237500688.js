const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { error: cajaError, advertencia, cargando } = require('../../lib/estilo');

// Verificamos si ffmpeg está disponible en el sistema antes de registrar los comandos
let ffmpegDisponible = false;
try {
  execSync('ffmpeg -version', { stdio: 'ignore' });
  ffmpegDisponible = true;
} catch (e) {
  ffmpegDisponible = false;
}

const comandosRedGifs = [
  { name: 'anal2', aliases: ['analv2'], search: 'anal', desc: 'Busca un GIF de anal en RedGIFs' },
  { name: 'cum2', aliases: ['cumv2'], search: 'cum', desc: 'Busca un GIF de cum en RedGIFs' },
  { name: 'blow2', aliases: ['blowv2'], search: 'blowjob', desc: 'Busca un GIF de blowjob en RedGIFs' },
  { name: 'fuck2', aliases: ['fuckv2'], search: 'fuck', desc: 'Busca un GIF de fuck en RedGIFs' },
  { name: 'hand2', aliases: ['handv2'], search: 'handjob', desc: 'Busca un GIF de handjob en RedGIFs' },
  { name: 'les2', aliases: ['lesv2'], search: 'lesbian', desc: 'Busca un GIF de lesbian en RedGIFs' }
];

async function obtenerTokenYBuscar(searchTerm) {
  // 1. Obtener token temporal y simular un User-Agent consistente
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  
  const authRes = await fetch('https://api.redgifs.com/v2/auth/temporary', {
    headers: {
      'User-Agent': userAgent,
      'Accept': 'application/json'
    }
  });

  if (!authRes.ok) {
    throw new Error('No se pudo obtener el token de autenticación temporal.');
  }

  const authData = await authRes.json();
  const token = authData.token;

  if (!token) {
    throw new Error('Token no encontrado en la respuesta de RedGIFs.');
  }

  // 2. Ejecutar la petición de búsqueda con los headers requeridos
  const searchUrl = `https://api.redgifs.com/v2/gifs/search?search_text=${encodeURIComponent(searchTerm)}&count=30&order=trending`;
  const searchRes = await fetch(searchUrl, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'Referer': 'https://www.redgifs.com/',
      'Origin': 'https://www.redgifs.com',
      'User-Agent': userAgent
    }
  });

  if (!searchRes.ok) {
    throw new Error(`Error en la búsqueda (HTTP ${searchRes.status})`);
  }

  const searchData = await searchRes.json();
  const gifs = searchData.gifs || [];

  // 3. Filtrar videos de menos de 30 segundos
  const validos = gifs.filter(g => g.duration && g.duration <= 30 && g.urls && g.urls.hd);
  if (validos.length === 0) {
    throw new Error('No se encontraron resultados válidos de menos de 30 segundos.');
  }

  // Seleccionar uno al azar
  const elegido = validos[Math.floor(Math.random() * validos.length)];
  return elegido.urls.hd || elegido.urls.sd;
}

module.exports = comandosRedGifs.map(cmd => ({
  name: cmd.name,
  aliases: cmd.aliases,
  category: 'nsfw',
  description: `${cmd.desc} (ej: .${cmd.name})`,
  execute: async (sock, jid, msg) => {
    if (!ffmpegDisponible) {
      return sock.sendMessage(jid, { text: cajaError('FFmpeg no está disponible en el sistema. Los comandos NSFW de RedGIFs están deshabilitados.') });
    }

    try {
      await sock.sendMessage(jid, { text: cargando('Buscando contenido en RedGIFs...') });
      
      const videoUrl = await obtenerTokenYBuscar(cmd.search);
      
      const tmpDir = path.join(__dirname, '../../tmp');
      if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
      }

      const inputVideo = path.join(tmpDir, `redgif_${Date.now()}.mp4`);
      const outputGif = path.join(tmpDir, `redgif_${Date.now()}.gif`);

      // Descargar video mp4
      const vidRes = await fetch(videoUrl);
      if (!vidRes.ok) throw new Error('Falló la descarga del archivo multimedia.');
      const buffer = Buffer.from(await vidRes.arrayBuffer());
      fs.writeFileSync(inputVideo, buffer);

      // Convertir a GIF real usando ffmpeg
      try {
        execSync(`ffmpeg -i "${inputVideo}" -vf "fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 "${outputGif}"`, { stdio: 'ignore' });
      } catch (convErr) {
        // Limpieza si falla
        if (fs.existsSync(inputVideo)) fs.unlinkSync(inputVideo);
        throw new Error('Error al convertir el video a GIF.');
      }

      // Enviar el GIF resultante por WhatsApp
      await sock.sendMessage(jid, {
        video: fs.readFileSync(outputGif),
        gifPlayback: true,
        caption: `_${cmd.name}_`
      });

      // Limpieza de archivos temporales
      if (fs.existsSync(inputVideo)) fs.unlinkSync(inputVideo);
      if (fs.existsSync(outputGif)) fs.unlinkSync(outputGif);

    } catch (err) {
      await sock.sendMessage(jid, { text: cajaError('No se pudo completar la solicitud: ' + err.message) });
    }
  }
}));