const WebSocket=require('ws'),{srv}=require('./server'),{C,V}=require('./data'),assert=require('assert');
const P=4567;
function cli(n){return new Promise(r=>{const w=new WebSocket('ws://localhost:'+P),o={w,S:null,me:null,tk:'token-'+n+'-xxxxxxxx',n,res:[]};w.on('message',d=>{const m=JSON.parse(d);if(m.t==='state'){o.S=m.s;o.me=m.me}if(m.t==='res')o.res.push(m);if(m.t==='err')o.err=m.m});w.on('open',()=>r(o))})}
const send=(c,o)=>c.w.send(JSON.stringify(o)),sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async f=>{for(let i=0;i<80&&!f();i++)await sleep(100);assert(f(),'timeout')};
srv.listen(P,async()=>{try{
 const a=await cli('A'),b=await cli('B');
 send(a,{t:'create',name:'Ana',avatar:'🦊',token:a.tk});await until(()=>a.S);const code=a.S.code;console.log('1 sala criada',code);
 send(b,{t:'join',name:'Beto',avatar:'🐼',token:b.tk,code});await until(()=>b.S&&a.S.players.length===2);console.log('2 lobby sincronizado');
 send(a,{t:'start'});await sleep(200);assert(a.err);console.log('3 início bloqueado sem "pronto":',a.err);
 send(b,{t:'ready',v:true});send(a,{t:'settings',s:{mode:'mix',rounds:3,time:10,penalty:20,diff:'all',cat:'Todos',bonus:true,streak:true}});
 send(b,{t:'settings',s:{rounds:20}});await sleep(200);assert.equal(a.S.set.rounds,3);console.log('4 não-anfitrião não altera config');
 send(a,{t:'start'});await until(()=>a.S.phase==='rules');send(a,{t:'go'});await until(()=>a.S.phase==='round');
 for(let r=1;r<=3;r++){await until(()=>a.S.phase==='round'&&a.S.i===r);
  const q=a.S.q;assert(!JSON.stringify(a.S).includes('"ans"'),'vazou resposta');
  if(q.mode==='w'){const c=C.find(x=>x.clues[0]===q.clues[0]);send(a,{t:'answer',v:'xyz errado'});send(a,{t:'answer',v:c.n.toUpperCase()});send(b,{t:'answer',v:c.a[0]});send(b,{t:'answer',v:c.n})}
  else if(q.mode==='p'){const c=C.find(x=>x.n===q.name);send(a,{t:'answer',v:c.prod});send(b,{t:'answer',v:'zzz'});send(b,{t:'answer',v:c.uni})}
  else{const s=V.find(x=>x.t===q.text);send(a,{t:'answer',v:s.v});send(b,{t:'answer',v:!s.v})}
  await until(()=>a.S.phase==='reveal'&&a.S.i===r);console.log('rodada',r,q.mode,'ok →',JSON.stringify(a.S.players.map(p=>p.name+':'+p.score)));}
 b.w.close();await sleep(300);const b2=await cli('B');b2.tk=b.tk;send(b2,{t:'join',name:'Beto',avatar:'🐼',token:b.tk,code});await until(()=>b2.S&&b2.S.players.find(p=>p.name==='Beto').on);console.log('reconexão preservou placar de Beto:',b2.S.players.find(p=>p.name==='Beto').score);
 await until(()=>a.S.phase==='end');const rk=[...a.S.players].sort((x,y)=>y.score-x.score);console.log('fim:',rk.map(p=>p.name+' '+p.score+' acertos '+p.hits+' erros '+p.miss).join(' | '));
 send(a,{t:'again'});await until(()=>a.S.phase==='lobby');console.log('nova partida → lobby ok');console.log('TODOS OS TESTES PASSARAM');process.exit(0)}catch(e){console.error('FALHOU',e.message);process.exit(1)}});
