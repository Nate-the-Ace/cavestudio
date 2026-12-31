// Tries History in the browser: run it in the console of /app/ui/index.html?sample=project and every line should say yes.
const S=studio,q=s=>document.querySelector(s),w=(t=420)=>new Promise(r=>setTimeout(r,t)),out=[],ok=(n,v)=>out.push((v?'yes ':'NO ')+n);
if(q('#hello').open) q('#hello').close(); if(q('#history').getAttribute('aria-pressed')!=='true') q('#history').click(); await w();
const all=()=>S.doc.layers.flatMap(l=>l.items), go=async()=>{S.setTool('select'); await w();}, J=()=>JSON.stringify(S.sheets), find=id=>all().find(o=>o.id===id);
for(const x of [...S.sheets]) { S.go(x.id); await w(60); } S.go(47); await go(); await go();
S.doc.layers[1].items.push({id:9001,t:'tree',kind:'Pine',h:4,seed:5,m:[1,0,0,1,6,14],x:0,y:0,st:{op:1}}); await go(); const A=J(), a=S.steps.at(-1); ok('tree step '+a.words,a.words==='Tree added');
S.doc.map.x-=5; await go(); await go(); const pm=S.steps.map(s=>s.words); ok('plan words '+pm.slice(2),pm.includes('Plan moved'));
for(const l of S.doc.layers) l.items=l.items.filter(o=>o.id!==9001); await go(); ok('removed '+S.steps.at(-1).words,S.steps.at(-1).words==='Tree removed'); S.doc.title.name='Renamed'; await go(); ok('title step '+S.steps.at(-1).words, S.steps.at(-1).words==='Title');
const before=J(), n=S.steps.length;
await S.lookAt(a); await w(100); ok('true to that moment',J()===A); ok('cannot type or delete',(dispatchEvent(new KeyboardEvent('keydown',{key:'Delete'})),J()===A)); await w(400); ok('looking adds no step',(await (await import('/app/ui/host.js')).host.steps()).length===n);
S.go(S.sheets[2].id); await w(100); ok('other sheet too',S.on===S.sheets[2].id&&!!q('#now')); S.leave(); await w(); ok('now is as it was',J()===before&&S.steps.length===n); ok('sheet kept',S.on===47);
await S.lookAt(a); S.bygone.pick=[9001]; S.bring(); await w(); ok('one thing back',!!find(9001)&&S.doc.title.name==='Renamed'&&S.steps.length===n+1); S.undo(); await w(); ok('undo takes it back',J()===before);
await S.lookAt(a); const mx=S.doc.map.x; q('#bring').click(); await w(); ok('sheet back',!!find(9001)&&S.doc.map.x===mx&&S.doc.title.name==='Renamed'); S.undo(); await w(); ok('undo again',J()===before);
S.redo(); await w(); ok('redo',!!find(9001)); S.undo(); await w();
await S.lookAt(a); S.go(S.sheets[0].id); await w(50); S.bring(); await w(); ok('Shared brings the title',S.doc.title.name!=='Renamed'); S.undo(); await w();
await S.lookAt(a); q('.steps').focus(); q('.steps').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true})); await w(150); ok('arrow goes a step on',S.bygone.to===a.to+1); dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); ok('Escape is now',!S.bygone&&J()===before);
await S.lookAt(a); let was=JSON.parse(S.whole()).book; [...document.querySelectorAll('.past button')].find(b=>b.textContent==='Open as a copy').click(); await w(700); ok('copy',J()===A||!!find(9001)&&S.doc.title.name!=='Renamed'); ok('own history',JSON.parse(S.whole()).book!==was&&!S.file&&!S.bygone);
out
