// Bolita 🎵 flotante: reproductor + biblioteca personal. Se puede arrastrar a cualquier lado y sigue sonando al cambiar de pestaña.
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s),esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=(u,b)=>fetch(u,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}).then(r=>r.json()).catch(()=>({error:'Sin conexión'}));
const mmss=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
let lista=[],idx=-1,cuenta='invitado',max=150,compartiendo='',arrastrandoSeek=false;
const au=new Audio();au.preload='metadata';
const css=document.createElement('style');css.textContent=`
#mus-bola{position:fixed;z-index:9997;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font-size:26px;color:#fff;cursor:grab;background:linear-gradient(135deg,var(--a,#8b6cff),var(--a2,#ff6bd6));box-shadow:0 8px 24px #8b6cff77,0 0 0 4px #ffffff14;touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .15s}
#mus-bola.arr{cursor:grabbing;transform:scale(1.12)}#mus-bola.snap{transition:left .25s,top .25s}
#mus-bola.on:after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid var(--a,#8b6cff);animation:musp 1.6s ease-out infinite;pointer-events:none}
#mus-bola.on span{display:inline-block;animation:musb 1s ease-in-out infinite}
@keyframes musp{from{opacity:.9;transform:scale(.9)}to{opacity:0;transform:scale(1.45)}}@keyframes musb{50%{transform:translateY(-3px) rotate(10deg)}}
#mus-panel{position:fixed;z-index:9998;left:8px;right:8px;bottom:calc(var(--nav,68px) + 10px + env(safe-area-inset-bottom,0px));max-width:430px;margin:0 auto;max-height:72vh;display:flex;flex-direction:column;background:var(--sf,#171728);color:var(--t,#f1f1fa);border:1px solid var(--bd,#2a2a44);border-radius:22px;box-shadow:0 20px 60px #000a;overflow:hidden}
#mus-panel[hidden]{display:none}@media(min-width:700px){#mus-panel{left:auto;right:18px;bottom:18px;margin:0}}
#mus-panel button{font:inherit;cursor:pointer;border:0;color:inherit;background:var(--sf2,#1e1e33);border-radius:12px;padding:8px 12px}
#mus-panel input[type=text]{flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--bd,#2a2a44);background:var(--bg2,#12121f);color:inherit;font:inherit}
.mp-top{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 6px}.mp-top b{font-size:16px}
.mp-bus{display:flex;gap:8px;padding:6px 14px}.mp-bus button,.mp-big{background:linear-gradient(135deg,var(--a,#8b6cff),var(--a2,#ff6bd6))!important;color:#fff!important;font-weight:700}
#mp-msg{padding:0 14px;min-height:0;font-size:13px;color:var(--m,#9a9ab8)}#mp-msg:not(:empty){padding:4px 14px}
.mp-now{display:flex;gap:12px;align-items:center;padding:10px 14px}.mp-cov{flex:none;width:58px;height:58px;border-radius:14px;background:var(--sf2,#1e1e33) center/cover;display:grid;place-items:center;font-size:24px}
.mp-info{min-width:0}.mp-info b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mp-info span{font-size:12px;color:var(--m,#9a9ab8)}
.mp-seek{padding:0 14px}.mp-seek input{width:100%;accent-color:var(--a,#8b6cff)}.mp-t{display:flex;justify-content:space-between;font-size:11px;color:var(--m,#9a9ab8)}
.mp-ctl{display:flex;justify-content:center;gap:14px;padding:6px 0 10px}.mp-ctl button{font-size:20px;width:46px;height:46px;border-radius:50%!important;padding:0!important}
.mp-lista{overflow:auto;border-top:1px solid var(--bd,#2a2a44);flex:1;min-height:60px}
.mp-it{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--bd,#2a2a44)}.mp-it.sel{background:#8b6cff22}
.mp-it .mp-c{flex:none;width:40px;height:40px;border-radius:10px;background:var(--sf2,#1e1e33) center/cover;display:grid;place-items:center}
.mp-it .mp-tt{flex:1;min-width:0;cursor:pointer}.mp-tt b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mp-tt span{font-size:11px;color:var(--m,#9a9ab8)}
.mp-it button{padding:6px 9px!important;font-size:14px}.mp-sh{display:flex;gap:6px;padding:0 14px 10px}
.mp-vacio{padding:18px 14px;text-align:center;color:var(--m,#9a9ab8);font-size:13px}.mp-pie{padding:8px 14px;font-size:11px;color:var(--m,#9a9ab8);border-top:1px solid var(--bd,#2a2a44)}
#mus-toast{position:fixed;z-index:10000;left:50%;bottom:calc(var(--nav,68px) + 20px);transform:translateX(-50%);background:var(--sf,#171728);color:var(--t,#f1f1fa);border:1px solid var(--a,#8b6cff);border-radius:999px;padding:9px 16px;font-size:13px;box-shadow:0 8px 28px #0008;max-width:90vw}`;
document.head.appendChild(css);
const bola=document.createElement('div');bola.id='mus-bola';bola.setAttribute('role','button');bola.setAttribute('aria-label','Música');bola.innerHTML='<span>🎵</span>';
const panel=document.createElement('div');panel.id='mus-panel';panel.hidden=true;
panel.innerHTML=`<div class="mp-top"><b>🎵 Mi música</b><button data-a="cerrar" aria-label="Cerrar">✕</button></div>
<div class="mp-bus"><input id="mp-q" type="text" placeholder="Buscar canción o artista"><button data-a="buscar">Buscar</button></div><div id="mp-msg"></div>
<div class="mp-now"><div class="mp-cov" id="mp-cov">🎶</div><div class="mp-info"><b id="mp-tit">Nada sonando</b><span id="mp-can">Busca o elige una canción</span></div></div>
<div class="mp-seek"><input id="mp-seek" type="range" min="0" max="1000" value="0" aria-label="Progreso"><div class="mp-t"><span id="mp-cur">0:00</span><span id="mp-dur">0:00</span></div></div>
<div class="mp-ctl"><button data-a="prev" aria-label="Anterior">⏮</button><button id="mp-play" class="mp-big" data-a="play" aria-label="Reproducir">▶</button><button data-a="next" aria-label="Siguiente">⏭</button></div>
<div class="mp-lista" id="mp-lista"></div><div class="mp-pie" id="mp-pie"></div>`;
const toastEl=document.createElement('div');toastEl.id='mus-toast';toastEl.hidden=true;
document.body.append(bola,panel,toastEl);
let tt;const toast=t=>{toastEl.textContent=t;toastEl.hidden=false;clearTimeout(tt);tt=setTimeout(()=>toastEl.hidden=true,3200)};
const msg=t=>{$('#mp-msg').textContent=t||''};
// ---- arrastrar la bolita
const W=58;let px=0,py=0,sx=0,sy=0,mov=false;
const poner=(x,y)=>{bola.style.left=Math.min(Math.max(4,x),innerWidth-W-4)+'px';bola.style.top=Math.min(Math.max(4,y),innerHeight-W-4)+'px';bola.style.right=bola.style.bottom='auto'};
const guardarPos=()=>{try{localStorage.setItem('mus-pos',JSON.stringify({x:parseFloat(bola.style.left)/innerWidth,y:parseFloat(bola.style.top)/innerHeight}))}catch(_){}};
function restaurar(){let p=null;try{p=JSON.parse(localStorage.getItem('mus-pos'))}catch(_){}poner(p?p.x*innerWidth:innerWidth-W-12,p?p.y*innerHeight:innerHeight-W-150)}
bola.addEventListener('pointerdown',e=>{bola.setPointerCapture(e.pointerId);sx=e.clientX;sy=e.clientY;const r=bola.getBoundingClientRect();px=r.left;py=r.top;mov=false;bola.classList.add('arr');bola.classList.remove('snap')});
bola.addEventListener('pointermove',e=>{if(!bola.hasPointerCapture(e.pointerId))return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)+Math.abs(dy)>6)mov=true;if(mov)poner(px+dx,py+dy)});
bola.addEventListener('pointerup',()=>{bola.classList.remove('arr');if(!mov)return alternar();const r=bola.getBoundingClientRect();bola.classList.add('snap');poner(r.left+W/2<innerWidth/2?10:innerWidth-W-10,r.top);guardarPos()});
bola.addEventListener('pointercancel',()=>bola.classList.remove('arr'));
addEventListener('resize',()=>poner(parseFloat(bola.style.left)||0,parseFloat(bola.style.top)||0));
restaurar();
function alternar(){panel.hidden=!panel.hidden;if(!panel.hidden)cargar()}
// ---- biblioteca
async function cargar(){const j=await api('/api/musica/lista');if(j.error)return msg(j.error);lista=j.canciones||[];cuenta=j.cuenta;max=j.max;if(idx>=0&&au.dataset.id)idx=lista.findIndex(c=>c.id===au.dataset.id);pintar()}
function pintar(){const L=$('#mp-lista');
L.innerHTML=lista.length?lista.map((c,i)=>`<div class="mp-it ${i===idx?'sel':''}"><div class="mp-c" style="${c.miniatura?`background-image:url('${esc(c.miniatura)}')`:''}">${c.miniatura?'':'🎵'}</div><div class="mp-tt" data-a="tocar" data-i="${i}"><b>${esc(c.titulo)}</b><span>${esc(c.canal||'')} · ${mmss(c.duracion)}</span></div><button data-a="compartir" data-id="${esc(c.id)}" aria-label="Compartir">↗</button><button data-a="borrar" data-id="${esc(c.id)}" aria-label="Borrar">🗑</button></div>${compartiendo===c.id?`<div class="mp-sh"><input type="text" id="mp-num" inputmode="numeric" placeholder="Número con código de país"><button class="mp-big" data-a="enviar" data-id="${esc(c.id)}">Enviar</button></div>`:''}`).join(''):'<div class="mp-vacio">Aún no tienes canciones.<br>Búscalas arriba o con <b>play nombre</b> en el chat.</div>';
const mb=lista.reduce((a,c)=>a+(c.bytes||0),0)/1048576;
$('#mp-pie').textContent=`${lista.length}/${max} canciones · ${mb.toFixed(0)} MB · `+(cuenta==='cuenta'?'guardadas en tu carpeta del servidor':'modo invitado: se borran a las 24 h, entra con tu número para conservarlas');
const c=lista[idx];$('#mp-tit').textContent=c?c.titulo:'Nada sonando';$('#mp-can').textContent=c?(c.canal||'ALEPANDA'):'Busca o elige una canción';
const cov=$('#mp-cov');cov.style.backgroundImage=c&&c.miniatura?`url('${c.miniatura}')`:'';cov.textContent=c&&c.miniatura?'':'🎶'}
function tocar(i){const c=lista[i];if(!c)return;idx=i;au.dataset.id=c.id;au.src='/api/musica/archivo/'+encodeURIComponent(c.id);au.play().catch(()=>msg('Toca ▶ para reproducir.'));pintar();
if('mediaSession' in navigator){try{navigator.mediaSession.metadata=new MediaMetadata({title:c.titulo,artist:c.canal||'ALEPANDA',artwork:c.miniatura?[{src:c.miniatura}]:[]});navigator.mediaSession.setActionHandler('previoustrack',()=>sig(-1));navigator.mediaSession.setActionHandler('nexttrack',()=>sig(1));navigator.mediaSession.setActionHandler('play',()=>au.play());navigator.mediaSession.setActionHandler('pause',()=>au.pause())}catch(_){}}}
const sig=d=>{if(!lista.length)return;tocar((idx+d+lista.length)%lista.length)};
au.addEventListener('play',()=>{bola.classList.add('on');$('#mp-play').textContent='⏸'});
au.addEventListener('pause',()=>{bola.classList.remove('on');$('#mp-play').textContent='▶'});
au.addEventListener('ended',()=>{if(lista.length>1)sig(1);else bola.classList.remove('on')});
au.addEventListener('error',()=>msg('No se pudo reproducir esa canción.'));
au.addEventListener('timeupdate',()=>{$('#mp-cur').textContent=mmss(au.currentTime);$('#mp-dur').textContent=mmss(au.duration);if(!arrastrandoSeek&&au.duration)$('#mp-seek').value=au.currentTime/au.duration*1000});
$('#mp-seek').addEventListener('input',e=>{arrastrandoSeek=true;if(au.duration)au.currentTime=e.target.value/1000*au.duration});
$('#mp-seek').addEventListener('change',()=>arrastrandoSeek=false);
async function buscar(){const q=$('#mp-q').value.trim();if(!q)return;msg('⏳ Buscando y guardando en tu biblioteca… (puede tardar unos segundos)');const j=await api('/api/musica/buscar',{q});if(j.error)return msg('❌ '+j.error);msg('');$('#mp-q').value='';await cargar();tocar(lista.findIndex(c=>c.id===j.cancion.id))}
panel.addEventListener('click',async e=>{const el=e.target.closest('[data-a]');if(!el)return;const a=el.dataset.a,id=el.dataset.id;
if(a==='cerrar')panel.hidden=true;
else if(a==='buscar')buscar();
else if(a==='play'){if(au.src)au.paused?au.play():au.pause();else if(lista.length)tocar(0)}
else if(a==='prev')sig(-1);else if(a==='next')sig(1);
else if(a==='tocar')tocar(+el.dataset.i);
else if(a==='compartir'){if(cuenta!=='cuenta')return msg('Entra con tu número para compartir canciones.');compartiendo=compartiendo===id?'':id;pintar()}
else if(a==='enviar'){const j=await api('/api/musica/compartir',{id,numero:$('#mp-num').value});compartiendo='';pintar();toast(j.error?'❌ '+j.error:j.ya?'Esa persona ya la tenía':'✅ Canción compartida')}
else if(a==='borrar'){if(!confirm('¿Quitar esta canción de tu biblioteca?'))return;const j=await api('/api/musica/borrar',{id});if(j.error)return msg(j.error);if(au.dataset.id===id){au.pause();au.removeAttribute('src');au.dataset.id='';idx=-1}await cargar()}});
$('#mp-q').addEventListener('keydown',e=>{if(e.key==='Enter')buscar()});
// cuando el chat descarga una cancion con "play", aparece sola en la bolita
const f0=window.fetch.bind(window);window.fetch=(...a)=>{const p=f0(...a);try{const u=String((a[0]&&a[0].url)||a[0]);if(u.includes('/api/cmd'))p.then(r=>r.clone().json()).then(j=>{const o=j&&j.salida&&j.salida.find(x=>x.musica);if(o){toast('🎵 Guardada: '+o.musica.titulo);cargar()}}).catch(()=>{})}catch(_){}return p};
cargar();
})();
