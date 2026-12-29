// app.js – các màn hình và vòng chơi
const $ = s => document.querySelector(s), app = $('#app');
const fmt = n => Math.round(+n || 0).toLocaleString('vi-VN');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let run = 0;           // mỗi lần đổi màn hình tăng lên 1 để dừng vòng chơi cũ
let act = {};          // các nút đang có trên màn hình: tên -> hàm
function show(html, actions = {}) { app.innerHTML = html; act = actions; window.scrollTo(0, 0); }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && act[b.dataset.a]) act[b.dataset.a](b.dataset.v, b); });
const head = (t, back = true) => `<div class="top">${back ? '<button data-a="home" aria-label="Về trang chủ">←</button>' : ''}<b>${t}</b></div>`;
const cardH = (c, s = '') => `<span class="pc ${s} ${['', 'r', 'b', 'g'][su(c)]}"><span>${RANKS[rk(c)] === 'T' ? '10' : RANKS[rk(c)]}</span><span>${SUITS[su(c)]}</span></span>`;

/* ---------- TRANG CHỦ ---------- */
function home() {
  run++; const w = week(), due = dueReviews().length, last = DB.tours.at(-1), top = last && leaks(last.decs)[0];
  show(`<h1>Luyện Poker</h1><p class="mut">Tournament · đủ 4 vòng cược · blind tăng theo thời gian</p>
  <div class="stats"><div><b>${streak()}</b>ngày liên tiếp</div><div><b>${w.n ? Math.round(100 * w.g / w.n) + '%' : '–'}</b>tốt trong 7 ngày</div><div><b>${DB.tours.length}</b>tour đã đánh</div></div>
  ${DB.cur ? '<button class="pri wide" data-a="resume">Tiếp tục tour đang dở</button><button class="wide" data-a="tour">Bắt đầu tour mới</button>' : '<button class="pri wide" data-a="tour">Chạy giải</button>'}
  ${due ? `<button class="wide" data-a="d" data-v="review">Ôn câu sai: ${due} câu đến hạn</button>` : ''}
  ${top ? `<button class="wide" data-a="leak">Luyện lỗi lớn nhất tour trước</button>` : ''}
  <h2>Luyện nhanh, mỗi lượt 10 câu</h2><div class="list">
  <button data-a="d" data-v="rfi">Mở bài<small>Mọi người fold tới anh, stack 15 / 25 / 40BB</small></button>
  <button data-a="d" data-v="push">Push/fold<small>Stack từ 5 đến 14BB, all-in hoặc fold</small></button>
  <button data-a="d" data-v="vsr">Đối phó raise và all-in<small>Fold, call hay raise lại</small></button>
  <button data-a="d" data-v="post">Flop, turn, river<small>Check, bet, call hay fold khi đã có bài chung</small></button>
  <button data-a="d" data-v="bluff">Bluff hay không?<small>Bài yếu, chưa ai bet: bluff hay check</small></button>
  <button data-a="d" data-v="types">Cùng tay bài, khác đối thủ<small>Tập đổi cách đánh theo kiểu người chơi</small></button>
  <button data-a="d" data-v="odds">Pot odds có ante<small>Cần bao nhiêu % equity để call</small></button></div>
  <div class="acts"><button data-a="chart">Bảng bài</button><button data-a="hist">Lịch sử tour</button><button data-a="set">Cài đặt</button></div><button class="wide" data-a="guide">Giải thích kiểu đối thủ, vị trí và thuật ngữ</button>`,
  { home, tour: () => { if (DB.cur && !confirm('Bỏ tour đang dở để bắt đầu tour mới?')) return; tourStart(); }, resume: () => tourLoop(DB.cur), d: drill, leak: () => drill('leak', null, top), chart: () => chart(), guide: () => guide(), hist, set: settings });
}

/* ---------- BÀN CHƠI ---------- */
// Hiện số tiền theo chip hoặc theo BB, đổi được ngay giữa ván
const amt = (n, bb) => { if (!DB.set.inBB) return fmt(n); const x = Math.round(n / bb * 10) / 10; return dec(x, x % 1 ? 1 : 0) + 'BB'; };
let lastTable = null, refreshCtl = null;
document.addEventListener('click', e => {
  if (!e.target.closest('[data-unit]')) return;
  DB.set.inBB = !DB.set.inBB; save(); const t = $('.table'); if (t && lastTable) t.outerHTML = tableH(...lastTable); if (refreshCtl) refreshCtl();
});
// Ghế 0 (anh) ở dưới, các ghế khác trải đều phía trên, chừa chỗ cho 2 lá bài của anh
const ellipse = (k, n) => { if (!k) return [50, 86]; const a = Math.PI / 2 + .95 + (2 * Math.PI - 1.9) * (n > 2 ? (k - 1) / (n - 2) : .5); return [50 + 39 * Math.cos(a), 42 + 35 * Math.sin(a)]; };
// slots: danh sách id theo ghế cố định; hero luôn ở dưới cùng
function tableH(S, hero, { slots, turn = -1, board = null, reveal = false, note = '' } = {}) {
  lastTable = [S, hero, { slots, turn, board, reveal, note }];
  if (!board && S.board.length) board = S.board;
  slots ||= S.pl.map((_, k) => S.pl[(hero + k) % S.n].id);
  const seats = slots.map((id, k) => {
    const i = S.pl.findIndex(p => p.id === id); if (i < 0) return '';
    const p = S.pl[i], [x, y] = ellipse(k, slots.length), me = i === hero, ty = TYPES[p.type];
    return `<div ${me ? '' : `role="button" tabindex="0" data-seat="${posName(S, i)}" data-type="${ty && DB.set.showType ? p.type : ''}"`} class="seat ${me ? 'hero' : ''} ${p.folded ? 'off' : ''} ${turn === i ? 'turn' : ''}" style="left:${x}%;top:${y}%">
      <b>${posName(S, i)}</b> ${i === S.btn ? '<span class="btn">D</span>' : ''} ${!me && ty && DB.set.showType ? `<div class="ty t-${p.type}">${ty.name}</div>` : ''}
      ${me || (reveal && !p.folded) ? `<div class="cards">${p.cards.map(c => cardH(c, me ? '' : 's')).join('')}</div>` : ''}
      <div>${DB.set.inBB ? '' : (me ? fmt(p.stack) : short(p.stack)) + ' · '}${dec(p.stack / S.bb, p.stack / S.bb < 10 ? 1 : 0)}BB</div>${p.bet > S.base || p.last ? `<div class="bet">${p.folded ? 'Fold' : (p.last ? p.last + ' ' : '') + (p.bet > S.base ? amt(p.bet - S.base, S.bb) : '')}</div>` : ''}</div>`;
  }).join('');
  return `<div class="table"><div class="felt"></div><div class="mid">${S.street ? STREET[S.street] + ' · ' : ''}Pot<b>${amt(potOf(S), S.bb)}</b>${board ? `<div class="board">${board.map(c => cardH(c, 'm')).join('')}</div>` : ''}Blind ${fmt(S.sb)}/${fmt(S.bb)}${S.dead && !S.street ? ' · ante ' + fmt(S.dead) : ''}<div>${typeof note === 'function' ? note() : note}</div><button class="unit" data-unit>Xem theo ${DB.set.inBB ? 'chip' : 'BB'}</button></div>${seats}</div>`;
}
const short = n => (n >= 1000 ? dec(n / 1000, n >= 100000 || n % 1000 === 0 ? 0 : 1) + 'k' : fmt(n));
/* ---------- CỬA SỔ PHỤ: giải thích ký hiệu và lịch sử ván ---------- */
const dlg = document.createElement('dialog'); document.body.append(dlg);
function openDlg(html) { dlg.innerHTML = `<div class="top"><b></b><button data-close>Đóng</button></div>${html}`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
const seatInfo = e => { const s = e.target.closest('[data-seat]'); if (s) guide(s.dataset.seat, s.dataset.type); };
document.addEventListener('click', seatInfo);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.seat) seatInfo(e); });
const TYPE_INFO = {
  std: ['Đánh cân bằng, chọn bài vừa phải theo vị trí.', 'Đánh theo bảng bài chuẩn, không cần chỉnh nhiều.'],
  station: ['Rất hay call, ít khi raise, khó làm họ fold.', 'Bài mạnh thì bet to và bet nhiều vòng. Hạn chế bluff.'],
  nit: ['Chỉ chơi bài mạnh, dễ fold khi bị bet.', 'Hay lấy blind của họ. Khi họ raise hoặc call to thì cẩn thận, thường là bài thật.'],
  lag: ['Chơi nhiều bài, raise và bluff thường xuyên.', 'Call rộng hơn bình thường, để họ tự bluff khi anh có bài khá.'],
  maniac: ['Hay all-in hoặc bet rất to với cả bài yếu.', 'Đợi bài khá rồi call all-in. Đừng cố bluff họ.'],
};
const POS_INFO = { UTG: 'Đánh đầu tiên trước flop, cần bài mạnh nhất.', 'UTG+1': 'Đánh thứ hai, vẫn cần bài mạnh.', MP: 'Vị trí giữa bàn.', LJ: 'Vị trí giữa, ngay trước HJ.', HJ: 'Cách nút chia bài 2 ghế, bắt đầu mở rộng bài được.', CO: 'Ngồi ngay trước BTN, vị trí tốt.', BTN: 'Nút chia bài, đánh sau cùng sau flop. Vị trí tốt nhất.', SB: 'Đặt blind nhỏ, đánh đầu tiên sau flop. Vị trí khó nhất.', BB: 'Đặt blind lớn và ante, đánh cuối cùng trước flop.', 'BTN/SB': 'Chỉ còn 2 người: vừa là nút chia bài vừa đặt blind nhỏ.' };
const typeCard = k => `<div class="card"><p><b class="t-${k}">${TYPES[k].name}</b></p><p>${TYPE_INFO[k][0]}</p><p class="mut">Cách đánh: ${TYPE_INFO[k][1]}</p></div>`;
function guide(pos, type) {
  if (pos) return openDlg(`<h2>Đối thủ ở ${pos}</h2><p>${POS_INFO[pos] || ''}</p>${TYPES[type] ? typeCard(type) : ''}`);
  openDlg(`<h2>Kiểu đối thủ</h2>${Object.keys(TYPES).map(typeCard).join('')}<h2>Vị trí ngồi</h2><div class="card">${Object.entries(POS_INFO).map(([k, v]) => `<p><b>${k}</b>: ${v}</p>`).join('')}</div>
  <h2>Từ hay gặp</h2><div class="card"><p><b>BB</b> (đơn vị): 1 blind lớn. Stack 20BB là còn 20 lần blind lớn.</p><p><b>Range</b>: tất cả bài mà một người có thể đang cầm.</p><p><b>Equity</b>: phần trăm thắng nếu lật bài tới cuối.</p><p><b>Bluff</b>: bet hoặc raise bằng bài yếu để đối thủ fold.</p><p><b>Semi-bluff</b>: bluff khi bị call vẫn còn cơ hội thắng, ví dụ đang chờ thùng hoặc sảnh.</p><p><b>EV</b>: số chip lời hoặc lỗ trung bình về lâu dài.</p></div>`);
}
// Lịch sử ván: hands lấy từ tour, decs để ghép nhận xét
function handsDlg(hands, decs, filter = 'join') {
  const by = {}; decs.forEach(d => (by[d.hd] ||= []).push(d));
  const bad = h => (by[h.hd] || []).some(d => d.g !== 'good'), F = { join: ['Có tham gia', h => h.join], bad: ['Có lỗi', bad], all: ['Tất cả', () => true] };
  const list = hands.filter(F[filter][1]).reverse(), worst = h => (by[h.hd] || []).reduce((a, d) => (d.g === 'bad' || (d.g === 'ok' && a !== 'bad') ? d.g : a), 'good');
  openDlg(`<h2>Lịch sử ván bài</h2><div class="chips">${Object.entries(F).map(([k, v]) => `<button data-f="${k}" class="${k === filter ? 'on' : ''}">${v[0]} (${hands.filter(v[1]).length})</button>`).join('')}</div>
  <div class="list">${list.map(h => `<details class="card hand" data-h="${+h.hd}"><summary><span class="cards">${h.c.map(c => cardH(+c, 's')).join('')}</span><span class="grow">Ván ${+h.hd} · ${esc(h.pos)}<small>${dec(+h.st)}BB · blind ${fmt(h.sb)}/${fmt(h.bb)}</small></span><span><b class="${h.net > 0 ? 'good' : h.net < 0 ? 'bad' : ''}">${h.net > 0 ? '+' : ''}${dec(+h.net)}BB</b>${by[h.hd] ? `<small class="${worst(h)}">${GR[worst(h)]}</small>` : ''}</span></summary><div class="body"></div></details>`).join('') || '<p class="mut">Chưa có ván nào trong mục này.</p>'}</div>`);
  dlg.querySelectorAll('[data-f]').forEach(b => b.onclick = () => handsDlg(hands, decs, b.dataset.f));
  dlg.querySelectorAll('.hand').forEach(e => e.ontoggle = () => { const b = e.querySelector('.body'); if (e.open && !b.innerHTML) b.innerHTML = handBody(hands.find(h => h.hd === +e.dataset.h), by[e.dataset.h] || []); });
}
function handBody(h, ds) {
  return `${h.board.length ? `<div class="cards" style="justify-content:flex-start">${h.board.map(c => cardH(+c, 's')).join('')}</div>` : ''}
  ${h.lines.map(x => `<p>${esc(x)}</p>`).join('')}<p><b>${esc(h.end)}</b></p>
  ${h.opp.length ? `<p class="mut">Bài của đối thủ đã vào ván:</p>${h.opp.map(o => `<div class="top"><span class="cards">${o.c.map(c => cardH(+c, 's')).join('')}</span><span class="grow">${esc(o.pos)} · <b class="t-${esc(o.type)}">${(TYPES[o.type] || TYPES.std).name}</b><small>${esc(o.desc)}${o.fold ? ', đã fold' : ''}</small></span></div>`).join('')}` : ''}
  ${ds.length ? `<p class="mut">Quyết định của anh:</p>${ds.map(d => `<div class="sub"><p><b>${isPost(d) ? { f: 'Flop', t: 'Turn', r: 'River' }[d.sit[0]] : 'Preflop'}</b>: ${actName(d)} · <span class="${d.g}">${GR[d.g]}</span>${d.g === 'good' ? '' : `, nên ${bestName(d)}, mất khoảng ${dec(+d.loss, 2)}BB`}</p>${explain(d).map(x => `<p class="mut">${x}</p>`).join('')}</div>`).join('')}` : ''}`;
}
// Hiện nút và chờ anh quyết định. Trả về {act, to}
function askHero(S, i, { pushOnly = false, confirmJam = false, paused = () => false } = {}) {
  const p = S.pl[i], all = p.stack + p.bet, tc = Math.min(S.cur - p.bet, p.stack), B = S.base, min = minRaiseTo(S, i) - B, top = all - B, isBet = S.street > 0 && S.agg < 0, me = run;
  const others = S.pl.some((q, j) => j !== i && !q.folded && !q.allin), canR = !pushOnly && others && top > min, canJ = others && all > S.cur;
  $('#ctl').innerHTML = `${DB.set.limit ? '<div class="bar"><i id="tm" style="width:100%"></i></div>' : ''}
    ${canR ? `<div class="rz"><input type="range" id="rs" aria-label="Kéo chọn số chip raise" min="${min}" max="${top}" step="100" value="${min}"><input type="number" id="rn" aria-label="Số chip raise tới" inputmode="decimal" step="any"></div><p class="mut" id="ri"></p>` : ''}
    <div class="acts">${tc > 0 ? '<button class="f" data-a="fold">Fold</button>' : ''}${pushOnly && tc <= 0 ? '' : pushOnly ? '' : `<button class="c" data-a="call">${tc > 0 ? 'Call<br><span id="cb"></span>' : 'Check'}</button>`}
    ${canR ? `<button class="pri" data-a="raise">${isBet ? 'Bet' : 'Raise tới'}<br><span id="rb"></span></button>` : ''}${canJ ? `<button class="j" data-a="jam"><span id="jb"></span></button>` : ''}</div>`;
  return new Promise(res => {
    let val = min, armed = false, left = DB.set.limit * 1000, tick;
    const end = r => { clearInterval(tick); refreshCtl = null; act = { ...act, fold: null, call: null, raise: null, jam: null }; res(r); };
    const valid = () => val >= min && val <= top;
    const upd = () => { if (!canR) return; const ok = valid(); $('#ri').textContent = ok ? `${DB.set.inBB ? fmt(val) + ' chip' : dec(val / S.bb) + 'BB'} · ${S.street ? Math.round(100 * (val + B - p.bet) / potOf(S)) + '% pot · ' : ''}bỏ thêm ${Math.round(100 * (val + B - p.bet) / p.stack)}% stack còn lại` : `Nhập từ ${amt(min, S.bb)} đến ${amt(top, S.bb)}`; $('#ri').className = ok ? 'mut' : 'err'; $('#rb').textContent = ok ? amt(val, S.bb) : '?'; };
    const box = () => { $('#rn').value = DB.set.inBB ? Math.round(val / S.bb * 10) / 10 : val; };
    refreshCtl = () => { // vẽ lại chữ trên nút khi đổi đơn vị, giữ nguyên số đang chọn
      if (me !== run || !$('#ctl')) return; if ($('#cb')) $('#cb').textContent = amt(tc, S.bb); if ($('#jb') && !armed) $('#jb').innerHTML = 'All-in<br>' + amt(top, S.bb);
      if (canR) { $('#rn').setAttribute('aria-label', DB.set.inBB ? 'Số BB raise tới' : 'Số chip raise tới'); box(); upd(); }
    };
    if (canR) {
      $('#rs').oninput = e => { val = +e.target.value; if (val + 100 > top) val = top; box(); upd(); };
      $('#rn').oninput = e => { const x = +e.target.value || 0; val = Math.round(DB.set.inBB ? x * S.bb : x); if (DB.set.inBB) { const near = S.bb * .051; if (Math.abs(val - min) < near) val = min; else if (Math.abs(val - top) < near) val = top; } $('#rs').value = val; upd(); };
    }
    refreshCtl();
    Object.assign(act, { fold: () => end({ act: 'fold', to: 0 }), call: () => end({ act: 'call', to: S.cur }), raise: () => { if (valid()) end({ act: 'raise', to: val + B }); },
      jam: () => { if (confirmJam && !armed) { armed = true; $('#jb').innerHTML = 'Bấm lần nữa<br>để all-in'; return; } end({ act: 'raise', to: all }); } });
    if (DB.set.limit) tick = setInterval(() => {
      if (me !== run) return clearInterval(tick);
      if (paused() || dlg.open || document.hidden) return; left -= 200; const b = $('#tm'); if (b) b.style.width = 100 * left / DB.set.limit / 1000 + '%';
      if (left <= 0) end({ act: tc > 0 ? 'fold' : 'call', to: 0, late: true });
    }, 200);
  });
}
const upName = d => (isPost(d) && d.act0 ? 'Bet' : 'Raise');
const actName = d => (d.act === 'raise' ? `${upName(d)} ${dec(d.to - (d.base || 0))}BB` : d.act === 'call' && d.tc <= 0 ? 'Check' : ACT[d.act]);
const bestName = d => (d.best === 'raise' ? isPost(d) ? `${upName(d)} khoảng ${dec(d.top.to - d.base)}BB` : `Raise ${d.size ? dec(d.size[0]) + '–' + dec(d.size[1]) : dec(d.top.to)}BB` : d.best === 'call' && d.tc <= 0 ? 'Check' : ACT[d.best]);
function feedback(d) {
  return `<div class="card"><p><span class="tag ${d.g}">${GR[d.g]}</span>${d.late ? ' · hết giờ' : ''}${d.loss > .005 ? ` · mất khoảng ${dec(d.loss, 2)}BB` : ''}</p>
    <p>Anh chọn <b>${actName(d)}</b>${d.g === 'good' && d.act === d.best ? '' : `, tốt nhất là <b>${bestName(d)}</b>`}.</p>${explain(d).map(x => `<p class="mut">${x}</p>`).join('')}
    <table><tr>${Object.keys(d.res).map(k => `<th style="text-align:center">${k === 'call' && d.tc <= 0 ? 'Check' : k === 'raise' ? upName(d) : ACT[k]}</th>`).join('')}</tr><tr>${Object.values(d.res).map(v => `<td style="text-align:center">${v > 0 ? '+' : ''}${dec(v, 2)}</td>`).join('')}</tr></table><p class="mut">EV ước tính theo BB, so với fold = 0.</p></div>`;
}

/* ---------- LUYỆN NHANH ---------- */
const TITLES = { rfi: 'Mở bài', push: 'Push/fold', vsr: 'Đối phó raise', post: 'Flop, turn, river', bluff: 'Bluff hay không?', types: 'Khác đối thủ', odds: 'Pot odds', review: 'Ôn câu sai', leak: 'Luyện lỗi lớn nhất' };
async function drill(mode, _, leak) {
  const me = ++run, o = { n: DB.set.n, ante: DB.set.ante }, queue = [], done = []; let ready = null; const due = mode === 'review' ? dueReviews().slice(0, 10) : null, total = due ? due.length : 10;
  const next = () => {
    if (due) return due[done.length].q;
    if (mode === 'odds') return { odds: genOdds(o.ante) };
    if (mode === 'post') return genPost(o);
    if (mode === 'bluff') { const p = ready || genBluff(o, () => me === run); ready = null; return p; }
    if (mode === 'types') { if (!queue.length) queue.push(...genTypeSet(o.ante)); return { sp: queue.shift() }; }
    if (mode === 'push') return { sp: genSpec('rfi', { ...o, stacks: [5, 7, 8, 10, 12, 14] }), push: true };
    if (mode === 'leak') { const [sit, pg, sg] = leak.grp.split('|'); if (/^[ftr]\d$/.test(sit)) return genPost({ ...o, sit, pos: pg, stacks: { s: [10, 14], m: [18, 22, 28], d: [35, 45, 60] }[sg] }); return { sp: genSpec(sit === 'rfi' && !(pg === 'early' && o.n < 7) ? 'rfi' : 'vsr', { ...o, pg: o.n < 7 && pg === 'early' ? null : pg, stacks: { s: [7, 10, 13, 15], m: [18, 22, 28], d: [35, 45, 60] }[sg] }) }; }
    return { sp: genSpec(mode, o) };
  };
  for (let k = 0; k < total; k++) {
    if (mode === 'bluff') show(`${head(TITLES[mode])}<p class="mut">Đang tìm tình huống...</p>`, { home });
    const q = await next(); if (me !== run) return;
    if (mode === 'bluff' && k + 1 < total) ready = genBluff(o, () => me === run); // tìm sẵn câu sau
    const bar = `<div class="top"><button data-a="home" aria-label="Thoát">←</button><b>${TITLES[mode]}</b><span class="mut">Câu ${k + 1}/${total}</span></div>`;
    let good, d;
    if (q.odds) {
      const x = q.odds;
      show(`${bar}<div class="card"><p>Blind <b>${fmt(x.sb)}/${fmt(x.bb)}</b>${x.an ? `, ante BB <b>${fmt(x.an)}</b>` : ''}.</p><p>Một người raise tới <b>${fmt(x.raise)}</b>${x.callers ? `, ${x.callers} người call` : ''}. Anh ở <b>${x.isBB ? 'BB' : 'BTN'}</b>${x.isBB ? ` (đã đặt ${fmt(x.bb)})` : ''}.</p><p>Muốn call, anh cần ít nhất bao nhiêu % equity?</p></div><div class="acts" style="grid-template-columns:1fr 1fr">${x.opts.map(v => `<button data-a="ans" data-v="${+v}">${+v}%</button>`).join('')}</div><div id="fb" class="ctl"></div>`, { home });
      const v = await new Promise(r => act.ans = r); if (me !== run) return; act.ans = null;
      good = +v === x.right; done.push({ g: good ? 'good' : 'bad' });
      $('#fb').innerHTML = `<div class="card"><p><span class="tag ${good ? 'good' : 'bad'}">${good ? 'Đúng' : 'Sai'}</span> · đáp án ${x.right}%</p><p class="mut">Pot trước khi call: ${fmt(x.pot)} (gồm blind${x.an ? ', ante' : ''} và tiền cược). Anh bỏ thêm ${fmt(x.tc)}.</p><p class="mut">${fmt(x.tc)} ÷ (${fmt(x.pot)} + ${fmt(x.tc)}) = ${x.right}%</p></div>`;
    } else {
      const S = q.hd ? replay(q) : buildSpec(q.sp), t = q.hd ? [] : q.sp.types;
      const spec = mode === 'types' && t.slice(1).find(y => y !== 'std'), note = mode === 'types' ? `<p class="mut">Đối thủ chính: <b class="t-${spec || 'std'}">${TYPES[spec || 'std'].name}</b>${spec || S.agg >= 0 ? '' : ' (BB)'}</p>` : '';
      show(`${bar}${note}${q.hd ? `<p class="mut">${story(S, 0).join('<br>')}</p>` : ''}${tableH(S, 0, { turn: 0 })}<div id="ctl" class="ctl"></div>`, { home });
      const a = await askHero(S, 0, { pushOnly: q.push }); if (me !== run) return;
      d = record(S, 0, gradeAny(S, 0, a.act, a.to, S.street ? null : analyze(S, 0, q.push)), { late: a.late }); good = d.g === 'good'; done.push(d);
      $('#ctl').innerHTML = feedback(d);
    }
    logAnswer(good);
    if (due) reviewDone(due[k], good); else if (done.at(-1).g === 'bad') addReview(q);
    save();
    const box = $('#ctl') || $('#fb'); box.insertAdjacentHTML('beforeend', `<button class="pri wide" data-a="next">${k + 1 < total ? 'Câu tiếp' : 'Xem kết quả'}</button>`);
    box.lastElementChild.scrollIntoView({ block: 'end', behavior: 'smooth' });
    await new Promise(r => act.next = r); if (me !== run) return;
  }
  const g = done.filter(x => x.g === 'good').length, wrong = done.filter(x => x.g !== 'good' && x.c);
  show(`${head('Kết quả')}<div class="stats"><div><b class="good">${g}</b>tốt</div><div><b class="ok">${done.filter(x => x.g === 'ok').length}</b>tạm</div><div><b class="bad">${done.filter(x => x.g === 'bad').length}</b>sai</div></div>
    <p class="mut">Câu sai sẽ được hỏi lại sau 1, 3 và 7 ngày.</p>${wrong.map(decCard).join('')}<button class="pri wide" data-a="again">${due ? 'Về trang chủ' : 'Luyện tiếp 10 câu'}</button>`, { home, again: () => due ? home() : drill(mode, null, leak) });
}
function decCard(d) {
  return `<div class="card"><div class="top"><span class="cards">${d.c.map(c => cardH(c, 's')).join('')}</span><b>${esc(d.pos)} · ${dec(d.st)}BB</b><span class="${d.g}">${GR[d.g]}</span></div>${d.board ? `<div class="cards" style="justify-content:flex-start">${d.board.map(c => cardH(c, 's')).join('')}</div>` : ''}${d.hist ? `<p class="mut">${d.hist.map(esc).join('<br>')}</p>` : ''}
    <p class="mut">${d.hist ? '' : d.opp ? `${esc(d.opp.pos)} ${d.opp.allin ? 'all-in' : 'raise tới'} ${dec(d.opp.to)}BB.` : 'Chưa ai raise.'} Anh <b>${actName(d)}</b>, nên <b>${bestName(d)}</b>. Mất khoảng ${dec(d.loss, 2)}BB.</p>${explain(d).map(x => `<p class="mut">${x}</p>`).join('')}</div>`;
}

/* ---------- CHẠY GIẢI ---------- */
const LEVELS = [[100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000], [6000, 12000], [10000, 20000], [15000, 30000], [25000, 50000]];
const levelOf = T => Math.min(LEVELS.length - 1, Math.floor(T.ms / (T.min * 60000)));
function tourStart() {
  const s = DB.set, types = shuffled().map(x => TYPE_POOL[x % TYPE_POOL.length]);
  const T = { players: Array.from({ length: s.n }, (_, i) => ({ id: i, stack: s.stack, type: i ? types[i] : 'std', hero: i === 0 })), n: s.n, btn: Math.floor(Math.random() * s.n), ms: 0, min: s.min, ante: s.ante, hand: 0, decs: [], hands: [], luck: 0, date: dayStr() };
  tourLoop(T);
}
async function tourLoop(T) {
  const me = ++run; let paused = false, last = Date.now();
  const clock = () => { const L = levelOf(T), el = $('#clk'); if (!el) return; const left = Math.max(0, (L + 1) * T.min * 60000 - T.ms), nx = LEVELS[L + 1]; el.textContent = nx ? `→ ${fmt(nx[0])}/${fmt(nx[1])}` : 'mức cuối'; $('#ck2').textContent = nx ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` : ''; };
  const iv = setInterval(() => { const now = Date.now(); if (me !== run) return clearInterval(iv); if (!paused && !dlg.open && !document.hidden) T.ms += Math.min(1000, now - last); last = now; clock(); }, 250);
  const slots = Array.from({ length: T.n }, (_, i) => i);
  const wait = async ms => { while (ms > 0 && me === run) { await sleep(50); if (!paused && !dlg.open) ms -= 50; } };
  const finish = (place, bust) => { DB.cur = null; if (T.decs.length) { DB.tours.push({ date: T.date, n: T.n, place, hands: T.hand, min: Math.round(T.ms / 60000), luck: T.luck, bust, decs: T.decs, hands: T.hands }); if (DB.tours.length > 30) DB.tours.shift(); } save(); T.decs.length ? report(DB.tours.length - 1) : home(); };
  T.hands ||= [];
  const actions = { hands: () => handsDlg(T.hands, T.decs), home: () => { DB.cur = T.snap; save(); home(); }, pause: (_, b) => { paused = !paused; b.textContent = paused ? 'Tiếp' : 'Dừng'; $('#ctl').style.visibility = paused ? 'hidden' : ''; }, stop: () => { if (confirm('Kết thúc tour và xem báo cáo?')) finish(null, null); } };
  const draw = (S, h, o) => show(`<div class="top tour"><button data-a="home" aria-label="Lưu và thoát">←</button><b>Mức ${levelOf(T) + 1} · <span id="ck2"></span><br><span class="mut" id="clk" style="white-space:nowrap"></span></b><button data-a="hands">Lịch sử</button><button data-a="pause">${paused ? 'Tiếp' : 'Dừng'}</button><button data-a="stop">Xong</button></div>${tableH(S, h, { slots, ...o })}<div id="ctl" class="ctl" ${paused ? 'style="visibility:hidden"' : ''}></div>`, { ...actions });

  while (me === run) {
    // chụp lại đầu ván để thoát ra vào lại không mất tour
    T.snap = null; T.snap = JSON.parse(JSON.stringify(T)); DB.cur = T.snap; save();
    const alive = T.players.filter(p => p.stack > 0), [sb, bb] = LEVELS[levelOf(T)]; T.hand++;
    do T.btn = (T.btn + 1) % T.n; while (!T.players[T.btn].stack);
    const S = newHand({ players: alive, btn: alive.findIndex(p => p.id === T.btn), sb, bb, ante: T.ante ? bb : 0 }), h = S.pl.findIndex(p => p.hero), deck = shuffled();
    S.pl.forEach((p, i) => p.cards = [deck[2 * i], deck[2 * i + 1]]);
    const had = S.pl[h].stack + S.pl[h].bet + (h === S.bbSeat ? S.dead : 0); S.deckB = deck.slice(18, 23); let lastDec = null, i, eqv = null; draw(S, h); clock(); await wait(350);
    // Vòng cược: preflop -> flop -> turn -> river
    while (me === run) {
      i = nextActor(S);
      if (i < 0) {
        const live = S.pl.filter(p => !p.folded); if (live.length < 2 || S.street === 3) break;
        const meIn = !S.pl[h].folded, shut = live.filter(p => !p.allin).length < 2;
        if (shut && meIn && eqv == null) { // all-in rồi: tính phần trung bình trước khi mở tiếp bài
          const used = [...live.flatMap(p => p.cards), ...S.board]; let sum = 0; for (let k = 0; k < 400; k++) sum += settle(S, [...S.board, ...shuffled(used).slice(0, 5 - S.board.length)])[h]; eqv = sum / 400;
        }
        dealNext(S); if (meIn) { draw(S, h, { reveal: shut }); clock(); await wait(shut ? 1100 : 650); } continue;
      }
      if (i === h) {
        draw(S, h, { turn: h }); clock();
        const a = await askHero(S, h, { confirmJam: true, paused: () => paused }); if (me !== run) return;
        lastDec = record(S, h, gradeAny(S, h, a.act, a.to), { hd: T.hand, late: a.late }); if (lastDec.g !== 'good') lastDec.hist = story(S, h);
        T.decs.push(lastDec); logAnswer(lastDec.g === 'good'); doAct(S, h, a.act, a.to); if (a.act === 'fold') S.fast = true;
        if (DB.set.live) { draw(S, h); $('#ctl').innerHTML = feedback(lastDec) + '<button class="pri wide" data-a="next">Đánh tiếp</button>'; await new Promise(r => act.next = r); if (me !== run) return; }
      } else botPlay(S, i);
      if (!S.pl[h].folded) { draw(S, h); clock(); await wait(S.pl[i].folded ? 130 : S.street ? 600 : 420); } else await sleep(0);
    }
    if (me !== run) return;
    const live = S.pl.filter(p => !p.folded), board = S.board.length ? S.board : null, win = settle(S, S.board), shown = live.length > 1;
    if (eqv != null) T.luck += (win[h] - eqv) / bb;
    S.pl.forEach((p, k) => { p.stack += win[k]; T.players[p.id].stack = p.stack; });
    const wi = win.indexOf(Math.max(...win)), note = () => `${posName(S, wi)} thắng ${amt(win[wi], bb)}`, meIn = !S.pl[h].folded;
    if (lastDec) lastDec.won = !shown && wi === h;
    const inPot = S.pl.map((p, k) => k).filter(k => k !== h && S.log.some(x => x[2] === k && (x[0] === 'call' || x[0] === 'raise')));
    T.hands.push({ hd: T.hand, sb, bb, c: S.pl[h].cards, pos: posName(S, h), st: +(had / bb).toFixed(1), board: S.board, lines: story(S, h, true), end: `${wi === h ? 'Anh' : posName(S, wi)} thắng ${fmt(win[wi])} chip (${dec(win[wi] / bb)}BB).`, net: +((S.pl[h].stack - had) / bb).toFixed(2), join: S.log.some(x => x[2] === h && (x[0] === 'call' || x[0] === 'raise')),
      opp: inPot.map(k => { const p = S.pl[k]; return { pos: posName(S, k), type: p.type, c: p.cards, desc: handDesc(p.cards, S.board), fold: p.folded }; }) });
    draw(S, h, { board, reveal: shown, note }); clock();
    if (shown && meIn) { $('#ctl').innerHTML = `<p style="text-align:center">${handDesc(S.pl[h].cards, S.board)}. ${win[h] ? 'Anh nhận ' + amt(win[h], bb) + (DB.set.inBB ? '' : ' chip') : 'Anh thua ván này'}${eqv != null ? `; lúc all-in, trung bình bài anh lấy về ${amt(eqv, bb)}` : ''}.</p><button class="pri wide" data-a="next">Ván tiếp</button>`; await new Promise(r => act.next = r); }
    else await wait(meIn ? 900 : shown ? 1400 : 600);
    if (me !== run) return;
    if (!T.players[0].stack) { const place = T.players.filter(p => p.stack > 0).length + 1; return finish(place, { g: lastDec ? lastDec.g : null, eq: eqv == null ? null : eqv / potOf(S) }); }
    if (T.players.filter(p => p.stack > 0).length === 1) return finish(1, null);
  }
}

/* ---------- BÁO CÁO SAU TOUR ---------- */
function bluffCard(decs) {
  if (!decs.some(d => d.own != null)) return '<p class="mut">Tour này đánh trước khi có phần chấm bluff.</p>';
  const s = bluffStats(decs), row = x => `<div class="sub"><p><b class="${x.b.good ? 'good' : x.d.g}">${x.b.kind === 'miss' ? 'Bỏ lỡ' : x.b.good ? 'Bluff hợp lý' : 'Bluff chưa tốt'}</b> · ${x.b.kind === 'miss' ? 'nên bluff' : x.d.won ? 'họ fold hết' : 'họ không fold hết'} · đối thủ: ${x.d.vs.map(t => (TYPES[t] || TYPES.std).name).join(', ')}</p><p class="mut">Cần fold ${pc(x.b.need)}, ước tính fold ${pc(x.b.pf)}</p>${decCard(x.d)}</div>`;
  return `<div class="card"><table><tr><td>Số lần bluff</td><td><b>${s.did.length}</b></td></tr><tr><td>Bluff hợp lý</td><td><b class="${!s.did.length ? '' : s.good.length / s.did.length >= .7 ? 'good' : s.good.length / s.did.length >= .4 ? 'ok' : 'bad'}">${s.good.length}/${s.did.length}</b></td></tr><tr><td>Đối thủ fold hết</td><td>${s.won.length}/${s.did.length}</td></tr><tr><td>Bỏ lỡ cơ hội bluff</td><td>${s.miss.length}</td></tr>${s.cat.length ? `<tr><td>Đoán đúng khi gặp bet ở river</td><td>${s.cat.filter(x => x.b.good).length}/${s.cat.length}</td></tr>` : ''}<tr><td>Mất do bluff sai và bỏ lỡ</td><td>${dec(s.loss)}BB</td></tr></table>
    ${s.tips.map(t => `<p>${t}</p>`).join('')}
    ${s.unlucky || s.lucky ? `<p class="mut">Đừng chỉ nhìn kết quả: ${[s.unlucky && `${s.unlucky} lần bluff hợp lý mà họ vẫn không fold`, s.lucky && `${s.lucky} lần bluff chưa tốt mà họ lại fold`].filter(Boolean).join(', ')}.</p>` : ''}
    ${s.did.length + s.miss.length ? `<details><summary>Xem từng lần (${s.did.length + s.miss.length})</summary>${[...s.did, ...s.miss].sort((a, b) => b.d.loss - a.d.loss).slice(0, 20).map(row).join('')}</details>` : ''}<button data-a="bluff">Luyện 10 câu bluff</button></div>`;
}
function report(ix) {
  run++; const T = DB.tours[ix], D = T.decs, L = leaks(D), top = L.slice(0, 3), H = habits(DB.tours.slice(0, ix + 1)), tell = sizeTell(D), good = strengths(D), g = D.filter(d => d.g === 'good').length, loss = D.reduce((t, d) => t + d.loss, 0);
  const luck = +T.luck || 0;
  const bust = T.place === 1 ? 'Anh vô địch tour này.' : !T.place ? 'Anh kết thúc tour sớm.' : !T.bust || !T.bust.g ? 'Anh bị loại vì hết chip do blind và ante.' : T.bust.g === 'good' ? `Quyết định cuối ở ván bị loại là đúng${T.bust.eq == null ? '' : `, lúc all-in trung bình lấy về khoảng ${pc(+T.bust.eq)} pot`}. Thua ván này chủ yếu do bài.` : `Ván bị loại có quyết định ${T.bust.g === 'ok' ? 'chưa tối ưu' : 'sai'}, xem lại ở danh sách bên dưới.`;
  show(`${head('Báo cáo tour')}<div class="stats"><div><b>${T.place ? T.place + '/' + T.n : '–'}</b>hạng</div><div><b>${Math.round(100 * g / D.length)}%</b>quyết định tốt</div><div><b>${dec(loss)}BB</b>mất do lỗi</div></div>
  <p class="mut">${fmt(T.hands)} ván · ${D.length} quyết định · ${fmt(T.min)} phút</p>
  ${T.hands?.length ? '<button class="wide" data-a="hands">Xem lại từng ván bài</button>' : ''}
  <h2>Điểm cần hoàn thiện</h2>${top.length ? top.map((l, k) => `<div class="card"><p><b>${k + 1}. ${l.title}</b></p><p>${l.n}/${l.of} lần, mất khoảng <b class="bad">${dec(l.loss)}BB</b>. ${H.some(x => x.key === l.key) ? '<b class="bad">Thói quen, lặp lại qua nhiều tour.</b>' : 'Mới thấy trong tour này.'}</p><p class="mut">${l.tip}</p><details><summary>Ván minh chứng (ván ${fmt(l.ex.hd)})</summary>${decCard(l.ex)}</details><button data-a="fix" data-v="${k}">Luyện 10 câu lỗi này</button></div>`).join('') : '<p>Không có lỗi đáng kể trong tour này.</p>'}
  ${D.length < 20 ? '<p class="mut">Tour này có dưới 20 quyết định, kết luận chỉ mang tính tham khảo.</p>' : ''}
  ${tell ? `<div class="card"><p><b>Size raise đang lộ bài</b></p><p class="mut">Bài mạnh anh mở trung bình ${dec(tell.strong)}BB, bài còn lại ${dec(tell.weak)}BB. Nên dùng cùng một size cho cả hai.</p></div>` : ''}
  ${good.length ? `<h2>Điểm làm tốt</h2><div class="card">${good.map(x => `<p class="good">${x}</p>`).join('')}</div>` : ''}
  <h2>Đánh giá bluff</h2>${bluffCard(D)}
  <h2>Theo vòng cược</h2><table><tr><th>Vòng</th><th>Tốt</th><th>Mất</th></tr>${byStreet(D).map(x => `<tr><td>${x.name}</td><td>${x.g}/${x.n}</td><td>${dec(x.loss)}BB</td></tr>`).join('')}</table>
  <h2>Theo độ sâu stack</h2><table><tr><th>Stack</th><th>Tốt</th><th>Mất</th></tr>${byStage(D).map(x => `<tr><td>${x.name}</td><td>${x.g}/${x.n}</td><td>${dec(x.loss)}BB</td></tr>`).join('')}</table>
  <h2>May rủi</h2><div class="card"><p>${bust}</p><p class="mut">Ở các ván all-in phải chờ bài, anh ${luck >= 0 ? 'may hơn' : 'xui hơn'} trung bình ${dec(Math.abs(luck))}BB.</p></div>
  <details><summary>Tất cả quyết định chưa tốt (${D.length - g})</summary><div class="list">${D.filter(d => d.g !== 'good').sort((a, b) => b.loss - a.loss).map(decCard).join('')}</div></details>
  <button class="pri wide" data-a="tour">Chạy tour mới</button>`, { home, bluff: () => drill('bluff'), hands: () => handsDlg(T.hands, D), fix: k => drill('leak', null, top[k]), tour: () => { if (DB.cur && !confirm('Bỏ tour đang dở để bắt đầu tour mới?')) return; tourStart(); } });
}
function hist() {
  run++; const H = habits(DB.tours);
  show(`${head('Lịch sử tour')}${H.length ? `<h2>Thói quen cần sửa</h2>${H.slice(0, 3).map(l => `<div class="card"><p><b>${l.title}</b></p><p class="mut">${l.n}/${l.of} lần, mất ${dec(l.loss)}BB. ${l.tip}</p></div>`).join('')}` : '<p class="mut">Khi một lỗi lặp lại ở từ 2 tour và tình huống đó đã gặp ít nhất 10 lần, app sẽ báo là thói quen.</p>'}
  ${DB.tours.some(t => t.decs.some(d => d.own != null)) ? `<h2>Bluff qua các tour</h2>${bluffCard(DB.tours.flatMap(t => t.decs))}<h2>Các tour</h2>` : ''}
  <div class="list">${DB.tours.map((t, i) => `<button data-a="open" data-v="${i}">${t.date.split('-').reverse().join('/')} · ${t.place ? 'hạng ' + fmt(t.place) + '/' + fmt(t.n) : 'dừng sớm'}<small>${t.decs.length} quyết định, ${Math.round(100 * t.decs.filter(d => d.g === 'good').length / t.decs.length)}% tốt, mất ${dec(t.decs.reduce((a, d) => a + d.loss, 0))}BB</small></button>`).reverse().join('') || '<p>Chưa có tour nào. Chạy giải để có báo cáo đầu tiên.</p>'}</div>`, { home, bluff: () => drill('bluff'), open: i => report(+i) });
}

/* ---------- BẢNG BÀI ---------- */
function chart(b = 2, st = 25, sel = null) {
  run++; const n = 9; b = +b; st = +st; const S = buildSpec({ n, b, st, op: null, ante: DB.set.ante, types: ['hero', ...Array(8).fill('std')], cards: [0, 1] }), an = analyze(S, 0), R = [...Array(169).keys()].map(h => an.of(h));
  const pctOf = k => Math.round(R.reduce((t, r, h) => t + (r.best.act === k ? COMBOS[h] : 0), 0) / 13.26);
  show(`${head('Bảng bài khi mọi người fold tới anh')}<div class="chips">${[8, 7, 6, 5, 4, 3, 2, 1].map(x => `<button class="${x === b ? 'on' : ''}" data-a="b" data-v="${x}">${POS[x]}</button>`).join('')}</div>
  <div class="chips">${[8, 10, 15, 25, 40, 100].map(x => `<button class="${x === st ? 'on' : ''}" data-a="s" data-v="${x}">${x}BB</button>`).join('')}</div>
  <div class="grid">${R.map((r, h) => `<button class="${r.best.act} ${h === sel ? 'sel' : ''}" data-a="h" data-v="${h}">${handName(h)}</button>`).join('')}</div>
  <p class="mut"><b style="color:#d99a2b">Raise ${pctOf('raise')}%</b> · <b style="color:#c07fd6">All-in ${pctOf('jam')}%</b> · <b style="color:#6fb3e8">Limp ${pctOf('call')}%</b> · Fold ${pctOf('fold')}%</p>
  ${sel != null ? `<div class="card"><p><b>${handName(sel)}</b></p><p>${Object.entries(R[sel].res).map(([k, v]) => `${k === 'call' ? 'Limp' : ACT[k]} ${v.ev > 0 ? '+' : ''}${dec(v.ev, 2)}BB`).join(' · ')}</p></div>` : '<p class="mut">Chạm vào một tay bài để xem EV từng lựa chọn.</p>'}
  <p class="mut">Bàn 9 người, toàn đối thủ chuẩn. Mức tham khảo, không phải kết quả solver.</p>`, { home, b: v => chart(v, st), s: v => chart(b, v), h: v => chart(b, st, +v) });
}

/* ---------- CÀI ĐẶT ---------- */
function settings(msg = '') {
  run++; const s = DB.set, sel = (k, o) => `<select data-k="${k}">${o.map(([v, t]) => `<option value="${v}" ${s[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`, chk = k => `<input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}>`;
  show(`${head('Cài đặt')}<div class="card"><label class="row">Số người mỗi bàn ${sel('n', [[6, '6'], [9, '9']])}</label><label class="row">Chip bắt đầu ${sel('stack', [[10000, '10.000'], [20000, '20.000'], [40000, '40.000']])}</label>
  <label class="row">Blind tăng sau (phút) <input type="number" data-k="min" min="1" max="60" value="${+s.min}" style="width:90px"></label><label class="row">Có ante ${chk('ante')}</label><label class="row">Giới hạn suy nghĩ ${sel('limit', [[0, 'Không'], [10, '10 giây'], [20, '20 giây'], [30, '30 giây']])}</label>
  <label class="row">Nhận xét ngay trong tour ${chk('live')}</label><label class="row">Xem số theo BB ${chk('inBB')}</label><label class="row">Hiện kiểu đối thủ ${chk('showType')}</label></div>
  <p class="mut">Blind gợi ý: 3 phút luyện gấp, 5 phút turbo, 10 phút thường, 20 phút live. Áp dụng từ tour mới.</p>
  <h2>Dữ liệu</h2><p class="mut">Điểm chỉ nằm trên máy này. Nên sao lưu trước khi đổi máy hoặc xoá dữ liệu trình duyệt.</p><div class="acts"><button data-a="exp">Sao lưu</button><button data-a="imp">Khôi phục</button></div><input type="file" id="file" accept=".json,application/json" hidden><p id="msg" class="mut" role="status">${msg}</p>`,
  { home, exp: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(DB)], { type: 'application/json' })); a.download = 'luyen-poker-' + dayStr() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#msg').textContent = 'Đã tạo file sao lưu.'; }, imp: () => $('#file').click() });
  app.querySelectorAll('[data-k]').forEach(e => e.onchange = () => { const k = e.dataset.k; DB.set[k] = e.type === 'checkbox' ? e.checked : +e.value; if (k === 'min') e.value = DB.set.min = clamp(Math.round(DB.set.min) || 5, 1, 60); $('#msg').textContent = save() ? 'Đã lưu.' : 'Không lưu được: trình duyệt hết chỗ hoặc chặn lưu trữ.'; });
  $('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; let d = null; try { d = cleanDB(JSON.parse(await f.text())); } catch { } if (!d) return $('#msg').textContent = 'File này không phải bản sao lưu của app.'; if (!confirm('Thay toàn bộ dữ liệu hiện tại bằng bản sao lưu?')) return; DB = d; save(); settings('Đã khôi phục.'); };
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
home();
