// PARCHE-PERFIL2: dos perfiles por persona.
// Perfil 1 = los datos de siempre (nadie pierde nada). Perfil 2 = u.perfil2 (empieza en blanco). u.perfilFijado = { [grupo]: 2 }.
// En un grupo con el perfil 2 fijado: .perfil lo muestra y .editarperfil / .setdesc lo editan. Sin fijar (o en privado) = perfil 1.
// Genero y cumpleaños, dinero, pareja, etc. son de la persona y se comparten entre los dos perfiles.
const CAMPOS = new Set(['perfilNombre', 'perfilTitulo', 'perfilEmoji', 'perfilTema', 'perfilMarco', 'perfilBanner', 'perfilTamano', 'perfilFoto', 'perfilFotoTam', 'perfilCasados', 'perfilFotoPareja', 'perfilOcultarPareja', 'descripcion']);
// perfilOcultarPareja: por perfil. Si es true, .perfil NO muestra con quien estas casado/a ni la fecha de boda EN ESE PERFIL
// (tu pareja real no cambia ni se borra, solo se oculta en la tarjeta de ese perfil/grupo).

const esGrupo = (jid) => String(jid || '').endsWith('@g.us');
function cual(u, jid) { return esGrupo(jid) && u && u.perfil2 && u.perfilFijado && u.perfilFijado[jid] === 2 ? 2 : 1; }

function envolver(u, jid) {
  if (cual(u, jid) !== 2) return u;
  return new Proxy(u, {
    get(t, k, r) { if (k === '__perfil') return 2; if (typeof k === 'string' && CAMPOS.has(k)) return t.perfil2[k]; return Reflect.get(t, k, r); },
    set(t, k, v, r) { if (typeof k === 'string' && CAMPOS.has(k)) { t.perfil2[k] = v; return true; } return Reflect.set(t, k, v, r); },
    has(t, k) { if (typeof k === 'string' && CAMPOS.has(k)) return k in t.perfil2; return Reflect.has(t, k); },
    deleteProperty(t, k) { if (typeof k === 'string' && CAMPOS.has(k)) { delete t.perfil2[k]; return true; } return Reflect.deleteProperty(t, k); }
  });
}
const paraMostrar = envolver;
const paraEditar = envolver;

async function comandoFijar(sock, jid, msg, numero, prefix) {
  const { leerDB, guardarDB, getUsuario } = require('./db');
  const responder = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });
  if (!esGrupo(jid)) return responder('📌 Esto se fija dentro de un grupo: ahi eliges que perfil se muestra.');
  const remitente = msg.key.participant || msg.key.remoteJid;
  const db = leerDB();
  const u = getUsuario(db, remitente);
  const n = String(numero || '').trim();
  if (n !== '1' && n !== '2') {
    const actual = cual(u, jid);
    return responder('🪪 *PERFILES*\nEn este grupo se muestra tu *perfil ' + actual + '*.\n\n• ' + prefix + 'perfil fijar 1 → tu perfil principal\n• ' + prefix + 'perfil fijar 2 → tu segundo perfil' + (u.perfil2 ? '' : ' (se crea en blanco la primera vez)') + '\n\nSin fijar nada, siempre se muestra el perfil 1. Lo que edites con ' + prefix + 'editarperfil y ' + prefix + 'setdesc aqui se guarda en el perfil que tengas fijado en este grupo.');
  }
  u.perfilFijado = u.perfilFijado || {};
  if (n === '1') {
    delete u.perfilFijado[jid];
    guardarDB(db);
    return responder('📌 Perfil *1* fijado en este grupo. Con ' + prefix + 'perfil se muestra tu perfil principal.');
  }
  const nuevo = !u.perfil2;
  if (nuevo) u.perfil2 = {};
  u.perfilFijado[jid] = 2;
  guardarDB(db);
  return responder('📌 Perfil *2* fijado en este grupo. Con ' + prefix + 'perfil se muestra tu segundo perfil.' + (nuevo ? '\n\n✨ Tu perfil 2 empezo en blanco. Personalizalo con *' + prefix + 'editarperfil* y *' + prefix + 'setdesc* (aqui, en este grupo, editas el perfil 2).' : ''));
}

module.exports = { paraMostrar, paraEditar, comandoFijar, cual, CAMPOS };
