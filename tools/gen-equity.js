// Tính sẵn tỉ lệ thắng all-in của 169 x 169 tay bài (Monte Carlo) -> equity.js
const fs = require('fs'), path = require('path');
const { handIdx, eval7 } = require('./load')(['cards.js'], 'handIdx,eval7');
const N = 8000, by = Array.from({ length: 169 }, () => []);
for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) by[handIdx(a, b)].push([a, b]);
const out = new Uint8Array(169 * 169), A = new Array(7), B = new Array(7), R = n => Math.floor(Math.random() * n);
for (let i = 0; i < 169; i++) for (let j = i; j < 169; j++) {
  if (i === j) { out[i * 169 + j] = 125; continue; }
  let w = 0;
  for (let k = 0; k < N; k++) {
    let x, y;
    do { x = by[i][R(by[i].length)]; y = by[j][R(by[j].length)]; } while (x[0] === y[0] || x[0] === y[1] || x[1] === y[0] || x[1] === y[1]);
    A[0] = x[0]; A[1] = x[1]; B[0] = y[0]; B[1] = y[1];
    for (let z = 2; z < 7; z++) { let c, ok; do { c = R(52); ok = c !== B[0] && c !== B[1]; for (let q = 0; q < z; q++) if (A[q] === c) ok = false; } while (!ok); A[z] = B[z] = c; }
    const p = eval7(A), q = eval7(B); w += p > q ? 1 : p === q ? .5 : 0;
  }
  out[i * 169 + j] = Math.round(w / N * 250); out[j * 169 + i] = 250 - out[i * 169 + j];
}
fs.writeFileSync(path.join(__dirname, '..', 'equity.js'), '// Tự sinh bởi tools/gen-equity.js – không sửa tay\nconst EQ_B64="' + Buffer.from(out).toString('base64') + '";\nconst EQ=Uint8Array.from(atob(EQ_B64),c=>c.charCodeAt(0));\n');
