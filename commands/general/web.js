// .web            -> manda el link de la pagina
// .web CODIGO     -> inicia sesion en la pagina con tu cuenta de WhatsApp (el codigo lo da la pagina)
const { resolverJidReal } = require('../../lib/identidad');
module.exports = {
  name: 'web',
  aliases: ['pagina', 'página', 'panelweb'],
  category: 'general',
  description: 'Link de la página web del bot. Con código (.web CODIGO) inicia sesión en la página.',
  execute: async (sock, jid, msg, { texto, prefix }) => {
    { const w = String(texto || '').trim().split(/\s+/).slice(1); const sub = String(w[0] || '').toLowerCase(); // PARCHE-WEBLOGIN
      if (['link', 'reiniciar', 'entrar', 'owner', 'quitarowner', 'usuarios'].includes(sub)) return require('../../lib/webauth').comando(sock, jid, msg, { texto, prefix, args: w }); }
    const arg = String(texto || '').trim().split(/\s+/)[1];
    const url = process.env.WEB_URL || 'https://alepandabot.duckdns.org';
    if (!arg) return sock.sendMessage(jid, { text: `🌐 *Página de ALEPANDA BOT*\n${url}\n\nMúsica, juegos, tu cuenta, tu dinero y tu subbot.\n\n*Para entrar a tu cuenta:*\n• En la página toca *Entrar con WhatsApp* y mándame el código: ${prefix}web CODIGO\n• O escribe *${prefix}web link* y te mando tu link personal por privado.` }, { quoted: msg });
    const crudo = msg.key.participant || msg.key.remoteJid; // el MISMO id que usan todos los comandos para tu dinero/perfil
    let real = crudo;
    try { real = (await resolverJidReal(sock, crudo, null)) || crudo; } catch (_) { /* se queda con el crudo */ }
    const numero = String(real).split('@')[0].replace(/\D/g, '');
    const ok = require('../../lib/webpanel').vincular(arg.toUpperCase(), crudo, numero);
    return sock.sendMessage(jid, { text: ok ? '✅ Listo, ya puedes volver a la página: tu sesión quedó iniciada.' : '❌ Código inválido o vencido. Genera uno nuevo en la página.' }, { quoted: msg });
  }
};
