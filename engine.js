// engine.js – luật cược preflop, mô hình đối thủ, tính EV và chấm điểm
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------- 1. THÔNG SỐ ANH CÓ THỂ TỰ CHỈNH ---------- */
// Tỉ lệ bài mở (raise đầu tiên) theo số người còn ngồi sau: 1 = SB, 2 = BTN, 3 = CO ... 8 = UTG
const OPEN_PCT = [0, .52, .47, .33, .26, .21, .18, .16, .145];
// Tỉ lệ bài all-in khi còn 10BB, cùng cách đánh số
const PUSH_PCT = [0, .62, .43, .33, .26, .21, .18, .16, .14];
// def: giữ bài nhiều/ít khi bị re-raise, open: mở rộng/hẹp, tb: re-raise nhiều/ít, m: đòi hỏi thêm khi call all-in,
// extra: đòi hỏi thêm khi call raise, sens: nhạy với size (1 = bình thường), jamBB: còn bao nhiêu BB thì all-in luôn
const TYPES = {
  std:     { name: 'Chuẩn',      icon: '🎯', def: 1, open: 1,    tb: 1,   m: .015, extra: 0,    sens: 1,   jamBB: 12 },
  station: { name: 'Call nhiều', icon: '📞', def: 1.5, open: .9,   tb: .5,  m: -.07, extra: -.05, sens: .7,  jamBB: 9 },
  nit:     { name: 'Quá chặt',   icon: '🪨', def: 0.7, open: .55,  tb: .5,  m: .08,  extra: .07,  sens: 1.1, jamBB: 9 },
  lag:     { name: 'Hung hăng',  icon: '🔥', def: 1.15, open: 1.4,  tb: 1.8, m: -.01, extra: -.02, sens: 1,   jamBB: 14 },
  maniac:  { name: 'All-in bừa', icon: '🎲', def: 1.4, open: 1.2,  tb: 2.4, m: -.06, extra: -.02, sens: .9,  jamBB: 40 },
};
const GOOD_LOSS = .12, OK_LOSS = .3; // mất ≤0,12BB là tốt, ≤0,3BB là tạm, hơn là sai

/* ---------- 2. RANGE VÀ EQUITY ---------- */
function mkRange(w) { let t = 0; for (let h = 0; h < 169; h++) t += w[h] * COMBOS[h]; return { w, mass: t, pct: t / 1326, eq: null }; }
// Equity của cả 169 tay bài khi gặp một range
function eqVs(r) {
  if (r.eq) return r.eq;
  const e = new Float32Array(169), t = r.mass || 1;
  for (let h = 0; h < 169; h++) { let s = 0; for (let k = 0; k < 169; k++) if (r.w[k]) s += r.w[k] * COMBOS[k] * EQ[h * 169 + k]; e[h] = r.mass ? s / t / 250 : .5; }
  return r.eq = e;
}
const suited = h => Math.floor(h / 13) < h % 13, gap = h => Math.abs(Math.floor(h / 13) - h % 13);
// Bài liền nhau dễ thành sảnh nên được cộng điểm
const playGap = h => [0, .05, .035, .015][gap(h)] || 0;
const ALL = mkRange(new Float32Array(169).fill(1));
// Xếp hạng 169 tay bài: trộn equity với bài bất kỳ và với top 20%
let ORDER = [...Array(169).keys()].sort((a, b) => eqVs(ALL)[b] - eqVs(ALL)[a]);
const _topCache = {};
function topRange(p) {
  p = clamp(Math.round(p * 200) / 200, .005, 1);
  if (_topCache[p]) return _topCache[p];
  const w = new Float32Array(169); let left = p * 1326;
  for (const h of ORDER) { if (left <= 0) break; w[h] = Math.min(1, left / COMBOS[h]); left -= COMBOS[h]; }
  return _topCache[p] = mkRange(w);
}
{ const e1 = eqVs(ALL), e2 = eqVs(topRange(.2)), s = [];
  for (let h = 0; h < 169; h++) s[h] = .45 * e1[h] + .55 * e2[h] + (suited(h) ? .03 : 0) + playGap(h) * .4;
  ORDER.sort((a, b) => s[b] - s[a]); for (const k in _topCache) delete _topCache[k]; }
const PCTL = []; { let c = 0; for (const h of ORDER) { PCTL[h] = (c + COMBOS[h] / 2) / 1326; c += COMBOS[h]; } }

/* ---------- 3. TRẠNG THÁI VÁN BÀI ---------- */
// players: [{id, stack, type, hero}], ghế xếp theo chiều chia bài
function newHand({ players, btn, sb, bb, ante }) {
  const n = players.length, S = { n, btn, sb, bb, dead: 0, cur: bb, minInc: bb, agg: -1, raises: 0, limpers: 0, street: 0, base: 0, board: [], log: [] };
  S.sbSeat = n === 2 ? btn : (btn + 1) % n; S.bbSeat = (S.sbSeat + 1) % n; S.turn = S.bbSeat;
  S.pl = players.map(p => ({ ...p, bet: 0, folded: false, allin: false, acted: false, range: null, last: '' }));
  put(S, S.sbSeat, sb); put(S, S.bbSeat, bb);
  const b = S.pl[S.bbSeat], a = Math.min(ante, b.stack); b.stack -= a; S.dead = a; if (!b.stack) b.allin = true;
  return S;
}
function put(S, i, x) { const p = S.pl[i]; x = Math.min(x, p.stack); p.stack -= x; p.bet += x; if (!p.stack) p.allin = true; }
const potOf = S => S.dead + S.pl.reduce((t, p) => t + p.bet, 0);
const behind = (S, i) => (S.bbSeat - i + S.n) % S.n;
const POS = ['BB', 'SB', 'BTN', 'CO', 'HJ', 'LJ', 'MP', 'UTG+1', 'UTG'];
const posName = (S, i) => S.n === 2 && i === S.btn ? 'BTN/SB' : POS[behind(S, i)];
const stackBB = (S, i) => (S.pl[i].stack + S.pl[i].bet) / S.bb;
const inPos = (S, i, j) => (i - S.btn - 1 + S.n) % S.n > (j - S.btn - 1 + S.n) % S.n; // i đánh sau j ở postflop?
// Stack hiệu dụng: không thể thua nhiều hơn đối thủ lớn nhất còn trong ván
function effBB(S, i) { let m = 0; S.pl.forEach((p, j) => { if (j !== i && !p.folded) m = Math.max(m, p.stack + p.bet); }); return Math.min(stackBB(S, i), m / S.bb); }

function apply(S, i, kind, to, range) {
  const p = S.pl[i]; if (kind !== 'fold' && range) p.srange = assumed(S, i, kind, to); p.acted = true; S.turn = i;
  if (kind === 'fold') { p.folded = true; p.last = 'Fold'; return; }
  if (range) p.range = range;
  if (kind === 'call') {
    const tc = S.cur - p.bet; if (S.agg < 0 && tc > 0) S.limpers++;
    put(S, i, tc); p.last = tc <= 0 ? 'Check' : p.allin ? 'Call all-in' : 'Call'; return;
  }
  put(S, i, to - p.bet);
  if (p.bet > S.cur) { S.minInc = Math.max(S.minInc, p.bet - S.cur); S.cur = p.bet; S.agg = i; S.raises++; }
  p.last = p.allin ? 'All-in' : S.street && S.raises === 1 ? 'Bet' : 'Raise';
}
// Người hành động tiếp theo, -1 = hết vòng cược
function nextActor(S) {
  if (S.pl.filter(p => !p.folded).length < 2) return -1;
  for (let k = 1; k <= S.n; k++) {
    const i = (S.turn + k) % S.n, p = S.pl[i];
    if (p.folded || p.allin) continue;
    if (p.bet < S.cur || (!p.acted && S.pl.some((q, j) => j !== i && !q.folded && !q.allin))) return i;
  }
  return -1;
}
function minRaiseTo(S, i) { return Math.min(S.cur + S.minInc, S.pl[i].stack + S.pl[i].bet); }
// Chia pot (có side pot). Trả về số chip mỗi người nhận
function settle(S, board) {
  const win = S.pl.map(() => 0), live = S.pl.map((p, i) => i).filter(i => !S.pl[i].folded);
  if (live.length === 1) { win[live[0]] = potOf(S); return win; }
  const sc = {}; for (const i of live) sc[i] = eval7([...S.pl[i].cards, ...board]);
  let prev = 0, dead = S.dead;
  for (const lv of [...new Set(live.map(i => S.pl[i].bet))].sort((a, b) => a - b)) {
    let pot = dead; dead = 0;
    for (const p of S.pl) pot += Math.max(0, Math.min(p.bet, lv) - prev);
    const el = live.filter(i => S.pl[i].bet >= lv), best = Math.max(...el.map(i => sc[i])), w = el.filter(i => sc[i] === best);
    const share = Math.floor(pot / w.length); w.forEach((i, k) => win[i] += share + (k === 0 ? pot - share * w.length : 0));
    prev = lv;
  }
  // chip của người đã fold vượt mức cao nhất (hiếm) thuộc về người thắng cuối
  const rest = potOf(S) - win.reduce((a, b) => a + b, 0); if (rest > 0) win[win.indexOf(Math.max(...win))] += rest;
  return win;
}

/* ---------- 4. MÔ HÌNH ĐỐI THỦ ---------- */
const pushPct = (b, st) => clamp(PUSH_PCT[b] * (st <= 10 ? 1 + (10 - st) * .06 : Math.max(.35, 1 - (st - 10) * .035)), .03, .95);
// Khả năng "thực hiện" equity sau flop: có vị trí, bài đồng chất/liền nhau thì tốt hơn; stack ngắn thì gần 1
function realize(h, eq, ip, depth) {
  const r = (ip ? .95 : .78) + (eq - .5) * .9 + (suited(h) ? .09 : -.05) + playGap(h) * 1.4;
  return 1 + (clamp(r, .3, 1.2) - 1) * clamp(depth / 25, 0, 1);
}
function inter(w, prior) { if (!prior) return mkRange(w); const x = new Float32Array(169); for (let h = 0; h < 169; h++) x[h] = Math.min(w[h], prior.w[h]); return mkRange(x); }
// Trả về range raise / call của người i và size raise. as = ép đóng vai một kiểu người chơi
function policy(S, i, as) {
  const p = S.pl[i], ty = TYPES[as || p.type] || TYPES.std, st = effBB(S, i), all = p.stack + p.bet, prior = p.range;
  const done = (rw, cw, to, floor = 0) => {
    if (prior && floor) { // đã raise rồi bị re-raise: không fold quá nhiều
      let m = 0; for (let h = 0; h < 169; h++) m += Math.min(prior.w[h], Math.max(rw[h], cw[h])) * COMBOS[h];
      for (const h of ORDER) { if (m >= floor * prior.mass) break; const x = Math.max(rw[h], cw[h]); if (x < prior.w[h]) { m += (prior.w[h] - x) * COMBOS[h]; cw[h] = 1; } }
    }
    for (let h = 0; h < 169; h++) cw[h] = Math.min(cw[h], 1 - rw[h]);
    const R = inter(rw, prior), C = inter(cw, prior), base = prior ? prior.mass || 1 : 1326;
    return { raise: R, call: C, pr: R.mass / base, pc: C.mass / base, to: Math.min(Math.round(to / 100) * 100, all) };
  };
  const none = () => new Float32Array(169);
  if (S.agg < 0) { // chưa ai raise
    const b = behind(S, i), lim = S.limpers, jam = st <= ty.jamBB;
    if (b === 0) return done(topRange(.14 * ty.tb).w, new Float32Array(169).fill(1), jam ? all : (3 + lim) * S.bb);
    const pc = (jam ? pushPct(b, Math.min(st, 20)) : OPEN_PCT[b]) * ty.open * (lim ? .6 : 1);
    return done(topRange(pc).w, none(), jam ? all : ((st >= 40 ? 2.5 : 2.2) + (b === 1 ? .5 : 0) + lim) * S.bb);
  }
  const A = S.pl[S.agg], ar = A.range || topRange(.2), e = eqVs(ar), tc = Math.min(S.cur - p.bet, p.stack), cap = p.bet + tc;
  const pot = S.dead + S.pl.reduce((t, q) => t + Math.min(q.bet, cap), 0), odds = tc / (pot + tc);
  let after = 0, others = 0;
  S.pl.forEach((q, j) => { if (j === i || q.folded || j === S.agg) return; if (q.acted || q.allin) others++; else after++; });
  const cw = none();
  if (tc >= p.stack || A.allin) { // chỉ còn call hoặc fold
    const need = odds + ty.m + .008 * after + .05 * others;
    for (let h = 0; h < 169; h++) cw[h] = e[h] >= need ? 1 : 0;
    return done(none(), cw, 0, tc <= 14 * S.bb ? .5 * ty.def : tc <= 25 * S.bb ? .28 * ty.def : 0);
  }
  const re = S.raises >= 2, ip = inPos(S, i, S.agg);
  const t = (re ? clamp(ar.pct * .35, .015, .06) : clamp(ar.pct * (st <= 25 ? .38 : .28), .025, st <= 25 ? .19 : .13)) * ty.tb;
  let to = S.cur * (ip ? 3 : 3.6) + others * S.cur;
  if (st <= 25 || re || ty.jamBB >= 40 || to > .4 * all) to = all;
  const need = odds * ty.sens + ty.extra + (behind(S, i) === 0 ? -.03 : .1) + .03 * others;
  for (let h = 0; h < 169; h++) cw[h] = e[h] * realize(h, e[h], ip, (all - S.cur) / S.bb) >= need ? 1 : 0;
  return done(topRange(t).w, cw, to, .4 * ty.def);
}
// Đối thủ không thấy bài anh, chỉ đoán theo range chuẩn của vị trí
function assumed(S, i, kind, to) {
  const all = S.pl[i].stack + S.pl[i].bet;
  if (S.agg < 0 && kind === 'raise') { const b = behind(S, i); return b === 0 ? topRange(.14) : to >= all * .6 ? topRange(pushPct(b, effBB(S, i))) : topRange(OPEN_PCT[b]); }
  if (S.agg < 0) return topRange(.5);
  const q = policy(S, i, 'std'), r = kind === 'raise' ? q.raise : q.call;
  return r.mass > 5 ? r : topRange(.05);
}
function botAct(S, i) {
  const q = policy(S, i), h = handIdx(...S.pl[i].cards), r = q.raise.w[h], c = q.call.w[h], x = Math.random();
  // chuẩn hoá theo range trước đó để không fold nhầm
  if (x < r) apply(S, i, 'raise', q.to, q.raise);
  else if (x < r + c || S.cur <= S.pl[i].bet) apply(S, i, 'call', 0, q.call.mass > 1 ? q.call : null);
  else apply(S, i, 'fold');
}
const cloneS = S => ({ ...S, pl: S.pl.map(p => ({ ...p })) });

/* ---------- 5. TÍNH EV (đơn vị BB, fold = 0) ---------- */
// EV khi vào pot với các đối thủ opps = [{r: range, bet: tổng chip họ bỏ vào}]
function evPot(S, i, opps, heroBet, h, realFn) {
  const p = S.pl[i], cap = Math.min(heroBet, Math.max(...opps.map(o => o.bet))), ids = opps.map(o => o.j);
  let pot = S.dead + cap;
  S.pl.forEach((q, j) => { if (j !== i) { const o = ids.indexOf(j); pot += Math.min(o >= 0 ? opps[o].bet : q.bet, cap); } });
  let eq = 1; opps.forEach((o, k) => eq *= Math.pow(eqVs(o.r)[h], k ? .9 : 1));
  return { eq, ev: (eq * (realFn ? realFn(eq) : 1) * pot - (cap - p.bet)) / S.bb };
}
// Trả về hàm f(h) -> {ev, pf: tỉ lệ tất cả fold, eq: equity khi bị call}
function actionEV(S, i, kind, to) {
  const p = S.pl[i], all = p.stack + p.bet, pot0 = potOf(S) / S.bb;
  if (kind === 'fold') return () => ({ ev: 0, pf: 0, eq: 0 });
  const live = []; // người đã vào pot
  S.pl.forEach((q, j) => { if (j !== i && !q.folded && (q.allin || q.acted) && (q.range || q.allin)) live.push({ j, r: q.range || ALL, bet: q.bet }); });
  const T = cloneS(S), rng = assumed(S, i, kind, to);
  apply(T, i, kind, to, rng);
  const mine = T.pl[i].bet, left = T.pl[i].stack / S.bb;
  const resp = [];
  for (let k = 1; k < S.n; k++) { const j = (i + k) % S.n, q = T.pl[j]; if (!q.folded && !q.allin && (q.bet < T.cur || !q.acted)) { resp.push({ j, ...policy(T, j) }); T.pl[j].folded = true; } } // xét người sau khi những người trước đã fold

  if (kind === 'call') {
    if (S.agg < 0) { // limp hoặc check
      const pr = 1 - resp.reduce((a, r) => a * (1 - r.pr), 1), bb = { j: S.bbSeat, r: ALL, bet: S.cur };
      const opps = i === S.bbSeat ? live : [bb, ...live.filter(o => o.j !== S.bbSeat)];
      if (!opps.length) return () => ({ ev: pot0, pf: 1, eq: 0 });
      const extra = Math.max(0, resp.length - 1) * .035;
      return h => { const r = evPot(S, i, opps, mine, h, e => realize(h, e, inPos(S, i, opps[0].j), left) - .08 - extra); return { ev: (1 - pr) * r.ev - pr * (mine - p.bet) / S.bb, pf: 0, eq: r.eq }; };
    }
    const agg = S.pl[S.agg], shut = agg.allin || !left;
    const main = [live.find(o => o.j === S.agg) || { j: S.agg, r: topRange(.2), bet: S.cur }, ...live.filter(o => o.j !== S.agg)];
    const late = resp.filter(r => r.j !== S.agg);
    return h => {
      const b = evPot(S, i, main, mine, h, shut ? null : e => realize(h, e, inPos(S, i, S.agg), left));
      let go = 1, ev = 0;
      for (const r of late) {
        ev += go * r.pr * -(mine - p.bet) / S.bb;
        if (r.pc) ev += go * r.pc * evPot(S, i, [...main, { j: r.j, r: r.call, bet: mine }], mine, h, shut ? null : e => realize(h, e, inPos(S, i, r.j), left)).ev;
        go *= 1 - r.pr - r.pc;
      }
      return { ev: ev + go * b.ev, pf: 0, eq: b.eq };
    };
  }
  // raise: từng người phản ứng, xét người đầu tiên không fold
  const forced = live.filter(o => S.pl[o.j].allin);
  return h => {
    let go = 1, ev = 0, eqSum = 0, cSum = 0;
    for (const r of resp) {
      const q = T.pl[r.j], cont = Math.min(mine, q.bet + q.stack);
      if (r.pc) {
        const x = evPot(S, i, [{ j: r.j, r: r.call, bet: cont }, ...forced], mine, h, left && q.bet + q.stack > mine ? e => realize(h, e, inPos(S, i, r.j), left) + .05 : null);
        ev += go * r.pc * x.ev; eqSum += go * r.pc * x.eq; cSum += go * r.pc;
      }
      if (r.pr) {
        const x = evPot(S, i, [{ j: r.j, r: r.raise, bet: r.to }, ...forced], Math.min(all, r.to), h, r.to >= all || r.to >= q.bet + q.stack ? null : e => realize(h, e, inPos(S, i, r.j), left) - .05);
        ev += go * r.pr * Math.max(-(mine - p.bet) / S.bb, x.ev); eqSum += go * r.pr * x.eq; cSum += go * r.pr;
      }
      go *= Math.max(0, 1 - r.pc - r.pr);
    }
    ev += go * (forced.length ? evPot(S, i, forced, mine, h, null).ev : pot0);
    return { ev, pf: forced.length ? 0 : go, eq: cSum ? eqSum / cSum : 0 };
  };
}
// Khoảng size raise hợp lý [thấp, cao], null = chỉ nên all-in hoặc fold/call
function sizeRange(S, i) {
  const all = S.pl[i].stack + S.pl[i].bet, st = effBB(S, i); let lo, hi;
  if (S.agg < 0) {
    lo = 2; hi = st >= 40 ? 3 : st >= 20 ? 2.5 : 2.3;
    if (behind(S, i) <= 1) hi += .7;
    if (S.pl.some((p, j) => p.type === 'station' && !p.folded && !p.acted && j !== i)) hi += .7; // người hay call: raise to hơn được
    lo = (lo + S.limpers) * S.bb; hi = (hi + S.limpers) * S.bb;
  } else {
    const calls = S.pl.filter((p, j) => j !== i && j !== S.agg && !p.folded && p.acted).length, ip = inPos(S, i, S.agg);
    lo = S.cur * (S.raises > 1 ? 2.1 : ip ? 2.6 : 3) + calls * S.cur * .7; hi = S.cur * (S.raises > 1 ? 2.7 : ip ? 3.6 : 4.5) + calls * S.cur * 1.2;
  }
  lo = Math.max(lo, minRaiseTo(S, i));
  if (lo > .45 * Math.min(all, st * S.bb) || (S.agg >= 0 && S.pl[S.agg].allin)) return null;
  return [lo, Math.max(lo, Math.min(hi, .5 * all))];
}
// NEO THEO BẢNG CHUẨN: tay bài nằm ở ranh giới bảng chuẩn phải có EV = 0 khi gặp toàn người chơi chuẩn.
// Phần chênh của mô hình được trừ đi; kiểu đối thủ vẫn làm EV tăng/giảm so với mốc này.
function anchors(S, i) {
  const D = cloneS(S); D.pl.forEach(p => { p.type = 'std'; p.range = p.srange || p.range; });
  const p = D.pl[i], all = p.stack + p.bet, b = behind(D, i), st = effBB(D, i), z = sizeRange(D, i), off = { fold: 0, call: 0, raise: 0, jam: 0 };
  const edge = (f, pct) => { let a = 0, m = 0; for (let h = 0; h < 169; h++) if (Math.abs(PCTL[h] - pct) < .035) { a += f(h) * COMBOS[h]; m += COMBOS[h]; } return a / m; };
  const ev = (k, to) => { const f = actionEV(D, i, k, to); return h => f(h).ev; };
  const mid = z && (z[0] + z[1]) / 2;
  if (D.agg < 0) {
    if (b === 0) { const c = ev('call', D.cur); if (z) { const r = ev('raise', mid); off.raise = edge(h => r(h) - c(h), .14); } const j = ev('raise', all); off.jam = edge(h => j(h) - c(h), .1); return off; }
    const k = D.limpers ? .6 : 1, push = pushPct(b, st) * k;
    off.call = edge(ev('call', D.cur), b === 1 ? .72 : OPEN_PCT[b] * .6) + (b === 1 ? 0 : .2);
    if (z) off.raise = edge(ev('raise', mid), st <= 15 ? push * .9 : OPEN_PCT[b] * k);
    off.jam = edge(ev('raise', all), push);
    return off;
  }
  const q = policy(D, i, 'std'), shut = D.pl[D.agg].allin || D.cur >= all;
  if (!shut) off.call = edge(ev('call', D.cur), clamp((q.raise.mass + q.call.mass) / 1326, .02, .97)); // call all-in là toán thuần, không cần neo
  if (!q.raise.mass) { const j = ev('raise', all), c = ev('call', D.cur); off.jam = edge(h => j(h) - Math.max(0, c(h)), .04); return off; }
  const c = ev('call', D.cur), base = h => Math.max(0, c(h) - off.call), pr = q.raise.pct;
  if (z) { const f = ev('raise', mid); off.raise = edge(h => f(h) - base(h), pr); }
  const j = ev('raise', all); off.jam = edge(h => j(h) - base(h), st <= 25 ? pr : pr * .6);
  return off;
}
// Re-raise bằng bài ngoài bảng chuẩn: bị trừ dần theo độ yếu (bài yếu khó chơi tiếp khi bị call)
function junkTax(S, i) {
  if (S.agg < 0) { const t = .08 * Math.max(0, 12 - effBB(S, i)); return k => k === 'raise' ? t : 0; } // dưới 12BB: raise rồi fold phí stack
  const pr = policy(S, i, 'std').raise.pct;
  return (k, h) => k === 'raise' ? 4 * Math.max(0, PCTL[h] - pr * 1.25) : k === 'jam' ? 2 * Math.max(0, PCTL[h] - pr * 1.25) : 0;
}
// Stack sâu mà all-in thì mạo hiểm quá nhiều so với pot: trừ thêm
const jamTax = (S, i) => S.raises > 1 ? 0 : Math.max(0, effBB(S, i) - (S.agg < 0 ? 18 : 28)) * .04;
// Phân tích một tình huống: EV của mọi lựa chọn cho mọi tay bài
// pushOnly: bài tập chỉ có all-in hoặc fold
function analyze(S, i, pushOnly = false) {
  const all = S.pl[i].stack + S.pl[i].bet, tc = S.cur - S.pl[i].bet, o = {}, off = anchors(S, i), tax = jamTax(S, i), junk = junkTax(S, i);
  if (tc > 0) o.fold = [{ to: 0, f: actionEV(S, i, 'fold') }];
  o.call = [{ to: S.cur, f: actionEV(S, i, 'call') }];
  const canRaise = all > S.cur && S.pl.some((p, j) => j !== i && !p.folded && !p.allin);
  if (canRaise) {
    const r = sizeRange(S, i);
    if (r) o.raise = [...new Set([r[0], (r[0] + r[1]) / 2, r[1]])].map(to => ({ to, f: actionEV(S, i, 'raise', to) }));
    o.jam = [{ to: all, f: actionEV(S, i, 'raise', all) }];
  }
  if (pushOnly) { delete o.call; delete o.raise; }
  return {
    size: canRaise ? sizeRange(S, i) : null, off, tax, junk,
    of(h) {
      const res = {}; let best = null;
      for (const k in o) { let b = null; for (const x of o[k]) { const v = x.f(h); v.ev -= off[k] + junk(k, h); if (!b || v.ev > b.ev) b = { ...v, to: x.to, act: k }; }
        if (k === 'jam' && tax && res.raise) b.ev = Math.min(b.ev, res.raise.ev) - tax; // không vượt được raise thường
        res[k] = b; if (!best || b.ev > best.ev + 1e-6) best = b; }
      return { res, best };
    }
  };
}
// Chấm một quyết định. act: fold/call/raise
function grade(S, i, act, to, an = analyze(S, i)) {
  const h = handIdx(...S.pl[i].cards), all = S.pl[i].stack + S.pl[i].bet, { res, best } = an.of(h);
  let cls = act, actLoss, sizeLoss = 0, sizeNote = '', mine;
  if (act === 'raise') {
    cls = to >= all || !res.raise ? 'jam' : 'raise';
    mine = to >= all ? { ...res.jam } : actionEV(S, i, 'raise', to)(h); mine.to = to; if (to < all) mine.ev -= an.off[cls] + an.junk(cls, h);
    const ref = res[cls] || mine;
    actLoss = Math.max(0, best.ev - ref.ev);
    if (to < all) {
      if (cls === 'jam') { sizeNote = 'commit'; sizeLoss = Math.max(0, ref.ev - mine.ev); }
      else if (to > an.size[1] * 1.08) { sizeNote = 'big'; sizeLoss = Math.max(.05 + .16 * (to / an.size[1] - 1), ref.ev - mine.ev); if (to < an.size[1] * 1.6) sizeLoss = Math.min(sizeLoss, .28); } // lệch vừa phải: tối đa là "tạm"
      else if (to < an.size[0] * .97) { sizeNote = 'small'; sizeLoss = Math.max(.05, ref.ev - mine.ev); }
    }
  } else { mine = res[act] || { ev: 0 }; actLoss = Math.max(0, best.ev - mine.ev); }
  const loss = actLoss + sizeLoss;
  return { h, act: cls, to, mine, best, res, actLoss, sizeLoss, sizeNote, loss, size: an.size, grade: loss <= GOOD_LOSS ? 'good' : loss <= OK_LOSS ? 'ok' : 'bad' };
}
// Loại tình huống: mở bài / gặp raise / gặp all-in / bị re-raise
function situation(S, i) {
  if (S.agg < 0) return 'rfi';
  if (S.pl[S.agg].allin || S.cur >= S.pl[i].stack + S.pl[i].bet) return 'vsj';
  return S.pl[i].acted ? 'v3' : 'vsr';
}
const posGroup = b => b >= 5 ? 'early' : b >= 2 ? 'late' : 'blind';
const stackGroup = s => s <= 15 ? 's' : s <= 30 ? 'm' : 'd';

/* ---------- 6. TẠO TÌNH HUỐNG LUYỆN ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const TYPE_POOL = ['std', 'std', 'std', 'station', 'station', 'nit', 'lag', 'maniac'];
// spec lưu được vào máy: {n, b, st, types, cards, op} – op là số người sau của người raise trước
function buildSpec(sp) {
  const n = sp.n, bb = 1000, sbS = (sp.b - 1 + n) % n, btn = n === 2 ? sbS : (sp.b - 2 + n) % n;
  const S = newHand({ players: sp.types.map((t, i) => ({ id: i, stack: Math.round(sp.st * bb), type: t, hero: i === 0 })), btn, sb: 500, bb, ante: sp.ante === false ? 0 : 1000 });
  S.pl[0].cards = sp.cards;
  for (let g = 0; g < n; g++) {
    const i = nextActor(S); if (i <= 0) break;
    if (sp.op != null && behind(S, i) === sp.op) { const q = policy(S, i); apply(S, i, 'raise', q.to, q.raise); } else apply(S, i, 'fold');
  }
  return S;
}
function genSpec(kind, { n = 9, stacks = [15, 25, 40], pg = null, ante = true } = {}) {
  for (let t = 0; ; t++) {
    const st = pick(stacks), types = ['hero', ...Array.from({ length: n - 1 }, () => pick(TYPE_POOL))];
    let b, op = null;
    if (kind === 'rfi') b = 1 + Math.floor(Math.random() * (n - 1));
    else { op = 1 + Math.floor(Math.random() * (n - 1)); b = Math.floor(Math.random() * op); }
    if (pg && posGroup(b) !== pg && t < 200) continue;
    const sp = { n, b, st, types, op, ante, cards: [0, 1] }, S = buildSpec(sp), an = analyze(S, 0);
    // ưu tiên tay bài đáng suy nghĩ: hai lựa chọn tốt nhất cách nhau không quá xa
    for (let k = 0; k < 25; k++) {
      const c = shuffled().slice(0, 2), { res } = an.of(handIdx(...c)), v = Object.values(res).map(x => x.ev).sort((x, y) => y - x);
      sp.cards = c; if (v[0] - v[1] < .9 && (v[0] - v[1] > .08 || Math.random() < .2)) break;
    }
    return sp;
  }
}
// Cùng tay bài, khác đối thủ: tìm bài mà đáp án đổi theo kiểu người chơi
function genTypeSet(ante = true) {
  const kinds = ['nit', 'std', 'station', 'maniac', 'lag'];
  for (let t = 0; ; t++) {
    const shove = Math.random() < .5, st = pick([10, 12, 15, 20]), cards = shuffled().slice(0, 2), h = handIdx(...cards), op = pick([1, 2, 3]);
    const mk = ty => shove ? { n: 9, b: 1, st, op: null, ante, cards, types: ['hero', ty, ...Array(7).fill('std')] }
      : { n: 9, b: 0, st: Math.min(st, 12), op, ante, cards, types: ['hero', ...Array.from({ length: 8 }, (_, k) => k + 1 === (9 - op) % 9 ? ty : 'std')] };
    const list = kinds.map(ty => { const sp = mk(ty), o = analyze(buildSpec(sp), 0).of(h); return { sp, play: o.best.act === 'fold' ? 0 : 1, gap: Math.abs(Math.max(...Object.keys(o.res).filter(k => k !== 'fold').map(k => o.res[k].ev))) }; });
    const a = list.filter(x => x.play && x.gap > .2), b = list.filter(x => !x.play && x.gap > .2);
    if ((a.length && b.length) || t > 150) {
      const out = a.length && b.length ? [pick(a), pick(b)] : list.slice(0, 2);
      return out.sort(() => Math.random() - .5).map(x => x.sp);
    }
  }
}
// Câu hỏi pot odds có ante
function genOdds(ante = true) {
  const [sb, bb] = pick([[100, 200], [200, 400], [300, 600], [500, 1000], [1000, 2000]]), an = ante ? bb : 0;
  const raise = Math.round(pick([2, 2.2, 2.5, 3, 5, 8, 10, 12]) * bb), callers = raise > 4 * bb ? 0 : pick([0, 0, 1, 2]), isBB = Math.random() < .6;
  const paid = isBB ? bb : 0, tc = raise - paid, pot = sb + bb + an + raise * (1 + callers), p = x => Math.round(x * 100), right = p(tc / (pot + tc));
  const opts = [right];
  for (const x of [p(tc / pot), p(tc / (pot - an + tc)), p(raise / (pot + raise)), right + 7, right - 6, right + 13, right - 11]) if (opts.length < 4 && x > 3 && x < 95 && opts.every(o => Math.abs(o - x) >= 3)) opts.push(x);
  return { sb, bb, an, raise, callers, isBB, tc, pot, right, opts: opts.sort((a, b) => a - b) };
}
