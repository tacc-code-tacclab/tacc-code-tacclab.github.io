'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],fmt=(v,n=1)=>v.toLocaleString('it-IT',{minimumFractionDigits:n,maximumFractionDigits:n});
const about=$('#about');
all('#info,.more').forEach(b=>b.onclick=()=>{about.showModal();about.scrollTop=0});
all('#about a:not([download])').forEach(a=>{a.target='_blank';a.rel='noopener'});
const notes=[
[10,'Moroni e Semprini','Necropoli · versante orientale','Fra 1967 e 1968 emersero due sepolture nel podere Semprini. Nel 1969 dodici trincee nel podere Moroni portarono alla luce altre 37 tombe a cremazione. La vicinanza fra alcune deposizioni e le somiglianze dei corredi suggeriscono piccoli gruppi funerari.','La superficie oggi è piuttosto regolare. I limiti della necropoli restano incerti. I piccoli gruppi riconosciuti dagli archeologi si basano sulla distribuzione dei corredi e dei pozzetti, dettagli che la carta altimetrica non può restituire.'],
[11,'Le Pegge','Necropoli · pendio orientale','Nel 1970 gli archeologi individuarono fondazioni in pietra a secco sopra 24 tombe a cremazione. Il pozzetto circolare della tomba 3 misurava 85 cm di diametro e 1,35 m di profondità. Un grande recipiente in terracotta custodiva l’ossuario.','Qui la pendenza varia molto entro poche decine di metri. Fra strutture sovrapposte, strada e pendenza, attribuire ogni discontinuità alle sepolture sarebbe particolarmente incerto.'],
[25,'Lavatoio','Necropoli · Campo del Tesoro','La scheda comunale riporta 119 sepolture a cremazione. In alcuni casi i ciottoli rivestivano il pozzetto o formavano un piccolo tumulo. Proprio una copertura rialzata, se conservata, potrebbe lasciare un segno in superficie.','Il catalogo descrive un’area esplorata solo in parte. L’aspetto del rilievo attuale dipende anche da erosione, lavorazioni e scavi. La mancanza di un rilievo visibile non permette di escludere altre deposizioni.'],
[35,'Lippi','Necropoli · Sotto la Rocca','Gli scavi dalla fine dell’Ottocento hanno documentato centinaia di tombe. Le deposizioni comprendono pozzetti, grandi recipienti e casse di legno. Alcune avevano un tumulo in terra con un segnacolo di pietra. Nel 2006 la tomba doppia 40 e 40bis ha restituito due deposizioni femminili della fine dell’VIII secolo a.C.','La notevole variabilità della profondità dei depositi rende difficile collegare il terreno moderno a ciò che si conserva sotto. Il settore VE36, appartenente probabilmente alla stessa necropoli, è stato usato solo in una prova alternativa.'],
[22,'Pian del Monte','Il Doccio · abitato','I lavori agricoli del 1969 misero in luce tre fondi di capanna. La scheda comunale riporta lunghezze fino a 40 m e larghezze fino a 6 m. Ceramiche, attrezzi per la tessitura e resti animali documentano attività quotidiane nella prima età del Ferro.','Il pianoro domina le aree funerarie. Il dislivello è leggibile nella sezione del paesaggio. La sua posizione aiuta a distinguere il centro abitato dai versanti usati per le sepolture.'],
[39,'Brardi e Fornace','Abitato · più fasi','Le ricerche del 1962 e le ricognizioni del 2009–10 hanno segnalato un fondo di capanna e concentrazioni di ceramica. Intonaco e argilla cotta sostengono l’ipotesi di un nucleo abitato villanoviano. È presente anche ceramica romana.','Nel 2016 le prospezioni geomagnetiche a Brardi rilevarono parti di strutture sepolte. È un esempio locale del contributo delle indagini geofisiche. Una struttura rilevata può avere molte funzioni e la datazione resta da verificare.'],
[45,'Cella Nera','Terrazzo fluviale · sepoltura','Il recupero di una tomba della prima età del Ferro è anteriore al 1954. La scheda VE45 riferisce anche di frammenti ceramici protostorici segnalati nel 2009. L’ipotesi di un sepolcreto più ampio rimane aperta.','Questo riferimento è esterno al test. La presenza di una sepoltura su terreno quasi piano dimostra perché un modello costruito sui versanti del colle potrebbe trascurare interi contesti del fondovalle.'],
[54,'Il Poggio','Villa Verucchio · età del Bronzo','Nel 2010 sono emersi un fossato perimetrale, due canali e tracce di una palizzata. La scheda archeologica distingue questo abitato dell’età del Bronzo dai materiali di età romana presenti nella stessa area.','Un fossato può circondare un abitato. Per interpretarlo contano la relazione con i piani di frequentazione e i materiali dello scavo. La notizia ottocentesca di Ghiarino è trattata separatamente nella sezione Paesaggio.']
];
const csvlink='https://comune.verucchio.rn.it/wp-content/uploads/2024/07/PSC-Archeo_Testo-01_Schedatura-delle-evidenze-storico-archeologiche.pdf#page=';
const dates=['23 mag','29 giu','17 lug','26 ago','10 set'];
const cv=$('#cv'),ctx=cv.getContext('2d'),sel=$('#layer'),m=$('#map'),slide=$('#slice'),month=$('#month');
const color=i=>i<4?'#a83c1d':'#123e38',badge=i=>'<span class="id '+(i<4?'red':'')+'">'+(i+1)+'</span>';
let data,profile,marks=[],w,h,cx=1680,cy=1430,k=1,tab='luoghi',chosen=-1,pts=true,split=false,grid=false,mode='rilievo',day=0,walk=100,frame=0,preset='hill',selectedCell=-1;
const img={},gai='https://servizigis.regione.emilia-romagna.it/arcgis/rest/services/public/VoloGAI1954/ImageServer/exportImage?bbox=773000,4874000,776000,4879000&bboxSR=7791&imageSR=7791&size=2400,4000&format=jpg&compressionQuality=94&interpolation=RSP_BilinearInterpolation&f=image';
function queue(){if(!frame)frame=requestAnimationFrame(render)}
function asset(id){
 if(!img[id]){
  const el=img[id]=new Image();el.onload=queue;el.onerror=()=>{el.broken=true;queue()};
  el.src=id==='gai'?gai:id[0]==='s'?id+'.png':id+'.webp';
 }
 return img[id]
}
function bound(){
 k=Math.min(4.5,Math.max(k,Math.max(.01,Math.min((w-30)/3000,(h-115)/5000))));
 cx=Math.max(0,Math.min(3000,cx));cy=Math.max(0,Math.min(5000,cy));queue()
}
function view(p){
 preset=p;
 if(p==='all'){cx=1500;cy=2500;k=Math.min((w-30)/3000,(h-94)/5000)}
 if(p==='hill'){cx=1640;cy=1430;k=Math.min(w/1710,h/1570)}
 if(p==='site'){cx=marks[chosen].x;cy=marks[chosen].y;k=Math.min(w/580,h/520)}
 if(p==='villa'){cx=2020;cy=3860;k=Math.min(w/1660,h/1720)}
 bound()
}
function size(){
 w=m.clientWidth;h=m.clientHeight;let r=Math.min(2,devicePixelRatio||1);
 cv.width=Math.round(w*r);cv.height=Math.round(h*r);ctx.setTransform(r,0,0,r,0,0);
 if(preset)view(preset);else bound()
}
const X=x=>w/2+(x-cx)*k,Y=y=>h/2+(cy-y)*k;
function zoom(f,a=w/2,b=h/2){
 preset='';let old=k;k*=f;bound();cx+=(a-w/2)*(1/old-1/k);cy-=(b-h/2)*(1/old-1/k);bound()
}
function render(){
 frame=0;ctx.clearRect(0,0,w,h);
 const id=mode==='sat'?'s'+day:mode;
 const base=asset(id),left=split?asset(mode==='oggi'?'volo':'oggi'):null;
 const fail=base.broken||left?.broken,loading=!base.naturalWidth||(left&&!left.naturalWidth);
 $('#state').hidden=!(fail||loading);
 $('#state').textContent=fail?'Livello non raggiungibile. Scegli un’altra carta o riprova più tardi.':'Caricamento della carta…';
 function paint(a){
  if(!a?.naturalWidth)return;
  ctx.imageSmoothingEnabled=mode!=='sat'||a!==base;
  ctx.drawImage(a,X(0),Y(5000),3000*k,5000*k);
 }
 paint(base);
 if(split){
  let cut=+slide.value*w/100;
  ctx.save();ctx.beginPath();ctx.rect(0,0,cut,h);ctx.clip();paint(left);ctx.restore();
  ctx.fillStyle='white';ctx.fillRect(cut-1.5,0,3,h);
 }
 if(grid){
  for(let [i,[n,total]] of data.support.entries()){
   let x=X(500*(i%6)),y=Y(5000-500*Math.floor(i/6)),s=500*k;
   ctx.fillStyle=n?'rgba(136,49,18,'+(.16+1.2*n/total)+')':'#fcfcf16b';ctx.fillRect(x,y,s,s);
   ctx.strokeStyle=i===selectedCell?'#111':'#123e3890';ctx.lineWidth=i===selectedCell?3:1;ctx.strokeRect(x,y,s,s);
   if(s>32&&n){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px Arial';ctx.fillStyle='white';ctx.fillText(fmt(100*n/total,0)+'%',x+s/2,y+s/2)}
  }
 }
 if(tab==='paesaggio'&&!grid){
  ctx.beginPath();for(let p of profile)ctx.lineTo(X(p[0]),Y(p[1]));
  ctx.strokeStyle='#fffff9';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#9a371e';ctx.lineWidth=2.5;ctx.stroke();
 }
 if(pts&&!grid)for(let i of [...marks.keys()].sort((a,b)=>+(a===chosen)-+(b===chosen))){
  let p=marks[i],x=X(p.x),y=Y(p.y),r=i===chosen?16:k<.2?9:13;
  ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color(i);ctx.shadowBlur=7;ctx.shadowColor='#122e2dbb';ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='white';ctx.lineWidth=i===chosen?3:2;ctx.stroke();ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+(r<11?11:13)+'px Arial';ctx.fillText(i+1,x,y+.5);
  if(k>.33||i===chosen){
   let left=[2,3,6].includes(i), label=notes[i][1],ww=ctx.measureText(label).width+14;
   if(left&&x-ww-r<0)left=false;else if(!left&&x+r+ww>w)left=true;
   let sx=left?x-r-ww-4:x+r+4;
   ctx.fillStyle=i===chosen?color(i):'#fffdf6ed';ctx.beginPath();ctx.roundRect(sx,y-12,ww,24,5);ctx.fill();
   ctx.fillStyle=i===chosen?'white':'#203c39';ctx.fillText(label,sx+ww/2,y+1)
  }
  ctx.restore()
 }
 if(tab==='paesaggio'&&!grid){
  const p=profile[walk];ctx.beginPath();ctx.arc(X(p[0]),Y(p[1]),6,0,Math.PI*2);ctx.fillStyle='#ffcd53';ctx.fill();ctx.strokeStyle='#182f2b';ctx.lineWidth=2;ctx.stroke()
 }
 let scale=[1000,500,250,100,50,25,10].find(t=>t*k<=Math.min(120,w*.22))||10;
 $('#scale').innerHTML='<i style="width:'+scale*k+'px"></i>'+scale+' m';
}
function layers(){
 if(img.gai?.broken)delete img.gai;sel.value=mode;$('#duo').setAttribute('aria-pressed',split);$('#points').setAttribute('aria-pressed',pts&&!grid);
 $('#split').hidden=!split;$('#season').hidden=mode!=='sat';
 $('#split label').textContent=mode==='oggi'?'Volo 1976–78':'Ortofoto 2023';
 $('#right').textContent=sel.selectedOptions[0].text;
 $('#when').textContent=dates[day]+' 2023';
 month.value=day;
 $('#legend').innerHTML=grid?'Terreni simili per quota e pendenza · Celle di 500 m':({
  rilievo:'Quota · 62 m<i></i>337 m',oggi:'Ortofoto a colori · Primavera 2023',volo:'Fotografia aerea · RER 1976–78',nir:'Infrarosso · Vegetazione in rosso',gai:'Volo GAI · 1954 · Servizio regionale',carta:'Carta del 1853 · Posizioni indicative',sat:'NDVI · 0<i style="background:linear-gradient(90deg,#9a633b,#e0b66a,#f7ebb8,#9ac085,#2f8e6d,#0d4344)"></i>0,9 · Grigio escluso'
 })[mode];
 $('#credit').textContent=mode==='sat'?'Copernicus Sentinel-2 · 2023':mode==='gai'?'IGMI-GAI · RER':'Regione Emilia-Romagna · CC BY 4.0';
 $('#grid').setAttribute('aria-pressed',grid);$('#grid').textContent=grid?'Torna al profilo del colle':'Mostra la griglia territoriale';
 if(!grid)$('#cell').textContent='';
 queue()
}
function panel(id,reset=true){
 tab=id;if(id!=='scheda')chosen=-1;
 if(grid){grid=false;layers()}
 all('#reading>section').forEach(s=>s.hidden=s.id!==id);
 all('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.panel===(id==='scheda'?'luoghi':id)));
 if(reset)$('#reading').scrollTop=0;
 if(id==='paesaggio'){mode='rilievo';split=false;pts=true;layers();view('hill')}
 if(id==='luoghi'&&reset)view('hill');
 history.replaceState(null,'',id==='scheda'?'#VE'+notes[chosen][0]:'#'+id);
 queue()
}
function site(i){
 chosen=i;let [id,name,tag,a,b]=notes[i],v=data.sites[id],vals=data.ndvi.map(d=>d[3+i]);
 let html='<button class="back">← Tutti i luoghi</button><span class="k">VE'+id+' · '+tag+'</span><h2>'+name+'</h2><p>'+a+'</p>';
 html+='<div class="box"><div class="pair"><b>'+fmt(v[3])+' m di quota</b><b>'+fmt(v[4])+'° di pendenza</b></div><small>Medie entro 35 m dal riferimento</small></div><p>'+b+'</p>';
 if(i<4)html+='<button class="call" data-go="verifica">Posizione nel test · '+data.results[0][0][0][i]+'ª su 10 →</button>';
 html+='<div class="downloads"><a href="'+csvlink+v[0]+'" target="_blank" rel="noopener">Scheda comunale ↗</a><button data-go="paesaggio">Paesaggio</button></div><h3>Vegetazione nel 2023</h3><p>NDVI mediano entro 35 m. Seleziona una data per aprire il relativo livello satellitare.</p>';
 html+=vals.map((v,j)=>'<button class="row" data-date="'+j+'">'+dates[j]+'<span style="width:49%;background:#e6e8db"><span style="display:block;height:9px;background:#256a57;width:'+Math.max(0,v*100)+'%"></span></span><b>'+fmt(v,2)+'</b></button>').join('');
 $('#scheda').innerHTML=html;
 pts=true;grid=false;panel('scheda');view('site');layers()
}
function scores(){
 const t=$('#model').selectedIndex,[[rank,hits,count,num],alt]=data.results[t],median=alt.slice().sort((a,b)=>a-b)[49];
 $('#scores').innerHTML='<div class="box"><strong>'+hits+' su 36</strong><div>confronti superati dal sito noto</div><div class="track"><div style="width:'+100*hits/36+'%"></div></div><div class="pair"><span>0</span><span>18 attesi per caso</span><span>36</span></div></div><div class="pair"><b>Necropoli esclusa</b><b>Posizione su 10</b></div>'+rank.map((r,i)=>'<button class="row" data-i="'+i+'">'+notes[i][1]+'<b>'+r+'ª →</b></button>').join('')+'<p>La prima posizione vale nove confronti superati, l’ultima zero. Cambiando le etichette nei gruppi, <b>'+fmt(count,0)+' su 10.000</b> combinazioni hanno ottenuto almeno questo risultato.</p><p>Su 100 selezioni alternative dei terreni di confronto, la mediana è <b>'+median+' su 36</b>. In '+alt.filter(n=>n>18).length+' prove il valore supera 18.</p>';
}
function trace(){
 const sx=p=>4+312*p[3]/profile[200][3],sy=p=>96-(p[2]-230)*.82,path=profile.map(p=>sx(p)+','+sy(p)).join(' ');
 const p=profile[walk];
 $('#profile').innerHTML='<polygon points="4,100 '+path+' 316,100" fill="#e6d2b3"/><polyline points="'+path+'" stroke="#933c20" fill="none" stroke-width="2"/><path stroke="#134239" stroke-dasharray="3 2" d="M'+sx(p)+' 4 V100"/><circle cx="'+sx(p)+'" cy="'+sy(p)+'" r="4" fill="#163d36"/>';
 $('#z').innerHTML='<span>'+fmt(p[3],0)+' / 928 m</span><b>Quota '+fmt(p[2])+' m</b>';queue()
}
function loadHash(){
 let v=location.hash.slice(1),i=notes.findIndex(n=>'VE'+n[0]===v.toUpperCase());
 if(i>=0)site(i);else if(['verifica','luoghi','paesaggio'].includes(v))panel(v);else view('hill')
}
function wire(){
 $('#list').innerHTML=notes.map(([id,n,t],i)=>'<button data-i="'+i+'">'+badge(i)+'<span><b>'+n+'</b><em>'+t+'</em></span></button>').join('');
 $('aside').onclick=e=>{
  let a=e.target.closest('button');if(!a)return;
  const d=a.dataset;
  if(d.panel||d.go)panel(d.panel||d.go);
  if(d.i!=null)site(+d.i);
  if(d.date!=null){mode='sat';day=+d.date;split=false;layers()}
  if(a.matches('.back'))panel('luoghi');
 };
 $('#model').onchange=scores;
 $('#grid').onclick=()=>{grid=!grid;mode='rilievo';split=false;selectedCell=-1;layers();view(grid?'all':'hill');if(grid)$('#cell').textContent='Tocca un quadrato per vedere il conteggio. Lo zero indica un terreno diverso dai quattro siti.'};
 $('#villa').onclick=()=>{mode='volo';split=true;grid=false;slide.value=50;layers();view('villa')};
 $('#walk').oninput=e=>{walk=+e.target.value;if(grid||preset!=='hill'){grid=false;split=false;mode='rilievo';layers();view('hill')}trace()};
 sel.onchange=()=>{mode=sel.value;grid=false;if(mode==='sat')split=false;layers()};
 $('#duo').onclick=()=>{if(mode==='sat')mode='rilievo';split=!split;grid=false;layers()};
 $('#points').onclick=()=>{if(grid){grid=false;pts=true}else pts=!pts;layers()};
 slide.oninput=queue;month.oninput=e=>{day=+e.target.value;layers()};
 $('#all').onclick=()=>view('all');$('#hill').onclick=()=>view('hill');$('#plus').onclick=()=>zoom(1.6);$('#minus').onclick=()=>zoom(1/1.6);
 const ptr=new Map();let tap=null;
 function pos(e){let b=cv.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]}
 function mid(){let [a,b]=ptr.values();return !b?[...a,0]:[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]}
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,pos(e));tap=ptr.size===1?pos(e):null};
 cv.onpointermove=e=>{
  if(!ptr.has(e.pointerId))return;
  let [x,y,d]=mid(),[a,b]=pos(e);ptr.set(e.pointerId,[a,b]);let [u,v,l]=mid();
  if(tap&&Math.hypot(a-tap[0],b-tap[1])>5)tap=null;
  if(d>3&&l>3)zoom(l/d,x,y);
  preset='';cx-=(u-x)/k;cy+=(v-y)/k;bound()
 };
 cv.onpointerup=e=>{
  ptr.delete(e.pointerId);if(!tap)return;
  const [a,b]=tap;tap=null;
  if(grid){
   let x=(a-w/2)/k+cx,y=cy-(b-h/2)/k;
   if(x<0||x>=3000||y<=0||y>5000)return;
   selectedCell=Math.floor(x/500)+6*Math.floor((5000-y)/500);
   let [n,total]=data.support[selectedCell];
   $('#cell').textContent=n+' su '+total+' punti con quota e pendenza simili ('+fmt(n*100/total)+'%).';queue();return
  }
  if(!pts)return;
  let best=22,idx=-1;
  marks.forEach((p,i)=>{let d=Math.hypot(a-X(p.x),b-Y(p.y));if(d<best){best=d;idx=i}});
  if(idx>=0)site(idx)
 };
 cv.onpointercancel=e=>{ptr.delete(e.pointerId);tap=null};
 cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-Math.min(1,Math.max(-1,e.deltaY*(e.deltaMode?.045:.0018)))),...pos(e))},{passive:false});
 cv.onkeydown=e=>{let d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(d){e.preventDefault();preset='';cx+=d[0]*80/k;cy+=d[1]*80/k;bound()}else if(e.key==='+'||e.key==='=')zoom(1.6);else if(e.key==='-')zoom(1/1.6);else if(e.key==='Home')view('all')};
 addEventListener('hashchange',loadHash);new ResizeObserver(size).observe(m)
}
Promise.all(['risultati.json','profilo.json'].map(f=>fetch(f).then(r=>r.json()))).then(([d,p])=>{
 data=d;profile=p;marks=notes.map(([id])=>({x:data.sites[id][1],y:data.sites[id][2]}));
 wire();scores();trace();layers();size();loadHash()
}).catch(e=>{$('#state').textContent='Dati non disponibili. Ricarica la pagina.';console.error(e)});
