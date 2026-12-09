/* CASINO WEB (ALEPANDA): ruleta y dados animados. Mismas reglas y mismo saldo que en WhatsApp; el resultado lo decide el servidor. */
(function () {
  'use strict';
  var fmt = function (n) { return '$' + Number(n).toLocaleString('es-MX'); };
  var saldo = null, minimo = 10, hist = [], animFrame = 0;
  var ROJOS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  var ORDEN = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  var PINTA = { rojo: '#c0392b', negro: '#1c1c1c', verde: '#1e8449' };
  var colorDe = function (n) { return n === 0 ? 'verde' : ROJOS.indexOf(n) >= 0 ? 'rojo' : 'negro'; };
  var easeQuart = function (t) { return 1 - Math.pow(1 - t, 4); }, easeCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var chips = [10, 50, 100, 500, 1000];
  var monto = 100;
  var q$ = function (s) { return document.querySelector(s); };

  function parar() { if (animFrame) cancelAnimationFrame(animFrame); animFrame = 0; }
  function pintarSaldo(n, animar) {
    var el = q$('#czs'); if (!el) return;
    if (!animar || saldo === null) { el.textContent = fmt(n); saldo = n; return; }
    var a = saldo, b = n, t0 = performance.now();
    var paso = function (t) { var k = Math.min(1, (t - t0) / 900); el.textContent = fmt(Math.round(lerp(a, b, easeCubic(k)))); if (k < 1 && q$('#czs')) requestAnimationFrame(paso); else saldo = b; };
    requestAnimationFrame(paso);
  }
  async function cargarSaldo() { var r = await api('/api/casino/saldo'); if (r && !r.error) { saldo = r.saldo; minimo = r.minimo || 10; } return r; }
  function cabecera(titulo, atras) {
    return '<div class="cz-top">' + (atras ? '<button class="cz-back" data-cz="lobby">‹ Casino</button>' : '') + '<h1>' + titulo + '</h1><div class="cz-saldo"><small>Saldo</small><b id="czs">' + (saldo === null ? '…' : fmt(saldo)) + '</b></div></div>';
  }
  function filaFichas() {
    return '<div class="cz-apuesta"><div class="cz-fichas">' + chips.map(function (c) { return '<button class="cz-ficha' + (monto === c ? ' on' : '') + '" data-ficha="' + c + '">' + c + '</button>'; }).join('') +
      '<button class="cz-ficha todo' + (monto === 'todo' ? ' on' : '') + '" data-ficha="todo">TODO</button></div>' +
      '<label class="cz-monto">Monto <input id="czm" type="number" inputmode="numeric" min="' + minimo + '" value="' + (monto === 'todo' ? (saldo || 0) : monto) + '"></label></div>';
  }
  function montoActual() { var v = parseInt((q$('#czm') || {}).value, 10); return isNaN(v) ? 0 : v; }
  function enlazarFichas(onCambio) {
    var f = q$('.cz-fichas'); if (!f) return;
    f.onclick = function (e) {
      var b = e.target.closest('[data-ficha]'); if (!b) return;
      monto = b.dataset.ficha === 'todo' ? 'todo' : +b.dataset.ficha;
      q$('#czm').value = monto === 'todo' ? (saldo || 0) : monto;
      f.querySelectorAll('.cz-ficha').forEach(function (x) { x.classList.toggle('on', x === b); });
      if (onCambio) onCambio();
    };
    q$('#czm').oninput = function () { monto = montoActual(); f.querySelectorAll('.cz-ficha').forEach(function (x) { x.classList.remove('on'); }); if (onCambio) onCambio(); };
  }
  function confeti(host) {
    var cols = ['#f5d76e', '#ff6b81', '#69f0ae', '#74b9ff', '#fff'], h = '';
    for (var i = 0; i < 28; i++) h += '<i style="left:' + (Math.random() * 100) + '%;background:' + cols[i % 5] + ';animation-delay:' + (Math.random() * 0.4) + 's;--dx:' + ((Math.random() - 0.5) * 120) + 'px"></i>';
    var d = document.createElement('div'); d.className = 'cz-conf'; d.innerHTML = h; host.appendChild(d); setTimeout(function () { d.remove(); }, 2400);
  }
  function banner(r, texto) {
    var el = q$('#czr'); if (!el) return;
    el.className = 'cz-res ' + (r.gano ? 'gano' : 'pierde');
    el.innerHTML = '<div class="cz-res-t">' + texto + '</div><div class="cz-res-m">' + (r.gano ? '¡Ganaste ' + fmt(r.cambio) + '!' : 'Perdiste ' + fmt(r.apuesta)) + '</div>';
    if (r.gano) confeti(el.parentNode);
  }

  /* ---------- LOBBY ---------- */
  async function lobby() {
    parar();
    await cargarSaldo();
    marco('<div class="cz">' + cabecera('🎰 Casino', false) +
      '<p class="cz-sub">Juega con el mismo saldo de tu bot. Los resultados son 100% reales: el servidor decide, la página los anima.</p>' +
      '<div class="cz-juegos">' +
      '<button class="cz-juego ruleta" data-cz="ruleta"><span class="e">🎡</span><b>Ruleta</b><span class="m">Rojo/negro, par/impar o número · hasta 35 a 1</span></button>' +
      '<button class="cz-juego dados" data-cz="dados"><span class="e">🎲</span><b>Dados</b><span class="m">Alto, bajo o siete · hasta 4 a 1</span></button>' +
      extraTiles() + '<div class="cz-juego pronto"><span class="e">🃏</span><b>Más juegos</b><span class="m">Muy pronto…</span></div></div>' +
      '<p class="cz-sub chico">Apuesta mínima ' + fmt(minimo) + '. Juega con responsabilidad: es dinero del bot, no dinero real.</p></div>');
    enlazar();
  }
  function enlazar() {
    var c = q$('.cz'); if (!c) return;
    c.onclick = function (e) {
      var b = e.target.closest('[data-cz]'); if (!b) return;
      var d = b.dataset.cz; if (d === 'lobby') lobby(); else if (d === 'ruleta') ruleta(); else if (d === 'dados') dados(); else if (window.CZ.extra[d]) window.CZ.extra[d]();
    };
  }

  /* ---------- RULETA ---------- */
  var apRul = { tipo: 'color', valor: 'rojo' };
  async function ruleta() {
    parar(); await cargarSaldo();
    var nums = '<button class="cz-n verde" data-t="numero" data-v="0">0</button>';
    for (var n = 1; n <= 36; n++) nums += '<button class="cz-n ' + colorDe(n) + '" data-t="numero" data-v="' + n + '">' + n + '</button>';
    marco('<div class="cz">' + cabecera('🎡 Ruleta', true) +
      '<div class="cz-mesa"><div class="cz-hist" id="czh"></div>' +
      '<div class="cz-rueda"><canvas id="czc"></canvas><div class="cz-res" id="czr"></div></div>' +
      '<div class="cz-ext">' +
      '<button class="cz-o rojo" data-t="color" data-v="rojo">🔴 Rojo<small>1 a 1</small></button><button class="cz-o negro" data-t="color" data-v="negro">⚫ Negro<small>1 a 1</small></button>' +
      '<button class="cz-o" data-t="paridad" data-v="par">Par<small>1 a 1</small></button><button class="cz-o" data-t="paridad" data-v="impar">Impar<small>1 a 1</small></button></div>' +
      '<details class="cz-num"><summary>O elige un número <small>(paga 35 a 1)</small></summary><div class="cz-tab">' + nums + '</div></details>' +
      filaFichas() +
      '<div class="cz-eleg" id="cze"></div><button class="cz-girar" id="czg">GIRAR</button></div></div>');
    enlazar(); enlazarFichas(); pintarHist(); eligeRul();
    var cvs = q$('#czc'), dpr = Math.min(2, window.devicePixelRatio || 1), W = 360;
    cvs.width = W * dpr; cvs.height = W * dpr; cvs.style.width = '100%'; cvs.style.maxWidth = W + 'px';
    var ctx = cvs.getContext('2d'); ctx.scale(dpr, dpr);
    var st = { rot: 0, ang: -Math.PI / 2, rad: 0, girando: false };
    var cx = W / 2, cy = W / 2, R = W / 2 - 8, paso = 2 * Math.PI / 37;
    function dibujar() {
      ctx.clearRect(0, 0, W, W);
      var m = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); m.addColorStop(0, '#5d3a1a'); m.addColorStop(1, '#2b1708');
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = m; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#d4af37'; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.97, 0, 7); ctx.arc(cx, cy, R * 0.82, 0, 7, true); ctx.fillStyle = '#3b2412'; ctx.fill();
      var r1 = R * 0.52, r2 = R * 0.82;
      for (var k = 0; k < 37; k++) {
        var nn = ORDEN[k], a = st.rot + k * paso;
        ctx.beginPath(); ctx.arc(cx, cy, r2, a - paso / 2, a + paso / 2); ctx.arc(cx, cy, r1, a + paso / 2, a - paso / 2, true); ctx.closePath();
        ctx.fillStyle = PINTA[colorDe(nn)]; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#d4af37'; ctx.stroke();
        ctx.save(); ctx.translate(cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72); ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(nn), 0, 0); ctx.restore();
      }
      var c = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.5); c.addColorStop(0, '#f7e08a'); c.addColorStop(1, '#a8801f');
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = '#6b4e10'; ctx.lineWidth = 3;
      for (var j = 0; j < 4; j++) { var b = st.rot * 1.5 + j * Math.PI / 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(b) * R * 0.46, cy + Math.sin(b) * R * 0.46); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 7); ctx.fillStyle = '#fff3b0'; ctx.fill();
      if (st.rad) {
        var bx = cx + Math.cos(st.ang) * st.rad, by = cy + Math.sin(st.ang) * st.rad;
        ctx.beginPath(); ctx.arc(bx + 2, by + 3, 6, 0, 7); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fill();
        var g = ctx.createRadialGradient(bx - 2, by - 2, 1, bx, by, 7); g.addColorStop(0, '#fff'); g.addColorStop(1, '#bfc5cc');
        ctx.beginPath(); ctx.arc(bx, by, 6, 0, 7); ctx.fillStyle = g; ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(cx - 10, cy - R - 4); ctx.lineTo(cx + 10, cy - R - 4); ctx.lineTo(cx, cy - R + 14); ctx.closePath(); ctx.fillStyle = '#ff4757'; ctx.fill();
    }
    var ultimo = performance.now();
    function idle(t) { if (!q$('#czc')) return; if (!st.girando) { st.rot += (t - ultimo) * 0.0004; dibujar(); animFrame = requestAnimationFrame(idle); } ultimo = t; }
    animFrame = requestAnimationFrame(idle);

    q$('.cz-mesa').addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      apRul = { tipo: b.dataset.t, valor: b.dataset.t === 'numero' ? +b.dataset.v : b.dataset.v }; eligeRul();
    });
    q$('#czg').onclick = async function () {
      if (st.girando) return;
      var m = monto === 'todo' ? saldo : montoActual();
      if (!m || m < minimo) return aviso('La apuesta mínima es ' + fmt(minimo), 'err');
      var btn = q$('#czg'); btn.disabled = true; var el = q$('#czr'); el.className = 'cz-res'; el.innerHTML = '';
      var r = await api('/api/casino/ruleta', { monto: m, tipo: apRul.tipo, valor: apRul.valor });
      if (!r || r.error) { btn.disabled = false; return aviso((r && r.error) || 'No se pudo jugar', 'err'); }
      st.girando = true; parar();
      var idx = ORDEN.indexOf(r.numero), rotFinal = -Math.PI / 2 - idx * paso, r0 = st.rot;
      var mm = Math.ceil((r0 + 4 * Math.PI - rotFinal) / (2 * Math.PI)), fin = rotFinal + 2 * Math.PI * mm, t0 = performance.now(), DUR = 5600;
      var saldoAntes = saldo; pintarSaldo(saldoAntes - r.apuesta, true);
      (function paso1(now) {
        if (!q$('#czc')) return;
        var t = Math.min(1, (now - t0) / DUR);
        st.rot = r0 + (fin - r0) * easeQuart(t);
        if (t < 0.85) st.ang = -Math.PI / 2 + 5 * 2 * Math.PI * (1 - easeCubic(t / 0.85)); else st.ang = st.rot + idx * paso;
        var caida = Math.min(1, Math.max(0, (t - 0.6) / 0.3));
        st.rad = lerp(R * 0.9, R * 0.67, easeCubic(caida)) + Math.sin(caida * Math.PI * 4) * (1 - caida) * 6;
        dibujar();
        if (t < 1) animFrame = requestAnimationFrame(paso1);
        else {
          st.girando = false; hist.unshift(r.numero); hist = hist.slice(0, 12); pintarHist();
          banner(r, '<span class="cz-bola ' + r.color + '">' + r.numero + '</span> ' + r.color.toUpperCase());
          saldo = saldoAntes - r.apuesta; pintarSaldo(r.saldo, true); btn.disabled = false; ultimo = performance.now(); animFrame = requestAnimationFrame(idle);
        }
      })(t0);
    };
  }
  function eligeRul() {
    document.querySelectorAll('.cz-mesa [data-t]').forEach(function (b) {
      var on = b.dataset.t === apRul.tipo && String(b.dataset.v) === String(apRul.valor); b.classList.toggle('sel', on);
    });
    var e = q$('#cze'); if (e) e.innerHTML = 'Apuestas a: <b>' + (apRul.tipo === 'numero' ? 'número ' + apRul.valor + ' (35 a 1)' : apRul.valor.toUpperCase() + ' (1 a 1)') + '</b>';
  }
  function pintarHist() { var h = q$('#czh'); if (h) h.innerHTML = hist.length ? hist.map(function (n) { return '<span class="cz-bola ' + colorDe(n) + '">' + n + '</span>'; }).join('') : '<span class="cz-vacio">Aún no hay tiradas</span>'; }

  /* ---------- DADOS ---------- */
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var CARA = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 2: 'rotateX(90deg)', 5: 'rotateX(-90deg)' };
  var VER = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] }; // [rotX, rotY] para que la cara n quede al frente
  function cubo(id) {
    var h = '';
    for (var n = 1; n <= 6; n++) { var p = ''; for (var i = 0; i < 9; i++) p += '<i class="' + (PIPS[n].indexOf(i) >= 0 ? 'p' : '') + '"></i>'; h += '<div class="cz-cara" style="transform:' + CARA[n] + ' translateZ(var(--h))">' + p + '</div>'; }
    return '<div class="cz-esc"><div class="cz-salto" id="s' + id + '"><div class="cz-cubo" id="' + id + '">' + h + '</div></div><div class="cz-sombra" id="o' + id + '"></div></div>';
  }
  var apDad = 'alto';
  async function dados() {
    parar(); await cargarSaldo();
    marco('<div class="cz">' + cabecera('🎲 Dados', true) +
      '<div class="cz-mesa"><div class="cz-dados">' + cubo('d1') + cubo('d2') + '<div class="cz-res" id="czr"></div></div>' +
      '<div class="cz-ext tres">' +
      '<button class="cz-o" data-d="alto">Alto<small>8-12 · 1 a 1</small></button><button class="cz-o" data-d="bajo">Bajo<small>2-6 · 1 a 1</small></button><button class="cz-o" data-d="siete">Siete<small>suma 7 · 4 a 1</small></button></div>' +
      filaFichas() + '<div class="cz-eleg" id="cze"></div><button class="cz-girar" id="czg">LANZAR</button></div></div>');
    enlazar(); enlazarFichas();
    var pon = function () { document.querySelectorAll('[data-d]').forEach(function (b) { b.classList.toggle('sel', b.dataset.d === apDad); }); q$('#cze').innerHTML = 'Apuestas a: <b>' + apDad.toUpperCase() + '</b>'; };
    pon(); q$('.cz-mesa').addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (b) { apDad = b.dataset.d; pon(); } });
    var fijar = function (id, n) { var c = q$('#' + id); c.style.transition = 'none'; c.style.transform = 'rotateX(' + VER[n][0] + 'deg) rotateY(' + VER[n][1] + 'deg)'; };
    fijar('d1', 5); fijar('d2', 3);
    var ocupado = false;
    q$('#czg').onclick = async function () {
      if (ocupado) return;
      var m = monto === 'todo' ? saldo : montoActual();
      if (!m || m < minimo) return aviso('La apuesta mínima es ' + fmt(minimo), 'err');
      var btn = q$('#czg'); btn.disabled = true; ocupado = true; var el = q$('#czr'); el.className = 'cz-res'; el.innerHTML = '';
      var r = await api('/api/casino/dados', { monto: m, eleccion: apDad });
      if (!r || r.error) { btn.disabled = false; ocupado = false; return aviso((r && r.error) || 'No se pudo jugar', 'err'); }
      var saldoAntes = saldo; pintarSaldo(saldoAntes - r.apuesta, true);
      [['d1', r.d1, 1], ['d2', r.d2, -1]].forEach(function (x, k) {
        var c = q$('#' + x[0]), s = q$('#s' + x[0]), o = q$('#o' + x[0]), v = VER[x[1]];
        c.style.transition = 'none'; c.style.transform = 'rotateX(' + (Math.random() * 360) + 'deg) rotateY(' + (Math.random() * 360) + 'deg) rotateZ(' + (Math.random() * 90) + 'deg)';
        s.classList.remove('salta'); o.classList.remove('salta'); void c.offsetWidth;
        s.style.animationDelay = (k * 0.12) + 's'; o.style.animationDelay = (k * 0.12) + 's'; s.classList.add('salta'); o.classList.add('salta');
        c.style.transition = 'transform 2.1s cubic-bezier(.15,.7,.2,1) ' + (k * 0.12) + 's';
        c.style.transform = 'rotateX(' + (v[0] + 360 * (3 + k) * x[2]) + 'deg) rotateY(' + (v[1] + 360 * (4 - k) * x[2]) + 'deg) rotateZ(0deg)';
      });
      setTimeout(function () {
        if (!q$('#czr')) return;
        banner(r, '<b>' + r.d1 + '</b> + <b>' + r.d2 + '</b> = <b>' + r.suma + '</b>');
        saldo = saldoAntes - r.apuesta; pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
      }, 2500);
    };
  }

  function extraTiles() { return window.CZ.extraInfo.map(function (g) { return '<button class="cz-juego ' + g.id + '" data-cz="' + g.id + '"><span class="e">' + g.emoji + '</span><b>' + g.nombre + '</b><span class="m">' + g.desc + '</span></button>'; }).join(''); }
  window.CZ = { fmt: fmt, q$: q$, cabecera: cabecera, filaFichas: filaFichas, enlazarFichas: enlazarFichas, montoActual: montoActual, banner: banner, confeti: confeti, parar: parar, pintarSaldo: pintarSaldo, cargarSaldo: cargarSaldo, enlazar: enlazar, lobby: lobby, colorDe: colorDe, lerp: lerp, easeCubic: easeCubic,
    marco: function (h) { return marco(h); }, api: function (u, b) { return api(u, b); }, extra: {}, extraInfo: [],
    get saldo() { return saldo; }, set saldo(v) { saldo = v; }, get monto() { return monto; }, get minimo() { return minimo; },
    registrar: function (g, f) { this.extraInfo.push(g); this.extra[g.id] = f; if (q$('.cz-juegos')) lobby(); } };
  (function () { try { var s = document.createElement('script'); s.src = '/api/casino/extra.js'; document.head.appendChild(s); var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/api/casino/extra.css'; document.head.appendChild(l); } catch (_) { /* sin extras */ } })();
  window.vCasino = lobby;
})();
