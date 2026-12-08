const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws'),{C,V}=require('./data');
const rooms={},PTS=[100,80,60,40,20],rnd=n=>Math.random().toString(36).slice(2,2+n);
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
function lev(a,b){const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]}
const match=(a,list)=>{a=norm(a);return a.length>1&&list.some(x=>{x=norm(x);return a===x||(x.length>5&&lev(a,x)<=1)})};
const DEF={rounds:5,time:30,penalty:20,mode:'mix',diff:'all',cat:'Todos',bonus:true,streak:true,hints:true};
const srv=http.createServer((q,s)=>{const f=path.join(__dirname,'public','index.html');s.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});fs.createReadStream(f).pipe(s)});
const wss=new WebSocketServer({server:srv});
const clamp=(v,a,b,d)=>{v=parseInt(v);return isNaN(v)?d:Math.max(a,Math.min(b,v))};
function pick(arr,set,used,key){let p=arr.filter(x=>(set.diff==='all'||x.d===set.diff)&&(set.cat==='Todos'||x.cat===set.cat)&&!used.has(key(x)));if(!p.length)p=arr.filter(x=>!used.has(key(x)));if(!p.length){used.clear();p=arr}const x=p[Math.random()*p.length|0];used.add(key(x));return x}
function pub(r){return{code:r.code,phase:r.phase,set:r.set,i:r.i,n:r.n,left:r.left,rules:r.rules,bonus:r.bonus,
players:[...r.ps.values()].map(p=>({id:p.id,name:p.name,avatar:p.avatar,score:p.score,ready:p.ready,host:p.tk===r.host,on:p.on,done:p.done,hits:p.hits,miss:p.miss,best:p.best,avg:p.times.length?Math.round(p.times.reduce((a,b)=>a+b,0)/p.times.length*10)/10:null})),
q:r.q&&{mode:r.q.mode,clues:r.q.mode==='w'?r.q.c.clues.slice(0,r.clue+1):null,nclues:5,name:r.q.mode==='p'?r.q.c.n:null,cat:r.q.mode==='p'?r.q.c.cat:null,text:r.q.mode==='v'?r.q.s.t:null},
rev:r.phase==='reveal'||r.phase==='end'?r.rev:null,chat:r.chat.slice(-40)}}
function bcast(r,extra){const v=pub(r);for(const p of r.ps.values())if(p.on&&p.ws.readyState===1)p.ws.send(JSON.stringify({t:'state',me:p.id,s:v,...extra}))}
const notice=(r,m)=>{r.chat.push({sys:1,m});}
function nextRound(r){if(r.i>=r.n)return finish(r);r.i++;const M=r.set.mode,m=M==='mix'?['w','v','p'][(r.i-1)%3]:M==='vf'?'v':M==='p'?'p':'w';
 r.q=m==='v'?{mode:'v',s:pick(V,r.set,r.used,x=>x.t)}:{mode:m,c:pick(C,r.set,r.used,x=>x.n)};
 r.phase='round';r.left=r.set.time;r.clue=0;r.bonus=r.set.bonus&&r.i%5===0;r.rev=null;r.first=null;r.gain={};
 for(const p of r.ps.values())p.done=false;bcast(r)}
function endRound(r){const q=r.q;r.phase='reveal';r.left=7;
 for(const p of r.ps.values())if(!p.done&&q&&!p.gotRound)p.streak=0;
 r.rev=q.mode!=='v'?{k:'w',name:q.c.n,real:q.c.real,prod:q.c.prod,year:q.c.year,actor:q.c.actor,uni:q.c.uni,fun:q.c.fun}:{k:'v',ans:q.s.v,exp:q.s.e};
 r.rev.gain=Object.entries(r.gain).map(([id,pts])=>({id,pts}));r.rev.first=r.first;bcast(r)}
function finish(r){r.phase='end';r.q=null;r.rev={ranking:1};bcast(r)}
setInterval(()=>{for(const r of Object.values(rooms)){
 if(r.phase==='round'){r.left--;const el=r.set.time-r.left,step=Math.max(1,Math.floor(r.set.time/5));
  if(r.q.mode==='w')r.clue=Math.min(4,Math.floor(el/step));
  const act=[...r.ps.values()].filter(p=>p.on);if(r.left<=0||act.every(p=>p.done))endRound(r);else bcast(r)}
 else if(r.phase==='reveal'){r.left--;if(r.left<=0)nextRound(r);else bcast(r)}
 if(![...r.ps.values()].some(p=>p.on)&&Date.now()-r.idle>3e5)delete rooms[r.code]}},1000);
function answer(r,p,v){if(r.phase!=='round'||p.done||p.tk===undefined)return;const q=r.q;let ok;
 if(q.mode==='w')ok=match(String(v).slice(0,60),[q.c.n,...q.c.a]);else if(q.mode==='p')ok=match(String(v).slice(0,60),[q.c.prod,q.c.uni,...(q.c.pa||[])]);else ok=(v===true||v===false)&&v===q.s.v;
 if(typeof v!=='boolean'&&q.mode==='v')return;
 const t=(r.set.time-r.left);
 if(ok){p.done=true;p.hits++;p.streak++;p.best=Math.max(p.best,p.streak);p.times.push(t);
  let pts=q.mode==='w'?PTS[r.clue]:50+Math.round(50*r.left/r.set.time);
  if(r.set.streak&&p.streak>=2)pts+=10*Math.min(p.streak-1,5);if(r.bonus)pts*=2;
  p.score+=pts;r.gain[p.id]=pts;if(!r.first){r.first=p.id;notice(r,p.name+' foi o primeiro a acertar! ⚡')}
  const top=[...r.ps.values()].sort((a,b)=>b.score-a.score)[0];if(top===p&&r.lead!==p.id){r.lead=p.id;notice(r,p.name+' assumiu a liderança! 👑')}
  p.ws.send(JSON.stringify({t:'res',ok:true,pts}))}
 else{p.miss++;p.streak=0;p.score=Math.max(0,p.score-r.set.penalty);if(q.mode==='v'){p.done=true;r.gain[p.id]=-r.set.penalty}
  p.ws.send(JSON.stringify({t:'res',ok:false}))}
 bcast(r)}
const E=s=>String(s||'').replace(/[<>]/g,'').trim();
wss.on('connection',ws=>{let r=null,p=null;const err=m=>ws.send(JSON.stringify({t:'err',m}));
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.t==='create'||m.t==='join'){const name=E(m.name).slice(0,16),tk=String(m.token||'').slice(0,40);if(!name||tk.length<8)return err('Escolha um apelido.');
   if(m.t==='create'){let c;do c=rnd(5).toUpperCase();while(rooms[c]);r=rooms[c]={code:c,host:tk,ps:new Map(),phase:'lobby',set:{...DEF},i:0,n:0,chat:[],used:new Set(),idle:Date.now()}}
   else{r=rooms[E(m.code).toUpperCase()];if(!r)return err('Sala não encontrada.')}
   p=r.ps.get(tk);
   if(p){p.ws=ws;p.on=true;p.name=name;p.avatar=E(m.avatar).slice(0,4)}
   else{if(r.ps.size>=12)return err('Sala cheia.');if(r.phase!=='lobby'&&m.t==='join'&&r.banned&&0)return;
    p=r.ps.get(tk)||{tk,id:rnd(6),name,avatar:E(m.avatar).slice(0,4)||'😀',score:0,ready:false,on:true,ws,hits:0,miss:0,streak:0,best:0,times:[],done:false};p.ws=ws;r.ps.set(tk,p);notice(r,p.name+' entrou na sala.')}
   ws.send(JSON.stringify({t:'joined',code:r.code}));return bcast(r)}
  if(!r||!p)return;const host=p.tk===r.host;
  switch(m.t){
   case'ready':if(r.phase==='lobby'){p.ready=!!m.v;bcast(r)}break;
   case'settings':if(host&&r.phase==='lobby'){const s=m.s||{};r.set={rounds:clamp(s.rounds,3,20,5),time:clamp(s.time,10,90,30),penalty:clamp(s.penalty,0,50,20),mode:['mix','w','vf','p'].includes(s.mode)?s.mode:'mix',diff:['all','f','m','d'].includes(s.diff)?s.diff:'all',cat:E(s.cat).slice(0,30)||'Todos',bonus:!!s.bonus,streak:!!s.streak,hints:!!s.hints};bcast(r)}break;
   case'start':if(!host||r.phase!=='lobby')break;{const on=[...r.ps.values()].filter(x=>x.on);if(on.length<2)return err('São necessários pelo menos 2 jogadores.');if(on.some(x=>x.tk!==r.host&&!x.ready))return err('Nem todos estão prontos.');
    r.n=r.set.rounds;r.i=0;r.used=new Set();r.lead=null;for(const x of r.ps.values()){Object.assign(x,{score:0,hits:0,miss:0,streak:0,best:0,times:[],done:false})}
    r.rules=r.set.mode;r.phase='rules';bcast(r)}break;
   case'go':if(host&&r.phase==='rules')nextRound(r);break;
   case'answer':answer(r,p,m.v);break;
   case'chat':{const x=E(m.m).slice(0,140);if(x){r.chat.push({n:p.name,a:p.avatar,m:x});bcast(r)}}break;
   case'kick':if(host){const t=[...r.ps.values()].find(x=>x.id===m.id&&x!==p);if(t){if(t.ws.readyState===1)t.ws.send(JSON.stringify({t:'kicked'}));r.ps.delete(t.tk);notice(r,t.name+' foi removido.');bcast(r)}}break;
   case'again':if(host&&r.phase==='end'){r.phase='lobby';r.rev=null;for(const x of r.ps.values())x.ready=false;bcast(r)}break;
   case'leave':ws.close();break}});
 ws.on('close',()=>{if(!r||!p||p.ws!==ws)return;p.on=false;r.idle=Date.now();notice(r,p.name+' saiu.');if(p.tk===r.host){const n=[...r.ps.values()].find(x=>x.on);if(n)r.host=n.tk}
  if(r.phase==='lobby'&&!p.on)r.ps.delete(p.tk);bcast(r)})});
const PORT=process.env.PORT||3000;if(require.main===module)srv.listen(PORT,()=>console.log('Quiz Arena em http://localhost:'+PORT));module.exports={srv,PORT};
