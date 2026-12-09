/* CASINO WEB - lote 4: raspadito, cofre y plinko */
(function () {
  'use strict';
  var C = window.CZ; if (!C) return;
  var q$ = C.q$, fmt = C.fmt;
  function monto() { return C.monto === 'todo' ? C.saldo : C.montoActual(); }
  function validar() { var m = monto(); if (!m || m < 10) { aviso('La apuesta mínima es ' + fmt(10), 'err'); return 0; } return m; }
  function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // resultado con pagos parciales: lo que importa es el neto (cambio)
  function resultado(r, texto, detalle) {
    var el = q$('#czr'); if (!el) return; var gano = r.cambio > 0;
    el.className = 'cz-res ' + (gano ? 'gano' : 'pierde');
    el.innerHTML = '<div class="cz-res-t">' + texto + '</div><div class="cz-res-m">' + (detalle || (gano ? '¡Ganaste ' + fmt(r.cambio) + '!' : r.cambio === 0 ? 'Recuperas tu apuesta' : 'Perdiste ' + fmt(-r.cambio))) + '</div>';
    if (gano) C.confeti(el.parentNode);
  }
  async function comprar(ruta, extra) {
    var m = validar(); if (!m) return null;
    var r = await api('/api/casino/' + ruta, Object.assign({ monto: m }, extra || {}));
    if (!r || r.error) { aviso((r && r.error) || 'No se pudo jugar', 'err'); return null; }
    return r;
  }

  /* ---------- RASPADITO ---------- */
  C.registrar({ id: 'raspadito', emoji: '🎟️', nombre: 'Raspadito', desc: '3 símbolos iguales · 🍒 x1.5 · ⭐ x3 · 🍀 x6 · 💎 x25' }, async function () {
    C.parar(); await C.cargarSaldo();
    var celdas = ''; for (var i = 0; i < 9; i++) celdas += '<button class="rs-c" data-i="' + i + '"><span class="rs-s"></span><span class="rs-f">🪙</span></button>';
    C.marco('<div class="cz">' + C.cabecera('🎟️ Raspadito', true) +
      '<div class="cz-mesa rs-mesa"><div class="rs-boleto"><div class="rs-tit">★ BOLETO DE LA SUERTE ★</div><div class="rs-grid" id="rsg">' + celdas + '</div><div class="rs-pie" id="rsp">Compra un boleto y rasca las casillas</div></div>' +
      '<div class="cz-res" id="czr"></div><p class="cz-eleg">Encuentra <b>3 iguales</b> · 🍋 nunca paga</p>' + C.filaFichas() +
      '<div class="rs-botones"><button class="cz-girar" id="czg">COMPRAR BOLETO 🎟️</button><button class="rs-todo" id="rst" disabled>Raspar todo</button></div></div></div>');
    C.enlazar(); C.enlazarFichas();
    var ocupado = false, st = null;
    var revelar = function (i) {
      if (!st) return; var c = document.querySelectorAll('.rs-c')[i]; if (!c || c.classList.contains('abierta')) return;
      c.classList.add('abierta'); c.querySelector('.rs-s').textContent = st.r.tablero[i]; st.n++;
      if (st.r.simbolo && st.r.tablero[i] === st.r.simbolo) c.classList.add('tres');
      if (st.n === 9) final();
    };
    var final = function () {
      var r = st.r, antes = st.antes; q$('#rst').disabled = true;
      document.querySelectorAll('.rs-c').forEach(function (c, i) { if (r.simbolo && r.tablero[i] === r.simbolo) c.classList.add('tres'); });
      q$('#rsp').textContent = r.simbolo ? '¡TRES ' + r.simbolo + '!' : 'Sin premio';
      resultado(r, r.simbolo ? '✨ ¡TRES ' + r.simbolo + '! (x' + r.retorno + ')' : 'Sin premio');
      C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); st = null; ocupado = false; q$('#czg').disabled = false;
    };
    q$('#czg').onclick = async function () {
      if (ocupado) return; var r = await comprar('raspadito'); if (!r) return; ocupado = true;
      q$('#czg').disabled = true; q$('#czr').className = 'cz-res'; q$('#rsp').textContent = '🪙 Toca las casillas o raspa todo';
      document.querySelectorAll('.rs-c').forEach(function (c) { c.classList.remove('abierta', 'tres'); c.querySelector('.rs-s').textContent = ''; });
      var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true); st = { r: r, n: 0, antes: antes }; q$('#rst').disabled = false;
    };
    q$('#rsg').onclick = function (e) { var c = e.target.closest('.rs-c'); if (c) revelar(+c.dataset.i); };
    q$('#rst').onclick = async function () {
      if (!st) return; q$('#rst').disabled = true;
      for (var i = 0; i < 9; i++) { if (!st) return; revelar(i); await pausa(380); }
    };
  });

  /* ---------- COFRE ---------- */
  C.registrar({ id: 'cofre', emoji: '🧰', nombre: 'Cofre', desc: 'Abre un cofre misterioso: vacío o hasta x25' }, async function () {
    C.parar(); await C.cargarSaldo();
    C.marco('<div class="cz">' + C.cabecera('🧰 Cofre misterioso', true) +
      '<div class="cz-mesa cf-mesa"><div class="cf-escena" id="cfe"><div class="cf-brillo"></div><div class="cf-cofre" id="cfc">🧰</div><div class="cf-premio" id="cfp"></div></div><div class="cz-res" id="czr"></div>' +
      '<p class="cz-eleg">🕸️ vacío · 🪙 x0.5 · 💰 x1.5 · 💎 x3 · 👑 x8 · 🏆 x25</p>' + C.filaFichas() + '<button class="cz-girar" id="czg">ABRIR COFRE 🗝️</button></div></div>');
    C.enlazar(); C.enlazarFichas();
    var ocupado = false;
    q$('#czg').onclick = async function () {
      if (ocupado) return; var r = await comprar('cofre'); if (!r) return; ocupado = true;
      var btn = q$('#czg'), esc = q$('#cfe'), cofre = q$('#cfc'), pr = q$('#cfp'); btn.disabled = true; q$('#czr').className = 'cz-res';
      pr.className = 'cf-premio'; pr.textContent = ''; esc.className = 'cf-escena'; cofre.textContent = '🧰'; cofre.className = 'cf-cofre';
      var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true);
      void cofre.offsetWidth; cofre.classList.add('tiembla'); await pausa(1500); if (!q$('#cfc')) return;
      cofre.classList.remove('tiembla'); cofre.classList.add('fuerte'); await pausa(1100); if (!q$('#cfc')) return;
      cofre.classList.remove('fuerte'); cofre.textContent = '🔓'; esc.classList.add('abre'); await pausa(500); if (!q$('#cfc')) return;
      pr.textContent = r.emoji; pr.classList.add('sale'); if (r.retorno >= 3) esc.classList.add('grande');
      await pausa(700); if (!q$('#czr')) return;
      resultado(r, r.emoji + ' ' + r.nombre + (r.retorno ? ' (x' + r.retorno + ')' : ''));
      C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
    };
  });

  /* ---------- PLINKO ---------- */
  var FILAS = 6, PAGOS = [5, 2, 0.7, 0.3, 0.7, 2, 5], COL = function (m) { return m >= 5 ? '#e53935' : m >= 2 ? '#fb8c00' : m >= 0.7 ? '#fdd835' : '#37474f'; };
  C.registrar({ id: 'plinko', emoji: '🔴', nombre: 'Plinko', desc: 'La bola cae entre clavijas: orillas x5, centro x0.3' }, async function () {
    C.parar(); await C.cargarSaldo();
    C.marco('<div class="cz">' + C.cabecera('🔴 Plinko', true) + '<div class="cz-mesa pl-mesa"><div class="pl-lienzo"><canvas id="plv"></canvas></div><div class="cz-res" id="czr"></div>' + C.filaFichas() + '<button class="cz-girar" id="czg">SOLTAR BOLA 🔴</button></div></div>');
    C.enlazar(); C.enlazarFichas();
    var cv = q$('#plv'), W = 360, H = 330, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px'; var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    var DX = W / 15, DY = 40, TOP = 34;
    var px = function (col) { return W / 2 + (col - FILAS) * DX; }, py = function (r) { return TOP + r * DY; };
    function pinta(bx, by, casilla, estela) {
      ctx.clearRect(0, 0, W, H); var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a0b3d'); g.addColorStop(1, '#0a0420'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (var r = 0; r < FILAS; r++) for (var i = 0; i <= r; i++) { ctx.beginPath(); ctx.arc(px(FILAS - r + 2 * i), py(r), 4.5, 0, 6.3); ctx.fillStyle = '#ffd54f'; ctx.shadowColor = '#ffd54f'; ctx.shadowBlur = 8; ctx.fill(); }
      ctx.shadowBlur = 0;
      for (var s = 0; s < 7; s++) { var cx = px(2 * s), w = DX * 1.8, y = py(FILAS) + 14, on = casilla === s; ctx.fillStyle = COL(PAGOS[s]); ctx.globalAlpha = on ? 1 : 0.8; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, y, w, 34, 8) : ctx.rect(cx - w / 2, y, w, 34); ctx.fill(); ctx.globalAlpha = 1; if (on) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
        ctx.fillStyle = PAGOS[s] === 0.7 ? '#222' : '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('x' + PAGOS[s], cx, y + 22); }
      (estela || []).forEach(function (p, k, a) { ctx.beginPath(); ctx.arc(p[0], p[1], 3 + k / a.length * 4, 0, 6.3); ctx.fillStyle = 'rgba(255,82,82,' + (0.08 + 0.3 * k / a.length) + ')'; ctx.fill(); });
      if (bx != null) { ctx.beginPath(); ctx.arc(bx, by, 9, 0, 6.3); ctx.fillStyle = '#ff5252'; ctx.shadowColor = '#ff5252'; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(bx - 3, by - 3, 3, 0, 6.3); ctx.fillStyle = '#fff8'; ctx.fill(); }
    }
    pinta(null, null, -1);
    var ocupado = false;
    q$('#czg').onclick = async function () {
      if (ocupado) return; var r = await comprar('plinko'); if (!r) return; ocupado = true;
      var btn = q$('#czg'); btn.disabled = true; q$('#czr').className = 'cz-res'; var antes = C.saldo; C.pintarSaldo(antes - r.apuesta, true);
      var pts = [[px(FILAS), py(0) - 30]];
      r.camino.forEach(function (p, i) { pts.push([px(FILAS - i + 2 * p), py(i)]); });
      pts.push([px(2 * r.casilla), py(FILAS) + 30]);
      var estela = [];
      for (var k = 0; k < pts.length - 1; k++) {
        var a = pts[k], b = pts[k + 1], t0 = performance.now(), dur = k === 0 ? 420 : 430;
        await new Promise(function (ok) {
          (function paso(t) {
            if (!q$('#plv')) return ok();
            var u = Math.min(1, (t - t0) / dur), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u * u - Math.sin(u * Math.PI) * 14;
            estela.push([x, y]); if (estela.length > 14) estela.shift(); pinta(x, y, -1, estela); if (u < 1) requestAnimationFrame(paso); else ok();
          })(t0);
        });
      }
      if (!q$('#plv')) return;
      pinta(pts[pts.length - 1][0], py(FILAS) + 6, r.casilla);
      resultado(r, '🔴 Cayó en x' + r.retorno, r.cambio > 0 ? '¡Ganaste ' + fmt(r.cambio) + '!' : r.cambio === 0 ? 'Recuperas tu apuesta' : 'Recuperas ' + fmt(r.apuesta + r.cambio) + ' · perdiste ' + fmt(-r.cambio));
      C.saldo = antes - r.apuesta; C.pintarSaldo(r.saldo, true); btn.disabled = false; ocupado = false;
    };
  });
})();
