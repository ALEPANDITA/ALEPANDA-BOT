#!/bin/bash
# Ejecutar dentro de la carpeta del bot (donde esta index.js):  bash instalar-web.sh
set -e
[ -f index.js ] || { echo "Ejecuta esto dentro de la carpeta del bot"; exit 1; }
if ! grep -q "lib/webpanel" index.js; then
  echo "try { require('./lib/webpanel').iniciar(comandos); } catch (e) { console.error('[web]', e.message); }" >> index.js
  echo "✅ index.js actualizado"
else echo "ℹ️ index.js ya tenia la web"; fi
if [ ! -f .env.web ]; then
  echo "WEB_ADMIN_PASS=$(head -c 12 /dev/urandom | base64 | tr -d '/+=')" > .env.web
  echo "WEB_PORT=3100" >> .env.web
  echo "✅ Contraseña de owner creada en .env.web"
fi
grep -q ".env.web" .gitignore 2>/dev/null || echo ".env.web" >> .gitignore
grep -q "webpanel').setSock" index.js || sed -i "/PARCHE-ANTIDELETE/a\    try { require('./lib/webpanel').setSock(sock); } catch (e) {}" index.js
set -a; . ./.env.web; set +a
pm2 restart alepanda-bot --update-env || pm2 start index.js --name alepanda-bot --update-env
pm2 save
echo "🎉 Listo. Contraseña del panel owner:"; grep WEB_ADMIN_PASS .env.web
