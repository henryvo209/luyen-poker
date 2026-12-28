// In tỉ lệ bài mở/call mà mô hình cho là đúng, để so với bảng chuẩn
const L=require('./load')(['cards.js','equity.js','engine.js'],'handIdx,handName,EQ,COMBOS,ORDER,analyze,buildSpec,POS,PCTL');
const idx=n=>[...Array(169).keys()].find(h=>L.handName(h)===n);
console.log('AA-KK',L.EQ[idx('AA')*169+idx('KK')]/250,'AKs-QQ',L.EQ[idx('AKs')*169+idx('QQ')]/250,'72o-AA',L.EQ[idx('72o')*169+idx('AA')]/250);
console.log('Thứ hạng',L.ORDER.slice(0,45).map(L.handName).join(' '));
const show=(sp)=>{const an=L.analyze(L.buildSpec({n:9,ante:true,types:['hero',...Array(8).fill('std')],cards:[0,1],...sp}),0);const m={};const lo=[];
 for(let h=0;h<169;h++){const b=an.of(h).best;m[b.act]=(m[b.act]||0)+L.COMBOS[h]/13.26;if(b.act!=='fold')lo.push(h)}
 const o=an.of(idx('AA')).res;return Object.entries(m).map(([k,v])=>k+' '+v.toFixed(0)+'%').join(' ')+' | AA '+Object.entries(o).map(([k,v])=>k+':'+v.ev.toFixed(1)).join(' ')+' | yếu nhất '+lo.sort((a,b)=>L.PCTL[b]-L.PCTL[a]).slice(0,6).map(L.handName).join(' ');};
let t=Date.now();
for(const st of [100,40,25,15,10,6])for(const b of [8,5,3,2,1])console.log(st+'BB',L.POS[b],show({b,st,op:null}));
for(const st of [100,40,25,12])for(const [op,b] of [[8,2],[3,2],[2,1],[2,0],[1,0]])console.log(st+'BB',L.POS[op],'mở, anh',L.POS[b],show({b,st,op}));
for(const ty of ['nit','std','station','maniac','lag'])console.log('SB 15BB gặp',ty,show({b:1,st:15,op:null,types:['hero',ty,...Array(7).fill('std')]}),'\n   BTN '+ty+' mở 12BB, anh BB',show({b:0,st:12,op:2,types:['hero',...Array(6).fill('std'),ty,'std']}));
console.log(Date.now()-t,'ms');
