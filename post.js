// post.js – đánh flop, turn, river: range theo 1326 tổ hợp, đối thủ, EV và chấm điểm
const C2 = [], CLS = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) { C2.push([a, b]); CLS.push(handIdx(a, b)); }
const comboIdx = (a, b) => { if (a > b) [a, b] = [b, a]; return a * 51 - a * (a - 1) / 2 + b - a - 1; };
const STREET = ['Preflop', 'Flop', 'Turn', 'River'];
// v: ngưỡng bet lấy giá trị, bl: tần suất bluff, call: đòi hỏi thêm khi call, mdf: hệ số fold, rz/rb: raise bằng bài mạnh / bluff, f: size theo pot
const PT = {
  std:     { v: 0,    bl: .3,  call: .02,  mdf: 1.05, rz: .55, rb: .06, f: .55 },
  station: { v: .05,  bl: .06, call: -.09, mdf: .6,   rz: .35, rb: .01, f: .45 },
  nit:     { v: .06,  bl: .1,  call: .08,  mdf: 1.3,  rz: .4,  rb: .01, f: .5 },
  lag:     { v: -.05, bl: .5,  call: -.01, mdf: .95,  rz: .65, rb: .14, f: .7 },
  maniac:  { v: -.08, bl: .65, call: -.06, mdf: .8,   rz: .75, rb: .22, f: 1.1 },
};
const sig = x => 1 / (1 + Math.exp(-x));

/* ---------- 1. EQUITY TRÊN BOARD ---------- */
const _ctx = new Map();
// Chuẩn bị các board có thể ra tiếp và thứ hạng của mọi tổ hợp. Cùng board luôn cho cùng kết quả
function ctxOf(board, fast) {
  const key = board.join() + (fast ? 'f' : ''); if (_ctx.has(key)) return _ctx.get(key);
  let seed = board.reduce((a, c) => a * 53 + c + 1, 7) >>> 0; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const d = []; for (let i = 0; i < 52; i++) if (!board.includes(i)) d.push(i);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  let runs = [[]];
  if (board.length === 4) runs = d.map(c => [c]).slice(0, fast ? 24 : 48);
  // flop: mỗi lá xuất hiện đều nhau nên bài chờ (draw) được tính sát
  if (board.length === 3) { runs = []; for (let s = 1; s <= (fast ? 1 : 3); s++) for (let i = 0; i < d.length; i++) runs.push([d[i], d[(i + s) % d.length]]); }
  const x = { rank: [], order: [], eq: new WeakMap() }, seven = [0, 0];
  for (const r of runs) {
    const b = [...board, ...r], dead = new Uint8Array(52); b.forEach((c, i) => { seven[i + 2] = c; dead[c] = 1; });
    const rk7 = new Int32Array(1326), keys = new Float64Array(1326); let n = 0;
    for (let c = 0; c < 1326; c++) { const [p, q] = C2[c]; if (dead[p] || dead[q]) { rk7[c] = -1; continue; } seven[0] = p; seven[1] = q; rk7[c] = eval7(seven); keys[n++] = rk7[c] * 2048 + c; }
    const k = keys.subarray(0, n).sort(), o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = k[i] % 2048;
    x.rank.push(rk7); x.order.push(o);
  }
  _ctx.set(key, x); if (_ctx.size > 8) _ctx.delete(_ctx.keys().next().value);
  return x;
}
const ctxS = S => ctxOf(S.board, S.fast);
// Equity của tất cả tổ hợp khi gặp range w (đã trừ lá trùng)
function eqAll(x, w) {
  if (x.eq.has(w)) return x.eq.get(w);
  const num = new Float64Array(1326), den = new Float64Array(1326), tc = new Float64Array(52), cc = new Float64Array(52), gc = new Float64Array(52);
  for (let k = 0; k < x.order.length; k++) {
    const o = x.order[k], r = x.rank[k]; let tot = 0, cum = 0; tc.fill(0); cc.fill(0);
    for (const c of o) { const v = w[c]; if (v) { tot += v; tc[C2[c][0]] += v; tc[C2[c][1]] += v; } }
    for (let i = 0; i < o.length;) {
      let j = i, g = 0; while (j < o.length && r[o[j]] === r[o[i]]) { const c = o[j++], v = w[c]; if (v) { g += v; gc[C2[c][0]] += v; gc[C2[c][1]] += v; } }
      for (let z = i; z < j; z++) { const c = o[z], a = C2[c][0], b = C2[c][1]; num[c] += cum - cc[a] - cc[b] + (g - gc[a] - gc[b] + w[c]) / 2; den[c] += tot - tc[a] - tc[b] + w[c]; }
      for (let z = i; z < j; z++) { const c = o[z], v = w[c]; if (v) { cc[C2[c][0]] += v; cc[C2[c][1]] += v; gc[C2[c][0]] = gc[C2[c][1]] = 0; } }
      cum += g; i = j;
    }
  }
  const e = new Float32Array(1326); for (let c = 0; c < 1326; c++) e[c] = den[c] > 1e-9 ? num[c] / den[c] : .5;
  x.eq.set(w, e); return e;
}
// Equity của một tổ hợp h khi gặp nhiều range cùng lúc
function eqHero(x, h, ws) {
  const [a, b] = C2[h]; let s = 0, n = 0;
  for (let k = 0; k < x.order.length; k++) {
    const r = x.rank[k], me = r[h]; if (me < 0) continue; let f = 1;
    for (const w of ws) { let u = 0, t = 0; for (let c = 0; c < 1326; c++) { const v = w[c]; if (!v || r[c] < 0) continue; const q = C2[c]; if (q[0] === a || q[1] === a || q[0] === b || q[1] === b) continue; t += v; if (r[c] < me) u += v; else if (r[c] === me) u += v / 2; } f *= t ? u / t : .5; }
    s += f; n++;
  }
  return n ? s / n : .5;
}

/* ---------- 2. CHUYỂN VÒNG ---------- */
function newStreet(S, cards) {
  if (S.street === 0) { S.pfAgg = S.agg; S.pl.forEach(p => { if (!p.folded) { const r = p.range; p.w = new Float32Array(1326); for (let c = 0; c < 1326; c++) p.w[c] = r ? r.w[CLS[c]] : 1; } }); }
  S.street++; S.board = [...S.board, ...cards]; S.base = S.cur; S.minInc = S.bb; S.agg = -1; S.raises = 0; S.turn = S.btn; S.log.push(['deal', 0, S.street]);
  S.pl.forEach(p => { if (p.folded) return; if (!p.allin) { p.acted = false; p.last = ''; } const w = p.w.slice(); for (let c = 0; c < 1326; c++) if (S.board.includes(C2[c][0]) || S.board.includes(C2[c][1])) w[c] = 0; p.w = w; });
}
const liveOf = (S, i) => S.pl.map((p, j) => j).filter(j => j !== i && !S.pl[j].folded);

/* ---------- 3. ĐỐI THỦ SAU FLOP ---------- */
// Trả về xác suất bet/raise (b), check/call (c) của từng tổ hợp và size
function postPolicy(S, j, as) {
  const p = S.pl[j], ty = PT[as || p.type] || PT.std, x = ctxS(S), opp = liveOf(S, j), m = opp.length, P = potOf(S), all = p.bet + p.stack, tc = Math.min(S.cur - p.bet, p.stack);
  const maxOpp = Math.max(...opp.map(o => S.pl[o].bet + S.pl[o].stack)), canUp = all > S.cur && opp.some(o => !S.pl[o].allin), b = new Float32Array(1326), c = new Float32Array(1326);
  const size = f => { let to = S.cur + Math.max(S.minInc, Math.round(f / 100) * 100); if (to - p.bet > .6 * p.stack) to = all; to = Math.min(to, all, Math.max(maxOpp, minRaiseTo(S, j))); return to; };
  const E = opp.map(o => eqAll(x, S.pl[o].w));
  if (tc <= 0) {
    const lead = S.pfAgg === j, thr = .6 + ty.v + (S.street === 3 ? .04 : 0) + (lead ? -.04 : .05), bl = Math.min(.85, ty.bl * (lead ? 1.5 : .6) * (S.street === 1 ? 1.2 : S.street === 2 ? .8 : .7)) / (m * m);
    if (canUp) for (let k = 0; k < 1326; k++) { if (!p.w[k]) continue; let e = 1; for (const q of E) e *= q[k]; e = Math.pow(e, 1 / Math.pow(m, .8)); b[k] = Math.min(.95, .85 * sig((e - thr) / .035) + bl * sig(((S.street === 3 ? .3 : .45) - e) / .04)); }
    for (let k = 0; k < 1326; k++) c[k] = 1 - b[k];
    return { b, c, to: size(ty.f * P), e: null };
  }
  const cap = p.bet + tc, pot = S.dead + S.pl.reduce((t, q) => t + Math.min(q.bet, cap), 0), odds = tc / (pot + tc), ai = opp.indexOf(S.agg), e = new Float32Array(1326), list = []; let mass = 0;
  for (let k = 0; k < 1326; k++) { if (!p.w[k]) continue; let v = 1; E.forEach((q, z) => v *= z === ai ? q[k] : Math.sqrt(q[k])); e[k] = v; list.push(k); mass += p.w[k]; }
  let need = odds + ty.call + (S.street < 3 && !S.pl[S.agg]?.allin ? .03 : 0);
  // không fold quá tỉ lệ mà bet của đối thủ "mua" được
  const alpha = Math.pow(tc / Math.max(tc, pot), 1 / m) * ty.mdf; list.sort((u, v) => e[u] - e[v]); let f = 0;
  for (const k of list) { f += p.w[k]; if (f >= alpha * mass) { need = Math.max(odds * .35 * ty.mdf * ty.mdf, Math.min(need, e[k])); break; } }
  const up = canUp && S.raises < 3;
  for (const k of list) { const go = sig((e[k] - need) / .025); if (up) b[k] = Math.min(.95, ty.rz * sig((e[k] - .8 + (S.raises > 1 ? -.06 : 0)) / .03) + ty.rb * (e[k] > .25 && e[k] < .45 && S.street < 3 ? 1 : 0)); c[k] = go * (1 - b[k]); }
  return { b, c, to: size((P + tc) * .8), e };
}
// Ghi lại hành động và cập nhật range công khai. pol: chính sách đã tính sẵn (nếu có)
function doAct(S, i, kind, to, pol) {
  const p = S.pl[i]; S.log.push([kind, Math.round(to) || 0, i]);
  if (!S.street) {
    if (kind === 'fold') return apply(S, i, 'fold');
    if (p.hero) return apply(S, i, kind, to, assumed(S, i, kind, to));
    pol ||= policy(S, i); const r = kind === 'raise' ? pol.raise : pol.call;
    return apply(S, i, kind, to, r.mass > 1 ? r : null);
  }
  if (kind !== 'fold') {
    pol ||= postPolicy(S, i, p.hero ? 'std' : null); const q = kind === 'raise' ? pol.b : pol.c, w = new Float32Array(1326);
    for (let k = 0; k < 1326; k++) if (p.w[k]) w[k] = p.w[k] * Math.max(p.hero ? .1 : .03, q[k]); p.w = w;
  }
  apply(S, i, kind, to);
}
function botPlay(S, i) {
  const p = S.pl[i], free = S.cur <= p.bet, x = Math.random(); let r, c, pol, to;
  if (S.street) { pol = postPolicy(S, i); const k = comboIdx(...p.cards); r = pol.b[k]; c = pol.c[k]; to = pol.to; }
  else { pol = policy(S, i); const h = handIdx(...p.cards); r = pol.raise.w[h]; c = pol.call.w[h]; to = pol.to; }
  if (x < r && to > S.cur) doAct(S, i, 'raise', to, pol); else if (x < r + c || free) doAct(S, i, 'call', 0, pol); else doAct(S, i, 'fold', 0);
}

/* ---------- 4. EV VÀ CHẤM ĐIỂM SAU FLOP ---------- */
const lastToAct = (S, i) => liveOf(S, i).filter(j => !S.pl[j].allin).every(j => inPos(S, i, j));
// Bài mạnh còn lấy thêm được ở vòng sau, bài yếu khó đi tới cuối
function realPost(S, i, e, left, pot) { if (S.street === 3 || left <= 0) return 1; const d = Math.min(1, left / pot); return clamp(1 + d * ((lastToAct(S, i) ? .03 : -.08) + (e - .5) * (S.street === 1 ? .4 : .25)), .5, 1.3); }
function showEV(S, i, h, mine, opps, stopped) {
  const p = S.pl[i], cap = Math.min(mine, Math.max(...opps.map(o => o.bet))); let pot = S.dead + cap;
  S.pl.forEach((q, j) => { if (j !== i) { const o = opps.find(z => z.j === j); pot += Math.min(o ? o.bet : q.bet, cap); } });
  const eq = eqHero(ctxS(S), h, opps.map(o => o.w)), left = stopped ? 0 : p.bet + p.stack - cap;
  return { eq, ev: (eq * realPost(S, i, eq, left, pot) * pot - (cap - p.bet)) / S.bb };
}
const mul = (w, q, h) => { const [a, b] = C2[h], o = new Float32Array(1326); let t = 0, s = 0; for (let k = 0; k < 1326; k++) { if (!w[k]) continue; const c = C2[k]; if (c[0] === a || c[1] === a || c[0] === b || c[1] === b) continue; t += w[k]; s += o[k] = w[k] * q[k]; } return { w: o, p: t ? s / t : 0 }; };
function postEV(S, i, h, kind, to) {
  const p = S.pl[i], live = liveOf(S, i).map(j => ({ j, w: S.pl[j].w, bet: S.pl[j].bet })), pot0 = potOf(S) / S.bb;
  if (kind === 'fold') return { ev: 0, pf: 0, eq: 0 };
  const tc = Math.min(S.cur - p.bet, p.stack), T = cloneS(S); T.log = [];
  if (kind === 'call' && tc > 0) return { pf: 0, ...showEV(S, i, h, p.bet + tc, live, live.every(o => S.pl[o.j].allin)) };
  doAct(T, i, kind, to); const mine = T.pl[i].bet, c = (mine - p.bet) / S.bb;
  const ord = []; for (let k = 1; k < S.n; k++) { const j = (i + k) % S.n, q = T.pl[j]; if (!q.folded && !q.allin && (q.bet < T.cur || !q.acted)) ord.push(j); }
  if (kind === 'call') { // check: người sau có thể bet
    const eq0 = eqHero(ctxS(S), h, live.map(o => o.w)); let go = 1, ev = 0, now = live;
    for (const j of ord) {
      const q = postPolicy(T, j), B = mul(T.pl[j].w, q.b, h), C = mul(T.pl[j].w, q.c, h);
      if (B.p > .005 && q.to > S.cur) { const r = showEV(S, i, h, Math.min(p.bet + p.stack, q.to), now.map(o => o.j === j ? { j, w: B.w, bet: q.to } : o), q.to >= p.bet + p.stack); ev += go * B.p * Math.max(0, r.ev); go *= 1 - B.p; }
      now = now.map(o => o.j === j ? { ...o, w: C.w } : o);
    }
    const r = showEV(S, i, h, p.bet, now.map(o => ({ ...o, bet: Math.max(o.bet, p.bet) })), live.every(o => S.pl[o.j].allin));
    return { ev: ev + go * r.ev, pf: 0, eq: eq0 };
  }
  let go = 1, ev = 0, es = 0, cs = 0; const forced = live.filter(o => S.pl[o.j].allin);
  for (const j of ord) {
    const q = T.pl[j], pol = postPolicy(T, j), C = mul(q.w, pol.c, h), B = mul(q.w, pol.b, h), full = q.bet + q.stack;
    if (C.p > .003) { const r = showEV(S, i, h, mine, [{ j, w: C.w, bet: Math.min(mine, full) }, ...forced], full <= mine); ev += go * C.p * r.ev; es += go * C.p * r.eq; cs += go * C.p; }
    if (B.p > .003) { const r = showEV(S, i, h, Math.min(p.bet + p.stack, pol.to), [{ j, w: B.w, bet: pol.to }, ...forced], pol.to >= Math.min(full, p.bet + p.stack)); ev += go * B.p * Math.max(-c, r.ev); es += go * B.p * r.eq; cs += go * B.p; }
    go *= Math.max(0, 1 - C.p - B.p); T.pl[j].folded = true;
  }
  ev += go * (forced.length ? showEV(S, i, h, mine, forced, true).ev : pot0);
  return { ev, pf: forced.length ? 0 : go, eq: cs ? es / cs : 0 };
}
// Khoảng size hợp lý: 1/4 đến 1,2 lần pot
function postSize(S, i) {
  const p = S.pl[i], all = p.bet + p.stack, tc = S.cur - p.bet, P = potOf(S) + tc, lo = Math.max(minRaiseTo(S, i), S.cur + P * (tc > 0 ? .5 : .25)), eff = Math.min(all, Math.max(...liveOf(S, i).map(j => S.pl[j].bet + S.pl[j].stack)));
  return lo - p.bet > .6 * (eff - p.bet) ? null : [lo, Math.min(S.cur + P * 1.2, all)];
}
function gradePost(S, i, act, to) {
  const p = S.pl[i], h = comboIdx(...p.cards), all = p.bet + p.stack, tc = Math.min(S.cur - p.bet, p.stack), res = {}, P = potOf(S), sz = postSize(S, i);
  const run1 = (k, t) => ({ ...postEV(S, i, h, k, t), to: t });
  if (tc > 0) res.fold = run1('fold', 0); res.call = run1('call', S.cur);
  if (all > S.cur && liveOf(S, i).some(j => !S.pl[j].allin)) {
    if (sz) for (const t of [sz[0], S.cur + (P + tc) * .5, S.cur + (P + tc) * .8, sz[1]]) if (t >= sz[0] - 1 && t <= sz[1] + 1) { const r = run1('raise', t); if (!res.raise || r.ev > res.raise.ev) res.raise = r; }
    res.jam = run1('raise', all); const eff = Math.min(all, Math.max(...liveOf(S, i).map(j => S.pl[j].bet + S.pl[j].stack))) - p.bet;
    if (res.raise) res.jam.ev -= Math.max(0, eff / P - 1.5) * .2 * P / S.bb; // all-in quá to so với pot
  }
  let best = null; for (const k in res) { res[k].act = k; if (!best || res[k].ev > best.ev + 1e-6) best = res[k]; }
  let cls = act, mine, actLoss, sizeLoss = 0, sizeNote = ''; const u = P / S.bb;
  if (act === 'raise') {
    cls = to >= all || !res.raise ? 'jam' : 'raise'; mine = to >= all ? { ...res.jam } : run1('raise', to); const ref = res[cls]; actLoss = Math.max(0, best.ev - ref.ev);
    if (to < all) {
      const d = Math.max(0, ref.ev - mine.ev);
      if (cls === 'jam') { sizeNote = 'commit'; sizeLoss = d; }
      else if (to > sz[1] * 1.05) { sizeNote = 'big'; sizeLoss = Math.max(.05 * u, d); }
      else if (to < sz[0] * .97) { sizeNote = 'small'; sizeLoss = Math.max(.05 * u, d); }
      else { const alt = Math.max(...Object.keys(res).filter(k => k !== 'raise').map(k => res[k].ev)); sizeLoss = mine.ev >= alt ? Math.min(d, .06 * u) : d; } // size hợp lý thì trừ nhẹ, trừ khi size đó làm bet lỗ hơn lựa chọn khác
    }
  } else { mine = res[act]; actLoss = Math.max(0, best.ev - mine.ev); if (act === 'call' && tc > 0 && mine.ev > 0) actLoss *= .35; } // call giữ bài bluff của đối thủ lại, mô hình không thấy hết nên chỉ trừ nhẹ
  const loss = actLoss + sizeLoss, good = Math.max(GOOD_LOSS, .06 * u), ok = Math.max(OK_LOSS, .15 * u); // mô hình postflop thô hơn nên ngưỡng tính theo pot
  return { h: handIdx(...p.cards), act: cls, to, mine, best, res, actLoss, sizeLoss, sizeNote, loss, size: sz, okLoss: good, grade: loss <= good ? 'good' : loss <= ok ? 'ok' : 'bad' };
}
const gradeAny = (S, i, act, to, an) => S.street ? gradePost(S, i, act, to) : grade(S, i, act, to, an);

/* ---------- 5. MÔ TẢ BÀI ---------- */
const CATN = ['Bài cao', 'Một đôi', 'Hai đôi', 'Ba lá giống nhau', 'Sảnh', 'Thùng', 'Cù lũ', 'Tứ quý', 'Thùng phá sảnh'];
function handDesc(cards, board) {
  if (!board.length) return handName(handIdx(...cards));
  const a = [...cards, ...board], t = Math.floor(eval7(a) / CAT), out = [CATN[t]];
  if (board.length < 5 && t < 5) {
    if ([0, 1, 2, 3].some(s => a.filter(c => su(c) === s).length === 4 && cards.some(c => su(c) === s))) out.push('chờ thùng');
    if (t < 4) { const st = m => { let x = 0; for (const c of m) x |= 1 << rk(c); return straightTop(x); }; let n = 0; for (let r = 0; r < 13; r++) if (st([...a, r * 4]) && !st([...board, r * 4])) n++; if (n >= 2) out.push('chờ sảnh hai đầu'); else if (n === 1) out.push('chờ sảnh một lá'); }
  }
  return out.join(', ');
}

/* ---------- 6. TÌNH HUỐNG LUYỆN SAU FLOP ---------- */
// hd = {players:[{stack,type}], btn, sb, bb, ante, deck}, log: diễn lại đúng từng hành động
function startHand(hd) {
  const S = newHand({ players: hd.players.map((p, i) => ({ id: i, stack: p.stack, type: p.type, hero: i === 0 })), btn: hd.btn, sb: hd.sb, bb: hd.bb, ante: hd.ante });
  S.pl.forEach((p, i) => p.cards = [hd.deck[2 * i], hd.deck[2 * i + 1]]); S.deckB = hd.deck.slice(hd.players.length * 2); return S;
}
const dealNext = S => newStreet(S, S.street ? [S.deckB[S.street + 2]] : S.deckB.slice(0, 3));
function replay(q) { const S = startHand(q.hd); S.fast = true; const L = q.log, last = L.map(x => x[0]).lastIndexOf('deal'); L.forEach(([k, to, i], z) => { if (z === last) S.fast = false; if (k === 'deal') dealNext(S); else doAct(S, i, k, to); }); S.fast = false; return S; }
function sitPost(S, i) { return 'xftr'[S.street] + (S.cur > S.pl[i].bet ? 1 : 0); }
function genPost({ n = 9, ante = true, stacks = [20, 30, 45, 60], sit = null, pos = null, accept = null, tries = 400, pool = TYPE_POOL } = {}) {
  let spare = null;
  for (let t = 0; t < tries; t++) {
    const st = pick(stacks), hd = { players: Array.from({ length: n }, (_, i) => ({ stack: st * 1000, type: i ? pick(pool) : 'std' })), btn: Math.floor(Math.random() * n), sb: 500, bb: 1000, ante: ante ? 1000 : 0, deck: shuffled().slice(0, 2 * n + 5) };
    if (PCTL[handIdx(hd.deck[0], hd.deck[1])] > .45) continue;
    const S = startHand(hd), want = sit ? 'xftr'.indexOf(sit[0]) : pick([1, 1, 2, 2, 3]); S.fast = true; S.hd = hd; let i;
    for (; ;) {
      i = nextActor(S);
      if (i < 0) { if (S.street === 3 || S.pl[0].folded || liveOf(S, 0).length === 0 || S.pl.filter(p => !p.folded && !p.allin).length < 2 || S.pl[0].allin || S.street >= want) { i = -1; break; } dealNext(S); continue; }
      if (i === 0 && S.street >= want) {
        const okS = (!sit || sitPost(S, 0) === sit) && (!pos || (lastToAct(S, 0) ? 'ip' : 'oop') === pos); if (okS && (!accept || accept(S))) break; if (okS && accept) { i = -1; break; }
        if (!spare) spare = { hd, log: S.log.map(x => [...x]) };
      }
      botPlay(S, i); if (S.pl[0].folded) { i = -1; break; }
    }
    if (i === 0) return accept ? { hd, log: S.log, hit: true } : { hd, log: S.log };
  }
  return spare || (accept ? {} : genPost({ n, ante }));
}
// Tình huống "nên bluff hay không": bài yếu, chưa ai bet, một nửa số câu nên bluff và một nửa nên check
async function genBluff(o = {}, alive = () => true) {
  const want = Math.random() < .5; let second = null;
  // thử từng ván một rồi nhường cho màn hình, để điện thoại không bị khựng
  const accept = S => {
    const h = comboIdx(...S.pl[0].cards); if (eqHero(ctxS(S), h, liveOf(S, 0).map(j => S.pl[j].w)) > .42) return false;
    const { res } = gradePost(S, 0, 'call', 0), r = res.raise || res.jam; if (!r || r.eq > .38) return false;
    const g = Math.max(r.ev, res.jam.ev) - res.call.ev; if (Math.abs(g) < Math.max(GOOD_LOSS, .06 * potOf(S) / S.bb)) return false;
    if (g > 0 && Math.max(r.pf, res.jam.pf) < .2) return false; // bet có lời nhưng không nhờ họ fold thì không phải bluff
    if (g > 0 === want) return true; second ||= { hd: S.hd, log: S.log.map(x => [...x]) }; return false;
  };
  const t0 = Date.now();
  while (alive()) {
    const x = genPost({ ...o, sit: pick(['f0', 'f0', 't0', 'r0']), accept, tries: 2, ...(want ? { pool: ['nit', 'nit', 'std', 'std', 'std', 'lag'] } : {}) }), t = Date.now() - t0; if (x.hit) return { hd: x.hd, log: x.log };
    if (second && t > (want ? 6000 : 2500)) return second; if (t > 20000) break;
    await new Promise(r => setTimeout(r, 0));
  }
  return genPost(o);
}
