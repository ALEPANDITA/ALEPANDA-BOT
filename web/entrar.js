// PARCHE-WEBLOGIN: pantalla de login: escribes tu numero, el BOT te manda el codigo por WhatsApp (en un mensaje aparte) y lo pones aqui.
(function () {
  var post = function (u, b) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json(); }); };
  var q = function (s) { return document.querySelector(s); };
  window.loginUI = async function (m) {
    var ticket = null;
    function paso1(msg) {
      m.innerHTML = '<div class="card"><b>Entrar con WhatsApp</b><p class="m">Escribe tu número con código de país (México: 52 + tu número). El bot te manda un código por WhatsApp.</p>' +
        '<div class="row"><input id="wn" type="tel" inputmode="numeric" placeholder="Ej: 5217712345678" autocomplete="tel"><button class="b p" id="wb">Mandarme el código</button></div>' +
        '<div id="we" class="m"></div></div>';
      if (msg) q('#we').textContent = msg;
      q('#wb').onclick = enviar; q('#wn').onkeydown = function (e) { if (e.key === 'Enter') enviar(); };
    }
    async function enviar() {
      var n = q('#wn').value; q('#wb').disabled = true; q('#we').textContent = '';
      var r = await post('/api/web/codigo', { numero: n });
      if (!r.ok) { q('#wb').disabled = false; q('#we').textContent = '⚠️ ' + (r.error || 'No se pudo enviar el código.'); return; }
      ticket = r.ticket; paso2(r.enviadoA);
    }
    function paso2(a) {
      m.innerHTML = '<div class="card"><b>Revisa tu WhatsApp</b><p class="m">Te mandé el código al ' + a + '. Llega en un mensaje aparte, solo con los 6 números: cópialo y pégalo aquí. Vale 5 minutos.</p>' +
        '<div class="row"><input id="wc" inputmode="numeric" maxlength="6" placeholder="Código de 6 dígitos" autocomplete="one-time-code"><button class="b p" id="wv">Entrar</button></div>' +
        '<div id="we" class="m"></div><button class="b" id="wo">Cambiar número</button></div>';
      q('#wc').focus(); q('#wo').onclick = function () { paso1(); };
      q('#wv').onclick = verificar; q('#wc').onkeydown = function (e) { if (e.key === 'Enter') verificar(); };
    }
    async function verificar() {
      q('#wv').disabled = true; q('#we').textContent = '';
      var r = await post('/api/web/verificar', { ticket: ticket, codigo: q('#wc').value });
      if (!r.ok) { q('#wv').disabled = false; q('#we').textContent = '⚠️ ' + (r.error || 'Código incorrecto.'); return; }
      if (typeof vista === 'function') vista(); else location.reload();
    }
    paso1();
  };
})();
