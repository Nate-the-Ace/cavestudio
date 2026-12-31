// Steps through the website's big-room scene frame by frame. Run in its page (?scene=survey or ?scene=climb) with shoot.mjs; PART says which quarter of the loop to look at. Lists sudden moves, single odd frames and the biggest changes.
try{
document.querySelector('.live').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,1500));
const M=(await import('/site/cavers.js')).live, s=[...M.scenes].find(s=>s.act?.team), D=(await (await fetch('/site/cavers.json')).json()).shaft, C=document.querySelector('.live canvas'), A=s.act, dt=1/60, PART=0, OF=4, U0=D.foot*.75, N=A.all/dt|0, R=[], RW=A.heads.length/3;
// joints: head, hand, feet on the page for each caver, frame by frame
const name=['man','woman','heavy']; for(const o of A.team){let p=null; for(let i=0;i<N;i++){const t=i*dt,v=o.see(t); if(v){const [a,h]=v,H=A.heads[h.row][h.f],q={x:a.x,y:a.y,hx:a.x+h.turn*H[0]*o.U,hy:a.y-H[1]*o.U,px:a.x+h.turn*H[4]*o.U,py:a.y-H[5]*o.U,tilt:h.tilt*20,turn:h.turn*10}; if(p&&p.q){const j=Object.keys(q).map(k=>[k,+(q[k]-p.q[k]).toFixed(1)]).filter(([k,d])=>Math.abs(d)>(k==='turn'?2:k==='px'||k==='py'?9:2.2)); if(j.length)R.push([name[o.kind],t.toFixed(2),'row '+p.h.row%RW+'.'+p.h.f+'>'+h.row%RW+'.'+h.f,j.map(x=>x.join(' ')).join(', ')].join(' | '))} p={q,h}} else {if(p&&p.q&&p.q.x<D.w)R.push([name[o.kind],t.toFixed(2),'vanishes at x '+Math.round(p.q.x)+' y '+Math.round(p.q.y)].join(' | ')); p={}}}}
// pixels: a frame unlike both neighbours
const w=900,h=405; const X=document.createElement('canvas');X.width=w;X.height=h;const c=X.getContext('2d',{willReadFrequently:true}); let a=null,b=null; const F=[],J=[]; const df=(p,q)=>{let n=0;for(let i=0;i<p.length;i+=4){const d=Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+3]-q[i+3]);if(d>90)n++}return n};
for(let i=N*PART/OF|0;i<(N*(PART+1)/OF|0)+2;i++){M.at=i*dt;s.paint(i*dt);c.clearRect(0,0,w,h);c.drawImage(C,0,0,w,h);const g=c.getImageData(0,0,w,h).data;if(b){const n=df(b,g);J.push(n);if(a){const m=df(a,g);if(Math.min(n,J.at(-2))>60&&m<Math.min(n,J.at(-2))*.5)F.push(((i-1)*dt).toFixed(2)+' ('+J.at(-2)+','+n+','+m+')')}}a=b;b=g}
const big=J.map((n,i)=>[n,((i+1+(N*PART/OF|0))*dt).toFixed(2)]).sort((x,y)=>y[0]-x[0]).slice(0,30).map(x=>x.join('@'));
return R.length+' jumps\n'+R.join('\n')+'\nSINGLE '+F.length+': '+F.slice(0,40).join(' ')+'\nBIG '+big.join(' ');
}catch(e){return String(e.stack)}
