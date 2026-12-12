// Formato (proporcion) del sticker con sonido: .sa 1x1 | cuadrado | rect | largo | ancho | 16x9 ... [entero|llenar]
// El video se ajusta al lienzo recortando solo un poco (lo que sobra se rellena transparente), para no cortar lo importante.
const FORMATOS = {
  cuadrado: [1, 1], cuadro: [1, 1],
  rect: [4, 3], rectangular: [4, 3], horizontal: [4, 3],
  ancho: [16, 9], panoramico: [16, 9],
  largo: [9, 16], vertical: [3, 4], alto: [9, 16]
};
const MODOS = { entero: 0, completo: 0, llenar: 1, lleno: 1 };
const RECORTE_MEDIO = 0.35; // 0 = nada de recorte (se ve todo), 1 = llena el lienzo recortando lo que sobre

// Lee los primeros argumentos del comando. Devuelve { formato:{ancho,alto}|null, recorte, texto } (texto sin esas palabras)
function leer(texto) {
  const p = String(texto || '').trim().split(/\s+/);
  const cmd = p.shift() || '';
  let formato = null, recorte = RECORTE_MEDIO;
  while (p.length) {
    const w = p[0].toLowerCase();
    const m = /^(\d{1,2})[x:](\d{1,2})$/.exec(w);
    if (m && +m[1] > 0 && +m[2] > 0) { formato = { ancho: +m[1], alto: +m[2] }; p.shift(); continue; }
    if (FORMATOS[w]) { formato = { ancho: FORMATOS[w][0], alto: FORMATOS[w][1] }; p.shift(); continue; }
    if (w in MODOS) { recorte = MODOS[w]; p.shift(); continue; }
    break;
  }
  if (!formato) return { formato: null, recorte, texto: String(texto || '') };
  return { formato, recorte, texto: [cmd, ...p].join(' ') };
}

// Tamano del lienzo: el lado largo mide "lado", el otro sale de la proporcion (siempre par)
function lienzo(formato, lado) {
  const r = Math.max(0.2, Math.min(5, formato.ancho / formato.alto));
  const par = (n) => Math.max(2, Math.round(n / 2) * 2);
  return r >= 1 ? { w: par(lado), h: par(lado / r) } : { w: par(lado * r), h: par(lado) };
}

// Filtro de ffmpeg: escala (entre "todo visible" y "llenar"), recorta lo que se pase y rellena transparente
function filtro(cw, ch, recorte) {
  const a = `${cw}/iw`, b = `${ch}/ih`;
  const k = `(min(${a},${b})*${(1 - recorte).toFixed(3)}+max(${a},${b})*${recorte.toFixed(3)})`;
  return `scale=w='2*trunc(iw*${k}/2+0.5)':h='2*trunc(ih*${k}/2+0.5)',crop=w='min(iw,${cw})':h='min(ih,${ch})',pad=${cw}:${ch}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
}

module.exports = { leer, lienzo, filtro, RECORTE_MEDIO };
