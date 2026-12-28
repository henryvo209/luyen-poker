// In bảng bài: node tools/grid.js <số người sau> <stack BB>
const L=require('./load')(['cards.js','equity.js','engine.js'],'handName,analyze,buildSpec');
for(const a of process.argv.slice(2)){const [b,st]=a.split(',').map(Number);console.log('sau',b,'stack',st);const an=L.analyze(L.buildSpec({n:9,b,st,op:null,ante:true,types:['hero',...Array(8).fill('std')],cards:[0,1]}),0);
for(let r=0;r<13;r++)console.log([...Array(13).keys()].map(c=>{const h=r*13+c,k=an.of(h).best.act;return (k==='fold'?'  . ':({raise:'R',jam:'J',call:'c'})[k]+L.handName(h).slice(0,3)).padEnd(5)}).join(''));}
