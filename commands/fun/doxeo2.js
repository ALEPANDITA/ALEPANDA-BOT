const { cajaError } = require('../../lib/estilo');
const U = require('../../lib/usuario-objetivo');

module.exports = {
  name: 'doxeo2',
  aliases: ['fakedox', 'dox'],
  category: 'fun',
  description: 'Genera un perfil falso de doxeo realista basado en ladas y prefijos. Uso: .doxeo2 [número/@usuario] o respondiendo a un mensaje',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    try {
      // Intentar obtener el objetivo (etiquetado, respondido o escrito). Si no hay, usar al remitente.
      let el = await U.objetivo(sock, jid, msg, texto);
      if (!el) {
        el = await U.remitente(sock, jid, msg);
      }

      // Normalizar si el objeto trae formato viejo de México con 521 (+521XXXXXXXXXX -> +52XXXXXXXXXX)
      if (el && el.numero && el.numero.startsWith('521') && el.numero.length === 13) {
        el.numero = '52' + el.numero.slice(3);
        if (el.numeroTexto) {
          el.numeroTexto = el.numeroTexto.replace(/\+521/g, '+52');
        }
      }

      // Formatear la línea de objetivo con su etiqueta y número real si está disponible
      let { texto: objetivoTexto, mentions } = U.linea(el);
      if (objetivoTexto) {
        objetivoTexto = objetivoTexto.replace(/\+521/g, '+52');
      }

      // Extraer dígitos limpios para el análisis de ladas
      let cleanNum = el.numero || '';
      if (!cleanNum && el.jid) {
        const match = el.jid.match(/\d+/);
        if (match) cleanNum = match[0];
      }

      // Remover el 1 sobrante tras el 52 en números de México (formato de 13 dígitos 521XXXXXXXXXX -> 52XXXXXXXXXX)
      if (cleanNum.startsWith('521') && cleanNum.length === 13) {
        cleanNum = '52' + cleanNum.slice(3);
      } else if (cleanNum.startsWith('521')) {
        cleanNum = '52' + cleanNum.slice(3);
      }

      if (!cleanNum) cleanNum = '525512345678';

      const telefonos = [
        'iPhone 15 Pro Max (iOS 17.4.1)',
        'iPhone 14 Pro (iOS 16.6)',
        'Samsung Galaxy S24 Ultra (Android 14)',
        'Samsung Galaxy A54 5G (Android 13)',
        'Xiaomi Redmi Note 13 Pro+ (Android 13)',
        'Motorola Edge 40 Neo (Android 13)',
        'Google Pixel 8 Pro (Android 14)',
        'Huawei P60 Pro (EMUI 13.1)',
        'Xiaomi Poco X6 Pro (Android 14)'
      ];
      const telefonoSeleccionado = telefonos[Math.floor(Math.random() * telefonos.length)];

      const operadoras = [
        'Claro S.A. Telecomunicaciones',
        'Movistar Telefónica Global',
        'Entel Móvil S.A.',
        'Vivo Brasil Celular',
        'Tigo Colombia S.A.',
        'Personal Telecom Argentina',
        'Vodafone España',
        'Telcel / América Móvil',
        'AT&T México',
        'Movistar México',
        'Altan Redes / Bait'
      ];
      const operadoraSeleccionada = operadoras[Math.floor(Math.random() * operadoras.length)];

      const navegadores = [
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)',
        'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
      ];
      const navegadorSeleccionado = navegadores[Math.floor(Math.random() * navegadores.length)];

      const puertos = ['443 (HTTPS Secure)', '80 (HTTP Web)', '8080 (HTTP Proxy)', '53 (DNS Resolver)', '3306 (MySQL DB)'];
      const puertoSeleccionado = puertos[Math.floor(Math.random() * puertos.length)];

      const vpnEstados = ['Desactivada (IP Residencial Real)', 'Detectada (Nodo ProtonVPN / NordVPN)', 'Desconocida / Oculta'];
      const vpnSeleccionada = vpnEstados[Math.floor(Math.random() * vpnEstados.length)];

      const arquitecturas = ['ARM64-v8a (64-bit)', 'x86_64 Emulator/Desktop', 'Qualcomm Snapdragon Elite'];
      const arquitecturaSeleccionada = arquitecturas[Math.floor(Math.random() * arquitecturas.length)];

      let geoData = null;

      // Lógica detallada para México (+52) mediante detección de ladas específicas
      if (cleanNum.startsWith('52')) {
        const sin52 = cleanNum.slice(2);
        
        // Diccionario extendido de ladas de México
        const ladasMx = {
          // CDMX y Estado de México
          '55': { city: 'Ciudad de México', region: 'CDMX', country_name: 'México', lat: 19.4326, lon: -99.1332, postal: '01000', zona: 'America/Mexico_City', org: 'Telcel / Teléfonos de México' },
          '56': { city: 'Ciudad de México (Área Metropolitana)', region: 'CDMX / Estado de México', country_name: 'México', lat: 19.4000, lon: -99.1500, postal: '03100', zona: 'America/Mexico_City', org: 'Telcel Móvil' },
          '722': { city: 'Toluca', region: 'Estado de México', country_name: 'México', lat: 19.2826, lon: -99.6556, postal: '50000', zona: 'America/Mexico_City', org: 'Telcel / Movistar' },
          '725': { city: 'Atlacomulco', region: 'Estado de México', country_name: 'México', lat: 19.7994, lon: -99.8769, postal: '50450', zona: 'America/Mexico_City', org: 'Telcel' },
          '761': { city: 'Jilotepec', region: 'Estado de México', country_name: 'México', lat: 19.9572, lon: -99.5392, postal: '54240', zona: 'America/Mexico_City', org: 'Telcel' },
          
          // Hidalgo
          '773': { city: 'Tula de Allende / Tepeji del Río', region: 'Hidalgo', country_name: 'México', lat: 20.0544, lon: -99.3411, postal: '42850', zona: 'America/Mexico_City', org: 'Telcel Móvil' },
          '771': { city: 'Pachuca de Soto', region: 'Hidalgo', country_name: 'México', lat: 20.1011, lon: -98.7591, postal: '42000', zona: 'America/Mexico_City', org: 'Telcel' },
          '775': { city: 'Tulancingo', region: 'Hidalgo', country_name: 'México', lat: 20.0844, lon: -98.3653, postal: '43600', zona: 'America/Mexico_City', org: 'Telcel' },
          '738': { city: 'Actopan', region: 'Hidalgo', country_name: 'México', lat: 20.2683, lon: -98.9406, postal: '42500', zona: 'America/Mexico_City', org: 'Telcel' },
          '789': { city: 'Huejutla de Reyes', region: 'Hidalgo', country_name: 'México', lat: 21.1406, lon: -98.4206, postal: '43000', zona: 'America/Mexico_City', org: 'Telcel' },

          // Baja California y BCS
          '686': { city: 'Mexicali', region: 'Baja California', country_name: 'México', lat: 32.6620, lon: -115.4673, postal: '21000', zona: 'America/Tijuana', org: 'Telcel / AT&T México' },
          '664': { city: 'Tijuana', region: 'Baja California', country_name: 'México', lat: 32.5149, lon: -117.0382, postal: '22000', zona: 'America/Tijuana', org: 'Telcel' },
          '646': { city: 'Ensenada', region: 'Baja California', country_name: 'México', lat: 31.8667, lon: -116.5964, postal: '22800', zona: 'America/Tijuana', org: 'Telcel' },
          '612': { city: 'La Paz', region: 'Baja California Sur', country_name: 'México', lat: 24.1426, lon: -110.3128, postal: '23000', zona: 'America/Mazatlan', org: 'Telcel' },
          '624': { city: 'Los Cabos', region: 'Baja California Sur', country_name: 'México', lat: 22.8905, lon: -109.9167, postal: '23410', zona: 'America/Mazatlan', org: 'Telcel / Movistar' },

          // Jalisco y Occidente
          '33': { city: 'Guadalajara', region: 'Jalisco', country_name: 'México', lat: 20.6597, lon: -103.3496, postal: '44100', zona: 'America/Mexico_City', org: 'Telcel / Megacable' },
          '393': { city: 'Tepatitlán de Morelos', region: 'Jalisco', country_name: 'México', lat: 20.8144, lon: -102.7631, postal: '47600', zona: 'America/Mexico_City', org: 'Telcel' },
          '322': { city: 'Puerto Vallarta', region: 'Jalisco', country_name: 'México', lat: 20.6534, lon: -105.2253, postal: '48300', zona: 'America/Mexico_City', org: 'Telcel' },
          '311': { city: 'Tepic', region: 'Nayarit', country_name: 'México', lat: 21.5042, lon: -104.8947, postal: '63000', zona: 'America/Mazatlan', org: 'Telcel' },
          '312': { city: 'Colima', region: 'Colima', country_name: 'México', lat: 19.2452, lon: -103.7241, postal: '28000', zona: 'America/Mexico_City', org: 'Telcel' },

          // Nuevo León y Norte
          '81': { city: 'Monterrey', region: 'Nuevo León', country_name: 'México', lat: 25.6866, lon: -100.3161, postal: '64000', zona: 'America/Monterrey', org: 'Telcel / Axtel' },
          '826': { city: 'Allende / Montemorelos', region: 'Nuevo León', country_name: 'México', lat: 25.2833, lon: -100.0167, postal: '67350', zona: 'America/Monterrey', org: 'Telcel' },
          '833': { city: 'Tampico', region: 'Tamaulipas', country_name: 'México', lat: 22.2331, lon: -97.8611, postal: '89000', zona: 'America/Monterrey', org: 'Telcel' },
          '899': { city: 'Reynosa', region: 'Tamaulipas', country_name: 'México', lat: 26.0918, lon: -98.2833, postal: '88500', zona: 'America/Monterrey', org: 'Telcel / AT&T' },
          '867': { city: 'Nuevo Laredo', region: 'Tamaulipas', country_name: 'México', lat: 27.4828, lon: -99.5106, postal: '88000', zona: 'America/Monterrey', org: 'Telcel' },
          '614': { city: 'Chihuahua', region: 'Chihuahua', country_name: 'México', lat: 28.6330, lon: -106.0691, postal: '31000', zona: 'America/Chihuahua', org: 'Telcel' },
          '656': { city: 'Ciudad Juárez', region: 'Chihuahua', country_name: 'México', lat: 31.7333, lon: -106.4833, postal: '32000', zona: 'America/Ciudad_Juarez', org: 'Telcel' },
          '844': { city: 'Saltillo', region: 'Coahuila', country_name: 'México', lat: 25.4382, lon: -100.9737, postal: '25000', zona: 'America/Monterrey', org: 'Telcel' },
          '871': { city: 'Torreón', region: 'Coahuila', country_name: 'México', lat: 25.5428, lon: -103.4068, postal: '27000', zona: 'America/Monterrey', org: 'Telcel' },
          '667': { city: 'Culiacán', region: 'Sinaloa', country_name: 'México', lat: 24.8051, lon: -107.3940, postal: '80000', zona: 'America/Mazatlan', org: 'Telcel' },
          '668': { city: 'Los Mochis', region: 'Sinaloa', country_name: 'México', lat: 25.7909, lon: -108.9925, postal: '81200', zona: 'America/Mazatlan', org: 'Telcel' },
          '669': { city: 'Mazatlán', region: 'Sinaloa', country_name: 'México', lat: 23.2494, lon: -106.4111, postal: '82000', zona: 'America/Mazatlan', org: 'Telcel' },
          '662': { city: 'Hermosillo', region: 'Sonora', country_name: 'México', lat: 29.0729, lon: -110.9559, postal: '83000', zona: 'America/Hermosillo', org: 'Telcel' },
          '644': { city: 'Ciudad Obregón', region: 'Sonora', country_name: 'México', lat: 27.4828, lon: -109.9311, postal: '85000', zona: 'America/Hermosillo', org: 'Telcel' },

          // Centro y Sur
          '222': { city: 'Puebla', region: 'Puebla', country_name: 'México', lat: 19.0414, lon: -98.2063, postal: '72000', zona: 'America/Mexico_City', org: 'Telcel / Movistar' },
          '238': { city: 'Tehuacán', region: 'Puebla', country_name: 'México', lat: 18.4611, lon: -97.3925, postal: '75700', zona: 'America/Mexico_City', org: 'Telcel' },
          '777': { city: 'Cuernavaca', region: 'Morelos', country_name: 'México', lat: 18.9242, lon: -99.2216, postal: '62000', zona: 'America/Mexico_City', org: 'Telcel' },
          '442': { city: 'Santiago de Querétaro', region: 'Querétaro', country_name: 'México', lat: 20.5888, lon: -100.3899, postal: '76000', zona: 'America/Mexico_City', org: 'Telcel' },
          '477': { city: 'León', region: 'Guanajuato', country_name: 'México', lat: 21.1250, lon: -101.6858, postal: '37000', zona: 'America/Mexico_City', org: 'Telcel' },
          '462': { city: 'Irapuato', region: 'Guanajuato', country_name: 'México', lat: 20.6738, lon: -101.3508, postal: '36500', zona: 'America/Mexico_City', org: 'Telcel' },
          '461': { city: 'Celaya', region: 'Guanajuato', country_name: 'México', lat: 20.5268, lon: -100.8142, postal: '38000', zona: 'America/Mexico_City', org: 'Telcel' },
          '443': { city: 'Morelia', region: 'Michoacán', country_name: 'México', lat: 19.7027, lon: -101.1924, postal: '58000', zona: 'America/Mexico_City', org: 'Telcel' },
          '452': { city: 'Uruapan', region: 'Michoacán', country_name: 'México', lat: 19.4125, lon: -102.0628, postal: '60000', zona: 'America/Mexico_City', org: 'Telcel' },
          '229': { city: 'Veracruz', region: 'Veracruz', country_name: 'México', lat: 19.1738, lon: -96.1342, postal: '91700', zona: 'America/Mexico_City', org: 'Telcel' },
          '228': { city: 'Xalapa', region: 'Veracruz', country_name: 'México', lat: 19.5438, lon: -96.9102, postal: '91000', zona: 'America/Mexico_City', org: 'Telcel' },
          '999': { city: 'Mérida', region: 'Yucatán', country_name: 'México', lat: 20.9674, lon: -89.5926, postal: '97000', zona: 'America/Merida', org: 'Telcel' },
          '998': { city: 'Cancún', region: 'Quintana Roo', country_name: 'México', lat: 21.1619, lon: -86.8515, postal: '77500', zona: 'America/Cancun', org: 'Telcel' },
          '984': { city: 'Playa del Carmen', region: 'Quintana Roo', country_name: 'México', lat: 20.6296, lon: -87.0739, postal: '77710', zona: 'America/Cancun', org: 'Telcel' },
          '951': { city: 'Oaxaca de Juárez', region: 'Oaxaca', country_name: 'México', lat: 17.0752, lon: -96.7152, postal: '68000', zona: 'America/Mexico_City', org: 'Telcel' },
          '744': { city: 'Acapulco', region: 'Guerrero', country_name: 'México', lat: 16.8531, lon: -99.8237, postal: '39300', zona: 'America/Mexico_City', org: 'Telcel' },
          '747': { city: 'Chilpancingo', region: 'Guerrero', country_name: 'México', lat: 17.5505, lon: -99.5050, postal: '39000', zona: 'America/Mexico_City', org: 'Telcel' },
          '961': { city: 'Tuxtla Gutiérrez', region: 'Chiapas', country_name: 'México', lat: 16.7569, lon: -93.1292, postal: '29000', zona: 'America/Mexico_City', org: 'Telcel' },
          '938': { city: 'Ciudad del Carmen', region: 'Campeche', country_name: 'México', lat: 18.6479, lon: -91.8331, postal: '24100', zona: 'America/Mexico_City', org: 'Telcel' }
        };

        let encontradoLada = null;
        for (const len of [3, 2]) {
          const ladaPrueba = sin52.slice(0, len);
          if (ladasMx[ladaPrueba]) {
            encontradoLada = ladasMx[ladaPrueba];
            break;
          }
        }

        if (encontradoLada) {
          geoData = { ...encontradoLada };
        } else {
          geoData = {
            city: 'Ciudad de México',
            region: 'Región Central',
            country_name: 'México',
            lat: 19.4326,
            lon: -99.1332,
            postal: '01000',
            org: operadoraSeleccionada,
            zona: 'America/Mexico_City'
          };
        }
      } else if (cleanNum.startsWith('54')) {
        geoData = { city: 'Buenos Aires', region: 'Capital Federal', country_name: 'Argentina', lat: -34.6131, lon: -58.3772, postal: 'C1024', org: 'Personal Telecom Argentina', zona: 'America/Argentina/Buenos_Aires' };
      } else if (cleanNum.startsWith('34')) {
        geoData = { city: 'Madrid', region: 'Comunidad de Madrid', country_name: 'España', lat: 40.4168, lon: -3.7038, postal: '28001', org: 'Vodafone España', zona: 'Europe/Madrid' };
      } else if (cleanNum.startsWith('57')) {
        geoData = { city: 'Bogotá', region: 'Distrito Capital', country_name: 'Colombia', lat: 4.7110, lon: -74.0721, postal: '110111', org: 'Tigo Colombia S.A.', zona: 'America/Bogota' };
      } else if (cleanNum.startsWith('56')) {
        geoData = { city: 'Santiago', region: 'Región Metropolitana', country_name: 'Chile', lat: -33.4489, lon: -70.6693, postal: '8320000', org: 'Entel Móvil S.A.', zona: 'America/Santiago' };
      } else if (cleanNum.startsWith('55')) {
        geoData = { city: 'São Paulo', region: 'São Paulo', country_name: 'Brasil', lat: -23.5505, lon: -46.6333, postal: '01000-000', org: 'Vivo Brasil Celular', zona: 'America/Sao_Paulo' };
      } else if (cleanNum.startsWith('1')) {
        geoData = { city: 'Miami', region: 'Florida', country_name: 'Estados Unidos', lat: 25.7617, lon: -80.1918, postal: '33101', org: 'AT&T Mobility', zona: 'America/New_York' };
      }

      if (!geoData) {
        geoData = {
          city: 'Ciudad Global',
          region: 'Región Central',
          country_name: 'Internacional',
          lat: 0.0000,
          lon: 0.0000,
          postal: '00000',
          org: operadoraSeleccionada,
          zona: 'UTC'
        };
      }

      const p1 = (parseInt(cleanNum.slice(0, 2), 10) * 7) % 200 + 20;
      const p2 = (parseInt(cleanNum.slice(2, 4), 10) * 11) % 250 + 5;
      const p3 = (parseInt(cleanNum.slice(4, 6), 10) * 13) % 250 + 1;
      const p4 = (parseInt(cleanNum.slice(-2), 10) * 17) % 250 + 10;
      const fallbackIp = `${p1}.${p2}.${p3}.${p4}`;

      const bateria = Math.floor(Math.random() * 85) + 12;
      const almacenamientoTotal = ['128 GB', '256 GB', '512 GB'][Math.floor(Math.random() * 3)];
      const dnsSimulado = `ns1.${geoData.country_name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, '')}-telecom.net`;

      const resultadoTexto = 
        `🛡️ *SISTEMA DE RASTREO & PERFILAMIENTO* 🛡️\n\n` +
        `🎯 *Objetivo Analizado:* ${objetivoTexto}\n` +
        `─────────────────────────\n` +
        `🌐 *IP Pública:* \`${fallbackIp}\`\n` +
        `🔒 *Estado VPN/Proxy:* ${vpnSeleccionada}\n` +
        `🔌 *Puerto Activo:* ${puertoSeleccionado}\n` +
        `📍 *País:* ${geoData.country_name}\n` +
        `🏙️ *Ciudad / Región:* ${geoData.city}, ${geoData.region} (${geoData.postal})\n` +
        `🗺️ *Coordenadas GPS:* ${geoData.lat}, ${geoData.lon}\n` +
        `📡 *ISP / Operadora:* ${geoData.org}\n` +
        `🌍 *Zona Horaria:* ${geoData.zona}\n` +
        `🖥️ *DNS Primario:* ${dnsSimulado}\n` +
        `─────────────────────────\n` +
        `📱 *Dispositivo:* ${telefonoSeleccionado}\n` +
        `⚙️ *Arquitectura:* ${arquitecturaSeleccionada}\n` +
        `💾 *Almacenamiento:* ${almacenamientoTotal}\n` +
        `🔋 *Nivel de Batería:* ${bateria}%\n` +
        `🌐 *User-Agent:* ${navegadorSeleccionado}\n` +
        `─────────────────────────\n` +
        `⚠️ *Estado:* Escaneo de nodos y metadatos finalizado con éxito.`;

      await sock.sendMessage(jid, { 
        text: resultadoTexto, 
        mentions 
      }, { quoted: msg });

    } catch (err) {
      console.error(err);
      await sock.sendMessage(jid, { text: cajaError('Ocurrió un error al procesar el escaneo de doxeo.') }, { quoted: msg });
    }
  }
};