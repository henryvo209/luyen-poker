// Kiểm thử: node tools/test.js
const assert=require('assert');
const L=require('./load')(['cards.js','equity.js','engine.js'],'handIdx,handName,EQ,COMBOS,eval7,newHand,apply,nextActor,settle,potOf,botAct,shuffled,genSpec,genOdds,genTypeSet,buildSpec,analyze,grade,RANKS,minRaiseTo,TYPE_POOL,pick,policy,situation');
const c=t=>L.RANKS.indexOf(t[0])*4+'shdc'.indexOf(t[1]), H=t=>t.split(' ').map(c);
// 1. 169 tay bài, 1326 tổ hợp
const cnt=Array(169).fill(0);for(let a=0;a<52;a++)for(let b=a+1;b<52;b++)cnt[L.handIdx(a,b)]++;
assert.deepEqual(cnt,L.COMBOS);assert.equal(new Set(cnt.map((_,i)=>L.handName(i))).size,169);
assert.equal(L.handName(L.handIdx(c('Kh'),c('Ah'))),'AKs');
// 2. so bài
const cat=t=>L.eval7(H(t))>>20;
assert.deepEqual(['As Ks Qs Js Ts 2d 3c','As 2s 3s 4s 5s Kd Kc','9s 9h 9d 9c 2s 3s 4s','Ks Kh Kd 2s 2h 3c 3d','As 9s 7s 4s 2s Kd Kh','As 2h 3d 4c 5s 9d Jc','7s 7h 7d As Kc 2d 9h','As Ah Kd Kc 3s 3d 9h','As Ah Kd Qc 9s 7d 2h','As Kh Jd 9c 7s 4d 2h'].map(cat),[8,8,7,6,5,4,3,2,1,0]);
assert(L.eval7(H('As Ah Kd Kc Qs 3d 9h'))>L.eval7(H('As Ah Kd Kc 3s 3d 9h')));
assert(L.eval7(H('6s 2h 3d 4c 5s 9d Jc'))>L.eval7(H('As 2h 3d 4c 5s 9d Jc')));
// 3. pot odds: pot 1500+ante 1000, đối thủ bet 5000, call 4000 ở BB
for(let i=0;i<2000;i++){const o=L.genOdds();assert.equal(o.right,Math.round(100*o.tc/(o.pot+o.tc)));assert(o.opts.includes(o.right)&&o.opts.length===4&&new Set(o.opts).size===4);}
// 4. mô phỏng: chip không mất, không âm, mỗi người đủ chip
let t=Date.now(),hands=0;const alln=[0,0,0,0,0,0,0,0,0,0];
while(Date.now()-t<4000){const n=2+Math.floor(Math.random()*8),pl=Array.from({length:n},(_,i)=>({id:i,stack:Math.ceil(Math.random()*(Math.random()<.4?30:300))*100,type:L.pick(L.TYPE_POOL)}));
 const tot=pl.reduce((a,p)=>a+p.stack,0),S=L.newHand({players:pl,btn:Math.floor(Math.random()*n),sb:500,bb:1000,ante:1000}),d=L.shuffled();
 S.pl.forEach((p,i)=>p.cards=[d[2*i],d[2*i+1]]);let k=0,i;
 while((i=L.nextActor(S))>=0){assert(k++<80,'vòng lặp vô hạn');
  if(Math.random()<.15){const all=S.pl[i].stack+S.pl[i].bet,x=Math.random();if(x<.4&&all>S.cur){const m=L.minRaiseTo(S,i);L.apply(S,i,'raise',Math.round(m+Math.random()**3*(all-m)));}else L.apply(S,i,x<.7?'call':'fold');}else L.botAct(S,i);}
 const w=L.settle(S,d.slice(18,23));assert.equal(w.reduce((a,b)=>a+b,0),L.potOf(S));assert.equal(S.pl.reduce((a,p,i)=>a+p.stack+w[i],0),tot);assert(S.pl.every(p=>p.stack>=0));hands++;}
console.log('Mô phỏng',hands,'ván, chip khớp');
// side pot: A 1000, B 3000, C 3000
{const S=L.newHand({players:[1000,3000,3000].map((s,i)=>({id:i,stack:s,type:'std'})),btn:0,sb:500,bb:1000,ante:0});S.pl.forEach((p,i)=>p.cards=H(['As Ah','Ks Kh','Qs Qh'][i]));let i;while((i=L.nextActor(S))>=0)L.apply(S,i,'raise',S.pl[i].stack+S.pl[i].bet);assert.deepEqual(L.settle(S,H('2d 3c 7d 8c Jd')),[3000,4000,0]);}
// 5. chấm điểm hợp lý
const st=(o)=>L.buildSpec({n:9,ante:true,types:['hero',...Array(8).fill('std')],...o});const g=(o,a,to)=>L.grade(st(o),0,a,to);
const U={b:8,st:40,op:null};
const chk=[
 ['AA UTG fold',g({...U,cards:H('As Ah')},'fold'),'bad'],['AA UTG 2.5x',g({...U,cards:H('As Ah')},'raise',2500),'good'],['72o UTG fold',g({...U,cards:H('7s 2h')},'fold'),'good'],['72o UTG raise',g({...U,cards:H('7s 2h')},'raise',2200),'bad'],
 ['AA UTG 10x',g({...U,cards:H('As Ah')},'raise',10000),'bad'],['AKs UTG 4x',g({...U,cards:H('As Ks')},'raise',4500),'ok'],['A5s BTN 2.2x',g({b:2,st:40,op:null,cards:H('As 5s')},'raise',2200),'good'],
 ['A8s BTN 8BB jam',g({b:2,st:8,op:null,cards:H('As 8s')},'raise',8000),'good'],['A8s BTN 8BB fold',g({b:2,st:8,op:null,cards:H('As 8s')},'fold'),'bad'],
 ['K9o BTN 10BB jam',g({b:2,st:10,op:null,cards:H('Ks 9h')},'raise',10000),'good'],['QQ BB gặp jam 10BB BTN call',g({b:0,st:10,op:2,cards:H('Qs Qh')},'call'),'good'],['72o BB gặp jam call',g({b:0,st:10,op:2,cards:H('7s 2h')},'call'),'bad'],['KK 100BB jam UTG',g({...U,st:100,cards:H('Ks Kh')},'raise',100000),'bad']];
for(const [n,r,e] of chk)console.log(r.grade===e?'ok ':'XX ',n,r.grade,'(cần',e+')','mất',r.loss.toFixed(2),'size',r.sizeLoss.toFixed(2),r.sizeNote,'tốt nhất',r.best.act,r.best.to);
// 6. sinh câu hỏi
t=Date.now();for(let i=0;i<150;i++){for(const k of ['rfi','vsr']){const sp=L.genSpec(k,{n:i%2?6:9,stacks:[8,15,25,40]}),S=L.buildSpec(sp);assert.equal(L.nextActor(S),0);assert(k==='rfi'?S.agg<0:S.agg>0);}}
console.log('300 câu',Date.now()-t,'ms');t=Date.now();let ok=0;for(let i=0;i<20;i++){const [a,b]=L.genTypeSet().map(s=>{const S=L.buildSpec(s);assert.equal(L.nextActor(S),0);return L.analyze(S,0).of(L.handIdx(...s.cards)).best.act});ok+=(a==='fold')!==(b==='fold');}console.log('cặp khác đối thủ đổi đáp án:',ok+'/20',Date.now()-t,'ms');
if(chk.some(([n,r,e])=>r.grade!==e))process.exitCode=1;
