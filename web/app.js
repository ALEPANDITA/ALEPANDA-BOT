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
  ['inicio', '🏠', 'Inicio'], ['chat', '💬', 'Chat'], ['global', '🌐', 'Chat global'], ['comandos', '📚', 'Comandos'], ['musica', '🎵', 'Musica'], ['casino', '🎰', 'Casino'],
  ['juegos', '🎮', 'Juegos'], ['subbot', '🤖', 'Subbots'], ['cuenta', '👤', 'Cuenta'], ['owner', '👑', 'Owner']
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
  const fn = { inicio: vInicio, chat: vChat, global: vGlobal, comandos: vComandos, musica: vMusica, casino: () => (window.vCasino ? window.vCasino() : marco('<div class="m">Casino no disponible.</div>')), juegos: vJuegos, subbot: vSubbot, cuenta: vCuenta, owner: vOwner }[vista];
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
  const QA = [['💰', 'Mi dinero', 'balance', '#fbbf24', '#f59e0b'], ['🪪', 'Mi perfil', 'perfil', '#60a5fa', '#3b82f6'], ['🎁', 'Recompensa diaria', 'daily', '#ff8fd6', '#f43f5e'], ['⛏️', 'Trabajar', 'trabajar', '#94a3b8', '#64748b'], ['🃏', 'Mi album', 'album', '#c4b5fd', '#9b5cf6'], ['🏆', 'Ranking', 'top', '#fde68a', '#f59e0b']];
  marco(`<section class="bienvenida"><div class="bienvenida-txt"><span class="corona">👑</span><h1>Hola,<b>${esc(nombre)}</b></h1><p>Bienvenido a tu panel de control 💜</p></div><div class="bienvenida-mascota"><svg viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="hp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><path d="M16 29 C16 29 2 19 2 10 C2 4.5 6 1 10.5 1 C13 1 15 2.3 16 4.5 C17 2.3 19 1 21.5 1 C26 1 30 4.5 30 10 C30 19 16 29 16 29 Z" fill="none" stroke="url(#hp)" stroke-width="2.6" opacity=".9" transform="translate(10,20) scale(1.3) rotate(-8 16 15)"/><g fill="#c4b5fd" opacity=".9"><path d="M244 36 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3Z"/></g><circle cx="78" cy="68" r="32" fill="#1b1430"/><circle cx="202" cy="68" r="32" fill="#1b1430"/><circle cx="78" cy="68" r="13" fill="#2d2347"/><circle cx="202" cy="68" r="13" fill="#2d2347"/><path d="M140 206 c-58 0 -96 -16 -96 -46 l0 -14 c0 -58 43 -96 96 -96 s96 38 96 96 l0 14 c0 30 -38 46 -96 46Z" fill="#fdfbff"/><ellipse cx="105" cy="122" rx="25" ry="31" fill="#1b1430" transform="rotate(-12 105 122)"/><ellipse cx="175" cy="122" rx="25" ry="31" fill="#1b1430" transform="rotate(12 175 122)"/><circle cx="107" cy="126" r="9" fill="#fff"/><circle cx="109" cy="128" r="5" fill="#14101f"/><circle cx="111" cy="125" r="1.6" fill="#fff"/><path d="M164 125 Q175 115 186 125" fill="none" stroke="#fdfbff" stroke-width="4.5" stroke-linecap="round"/><ellipse cx="88" cy="158" rx="13" ry="7" fill="#ff8fd6" opacity=".55"/><ellipse cx="192" cy="158" rx="13" ry="7" fill="#ff8fd6" opacity=".55"/><ellipse cx="140" cy="150" rx="8" ry="6" fill="#1b1430"/><path d="M126 168 Q140 180 154 168" fill="none" stroke="#1b1430" stroke-width="4" stroke-linecap="round"/><path d="M133 169 Q140 180 147 169Z" fill="#ff6fa8"/><path d="M40 106 Q22 66 56 56 Q66 50 70 36 Q76 60 64 80 Q56 102 40 106Z" fill="url(#hp)"/><path d="M240 100 Q258 60 224 50 Q214 44 210 30 Q204 54 216 74 Q224 96 240 100Z" fill="url(#hp)"/><path d="M56 80 Q140 2 224 74" fill="none" stroke="url(#hp)" stroke-width="12" stroke-linecap="round"/><circle cx="56" cy="86" r="20" fill="url(#hp)" stroke="#1b1430" stroke-width="3"/><circle cx="224" cy="86" r="20" fill="url(#hp)" stroke="#1b1430" stroke-width="3"/><path d="M48 196 c0 -32 41 -32 92 -32 s92 0 92 32 l0 38 c0 10 -8 18 -18 18 l-148 0 c-10 0 -18 -8 -18 -18 Z" fill="#161022"/><path d="M128 164 q-4 18 -2 32 M152 164 q4 18 2 32" fill="none" stroke="#4b3f73" stroke-width="3" stroke-linecap="round"/><circle cx="126" cy="198" r="4" fill="#c4b5fd"/><circle cx="154" cy="198" r="4" fill="#c4b5fd"/><g transform="translate(224 150)"><ellipse cx="0" cy="34" rx="22" ry="26" fill="#fdfbff"/><path d="M-12 14 q0 -20 10 -22 q3 11 1 22Z" fill="#fdfbff"/><path d="M1 10 q-1 -20 11 -22 q3 11 0 22Z" fill="#fdfbff"/><path d="M14 16 q5 -16 16 -14 q0 11 -5 18Z" fill="#fdfbff"/></g></svg></div></section>
  <div class="cuenta-card"><div class="cuenta-ico">🛡️</div><div class="cuenta-txt"><span>Estas dentro de tu cuenta de</span><b>+${esc(yo.numero)}</b><span>en este dispositivo (${esc(yo.dispositivo || '')}).</span></div><div class="activo-pill"><i></i>Activo</div></div>
  ${yo.registrado ? '' : '<div class="aviso-reg">⚠️ Todavia no te registras en el bot: escribe <b>registrar tunombre tuedad</b> en el chat.</div>'}
  <div class="qa-head"><span class="qa-acc"><i></i><i></i></span><h3>Acceso rapido</h3><button class="ver-todo" data-v="comandos">Ver todo →</button></div>
  <div class="qa-grid">${QA.map((f) => `<button class="qa-card" data-cmd="${f[2]}"><span class="qa-ico" style="--c1:${f[3]};--c2:${f[4]}">${f[0]}</span><span class="qa-txt"><b>${f[1]}</b><span>.${f[2]}</span></span><span class="qa-go">→</span></button>`).join('')}</div>
  <div class="sep"></div><h3>Explorar</h3>
  <div class="grid"><button class="tile" data-v="chat"><span class="e">💬</span><b>Chat</b><span class="m">Escribe cualquier comando</span></button>
  <button class="tile" data-v="global"><span class="e">🌐</span><b>Chat global</b><span class="m">Habla con todos los que entraron</span></button>
  <button class="tile" data-v="comandos"><span class="e">📚</span><b>Todos los comandos</b><span class="m">Por categoria, con buscador</span></button>
  <button class="tile" data-v="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Ruleta, dados, blackjack…</span></button>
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
  marco(conmutador('chat') + `<div class="chatbox"><div class="msgs" id="msgs"></div><div class="sug" id="sug"></div>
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
  <button class="tile" data-v="casino"><span class="e">🎰</span><b>Casino</b><span class="m">Ruleta, dados y más, animado</span></button></div>
  <div class="card" style="margin-top:14px"><h3>Cobrar codigo del juego</h3><div class="fila"><input id="c" placeholder="Ej: FOX-1234"><button class="btn p" id="rc">Reclamar</button></div></div>`);
  $('#rc').onclick = () => { const c = $('#c').value.trim(); if (c) { pendiente = 'reclamar ' + c; ir('chat'); } };
}

// ---------- subbot ---------- (PARCHE-SUBBOTS)
const SB_ICO = { conectado: '🟢', esperando: '🟡', iniciando: '🟠', caido: '🔴', error: '🔴', desconectado: '⚪', libre: '' };
const SB_TXT = { conectado: 'Conectado', esperando: 'Esperando código', iniciando: 'Iniciando', caido: 'Caído', error: 'Con error', desconectado: 'Desconectado', libre: 'Libre' };
function sbSlots(d) {
  const pct = d.total ? Math.round((d.ocupados / d.total) * 100) : 0;
  const nivel = pct >= 90 ? 'lleno' : pct >= 65 ? 'medio' : '';
  $('#sbslots').innerHTML = '<div class="card sbhead"><div class="sbtop"><div><div class="sbbig">' + d.ocupados + '<small> / ' + d.total + '</small></div><div class="m">slots ocupados en total</div></div>' +
    '<div class="sbchips"><span class="etq ok">🟢 ' + d.conectados + ' conectados</span><span class="etq">🟡 ' + d.enProceso + ' en proceso</span>' + (d.caidos ? '<span class="etq no">🔴 ' + d.caidos + ' caídos</span>' : '') + '<span class="etq">⬜ ' + d.libres + ' libres</span></div></div>' +
    '<div class="sbbar ' + nivel + '"><i style="width:' + pct + '%"></i></div>' +
    '<div class="sbgrid">' + d.slots.map((s) => '<div class="sbc ' + s.estado + (s.mio ? ' mio' : '') + '" title="Slot ' + s.n + ' · ' + SB_TXT[s.estado] + (s.mio ? ' · es tuyo' : '') + '"><span class="sbn">' + s.n + '</span><span class="sbi">' + (SB_ICO[s.estado] || '＋') + '</span>' + (s.mio ? '<em>TÚ</em>' : '') + '</div>').join('') + '</div>' +
    '<div class="sbleg m"><span>🟢 conectado</span><span>🟡 vinculando</span><span>🔴 caído</span><span>＋ libre</span><span>✨ el tuyo</span></div></div>';
}
async function vSubbot() {
  const tok = (window._sbTok = {}); let activo = false, ultimo = null;
  marco('<h1>Subbots</h1><p class="m">Un subbot es un bot propio conectado a tu WhatsApp. Los cupos son de todos: aquí ves cuántos hay ocupados en total.</p><p class="m">🔎 Para evitar abusos, el bot registra los comandos que se usan en los subbots y lo que responde; un owner puede revisarlo. Las imágenes que le das a un comando o que el bot manda se guardan unos días. No se leen tus chats personales.</p><div id="sbslots"><div class="card"><p class="m">⏳ Cargando slots…</p></div></div><div class="card sbmi" id="sb"></div>');
  const vivo = () => vista === 'subbot' && window._sbTok === tok && $('#sb');
  const cargar = async () => { const d = await api('/api/subbot/slots'); if (!vivo()) return null; if (d.error) { $('#sbslots').innerHTML = '<div class="card"><p class="m">' + esc(d.error) + '</p></div>'; return null; } ultimo = d; sbSlots(d); return d; };
  const mia = (d) => {
    const caja = $('#sb'); if (!caja) return;
    if (!d.mio && d.libres <= 0) { caja.innerHTML = '<div class="sbvacio"><div class="e">😕</div><h2>No hay cupos libres</h2><p class="m">Los ' + d.total + ' slots están ocupados. Vuelve más tarde: cuando alguien libere uno, aquí aparece.</p></div>'; return; }
    if (!d.mio) { caja.innerHTML = '<h2>🤖 Crea tu subbot</h2><p class="m">Se conecta a tu número <b>+' + esc(yo.numero) + '</b>. Te damos un código y lo escribes en WhatsApp: tarda menos de un minuto. Hay <b>' + d.libres + '</b> cupo' + (d.libres === 1 ? '' : 's') + ' libre' + (d.libres === 1 ? '' : 's') + '.</p><button class="btn p g" id="crear">Crear mi subbot</button>'; $('#crear').onclick = seguir; return; }
    const e = d.mio.estado;
    caja.innerHTML = '<div class="sbyo"><span class="sbicon">' + (SB_ICO[e] || '🤖') + '</span><div><h2>Tu subbot · slot ' + d.mio.n + '</h2><span class="etq ' + (e === 'conectado' ? 'ok' : (e === 'caido' || e === 'error') ? 'no' : '') + '">' + SB_TXT[e] + '</span></div></div>' +
      (e === 'conectado' ? '<p class="m">Está funcionando. Escribe <b>.menu</b> en el chat de tu subbot para empezar.</p>' : '<p class="m">Tu subbot no está conectado. Pulsa el botón para ver el código de vinculación o reconectarlo.</p><button class="btn p" id="crear">Ver código / reconectar</button>');
    if ($('#crear')) $('#crear').onclick = seguir;
  };
  const seguir = async () => {
    activo = true; const caja = $('#sb'); caja.innerHTML = '<p class="m">⏳ Un momento…</p>';
    const r = await api('/api/subbot', {});
    if (r.error) { activo = false; caja.innerHTML = '<p class="sberr">' + esc(r.error) + '</p><button class="btn" id="otra">Volver</button>'; $('#otra').onclick = () => ultimo && mia(ultimo); return; }
    for (let i = 0; i < 40; i++) {
      const e = await api('/api/subbot/estado?id=' + encodeURIComponent(r.id)); if (!vivo()) return;
      if (e.estado === 'conectado') { activo = false; await cargar(); caja.innerHTML = '<div class="sbyo"><span class="sbicon">🟢</span><div><h2>¡Tu subbot está conectado!</h2></div></div><p class="m">Escribe <b>.menu</b> en el chat de tu subbot para empezar.</p>'; return; }
      if (e.codigo) {
        const c = /^[A-Z0-9]{8}$/i.test(e.codigo) ? e.codigo.slice(0, 4) + '-' + e.codigo.slice(4) : e.codigo;
        caja.innerHTML = '<h3>Tu código de vinculación</h3><div class="codeb">' + esc(c) + '</div><div class="fila"><button class="btn s" id="cp">📋 Copiar</button><span class="etq">' + esc(e.estado || '') + '</span></div>' +
          '<ol class="sbpasos m"><li>Abre <b>WhatsApp</b> en tu teléfono</li><li>Ve a <b>Dispositivos vinculados</b></li><li>Toca <b>Vincular con número de teléfono</b></li><li>Escribe el código de arriba</li></ol><p class="m">Esta pantalla se actualiza sola cuando se conecte.</p>';
        $('#cp').onclick = () => { try { navigator.clipboard.writeText(e.codigo); aviso('Código copiado', 'ok'); } catch (_) { aviso('Cópialo a mano', 'err'); } };
      }
      if (e.estado === 'error') { activo = false; caja.innerHTML = '<p class="sberr">Hubo un error al crear el subbot. Intenta de nuevo.</p><button class="btn" id="otra">Reintentar</button>'; $('#otra').onclick = seguir; return; }
      await esperar(3000); if (!vivo()) return;
    }
    activo = false; caja.innerHTML = '<p class="m">Tardó demasiado.</p><button class="btn" id="otra">Reintentar</button>'; $('#otra').onclick = seguir;
  };
  const d = await cargar(); if (d) mia(d);
  (async function bucle() { await esperar(15000); if (!vivo()) return; const n = await cargar(); if (n && !activo) mia(n); bucle(); })();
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
  <div class="card"><h2>Mas</h2><div class="fila"><button class="btn p" id="revsub">🕵️ Revisar subbots</button><a class="btn" href="/owners">👥 Owners de la pagina</a><button class="btn" data-cmd="web usuarios">Usuarios de la pagina</button></div></div>`);
  document.querySelectorAll('[data-acc]').forEach((b) => { b.onclick = async () => { if (b.dataset.acc === 'eliminar' && !confirm('Eliminar subbot ' + b.dataset.id + '?')) return; await api('/api/admin/' + b.dataset.acc, { id: b.dataset.id }); aviso('Hecho', 'ok'); pintar(); }; });
}

// ---------- revisar subbots (solo owner) ---------- (PARCHE-ACTIVIDAD)
document.addEventListener('click', (e) => { if (e.target.closest('#revsub')) revLista(); });
const revHora = (t) => new Date(t).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
async function revLista() {
  const d = await api('/api/admin/subbot/lista');
  if (d.error) { aviso(d.error, 'err'); return; }
  marco('<h1>Revisar subbots 🕵️</h1><p class="m">Aquí ves solo lo que pasa <b>a través del bot</b>: los comandos que le escriben y lo que responde (texto e imágenes; de videos y audios solo el tipo). Las imágenes son miniaturas de las que pasan por el bot y se borran a los 7 días. No se ven los chats personales de nadie. Elige un subbot.</p>' +
    '<div class="revl">' + (d.subbots.map((s) => '<button class="rsb" data-rid="' + esc(s.id) + '"><b>Slot ' + s.n + ' · +' + esc(s.numero) + '</b><span class="m">' + esc(s.estado) + (s.proceso !== 'online' ? ' · proceso caído' : '') + ' · ' + (s.ultima ? 'actividad ' + hace(s.ultima) : 'sin actividad') + (s.marcas ? ' · 🚩 ' + s.marcas : '') + '</span></button>').join('') || '<p class="m">No hay subbots.</p>') + '</div><button class="btn" id="rvol">← Volver al panel</button>');
  document.querySelectorAll('[data-rid]').forEach((b) => { b.onclick = () => revChat(b.dataset.rid, {}); });
  $('#rvol').onclick = () => pintar();
}
// PARCHE-IMAGENES
const revImg = (id, o) => o.img ? '<img class="rvimg' + (o.imgt === 'sticker' ? ' st' : '') + '" loading="lazy" alt="imagen" src="/api/admin/subbot/media?id=' + encodeURIComponent(id) + '&f=' + encodeURIComponent(o.img) + '">' : '';
document.addEventListener('click', (e) => { const i = e.target.closest('.rvimg'); if (!i) return; const v = document.createElement('div'); v.className = 'visor'; v.innerHTML = '<img alt="" src="' + i.getAttribute('src') + '">'; v.onclick = () => v.remove(); document.body.appendChild(v); });
async function revChat(id, f) {
  f = f || {};
  const url = '/api/admin/subbot/actividad?id=' + encodeURIComponent(id) + '&q=' + encodeURIComponent(f.q || '') + '&chat=' + encodeURIComponent(f.chat || '') + (f.marcados ? '&marcados=1' : '');
  const d = await api(url);
  if (d.error) { aviso(d.error, 'err'); return; }
  const chips = '<button class="sug-b' + (!f.chat ? ' on' : '') + '" data-rc="">Todos</button>' + d.chats.map((c) => '<button class="sug-b' + (f.chat === c.chat ? ' on' : '') + '" data-rc="' + esc(c.chat) + '">' + (c.g ? '👥 Grupo' : '👤 Privado') + (c.quien ? ' · ' + esc(c.quien) : '') + ' <span class="m">(' + c.n + ')</span></button>').join('');
  const msgs = d.mensajes.map((o) => {
    if (o.d === 'in') return '<div class="rv in' + (o.marca ? ' mk' : '') + '"><div class="rvh"><b>' + (o.de === 'dueno' ? 'Dueño del subbot' : esc(o.nombre || '') + ' +' + esc(o.de)) + '</b><span class="m">' + (o.g ? '👥 ' : '') + revHora(o.t) + '</span></div>' + revImg(id, o) + '<div class="rvx">' + esc(o.x) + '</div><div class="rva"><button class="btn s" data-mk="' + o.t + '" data-on="' + (o.marca ? 0 : 1) + '">' + (o.marca ? '🚩 Quitar marca' : '🚩 Marcar') + '</button>' + (o.de !== 'dueno' ? '<button class="btn s r" data-bl="' + esc(o.de) + '" data-nm="' + esc(o.nombre || '') + '">🚫 Bloquear usuario</button>' : '') + '</div></div>';
    return '<div class="rv out' + (o.marca ? ' mk' : '') + '"><div class="rvh"><b>🐼 Bot · ' + esc(o.tipo) + '</b><span class="m">' + revHora(o.t) + '</span></div>' + revImg(id, o) + '<div class="rvx">' + esc(o.x || (o.img ? '' : '(sin texto)')) + '</div><div class="rva"><button class="btn s" data-mk="' + o.t + '" data-on="' + (o.marca ? 0 : 1) + '">' + (o.marca ? '🚩 Quitar marca' : '🚩 Marcar') + '</button></div></div>';
  }).join('') || '<p class="m">No hay mensajes con ese filtro.</p>';
  marco('<h1>Subbot · actividad</h1><div class="fila"><button class="btn" id="rv0">← Subbots</button><button class="btn" id="rvr">↻ Actualizar</button><button class="btn r" id="rve">🗑️ Eliminar este subbot</button></div>' +
    '<div class="fila" style="margin-top:10px"><input id="rq" placeholder="Buscar texto o número…" value="' + esc(f.q || '') + '"><label class="m"><input type="checkbox" id="rm"' + (f.marcados ? ' checked' : '') + ' style="width:auto"> solo 🚩</label></div>' +
    '<div class="sug">' + chips + '</div><p class="m">' + d.total + ' mensaje' + (d.total === 1 ? '' : 's') + ' · mostrando los más recientes</p><div class="revm" id="revm">' + msgs + '</div>');
  const otra = (g) => revChat(id, Object.assign({}, { q: $('#rq').value.trim(), chat: f.chat, marcados: $('#rm').checked }, g || {}));
  $('#rv0').onclick = revLista; $('#rvr').onclick = () => otra();
  $('#rq').onkeydown = (e) => { if (e.key === 'Enter') otra(); }; $('#rm').onchange = () => otra();
  document.querySelectorAll('[data-rc]').forEach((b) => { b.onclick = () => otra({ chat: b.dataset.rc }); });
  document.querySelectorAll('[data-mk]').forEach((b) => { b.onclick = async () => { await api('/api/admin/subbot/marcar', { id, t: +b.dataset.mk, marca: b.dataset.on === '1' }); otra(); }; });
  document.querySelectorAll('[data-bl]').forEach((b) => { b.onclick = async () => { if (!confirm('¿Bloquear a +' + b.dataset.bl + ' en el bot y todos los subbots?')) return; const r = await api('/api/admin/subbot/bloquear', { id, numero: b.dataset.bl, nombre: b.dataset.nm }); aviso(r.ok ? 'Usuario bloqueado' : (r.error || 'No se pudo'), r.ok ? 'ok' : 'err'); }; });
  $('#rve').onclick = async () => { if (!confirm('¿Eliminar este subbot por completo?')) return; await api('/api/admin/eliminar', { id }); aviso('Subbot eliminado', 'ok'); revLista(); };
  const cj = $('#revm'); if (cj) cj.scrollTop = cj.scrollHeight;
}

async function iniciar() {
  await cargarYo(); cmds = null;
  const v = location.hash.slice(1); vista = TABS.some((t) => t[0] === v) ? v : 'inicio';
  pintar();
}
iniciar();

// ---------- chat global (PARCHE-CHATGLOBAL + PARCHE-CHATGLOBAL-BOT) ----------
let gEventSource = null, gMiembros = [], gAdulto = false;
function conmutador(act) {
  return '<div class="seg"><button data-v="chat" class="' + (act === 'chat' ? 'on' : '') + '">💬 Chat</button><button data-v="global" class="' + (act === 'global' ? 'on' : '') + '">🌐 Chat global</button></div>';
}
function gNombreDe(numero) {
  const m = gMiembros.find((x) => x.numero === String(numero));
  return (m && m.nombre) || ('+' + String(numero).slice(-4));
}
function gTexto(t) { // esc + @numero -> @Nombre resaltado
  return esc(t).replace(/@(\d{8,15})/g, (_, n) => '<span class="mn">@' + esc(gNombreDe(n)) + '</span>');
}
function gBurbujaBot(m) {
  const cab = '<div class="remitente">🐼 ALEPANDA' + (m.paraNombre || m.para ? ' · para ' + esc(m.paraNombre || ('+' + String(m.para).slice(-4))) : '') + '</div>';
  const borrar = yo.owner ? '<button class="gdel" data-id="' + esc(m.id) + '" title="Borrar">🗑</button>' : '';
  let cuerpo;
  if (m.nsfw && !gAdulto) cuerpo = '<div class="nsfwoculto">🔞 Contenido +18 oculto. Confirma tu edad en <b>Cuenta</b> para verlo.</div>';
  else {
    const partes = (m.salida || []).map((o) => (o.tipo === 'texto' ? '<div class="gtxt">' + gTexto(o.texto) + '</div>' : mediaHTML(o) + (o.texto && o.tipo !== 'document' ? '<div class="gtxt">' + gTexto(o.texto) + '</div>' : ''))).join('');
    cuerpo = m.nsfw ? '<div class="nsfw" title="Toca para ver">' + partes + '<span class="nsfwtag">🔞 Toca para ver</span></div>' : partes;
  }
  return '<div class="b bot gbot" data-id="' + esc(m.id) + '">' + cab + (cuerpo || '(sin respuesta)') + borrar + '</div>';
}
function gBurbuja(m) {
  if (m.bot) return gBurbujaBot(m);
  const mio = m.numero === yo.numero;
  const nombre = esc(m.nombre || ('+' + String(m.numero).slice(-4)));
  const corona = m.owner ? ' 👑' : '';
  const borrar = (yo.owner && !mio) ? '<button class="gdel" data-id="' + esc(m.id) + '" title="Borrar">🗑</button>' : '';
  return '<div class="b ' + (mio ? 'yo' : 'otro') + '" data-id="' + esc(m.id) + '">' + (mio ? '' : '<div class="remitente">' + nombre + corona + '</div>') + '<div class="gtxt">' + gTexto(m.t) + '</div>' + borrar + '</div>';
}
function gCerrar() { if (gEventSource) { try { gEventSource.close(); } catch (_) { /* ya cerrado */ } gEventSource = null; } }
async function vGlobal() {
  gCerrar();
  if (!yo.numero) { vista = 'inicio'; location.hash = 'inicio'; return vInicio(); }
  marco(conmutador('global') + '<div class="chatbox"><div class="msgs" id="gmsgs"></div><div class="sug" id="gsug"></div>' +
    '<div class="entrada"><input id="gtxt" placeholder="Mensaje para todos, o un comando: .menu  .abrazar @…" autocomplete="off" autocapitalize="off" maxlength="400" enterkeyhint="send"><button class="envia" id="genv" aria-label="Enviar">➤</button></div></div>');
  const cont = $('#gmsgs');
  const vacioHTML = '<div class="vacio"><div class="e">🌐</div><b>Chat global</b><div class="m">Aquí hablan todos los que entraron a la página. También puedes usar el bot: escribe <b>.menu</b>, <b>.balance</b> o un comando con <b>@</b> para etiquetar a alguien. Sé respetuoso 🙂</div></div>';
  const [r, rm, ry] = await Promise.all([api('/api/global/historial'), api('/api/global/miembros'), api('/api/yo')]);
  gMiembros = (rm && rm.miembros) || []; gAdulto = !!(ry && ry.adulto);
  if (!gMiembros.some((x) => x.numero === yo.numero)) gMiembros.push({ numero: yo.numero, nombre: yo.nombre || null });
  const hist = (r && r.mensajes) || [];
  if (r && r.ttl_min) cont.insertAdjacentHTML('beforebegin', '<div class="m" style="text-align:center;padding:6px;font-size:12px;opacity:.7">\u23f3 Los mensajes se borran solos a los ' + r.ttl_min + ' min</div>');
  cont.innerHTML = hist.length ? hist.map(gBurbuja).join('') : vacioHTML;
  cont.scrollTop = cont.scrollHeight;
  cont.onclick = (e) => {
    const z = e.target.closest('[data-zoom]'); if (z) { const v = document.createElement('div'); v.className = 'visor'; v.innerHTML = '<img src="' + esc(z.dataset.zoom) + '" alt="">'; v.onclick = () => v.remove(); document.body.appendChild(v); return; }
    const n = e.target.closest('.nsfw'); if (n) { n.classList.add('ver'); return; }
    const b = e.target.closest('.gdel'); if (!b) return;
    const el = b.closest('[data-id]'); api('/api/global/borrar', { id: b.dataset.id });
    if (el) el.remove();
  };
  gEventSource = new EventSource('/api/global/stream');
  gEventSource.addEventListener('msg', async (e) => {
    const m = JSON.parse(e.data);
    if (!m.bot && m.numero && !gMiembros.some((x) => x.numero === m.numero)) gMiembros.push({ numero: m.numero, nombre: m.nombre || null, en_linea: true });
    const v = cont.querySelector('.vacio'); if (v) v.remove();
    const cerca = cont.scrollHeight - cont.scrollTop - cont.clientHeight < 150;
    cont.insertAdjacentHTML('beforeend', gBurbuja(m));
    if (cerca || m.numero === yo.numero || m.para === yo.numero) cont.scrollTop = cont.scrollHeight;
  });
  gEventSource.addEventListener('borrado', (e) => {
    const { id } = JSON.parse(e.data);
    const el = cont.querySelector('[data-id="' + CSS.escape(id) + '"]'); if (el) el.remove();
    if (!cont.querySelector('[data-id]')) cont.innerHTML = vacioHTML;
  });
  const txt = $('#gtxt'), btn = $('#genv'), sug = $('#gsug');
  const pintarSug = () => { // lista de miembros al escribir @
    const m = /(^|\s)@([^\s@]*)$/.exec(txt.value.slice(0, txt.selectionStart == null ? txt.value.length : txt.selectionStart));
    if (!m) { sug.innerHTML = ''; return; }
    const q = m[2].toLowerCase();
    const l = gMiembros.filter((x) => x.numero !== yo.numero && (!q || String(x.nombre || '').toLowerCase().includes(q) || x.numero.includes(q))).slice(0, 8);
    sug.innerHTML = l.map((x) => '<button data-n="' + esc(x.numero) + '">' + (x.en_linea ? '🟢 ' : '') + esc(x.nombre || ('+' + x.numero.slice(-4))) + '</button>').join('');
  };
  sug.onclick = (e) => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const pos = txt.selectionStart == null ? txt.value.length : txt.selectionStart;
    const antes = txt.value.slice(0, pos).replace(/@[^\s@]*$/, '@' + b.dataset.n + ' ');
    txt.value = antes + txt.value.slice(pos); sug.innerHTML = ''; txt.focus();
    try { txt.setSelectionRange(antes.length, antes.length); } catch (_) { /* sin cursor */ }
  };
  txt.oninput = pintarSug;
  const enviar = async () => {
    const t = txt.value.trim(); if (!t) return;
    txt.value = ''; sug.innerHTML = ''; btn.disabled = true;
    const r2 = await api('/api/global/enviar', { texto: t });
    if (r2.error) aviso(r2.error, 'err');
    btn.disabled = false; txt.focus();
  };
  btn.onclick = enviar; txt.onkeydown = (e) => { if (e.key === 'Enter') enviar(); };
  txt.focus();
}
window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== 'global') gCerrar(); });
