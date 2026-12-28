// Server nhỏ để chạy thử trên máy: node tools/serve.js
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(root, u);
  if (!f.startsWith(root + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': (T[path.extname(f)] || 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-cache' }); r.end(e ? 'Không thấy' : d); });
}).listen(8123, '127.0.0.1', () => console.log('Mở http://localhost:8123'));
