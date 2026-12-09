/* CASINO WEB - lote 2: tragamonedas, moneda, crash y blackjack */
(function () {
  'use strict';
  var C = window.CZ; if (!C) return;
  var q$ = C.q$, fmt = C.fmt;
  function monto() { return C.monto === 'todo' ? C.saldo : C.montoActual(); }
  function validar(min) { var m = monto(); if (!m || m < min) { aviso('La apuesta mínima es ' + fmt(min), 'err'); return 0; } return m; }
  function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- TRAGAMONEDAS ---------- */
  var EMO = ['🍒', '🍋', '🍇', '💎', '⭐', '🔔'], CELDA = 96;
  C.registrar({ id: 'tragamonedas', emoji: '🎰', nombre: 'Tragamonedas', desc: 'Par paga 2 a 1 · triple paga 5 a 1' }, async function () {
    C.parar(); await C.cargarSaldo();
    var reels = ''; for (var k = 0; k < 3; k++) reels += '<div class="cz-reel"><div class="cz-tira" id="rl' + k + '"><div class="cz-cel">' + EMO[(k * 2 + 1) % 6] + '</div></div></div>';
    C.marco('<div class="cz">' + C.cabecera('🎰 Tragamonedas', true) +
      '<div class="cz-mesa cz-slot"><div class="cz-luces"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cz-reels">' + reels + '<div class="cz-linea"></div></div>' +
      '<div class="cz-res" id="czr"></div>' +
      '<p class="cz-eleg">Par <b>x2</b> · Triple <b>x5</b></p>' + C.filaFichas() + '<button class="cz-girar" id="czg">JALAR 🎰</button></div></div>');
    C.enlazar(); C.enlazarFichas();
    var ocupado = false;
    q$('#czg').onclick = async function () {
      if (ocupado) return; var m = validar(1); if (!m) return;
      var btn = q$('#czg'); btn.disabled = true; ocupado = true; q$('#czr').className = 'cz-res'; q$('.cz-slot').classList.remove('premio');
      var r = await api('/api/casino/tragamonedas', { monto: m });
      if (!r || r.error) { btn.disabled = false; ocupado = false; return aviso((r && r.error) || 'No se pudo jugar', 'err'); }
      var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true); q$('.cz-slot').classList.add('girando');
      for (var k = 0; k < 3; k++) {
        var t = q$('#rl' + k), actual = t.lastChild.textContent, h = '<div class="cz-cel">' + actual + '</div>', n = 16 + k * 9;
        for (var i = 0; i < n; i++) h += '<div class="cz-cel">' + EMO[Math.floor(Math.random() * 6)] + '</div>';
        h += '<div class="cz-cel">' + EMO[r.reels[k]] + '</div>';
        t.style.transition = 'none'; t.style.transform = 'translateY(0)'; t.innerHTML = h; void t.offsetWidth;
        t.style.transition = 'transform ' + (2.0 + k * 0.7) + 's cubic-bezier(.12,.75,.2,1)'; t.style.transform = 'translateY(' + (-(n + 1) * CELDA) + 'px)';
      }
      await pausa(3600);
      if (!q$('#czr')) return;
      q$('.cz-slot').classList.remove('girando'); if (r.gano) q$('.cz-slot').classList.add('premio');
      C.banner(r, r.tipo === 'triple' ? '🎉 ¡TRIPLE!' : r.tipo === 'par' ? '✨ ¡Par!' : 'Sin premio');
      C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
    };
  });

  /* ---------- MONEDA ---------- */
  var eleM = 'cara';
  C.registrar({ id: 'moneda', emoji: '🪙', nombre: 'Moneda', desc: 'Cara o cruz · paga 1 a 1 (3% cae de canto)' }, async function () {
    C.parar(); await C.cargarSaldo();
    C.marco('<div class="cz">' + C.cabecera('🪙 Moneda', true) +
      '<div class="cz-mesa"><div class="cz-escena"><div class="cz-salto-m" id="cms"><div class="cz-moneda" id="cm"><div class="cz-mc cara">👑<small>CARA</small></div><div class="cz-mc cruz">🦅<small>CRUZ</small></div></div></div><div class="cz-sombra-m" id="cmo"></div></div><div class="cz-res" id="czr"></div>' +
      '<div class="cz-ext"><button class="cz-o" data-m="cara">👑 Cara<small>1 a 1</small></button><button class="cz-o" data-m="cruz">🦅 Cruz<small>1 a 1</small></button></div>' +
      C.filaFichas() + '<div class="cz-eleg" id="cze"></div><button class="cz-girar" id="czg">LANZAR</button></div></div>');
    C.enlazar(); C.enlazarFichas();
    var pon = function () { document.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('sel', b.dataset.m === eleM); }); q$('#cze').innerHTML = 'Apuestas a: <b>' + eleM.toUpperCase() + '</b>'; };
    pon(); q$('.cz-mesa').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) { eleM = b.dataset.m; pon(); } });
    var giro = 0, ocupado = false, coin = q$('#cm'); coin.style.transform = 'rotateX(0deg)';
    q$('#czg').onclick = async function () {
      if (ocupado) return; var m = validar(10); if (!m) return;
      var btn = q$('#czg'); btn.disabled = true; ocupado = true; q$('#czr').className = 'cz-res';
      var r = await api('/api/casino/moneda', { monto: m, eleccion: eleM });
      if (!r || r.error) { btn.disabled = false; ocupado = false; return aviso((r && r.error) || 'No se pudo jugar', 'err'); }
      var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true);
      var base = r.salio === 'cara' ? 0 : r.salio === 'cruz' ? 180 : 90; // canto: queda parada de lado
      giro = Math.ceil(giro / 360) * 360 + 360 * 6 + base;
      coin.style.transition = 'none'; void coin.offsetWidth;
      var s = q$('#cms'), o = q$('#cmo'); s.classList.remove('salta'); o.classList.remove('salta'); void s.offsetWidth; s.classList.add('salta'); o.classList.add('salta');
      coin.style.transition = 'transform 2.4s cubic-bezier(.2,.7,.25,1)'; coin.style.transform = 'rotateX(' + giro + 'deg)';
      await pausa(2700);
      if (!q$('#czr')) return;
      C.banner(r, r.salio === 'canto' ? '😱 ¡Cayó de CANTO! La casa gana' : (r.salio === 'cara' ? '👑 Salió CARA' : '🦅 Salió CRUZ'));
      C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
    };
  });

  /* ---------- CRASH ---------- */
  var objC = 2;
  C.registrar({ id: 'crash', emoji: '🚀', nombre: 'Crash', desc: 'Elige un multiplicador: si el cohete llega antes de romperse, ganas' }, async function () {
    C.parar(); await C.cargarSaldo();
    C.marco('<div class="cz">' + C.cabecera('🚀 Crash', true) +
      '<div class="cz-mesa"><div class="cz-crash"><canvas id="ccv"></canvas><div class="cz-mult" id="cmu">1.00x</div></div><div class="cz-res" id="czr"></div>' +
      '<div class="cz-apuesta"><div class="cz-fichas" id="cobj">' + [1.5, 2, 3, 5, 10].map(function (x) { return '<button class="cz-ficha obj" data-obj="' + x + '">' + x + 'x</button>'; }).join('') + '</div>' +
      '<label class="cz-monto">Objetivo <input id="cob" type="number" step="0.1" min="1.1" max="50" value="' + objC + '"></label></div>' +
      C.filaFichas() + '<button class="cz-girar" id="czg">LANZAR 🚀</button></div></div>');
    C.enlazar(); C.enlazarFichas();
    var marcar = function () { document.querySelectorAll('[data-obj]').forEach(function (b) { b.classList.toggle('on', +b.dataset.obj === objC); }); };
    marcar(); q$('#cobj').onclick = function (e) { var b = e.target.closest('[data-obj]'); if (!b) return; objC = +b.dataset.obj; q$('#cob').value = objC; marcar(); };
    q$('#cob').oninput = function () { objC = parseFloat(q$('#cob').value) || 0; marcar(); };
    var cv = q$('#ccv'), W = 360, H = 230, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px'; var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    var X0 = 36, X1 = W - 16, Y0 = 20, Y1 = H - 26;
    function pinta(m, crash, obj, t, roto, tope) {
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#020617'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var yMax = Math.log(Math.max(2, m * 1.25));
      var aY = function (x) { return Y1 - (Y1 - Y0) * (Math.log(Math.max(x, 1)) / yMax); };
      ctx.font = '10px sans-serif'; ctx.textAlign = 'left'; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
      [1, 1.5, 2, 3, 5, 10, 20, 50].forEach(function (v) { if (Math.log(v) > yMax) return; var y = aY(v); ctx.beginPath(); ctx.moveTo(X0, y); ctx.lineTo(X1, y); ctx.stroke(); ctx.fillText(v + 'x', 4, y + 3); });
      if (Math.log(obj) <= yMax) { var yo = aY(obj), ok = m >= obj; ctx.setLineDash([6, 4]); ctx.strokeStyle = ok ? '#69f0ae' : '#fbbf24'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X0, yo); ctx.lineTo(X1, yo); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = ok ? '#69f0ae' : '#fbbf24'; ctx.fillText('objetivo ' + obj + 'x', X1 - 70, yo - 4); }
      var ln = Math.log(Math.max(crash, 1.0001)), pasos = 60, ux = X0, uy = Y1; ctx.beginPath(); ctx.moveTo(X0, Y1);
      for (var k = 0; k <= pasos; k++) { var tt = (t * k) / pasos, mm = Math.exp(ln * tt), x = X0 + (X1 - X0) * 0.88 * (tt / Math.max(t, 0.25)), y = aY(mm); ctx.lineTo(x, y); ux = x; uy = y; }
      ctx.strokeStyle = roto ? '#ff5252' : '#38bdf8'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(roto ? '💥' : '🚀', ux, uy - 6);
    }
    pinta(1, 1.5, 2, 0.01, false);
    var ocupado = false;
    q$('#czg').onclick = async function () {
      if (ocupado) return; var m = validar(10); if (!m) return;
      if (!(objC >= 1.1 && objC <= 50)) return aviso('El multiplicador va de 1.1x a 50x', 'err');
      var btn = q$('#czg'); btn.disabled = true; ocupado = true; q$('#czr').className = 'cz-res'; q$('#cmu').className = 'cz-mult';
      var r = await api('/api/casino/crash', { monto: m, objetivo: objC });
      if (!r || r.error) { btn.disabled = false; ocupado = false; return aviso((r && r.error) || 'No se pudo jugar', 'err'); }
      var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true);
      var ln = Math.log(Math.max(r.crash, 1.0001)), DUR = 2600 + ln * 1100, t0 = performance.now(), mu = q$('#cmu'), cobrado = false;
      (function f(now) {
        if (!q$('#ccv')) return;
        var t = Math.min(1, (now - t0) / DUR), m2 = Math.exp(ln * t);
        mu.textContent = m2.toFixed(2) + 'x'; if (m2 >= r.objetivo && !cobrado) { cobrado = true; mu.classList.add('ok'); }
        pinta(m2, r.crash, r.objetivo, t, false);
        if (t < 1) requestAnimationFrame(f);
        else {
          pinta(r.crash, r.crash, r.objetivo, 1, true); mu.textContent = r.crash.toFixed(2) + 'x'; mu.classList.add(r.gano ? 'ok' : 'rojo');
          C.banner(r, '💥 Se rompió en ' + r.crash.toFixed(2) + 'x · tu objetivo ' + r.objetivo.toFixed(2) + 'x');
          C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
        }
      })(t0);
    };
  });

  /* ---------- BLACKJACK ---------- */
  var RANGOS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], PALOS = ['♠', '♥', '♦', '♣'];
  function carta(c, i) {
    if (!c) return '<div class="cz-carta dorso" style="--i:' + i + '"></div>';
    var rojo = c.p === 1 || c.p === 2;
    return '<div class="cz-carta' + (rojo ? ' roja' : '') + '" style="--i:' + i + '"><span class="n">' + RANGOS[c.r] + '<br>' + PALOS[c.p] + '</span><span class="c">' + PALOS[c.p] + '</span><span class="n b">' + RANGOS[c.r] + '<br>' + PALOS[c.p] + '</span></div>';
  }
  function totalBJ(m) { var t = 0, as = 0; m.forEach(function (c) { if (!c) return; t += c.r === 0 ? 11 : c.r >= 10 ? 10 : c.r + 1; if (c.r === 0) as++; }); while (t > 21 && as > 0) { t -= 10; as--; } return t; }
  C.registrar({ id: 'blackjack', emoji: '🃏', nombre: 'Blackjack', desc: 'Llega a 21 sin pasarte · blackjack paga 3 a 2' }, async function () {
    C.parar(); await C.cargarSaldo();
    C.marco('<div class="cz">' + C.cabecera('🃏 Blackjack', true) +
      '<div class="cz-mesa"><div class="cz-bj"><div class="cz-mano"><div class="cz-et">🏦 Casa <b id="tc"></b></div><div class="cz-cartas" id="mc"></div></div>' +
      '<div class="cz-mano"><div class="cz-et">🧑 Tú <b id="tj"></b></div><div class="cz-cartas" id="mj"></div></div></div><div class="cz-res" id="czr"></div>' +
      '<div id="bjc"></div></div></div>');
    C.enlazar();
    var pedido = false;
    function controlesApuesta() {
      q$('#bjc').innerHTML = C.filaFichas() + '<button class="cz-girar" id="czg">REPARTIR</button>'; C.enlazarFichas();
      q$('#czg').onclick = function () { if (pedido) return; var m = validar(10); if (m) accion('iniciar', { monto: m }); };
    }
    function controlesJuego() {
      q$('#bjc').innerHTML = '<div class="cz-bjbtn"><button class="cz-girar pedir" id="bp">PEDIR</button><button class="cz-girar plantar" id="bs">PLANTARSE</button></div><p class="cz-eleg">Apuesta en juego: <b id="bap"></b></p>';
      q$('#bp').onclick = function () { accion('pedir'); }; q$('#bs').onclick = function () { accion('plantar'); };
    }
    var mostradas = { j: 0, c: 0 };
    function pintar(s, anim) {
      var mj = q$('#mj'), mc = q$('#mc'); if (!mj) return;
      if (!anim) { mj.innerHTML = ''; mc.innerHTML = ''; mostradas = { j: 0, c: 0 }; }
      for (var i = mostradas.j; i < s.jugador.length; i++) mj.insertAdjacentHTML('beforeend', carta(s.jugador[i], i)); mostradas.j = s.jugador.length;
      q$('#tj').textContent = '· ' + s.totalJugador;
      if (s.jugando) { if (!mostradas.c) { mc.innerHTML = carta(s.casa[0], 0) + carta(null, 1); mostradas.c = 2; } q$('#tc').textContent = ''; }
    }
    async function revelar(s) { // la casa descubre su carta y va pidiendo
      var mc = q$('#mc'); mc.innerHTML = ''; mostradas.c = 0;
      for (var i = 0; i < s.casa.length; i++) { if (!q$('#mc')) return; mc.insertAdjacentHTML('beforeend', carta(s.casa[i], i)); q$('#tc').textContent = '· ' + totalBJ(s.casa.slice(0, i + 1)); await pausa(i < 2 ? 450 : 800); }
      mostradas.c = s.casa.length;
    }
    async function accion(que, cuerpo) {
      if (pedido) return; pedido = true;
      var s = await api('/api/casino/blackjack/' + que, cuerpo || {}); pedido = false;
      if (!s || s.error) return aviso((s && s.error) || 'No se pudo', 'err');
      if (s.sinPartida) { q$('#czr').className = 'cz-res'; controlesApuesta(); return; }
      if (que === 'iniciar' && !s.retomada) { q$('#czr').className = 'cz-res'; mostradas = { j: 0, c: 0 }; q$('#mj').innerHTML = ''; q$('#mc').innerHTML = ''; var antes0 = C.saldo; C.pintarSaldo(antes0 - (s.apuesta || 0), true); if (s.jugando) { C.saldo = antes0 - s.apuesta; } }
      pintar(s, que !== 'iniciar' || !!s.retomada ? true : false);
      if (s.jugando) { controlesJuego(); q$('#bap').textContent = fmt(s.apuesta); return; }
      q$('#bjc').innerHTML = '';
      await revelar(s); if (!q$('#czr')) return;
      var antesS = C.saldo; var rr = { gano: s.gano, cambio: s.neto, apuesta: s.apuesta };
      C.banner(s.empate ? { gano: false, apuesta: 0 } : rr, (s.previo ? s.previo + ' · ' : '') + s.veredicto + (s.empate ? ' · sin ganancia ni pérdida' : ''));
      if (s.empate) { var el = q$('#czr'); el.className = 'cz-res gano'; el.querySelector('.cz-res-m').textContent = 'Empate'; }
      C.saldo = antesS; C.pintarSaldo(s.saldo, true);
      var b = document.createElement('button'); b.className = 'cz-girar'; b.id = 'czg'; b.textContent = 'OTRA MANO'; b.onclick = function () { q$('#czr').className = 'cz-res'; q$('#mj').innerHTML = ''; q$('#mc').innerHTML = ''; q$('#tj').textContent = ''; q$('#tc').textContent = ''; mostradas = { j: 0, c: 0 }; controlesApuesta(); };
      q$('#bjc').appendChild(b);
    }
    pedido = true; var e = await api('/api/casino/blackjack/estado'); pedido = false;
    if (e && !e.error && !e.sinPartida) {
      if (e.jugando) { pintar(e, false); controlesJuego(); q$('#bap').textContent = fmt(e.apuesta); aviso('Retomaste tu partida en curso', 'ok'); }
      else { pintar(e, false); await revelar(e); C.saldo = e.saldo; C.pintarSaldo(e.saldo); controlesApuesta(); aviso(e.veredicto, e.gano ? 'ok' : 'err'); }
    } else controlesApuesta();
  });
})();
