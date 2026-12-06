'use strict';
// ALEPANDA BOT - pagina web. Sin librerias. Todo el texto de usuarios pasa por esc() antes de mostrarse.
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } };
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(url, cuerpo) {
  try {
    const r = await fetch(url, cuerpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !j.error) j.error = 'Error ' + r.status;
    return j;
  } catch (_) { return { error: 'Sin conexion con el servidor.' }; }
}
function aviso(t, tipo) {
  const d = document.createElement('div'); d.className = 'toast ' + (tipo || ''); d.textContent = t;
  $('#toasts').appendChild(d); setTimeout(() => d.remove(), 3500);
}
const hace = (t) => {
  if (!t) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 90) return 'ahora mismo'; if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
  if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h'; return 'hace ' + Math.round(s / 86400) + ' dias';
};

const TABS = [
  ['inicio', '🏠', 'Inicio'], ['chat', '💬', 'Chat'], ['comandos', '📚', 'Comandos'], ['musica', '🎵', 'Musica'],
  ['juegos', '🎮', 'Juegos'], ['subbot', '🤖', 'Mi subbot'], ['cuenta', '👤', 'Cuenta'], ['owner', '👑', 'Owner']
];
const ABAJO = ['inicio', 'chat', 'comandos', 'juegos', 'cuenta'];
let yo = { numero: null };
let cmds = null;
let vista = 'inicio';
let pendiente = null; // comando que se manda al abrir el chat

async function cargarYo() { yo = await api('/api/web/perfil'); if (!yo || yo.error) yo = { numero: null }; }
async function cargarCmds() { if (!cmds) { const l = await api('/api/comandos'); cmds = Array.isArray(l) ? l : []; } return cmds; }

// ---------- estructura ----------
function marco(html) {
  const tabs = TABS.filter((t) => t[0] !== 'owner' || yo.owner);
  const lado = tabs.map((t) => `<button data-v="${t[0]}" class="${vista === t[0] ? 'on' : ''}"><span class="i">${t[1]}</span>${t[2]}</button>`).join('');
  const abajo = tabs.filter((t) => ABAJO.includes(t[0])).map((t) => `<button data-v="${t[0]}" class="${vista === t[0] ? 'on' : ''}"><span class="i">${t[1]}</span>${t[2]}</button>`).join('');
  const chip = yo.numero ? `<button class="chip" data-v="cuenta"><span class="av">${esc(yo.nombre ? yo.nombre.slice(0, 1).toUpperCase() : '🐼')}</span>${esc(yo.nombre || '+' + yo.numero.slice(-4))}</button>` : '<button class="btn p s" data-v="inicio">Entrar</button>';
  $('#app').innerHTML = `<div class="shell"><aside class="side"><div class="marca"><img src="/icon.svg" alt=""><b>ALEPANDA</b></div>${lado}</aside>
  <div><div class="top"><a class="marca" href="#inicio"><img src="/icon.svg" alt=""><b>ALEPANDA</b></a><span class="esp"></span>${chip}</div>
  <main class="contenido" id="v">${html}</main></div></div><nav class="bottom">${abajo}</nav>`;
}
function ir(v) { location.hash = v; }
window.addEventListener('hashchange', () => { const v = location.hash.slice(1) || 'inicio'; if (TABS.some((t) => t[0] === v)) { vista = v; pintar(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]'); if (b) { e.preventDefault(); ir(b.dataset.v); return; }
  const c = e.target.closest('[data-cmd]'); if (c) { e.preventDefault(); pendiente = c.dataset.cmd; ir('chat'); if (vista === 'chat') pintar(); return; }
});

async function pintar() {
  if (!yo.numero && vista !== 'inicio' && vista !== 'comandos') { vista = 'inicio'; }
  if (vista === 'owner' && !yo.owner) vista = 'inicio';
  const fn = { inicio: vInicio, chat: vChat, comandos: vComandos, musica: vMusica, juegos: vJuegos, subbot: vSubbot, cuenta: vCuenta, owner: vOwner }[vista];
  marco('<div class="m">Cargando…</div>');
  await fn();
  window.scrollTo(0, 0);
}

// ---------- login ----------
function loginHTML() {
  const ultimo = leer('ultimoNumero', '');
  return `<div class="card vidrio login" id="login"><h2>Entrar con WhatsApp</h2>
  <p class="m">Escribe tu numero con codigo de pais. El bot te manda un codigo por WhatsApp. Despues de entrar, este dispositivo te recuerda: la proxima vez abre tu cuenta directo.</p>
  <div id="paso"><input id="num" type="tel" inputmode="numeric" placeholder="Ej: 5217712345678" autocomplete="tel" value="${esc(ultimo)}">
  <div style="height:10px"></div><button class="btn p g" id="enviar" style="width:100%">Mandarme el codigo</button>
  <button class="btn" id="enlace" style="width:100%;margin-top:10px">🔗 Prefiero un link (un toque)</button></div><div id="err" class="m" style="margin-top:10px;color:var(--no)"></div></div>`;
}
function loginInit() {
  const paso = $('#paso'); if (!paso) return; let ticket = null; let cuenta = 0;
  const err = (t) => { $('#err').textContent = t || ''; };
  const pedir = async () => {
    const n = $('#num').value.trim(); if (n.replace(/\D/g, '').length < 8) return err('Escribe tu numero completo con codigo de pais.');
    err(''); $('#enviar').disabled = true; $('#enviar').textContent = 'Enviando…';
    const r = await api('/api/web/codigo', { numero: n });
    if (!r.ok) { $('#enviar').disabled = false; $('#enviar').textContent = 'Mandarme el codigo'; return err(r.error || 'No se pudo mandar el codigo.'); }
    guardar('ultimoNumero', n); ticket = r.ticket; pasoCodigo(r.enviadoA);
  };
  const pasoCodigo = (a) => {
    paso.innerHTML = `<p class="m">Te mande un codigo al <b>${esc(a)}</b>. Llega en un mensaje aparte, solo con los 6 numeros. Vale 5 minutos.</p>
    <input id="cod" class="codigo" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="one-time-code">
    <div style="height:10px"></div><button class="btn p g" id="ver" style="width:100%">Entrar</button>
    <div class="fila" style="margin-top:10px;justify-content:space-between"><button class="btn s" id="otro">Cambiar numero</button><button class="btn s" id="reen" disabled></button></div>`;
    $('#cod').focus();
    const ver = async () => {
      const c = $('#cod').value.replace(/\D/g, ''); if (c.length !== 6) return err('Son 6 digitos.');
      err(''); $('#ver').disabled = true; $('#ver').textContent = 'Verificando…';
      const r = await api('/api/web/verificar', { ticket, codigo: c });
      if (!r.ok) { $('#ver').disabled = false; $('#ver').textContent = 'Entrar'; return err(r.error || 'Codigo incorrecto.'); }
      aviso('Listo, entraste a tu cuenta', 'ok'); await iniciar();
    };
    $('#ver').onclick = ver; $('#cod').oninput = () => { if ($('#cod').value.replace(/\D/g, '').length === 6) ver(); };
    $('#otro').onclick = () => { paso.innerHTML = ''; pintar(); };
    cuenta = 60; const rb = $('#reen'); const t = setInterval(() => { if (!rb.isConnected) return clearInterval(t); cuenta--; if (cuenta > 0) rb.textContent = 'Reenviar en ' + cuenta + 's'; else { rb.disabled = false; rb.textContent = 'Reenviar codigo'; clearInterval(t); } }, 1000); rb.textContent = 'Reenviar en 60s';
    rb.onclick = async () => { rb.disabled = true; const r = await api('/api/web/codigo', { numero: leer('ultimoNumero', '') }); if (r.ok) { ticket = r.ticket; aviso('Codigo nuevo enviado', 'ok'); } else aviso(r.error || 'No se pudo reenviar', 'err'); };
  };
  $('#enlace').onclick = async () => {
    const n = $('#num').value.trim(); if (n.replace(/\D/g, '').length < 8) return err('Escribe tu numero completo con codigo de pais.');
    err(''); $('#enlace').disabled = true; $('#enlace').textContent = 'Enviando…';
    const r = await api('/api/web/link', { numero: n });
    if (!r.ok) { $('#enlace').disabled = false; $('#enlace').textContent = '🔗 Prefiero un link (un toque)'; return err(r.error || 'No se pudo mandar el link.'); }
    guardar('ultimoNumero', n);
    paso.innerHTML = `<p>📲 Te mande un link por WhatsApp al <b>${esc(r.enviadoA)}</b>.</p><p class="m">Abre WhatsApp, toca el link y entras directo a tu cuenta, sin codigo. Despues de entrar, ese dispositivo te recuerda.</p><button class="btn s" id="otro">Cambiar numero</button>`;
    $('#otro').onclick = () => pintar();
  };
  $('#enviar').onclick = pedir; $('#num').onkeydown = (e) => { if (e.key === 'Enter') pedir(); };
}

// ---------- inicio ----------
async function vInicio() {
  if (!yo.numero) {
    marco(`<section class="hero"><img src="/icon.svg" alt=""><h1>Todo <b>ALEPANDA BOT</b><br>en una pagina</h1>
    <p>Usa todos los comandos, juega, descarga musica y conecta tu propio subbot. Con tu misma cuenta de WhatsApp.</p></section>${loginHTML()}
    <div class="grid" style="margin-top:22px">${[['💬', 'Chat con el bot', 'Todos los comandos, como en WhatsApp'], ['🎮', 'Arcade', 'Juega y gana monedas'], ['🎵', 'Musica', 'Busca y descarga canciones'], ['🤖', 'Tu subbot', 'Conecta tu numero como bot']].map((f) => `<div class="card vidrio" style="margin:0"><div style="font-size:28px">${f[0]}</div><b>${f[1]}</b><div class="m">${f[2]}</div></div>`).join('')}</div>`);
    loginInit(); return;
  }
  const nombre = yo.nombre || '+' + yo.numero;
  marco(`<h1>Hola${yo.nombre ? ', ' + esc(yo.nombre) : ''} 👋</h1><p class="m">Estas dentro de tu cuenta de <b>+${esc(yo.numero)}</b> en este dispositivo (${esc(yo.dispositivo || '')}).${yo.registrado ? '' : ' Todavia no te registras en el bot: escribe <b>registrar tunombre tuedad</b> en el chat.'}</p>
  <div class="sep"></div><h3>Acceso rapido</h3>
  <div class="grid">${[['💰', 'Mi dinero', 'balance'], ['🪪', 'Mi perfil', 'perfil'], ['🎁', 'Recompensa diaria', 'daily'], ['⛏️', 'Trabajar', 'trabajar'], ['🃏', 'Mi album', 'album'], ['🏆', 'Ranking', 'top']].map((f) => `<button class="tile" data-cmd="${f[2]}"><span class="e">${f[0]}</span><b>${f[1]}</b><span class="m">.${f[2]}</span></button>`).join('')}</div>
  <div class="sep"></div><h3>Explorar</h3>
  <div class="grid"><button class="tile" data-v="chat"><span class="e">💬</span><b>Chat</b><span class="m">Escribe cualquier comando</span></button>
  <button class="tile" data-v="comandos"><span class="e">📚</span><b>Todos los comandos</b><span class="m">Por categoria, con buscador</span></button>
  <button class="tile" data-v="musica"><span class="e">🎵</span><b>Musica</b><span class="m">Buscar y descargar</span></button>
  <button class="tile" data-v="juegos"><span class="e">🎮</span><b>Juegos</b><span class="m">Arcade y premios</span></button>
  <button class="tile" data-v="subbot"><span class="e">🤖</span><b>Mi subbot</b><span class="m">Conecta tu numero</span></button>${yo.owner ? '<button class="tile" data-v="owner"><span class="e">👑</span><b>Panel owner</b><span class="m">Sesiones y control</span></button>' : ''}</div>`);
}

// ---------- chat ----------
function mediaHTML(o) {
  if (!o.url) return '';
  const u = esc(o.url);
  if (o.tipo === 'image') return `<img src="${u}" alt="" data-zoom="${u}">`;
  if (o.tipo === 'audio') return `<audio controls src="${u}"></audio><div class="acc"><a href="${u}" download>⬇ Descargar</a></div>`;
  if (o.tipo === 'video') return `<video controls playsinline src="${u}"></video><div class="acc"><a href="${u}" download>⬇ Descargar</a></div>`;
  if (/html/.test(o.mime || '')) return `<iframe sandbox="allow-scripts" src="${u}" allow="fullscreen"></iframe><div class="acc"><a href="${u}" target="_blank" rel="noopener">⤢ Pantalla completa</a></div>`;
  return `<div class="acc"><a href="${u}" download>📄 ${esc(o.texto || 'Descargar archivo')}</a></div>`;
}
function burbuja(m) {
  if (m.de === 'yo') return `<div class="b yo">${esc(m.t)}</div>`;
  const parts = (m.salida || []).map((o) => (o.tipo === 'texto' ? esc(o.texto) : mediaHTML(o) + (o.texto && o.tipo !== 'document' ? `<div>${esc(o.texto)}</div>` : ''))).join('');
  return `<div class="b bot">${parts || '(sin respuesta)'}</div>`;
}
async function vChat() {
  const lista = await cargarCmds();
  const clave = 'chat:' + yo.numero;
  const hist = leer(clave, []);
  marco(`<div class="chatbox"><div class="msgs" id="msgs"></div><div class="sug" id="sug"></div>
  <div class="entrada"><input id="txt" placeholder="Escribe un comando, ej: balance" autocomplete="off" autocapitalize="off" enterkeyhint="send"><button class="envia" id="go" aria-label="Enviar">➤</button></div></div>`);
  const cont = $('#msgs');
  const pintarMsgs = () => {
    cont.innerHTML = hist.length ? hist.map(burbuja).join('') : '<div class="vacio"><div class="e">🐼</div><b>Escribe un comando</b><div class="m">Sin el punto. Ej: <b>balance</b>, <b>perfil</b>, <b>play despacito</b>.<br>O abre la pestaña Comandos para ver todos.</div></div>';
    cont.scrollTop = cont.scrollHeight;
  };
  pintarMsgs();
  const txt = $('#txt');
  const rapidas = ['balance', 'perfil', 'daily', 'trabajar', 'menu'];
  const sugerir = () => {
    const q = txt.value.trim().toLowerCase().replace(/^[.!#/]/, '').split(/\s+/)[0] || '';
    const sel = q.length ? lista.filter((c) => c.n.startsWith(q) && c.n !== q).slice(0, 8).map((c) => c.n) : rapidas.filter((c) => lista.some((x) => x.n === c));
    $('#sug').innerHTML = sel.map((n) => `<button data-s="${esc(n)}">${esc(n)}</button>`).join('');
  };
  $('#sug').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const resto = txt.value.trim().split(/\s+/).slice(1).join(' '); txt.value = b.dataset.s + ' ' + resto; txt.focus(); sugerir(); };
  txt.oninput = sugerir; sugerir();
  cont.onclick = (e) => { const z = e.target.closest('[data-zoom]'); if (z) { const v = document.createElement('div'); v.className = 'visor'; v.innerHTML = `<img src="${esc(z.dataset.zoom)}" alt="">`; v.onclick = () => v.remove(); document.body.appendChild(v); } };
  let ocupado = false;
  const enviar = async (texto) => {
    texto = String(texto || '').trim(); if (!texto || ocupado) return; ocupado = true; txt.value = ''; sugerir();
    hist.push({ de: 'yo', t: texto }); pintarMsgs();
    cont.insertAdjacentHTML('beforeend', '<div class="b bot" id="esc"><span class="puntos"><i></i><i></i><i></i></span></div>'); cont.scrollTop = cont.scrollHeight;
    const r = await api('/api/cmd', { texto });
    const salida = r.salida || [{ tipo: 'texto', texto: r.error || 'No pude ejecutar eso.' }];
    hist.push({ de: 'bot', salida });
    while (hist.length > 60) hist.shift();
    guardar(clave, hist.map((m) => (m.de === 'bot' ? { de: 'bot', salida: m.salida.map((o) => (o.url && o.url.startsWith('/media/') ? Object.assign({}, o) : o)) } : m)));
    pintarMsgs(); ocupado = false; txt.focus();
  };
  $('#go').onclick = () => enviar(txt.value); txt.onkeydown = (e) => { if (e.key === 'Enter') enviar(txt.value); };
  if (pendiente) { const p = pendiente; pendiente = null; enviar(p); }
}

// ---------- comandos ----------
async function vComandos() {
  const lista = await cargarCmds();
  const cats = {}; lista.forEach((c) => { (cats[c.c || 'otros'] = cats[c.c || 'otros'] || []).push(c); });
  const emo = { economia: '💰', casino: '🎰', gacha: '🃏', juegos: '🎲', arcade: '🕹️', ia: '🤖', download: '⬇️', fun: '🎉', general: 'ℹ️', perfil: '🪪', nsfw: '🔞', anime: '🌸', herramientas: '🛠️', search: '🔎', niveles: '📈', interaction: '💞', logo: '🎨' };
  marco(`<h1>Comandos</h1><p class="m">${lista.length} comandos. Toca uno para usarlo en el chat. Los de owner y de administrar grupos solo funcionan en WhatsApp.</p>
  <input id="f" placeholder="Buscar comando…" style="margin:10px 0 16px"><div id="cats"></div>`);
  const dib = () => {
    const f = $('#f').value.trim().toLowerCase().replace(/^[.!#/]/, '');
    $('#cats').innerHTML = Object.keys(cats).sort().map((k) => {
      const l = cats[k].filter((c) => !f || c.n.includes(f) || (c.d || '').toLowerCase().includes(f)); if (!l.length) return '';
      return `<details class="cat" ${f ? 'open' : ''}><summary><span>${emo[k] || '⚡'}</span>${esc(k)}<span class="etq n">${l.length}</span></summary><div class="cmds">${l.map((c) => `<button class="cmd" data-cmd="${esc(c.n)}"><b>.${esc(c.n)}</b><span>${esc((c.d || '').slice(0, 90))}</span></button>`).join('')}</div></details>`;
    }).join('') || '<div class="vacio">No encontre ese comando.</div>';
  };
  $('#f').oninput = dib; dib();
}

// ---------- musica / juegos ----------
async function vMusica() {
  marco(`<h1>Musica</h1><p class="m">Busca una cancion y el bot te la manda para escuchar o descargar.</p>
  <div class="card"><div class="fila"><input id="q" placeholder="Cancion o artista"><button class="btn p" id="b">Buscar</button></div></div><div id="r"></div>`);
  const buscar = async () => {
    const q = $('#q').value.trim(); if (!q) return; $('#r').innerHTML = '<div class="card m">⏳ Buscando…</div>';
    const r = await api('/api/cmd', { texto: 'play ' + q });
    $('#r').innerHTML = `<div class="card"><div class="msgs" style="gap:8px">${burbuja({ de: 'bot', salida: r.salida || [{ tipo: 'texto', texto: r.error || 'Sin resultado' }] })}</div></div>`;
  };
  $('#b').onclick = buscar; $('#q').onkeydown = (e) => { if (e.key === 'Enter') buscar(); };
}
async function vJuegos() {
  marco(`<h1>Juegos</h1><p class="m">Juega aqui mismo. Al perder te da un codigo: pegalo abajo para cobrar tus monedas.</p>
  <div class="grid"><button class="tile" data-cmd="arcade"><span class="e">🕹️</span><b>Lista de juegos</b><span class="m">Todo el arcade</span></button>
  <button class="tile" data-cmd="flappy"><span class="e">🦊</span><b>Flappy Fox</b><span class="m">Esquiva los tubos</span></button>
  <button class="tile" data-cmd="arcade top"><span class="e">🏆</span><b>Ranking</b><span class="m">Los mejores</span></button>
  <button class="tile" data-cmd="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Prueba tu suerte</span></button></div>
  <div class="card" style="margin-top:14px"><h3>Cobrar codigo del juego</h3><div class="fila"><input id="c" placeholder="Ej: FOX-1234"><button class="btn p" id="rc">Reclamar</button></div></div>`);
  $('#rc').onclick = () => { const c = $('#c').value.trim(); if (c) { pendiente = 'reclamar ' + c; ir('chat'); } };
}

// ---------- subbot ----------
async function vSubbot() {
  marco(`<h1>Mi subbot</h1><p class="m">Conecta tu numero <b>+${esc(yo.numero)}</b> como bot propio. Te damos un codigo para: WhatsApp → Dispositivos vinculados → Vincular con numero de telefono.</p>
  <div class="card" id="sb"><button class="btn p g" id="crear">Crear / ver mi subbot</button></div>`);
  $('#crear').onclick = async () => {
    const caja = $('#sb'); caja.innerHTML = '<p class="m">⏳ Un momento…</p>';
    const r = await api('/api/subbot', {});
    if (r.error) { caja.innerHTML = `<p style="color:var(--no)">${esc(r.error)}</p><button class="btn" data-v="subbot">Reintentar</button>`; return; }
    for (let i = 0; i < 40; i++) {
      const e = await api('/api/subbot/estado?id=' + encodeURIComponent(r.id));
      if (e.estado === 'conectado') { caja.innerHTML = '<h2>🟢 Tu subbot esta conectado</h2><p class="m">Escribe .menu en el chat de tu subbot para empezar.</p>'; return; }
      if (e.codigo) { caja.innerHTML = `<h3>Tu codigo de vinculacion</h3><div class="codeb">${esc(e.codigo)}</div><div class="fila"><button class="btn s" id="cp">Copiar</button><span class="etq">Estado: ${esc(e.estado || '')}</span></div><p class="m">Escribelo en WhatsApp. Esta pantalla se actualiza sola cuando se conecte.</p>`; $('#cp').onclick = () => { try { navigator.clipboard.writeText(e.codigo); aviso('Codigo copiado', 'ok'); } catch (_) { aviso('Copialo a mano', 'err'); } }; }
      if (e.estado === 'error') { caja.innerHTML = '<p style="color:var(--no)">Hubo un error al crear el subbot. Intenta de nuevo.</p>'; return; }
      await esperar(3000); if (vista !== 'subbot') return;
    }
    caja.innerHTML = '<p class="m">Tardo demasiado, intenta de nuevo.</p><button class="btn" data-v="subbot">Reintentar</button>';
  };
}

// ---------- cuenta ----------
async function vCuenta() {
  const d = await api('/api/web/dispositivos');
  const lista = d.dispositivos || [];
  marco(`<h1>Mi cuenta</h1>
  <div class="card"><div class="fila"><span class="av" style="width:52px;height:52px;font-size:22px">${esc(yo.nombre ? yo.nombre.slice(0, 1).toUpperCase() : '🐼')}</span>
  <div style="flex:1"><b style="font-size:18px">${esc(yo.nombre || 'Sin nombre')}</b><div class="m">+${esc(yo.numero)}${yo.owner ? ' · 👑 owner' : ''}</div></div><span class="etq ${yo.registrado ? 'ok' : 'no'}">${yo.registrado ? 'Registrado' : 'Sin registrar'}</span></div>
  ${yo.registrado ? '' : '<p class="m" style="margin-top:10px">Registrate en el chat con: <b>registrar tunombre tuedad hombre/mujer</b></p>'}</div>
  <div class="card"><h2>Dispositivos con tu cuenta</h2><p class="m">Si entras desde el link de la pagina en uno de estos dispositivos, se abre tu cuenta sin pedir codigo. Si ves uno que no conoces, ciérralo.</p>
  ${lista.map((x) => `<div class="disp"><span class="e">${/Android|iPhone/.test(x.nombre) ? '📱' : '💻'}</span><div class="t"><b>${esc(x.nombre)}</b>${x.actual ? ' <span class="etq ok">Este dispositivo</span>' : ''}<div class="m">Ultimo uso ${esc(hace(x.ultimo))}</div></div>${x.actual ? '' : `<button class="btn s r" data-cerrar="${esc(x.id)}">Cerrar</button>`}</div>`).join('') || '<div class="m">Sin dispositivos.</div>'}
  ${lista.length > 1 ? '<div class="sep"></div><button class="btn r" id="otros">Cerrar todos los demas</button>' : ''}</div>
  <div class="card"><h2>Contenido +18</h2><div id="adulto"></div></div>
  <div class="card"><h2>Link personal</h2><p class="m">Escribe <b>.web</b> al bot por WhatsApp y te manda tu link personal. Abrelo en cualquier dispositivo y entras directo a tu cuenta. No lo compartas.</p></div>
  <div class="pie"><button class="btn r" id="salir">Cerrar sesion en este dispositivo</button></div>`);
  document.querySelectorAll('[data-cerrar]').forEach((b) => { b.onclick = async () => { await api('/api/web/dispositivos', { id: b.dataset.cerrar }); aviso('Dispositivo cerrado', 'ok'); pintar(); }; });
  if ($('#otros')) $('#otros').onclick = async () => { await api('/api/web/dispositivos', { id: 'otros' }); aviso('Cerraste los demas dispositivos', 'ok'); pintar(); };
  $('#salir').onclick = async () => { await api('/api/salir', {}); yo = { numero: null }; cmds = null; aviso('Sesion cerrada'); vista = 'inicio'; location.hash = 'inicio'; pintar(); };
  const y = await api('/api/yo');
  $('#adulto').innerHTML = y.adulto ? '<p class="m">✅ Confirmado en este dispositivo. Para usarlo tambien debes estar registrado como mayor de 18.</p>' : '<label class="m" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="a" style="width:auto"> Soy mayor de 18 anos y quiero habilitar contenido NSFW</label><div style="height:10px"></div><button class="btn" id="ok18">Confirmar</button>';
  if ($('#ok18')) $('#ok18').onclick = async () => { const r = await api('/api/adulto', { ok: $('#a').checked }); if (r.ok) { aviso('Confirmado', 'ok'); pintar(); } else aviso(r.error || 'Marca la casilla', 'err'); };
}

// ---------- owner ----------
async function vOwner() {
  const d = await api('/api/admin/resumen');
  if (d.error) {
    marco(`<h1>Panel owner</h1><div class="card login"><p class="m">Tu sesion de owner no esta activa en este navegador. Escribe la contrasena del panel:</p><input id="p" type="password" placeholder="Contrasena"><div style="height:10px"></div><button class="btn p" id="go">Entrar</button><div id="e" class="m" style="color:var(--no);margin-top:8px"></div></div>`);
    $('#go').onclick = async () => { const r = await api('/api/admin/login', { pass: $('#p').value }); r.ok ? pintar() : ($('#e').textContent = r.error || 'Incorrecta'); }; return;
  }
  const act = { conectado: 'ok', error: 'no' };
  marco(`<h1>Panel owner 👑</h1><div class="kpis"><div class="kpi"><div class="m">RAM</div><div class="num">${d.ram}<small> MB</small></div></div><div class="kpi"><div class="m">Carga</div><div class="num">${esc(d.carga)}</div></div><div class="kpi"><div class="m">Activo</div><div class="num">${d.uptime}<small> min</small></div></div><div class="kpi"><div class="m">Comandos web</div><div class="num">${d.stats.comandos}</div></div><div class="kpi"><div class="m">Errores</div><div class="num">${d.stats.errores}</div></div></div>
  <div class="card"><h2>Subbots (${d.subbots.length}/${d.slots})</h2><div style="overflow-x:auto"><table><tr><th>ID</th><th>Numero</th><th>Estado</th><th></th></tr>${d.subbots.map((s) => `<tr><td>${esc(s.id)}</td><td>+${esc(s.numero)}<div class="m">${esc(s.origen || '')}</div></td><td><span class="etq ${act[s.estado] || ''}">${s.proceso === 'online' ? '🟢' : '🔴'} ${esc(s.estado)}</span></td><td style="white-space:nowrap"><button class="btn s" data-acc="reiniciar" data-id="${esc(s.id)}">↻</button> <button class="btn s r" data-acc="eliminar" data-id="${esc(s.id)}">🗑</button></td></tr>`).join('') || '<tr><td colspan="4" class="m">Sin subbots.</td></tr>'}</table></div></div>
  <div class="card"><h2>Mas</h2><div class="fila"><a class="btn" href="/owners">👥 Owners de la pagina</a><button class="btn" data-cmd="web usuarios">Usuarios de la pagina</button></div></div>`);
  document.querySelectorAll('[data-acc]').forEach((b) => { b.onclick = async () => { if (b.dataset.acc === 'eliminar' && !confirm('Eliminar subbot ' + b.dataset.id + '?')) return; await api('/api/admin/' + b.dataset.acc, { id: b.dataset.id }); aviso('Hecho', 'ok'); pintar(); }; });
}

async function iniciar() {
  await cargarYo(); cmds = null;
  const v = location.hash.slice(1); vista = TABS.some((t) => t[0] === v) ? v : 'inicio';
  pintar();
}
iniciar();
