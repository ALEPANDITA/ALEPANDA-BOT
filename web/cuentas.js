// PARCHE-CUENTAS: "Mis cuentas": tus numeros conectados, con una pantalla tipo WhatsApp Web (chats, mensajes, fotos, audios, enviar).
(function () {
  'use strict';
  var S = { cuentas: [], id: null, chat: null, chatInfo: null, msgs: [], nombres: {}, hayMas: false, q: '', cita: null, adj: null, grab: null, sig: '', lista: '', tk: 0, filtro: 'todos' };
  var URLB = '/api/cuentas/';
  var q = function (s) { return document.querySelector(s); };
  var u = function (ruta, extra) { return URLB + ruta + '?cuenta=' + encodeURIComponent(S.id) + (extra || ''); };
  function hora(t) { return new Date(t * 1000).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); }
  function dia(t) { var d = new Date(t * 1000), h = new Date(), ay = new Date(Date.now() - 864e5); if (d.toDateString() === h.toDateString()) return 'Hoy'; if (d.toDateString() === ay.toDateString()) return 'Ayer'; return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function corto(t) { if (!t) return ''; var d = new Date(t * 1000), h = new Date(); if (d.toDateString() === h.toDateString()) return hora(t); if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return 'Ayer'; return d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' }); }
  function enlaces(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, function (m) { return '<a href="' + m + '" target="_blank" rel="noopener noreferrer">' + m + '</a>'; }); }
  var COL = ['#e57373', '#f06292', '#ba68c8', '#7986cb', '#4fc3f7', '#4db6ac', '#81c784', '#ffb74d', '#a1887f', '#90a4ae'];
  function colorDe(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return COL[h % COL.length]; }
  function avatar(nombre, foto, id) { var ini = (nombre || '?').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '?'; return '<span class="wa-av" style="background:' + colorDe(id || nombre || '') + '">' + (foto ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(foto) + '">' : esc(ini)) + '</span>'; }

  // ================= administrador de cuentas =================
  async function cuentasUI() {
    S.tk++;
    var d = await api(URLB + 'lista');
    if (d.error) { marco('<h1>Mis cuentas</h1><div class="card"><p class="m">' + esc(d.error) + '</p></div>'); return; }
    S.cuentas = d.cuentas;
    marco('<h1>Mis cuentas 📱</h1><p class="m">Conecta <b>tus propios números</b> para verlos y usarlos desde aquí como en WhatsApp Web: chats, fotos, audios y enviar mensajes. Funciona aunque no tengas el teléfono a la mano. Solo tú (super owner) puedes entrar a esta sección.</p>' +
      '<div class="op-grid">' + (d.cuentas.map(function (c) {
        var ok = c.estado === 'conectado', tono = ok ? 'ok' : (c.estado === 'error' || c.estado === 'cerrada' || c.estado === 'caida') ? 'no' : 'wa';
        var et = { conectado: 'Conectada', esperando_codigo: 'Esperando código', iniciando: 'Iniciando', reconectando: 'Reconectando', error: 'Con error', cerrada: 'Sesión cerrada', caida: 'Proceso caído' }[c.estado] || c.estado;
        return '<div class="op-sb"><div class="op-sbh"><div><b>' + esc(c.alias || ('+' + c.numero)) + '</b><div class="m">+' + esc(c.numero) + (c.nombre ? ' · ' + esc(c.nombre) : '') + '</div></div><span class="op-b ' + tono + '">' + et + '</span></div>' +
          (c.error ? '<div class="m" style="color:var(--no)">' + esc(c.error) + '</div>' : '') +
          '<div class="op-acc">' + (ok ? '<button class="btn s p" data-ab="' + esc(c.id) + '">💬 Abrir WhatsApp</button>' : '<button class="btn s p" data-cod="' + esc(c.id) + '">🔑 Ver código / vincular</button>') +
          '<button class="btn s" data-re="' + esc(c.id) + '">↻ Reintentar</button><button class="btn s r" data-del="' + esc(c.id) + '">🗑 Quitar</button></div></div>';
      }).join('') || '<div class="card"><p class="m">Todavía no conectas ningún número.</p></div>') + '</div>' +
      '<div class="card"><h3>➕ Conectar un número mío</h3><p class="m">Escribe el número con código de país (México: 52 + tu número). Te daremos tu <b>código exclusivo</b> para vincularlo en WhatsApp → Dispositivos vinculados → Vincular con número de teléfono.</p>' +
      '<div class="fila"><input id="cn" type="tel" inputmode="numeric" placeholder="Ej: 5217712345678"><input id="ca" placeholder="Nombre (opcional): Mi cel, Trabajo…" maxlength="30"><button class="btn p" id="cgo">Conectar</button></div><div id="cerr" class="m" style="color:var(--no);margin-top:8px"></div></div>' +
      '<div id="ccod"></div><p class="m">🔒 Tus chats se guardan solo en tu servidor. Solo conecta números que sean tuyos.</p>');
    document.querySelectorAll('[data-ab]').forEach(function (b) { b.onclick = function () { abrir(b.dataset.ab); }; });
    document.querySelectorAll('[data-cod]').forEach(function (b) { b.onclick = function () { seguirCodigo(b.dataset.cod); }; });
    document.querySelectorAll('[data-re]').forEach(function (b) { b.onclick = async function () { await api(URLB + 'reintentar?cuenta=' + encodeURIComponent(b.dataset.re), {}); aviso('Reiniciando la cuenta…', 'ok'); setTimeout(cuentasUI, 2500); }; });
    document.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = async function () { if (!confirm('¿Quitar esta cuenta del servidor? Se borran sus chats guardados aquí (no los de tu teléfono) y tendrás que vincularla otra vez.')) return; var r = await api(URLB + 'eliminar?cuenta=' + encodeURIComponent(b.dataset.del), {}); aviso(r.error || 'Cuenta quitada', r.error ? 'err' : 'ok'); cuentasUI(); }; });
    q('#cgo').onclick = async function () {
      q('#cerr').textContent = ''; q('#cgo').disabled = true;
      var r = await api(URLB + 'crear', { numero: q('#cn').value, alias: q('#ca').value });
      q('#cgo').disabled = false; if (r.error) { q('#cerr').textContent = r.error; return; }
      seguirCodigo(r.id);
    };
  }
  async function seguirCodigo(id) {
    var caja = q('#ccod'); if (!caja) return; var mio = ++S.tk;
    caja.innerHTML = '<div class="card"><p class="m">⏳ Pidiendo tu código a WhatsApp…</p></div>';
    for (var i = 0; i < 90; i++) {
      var e = await api(URLB + 'estado?cuenta=' + encodeURIComponent(id)); if (S.tk !== mio || !q('#ccod')) return;
      if (e.estado === 'conectado') { caja.innerHTML = '<div class="card"><h2>🟢 ¡Cuenta conectada!</h2><p class="m">+' + esc(e.numero) + ' ya está vinculada. En unos segundos aparecen tus chats.</p><button class="btn p" id="cab">💬 Abrir WhatsApp</button></div>'; q('#cab').onclick = function () { abrir(id); }; return; }
      if (e.codigo) {
        caja.innerHTML = '<div class="card"><h3>Tu código exclusivo</h3><div class="codeb">' + esc(e.codigo.length === 8 ? e.codigo.slice(0, 4) + '-' + e.codigo.slice(4) : e.codigo) + '</div><div class="fila"><button class="btn s" id="ccp">📋 Copiar</button><span class="etq">Esperando que lo escribas…</span></div>' +
          '<ol class="sbpasos m"><li>En el teléfono de ese número abre <b>WhatsApp</b></li><li>Ve a <b>Dispositivos vinculados</b></li><li>Toca <b>Vincular con número de teléfono</b></li><li>Escribe el código de arriba</li></ol><p class="m">Esta pantalla se actualiza sola. El código dura unos 5 minutos; si venció, usa “Reintentar”.</p></div>';
        q('#ccp').onclick = function () { try { navigator.clipboard.writeText(e.codigo); aviso('Código copiado', 'ok'); } catch (_) { aviso('Cópialo a mano', 'err'); } };
      }
      if (e.estado === 'error' || e.estado === 'cerrada') { caja.innerHTML = '<div class="card"><p style="color:var(--no)">' + esc(e.error || 'No se pudo vincular.') + '</p></div>'; return; }
      await esperar(2500);
    }
  }

  // ================= WhatsApp =================
  function abrir(id) {
    S.id = id; S.chat = null; S.msgs = []; S.cita = null; S.adj = null; S.q = ''; S.sig = ''; S.lista = ''; S.filtro = 'todos'; S.tk++;
    var c = S.cuentas.find(function (x) { return x.id === id; }) || {};
    marco('<div class="wa" id="wa"><aside class="wa-l"><div class="wa-lh"><button class="wa-ib" id="wa-atras" title="Mis cuentas">←</button>' + avatar(c.alias || c.numero || '?', '', id) + '<select id="wa-acc">' + S.cuentas.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === id ? ' selected' : '') + '>' + esc(x.alias || ('+' + x.numero)) + '</option>'; }).join('') + '</select><span id="wa-est" class="wa-est"></span></div>' +
      '<div class="wa-bq"><span class="wa-lupa">🔍</span><input id="wa-q" placeholder="Buscar un chat o iniciar uno nuevo" autocomplete="off"></div><div class="wa-pills" id="wa-pills"><button data-f="todos" class="on">Todos</button><button data-f="nl">No leídos</button><button data-f="g">Grupos</button></div><div class="wa-chats" id="wa-chats"><div class="m" style="padding:16px">Cargando chats…</div></div></aside>' +
      '<section class="wa-c" id="wa-c">' + vacio() + '</section></div>');
    q('#wa-atras').onclick = cuentasUI;
    q('#wa-acc').onchange = function () { abrir(this.value); };
    q('#wa-q').oninput = function () { S.q = this.value; cargarChats(true); };
    document.querySelectorAll('#wa-pills [data-f]').forEach(function (b) { b.onclick = function () { S.filtro = b.dataset.f; document.querySelectorAll('#wa-pills [data-f]').forEach(function (x) { x.classList.toggle('on', x === b); }); cargarChats(true); }; });
    cargarChats(true); bucle(S.tk);
  }
  function vacio() { return '<div class="wa-vacio"><div class="e">💬</div><h2>WhatsApp en tu servidor</h2><p class="m">Elige un chat de la izquierda para leer y responder.<br>También puedes escribir comandos del bot en cualquier chat.</p><p class="m wa-cif">🔒 Tus chats se guardan solo en tu servidor</p></div>'; }
  async function bucle(tk) {
    var n = 0;
    while (S.tk === tk && q('#wa')) {
      await esperar(2500); if (S.tk !== tk || !q('#wa')) return; n++;
      if (S.chat) cargarMsgs(false);
      if (n % 2 === 0) cargarChats(false);
    }
  }
  async function cargarChats(forzar) {
    var d = await api(u('chats', '&q=' + encodeURIComponent(S.q))); var caja = q('#wa-chats'); if (!caja) return;
    var est = q('#wa-est'); var c = S.cuentas.find(function (x) { return x.id === S.id; });
    if (d.error) { caja.innerHTML = '<div class="m" style="padding:16px">' + esc(d.error) + '</div>'; if (est) est.textContent = '🔴'; return; }
    if (est) est.textContent = '🟢';
    var lista = d.chats.filter(function (c) { return S.filtro === 'nl' ? c.unread > 0 : S.filtro === 'g' ? c.g : true; });
    var sig = S.filtro + JSON.stringify(lista.map(function (c) { return [c.id, c.ts, c.unread, c.name, c.prev, c.foto]; }));
    if (!forzar && sig === S.lista) return; S.lista = sig;
    caja.innerHTML = lista.map(function (c) {
      return '<button class="wa-ch' + (c.id === S.chat ? ' on' : '') + '" data-cid="' + esc(c.id) + '">' + avatar(c.name, c.foto, c.id) + '<span class="wa-cm"><span class="wa-cn"><b>' + esc(c.name) + '</b><span class="m">' + corto(c.ts) + '</span></span><span class="wa-cp"><span class="m">' + (c.prevMe ? '✓ ' : '') + esc(c.prev || '') + '</span>' + (c.unread ? '<i class="wa-ub">' + c.unread + '</i>' : '') + '</span></span></button>';
    }).join('') || '<div class="m" style="padding:16px">' + (S.q || S.filtro !== 'todos' ? 'Sin resultados.' : 'Todavía no hay chats. Si acabas de vincular, espera unos segundos mientras WhatsApp manda tu historial.') + '</div>';
    caja.querySelectorAll('[data-cid]').forEach(function (b) { b.onclick = function () { abrirChat(b.dataset.cid); }; });
  }
  function abrirChat(id) {
    S.chat = id; S.msgs = []; S.cita = null; S.adj = null; S.sig = ''; S.hayMas = false;
    var w = q('#wa'); if (w) w.classList.add('ch');
    q('#wa-c').innerHTML = '<header class="wa-ch-h"><button class="wa-ib wa-vol" id="wa-vol">←</button><span id="wa-hd"></span><span style="flex:1"></span><button class="wa-ib" id="wa-leer" title="Marcar como leído en WhatsApp (el otro verá los ✓✓ azules)">✓✓</button></header>' +
      '<div class="wa-msgs" id="wa-m"><div class="m" style="padding:16px">Cargando…</div></div><div id="wa-aviso"></div>' +
      '<footer class="wa-comp"><button class="wa-ib" id="wa-adj" title="Adjuntar">📎</button><input type="file" id="wa-file" hidden><textarea id="wa-t" rows="1" placeholder="Mensaje o comando"></textarea><button class="wa-ib" id="wa-mic" title="Nota de voz">🎤</button><button class="wa-ib wa-env" id="wa-env" title="Enviar">➤</button></footer>';
    q('#wa-vol').onclick = function () { S.chat = null; q('#wa').classList.remove('ch'); q('#wa-c').innerHTML = vacio(); cargarChats(true); };
    q('#wa-leer').onclick = async function () { var r = await api(u('leido'), { chat: S.chat }); aviso(r.error || 'Marcado como leído', r.error ? 'err' : 'ok'); cargarChats(true); };
    q('#wa-env').onclick = enviar;
    q('#wa-t').onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } };
    q('#wa-t').oninput = function () { this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 140) + 'px'; botonEnvio(); };
    q('#wa-adj').onclick = function () { q('#wa-file').click(); };
    q('#wa-file').onchange = function () { var f = this.files[0]; this.value = ''; if (!f) return; if (f.size > 40 * 1048576) { aviso('Máximo 40 MB', 'err'); return; } S.adj = f; pintarAviso(); };
    q('#wa-mic').onclick = grabar;
    botonEnvio(); cargarMsgs(true); cargarChats(true);
  }
  // como WhatsApp: con texto o adjunto sale ➤ ; vacio sale 🎤
  function botonEnvio() { var t = q('#wa-t'); if (!t) return; var hay = !!(t.value.trim() || S.adj); var e = q('#wa-env'), m = q('#wa-mic'); if (e) e.style.display = hay ? '' : 'none'; if (m) m.style.display = hay ? 'none' : ''; }
  function pintarAviso() {
    var a = q('#wa-aviso'); if (!a) return;
    a.innerHTML = (S.cita ? '<div class="wa-av2"><span>↩️ ' + esc(S.cita.texto || S.cita.tipo) + '</span><button class="btn s" id="wa-xc">✕</button></div>' : '') + (S.adj ? '<div class="wa-av2"><span>📎 ' + esc(S.adj.name) + ' · ' + Math.round(S.adj.size / 1024) + ' KB <span class="m">(el texto de abajo será el pie)</span></span><button class="btn s" id="wa-xa">✕</button></div>' : '');
    botonEnvio(); var xc = q('#wa-xc'); if (xc) xc.onclick = function () { S.cita = null; pintarAviso(); };
    var xa = q('#wa-xa'); if (xa) xa.onclick = function () { S.adj = null; pintarAviso(); };
  }
  function mediaUrl(m) { return u('media', '&chat=' + encodeURIComponent(m.chat) + '&mid=' + encodeURIComponent(m.id)); }
  function cuerpo(m) {
    if (m.borrado) return '<i class="m">🚫 Mensaje eliminado</i>';
    if (m.verUnaVez) return '<i class="m">📸 Mensaje de “ver una vez”: ábrelo en tu teléfono</i>' + (m.texto ? '<div>' + enlaces(m.texto) + '</div>' : '');
    var t = m.texto ? '<div class="wa-tx">' + enlaces(m.texto) + '</div>' : '', mu = m.media ? mediaUrl(m) : '';
    var fondo = m.thumb ? ' style="background-image:url(data:image/jpeg;base64,' + m.thumb + ')"' : '';
    if (m.tipo === 'imagen') return (m.media ? '<img class="wa-img" loading="lazy" alt="foto"' + fondo + ' data-big="' + esc(mu) + '" src="' + esc(mu) + '">' : '<i class="m">📷 Foto no disponible</i>') + t;
    if (m.tipo === 'sticker') return m.media ? '<img class="wa-st" loading="lazy" alt="sticker" src="' + esc(mu) + '">' : '<i class="m">Sticker</i>';
    if (m.tipo === 'video' || m.tipo === 'gif') return (m.media ? '<div class="wa-vid"' + fondo + ' data-vid="' + esc(mu) + '"><span>▶</span><small>' + (m.dur ? Math.floor(m.dur / 60) + ':' + ('0' + (m.dur % 60)).slice(-2) : 'Video') + '</small></div>' : '<i class="m">🎥 Video no disponible</i>') + t;
    if (m.tipo === 'nota' || m.tipo === 'audio') return (m.media ? '<div class="wa-au">' + (m.tipo === 'nota' ? '🎤' : '🎵') + '<audio controls preload="none" src="' + esc(mu) + '"></audio></div>' : '<i class="m">🎤 Audio no disponible</i>');
    if (m.tipo === 'documento') return (m.media ? '<a class="wa-doc" href="' + esc(mu) + '" target="_blank" rel="noopener">📄 ' + esc(m.nombreArchivo) + '</a>' : '<i class="m">📄 ' + esc(m.nombreArchivo) + '</i>') + t;
    if (m.tipo === 'ubicacion') return '<a class="wa-doc" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps?q=' + encodeURIComponent(m.lat + ',' + m.lng) + '">📍 Ubicación' + (m.texto ? ': ' + esc(m.texto) : '') + '</a>';
    if (m.tipo === 'contacto') return '<span>👤 Contacto: ' + esc(m.texto) + '</span>';
    if (m.tipo === 'encuesta') return '<span>📊 ' + esc(m.texto) + '</span>';
    return t || '<i class="m">(mensaje no compatible)</i>';
  }
  function tick(m) { if (!m.me) return ''; var e = m.est || 0; return '<span class="wa-tk' + (e >= 4 ? ' az' : '') + '">' + (e >= 3 ? '✓✓' : '✓') + '</span>'; }
  function pintarMsgs(bajar) {
    var caja = q('#wa-m'); if (!caja) return; var antes = caja.scrollHeight - caja.scrollTop, estaAbajo = antes - caja.clientHeight < 80, ult = '', g = S.chatInfo && S.chatInfo.g;
    caja.innerHTML = (S.hayMas ? '<button class="btn s wa-mas" id="wa-mas">⬆️ Cargar anteriores</button>' : '') + S.msgs.map(function (m) {
      var d = dia(m.ts), sep = d !== ult ? '<div class="wa-dia"><span>' + d + '</span></div>' : ''; ult = d;
      var quien = (g && !m.me) ? '<div class="wa-q" style="color:' + colorDe(m.de) + '">' + esc(S.nombres[m.de] || m.nombre || m.de) + '</div>' : '';
      var cita = m.cita ? '<div class="wa-cita"><b>' + esc(m.cita.de ? (S.nombres[m.cita.de] || '') : '') + '</b>' + esc(m.cita.texto) + '</div>' : '';
      var rx = m.rx && Object.keys(m.rx).length ? '<div class="wa-rx">' + Object.keys(m.rx).map(function (k) { return m.rx[k]; }).join(' ') + '</div>' : '';
      return sep + '<div class="wa-b ' + (m.me ? 'me' : 'el') + '" data-mid="' + esc(m.id) + '">' + quien + cita + cuerpo(m) + '<span class="wa-meta">' + (m.editado ? 'editado · ' : '') + hora(m.ts) + ' ' + tick(m) + '</span><button class="wa-resp" data-resp="' + esc(m.id) + '" title="Responder">↩️</button>' + rx + '</div>';
    }).join('') || '<div class="m" style="padding:16px">Sin mensajes guardados todavía.</div>';
    if (bajar || estaAbajo) caja.scrollTop = caja.scrollHeight; else caja.scrollTop = caja.scrollHeight - antes;
    var mas = q('#wa-mas'); if (mas) mas.onclick = masAntes;
    caja.querySelectorAll('[data-resp]').forEach(function (b) { b.onclick = function () { var m = S.msgs.find(function (x) { return x.id === b.dataset.resp; }); if (m) { S.cita = { id: m.id, texto: (m.texto || m.tipo).slice(0, 80), tipo: m.tipo }; pintarAviso(); q('#wa-t').focus(); } }; });
    caja.querySelectorAll('[data-big]').forEach(function (i) { i.onclick = function () { var v = document.createElement('div'); v.className = 'visor'; v.innerHTML = '<img alt="" src="' + esc(i.dataset.big) + '">'; v.onclick = function () { v.remove(); }; document.body.appendChild(v); }; });
    caja.querySelectorAll('[data-vid]').forEach(function (d) { d.onclick = function () { var v = document.createElement('video'); v.controls = true; v.autoplay = true; v.playsInline = true; v.className = 'wa-vp'; v.src = d.dataset.vid; d.replaceWith(v); }; });
  }
  async function cargarMsgs(bajar) {
    var chat = S.chat; if (!chat) return;
    var d = await api(u('msgs', '&chat=' + encodeURIComponent(chat) + '&n=80')); if (S.chat !== chat) return;
    if (d.error) { var c = q('#wa-m'); if (c) c.innerHTML = '<div class="m" style="padding:16px">' + esc(d.error) + '</div>'; return; }
    S.chatInfo = d.chat; S.nombres = d.nombres || {};
    var hd = q('#wa-hd'); if (hd) hd.innerHTML = avatar(d.chat.name, d.chat.foto, d.chat.id) + '<span class="wa-hn"><b>' + esc(d.chat.name) + '</b><small>' + (d.chat.g ? 'grupo' : (/@s\.whatsapp\.net$/.test(d.chat.id) ? '+' + esc(d.chat.id.split('@')[0]) : '')) + '</small></span>';
    var sig = JSON.stringify(d.mensajes.map(function (m) { return [m.id, m.est, m.editado, m.borrado, m.rx]; }));
    if (!bajar && sig === S.sig) return; var primera = !S.sig; S.sig = sig;
    var viejos = S.msgs.filter(function (m) { return d.mensajes.length && m.ts < d.mensajes[0].ts; });
    S.msgs = viejos.concat(d.mensajes); S.hayMas = d.hayMas; pintarMsgs(bajar || primera);
  }
  async function masAntes() {
    if (!S.msgs.length) return; var antes = S.msgs[0].ts, d = await api(u('msgs', '&chat=' + encodeURIComponent(S.chat) + '&n=80&antes=' + antes));
    if (d.error) return; S.msgs = d.mensajes.concat(S.msgs); S.hayMas = d.hayMas; Object.assign(S.nombres, d.nombres || {});
    var caja = q('#wa-m'), h = caja.scrollHeight; pintarMsgs(false); caja.scrollTop = caja.scrollHeight - h;
  }
  function aB64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(blob); }); }
  async function enviar() {
    var t = q('#wa-t'), texto = t.value.trim(); if (!S.chat || (!texto && !S.adj)) return;
    var bt = q('#wa-env'); bt.disabled = true; var r;
    if (S.adj) {
      var f = S.adj, tipo = /^image\//.test(f.type) ? 'image' : /^video\//.test(f.type) ? 'video' : /^audio\//.test(f.type) ? 'audio' : 'document';
      r = await api(u('enviar-media'), { chat: S.chat, tipo: tipo, datos: await aB64(f), mime: f.type, nombre: f.name, pie: texto, cita: S.cita && S.cita.id });
    } else r = await api(u('enviar'), { chat: S.chat, texto: texto, cita: S.cita && S.cita.id });
    bt.disabled = false; if (r.error) { aviso(r.error, 'err'); return; }
    t.value = ''; t.style.height = 'auto'; S.cita = null; S.adj = null; pintarAviso(); botonEnvio(); await cargarMsgs(true); cargarChats(true);
  }
  async function grabar() {
    var b = q('#wa-mic');
    if (S.grab) { S.grab.stop(); return; }
    if (!(navigator.mediaDevices && window.MediaRecorder)) { aviso('Tu navegador no permite grabar audio', 'err'); return; }
    try {
      var flujo = await navigator.mediaDevices.getUserMedia({ audio: true }), partes = [], rec = new MediaRecorder(flujo), cancel = false;
      rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
      rec.onstop = async function () {
        flujo.getTracks().forEach(function (t) { t.stop(); }); S.grab = null; var m = q('#wa-mic'); if (m) { m.textContent = '🎤'; m.classList.remove('rec'); }
        if (cancel || !partes.length || !S.chat) return;
        var blob = new Blob(partes, { type: rec.mimeType || 'audio/webm' });
        aviso('Enviando nota de voz…', 'ok'); var r = await api(u('enviar-media'), { chat: S.chat, tipo: 'audio', ptt: true, datos: await aB64(blob), mime: blob.type, cita: S.cita && S.cita.id });
        if (r.error) aviso(r.error, 'err'); else { S.cita = null; pintarAviso(); cargarMsgs(true); cargarChats(true); }
      };
      S.grab = { stop: function () { rec.stop(); } }; rec.start(); b.textContent = '⏹'; b.classList.add('rec'); aviso('Grabando… toca ⏹ para enviar', 'ok');
    } catch (e) { aviso('No pude usar el micrófono: ' + (e.message || e), 'err'); }
  }

  window.cuentasUI = cuentasUI;
})();
