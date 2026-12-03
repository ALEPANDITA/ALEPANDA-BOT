'use strict';
const MAX_EJEMPLO = 62;
const MAX_RESUMEN = 80;
const limpiar = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function cortar(texto, max) {
  const t = texto.trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max - 1);
  const sp = c.lastIndexOf(' ');
  let r = sp > max * 0.5 ? c.slice(0, sp) : c;
  r = r.replace(/\s*[\[<][^\]>]*$/, '').replace(/[\s,;:(\[<|\/]+$/, '');
  return `${r}…`;
}

function terminar(txt, dentroDeParentesis) {
  let t = txt;
  if (dentroDeParentesis) {
    let nivel = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '(') nivel++;
      else if (t[i] === ')') { if (nivel === 0) { t = t.slice(0, i); break; } nivel--; }
    }
  }
  t = t.split(/\s+[·—–]\s+|\s+\|\s+(?=[.!/])|\s+\/\s+(?=[.!])|,\s+(?=[.!/][a-z]|luego\b|y\s|o\s)|\.\s+(?=[A-ZÁÉÍÓÚÑ¿¡])|\s+(?:o|y|u)\s+(?=[.!/][a-z])|\s+(?:para|luego|despu[eé]s|si)\s|\s+(?:=|->|=>|→)\s|;\s*|\s+\(/)[0];
  t = t.replace(/\s+(?:o|y|u|para|luego|por|con)\s*$/i, '');
  return t.replace(/[\s,.;:\/]+$/, '').trim();
}

function ejemplo(c, prefix = '.') {
  if (!c) return '';
  if (c.ejemplo) return String(c.ejemplo).replace(/^\./, prefix);
  const d = limpiar(c.description);
  if (!d) return '';
  const nombre = String(c.name || '');
  const marcador = /(\()?\b(?:ej(?:emplos?)?|uso)\b\s*[:：]\s*/i;
  const m = marcador.exec(d);
  let ej = '';
  const nombres = [nombre, ...(c.aliases || [])].filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const ficha = '(?:[^\\s.;()]|\\.(?=[^\\s.;()]))+';
  const rCmd = new RegExp(`(?:^|[\\s(:])([.!/#](?:${nombres.join('|')})(?:\\s+${ficha})*)`, 'i');
  if (m) {
    ej = terminar(d.slice(m.index + m[0].length), !!m[1]);
    if (ej && !/^[.!/#]/.test(ej)) {
      const f = rCmd.exec(ej);
      if (f) ej = terminar(ej.slice(f.index + f[0].length - f[1].length), false);
    }
  } else {
    const f = rCmd.exec(d);
    if (f) ej = terminar(f[1], false);
  }
  if (!ej) return '';
  ej = ej.replace(/\s*[\[<][^\]>]*$/, '');
  if (!/^[.!/#]/.test(ej)) ej = `.${nombre} ${ej}`;
  ej = ej.replace(/^[.!/#]/, prefix);
  if (ej.replace(/\s/g, '').toLowerCase() === (prefix + nombre).toLowerCase()) return '';
  return cortar(ej, MAX_EJEMPLO);
}

function resumen(c) {
  if (!c) return '';
  let d = limpiar(c.description);
  d = d.replace(/\(\s*(?:solo[^)]*|ej[^)]*|uso[^)]*|ojo[^)]*)\)/gi, ' ')
    .replace(/\b(?:ej(?:emplos?)?|uso)\s*[:：].*$/i, ' ')
    .replace(/^solo\s+(?:owners?|admins?)\s*[:,-]?\s*/i, '')
    .replace(/\s*\(?solo\s+(?:owners?|admins?)\)?\.?\s*$/i, '')
    .replace(/\s+/g, ' ').trim();
  d = d.split(/\.\s+(?=[A-ZÁÉÍÓÚÑ¿¡])|:\s+(?=[.!/])/)[0].replace(/[\s:;,.]+$/, '');
  if (!d) return '';
  d = d.charAt(0).toUpperCase() + d.slice(1);
  return cortar(d, MAX_RESUMEN);
}

module.exports = { ejemplo, resumen };
