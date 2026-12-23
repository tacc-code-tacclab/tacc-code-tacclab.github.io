/* Memeemmes 2. Read-only observer. No random draws and no calls into the dynamics.
   A track that ends before its confirmation deadline never counts as persistent. */
(() => {
  'use strict';
  function root(a,i) {
    while(a[i]!==i){a[i]=a[a[i]];i=a[i];}
    return i;
  }
  function cosine(a,b) {
    let v=0,s=0,t=0;
    for(let i=0;i<a.length;i++){ v+=a[i]*b[i];s+=a[i]*a[i];t+=b[i]*b[i]; }
    return Math.min(1,v/Math.sqrt(s*t));
  }
  function common(a,b) { // sorted individual identifiers
    let i=0,j=0,n=0;
    while(i<a.length && j<b.length) {
      if(a[i]===b[j]){i++;j++;n++;}else if(a[i]<b[j])i++;else j++;
    }
    return n;
  }
  function geometry(w,ids) {
    const {x,y,L,tp,K}=w, k=ids[0], n=ids.length,comp=Array(K).fill(0);
    let sx=0,sy=0,xx=0,yy=0,xy=0,left=0,right=0,top=0,bottom=0;
    for(const i of ids) {
      comp[tp[i]]++;
      let a=x[i]-x[k],b=y[i]-y[k];
      a-=L*Math.round(a/L); b-=L*Math.round(b/L);
      sx+=a; sy+=b; xx+=a*a; yy+=b*b; xy+=a*b;
      left=Math.min(a,left);right=Math.max(a,right);top=Math.min(b,top);bottom=Math.max(b,bottom);
    }
    for(let i=0;i<K;i++)comp[i]/=n;
    xx-=sx*sx/n;yy-=sy*sy/n;xy-=sx*sy/n;
    const d=Math.hypot(xx-yy,2*xy),s=xx+yy;
    const angle=(s>1e-12 && s+d>=1.69*(s-d) && right-left<L/2 && bottom-top<L/2)?
      Math.atan2(2*xy,xx-yy)/2:null;
    return {members:ids,size:n,comp,angle,cx:(x[k]+sx/n+L)%L,cy:(y[k]+sy/n+L)%L};
  }
  class MimObserver {
    constructor(params={}) {
      this.p=Object.assign({minsz:6,rb:.45,ogni:50,quota:.2,crescita:.4,simil:.9,durata:5,cicli:2},params);
      this.stats={groups:0,births:0,divisions:0,fusions:0,generation:0,cycles:0,orientationSum:0,orientationN:0,rawSplits:0,readings:0};
      this.groups=[];this.events=[];this.pending=[];this.serial=0;
    }
    read(w) {
      const {x,y,N,L}=w,rb=this.p.rb, nc=Math.max(3,Math.floor(L/rb)), d=nc/L;
      if(!this.head||this.head.length!==nc*nc||this.next.length!==N) {
        this.head=new Int32Array(nc*nc);
        this.next=new Int32Array(N); this.uf=new Int32Array(N);
        this.prev=new Int32Array(N).fill(-1);
        this.cells=new Int32Array(nc*3);
        for(let i=0;i<nc;i++) for(let j=0;j<3;j++)this.cells[i*3+j]=(i+j+nc-1)%nc;
      }
      const {head,next,uf,cells}=this;
      head.fill(-1);
      const r2=rb*rb;
      for(let i=0;i<N;i++) {
        const a=Math.floor(x[i]*d)%nc,b=Math.floor(y[i]*d)%nc;
        uf[i]=i;
        for(let u=0;u<3;u++)for(let v=0;v<3;v++) {
          const c=cells[a*3+u]*nc+cells[b*3+v];
          for(let j=head[c];j!==-1;j=next[j]){
            let dx=x[i]-x[j],dy=y[i]-y[j];
            if(dx>L/2)dx-=L;else if(dx< -L/2)dx+=L;
            if(dy>L/2)dy-=L;else if(dy< -L/2)dy+=L;
            if(dx*dx+dy*dy<r2) {
              const k=root(uf,i),h=root(uf,j);
              if(k!==h)uf[k]=h;
            }
          }
        }
        next[i]=head[a*nc+b];head[a*nc+b]=i;
      }
      const components=new Map();
      for(let i=0;i<N;i++){
        const key=root(uf,i);
        if(!components.has(key))components.set(key,[]);
        components.get(key).push(i);
      }
      const groups=[];
      for(const m of components.values())if(m.length>=this.p.minsz)groups.push(geometry(w,m));
      this._track(groups);
      return this.stats;
    }
    _track(groups) {
      const {stats,p,prev}=this,old=this.groups,now=stats.readings++;
      const successors=old.map(()=>[]),active=new Map();
      for(const g of groups) {
        const hits=new Map();
        for(const i of g.members){const k=prev[i];if(k>=0)hits.set(k,(hits.get(k)||0)+1);}
        g.sources=0;
        for(const [k,count] of hits) {
          if(count<2 || 2*count<Math.min(g.size,old[k].size))continue;
          successors[k].push({g,count}); g.sources++;
        }
        if(!g.sources)stats.births++;
        if(g.sources>1)stats.fusions++;
      }
      for(let k=0;k<old.length;k++){
        const children=successors[k],a=old[k];
        if(children.length===1 && children[0].g.sources===1) {
          const g=children[0].g;
          g.id=a.id;g.generation=a.generation;g.cycles=a.cycles;
          g.born=a.born;g.initial=a.initial;g.motherComp=a.motherComp;
        }
        if(children.length>=2)stats.rawSplits++;
      }
      prev.fill(-1);
      for(let c=0;c<groups.length;c++) {
        const g=groups[c];
        if(g.id===undefined){
          g.id=++this.serial;g.born=now;g.initial=g.members;g.motherComp=null;
          g.generation=0;g.cycles=0;
        }
        active.set(g.id,g);
        for(const i of g.members)prev[i]=c;
      }
      for(let k=0;k<old.length;k++){
        const children=successors[k],a=old[k];
        if(children.length!==2)continue;
        if(!children.every(e=>e.g.sources===1 && e.count*2>=e.g.size && e.g.size>=p.quota*a.size))continue;
        if((children[0].count+children[1].count)*5<3*a.size)continue;
        this.pending.push({a,ids:children.map(e=>e.g.id),shared:children.map(e=>e.count),birth:now});
      }
      const keep=[];
      for(const z of this.pending) {
        const {a,ids,birth,shared}=z, kids=ids.map(id=>active.get(id));
        if(!kids[0]||!kids[1])continue;
        if(now-birth<p.durata){keep.push(z);continue;}
        const retained=common(a.initial,a.members);
        const similarity=a.motherComp?cosine(a.comp,a.motherComp):null;
        const growth=a.size/a.initial.length-1;
        const cycle=similarity!==null && growth+1e-12>=p.crescita && retained*2>=a.initial.length && similarity+1e-12>=p.simil;
        const generation=a.generation+1,cycles=cycle?a.cycles+1:0;
        stats.divisions++;
        stats.generation=Math.max(stats.generation,generation);
        stats.cycles=Math.max(stats.cycles,cycles);
        const orientation=[];
        for(const g of kids){
          g.motherComp=a.comp;g.generation=generation;g.cycles=cycles;
          const val=(a.angle===null||g.angle===null)?null:Math.cos(2*(g.angle-a.angle));
          orientation.push(val);
          if(val!==null){stats.orientationSum+=val;stats.orientationN++;}
        }
        this.events.push({read:now,birth,parent:a.id,children:ids,parentSize:a.size,childrenSizes:kids.map(g=>g.initial.length),
          confirmedSizes:kids.map(g=>g.size),shared,parentComp:a.comp,childrenComp:kids.map(g=>g.comp),
          birthSize:a.initial.length,retained,growth,similarity,generation,cycles,cycle,orientation});
      }
      this.groups=groups;this.pending=keep;stats.groups=groups.length;
    }
  }
  globalThis.MimObserver=MimObserver;
  if(typeof module!=='undefined' && module.exports)module.exports=MimObserver;
})();
