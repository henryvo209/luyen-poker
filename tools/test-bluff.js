// Kiểm thử phần bluff: node tools/test-bluff.js
const assert=require('assert');global.localStorage={getItem:()=>null,setItem(){}};
const L=require('./load')(['cards.js','equity.js','engine.js','post.js','storage.js','report.js'],'RANKS,genBluff,replay,gradePost,record,bluffOf,bluffStats,explain,potOf,startHand,doAct,dealNext,nextActor,shuffled,PCTL,handIdx');
const H=t=>t.split(' ').map(t=>L.RANKS.indexOf(t[0])*4+'shdc'.indexOf(t[1]));
// công thức hoà vốn: pot 100, bluff 100, 0% equity -> cần fold 50%; bet nửa pot -> 33%
const base={sit:'r0',act:'raise',own:0,st:500,tc:0,pt:100,to:100,eq0:.1,board:[1,2,3,4,5],g:'good',mine:{eq:0,pf:.6,ev:.6*100-.4*100},res:{call:0},vs:['std']};
assert.equal(L.bluffOf(base).need,.5);assert(Math.abs(L.bluffOf({...base,to:50,mine:{eq:0,pf:.6,ev:60-20}}).need-1/3)<1e-9);
assert.equal(L.bluffOf({...base,mine:{eq:.8,pf:.6}}),null);assert.equal(L.bluffOf({...base,ai:true}),null);assert.equal(L.bluffOf({...base,own:undefined}),null);
assert(/semi/.test(L.bluffOf({...base,sit:'f0',board:[1,2,3],mine:{eq:.3,pf:.5,ev:20}}).name));
// cùng tình huống, khác kiểu đối thủ: tỉ lệ nên bluff phải là quá chặt > call nhiều
const t0=Date.now(),out={};for(const ty of ['nit','std','lag','maniac','station'])out[ty]={n:0,bl:0,pf:0};
for(let k=0;k<400&&Date.now()-t0<12000;k++){const d=L.shuffled(),h=d.slice(0,2);if(L.PCTL[L.handIdx(...h)]>.45)continue;
 for(const ty in out){const S=L.startHand({players:[40000,40000,40000].map(s=>({stack:s,type:ty})),btn:0,sb:500,bb:1000,ante:1000,deck:d});L.doAct(S,0,'raise',2500);L.doAct(S,1,'fold',0);L.doAct(S,2,'call',0);S.fast=true;L.dealNext(S);L.doAct(S,2,'call',0);const r=L.gradePost(S,0,'call',0).res;if(r.call.eq>.42||!r.raise)continue;out[ty].n++;out[ty].pf+=r.raise.pf;if(r.raise.ev>r.call.ev)out[ty].bl++;}}
for(const ty in out)console.log(ty,'bài yếu',out[ty].n,'nên bluff',Math.round(100*out[ty].bl/out[ty].n)+'%','họ fold',Math.round(100*out[ty].pf/out[ty].n)+'%');
assert(out.nit.pf/out.nit.n>out.station.pf/out.station.n);
(async()=>{let t=Date.now(),mx=0,yes=0,kinds={};const ds=[];for(let i=0;i<20;i++){const a=Date.now(),q=await L.genBluff();mx=Math.max(mx,Date.now()-a);const S=L.replay(q);assert.equal(L.nextActor(S),0);const g0=L.gradePost(S,0,'call',0);if(g0.best.act!=='call')yes++;const to=i%2&&g0.size?Math.round(g0.size[0]):0,g=to?L.gradePost(S,0,'raise',to):g0,d=L.record(S,0,g);d.won=i%4===1;ds.push(d);const b=L.bluffOf(d);kinds[b?b.kind:'không']=(kinds[b?b.kind:'không']||0)+1;assert(!/NaN|undefined/.test(L.explain(d).join(' ')));}
console.log('20 câu bluff',Date.now()-t,'ms, lâu nhất',mx,'ms; nên bluff',yes+'/20',kinds);const s=L.bluffStats(ds);console.log(s.did.length,s.good.length,s.miss.length,s.tips);})().catch(e=>{console.log(e);process.exit(1)});
