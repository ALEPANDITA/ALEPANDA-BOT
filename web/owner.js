// PARCHE-PANEL-PRO: panel de owner profesional (Resumen, Subbots, Consola por subbot, Revision, Mas). Reemplaza a vOwner de app.js.
(function () {
  'use strict';
  var TABS = [['resumen', '📊', 'Resumen'], ['subbots', '🤖', 'Subbots'], ['consola', '⌨️', 'Consola'], ['revision', '🕵️', 'Revisión'], ['cuentas', '📱', 'Mis cuentas'], ['mas', '⚙️', 'Más']];
  var tab = 'resumen';
  var cons = { id: '', hist: [] };
  var datos = { d: null, s: {} };

  function fmtMin(m) { m = Math.max(0, Math.round(m)); if (m >= 1440) return Math.floor(m / 1440) + ' d ' + Math.floor((m % 1440) / 60) + ' h'; if (m >= 60) return Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; return m + ' min'; }
  function desde(t) { return t ? fmtMin((Date.now() - t) / 60000) : '—'; }
  function mb(b) { return Math.round((b || 0) / 1048576); }
  function clase(s) { if (s.proceso !== 'online') return 'no'; if (s.estado === 'conectado') return 'ok'; if (s.estado === 'error') return 'no'; return 'wa'; }
  function texto(s) { if (s.proceso !== 'online') return 'Proceso caído'; return ({ conectado: 'Conectado', esperando_codigo: 'Esperando código', iniciando: 'Iniciando', reconectando: 'Reconectando', desconectado: 'Desconectado', error: 'Con error' })[s.estado] || s.estado; }
  function etiqueta(s) { return 'Slot ' + (datos.d.subbots.indexOf(s) + 1) + ' · +' + s.numero; }
  function kpi(ico, tono, valor, nombre, extra) { return '<div class="op-kpi"><span class="op-ico ' + tono + '">' + ico + '</span><div class="op-kv">' + valor + '</div><div class="m">' + nombre + '</div>' + (extra || '') + '</div>'; }
  function medidor(p, tono) { p = Math.max(0, Math.min(100, p)); return '<div class="op-bar ' + (tono || (p > 85 ? 'no' : p > 65 ? 'wa' : 'ok')) + '"><i style="width:' + p + '%"></i></div>'; }

  async function vOwner2() {
    var d = await api('/api/admin/resumen');
    if (d.error) {
      marco('<h1>Panel owner</h1><div class="card login"><p class="m">Tu sesion de owner no esta activa en este navegador. Escribe la contrasena del panel:</p><input id="p" type="password" placeholder="Contrasena"><div style="height:10px"></div><button class="btn p" id="go">Entrar</button><div id="e" class="m" style="color:var(--no);margin-top:8px"></div></div>');
      $('#go').onclick = async function () { var r = await api('/api/admin/login', { pass: $('#p').value }); if (r.ok) pintar(); else $('#e').textContent = r.error || 'Incorrecta'; };
      return;
    }
    var s = await api('/api/admin/subbot/sistema');
    datos = { d: d, s: (s && !s.error) ? s : {} };
    dibujar();
  }

  function cabecera() {
    var d = datos.d, on = d.subbots.filter(function (x) { return x.proceso === 'online' && x.estado === 'conectado'; }).length;
    return '<div class="op-head"><div><h1>Panel owner</h1><p class="m">Control de ALEPANDA BOT y sus subbots</p></div><div class="op-live"><i></i>' + on + '/' + d.subbots.length + ' subbots en línea</div></div>' +
      '<nav class="op-nav">' + TABS.map(function (t) { return '<button data-ot="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"><span>' + t[1] + '</span>' + t[2] + '</button>'; }).join('') + '</nav>';
  }

  function secResumen() {
    var d = datos.d, s = datos.s, os = s.os, on = d.subbots.filter(function (x) { return x.proceso === 'online' && x.estado === 'conectado'; }).length;
    var pctSlots = d.slots ? Math.round(d.subbots.length / d.slots * 100) : 0;
    var h = '<div class="op-kpis">' +
      kpi('🤖', 'v', d.subbots.length + '<small>/' + d.slots + '</small>', 'Slots ocupados', medidor(pctSlots)) +
      kpi('🟢', 'g', on, 'Subbots en línea') +
      kpi('🧠', 'b', d.ram + '<small> MB</small>', 'RAM del bot') +
      kpi('⚡', 'o', esc(d.carga), 'Carga del CPU' + (os ? ' · ' + os.cpus + ' núcleos' : '')) +
      kpi('⏱️', 'p', fmtMin(d.uptime), 'Tiempo activo') +
      kpi('⌨️', 'v', d.stats.comandos, 'Comandos desde la web') +
      kpi('⚠️', d.stats.errores ? 'r' : 'g', d.stats.errores, 'Errores') + '</div>';
    if (os) {
      var usado = os.total - os.libre, p = Math.round(usado / os.total * 100);
      h += '<div class="card"><h3>🖥️ Servidor</h3><div class="op-row"><span>Memoria</span><b>' + mb(usado) + ' / ' + mb(os.total) + ' MB (' + p + '%)</b></div>' + medidor(p) +
        '<div class="op-row" style="margin-top:12px"><span>Carga (1 · 5 · 15 min)</span><b>' + os.carga.map(function (x) { return x.toFixed(2); }).join(' · ') + '</b></div>' + medidor(os.carga[0] / os.cpus * 100) +
        '<div class="op-row" style="margin-top:12px"><span>Servidor encendido hace</span><b>' + fmtMin(os.up / 60) + '</b></div></div>';
    }
    if ((s.procesos || []).length) {
      h += '<div class="card"><h3>⚙️ Procesos (pm2)</h3><div class="op-tabla"><table><tr><th>Proceso</th><th>Estado</th><th>CPU</th><th>RAM</th><th>Reinicios</th><th>Activo</th></tr>' +
        s.procesos.map(function (p) { return '<tr><td><b>' + esc(p.name) + '</b></td><td><span class="op-b ' + (p.estado === 'online' ? 'ok' : 'no') + '">' + esc(p.estado || '?') + '</span></td><td>' + (p.cpu || 0) + '%</td><td>' + mb(p.mem) + ' MB</td><td>' + (p.rest || 0) + '</td><td>' + desde(p.up) + '</td></tr>'; }).join('') + '</table></div></div>';
    }
    var top = Object.entries(d.stats.porComando || {}).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    if (top.length) { var mx = top[0][1]; h += '<div class="card"><h3>🔥 Comandos más usados en la web</h3>' + top.map(function (t) { return '<div class="op-row"><span>.' + esc(t[0]) + '</span><b>' + t[1] + '</b></div>' + medidor(t[1] / mx * 100, 'ok'); }).join('') + '</div>'; }
    return h;
  }

  function secSubbots() {
    var d = datos.d, s = datos.s;
    if (!d.subbots.length) return '<div class="card"><p class="m">Todavía no hay subbots.</p></div>';
    return '<div class="op-grid">' + d.subbots.map(function (b, i) {
      var p = (s.porSubbot || {})[b.id];
      return '<div class="op-sb"><div class="op-sbh"><div><b>Slot ' + (i + 1) + '</b><div class="m">+' + esc(b.numero) + '</div></div><span class="op-b ' + clase(b) + '">' + texto(b) + '</span></div>' +
        '<div class="op-meta"><span>🏷️ ' + esc(b.origen || 'addsubbot') + '</span><span>🕒 creado ' + (b.creado ? hace(b.creado) : '—') + '</span>' + (p ? '<span>⚡ ' + (p.cpu || 0) + '% CPU</span><span>🧠 ' + mb(p.mem) + ' MB</span><span>🔁 ' + (p.rest || 0) + ' reinicios</span><span>⏱️ activo ' + desde(p.up) + '</span>' : '') + '</div>' +
        '<div class="op-acc"><button class="btn s p" data-cons="' + esc(b.id) + '">⌨️ Consola</button><button class="btn s" data-rev="' + esc(b.id) + '">🕵️ Revisar</button><button class="btn s" data-acc="reiniciar" data-id="' + esc(b.id) + '">↻ Reiniciar</button><button class="btn s r" data-acc="eliminar" data-id="' + esc(b.id) + '">🗑 Eliminar</button></div></div>';
    }).join('') + '</div>';
  }

  function secConsola() {
    var d = datos.d;
    if (!cons.id) { var primero = d.subbots.find(function (b) { return b.proceso === 'online' && b.estado === 'conectado'; }); if (primero) cons.id = primero.id; }
    var ops = d.subbots.map(function (b, i) { var ok = b.proceso === 'online' && b.estado === 'conectado'; return '<option value="' + esc(b.id) + '"' + (cons.id === b.id ? ' selected' : '') + (ok ? '' : ' disabled') + '>Slot ' + (i + 1) + ' · +' + esc(b.numero) + (ok ? '' : ' (no conectado)') + '</option>'; }).join('');
    return '<div class="card op-cons"><div class="fila"><select id="csub">' + (ops || '<option value="">No hay subbots</option>') + '</select></div>' +
      '<p class="m">Ejecuta un comando <b>dentro del subbot elegido</b>, con su propia sesión y configuración. El resultado se muestra aquí; no se manda nada a ningún chat de WhatsApp. Se ejecuta como owner. Los comandos que corren código o procesos del servidor están bloqueados.</p>' +
      '<div class="op-chips">' + ['menu', 'ping', 'estado'].map(function (c) { return '<button class="sug-b" data-q="' + c + '">.' + c + '</button>'; }).join('') + '</div>' +
      '<div class="op-term" id="cout"></div>' +
      '<div class="op-in"><span>❯</span><input id="ccmd" placeholder="Escribe un comando, ej: menu" autocomplete="off" spellcheck="false"><button class="btn p" id="cbtn">Enviar</button><button class="btn s" id="cclr" title="Limpiar">🧹</button></div></div>';
  }

  function salidaHtml(id, o) {
    var src = o.archivo ? '/api/admin/subbot/pmedia?id=' + encodeURIComponent(id) + '&f=' + encodeURIComponent(o.archivo) : (o.url || '');
    var pie = o.texto ? '<div class="m">' + esc(o.texto) + '</div>' : '';
    if (o.tipo === 'texto') return '<pre class="co">' + esc(o.texto) + '</pre>';
    if (!src) return '<pre class="co">(' + esc(o.tipo) + ' sin vista previa)</pre>';
    if (o.tipo === 'image') return '<img class="rvimg" alt="imagen" src="' + esc(src) + '">' + pie;
    if (o.tipo === 'sticker') return '<img class="rvimg st" alt="sticker" src="' + esc(src) + '">';
    if (o.tipo === 'video') return '<video controls playsinline src="' + esc(src) + '"></video>' + pie;
    if (o.tipo === 'audio') return '<audio controls src="' + esc(src) + '"></audio>';
    return '<a class="btn s" target="_blank" rel="noopener" href="' + esc(src) + '">📎 ' + esc(o.texto || 'Descargar archivo') + '</a>';
  }
  function pintarCons() {
    var c = $('#cout'); if (!c) return;
    c.innerHTML = cons.hist.map(function (e) {
      return '<div class="cn"><div class="cl"><b>❯</b> ' + esc(e.cmd) + ' <span class="m">· ' + esc(e.sub) + ' · ' + e.hora + (e.ms != null ? ' · ' + (e.ms / 1000).toFixed(1) + ' s' : '') + '</span></div>' +
        (e.estado ? '<div class="m">⏳ Ejecutando…</div>' : '') + (e.error ? '<pre class="co err">' + esc(e.error) + '</pre>' : '') + (e.salida || []).map(function (o) { return salidaHtml(e.id, o); }).join('') + '</div>';
    }).join('') || '<div class="m">Aquí aparece el resultado de tus comandos.</div>';
    c.scrollTop = c.scrollHeight;
  }
  async function enviar() {
    var id = $('#csub').value, txt = $('#ccmd').value.trim(); if (!id || !txt) return;
    cons.id = id; $('#ccmd').value = ''; $('#cbtn').disabled = true;
    var b = datos.d.subbots.find(function (x) { return x.id === id; });
    var e = { cmd: txt, id: id, sub: b ? etiqueta(b) : id, hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), estado: 1, salida: null };
    cons.hist.push(e); if (cons.hist.length > 40) cons.hist.shift(); pintarCons();
    var t0 = Date.now(), r = await api('/api/admin/subbot/cmd', { id: id, texto: txt });
    e.ms = Date.now() - t0; e.estado = 0; if (r.error) e.error = r.error; else e.salida = r.salida;
    pintarCons(); var bt = $('#cbtn'); if (bt) { bt.disabled = false; $('#ccmd').focus(); }
  }

  function secMas() {
    return '<div class="op-grid"><a class="op-sb op-link" href="/owners"><b>👥 Owners de la página</b><span class="m">Quién puede abrir este panel</span></a>' +
      '<button class="op-sb op-link" data-cmd="web usuarios"><b>🧾 Usuarios de la página</b><span class="m">Lista de cuentas web</span></button></div>';
  }

  function dibujar() {
    var sec = tab === 'resumen' ? secResumen() : tab === 'subbots' ? secSubbots() : tab === 'consola' ? secConsola() : secMas();
    marco(cabecera() + '<div class="op-sec">' + sec + '</div>');
    document.querySelectorAll('[data-ot]').forEach(function (b) { b.onclick = function () { if (b.dataset.ot === 'revision') { revLista(); return; } if (b.dataset.ot === 'cuentas') { cuentasUI(); return; } tab = b.dataset.ot; vOwner2(); }; });
    document.querySelectorAll('[data-acc]').forEach(function (b) { b.onclick = async function () { if (b.dataset.acc === 'eliminar' && !confirm('¿Eliminar este subbot por completo?')) return; await api('/api/admin/' + b.dataset.acc, { id: b.dataset.id }); aviso('Hecho', 'ok'); vOwner2(); }; });
    document.querySelectorAll('[data-cons]').forEach(function (b) { b.onclick = function () { cons.id = b.dataset.cons; tab = 'consola'; dibujar(); }; });
    document.querySelectorAll('[data-rev]').forEach(function (b) { b.onclick = function () { revChat(b.dataset.rev, {}); }; });
    if (tab === 'consola') {
      pintarCons();
      var inp = $('#ccmd'); if (inp) { inp.onkeydown = function (e) { if (e.key === 'Enter') enviar(); }; inp.focus(); }
      var bt = $('#cbtn'); if (bt) bt.onclick = enviar;
      var cl = $('#cclr'); if (cl) cl.onclick = function () { cons.hist = []; pintarCons(); };
      var sel = $('#csub'); if (sel) sel.onchange = function () { cons.id = sel.value; };
      document.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { $('#ccmd').value = b.dataset.q; enviar(); }; });
    }
  }

  vOwner = vOwner2; // reemplaza la version anterior de app.js
})();
