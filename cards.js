// cards.js – lá bài, tên tay bài, so bài 7 lá
// Lá bài là số 0..51: hạng = c>>2 (0 là 2, 12 là A), chất = c&3
const RANKS = '23456789TJQKA', SUITS = ['♠', '♥', '♦', '♣'];
const rk = c => c >> 2, su = c => c & 3;

// 169 tay bài xếp thành lưới 13x13: trên đường chéo là đồng chất (s), dưới là khác chất (o)
function handIdx(c1, c2) {
  let a = 12 - rk(c1), b = 12 - rk(c2);
  if (a > b) [a, b] = [b, a];
  return su(c1) === su(c2) ? a * 13 + b : b * 13 + a;
}
function handName(h) {
  const r = Math.floor(h / 13), c = h % 13;
  if (r === c) return RANKS[12 - r] + RANKS[12 - r];
  return r < c ? RANKS[12 - r] + RANKS[12 - c] + 's' : RANKS[12 - c] + RANKS[12 - r] + 'o';
}
const COMBOS = Array.from({ length: 169 }, (_, h) => {
  const r = Math.floor(h / 13), c = h % 13;
  return r === c ? 6 : r < c ? 4 : 12;
});
function shuffled(exclude = []) {
  const d = [];
  for (let i = 0; i < 52; i++) if (!exclude.includes(i)) d.push(i);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
// Trả về lá cao nhất của sảnh (0 = không có sảnh)
function straightTop(m) {
  for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
  return (m & 0x100f) === 0x100f ? 3 : 0;
}
function topBits(m, n) {
  let v = 0;
  for (let r = 12; r >= 0 && n > 0; r--) if (m >> r & 1) { v = v * 16 + r; n--; }
  while (n-- > 0) v *= 16;
  return v;
}
// Điểm bộ bài: số càng lớn càng mạnh
const _cnt = new Uint8Array(13), _sm = [0, 0, 0, 0], _sc = [0, 0, 0, 0], CAT = 1 << 20;
function eval7(c) {
  _cnt.fill(0); let m = 0;
  for (let i = 0; i < 4; i++) _sm[i] = _sc[i] = 0;
  for (let i = 0; i < c.length; i++) { const r = c[i] >> 2, s = c[i] & 3; _cnt[r]++; _sm[s] |= 1 << r; _sc[s]++; m |= 1 << r; }
  let fl = -1;
  for (let s = 0; s < 4; s++) if (_sc[s] >= 5) fl = s;
  if (fl >= 0) { const t = straightTop(_sm[fl]); if (t) return 8 * CAT + t; }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = _cnt[r];
    if (n === 4) q = r;
    else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (q >= 0) return 7 * CAT + q * 16 + topBits(m & ~(1 << q), 1);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * CAT + t1 * 16 + Math.max(t2, p1);
  if (fl >= 0) return 5 * CAT + topBits(_sm[fl], 5);
  const st = straightTop(m);
  if (st) return 4 * CAT + st;
  if (t1 >= 0) return 3 * CAT + t1 * 256 + topBits(m & ~(1 << t1), 2);
  if (p2 >= 0) return 2 * CAT + p1 * 256 + p2 * 16 + topBits(m & ~(1 << p1) & ~(1 << p2), 1);
  if (p1 >= 0) return CAT + p1 * 4096 + topBits(m & ~(1 << p1), 3);
  return topBits(m, 5);
}
