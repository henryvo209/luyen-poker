// Kiểm thử flop/turn/river: node tools/test-post.js
const assert=require('assert');const L=require('./load')(['cards.js','equity.js','engine.js','post.js'],'RANKS,eval7,ctxOf,eqAll,eqHero,comboIdx,C2,newHand,nextActor,settle,potOf,botPlay,doAct,dealNext,startHand,shuffled,pick,TYPE_POOL,liveOf,minRaiseTo,gradePost,genPost,replay,handDesc,postPolicy,newStreet,topRange');
const H=t=>t.split(' ').map(t=>L.RANKS.indexOf(t[0])*4+'shdc'.indexOf(t[1]));
C2chk:for(let k=0;k<1326;k++)assert.equal(L.comboIdx(...L.C2[k]),k);
// equity: so với đếm vét cạn
{const b=H('Qs 7h 2h'),x=L.ctxOf(b),w=new Float32Array(1326);w[L.comboIdx(...H('Qd Kc'))]=1;const h=L.comboIdx(...H('Ah 5h')),u=H('Ah 5h'),v=H('Qd Kc');let s=0,n=0;for(let i=0;i<52;i++)for(let j=i+1;j<52;j++){if([...b,...u,...v].some(c=>c===i||c===j))continue;const p=L.eval7([...u,...b,i,j]),q=L.eval7([...v,...b,i,j]);s+=p>q?1:p===q?.5:0;n++}
 const e=L.eqHero(x,h,[w]);console.log('nut flush draw vs top pair: đúng',(s/n).toFixed(3),'app',e.toFixed(3));assert(Math.abs(s/n-e)<.05);assert(Math.abs(L.eqAll(x,w)[h]-e)<.02);}
assert.equal(L.handDesc(H('Ah 5h'),H('Qs 7h 2h')),'Bài cao, chờ thùng');assert.equal(L.handDesc(H('9s 8d'),H('7h 6c 2h')),'Bài cao, chờ sảnh hai đầu');
// mô phỏng đủ 4 vòng
let t=Date.now(),hands=0,cnt=[0,0,0,0],show=0;while(Date.now()-t<9000){const n=2+Math.floor(Math.random()*8),pl=Array.from({length:n},()=>({stack:Math.ceil(Math.random()*(Math.random()<.4?30:300))*100+100,type:L.pick(L.TYPE_POOL)})),tot=pl.reduce((a,p)=>a+p.stack,0),S=L.startHand({players:pl,btn:Math.floor(Math.random()*n),sb:500,bb:1000,ante:1000,deck:L.shuffled()});S.fast=true;let k=0;
 for(;;){const i=L.nextActor(S);if(i<0){if(S.street===3||S.pl.filter(p=>!p.folded).length<2)break;cnt[S.street]++;L.dealNext(S);continue}assert(k++<150);
  if(Math.random()<.15){const all=S.pl[i].stack+S.pl[i].bet,x=Math.random();if(x<.4&&all>S.cur){const m=L.minRaiseTo(S,i);L.doAct(S,i,'raise',Math.round(m+Math.random()**3*(all-m)))}else L.doAct(S,i,x<.7||S.cur<=S.pl[i].bet?'call':'fold',0)}else L.botPlay(S,i);}
 const w=L.settle(S,S.board);assert.equal(w.reduce((a,b)=>a+b,0),L.potOf(S));assert.equal(S.pl.reduce((a,p,i)=>a+p.stack+w[i],0),tot);assert(S.pl.every(p=>p.stack>=0));if(L.liveOf(S,-1).length>1)show++;hands++}
console.log('Mô phỏng',hands,'ván đủ vòng, chip khớp; tới flop/turn/river',cnt.slice(0,3).join('/'),'lật bài',show);
// tình huống mẫu: anh BTN mở 2,5BB, BB call, 40BB
const mk=(me,board,acts,ty='std',vil='Ks Jd')=>{const dk=[...H(me),...H('2c 2d'),...H(vil)];const hd={players:[{stack:40000,type:'std'},{stack:40000,type:'std'},{stack:40000,type:ty}],btn:0,sb:500,bb:1000,ante:1000,deck:[...dk,...H(board)]};const S=L.startHand(hd);L.doAct(S,0,'raise',2500);L.doAct(S,1,'fold',0);L.doAct(S,2,'call',0);L.dealNext(S);for(const a of acts){if(a==='deal')L.dealNext(S);else L.doAct(S,L.nextActor(S),a[0],a[1]?a[1]+S.base:0)}assert.equal(L.nextActor(S),0);return S};
const X=[['call',0]],chk=[];const add=(n,S,a,to,exp)=>{const t=Date.now(),g=L.gradePost(S,0,a,to?to+S.base:0);const good=exp.includes(g.grade);chk.push(good);console.log(good?'ok ':'XX ',n,'->',g.grade,'mất',g.loss.toFixed(2),'| '+Object.entries(g.res).map(([k,v])=>k+' '+v.ev.toFixed(2)+'(f'+Math.round(v.pf*100)+' e'+Math.round(v.eq*100)+')').join(' '),Date.now()-t+'ms')};
const B='Qs 7h 2h 9c 3d';
add('Set QQ flop bet 1/2',mk('Qd Qc',B,X),'raise',3300,['good']);
add('Set QQ flop fold trước bet',mk('Qd Qc',B,[['raise',3000]]),'fold',0,['bad']);
add('AQ flop bet',mk('As Qd',B,X),'raise',3300,['good']);
add('AQ gặp bet 1/2: call',mk('As Qd',B,[['raise',3000]]),'call',0,['good','ok']);
add('54o gặp bet pot: call',mk('5s 4d',B,[['raise',6000]]),'call',0,['bad']);
add('54o gặp bet pot: fold',mk('5s 4d',B,[['raise',6000]]),'fold',0,['good','ok']);
add('A5hh draw gặp bet 1/2: fold',mk('Ah 5h',B,[['raise',3000]]),'fold',0,['bad','ok']);
add('A5hh draw gặp bet 1/2: call',mk('Ah 5h',B,[['raise',3000]]),'call',0,['good']);
add('K4o flop check',mk('Kd 4s',B,X),'call',0,['good','ok']);
add('K4o flop c-bet nhỏ',mk('Kd 4s',B,X),'raise',2000,['good','ok']);
const R=[...X,['call',0],'deal',...X,['call',0],'deal'];
add('River 54o gặp bet pot: call',mk('5s 4d',B,[...R,['raise',6000]]),'call',0,['bad']);
add('River set gặp bet: fold',mk('Qd Qc',B,[...R,['raise',4000]]),'fold',0,['bad']);
add('River set check lại',mk('Qd Qc',B,[...R,...X]),'call',0,['bad','ok']);
add('River set bet pot',mk('Qd Qc',B,[...R,...X]),'raise',5000,['good']);
add('River 54o bluff vào người call nhiều đã call 2 vòng',mk('5s 4d',B,[...X,['raise',3500],['call',0],'deal',...X,['raise',8000],['call',0],'deal',...X],'station'),'raise',15000,['bad','ok']);
add('AA all-in 37BB flop',mk('As Ad',B,X),'raise',37500,['ok','bad']);
t=Date.now();const mg={};for(let i=0;i<40;i++){const q=L.genPost(),S=L.replay(JSON.parse(JSON.stringify(q)));assert.equal(L.nextActor(S),0);assert(S.street>0);const g=L.gradePost(S,0,'call',0);mg[g.best.act]=(mg[g.best.act]||0)+1}console.log('40 câu postflop',Date.now()-t,'ms, tốt nhất:',mg);
if(chk.includes(false))process.exitCode=1;
