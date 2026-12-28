// report.js – lời giải thích từng quyết định và báo cáo điểm cần hoàn thiện sau tour
const dec = (x, d = 1) => (Math.abs(x) < .05 && d === 1 ? 0 : x).toFixed(d).replace('.', ',');
const pc = x => Math.round(x * 100) + '%';
const ACT = { fold: 'Fold', call: 'Call', raise: 'Raise', jam: 'All-in' };
const SIT = { rfi: 'Mở bài', vsr: 'Khi gặp raise', vsj: 'Khi gặp all-in', v3: 'Khi bị re-raise', f0: 'Flop chưa ai bet', f1: 'Gặp bet ở flop', t0: 'Turn chưa ai bet', t1: 'Gặp bet ở turn', r0: 'River chưa ai bet', r1: 'Gặp bet ở river' };
const esc = x => String(x).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const isPost = d => /^[ftr]\d$/.test(d.sit);
const PG = { early: 'vị trí đầu', late: 'vị trí muộn (HJ, CO, BTN)', blind: 'SB/BB', ip: 'có vị trí', oop: 'mất vị trí' };
const SG = { s: 'stack ≤15BB', m: 'stack 15–30BB', d: 'stack trên 30BB' };
const GR = { good: 'Tốt', ok: 'Tạm', bad: 'Sai' };

// Gói một quyết định thành bản ghi gọn để lưu
function record(S, i, g, extra = {}) {
  const p = S.pl[i], a = S.agg >= 0 ? S.pl[S.agg] : null, tc = Math.min(S.cur - p.bet, p.stack), cap = p.bet + tc;
  const one = o => o && { ev: +o.ev.toFixed(3), pf: +o.pf.toFixed(3), eq: +o.eq.toFixed(3), to: +(o.to / S.bb).toFixed(2) };
  return { h: g.h, c: p.cards, pos: posName(S, i), b: behind(S, i), st: +effBB(S, i).toFixed(1), sit: S.street ? sitPost(S, i) : situation(S, i), ...(S.street ? { pg: lastToAct(S, i) ? 'ip' : 'oop', board: S.board, desc: handDesc(p.cards, S.board), tol: +g.okLoss.toFixed(3) } : {}), base: +(S.base / S.bb).toFixed(2), act0: S.agg < 0, ai: S.pl.some((q, j) => j !== i && q.allin && !q.folded), act: g.act, to: +(g.to / S.bb).toFixed(2), best: g.best.act, mine: one(g.mine), top: one(g.best),
    res: Object.fromEntries(Object.entries(g.res).map(([k, v]) => [k, +v.ev.toFixed(2)])), al: +g.actLoss.toFixed(3), sl: +g.sizeLoss.toFixed(3), sn: g.sizeNote, loss: +g.loss.toFixed(3), g: g.grade,
    size: g.size && g.size.map(x => +(x / S.bb).toFixed(1)), tc: +(tc / S.bb).toFixed(2), pot: +((S.dead + S.pl.reduce((t, q) => t + Math.min(q.bet, cap), 0)) / S.bb).toFixed(2),
    opp: a ? { pos: posName(S, S.agg), type: a.type, to: +(a.bet / S.bb).toFixed(1), allin: a.allin } : null, ...extra };
}
function whyOne(k, o, d) {
  if (k === 'fold') return 'Fold: mất 0 thêm, là mốc so sánh.';
  const post = isPost(d);
  if (k === 'call') {
    if (d.tc <= 0) return `Check: không tốn thêm chip${post ? `; bài có khoảng ${pc(o.eq)} equity so với range của đối thủ` : ''}.`;
    const need = d.tc / (d.pot + d.tc);
    return `Call: bỏ ${dec(d.tc)}BB vào pot ${dec(d.pot)}BB nên cần khoảng ${pc(need)} equity; bài này có khoảng ${pc(o.eq)}${d.sit === 'vsj' ? '' : post ? '' : ' (chưa trừ phần khó đánh sau flop)'}.`;
  }
  return `${k === 'jam' ? 'All-in' : (d.act0 && post ? 'Bet ' : 'Raise tới ') + dec(o.to - (d.base || 0)) + 'BB'}: ${d.ai ? 'đã có người all-in nên không thể thắng nhờ fold' : o.pf < .02 ? 'gần như chắc chắn có người call' : `mọi người fold khoảng ${pc(o.pf)}`}, khi bị call bài còn khoảng ${pc(o.eq)} equity.`;
}
function explain(d) {
  const out = [], b0 = d.base || 0, post = isPost(d);
  if (post) out.push(`Bài anh: ${esc(d.desc)}.`);
  if (d.al > (post ? d.tol || GOOD_LOSS : GOOD_LOSS)) { out.push(whyOne(d.best, d.top, d)); if (d.act !== 'fold') out.push(whyOne(d.act, d.mine, d)); }
  else out.push(whyOne(d.act, d.act === 'fold' ? d.top : d.mine, d));
  if (d.sn === 'commit') out.push('Size này đã bỏ quá nửa stack, gần như không fold lại được. All-in luôn sẽ khiến đối thủ khó call hơn.');
  if (d.sn === 'big' && d.size) out.push(`Size hơi to: khoảng hợp lý là ${dec(d.size[0] - b0)}–${dec(d.size[1] - b0)}BB. Raise to mà bài yếu hơn fold hết thì chỉ còn bài mạnh call.`);
  if (d.sn === 'small' && d.size) out.push(`Size hơi nhỏ: khoảng hợp lý là ${dec(d.size[0] - b0)}–${dec(d.size[1] - b0)}BB. Size nhỏ cho đối thủ giá call quá rẻ.`);
  if (d.opp && d.opp.type !== 'std') out.push(`${esc(d.opp.pos)} thuộc kiểu "${(TYPES[d.opp.type] || TYPES.std).name}" nên range của họ khác mức chuẩn.`);
  if (d.act === 'fold' && d.best === 'fold') out[post ? 1 : 0] = 'Fold đúng: đi tiếp với bài này là lỗ về lâu dài.';
  return out;
}
function errOf(d) {
  if (d.g === 'good') return null;
  if (d.sl > d.al) return 'size';
  if (d.best === 'fold') return 'over';
  if (d.act === 'fold') return 'under';
  if (d.act === 'call') return isPost(d) && d.tc <= 0 ? 'check' : 'passive';
  if (d.best === 'call') return isPost(d) && d.tc <= 0 ? 'bluff' : 'aggro';
  return 'shape';
}
const ERR = {
  size: ['chọn size chưa hợp lý', 'Giữ size raise trong khoảng app gợi ý ở phần xem lại; stack càng ngắn thì size mở càng nhỏ.'],
  over: ['chơi quá rộng', 'Bỏ bớt bài yếu ở tình huống này, nhất là bài khác chất và không liền nhau.'],
  under: ['fold quá nhiều', 'Ante và blind làm pot lớn sẵn, nên ở đây cần chơi nhiều bài hơn.'],
  passive: ['call khi nên raise', 'Raise có thêm cơ hội thắng ngay khi họ fold; call thì không.'],
  aggro: ['raise khi nên call', 'Bài đủ tốt để đi tiếp nhưng chưa đủ để raise; call giữ được bài yếu của đối thủ.'],
  check: ['check khi nên bet', 'Bài mạnh cần bet để lấy thêm chip và bắt bài chờ phải trả giá; check quá nhiều là bỏ phí.'],
  bluff: ['bet khi nên check', 'Bài hạng trung hoặc bluff vào người hay call thì check để giữ pot nhỏ.'],
  shape: ['nhầm giữa raise thường và all-in', 'Stack sâu thì raise nhỏ, stack ngắn thì ưu tiên all-in.'],
};
const ERR_POST = {
  size: 'Sau flop, size thường nằm trong khoảng 1/3 đến 1 lần pot; hơn 1,2 pot chỉ dùng khi có lý do rõ.',
  over: 'So % equity cần có với bài thật của mình: chỉ một đôi nhỏ hoặc bài cao mà gặp bet to thì nên bỏ.',
  under: 'Với đôi khá hoặc bài chờ thùng/sảnh, tính pot odds trước khi fold.',
};
const grp = d => d.sit + '|' + (d.pg || posGroup(d.b)) + '|' + stackGroup(d.st);
const grpName = k => { const [a, b, c] = k.split('|'); return `${SIT[a]}${b === 'ip' || b === 'oop' ? ', ' : ' ở '}${PG[b]}, ${SG[c]}`; };
function leaks(decs) {
  const seen = {}, m = {};
  for (const d of decs) {
    const g = grp(d), e = errOf(d); seen[g] = (seen[g] || 0) + 1;
    if (e) { const k = g + '|' + e, x = m[k] ||= { key: k, grp: g, err: e, n: 0, loss: 0, ex: d }; x.n++; x.loss += d.loss; if (d.loss > x.ex.loss) x.ex = d; }
  }
  return Object.values(m).map(x => ({ ...x, of: seen[x.grp], title: grpName(x.grp) + ': ' + ERR[x.err][0], tip: isPost(x.ex) && ERR_POST[x.err] || ERR[x.err][1] })).sort((a, b) => b.loss - a.loss);
}
// Thói quen: cùng một lỗi ở ít nhất 2 tour, và đã gặp tình huống đó từ 10 lần trở lên
function habits(tours) {
  return leaks(tours.flatMap(t => t.decs)).filter(l => l.of >= 10 && l.n >= 3 && tours.filter(t => t.decs.some(d => grp(d) + '|' + errOf(d) === l.key)).length >= 2);
}
function strengths(decs) {
  const m = {}; for (const d of decs) { const x = m[grp(d)] ||= { n: 0, g: 0 }; x.n++; if (d.g === 'good') x.g++; }
  return Object.entries(m).filter(([, x]) => x.n >= 4 && x.g / x.n >= .85).sort((a, b) => b[1].g - a[1].g).slice(0, 2).map(([k, x]) => `${grpName(k)}: ${x.g}/${x.n} quyết định tốt`);
}
// Bài mạnh raise to, bài yếu raise nhỏ (hoặc ngược lại) => dễ bị đọc
function sizeTell(decs) {
  const o = decs.filter(d => d.sit === 'rfi' && d.act === 'raise'), a = o.filter(d => PCTL[d.h] < .1), b = o.filter(d => PCTL[d.h] >= .1);
  if (a.length < 3 || b.length < 3) return null;
  const avg = x => x.reduce((t, d) => t + d.to, 0) / x.length, x = avg(a), y = avg(b);
  return Math.abs(x - y) >= .5 ? { strong: x, weak: y } : null;
}
function byStage(decs) { return ['d', 'm', 's'].map(k => { const x = decs.filter(d => stackGroup(d.st) === k); return { name: SG[k], n: x.length, g: x.filter(d => d.g === 'good').length, loss: x.reduce((t, d) => t + d.loss, 0) }; }).filter(x => x.n); }
function byStreet(decs) { return [['Preflop', d => !isPost(d)], ['Flop', d => d.sit[0] === 'f'], ['Turn', d => d.sit[0] === 't'], ['River', d => /^r\d$/.test(d.sit)]].map(([name, f]) => { const x = decs.filter(f); return { name, n: x.length, g: x.filter(d => d.g === 'good').length, loss: x.reduce((t, d) => t + d.loss, 0) }; }).filter(x => x.n); }
// Diễn biến ván bài bằng chữ, để xem lại
// done = true: ván đã xong
function story(S, i, done = false) {
  const out = []; let line = 'Preflop: ', cur = S.bb, base = 0, first = false; const parts = [], n = v => dec(v / S.bb);
  const flush = () => { out.push(line + (parts.join(', ') || (!base ? 'mọi người fold' : done ? 'không còn cược, mở tiếp bài' : 'anh hành động đầu tiên'))); parts.length = 0; };
  for (const [k, to, j] of S.log) {
    if (k === 'deal') { flush(); base = cur; first = true; line = `${STREET[j]} (${(j === 1 ? S.board.slice(0, 3) : [S.board[j + 1]]).map(c => (rk(c) === 8 ? '10' : RANKS[rk(c)]) + SUITS[su(c)]).join(' ')}): `; continue; }
    const who = j === i ? 'anh' : posName(S, j);
    if (k === 'fold') { if (base || j === i) parts.push(who + ' fold'); }
    else if (k === 'call') parts.push(who + (base && cur === base ? ' check' : j === S.bbSeat && !base && cur === S.bb ? ' check' : ' call'));
    else { cur = Math.max(cur, to); parts.push(`${who} ${S.pl[j].allin && S.pl[j].bet === to ? 'all-in' : first ? 'bet' : 'raise'} ${n(to - base)}BB`); first = false; }
  }
  flush(); return out;
}
