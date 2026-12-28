// storage.js – lưu mọi thứ trong máy (localStorage), sao lưu / khôi phục
const KEY = 'poker-luyen-1';
const DEF_SET = { n: 9, stack: 20000, min: 5, ante: true, limit: 0, live: false, showType: true, inBB: false };
const emptyDB = () => ({ v: 1, set: { ...DEF_SET }, days: {}, reviews: [], tours: [], cur: null });
// Chỉ nhận đúng kiểu dữ liệu, để file sao lưu hỏng không làm app lỗi
function cleanDB(x) {
  const d = emptyDB(); if (!x || typeof x !== 'object' || x.v !== 1) return null;
  for (const k in DEF_SET) if (x.set && typeof x.set[k] === typeof DEF_SET[k]) d.set[k] = x.set[k];
  for (const k in x.days || {}) if (/^\d{4}-\d\d-\d\d$/.test(k)) d.days[k] = { n: +x.days[k].n || 0, g: +x.days[k].g || 0 };
  if (Array.isArray(x.reviews)) d.reviews = x.reviews.filter(r => r && r.q && /^\d{4}-\d\d-\d\d$/.test(r.due));
  if (Array.isArray(x.tours)) d.tours = x.tours.filter(t => t && Array.isArray(t.decs)).map(t => ({ ...t, hands: Array.isArray(t.hands) ? t.hands.filter(h => h && [h.c, h.board, h.lines, h.opp].every(Array.isArray)) : [] }));
  if (x.cur && Array.isArray(x.cur.players)) d.cur = x.cur;
  return d;
}
let DB; try { DB = cleanDB(JSON.parse(localStorage.getItem(KEY))) || emptyDB(); } catch { DB = emptyDB(); }
// Hết chỗ thì bỏ lịch sử ván của tour cũ nhất, vẫn giữ báo cáo
function save() {
  DB.tours.slice(0, -15).forEach(t => t.hands = []);
  for (; ;) { try { localStorage.setItem(KEY, JSON.stringify(DB)); return true; } catch { const t = DB.tours.find(t => t.hands?.length); if (!t) return false; t.hands = []; } }
}
function dayStr(add = 0) { const d = new Date(); d.setDate(d.getDate() + add); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function logAnswer(good) { const d = DB.days[dayStr()] ||= { n: 0, g: 0 }; d.n++; if (good) d.g++; }
function streak() { let k = 0, i = DB.days[dayStr()] ? 0 : -1; while (DB.days[dayStr(i)]) { k++; i--; } return k; }
function week() { let n = 0, g = 0; for (let i = 0; i > -7; i--) { const d = DB.days[dayStr(i)]; if (d) { n += d.n; g += d.g; } } return { n, g }; }
// Câu sai hỏi lại sau 1, 3, 7 ngày
const STEPS = [1, 3, 7];
function addReview(q) { const s = JSON.stringify(q); DB.reviews = DB.reviews.filter(r => JSON.stringify(r.q) !== s); DB.reviews.push({ q, step: 0, due: dayStr(1) }); if (DB.reviews.length > 200) DB.reviews.shift(); }
function reviewDone(r, good) {
  if (!good) { r.step = 0; r.due = dayStr(1); return; }
  r.step++; if (r.step >= STEPS.length) DB.reviews = DB.reviews.filter(x => x !== r); else r.due = dayStr(STEPS[r.step]);
}
const dueReviews = () => DB.reviews.filter(r => r.due <= dayStr());
