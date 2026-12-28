// Vẽ icon con bích ra PNG, không cần thư viện
const z=require('zlib'),fs=require('fs'),path=require('path');
const crc=b=>{let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c&1?c>>>1^0xedb88320:c>>>1}return ~c>>>0};
const ch=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),l=Buffer.alloc(4),e=Buffer.alloc(4);l.writeUInt32BE(d.length);e.writeUInt32BE(crc(b));return Buffer.concat([l,b,e])};
const inS=(x,y)=>Math.hypot(x+.17,y-.08)<.185||Math.hypot(x-.17,y-.08)<.185||(y>-.36&&y<.08&&Math.abs(x)<(y+.36)*.74)||(y>=.05&&y<.36&&Math.abs(x)<.03+Math.max(0,y-.16)**2*3.2);
for(const n of [192,512]){const raw=Buffer.alloc(n*(n*4+1));for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=0;for(let q=0;q<9;q++)a+=inS((i+(q%3+.5)/3)/n-.5,(j+(Math.floor(q/3)+.5)/3)/n-.5)/9;
 const o=j*(n*4+1)+1+i*4;[[16,242],[32,184],[31,75]].forEach(([b,f],k)=>raw[o+k]=b+(f-b)*a);raw[o+3]=255}
 const h=Buffer.alloc(13);h.writeUInt32BE(n);h.writeUInt32BE(n,4);h[8]=8;h[9]=6;
 fs.writeFileSync(path.join(__dirname,'..',`icon-${n}.png`),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',h),ch('IDAT',z.deflateSync(raw)),ch('IEND',Buffer.alloc(0))]))}
