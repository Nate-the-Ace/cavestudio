import { vary } from './stance.js';
const rgb = (c) => `rgb(${c})`; let L = { ink: [0, 0, 0], out: '' }, drawn; const X = { drawImage(c) { drawn = c; } };
// cavers drawn as contoured silhouettes, y up, 8 units = 6 ft. f: 0 man, 1 woman, 2 heavy man
const spline=(P,closed,n=7)=>{const o=[],m=P.length,g=i=>closed?P[(i+m)%m]:P[Math.max(0,Math.min(m-1,i))];for(let i=0;i<(closed?m:m-1);i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;o.push(b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(3*b[k]-a[k]-3*c[k]+d[k])*t3)))}}if(!closed)o.push(P[m-1]);return o};
export const POSE={
 stand:{box:8,far:[[[.1,4,.55],[.34,3,.45],[.44,2.15,.33],[.32,1.45,.35],[.24,.55,.2]],[[.25,6.1,.3],[.72,5.55,.24],[.98,5.2,.2],[1.4,5.65,.19],[1.62,6.05,.12],[1.72,6.35,.16]]],boots:[[.24,0,0],[-.58,0,0]],
  torso:[[-.2,6.8],[-.62,6.35],[-.74,5.6],[-.54,4.85],[-.7,4.2],[-.45,3.7],[.35,3.75],[.5,4.5],[.6,5.5],[.48,6.3],[.18,6.8]],
  1:{1:[.12,0],2:[.16,0],3:[.12,0],4:[-.12,0],7:[-.14,0],8:[.1,-.05],9:[-.1,0]},2:{1:[-.15,0],2:[-.28,0],3:[-.3,0],4:[-.25,0],5:[-.15,0],6:[.3,0],7:[.95,-.05],8:[.65,-.2],9:[.22,0]},
  near:[[[-.12,4,.6],[-.12,3,.49],[-.06,2.15,.35],[-.36,1.4,.37],[-.58,.55,.21]],[[-.12,6.12,.36],[-.32,5.45,.27],[-.3,4.9,.22],[.1,4.45,.22],[.5,4.3,.13],[.74,4.32,.17]]],pack:[[-.55,6.15],[-1,6.1],[-1.25,5.6],[-1.2,4.85],[-.95,4.6],[-.5,4.75]],head:[.1,7.27,0,.95]},
 stoop:{far:[[[-.5,3.05,.55],[.2,2.55,.45],[.58,2,.34],[.25,1.3,.35],[.02,.5,.2]],[[1.35,4.3,.3],[1.7,3.7,.24],[1.95,3.25,.2],[2.5,3.1,.18],[2.85,3.2,.12],[3.08,3.28,.16]]],boots:[[.02,0,0],[-1.17,0,0]],
  torso:[[1.35,5.02],[.6,4.88],[-.3,4.3],[-1.05,3.65],[-1.32,3],[-.95,2.5],[-.2,2.65],[.4,3.2],[1,3.7],[1.5,4.2],[1.7,4.65]],
  1:{1:[.02,-.1],2:[.08,-.14],4:[-.12,-.05],7:[-.1,.15]},2:{1:[-.1,.12],2:[-.2,.2],3:[-.25,.15],4:[-.2,-.1],6:[.1,-.3],7:[.3,-.6],8:[.3,-.5],9:[.1,-.2]},
  near:[[[-.75,3,.6],[-.3,2.35,.49],[-.12,1.8,.36],[-.75,1.2,.36],[-1.17,.5,.21]],[[1.05,4.35,.36],[.98,3.6,.27],[1.02,3.1,.22],[1.45,2.65,.21],[1.76,2.38,.13],[1.9,2.2,.17]]],head:[2.02,4.85,-.22,.95]},
 crawl:{far:[[[-1.5,2,.5],[-.95,1.25,.43],[-.68,.45,.32]],[[-.68,.38,.3],[-1.5,.38,.31],[-2.25,.28,.18],[-2.6,.24,.2],[-3,.13,.1]],[[1.45,2.1,.3],[1.42,1.6,.25],[1.48,1.18,.2],[1.85,.65,.18],[2.08,.26,.12],[2.28,.12,.12],[2.5,.09,.08]]],boots:[],
  torso:[[1.6,2.66],[1.1,2.78],[.2,2.5],[-.7,2.55],[-1.6,2.58],[-2.08,2.1],[-1.9,1.6],[-1.2,1.5],[-.2,1.52],[.7,1.35],[1.4,1.6],[1.8,2.15]],
  1:{2:[0,-.14],3:[0,-.14],4:[-.05,.08],5:[-.1,0],8:[0,.16]},2:{1:[0,.08],2:[0,.22],3:[0,.2],4:[0,.12],5:[-.2,0],7:[0,-.3],8:[0,-.62],9:[0,-.35]},
  near:[[[-1.55,1.98,.57],[-1.38,1.2,.46],[-1.22,.48,.35]],[[-1.22,.4,.33],[-2.1,.4,.34],[-2.95,.3,.2],[-3.35,.26,.22],[-3.8,.13,.1]],[[1.15,2.2,.37],[.86,1.62,.27],[.76,1.15,.21],[1.05,.62,.2],[1.25,.26,.13],[1.45,.12,.13],[1.68,.09,.08]]],head:[2.2,2.56,.05,.95]},
 belly:{far:[[[-1.4,.7,.4],[-2,.98,.34],[-2.5,.92,.28],[-3.1,.6,.26],[-3.7,.38,.17],[-4.1,.2,.12]],[[1.5,.7,.28],[2.3,.5,.22],[2.9,.35,.19],[3.6,.24,.15],[4,.16,.11],[4.25,.11,.09]]],boots:[],
  torso:[[1.75,1.08],[1.1,1.2],[.2,1],[-.6,.95],[-1.3,1.14],[-1.8,.8],[-1.75,.3],[-1,.12],[.2,.1],[1.2,.15],[1.85,.5]],
  1:{2:[0,-.1],3:[0,-.12],4:[0,.05]},2:{1:[0,.05],2:[0,.33],3:[0,.38],4:[0,.18],5:[-.1,.1]},
  near:[[[-1.45,.6,.46],[-2.2,.5,.4],[-2.9,.42,.3],[-3.6,.4,.31],[-4.3,.28,.17],[-4.7,.24,.19],[-5.1,.12,.09]],[[1.35,.76,.33],[1.02,.5,.25],[.95,.3,.2],[1.6,.22,.18],[2.2,.17,.12],[2.5,.12,.11]]],head:[2.32,1.08,.12,.86]},
 crawlF:{front:1,far:[[[-.75,1.9,.42],[-1.15,1.25,.27],[-1.12,.8,.21],[-.95,.3,.15],[-.98,.12,.17]],[[.75,1.9,.42],[1.15,1.25,.27],[1.12,.8,.21],[.95,.3,.15],[.98,.12,.17]]],boots:[],torso:[[0,2.5],[-.75,2.4],[-1.05,1.9],[-.8,1.3],[0,1.1],[.8,1.3],[1.05,1.9],[.75,2.4]],1:{2:[.15,0],6:[-.15,0]},2:{2:[-.3,-.1],3:[-.4,-.3],4:[0,-.4],5:[.4,-.3],6:[.3,-.1]},near:[],head:[0,2.42,0,.95]},
 bellyF:{front:1,far:[[[-.8,.75,.33],[-1.4,.6,.24],[-1.75,.35,.19],[-1.3,.18,.14],[-1,.13,.12]],[[.8,.75,.33],[1.4,.6,.24],[1.75,.35,.19],[1.3,.18,.14],[1,.13,.12]]],boots:[],torso:[[0,1.15],[-.75,1.05],[-1.1,.6],[-.8,.14],[0,.1],[.8,.14],[1.1,.6],[.75,1.05]],1:{2:[.15,0],6:[-.15,0]},2:{1:[-.2,.1],2:[-.35,0],3:[-.3,0],5:[.3,0],6:[.35,0],7:[.2,.1]},near:[],head:[0,.98,0,.85]}};
const own=new Map(),stance=(P,seed)=>{if(seed==null)return P;if(typeof seed==='object')return seed;const n=Object.keys(POSE).find(k=>POSE[k]===P),k=n+seed;if(!own.has(k))own.set(k,vary(P,n,seed));return own.get(k)};
const poseFor=(room,wide)=>POSE[room>=6.2?'stand':room>=4.3?'stoop':room>=2.6?(wide<5?'crawlF':'crawl'):wide<7?'bellyF':'belly'],lampOf=(ceil,wide,f)=>{const h=poseFor(ceil*.97,wide).head,s=f===1?.917:1;return[(h[0]+.66*h[3])*s,(h[1]+.42*h[3])*s]};
function person(x,y,ceil,wide,k,f=0,part='all',seed){f=+f;const u=.75*k*(f===1?.917:1),room=ceil*.97,P0=poseFor(room,wide),P=stance(P0,seed),at=P.at||(q=>q),p=Math.max(24,u*3),C=document.createElement('canvas');const alone=part==='head';C.width=(alone?3:12)*p;C.height=(alone?3:9)*p;const c=C.getContext('2d');if(alone)c.setTransform(p,0,0,-p,1.5*p,1.5*p);else c.setTransform(p,0,0,-p,6*p,8.6*p);c.fillStyle=rgb(L.out==='glow'?[20,12,8]:L.ink);c.lineJoin=c.lineCap='round';
 const B=f===2?1.24:f===1?.86:1,gap=(w=.13)=>{c.globalCompositeOperation='destination-out';c.lineWidth=w;c.stroke();c.globalCompositeOperation='source-over'},path=q=>{c.beginPath();for(const a of q)c.lineTo(a[0],a[1]);c.closePath()},fill=(q,g=1)=>{path(q);if(g)gap();c.fill()};
 const limb=(pts,g)=>{const s=spline(pts.map((a,i)=>[a[0],a[1],a[2]*(f===1&&!i&&a[2]>.45?1.06:B)])),a=[],b=[];s.forEach((q,i)=>{const m=s[Math.max(0,i-1)],n=s[Math.min(s.length-1,i+1)],l=Math.hypot(n[0]-m[0],n[1]-m[1])||1,nx=-(n[1]-m[1])/l,ny=(n[0]-m[0])/l;a.push([q[0]+nx*q[2],q[1]+ny*q[2]]);b.unshift([q[0]-nx*q[2],q[1]-ny*q[2]])});const e=s.at(-1),h=s[0];if(g){c.beginPath();for(const q of[...a,...b])c.lineTo(q[0],q[1]);gap(.15)}path([...a,...b]);c.fill();for(const q of[e,h]){c.beginPath();c.arc(q[0],q[1],q[2],0,7);c.fill()}
  // creases where the cloth bunches at the joint
  if(g&&pts.length>4){const j=s[14],n=s[16],l=Math.hypot(n[0]-j[0],n[1]-j[1])||1,tx=(n[0]-j[0])/l,ty=(n[1]-j[1])/l;for(const d of[-.12,.12]){c.beginPath();c.moveTo(j[0]+tx*d-ty*j[2]*.75,j[1]+ty*d+tx*j[2]*.75);c.quadraticCurveTo(j[0]+tx*(d+.1),j[1]+ty*(d+.1),j[0]+tx*d+ty*j[2]*.05,j[1]+ty*d-tx*j[2]*.05);gap(.045)}}};
 const boot=([bx,by],g)=>{const q=spline([[-.27,.72],[.24,.72],[.3,.42],[.62,.3],[.86,.16],[.86,.02],[.3,.0],[-.3,.0],[-.33,.25]],1).map(a=>[bx+a[0]*(f===1?.88:1.05),by+Math.max(0,a[1])]);fill(q,g);c.beginPath();c.moveTo(bx-.4,by+.13);c.lineTo(bx+.95,by+.13);gap(.045)};
 const put=(o,q)=>q.map((a,i)=>{const d=o&&o[i];return d?[a[0]+d[0],a[1]+d[1]]:a});
 if(!alone){P.far.forEach(l=>limb(l,0));if(P.boots[0])boot(P.boots[0],0);
 if(P.pack){fill(spline(P.pack.map(a=>[a[0]-(f===2?.3:0),a[1]]),1),0)}
 fill(spline(put(P[f],P.torso).map(at),1));const seam=(a,b,d,w)=>{c.beginPath();c.moveTo(...at(a));c.quadraticCurveTo(...at(b),...at(d));gap(w)};if(P0===POSE.stand){seam([-1.05,4.6],[0,4.36],[f===2?1.5:.6,4.52],.06);seam([-.55,6.4],[.1,6.1],[.12,5.3],.05)}
 P.near.forEach(l=>limb(l,1));if(P.boots[1])boot(P.boots[1],1)}
 const[hx,hy,t,z]=alone?[0,0,0,P.head[3]]:P.head;
 // the neck stays with the body when the head is drawn apart
 if(part==='body'){c.save();c.translate(hx,hy);c.rotate(t);c.scale(z,z);const j=f===2?.12:0;fill([[-.34,-.85],[-.4,-.25],[.14+j,-.25],[.12+j,-.85]],0);c.restore();drawn=C;return}
 c.save();c.translate(hx,hy);c.rotate(t);c.scale(z,z);
 if(P.front){fill(spline([[-.38,.2],[-.4,-.15],[-.22,-.5],[0,-.58],[.22,-.5],[.4,-.15],[.38,.2]],1));if(f===1)limb([[.3,-.1,.15],[.55,-.5,.17],[.5,-1,.06]],1);path(spline([[-.72,.1],[-.55,.2],[-.5,.5],[-.22,.72],[.22,.72],[.5,.5],[.55,.2],[.72,.1],[0,.02]],1));gap();c.fill()}
 else{if(f===1)limb([[-.38,.02,.13],[-.72,-.08,.17],[-.88,-.5,.17],[-.74,-1,.05]],0);
  const j=f===2?.1:0;fill([[-.3,-.75],[-.4,-.3],[-.42,.2],[.3,.25],[.36,.1],[.37,.03],[.5,-.13],[.47,-.18],[.38,-.2],[.42,-.28],[.38,-.33],[.4,-.42],[.33,-.52-j],[.16,-.52-j*1.8],[.06,-.5-j*2],[.08,-.8]],0);
  path(spline([[-.6,.02],[-.52,.32],[-.3,.62],[.05,.74],[.36,.6],[.5,.3],[.76,.14],[.74,.07],[.4,.12],[-.1,.08]],1));gap(.1);c.fill();c.beginPath();c.moveTo(-.1,.1);c.quadraticCurveTo(-.05,-.3,.2,-.5);gap(.045)}
 const lx=P.front?0:.52,ly=.42;c.beginPath();c.rect(lx-.14,ly-.13,.28,.26);gap(.05);c.fill();c.fillStyle='rgb(255,214,120)';c.beginPath();c.arc(lx+(P.front?0:.14),ly,.13,0,7);c.fill();c.restore();
 X.drawImage(C,x-6*u,y-8.6*u,12*u,9*u)}

const kept = new Map();
/** A caver's body as a picture 9 ft wide and 6.75 ft high, feet at 4.5 ft across and 6.45 ft down, or the head alone, level, 2.25 ft square about its middle. kind: 0 man, 1 woman, 2 heavy. seed: whose own way of holding the pose. set: a set pose from poses.js in its place. */
export function figure(kind, room, ink, part, seed, set) { const k = [kind, room, ink, part, part === 'head' ? '' : set ? set.key : seed] + ''; if (!kept.has(k)) { L = { ink, out: '' }; person(0, 0, room, 9, 40, kind, part, set ? set.P : seed); if (part === 'body') set?.held?.(drawn, ink); kept.set(k, drawn.toDataURL()); } return kept.get(k); }
/** Where the head sits, facing right, in twelfths of the picture's width from the feet, y up: its middle, the neck it turns on, the lamp when level, its tilt at rest and how far it can look down and up. */
export function headOf(room, seed, set) { const P0 = poseFor(room * .97, 9), P = stance(P0, set ? set.P : seed), rest = P.head[2], z = P.head[3]; let [x, y] = P.head; if (P.flip) { /* hanging the other way up: the neck turned with the body */ const c = Math.cos(P.flip), n = Math.sin(P.flip); x += -.05 * z * c + .42 * z * n + .05 * z; y += -.05 * z * n - .42 * z * c + .42 * z; } return { x, y, rest, neck: [x - .05 * z, y - .42 * z], lamp: [x + .66 * z, y + .42 * z], down: P.flip ? P.flip - .8 : P0 === POSE.belly ? -.35 : -.9, up: P.flip ? P.flip + .8 : P0 === POSE.belly ? .8 : 1.1 }; }
