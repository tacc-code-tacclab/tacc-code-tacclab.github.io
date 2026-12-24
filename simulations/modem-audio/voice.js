'use strict';
// Radiolina V4.2 · note vocali tra due dispositivi fermi.
// Modem separato dai 16 toni degli SMS. Tutti i tempi sono in campioni a 12 kHz.
const VoiceLink = (() => {
  const RATE=12000, LEAD=9600, GAP=960, TAIL=3360;
  const N=240, GUARD=120, STEP=N+GUARD, CARRIERS=96, ROWS=24;
  const SLOT=GAP+STEP*(ROWS+1), CHUNK=132, BITS=1152;
  const count=n=>Math.ceil(n/CHUNK), groups=n=>Math.ceil(n/100);
  // Interlaccia le colonne di più matrici per distribuire perdite consecutive.
  // Al massimo 100 dati e 25 riserve per matrice, anche per note di 120 s.
  const total=n=>n+groups(n)*Math.ceil(n/(4*groups(n)));
  const width=(n,g)=>Math.ceil((n-g)/groups(n));
  const duration=(bytes,locked)=>(LEAD+SLOT*total(count(bytes+2+(locked?44:0)))+TAIL)/RATE;
  const floats=n=>new Float32Array(n);
  const bytes=n=>new Uint8Array(n);

  // Un codice convoluzionale K=7 (171,133 ottali). L'ultimo byte nullo
  // riporta il registro a zero. Il ricevitore conserva l'affidabilità dei bit.
  const sign=Int8Array.from({length:128},(_,x)=>{
    let a=1;while(x){a=-a;x&=x-1}return a
  });
  const a=sign.map((_,x)=>sign[x&0x79]), b=sign.map((_,x)=>sign[x&0x5b]);
  function encodeBits(raw){
    const out=new Int8Array(BITS*2);
    for(let i=0,state=0;i<BITS;i++){
      state=((state<<1)|((raw[i>>3]>>(7-(i&7)))&1))&127;
      out[2*i]=a[state];out[2*i+1]=b[state];
    }
    return out;
  }
  function viterbi(soft){
    const path=bytes(BITS*64), out=bytes(BITS/8);
    let s=floats(64).fill(-1e9),t=floats(64);s[0]=0;
    for(let i=0;i<BITS;i++){
      const u=soft[2*i],v=soft[2*i+1];
      for(let k=0;k<64;k++){
        const prev=k>>1, score=u*a[k]+v*b[k];
        const left=s[prev]+score, right=s[prev+32]-score;
        if(left>=right){t[k]=left;path[64*i+k]=prev}
        else {t[k]=right;path[64*i+k]=prev+32}
      }
      const tmp=s;s=t;t=tmp;
    }
    for(let i=BITS-1,k=0;i>=0;i--){
      out[i>>3]|=(k&1)<<(7-(i&7));k=path[i*64+k];
    }
    return out;
  }
  // Interlacciamento e polarità deterministici per distribuire i disturbi.
  // Non costituiscono cifratura. La password attiva AES-GCM prima del modem.
  let seed=0x75e43b92;
  function prng(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0}
  const order=Uint16Array.from({length:BITS*2},(_,i)=>i);
  for(let i=order.length-1;i>0;i--){
    const j=prng()%(i+1),k=order[j];order[j]=order[i];order[i]=k;
  }
  const mask=Int8Array.from(order,()=>prng()&1?1:-1);
  // 96 portanti da 700 a 5450 Hz, fasi differenziali, prefisso ciclico da 10 ms.
  // Calcolo pigro per non far pesare il modem vocale sulla modalità SMS.
  let re,im;
  function prepare(){
    if(re)return;
    re=floats(STEP*CARRIERS);im=floats(STEP*CARRIERS);
    for(let k=0;k<CARRIERS;k++){
      const phase=2*Math.PI*prng()/4294967296;
      for(let i=0;i<STEP;i++){
        const x=2*Math.PI*(14+k)*(i-GUARD)/N+phase;
        re[k*STEP+i]=Math.cos(x);im[k*STEP+i]=Math.sin(x);
      }
    }
  }
  // Segnali di sincronizzazione a frequenza crescente e decrescente.
  const LEN=360, SWEEP=240, BEGIN=LEAD-2*GAP;
  const up=Float32Array.from({length:LEN},(_,i)=>{
    const x=i/RATE;
    return Math.sin(2*Math.PI*(800+2100*i/LEN)*x)*Math.min(1,i/18,(LEN-1-i)/18)
  });
  const down=up.slice().reverse(), power=up.reduce((s,x)=>s+x*x,0);
  function putMark(samples,offset,mark){
    for(let i=0;i<LEN;i++)samples[offset+i]=mark[i]*.32;
  }
  function modulate(samples,start,raw){
    putMark(samples,start,up);
    const bits=encodeBits(raw),phase=new Int8Array(CARRIERS).fill(1);
    let p=0,base=start+GAP;
    for(let r=0;r<=ROWS;r++,base+=STEP){
      for(let k=0;k<CARRIERS;k++){
        if(r){phase[k]*=bits[order[p]]*mask[p];p++}
        const f=.021*phase[k];
        for(let i=0,j=k*STEP;i<STEP;i++)samples[base+i]+=re[j+i]*f;
      }
      for(let i=0;i<STEP;i++){
        const gain=Math.min(1,i/10,(STEP-1-i)/10);
        samples[base+i]=Math.max(-.92,Math.min(.92,samples[base+i]))*gain;
      }
    }
  }
  function demodulate(input,start){
    const soft=floats(BITS*2),lastR=floats(CARRIERS),lastI=floats(CARRIERS);
    let p=0,base=start+GAP+GUARD-30;
    for(let r=0;r<=ROWS;r++,base+=STEP){
      let energy=0;
      for(let i=0;i<N;i++)energy+=input[base+i]**2;
      const floor=energy*.12+1e-12;
      for(let k=0;k<CARRIERS;k++){
        let x=0,y=0;
        for(let i=0,j=k*STEP+GUARD;i<N;i++){
          const z=input[base+i];x+=z*re[j+i];y+=z*im[j+i];
        }
        if(r){
          const u=lastR[k],v=lastI[k];
          soft[order[p]]=mask[p]*2*(x*u+y*v)/(x*x+y*y+u*u+v*v+floor);p++
        }
        lastR[k]=x;lastI[k]=y;
      }
    }
    const raw=viterbi(soft);
    if((raw[0]&252)!==0xd4||(raw[1]&254)!==0x10||raw[143]||crc(raw.subarray(0,143)))return null;
    const locked=!!(raw[1]&1),len=raw[2]*256+raw[3],seq=((raw[0]&3)<<8)|raw[8],size=len-2-(locked?44:0);
    if(size<10||size>60000||size%10||seq>=total(count(len)))return null;
    return {locked,len,seq,id:raw.slice(1,8).join('.'),part:raw.slice(9,141)};
  }
  // Recupero dei blocchi mancanti con una matrice di Cauchy su GF(256).
  function row(index,n){
    const r=bytes(n);
    if(index<n)r[index]=1;
    else for(let j=0;j<n;j++)r[j]=inv[(128+index-n)^j];
    return r;
  }
  function addScaled(dst,src,scale){
    if(scale)for(let k=0;k<dst.length;k++)dst[k]^=mul(scale,src[k]);
  }
  function rebuild(parts,n,len){
    const rows=[],values=[];
    for(const [i,part] of parts){
      rows.push(row(i,n));values.push(part.slice());if(rows.length===n)break;
    }
    if(rows.length<n)return null;
    for(let j=0;j<n;j++){
      let i=j;while(i<n&&!rows[i][j])i++;if(i===n)return null;
      for(const arr of [rows,values]){
        const v=arr[j];arr[j]=arr[i];arr[i]=v;
      }
      const factor=inv[rows[j][j]];
      for(const v of [rows[j],values[j]])for(let k=0;k<v.length;k++)v[k]=mul(v[k],factor);
      for(let k=0;k<n;k++)if(k!==j){
        const scale=rows[k][j];
        addScaled(rows[k],rows[j],scale);addScaled(values[k],values[j],scale);
      }
    }
    const out=bytes(n*CHUNK);values.forEach((v,i)=>out.set(v,i*CHUNK));
    return out.slice(0,len);
  }
  function recoverGroups(parts,n,len){
    const step=groups(n),payload=bytes(n*CHUNK);
    for(let g=0;g<step;g++){
      const subset=new Map(),w=width(n,g);
      for(let j=g;j<n;j+=step)if(parts.has(j))subset.set((j-g)/step,parts.get(j));
      for(let j=n+g;j<total(n);j+=step)if(parts.has(j))subset.set(w+(j-n-g)/step,parts.get(j));
      const segment=rebuild(subset,w,w*CHUNK);
      if(!segment)return null;
      for(let j=0;j<w;j++)payload.set(segment.subarray(j*CHUNK,(j+1)*CHUNK),(g+j*step)*CHUNK);
    }
    return payload.subarray(0,len);
  }
  async function send(voice,pw){
    prepare();
    if(!voice.length||voice.length>60000||voice.length%10)throw new RangeError();
    const check=crc(voice),plain=bytes(voice.length+2);
    plain.set(voice);plain.set([check>>8,check&255],voice.length);
    const payload=pw?await crypt(plain,pw,true):plain;
    const len=payload.length,n=count(len),packets=total(n),nonce=crypto.getRandomValues(bytes(4));
    const samples=floats(LEAD+SLOT*packets+TAIL);
    putMark(samples,BEGIN,up);putMark(samples,BEGIN+GAP,up);
    for(let i=0;i<packets;i++){
      const raw=bytes(144),block=raw.subarray(9,141);
      raw.set([0xd4|(i>>8),pw?0x11:0x10,len>>8,len&255,...nonce,i]);
      if(i<n)block.set(payload.subarray(i*CHUNK,(i+1)*CHUNK));
      else {
        const step=groups(n),g=(i-n)%step,w=width(n,g);
        row(w+Math.floor((i-n)/step),w).forEach((scale,j)=>{
          const at=(g+j*step)*CHUNK;
          addScaled(block,payload.subarray(at,at+CHUNK),scale);
        });
      }
      const c=crc(raw.subarray(0,141));raw[141]=c>>8;raw[142]=c&255;
      modulate(samples,LEAD+i*SLOT,raw);
    }
    const end=LEAD+SLOT*packets;
    putMark(samples,end,down);putMark(samples,end+GAP,down);
    return samples;
  }
  async function unlock(data,pw){
    if(!pw)throw new Error('Vocale cifrato. Inserisci la password e premi Sblocca.');
    let plain;
    try{plain=await crypt(data,pw,false)}
    catch{throw new Error('Password errata o dati danneggiati. Riprova con Sblocca.')}
    if(crc(plain)!==0)throw new Error('Vocale danneggiato. Ripeti l’invio.');
    return plain.slice(0,-2);
  }
  // Una finestra scorrevole di pochi secondi. Nessun caricamento del microfono
  // sulla rete. Ogni blocco ha il proprio marcatore e può riavviare la sincronia.
  function listen(rate,pw,notify,done,error){
    prepare();
    const buf=floats(4*SLOT);
    let pos=0,used=0,origin=0,expected=0,active=null,closed=false,seen=false;
    let startPending=-1,until=0;
    function fail(msg){closed=true;error(msg)}
    async function finish(){
      closed=true;
      const {parts,n,len,locked}=active;
      const data=recoverGroups(parts,n,len);
      if(!data){fail('Troppi blocchi persi. Avvicina i dispositivi e riprova.');return}
      let recovered=0;for(let i=0;i<n;i++)if(!parts.has(i))recovered++;
      // Solo un messaggio completo può chiedere una password. In caso di
      // errore restituiamo il contenuto ancora cifrato per un nuovo tentativo.
      if(locked){
        if(pw)notify('Decifrazione…');
        let payload;
        try{payload=await unlock(data,pw)}
        catch(e){error(e.message,{data,recovered});return}
        done(payload,recovered);
        return;
      }
      if(pw){fail('Vocale in chiaro ignorato. Disattiva Cifra e ripeti.');return}
      if(crc(data)!==0){fail('Nota incompleta. Ripeti l’invio.');return}
      done(data.slice(0,-2),recovered);
    }
    function accept(packet,at){
      const {id,len,locked,seq,part}=packet,n=count(len);
      // Un blocco isolato di un altro messaggio non azzera una ricezione avviata.
      if(active&&active.id!==id&&active.parts.size>=2&&seq!==0)return;
      if(!active||active.id!==id){
        active={id,n,len,locked,parts:new Map()};
      }
      active.parts.set(seq,part);
      expected=at+(total(n)-seq)*SLOT;
      notify('Blocco '+(seq+1)+' di '+total(n)+' · '+active.parts.size+' validi', (total(n)-seq)*SLOT/RATE,locked);
    }
    // Correlazione normalizzata. Si sceglie il picco più forte tra gli echi
    // iniziali. Il numero di blocchi consente di chiudere anche senza coda.
    function match(i,ref){
      let dot=0,s=0;
      for(let j=0;j<LEN;j++){const v=buf[i+j];s+=v*v;dot+=v*ref[j]}
      return dot*dot/(s*power+1e-10);
    }
    function scan(){
      while(!closed){
        if(startPending>=0){
          if(used<startPending+SLOT)return;
          const packet=demodulate(buf,startPending);
          if(packet)accept(packet,origin+startPending);
          pos=startPending+(packet?SLOT-144:SWEEP);
          startPending=-1;continue;
        }
        if(active&&origin+pos>expected+2*GAP){finish();return}
        if(used<pos+LEN+SWEEP)return;
        if(active&&origin+pos>=expected-SWEEP&&match(pos,down)>.085){finish();return}
        let best=match(pos,up);
        if(best<.085){pos++;continue}
        let peak=pos;
        for(let i=pos+1;i<=pos+SWEEP;i++){
          const score=match(i,up);
          if(score>best){best=score;peak=i}
        }
        if(!seen){seen=true;notify('Inizio rilevato · Cerco i blocchi…')}
        startPending=peak;until=origin+peak+SLOT+2*GAP;
      }
    }
    // Ricampionamento con la stessa base dei tempi fra blocchi audio.
    const spacing=rate/RATE;
    let next=0,prev=0;
    return samples=>{
      if(closed)return;
      for(let i=0;i<samples.length;i++){
        const x=samples[i];
        if(next<=0){
          if(used===buf.length){
            scan();if(closed)return;
            const skip=startPending>=0?startPending:pos;
            if(skip===0){fail('Sincronizzazione persa. Riprova.');return}
            buf.copyWithin(0,skip,used);origin+=skip;used-=skip;
            if(startPending>=0)startPending-=skip;
            pos=Math.max(0,pos-skip);
          }
          buf[used++]=x+next*(x-prev);next+=spacing;
        }
        prev=x;next--;
      }
      scan();
      if(!closed&&!active&&seen&&origin+used>until){
        seen=false;notify('Segnale debole · Avvicina i dispositivi e riprova.');
      }
    }
  }
  return {send,listen,unlock,duration,rate:RATE};
})();
