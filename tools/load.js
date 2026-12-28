// Nạp các file của app vào Node để kiểm thử
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = (files, names) => vm.runInThisContext(
  '(()=>{' + files.map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + `\nreturn {${names}}})()`);
