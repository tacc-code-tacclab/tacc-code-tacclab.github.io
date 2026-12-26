(()=>{
'use strict';
const it=document.documentElement.lang==='it',L=(a,b)=>it?a:b,$=id=>document.getElementById(id);
const {World,defaults,table,mutate,accept,score}=MimPhysics;
const palette=['#ff796b','#53d5ff','#ffdb5b','#68e6a3','#bc9aff','#ff93d6','#ffab55','#e1efef'];
const names=L(['corallo','azzurro','giallo','verde','viola','rosa','arancio','ghiaccio'],['coral','sky blue','yellow','green','purple','pink','orange','ice']);
const tag=i=>'ABCDEFGH'[i],num=(x,n=3)=>x==null?'—':x.toLocaleString(it?'it-IT':'en-GB',{maximumFractionDigits:n});
const val=x=>x==null?'—':Math.abs(x)>0&&Math.abs(x)<.001?x.toExponential(2).replace('.',it?',':'.'):num(x,4);
const glyphs={guide:'M12 6Q6 2 2 5v14q4-3 10 1 6-4 10-1V5q-4-3-10 1v14',settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11M7 4v4h4V4zM13 10v4h4v-4zM6 16v4h4v-4z',
 pause:'M7 5v14m10-14v14',play:'M6 4l13 8-13 8Z',step:'M4 5l11 7-11 7zm15 0v14',replay:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
 expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',close:'M5 5l14 14m0-14L5 19',
 pointer:'M4 3l6 17 2-7 7-3ZM13 14l6 6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 log:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1m-1 7h1',arrow:'M3 12h17m-6-6 6 6-6 6'};
function icon(k){return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='pause'?3:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k]}"/></svg>`}
function ib(id,k,label){return `<button type="button" class="ico" id="${id}" aria-label="${label}" title="${label}">${icon(k)}</button>`}
function dots(a){return a.map(([x,y,i,r])=>`<circle cx="${x}" cy="${y}" r="${r||3.8}" fill="${palette[i]}"/>`).join('')}
const minis=[dots([[12,22,0,5],[29,14,1,5],[44,23,2,5],[21,33,3,5],[36,33,4,5]]),
 dots([[11,29,1],[18,26,3],[24,21,0],[31,17,0],[29,25,2],[36,22,1],[40,15,4],[25,13,4],[43,24,3],[35,30,1],[50,29,3]]),
 `<circle cx="23" cy="24" r="15" stroke="#bcf9d1" stroke-width="1.4" fill="none"/><text x="38" y="12" font-size="10" font-weight="700" fill="#bcf9d1">G1</text>`+dots([[16,24,3],[23,19,4],[23,27,1],[30,25,2]])];
const legend=(i,txt)=>`<div class="legend-row"><svg viewBox="0 0 58 45" aria-hidden="true">${minis[i]}</svg><div>${txt}</div></div>`;
const kind=i=>i<2?L('Forze reciproche','Reciprocal forces'):L('Forze non reciproche','Non-reciprocal'), search=i=>i%2?L('Selezione esterna','External selection'):L('Variazioni casuali','Random changes');
const keys=['A','B','C','D'];
const modes=keys.map((k,i)=>`<button class="mode" data-index="${i}"><span class="num">${k}</span><span><strong>${kind(i)}</strong><small>${search(i)}</small></span></button>`).join('');
const metrics=(id,n)=>`<div class="metric"><dt>${n}</dt><dd id="${id}">—</dd></div>`;
const sizes=[['W',L('Lavoro immesso W','Driving work W')],['Q',L('Calore ceduto al bagno Q','Heat to bath Q')],['dE',L('Variazione di energia ΔE','Change in energy ΔE')],['err',L('Residuo W − Q − ΔE','Residual W − Q − ΔE')],['T',L('Temperatura T','Temperature T')],['entropy',L('Entropia del bagno Q/T','Bath entropy Q/T')]];
const kv=(id,n)=>`<div class="kv"><span>${n}</span><b id="${id}">—</b></div>`;
$('lab').innerHTML=`<nav><a class="brand" href="../"><svg aria-hidden="true" viewBox="0 0 28 28"><path d="M5 19L13 5l10 15Z" fill="none" stroke="#114044" stroke-width="2"/><circle cx="13" cy="6" r="5" fill="#00695a"/><circle cx="6" cy="20" r="5" fill="#e98650"/><circle cx="22" cy="20" r="5" fill="#4284bc"/></svg><span class="name">Cristian Taccioli</span><span class="crumb">/</span>${L('← Simulazioni','← Simulations')}</a>
<div class="links"><a class="mini" id="goGuide" href="#guide">${icon('guide')}${L('Guida','Guide')}</a><span class="lang">${it?'<b>IT</b><a href="./" lang="en">EN</a>':'<a href="it.html" lang="it">IT</a><b>EN</b>'}</span></div></nav>
<header class="title"><div><h1>Memeemmes<sup>2</sup></h1><p>${L('Un gruppo di sassi può crescere e dividersi per generazioni? Qui ogni sasso sente solo le forze dei vicini, l’attrito e il rumore. Nessuno riceve istruzioni per fare copie.','Can a cluster of stones grow and split for generations? Each stone feels only local forces, drag and noise. No stone gets instructions to make copies.')}</p></div>
<div class="buttons"><button class="action outline" id="settings">${icon('settings')}${L('Parametri','Settings')}</button><a class="action primary" href="#compare">${L('Risultati','Results')}${icon('arrow')}</a></div></header>
<div class="layout"><section class="world" id="world" aria-label="${L('Simulazione','Simulation')}">
<div class="topline"><span class="run" id="run"></span><div class="readout"><span id="epoch"></span><span id="clock"></span></div>${ib('full','expand',L('Ingrandisci','Expand'))}</div>
<div class="stage"><canvas id="sky" width="640" height="640" tabindex="0" aria-label="${L('Piano periodico con sassi colorati. Invio per ispezionare, frecce per cambiare sasso, Esc per chiudere.','Periodic plane of coloured stones. Enter to inspect, arrow keys to change stone, Esc to close.')}"></canvas><div class="inspector" hidden id="inspect"><div class="pair"><b id="iname"></b>${ib('hide','close',L('Chiudi','Close'))}</div><div id="idesc"></div></div></div>
<div class="progress"><div id="progress"></div></div>
<div class="controls"><button id="pause" class="action"></button>${ib('step','step',L('Avanza di una lettura','Advance one reading'))}${ib('replay','replay',L('Ripeti questa prova','Replay this run'))}
<div class="tabs" role="group" aria-label="${L('Velocità','Speed')}">${['½×','1×','4×','Max'].map((s,i)=>`<button data-speed="${i}">${s}</button>`).join('')}</div></div>
<div class="controls rulebar"><span class="rulelabel">${L('Passi su ogni regola','Steps on each rule')}</span><div class="tabs" role="group" aria-label="${L('Passi su ogni regola','Steps on each rule')}">${[8000,40000,200000,1000000].map(n=>`<button data-epoca="${n}">${String(n).replace(/\B(?=(\d{3})+(?!\d))/g,it?'.':',')}</button>`).join('')}</div></div>
<div class="tip rulenote"><span>${L('Ogni epoca usa una sola regola, cioè una tabella di attrazioni. Qui scegli per quanti passi resta in scena prima che la tabella cambi. Cambiando valore la serie riparte da capo. Altri valori si impostano in Parametri.','Each epoch uses one rule, that is one attraction table. Choose here how many steps it stays on stage before the table changes. Changing the value restarts the series. Other values can be set in Settings.')}</span></div>
<div class="tip">${icon('pointer')}<span>${L('Tocca un sasso per fermare il tempo e ispezionare il suo gruppo.','Tap a stone to pause time and inspect its group.')}</span></div></section>
<div class="side"><section class="panel"><div class="sidehead"><h2>${L('Le quattro condizioni','Four conditions')}</h2><a href="#runs" class="link">${L('Prove','Trials')} ${icon('arrow')}</a></div><div class="quad">${modes}</div><p class="caption" id="modeNote"></p></section>
<section class="panel observer"><div class="sidehead"><h2>${L('Cosa conta l’osservatore','What the observer counts')}</h2><button class="link" id="detail">${icon('log')}${L('Registro','Log')}</button></div>
<dl class="metrics">${metrics('groups',L('Gruppi','Groups'))}${metrics('divisions',L('Divisioni','Splits'))}${metrics('fusions',L('Fusioni','Mergers'))}${metrics('cycles',L('Cicli in fila','Cycles in a row'))}</dl>
<p class="caption" id="obsNote"></p><a href="#example" class="link" style="margin-top:7px">${L("Guarda un ciclo osservato","See a recorded cycle")} ${icon("arrow")}</a><p id="candidate" hidden></p></section>
<section class="panel legend"><div class="sidehead"><h2>${L('Come leggere la scena','Reading the scene')}</h2><a class="link" href="#forces">${L('Colori e forze','Colours & forces')} ${icon('arrow')}</a></div>
${legend(0,L('<strong>Punto colorato.</strong> Un sasso. Il colore indica il tipo e determina come interagisce con gli altri. I bordi opposti sono collegati.','<strong>Coloured dot.</strong> One stone. Colour marks its type and determines its interactions. Opposite edges wrap around.'))}
${legend(1,L('<strong>Forme simili ad animaletti.</strong> Sono sassi vicini. Possono muoversi insieme, cambiare forma o separarsi. Non hanno un corpo prestabilito.','<strong>Animal-like shapes.</strong> Nearby stones can travel together, change shape or drift apart. They have no predefined body.'))}
${legend(2,L('<strong>Cerchio sottile e G1.</strong> L’osservatore segnala una figlia confermata. G2 indica una nipote. Il cerchio non trattiene i sassi.','<strong>Thin ring and G1.</strong> The observer marks a confirmed daughter. G2 marks a granddaughter. The ring exerts no force.'))}
<div class="stripe"></div><div class="pair"><label class="tooltoggle"><input id="rings" type="checkbox" checked>${L('Cerchi e generazioni','Generation rings')}</label><label class="tooltoggle"><input id="letters" type="checkbox">${L('Lettere sui sassi','Letter labels')}</label></div></section></div></div>
<div class="more"><section class="panel" id="forces"><div class="sidehead"><h2>${L('Chi attira chi?','Who attracts whom?')}</h2><span class="label" id="matrixLabel"></span></div>
<p class="caption" id="range"></p><div class="matrixrow"><div id="matrix" class="darkMatrix"></div><div class="matrixaside"><strong>${L('Scegli una casella','Select a cell')}</strong>
<p class="caption">${L('La riga sente la forza della colonna. Il numero indica l’intensità, da −1 a +1.','The row feels the force from the column. The value gives its strength from −1 to +1.')}</p><p><i class="valdot" style="background:#05857c"></i> + ${L('Attrazione','Attraction')}<br><i class="valdot" style="background:#bd4d44"></i> − ${L('Repulsione','Repulsion')}<br><i class="valdot" style="background:#384959"></i> ≈ 0 ${L('Debole','Weak')}</p><div id="key"></div></div></div><div id="pairText" aria-live="polite"></div></section>
<section class="panel"><div class="sidehead"><h2>${L('Dove va l’energia?','Where does the energy go?')}</h2><a class="link" id="theory" href="#guide">${L('Teoria','Theory')} ${icon('arrow')}</a></div>
<p class="caption">${L('Misure per sasso dall’inizio della prova, in unità del modello. Il bagno è l’ambiente che frena e agita i sassi.','Per stone since measurements began, in model units. The bath is the environment that slows and shakes the stones.')}</p>
${sizes.map(([id,n])=>kv(id,n)).join('')}
<p id="statusNote" class="caption">${L('Un valore Q positivo indica calore ceduto all’ambiente. La dissipazione, da sola, non dimostra che un gruppo si stia copiando.','Positive Q means heat leaves the system. Dissipating heat alone cannot show that a group is copying itself.')}</p>
<div id="balanceAlert" hidden class="small"></div><div class="stripe"></div><h3>${L('Le figlie restano orientate?','Do daughters stay aligned?')}</h3>${kv('axis',L('Allineamento medio · coppie','Mean alignment · pairs'))}
<p class="small" style="margin-top:8px">${L('+1 parallele, 0 nessun allineamento medio, −1 perpendicolari. Si confrontano solo assi ben definiti. Condividere sassi può spiegare la somiglianza.','+1 parallel, 0 no average alignment, −1 perpendicular. Only clear long axes enter the comparison. Shared stones can explain similarity.')}</p></section></div>
<section class="panel runs" id="runs"><div class="panel-head"><h2>${L('Metti alla prova le regole','Put the rules to the test')}</h2><span id="seed" class="label"></span></div><p id="series" class="sub"></p>
<div class="buttons"><button id="freeze" class="action primary">${L('Blocca la tabella e prova 16 mondi','Freeze table and test 16 worlds')}</button><button id="reshuffle" class="action outline">${L('Nuova tabella','New table')}</button><button id="restart" class="action outline">${L('Ricomincia','Start over')}</button><button id="save" class="action pale">${icon('download')}${L('Esporta JSON','Export JSON')}</button></div>
<p class="small" id="seriesNote"></p></section>
<section class="panel" id="example"></section><section class="panel" id="compare">${buildResults(L)}</section>
<section class="panel guide" id="guide"><div class="sidehead"><h2>${L('Guida alla simulazione','Simulation guide')}</h2><button class="link" id="settings2">${L('Tutti i parametri','All parameters')} ${icon('settings')}</button></div>${buildGuide(L)}</section>
<footer><span>${L('Un’idea di','An idea by')} Cristian Taccioli · Memeemmes 2</span><div><a href="../memeemmes/${it?'it.html':''}">Memeemmes 1</a><a href="https://github.com/tacc-code-tacclab/tacc-code-tacclab.github.io/tree/main/simulations/memeemmes-2">${L('Codice','Source')}</a><a href="../">${L('Simulazioni','Simulations')}</a></div></footer>
<dialog id="modal" aria-labelledby="modalName"><form id="form"><div class="headDialog"><h2 id="modalName"></h2>${ib('dismiss','close',L('Chiudi','Close'))}</div><div class="contentDialog" id="content"></div><div class="bottomDialog" id="bottom"></div></form></dialog>`;

let p={...defaults},base=862000,mode=2,phase,index,kept,best,A,m,obs,warming,entries=[],speed=1,selected=-1,cell=1,finished=false;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const c=$('sky'),ctx=c.getContext('2d',{alpha:false});
let size=0,sprites=[],grid,frames=0;
// The browser can drop the pictures kept off screen (after sleep, a long stay in the background or a graphics reset).
// The world is then wiped at every frame, and the background and stone pictures are rebuilt when they are found empty.
const probe=document.createElement('canvas');probe.width=probe.height=1;
const probeCtx=probe.getContext('2d',{willReadFrequently:true});
function blank(img,x,y){
 try{probeCtx.clearRect(0,0,1,1);probeCtx.drawImage(img,x,y,1,1,0,0,1,1);return probeCtx.getImageData(0,0,1,1).data[3]===0}
 catch(e){return true}
}
c.addEventListener('contextrestored',()=>{size=0;paint()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){size=0;paint()}});
const mod=(a,L)=>a-L*Math.floor(a/L),diff=(x,L)=>x-L*Math.round(x/L);
function prep(){
 size=c.clientWidth;
 const d=Math.min(3,Math.max(1.5,devicePixelRatio||1));
 c.width=c.height=Math.round(size*d);
 grid=document.createElement('canvas');grid.width=grid.height=c.width;
 const a=grid.getContext('2d'),g=a.createRadialGradient(size*.5,size*.45,0,size*.5,size*.45,size*.7);
 g.addColorStop(0,'#112938');g.addColorStop(1,'#0a1926');a.scale(c.width/size,c.width/size);a.fillStyle=g;a.fillRect(0,0,size,size);
 a.fillStyle='#7798ad40';for(let i=0;i<24;i++)for(let j=0;j<24;j++)a.fillRect((i+.5)*size/24,(j+.5)*size/24,1,1);
 sprites=palette.map(col=>{
  const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
  let b=stamp.getContext('2d'),glow=b.createRadialGradient(32,32,12,32,32,32);glow.addColorStop(0,col+'47');glow.addColorStop(1,col+'00');b.fillStyle=glow;b.fillRect(0,0,64,64);
  b.beginPath();b.arc(32,32,15.8,0,2*Math.PI);b.fillStyle=col;b.fill();b.lineWidth=1.9;b.strokeStyle='#ffffff50';b.stroke();
  b.beginPath();b.arc(28,27,6,0,Math.PI*2);b.fillStyle='#ffffff25';b.fill();return stamp;
 });
}
function copies(x,y,r,fn){
 const dx=x<r?size:x>size-r?-size:0,dy=y<r?size:y>size-r?-size:0;
 fn(x,y);if(dx)fn(x+dx,y);if(dy)fn(x,y+dy);if(dx&&dy)fn(x+dx,y+dy);
}
function paint(){
 if(!m||!c.clientWidth)return;
 if(size!==c.clientWidth)prep();
 const unit=size/p.L,label=$('letters').checked,r=Math.max(label?4.7:1.75,unit*.141);
 if(++frames%90===0&&(blank(grid,grid.width>>1,grid.height>>1)||blank(sprites[0],32,32)))prep();
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#0a1926';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(grid,0,0);ctx.scale(c.width/size,c.width/size);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#061621';ctx.font=`bold ${r*1.52}px Arial`;
 for(let i=0;i<p.N;i++){
  const t=m.tp[i],xx=m.x[i]*unit,yy=m.y[i]*unit;
  copies(xx,yy,r,(x,y)=>{ctx.drawImage(sprites[t],x-2*r,y-2*r,4*r,4*r);if(label)ctx.fillText(tag(t),x,y+.32)});
 }
 if($('rings').checked&&!warming)for(const g of obs.groups)if(g.generation){
  let x=0,y=0,max=0;
  for(let i of g.members){x+=diff(m.x[i]-g.cx,p.L);y+=diff(m.y[i]-g.cy,p.L)}
  x=mod(g.cx+x/g.size,p.L);y=mod(g.cy+y/g.size,p.L);
  for(let i of g.members)max=Math.max(max,diff(m.x[i]-x,p.L)**2+diff(m.y[i]-y,p.L)**2);
  const rad=Math.sqrt(max)*unit+r+4;
  copies(x*unit,y*unit,rad+15,(xx,yy)=>{
   ctx.strokeStyle='#bdfad6c9';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(xx,yy,rad,0,2*Math.PI);ctx.stroke();
   ctx.font='bold 11px Arial';ctx.lineWidth=3;ctx.fillStyle='#bcf9d1';ctx.strokeStyle='#0a1a29';const a=xx+rad*.73+7,b=yy-rad*.73-5;
   ctx.strokeText('G'+g.generation,a,b);ctx.fillText('G'+g.generation,a,b);
  });
 }
 if(selected>=0){
  const x=m.x[selected]*unit,y=m.y[selected]*unit;
  ctx.strokeStyle='#fff';ctx.lineWidth=1.7;ctx.setLineDash([3,2]);ctx.beginPath();ctx.arc(x,y,r+5,0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
 }
}
function hideInspect(){$('inspect').hidden=true;selected=-1;paint()}
function inspect(i){
 selected=i;paused=true;
 $('iname').textContent=`${L('Sasso','Stone')} ${i+1} · ${tag(m.tp[i])} ⁄ ${names[m.tp[i]]}`;
 $('inspect').style.top=m.y[i]>.54*p.L?'10px':'auto';$('inspect').style.bottom=m.y[i]>.54*p.L?'auto':'10px';
 const g=obs.groups.find(g=>g.members.includes(i));
 let s=warming?L('Preparazione in corso. L’osservatore inizierà al passo zero.','Preparing the world. The observer starts at step zero.'):L('Fuori dai gruppi riconosciuti.','Outside the detected groups.');
 if(g){
  let comp=g.comp.map((v,k)=>v?tag(k)+' × '+Math.round(v*g.size):'').filter(Boolean).join(' · ');
  s=`${L('Gruppo','Group')} #${g.id} · ${g.size} ${L('sassi','stones')} · G${g.generation} · ${L('Cicli','Cycles')} ${g.cycles}<p>${comp}</p>`;
 }
 if(!warming)s+=`<p>${L('Gruppi all’ultima lettura, passo','Groups as of the last reading, step')} ${num((obs.stats.readings-1)*p.ogni)}. ${L('Il tratteggio bianco indica il sasso selezionato.','The white dashed outline marks the selected stone.')}</p>`;
 $('idesc').innerHTML=s;$('inspect').hidden=false;update();paint();
}
c.onclick=e=>{
 const b=c.getBoundingClientRect(),x=p.L*(e.clientX-b.left)/b.width,y=p.L*(e.clientY-b.top)/b.height;let best=Infinity,k=0;
 for(let i=0;i<p.N;i++){let d=diff(m.x[i]-x,p.L)**2+diff(m.y[i]-y,p.L)**2;if(d<best){best=d;k=i}}
 inspect(k);
};
c.onkeydown=e=>{if(['ArrowRight','ArrowLeft','Enter'].includes(e.key)){e.preventDefault();inspect(selected<0?0:mod(selected+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0),p.N))}};
$('hide').onclick=hideInspect;$('rings').onchange=$('letters').onchange=paint;
function enlarge(){const full=$('world').classList.toggle('full');document.body.classList.toggle('enlarged',full);
 $('full').innerHTML=icon(full?'close':'expand');$('full').title=full?L('Riduci','Shrink'):L('Ingrandisci','Expand');$('full').setAttribute('aria-label',$('full').title);paint()}
$('full').onclick=enlarge;
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open){if(selected>=0)hideInspect();else if(document.body.classList.contains('enlarged'))enlarge()}});
new ResizeObserver(paint).observe(c);
function explain(i,j){
 const x=A[i*p.K+j],sign=(x>0?'+':'')+num(x,3);
 return L(`${tag(i)} ${x>0?'è attratto da':x<0?'è respinto da':'è neutro verso'} ${tag(j)} (${sign})`,`${tag(i)} ${x>0?'is attracted to':x<0?'is repelled by':'is neutral towards'} ${tag(j)} (${sign})`);
}
function pick(k){
 cell=k;const i=Math.floor(k/p.K),j=k%p.K;
 $('pairText').textContent=explain(i,j)+'. '+(i===j?L('Interazione tra sassi dello stesso tipo.','Interaction between stones of the same type.'):explain(j,i)+'.');
 for(let b of $('matrix').querySelectorAll('button')){b.classList.toggle('pick',+b.dataset.k===k);b.setAttribute('aria-pressed',String(+b.dataset.k===k))}
}
function matrix(){
 const K=p.K,chip=i=>`<div class="matrixkey"><span class="chip" style="background:${palette[i]}">${tag(i)}</span></div>`;
 let html='<div class="matrixkey"></div>',colors='';
 for(let i=0;i<K;i++){
  html+=chip(i);colors+=`<span><i style="background:${palette[i]}"></i>${tag(i)} ${names[i]}</span>`;
 }
 for(let i=0;i<K;i++){
  html+=chip(i);
  for(let j=0;j<K;j++){
   let k=i*K+j,v=A[k],z=Math.abs(v),col=v>0?[2,128,119]:[182,68,57];
   col=col.map((x,h)=>Math.round([48,63,79][h]*(1-z)+x*z));
   html+=`<button data-k="${k}" aria-label="${explain(i,j)}" title="${explain(i,j)}" style="background:rgb(${col.join(',')})">${v===0?'0':(v>0?'+':'−')+(K<6?Math.abs(v).toFixed(1).replace('.',it?',':'.'):'')}</button>`;
  }
 }
 $('matrix').style.gridTemplateColumns=`repeat(${K+1},minmax(0,1fr))`;
 $('matrix').innerHTML=html;$('key').innerHTML=colors;
 $('range').textContent=L(`Sotto ${num(p.beta)} tutti i sassi si respingono. Tra ${num(p.beta)} e 1 vale la tabella. Oltre 1 non interagiscono.`,`Below ${num(p.beta)} all stones repel. From ${num(p.beta)} to 1 the table applies. Beyond 1 there is no interaction.`);
 $('matrixLabel').textContent=`${p.K} × ${p.K}`;
 for(let b of $('matrix').querySelectorAll('button')){b.setAttribute('aria-label',b.textContent+' · '+b.title);b.onclick=()=>pick(+b.dataset.k)}
 pick(cell<A.length?cell:1);
}
let lastTime=0;
function update(){
 const s=obs.stats,b=m.budget(),time=warming?p.warm:p.epoca,validation=phase==='validation';
 $('run').textContent=finished?L('Fine','Done'):paused?L('Pausa','Paused'):warming?L('Preparazione','Warm-up'):L('In corso','Live');
 $('run').classList.toggle('paused',paused);
 $('epoch').textContent=keys[mode]+' · '+(validation?L('Mondo ','World '):L('Epoca ','Epoch '))+(index+1)+(validation?'/16':'/8');
 $('clock').textContent=`${warming?'~ ':''}${num(m.t)}/${num(time)}`;
 $('progress').style.width=(100*m.t/time)+'%';
 $('progress').style.background=warming?'#ffd39e':'';
 const label=finished?L('Ripeti','Replay'):paused?L('Avvia','Play'):L('Pausa','Pause');
 if($('pause').textContent!==label)$('pause').innerHTML=icon(paused?'play':'pause')+label;
 $('step').disabled=finished;
 for(const k of ['groups','divisions','fusions'])$(k).textContent=warming?'—':s[k];
 $('cycles').innerHTML=(warming?'—':s.cycles)+`<small> / ${p.cicli}</small>`;
 $('obsNote').textContent=warming?L(`I primi ${num(p.warm)} passi preparano il mondo. Poi il conteggio parte da zero.`,`The first ${num(p.warm)} steps prepare the world. Counting then starts at zero.`):L(`Gruppi di almeno ${p.minsz} sassi all’ultima lettura. Divisioni e fusioni dall’inizio della prova. Un ciclo richiede che una figlia cresca, somigli alla madre e si divida a sua volta.`,`Groups of at least ${p.minsz} stones at the last reading. Splits and mergers since the run began. A cycle requires a daughter to grow, resemble its mother and split again.`);
 $('candidate').hidden=warming||s.cycles<p.cicli;
 $('candidate').textContent=L('Raggiunta la soglia in questo mondo. Serve una verifica in mondi nuovi.','Threshold reached in this world. Test in fresh worlds before drawing conclusions.');
 for(let [k] of sizes)$(k).textContent=warming&&k!=='T'?'—':val(b[k]);
 $('axis').textContent=`${s.orientationN?num(s.orientationSum/s.orientationN):'—'} · ${s.orientationN}`;
 const residual=Math.abs(b.err)/Math.max(1,Math.abs(b.W),Math.abs(b.Q));
 $('balanceAlert').hidden=warming||residual<.01;
 if(!$('balanceAlert').hidden)$('balanceAlert').textContent=L('Controllo numerico. Il residuo supera l’1% del maggiore tra 1, |W| e |Q|. Prova un passo più piccolo e verifica la convergenza.','Numerical check. The residual exceeds 1% of the largest of 1, |W| and |Q|. Try smaller time steps and check convergence.');
 lastTime=performance.now();
}
function context(){
 const real=phase==='validation',q=entries.filter(a=>a.phase==='validation'),hits=q.filter(r=>r.stats.cycles>=p.cicli).length;
 $('modeNote').textContent=(mode<2?L('Ogni coppia sente forze uguali e opposte. ','Each pair feels equal and opposite forces. '):L('Un colore può inseguirne un altro che lo respinge. ','One colour can chase another that pushes it away. '))+(real?L('Tabella fissa durante la verifica.','The table stays fixed during testing.'):mode%2?L('Tra le epoche il programma tiene solo le tabelle con punteggio uguale o migliore.','Between epochs the program keeps only tables that match or beat its previous score.'):L('Tra le epoche la tabella cambia a caso, senza usare il punteggio.','Between epochs the table changes at random, ignoring the score.'));
 $('seed').textContent=`${p.N} ${L('sassi · seme','stones · seed')} ${base}`;
 $('series').textContent=real?L(`Tabella fissa. Mondi conclusi ${q.length}/16. In ${hits} il massimo ha raggiunto almeno ${p.cicli} cicli consecutivi.${finished?(hits>=8?' Candidata da sottoporre a controlli indipendenti.':' Soglia di 8 mondi non raggiunta.'):''}`,`Fixed table. Completed ${q.length}/16 worlds. In ${hits} the longest run reached at least ${p.cicli} consecutive cycles.${finished?(hits>=8?' Candidate for independent checks.':' Below the threshold of 8 worlds.'):''}`):L('Dopo 8 epoche il programma blocca l’ultima tabella accettata e la verifica in 16 mondi nuovi. Puoi anche bloccare subito la tabella visibile.','After 8 epochs the program freezes the last accepted table and tests it in 16 fresh worlds. You can also freeze the visible table now.');
 $('seriesNote').textContent=L('Cambiare condizione o parametri avvia una nuova serie. Esporta prima i dati che vuoi conservare. Le misure e i parametri restano nel browser.','Changing conditions or settings starts a new series. Export any data you want to keep first. Measurements and settings stay in your browser.');
 $('freeze').disabled=real;
 document.querySelectorAll('.mode').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.index===mode)));
}
function setup(){
 m=new World(p,A,base+(phase==='search'?81:100+index));obs=new MimObserver(p);warming=p.warm>0;
 if(!warming)obs.read(m);
 selected=-1;$('inspect').hidden=true;finished=false;matrix();context();update();paint();
}
let freezeAt=null;
function markEpoca(){document.querySelectorAll('[data-epoca]').forEach(b=>{const on=+b.dataset.epoca===p.epoca;b.setAttribute('aria-pressed',String(on));b.classList.toggle('active',on)})}
function reset(){
 markEpoca();
 phase='search';entries=[];index=0;kept=table(p.K,mode<2,base);best=null;A=kept.slice();freezeAt=null;setup();
}
function freeze(manual){
 if(manual){freezeAt={index,t:m.t,warming};kept=A.slice()}
 phase='validation';index=0;A=kept.slice();setup();
}
function collect(){
 return {phase,index,seed:m.seed,A:Array.from(A),warming,step:m.t,stats:{...obs.stats},events:obs.events.slice(),budget:warming?null:m.budget()};
}
function end(){
 let row=collect();
 entries.push(row);
 if(phase==='search'){
  let key=score(obs.stats);
  row.kept=mode%2===0||best===null||accept(key,best);
  if(row.kept){kept=A;best=key}
  if(++index===8){freeze(false);return}
  A=mutate(kept,p.K,mode<2,p.caselle,base+index);
 }else{
  if(index===15){finished=true;paused=true;context();update();return}
  index++;
 }
 setup();
}
function advance(){
 m.step();
 if(warming){if(m.t===p.warm){m.resetBudget();obs.read(m);warming=false;update()}return}
 if(m.t%p.ogni===0)obs.read(m);
 if(m.t===p.epoca)end();
}
function replay(){if(finished)entries.pop();setup()}
function tick(){
 if(!paused&&!$('modal').open&&!document.hidden){
  let start=performance.now(),steps=[2,4,16,500][speed];
  for(let h=0;h<steps&&!paused;h++){advance();if(performance.now()-start>10)break}
  if(performance.now()-lastTime>105)update();
  paint();
 }
 requestAnimationFrame(tick);
}
function setSpeed(n){speed=n;document.querySelectorAll('[data-speed]').forEach(b=>{b.setAttribute('aria-pressed',String(+b.dataset.speed===n));b.classList.toggle('active',+b.dataset.speed===n)})}
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.speed));
document.querySelectorAll('[data-epoca]').forEach(b=>b.onclick=()=>{const n=+b.dataset.epoca;p={...p,epoca:Math.max(p.ogni,Math.round(n/p.ogni)*p.ogni)};reset()});
document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{if(mode===+b.dataset.index)return;mode=+b.dataset.index;reset()});
$('pause').onclick=()=>{if(finished)replay();hideInspect();paused=!paused;update()};
$('step').onclick=()=>{paused=true;hideInspect();let n=warming?Math.min(p.ogni,p.warm-m.t):p.ogni-m.t%p.ogni;while(n-->0&&!finished)advance();update();paint()};
$('replay').onclick=replay;$('restart').onclick=reset;
$('freeze').onclick=()=>freeze(true);
$('reshuffle').onclick=()=>{base=1+(crypto.getRandomValues(new Uint32Array(1))[0]%2000000000);reset()};
$('save').onclick=()=>{
 const obj={version:'Memeemmes 2',condition:keys[mode],symmetric:mode<2,selection:!!(mode%2),p,base,freezeAt,completed:entries,current:finished?null:collect(),finished};
 const u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'})),a=document.createElement('a');
 a.href=u;a.download=`memeemmes2-${keys[mode]}-${base}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)
};

const fields=[
 [L('Mondo e forze','World and forces')],
 ['base',1,2000000000,1,L('Seme iniziale','Starting seed'),L('Identifica tabella e mondi. Per il pilota usa 862000, 863000, …, 869000.','Identifies the table and worlds. Pilot seeds are 862000, 863000, …, 869000.')],
 ['N',60,2000,1,L('Numero di sassi','Stones'),L('Il numero resta costante. Più sassi sullo stesso piano aumentano gli incontri.','The count stays fixed. More stones in the same space increase encounters.')],
 ['K',2,8,1,L('Colori','Colours'),L('I tipi sono distribuiti il più uniformemente possibile. Ogni nuovo colore aggiunge una riga e una colonna.','Types are distributed as evenly as possible. Each extra colour adds a row and a column.')],
 ['L',12,60,1,L('Lato del piano','Side length'),L('In unità del raggio di interazione. Un lato maggiore riduce la densità.','In units of interaction range. A longer side reduces density.')],
 ['forza',0,20,.1,L('Forza','Force'),L('Moltiplica tutte le spinte e attrazioni, inclusa la repulsione ravvicinata.','Scales all pushes and pulls, including short-range repulsion.')],
 ['beta',.1,.7,.01,L('Nucleo repulsivo','Repulsive core'),L('Sotto questa distanza tutti si respingono. Tra qui e 1 la forza segue un profilo triangolare.','Below this distance all repel. From here to 1 the force follows a triangular profile.')],
 ['inerzia',.01,.2,.01,L('Tempo di dimezzamento','Velocity half-life'),L('Quanto tempo impiega il solo attrito a dimezzare la velocità.','Time for drag alone to halve speed.')],
 ['rumore',0,1,.001,L('Rumore','Noise'),L('Agitazione casuale. Ogni componente riceve rumore gaussiano di deviazione standard pari a questo valore per √Δt. A zero Q/T non è definito.','Random agitation. Each component gets Gaussian noise with this amplitude times √Δt as its standard deviation. At zero, Q/T is undefined.')],
 ['dt',.005,.025,.001,L('Passo temporale Δt','Time step Δt'),L('Tempo fisico simulato per passo. Cambiarlo modifica la durata e può cambiare temperatura e precisione.','Model time per step. Changing this affects duration and can change temperature and accuracy.')],
 [L('Ricerca delle tabelle','Table search')],
 ['warm',0,5000,1,L('Passi di preparazione','Warm-up steps'),L('Si lasciano interagire i sassi prima di azzerare il bilancio e iniziare le letture.','Stones interact before the energy tally is reset and readings start.')],
 ['epoca',500,2000000,1,L('Passi su ogni regola','Steps on each rule'),L('Per quanti passi il mondo resta sulla stessa tabella prima di passare alla successiva (la durata di un’epoca, dopo la preparazione). Deve essere un multiplo dell’intervallo di lettura.','How many steps the world stays on the same table before moving to the next (the length of an epoch, after warm-up). Must be a multiple of the reading interval.')],
 ['caselle',0,64,1,L('Coefficienti cambiati','Coefficients changed'),L('Quante voci indipendenti si estraggono di nuovo per epoca, fino al numero disponibile. Con zero la tabella resta fissa.','Independent entries redrawn each epoch, up to the number available. Zero freezes the table.')],
 [L('Osservatore · nessun effetto sulle forze','Observer · no effect on forces')],
 ['minsz',3,100,1,L('Dimensione minima','Minimum size'),L('Numero minimo di sassi collegati per riconoscere un gruppo.','Fewest connected stones that count as a group.')],
 ['rb',.1,.9,.01,L('Distanza di contatto','Contact distance'),L('Due sassi sono vicini se distano meno di questa soglia. Basta una catena di vicini per formare un gruppo.','Stones closer than this distance are neighbours. A chain of neighbours can make a group.')],
 ['ogni',5,200,1,L('Intervallo di lettura','Reading interval'),L('Passi fra due osservazioni. Aumentandoli si possono perdere eventi rapidi.','Steps between observations. Larger gaps can hide brief events.')],
 ['quota',.1,.5,.01,L('Taglia minima di ogni figlia','Minimum daughter fraction'),L('Frazione della taglia materna, per esempio 0,20 equivale al 20%.','Fraction of mother size, for instance 0.20 means 20%.')],
 ['durata',1,30,1,L('Persistenza','Persistence'),L('Intervalli completi durante i quali entrambe le figlie devono restare riconoscibili e separate.','Full intervals for which both daughters must remain identifiable and separate.')],
 ['crescita',0,2,.01,L('Crescita richiesta','Required growth'),L('Aumento rispetto alla nascita prima della divisione successiva. 0,40 significa +40%.','Increase from birth before the next split. 0.40 means +40%.')],
 ['simil',0,1,.01,L('Somiglianza dei colori','Colour similarity'),L('Coseno tra le composizioni di madre e figlia. 1 indica proporzioni identiche. Non considera la forma.','Cosine between the colour compositions of mother and daughter. 1 means identical proportions. Shape is excluded.')],
 ['cicli',1,8,1,L('Cicli consecutivi','Consecutive cycles'),L('Soglia di segnalazione per un mondo. Non influenza il moto né interrompe la prova.','Reporting threshold in a world. It never changes motion or stops a trial.')]
];
function modal(name,body,end){
 $('modalName').textContent=name;$('content').innerHTML=body;$('bottom').innerHTML=end;
 $('modal').showModal();$('modal').scrollTop=0;
}
$('dismiss').onclick=()=>$('modal').close();
$('settings2').onclick=$('settings').onclick=()=>{
 const body=fields.map(([id,min,max,step,label,description])=>min==null?`<h3>${id}</h3>`:`<div class="entry"><label for="p-${id}">${label}<small>${description}</small></label><input id="p-${id}" type="number" step="${step}" min="${min}" max="${max}" required value="${id==='base'?base:p[id]}"></div>`).join('');
 modal(L('Parametri','Settings'),`<p>${L('Unità ridotte. Le modifiche avviano una nuova serie. Le velocità di visualizzazione cambiano solo il ritmo sullo schermo.','Reduced units. Applying changes starts a new series. Playback speeds affect only the pace on screen.')}</p><div class="buttons"><button type="button" class="action outline" id="preset1">${L('Pilota · 900','Pilot · 900')}</button><button type="button" class="action outline" id="preset2">${L('Estesa · 1.900','Large · 1,900')}</button></div>${body}`,`<div class="message" id="message" role="alert"></div><button class="action primary" type="submit">${L('Applica e ricomincia','Apply and restart')}</button>`);
 function preset(large){for(const [k,v] of Object.entries({...defaults,base:862000,...(large?{N:1900,K:7,L:39,caselle:12,epoca:40000}:{})}))$('p-'+k).value=v}
 $('preset1').onclick=()=>preset(false);$('preset2').onclick=()=>preset(true);
};
$('form').onsubmit=e=>{
 e.preventDefault();if(!$('p-base'))return;
 const q={};for(const k of Object.keys(defaults))q[k]=$('p-'+k).valueAsNumber;
 if(q.epoca%q.ogni){$('message').textContent=L('I passi su ogni regola devono essere divisibili per l’intervallo di lettura.','Steps on each rule must be divisible by the reading interval.');return}
 if(q.minsz>q.N){$('message').textContent=L('La taglia minima supera il numero di sassi.','Minimum size exceeds the stone count.');return}
 p=q;base=$('p-base').valueAsNumber;$('modal').close();reset();
};
const tbl=(titles,rows)=>`<div class="scroll"><table><thead><tr>${titles.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(a=>`<tr>${a.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
$('detail').onclick=()=>{
 const s=obs.stats;
 const ev=obs.events.slice(-40).reverse().map(e=>[num(e.read*p.ogni),'#'+e.parent,e.children.map(i=>'#'+i).join(' + '),e.parentSize+' → '+e.childrenSizes.join(' + '),e.generation,e.cycles]);
 const runs=entries.map(e=>[(e.phase==='search'?L('Epoca ','Epoch '):L('Mondo ','World '))+(e.index+1),e.seed,e.stats.divisions,e.stats.generation,e.stats.cycles,e.phase==='validation'?L('Fissa','Fixed'):e.kept?L('Tenuta','Kept'):L('Scartata','Rejected')]);
 modal(L('Registro delle prove','Run log'),`<p>${L('Letture','Readings')} ${s.readings} · ${L('Generazione massima','Highest generation')} ${s.generation} · ${L('Separazioni grezze','Raw splits')} ${s.rawSplits} · ${L('In attesa','Pending')} ${obs.pending.length}</p><p>${L('Una separazione grezza segnala almeno due gruppi successori. Solo le divisioni confermate contano. Una fusione indica che il nuovo gruppo ha almeno due predecessori riconosciuti.','A raw split has at least two successor groups. Only confirmed splits count. A merger means a new group has at least two recognised predecessors.')}</p>
 <h3>${L('Divisioni confermate nella prova attuale','Confirmed splits in this run')}</h3>
 ${ev.length?tbl(L(['Passo','Madre','Figlie','Taglie alla divisione','Gen.','Cicli'],['Step','Mother','Daughters','Sizes at split','Gen.','Cycles']),ev):L('Ancora nessuna.','None so far.')}<p>${L('Ultimi 40 eventi. Il passo è quello della conferma. I numeri con # identificano i gruppi in questa prova.','Last 40 events. The step marks confirmation. Numbers with # identify groups within this run.')}</p>
 <h3>${L('Prove completate','Completed runs')}</h3>${runs.length?tbl(L(['Prova','Seme','Divisioni','Gen. max','Cicli max','Tabella'],['Trial','Seed','Splits','Max gen.','Max cycles','Table']),runs):L('Nessuna prova conclusa.','No completed trials.') }`,`<button type="button" id="logExport" class="action primary">${icon('download')} ${L('Esporta tutto','Export all')}</button>`);
 $('logExport').onclick=()=>$('save').click();
};
for(const [id,target] of [['theory','guide-energy'],['goGuide','guide-watch']]){
 $(id).onclick=e=>{e.preventDefault();$(target).open=true;$(target).scrollIntoView()}
}


function showExample(){
 const words=L([
 ['Un gruppo di 25','Gli otto sassi con il bordo bianco fanno ancora parte del gruppo iniziale.'],
 ['Prima divisione','Nascono due gruppi di 8 e 17. Seguiamo quello di 8.'],
 ['Da 8 a 17','Il gruppo seguito acquisisce altri 9 sassi. Conserva tutti gli 8 iniziali.'],
 ['Seconda divisione','Si formano due gruppi di 8 e 9. Gli 8 sassi iniziali sono tutti nel gruppo di 9.'],
 ['Un ciclo confermato','Dopo 250 passi i gruppi sono ancora distinti, con 13 e 8 sassi. Il secondo ciclo non arriva.']
 ],[
 ['One group of 25','The eight white-rimmed stones still belong to the initial group.'],
 ['First split','Two groups form, of 8 and 17. Follow the smaller one.'],
 ['From 8 to 17','The group picks up 9 other stones and retains all 8 original members.'],
 ['Second split','Two groups of 8 and 9 form. All 8 original stones stay in the group of 9.'],
 ['One cycle confirmed','After 250 steps two distinct groups remain, of 13 and 8. A second cycle never follows.']
 ]);
 const frames=recordedSplit.map(([step,stones],k)=>{
  let points='',rims='',links='';
  for(let i=0;i<stones.length;i++)for(let j=0;j<i;j++){
   const [,ax,ay]=stones[i],[,bx,by]=stones[j];
   if(Math.hypot(ax-bx,ay-by)<.45)links+='<line x1="'+(100+76*ax)+'" y1="'+(105+76*ay)+'" x2="'+(100+76*bx)+'" y2="'+(105+76*by)+'" stroke="#84a9be" stroke-width="1.7"/>';
  }
  for(const [id,x,y,t,initial,group] of stones){
   let a=(100+x*76).toFixed(2),b=(105+y*76).toFixed(2);
   points+=`<circle cx="${a}" cy="${b}" r="8.3" fill="${palette[t]}"><title>${L('Sasso','Stone')} ${id+1} · ${tag(t)} · ${L('Gruppo','Group')} #${group}</title></circle>`;
   if(initial)rims+=`<circle class="outline8" cx="${a}" cy="${b}" r="9.4" pointer-events="none"/>`;
  }
  return `<figure><svg viewBox="0 0 200 198" role="img" aria-label="${L('Passo','Step')} ${step}. ${words[k][1]}"><text x="11" y="19">${L('Passo','Step')} ${num(step)}</text>${links}${points}${rims}</svg><figcaption><b>${words[k][0]}</b>${words[k][1]}</figcaption></figure>`;
 });
 $('example').innerHTML=`<div class="sidehead"><h2>${L('Segui otto sassi attraverso due divisioni','Follow eight stones through two splits')}</h2><span class="label">${L('Caso registrato','Recorded case')} · D · 862107</span></div>
 <p class="desc caption">${L('Queste istantanee vengono dalla prima prova di verifica con un ciclo, in ordine di linea e di seme. Ogni riquadro mostra solo i gruppi indicati, ricentrati alla stessa scala. Le linee collegano sassi distanti meno di 0,45. Mostrano come si riconosce un gruppo, senza creare legami.','These snapshots come from the first validation run with a cycle, in line and seed order. Each frame shows only the groups under discussion, recentred at the same scale. Lines join neighbours less than 0.45 apart. They show how the observer identifies a group. They create no bonds.')}</p>
 <label class="tooltoggle"><input id="mark8" type="checkbox" checked>${L('Bordo bianco sugli otto sassi iniziali','Outline the eight initial stones in white')}</label>
 <div class="stills" id="stills">${frames.join('')}</div>
 <p class="box caption">${L('<strong>Perché conta come un ciclo?</strong> Prima della seconda divisione, la somiglianza dei colori con la madre è 0,906 e supera di poco la soglia di 0,90. Le due nuove figlie, alla conferma, somigliano molto meno al gruppo da cui si sono separate, con valori di 0,637 e 0,753. Se rileggiamo lo stesso moto con una distanza di contatto di 0,40 o 0,50 invece di 0,45, il ciclo scompare.','<strong>Why does this count as a cycle?</strong> Before the second split, colour similarity to the mother reaches 0.906, just over the 0.90 threshold. The two new daughters at confirmation are less similar to the group they split from, scoring 0.637 and 0.753. Rereading the same motion at a contact distance of 0.40 or 0.50 instead of 0.45 removes this cycle.')}</p>`;
 $('mark8').onchange=()=>$('stills').classList.toggle('no8',!$('mark8').checked);
}
showExample();setSpeed(speed);reset();requestAnimationFrame(tick);
})();
