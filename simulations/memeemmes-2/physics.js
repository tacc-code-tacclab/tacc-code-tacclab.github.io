/* Memeemmes 2. Reduced units, mass and k_B = 1. No observer state enters this module.
   Pair forces are split into reciprocal and non-reciprocal kicks. */
(function(root){
'use strict';
const defaults={N:900,K:5,L:26,forza:10,inerzia:0.04,rumore:0.2,beta:0.3,dt:0.02,
 warm:1000,epoca:8000,caselle:3,minsz:6,rb:0.45,ogni:50,quota:0.2,crescita:0.4,simil:0.9,durata:5,cicli:2};
function rng(seed){
 let x=seed>>>0;
 return function(){
  x=(x+0x6d2b79f5)>>>0;
  let t=Math.imul(x^(x>>>15),1|x);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 };
}
function table(K,symmetric,seed){
 const a=new Float64Array(K*K),rand=rng(seed);
 for(let i=0;i<a.length;i++)a[i]=2*rand()-1;
 if(symmetric)for(let i=0;i<K;i++)for(let j=i+1;j<K;j++)a[j*K+i]=a[i*K+j];
 return a;
}
function mutate(a,K,symmetric,count,seed){
 let v=a.slice(),rand=rng(seed),ids=[];
 // Equal number of new independent coefficients, no repeated draw of a cell.
 for(let i=0;i<K;i++)for(let j=(symmetric?i:0);j<K;j++)ids.push(i*K+j);
 for(let i=0;i<Math.min(count,ids.length);i++){
  let pick=i+Math.floor(rand()*(ids.length-i)),cell=ids[pick];ids[pick]=ids[i];ids[i]=cell;
  v[cell]=rand()*2-1;
  if(symmetric)v[(cell%K)*K+Math.floor(cell/K)]=v[cell];
 }
 return v;
}
function score(s){return [s.cycles,s.generation,s.divisions]}
function accept(a,b){for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return true}
class World{
 constructor(p,A,seed){
  this.p={...defaults,...p};const {N,K,L,inerzia,rumore,dt}=this.p;
  this.N=N;this.K=K;this.L=L;this.A=Float64Array.from(A);this.seed=seed;
  if(this.A.length!==K*K || this.A.some(v=>!Number.isFinite(v)||Math.abs(v)>1))throw Error('Invalid matrix');
  for(let key of ['x','y','vx','vy','fx','fy','gx','gy'])this[key]=new Float64Array(N);
  this.tp=new Int32Array(N);this.mu=2**(-dt/inerzia);
  this.sigma=rumore*Math.sqrt(dt);this.T=this.sigma**2/(1-this.mu**2);
  this.rand=rng(seed);let R=this.rand;
  for(let i=0;i<N;i++){this.x[i]=R()*L;this.y[i]=R()*L;this.tp[i]=i%K}
  const n=this.nc=Math.floor(L);this.head=new Int32Array(n*n);this.next=new Int32Array(N);
  this.nbr=new Int32Array(9*n*n);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   let k=(i*n+j)*9;
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)this.nbr[k++]=((i+a+n)%n)*n+(j+b+n)%n;
  }
  this.forces();this.resetBudget();
 }
 forces(){
  const {x,y,fx,fy,gx,gy,tp,A,head,next,nc,nbr,N,K,L}=this;
  const B=this.p.beta,H=(1-B)*.5,mid=(1+B)*.5,scale=this.p.forza,inv=nc/L;
  head.fill(-1);fx.fill(0);fy.fill(0);gx.fill(0);gy.fill(0);
  let u=0;
  for(let i=0;i<N;i++){
   let xx=x[i],yy=y[i],cell=((xx*inv)|0)*nc+((yy*inv)|0);
   let rx=0,ry=0,sx=0,sy=0;
   for(let h=cell*9;h<cell*9+9;h++){
    for(let j=head[nbr[h]];j>=0;j=next[j]){
     let a=x[j]-xx,b=y[j]-yy;
     if(a>L*.5)a-=L;else if(a< -L*.5)a+=L;
     if(b>L*.5)b-=L;else if(b< -L*.5)b+=L;
     const r2=a*a+b*b;if(r2>=1)continue;
     let r=Math.sqrt(r2);
     if(r===0)throw Error('Coincident particles');
     let c=A[tp[i]*K+tp[j]],d=A[tp[j]*K+tp[i]],s=(c+d)*.5;
     let f,g;
     if(r<B){f=scale*(r/B-1)/r;g=0;u+=(B-r)*(B-r)/(2*B)-s*H}
     else{
      const k=scale*(r<mid?r-B:1-r)/(H*r);
      f=k*s;g=k*(c-d)*.5;
      u-=s*(r<mid?H-(r-B)*(r-B)/(2*H):(1-r)*(1-r)/(2*H));
     }
     rx+=a*f;ry+=b*f;fx[j]-=a*f;fy[j]-=b*f;
     sx+=a*g;sy+=b*g;gx[j]+=a*g;gy[j]+=b*g;
    }
   }
   fx[i]=rx;fy[i]=ry;gx[i]=sx;gy[i]=sy;next[i]=head[cell];head[cell]=i;
  }
  this.U=u*scale;
 }
 kinetic(){let k=0;for(let i=0;i<this.N;i++)k+=this.vx[i]**2+this.vy[i]**2;return k*.5}
 resetBudget(){this.t=0;this.W=this.Q=0;this.E0=this.U+this.kinetic()}
 budget(){
  const de=this.U+this.kinetic()-this.E0;
  return {W:this.W/this.N,Q:this.Q/this.N,dE:de/this.N,err:(this.W-this.Q-de)/this.N,
          entropy:this.T>0?this.Q/(this.N*this.T):null,T:this.T};
 }
 reverse(seed){
  this.rand=rng(seed);
  for(let i=0;i<this.N;i++){this.vx[i]*=-1;this.vy[i]*=-1}
  this.resetBudget();
 }
 step(){
  const {x,y,vx,vy,fx,fy,gx,gy,N,L,mu,sigma,rand}=this;
  let h=this.p.dt*.5,w=0,q=0;
  for(let i=0;i<N;i++){
   let dx=gx[i]*h,dy=gy[i]*h;
   w+=(vx[i]+.5*dx)*dx+(vy[i]+.5*dy)*dy;
   let a=vx[i]+dx+h*fx[i],b=vy[i]+dy+h*fy[i];
   // Marsaglia polar algorithm, one independent normal pair per stone.
   let u,v,r;
   do{u=rand()*2-1;v=rand()*2-1;r=u*u+v*v}while(r>=1||!r);
   let noise=sigma*Math.sqrt(-2*Math.log(r)/r);
   let c=mu*a+u*noise,d=mu*b+v*noise;
   q+=.5*(a*a+b*b-c*c-d*d);
   let xx=x[i]+h*(a+c),yy=y[i]+h*(b+d);
   x[i]=xx-L*Math.floor(xx/L);y[i]=yy-L*Math.floor(yy/L);vx[i]=c;vy[i]=d;
  }
  this.forces();
  for(let i=0;i<N;i++){
   const a=vx[i]+fx[i]*h,b=vy[i]+fy[i]*h,dx=gx[i]*h,dy=gy[i]*h;
   w+=(a+.5*dx)*dx+(b+.5*dy)*dy;
   vx[i]=a+dx;vy[i]=b+dy;
  }
  this.W+=w;this.Q+=q;this.t++;
 }
}
const api={World,rng,defaults,table,mutate,accept,score};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MimPhysics=api;
})(globalThis);
