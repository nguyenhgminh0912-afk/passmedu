'use strict';
/* ================= BỘ ĐỌC ĐỀ PDF =================
   1. pdfLines   lấy chữ theo đúng thứ tự mắt nhìn (kể cả file sắp chữ lộn xộn hoặc hai cột)
   2. parseText  tách câu hỏi, phương án, đáp án, lời giải
   3. pdfMarks   tìm đáp án được đánh dấu bằng dấu tích, màu, tô nền hoặc chữ đậm, và hình trong câu hỏi
   4. applyAnswers ghép file câu hỏi với file đáp án */

/* ---------- 1. Chữ trong PDF ---------- */
const TICK = /[✔✓☑✅🗸\uF0FC]/u, CROSS = /[✗✘❌☒✖\uF0FB]/gu;
const unmark = t => t.replace(/[✔✓☑✅🗸\uF0FC✗✘❌☒✖\uF0FB]\uFE0F?/gu, ' ').replace(/\s+/g, ' ').trim();
const fixChars = t => t.replace(/[\uF0B7\uF0A7\uF076]/g, '•').replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().normalize('NFC').replace(/[\uFB00-\uFB04]/g, c => c.normalize('NFKC'));

function pageSegs(items, view, U) { // các đoạn chữ liền nhau, theo thứ tự ghi trong file
  const segs = []; let s = null; const push = () => { if (s && s.t.trim()) segs.push(s); s = null; };
  for (const i of items) {
    if (i.str === undefined) continue;
    const m = U.transform(view.transform, i.transform), h = Math.hypot(m[2], m[3]) || 10, x = m[4], y = m[5];
    if (Math.abs(Math.atan2(m[1], m[0])) > .1) continue; // chữ nghiêng, chữ chìm
    if (i.str.trim()) {
      if (s && (Math.abs(y - s.y) > Math.max(s.h, 6) * .6 || x < s.x1 - Math.max(s.h, 6) * 3)) push();
      if (!s) s = { t: '', y, h, x0: x, x1: x, cells: [], fs: [], it: [] };
      const gap = x - s.x1; if (!s.cells.length || gap > s.h) s.cells.push({ t: '', x0: x, x1: x });
      const sp = s.t && gap > s.h * .18 && !/\s$/.test(s.t) ? ' ' : ''; s.t += sp + i.str; const c = s.cells.at(-1); c.t += (c.t ? sp : '') + i.str; s.h = Math.max(s.h * .9, h); s.x1 = c.x1 = x + i.width; s.fs.push([i.fontName, i.str.trim().length]); s.it.push({ t: i.str, x0: x, x1: x + i.width });
    } else if (s) { s.t += ' '; s.cells.at(-1).t += ' '; }
    if (i.hasEOL) push();
  }
  push(); return segs;
}
function orderSegs(segs, W) {
  let up = 0; for (let i = 1; i < segs.length; i++) if (segs[i].y < segs[i - 1].y - segs[i].h * 1.5) up++;
  if (up) {
    const L_ = segs.filter(s => s.x1 < W * .54), R_ = segs.filter(s => s.x0 > W * .46), mid = segs.length - L_.length - R_.length, med = l => l.map(s => s.x1 - s.x0).sort((a, b) => a - b)[l.length >> 1] || 0;
    const two = L_.length > 6 && R_.length > 6 && mid < segs.length * .15 && med(R_) > W * .15, col = s => (two && s.x0 > W * .46 ? 1 : 0);
    segs = [...segs].sort((a, b) => col(a) - col(b) || a.y - b.y || a.x0 - b.x0);
  }
  const out = []; // ghép các đoạn cùng một hàng
  for (const s of segs) {
    const l = out.at(-1);
    if (l && Math.abs(s.y - l.y) < Math.max(s.h, l.h) * .45 && (s.x0 >= l.x1 - l.h || (up && s.x1 <= l.x0 + l.h))) {
      const [a, b] = s.x0 >= l.x1 - l.h ? [l, s] : [s, l], far = b.x0 - a.x1 > a.h;
      out[out.length - 1] = { t: a.t.trimEnd() + ' ' + b.t, y: l.y, h: Math.max(a.h, b.h), x0: a.x0, x1: b.x1, cells: far ? [...a.cells, ...b.cells] : [...a.cells.slice(0, -1), { t: a.cells.at(-1).t + ' ' + b.cells[0].t, x0: a.cells.at(-1).x0, x1: b.cells[0].x1 }, ...b.cells.slice(1)], fs: [...a.fs, ...b.fs], it: [...a.it, ...b.it] };
    } else out.push(s);
  }
  for (let i = 1; i < out.length - 1; i++) { // chữ cái phương án nằm giữa hai dòng chữ của nó
    const c = out[i], a = out[i - 1], b = out[i + 1];
    if (/^\s*[([]?[A-F][).\]]\s*$/.test(c.t) && a.x0 > c.x1 - 2 && c.y - a.y < c.h * 1.15 && c.y > a.y && Math.abs(a.x0 - b.x0) < c.h && !RE.opt.test(a.t.trim())) { out[i - 1] = c; out[i] = a; }
  }
  return out;
}
// Trả về các dòng { t: chữ, p: trang, y, x0, cells… }, đã bỏ đầu trang, chân trang và số trang
async function pdfLines(pdf, onPage, st) {
  const pages = [], U = (await pdfLib).Util;
  for (let p = 1; p <= pdf.numPages; p++) {
    onPage?.(p, pdf.numPages);
    const pg = await pdf.getPage(p), v = pg.getViewport({ scale: 1 });
    pages.push(orderSegs(pageSegs((await pg.getTextContent()).items, v, U), v.width).map(l => ({ ...l, t: fixChars(l.t).replace(/^Q\W{0,2}estion(?=\W)/, 'Question'), cells: l.cells.map(c => ({ ...c, t: fixChars(c.t) })).filter(c => c.t), p, H: v.height })).filter(l => l.t));
  }
  const blank = pages.map((l, i) => (l.reduce((s, x) => s + x.t.length, 0) < 12 ? i : -1)).filter(i => i >= 0); // trang chỉ có ảnh
  if (st && blank.length) (await ocrPages(pdf, blank.map(i => i + 1), st)).forEach((l, k) => { if (l.length) { pages[blank[k]] = l; pages.ocr = (pages.ocr || 0) + 1; } });
  mcHeads(pages.flat());
  const norm = t => t.replace(/\d+/g, '#').toLowerCase(), seen = {}, isQ = t => RE.q.test(t) || RE.opt.test(t) || RE.bare.test(t) || RE.ex.test(t);
  const edge = l => [...new Set([0, 1, l.length - 2, l.length - 1])].filter(i => i >= 0 && i < l.length);
  for (const l of pages) for (const k of new Set(edge(l).map(i => norm(l[i].t)))) seen[k] = (seen[k] || 0) + 1;
  const out = pages.flatMap(l => l.filter(({ t }, i) => !(edge(l).includes(i) && !isQ(t) && ((pages.length > 2 && seen[norm(t)] > pages.length * .5) || /^(?:page|trang)?\s*\d{1,4}(?:\s*(?:\/|of|trên)\s*\d{1,4})?$/i.test(t)))));
  if (pages.ocr) out.forEach((l, i) => { if (/^A(?:\s+\S|\d)/.test(l.t) && (n => n.findIndex(x => /^B\s*[.,)]/.test(x.t)) >= 0 && !n.slice(0, n.findIndex(x => /^B\s*[.,)]/.test(x.t))).some(x => /^A\s*[.,)]/.test(x.t)))(out.slice(i + 1, i + 5))) l.t = l.t.replace(/^A\s*/, 'A. '); }); // dấu chấm sau chữ A bị mất khi scan
  out.ocr = pages.ocr || 0; out.tabs = pages.flatMap(l => l.tabs || []); return out;
}

/* Đọc chữ từ ảnh scan. Chạy ngay trên máy người nhập, file không gửi đi đâu. */
let tessLib;
async function ocrPages(pdf, list, st) {
  st(L('File là ảnh scan, đang tải bộ nhận dạng chữ…', 'This file is a scan. Loading text recognition…'));
  tessLib ||= import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js').then(m => m.default || m);
  const T = await tessLib.catch(() => { tessLib = null; throw Error(L('Không tải được bộ nhận dạng chữ cho file scan. Kiểm tra mạng rồi thử lại.', 'Could not load text recognition for this scan. Check your connection.')); });
  const out = Array(list.length).fill(null).map(() => []), n = Math.min(list.length, Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) >> 1))), S_ = 2.6; let next = 0, done = 0;
  const draw = async (p, S) => { const pg = await pdf.getPage(p), v = pg.getViewport({ scale: S }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v, intent: 'print' }).promise; pg.cleanup(); return { c, H: v.height / S }; };
  let rest = list.map((_, k) => k), vi = false; const tell = () => st(L(`Đang nhận dạng chữ, xong ${done}/${list.length} trang…`, `Recognising text, ${done} of ${list.length} pages…`));
  // PP-OCRv6 trên card đồ họa đọc chính xác nhất. Trang tiếng Việt, máy quá chậm hoặc gặp lỗi thì để Tesseract đọc
  const P = await fineOcr(), slow = [];
  if (P) { tell(); for (const k of [...rest]) {
    try {
      const t0 = performance.now(), { c, H } = await draw(list[k], S_), tabs = ruled(c, S_, list[k]); flipBoxes(c, S_); const [r] = await P.predict(c, { textDetLimitSideLen: 1280, textDetLimitType: 'max' }); c.width = 0;
      const ls = fineLines(r.items).map(l => ocrLine(l, S_, list[k], H)).filter(Boolean), tx = ls.map(l => l.t).join(' ').replace(/câu(?=\s*\d)/gi, '');
      if ((tx.match(/[đăơưàáâãèéêìíòóôõùúýạảấầậếềệốồộớờợứừựịọụ]/gi) || []).length > Math.max(5, tx.length * .012)) vi = true; else if (ls.length) { ls.tabs = tabs; out[k] = ls; rest = rest.filter(x => x !== k); done++; tell(); }
      slow.push(performance.now() - t0); if (slow.length > 2 && slow.slice(-2).every(x => x > 15000)) break;
    } catch (e) { console.warn(e); break; }
  } }
  if (rest.length && !vi) { // chưa rõ ngôn ngữ: xem thử trang cuối và trang giữa
    const w = await T.createWorker(['eng', 'vie']); for (const k of new Set([rest.at(-1), rest[rest.length >> 1]])) { const { c } = await draw(list[k], 1.8), tx = (await w.recognize(c)).data.text.replace(/câu(?=\s*\d)/gi, ''); c.width = 0; if ((tx.match(/[đăơưạảấầẩậếềểệốồổộớờởợứừửựịọụ]/gi) || []).length > Math.max(5, tx.length * .012)) vi = true; } await w.terminate();
  }  if (!rest.length) return out;
  const job = async () => {
    const w = await T.createWorker(vi ? ['eng', 'vie'] : 'eng');
    try {
      while (next < rest.length) {
        const k = rest[next++], { c, H } = await draw(list[k], S_), tabs = ruled(c, S_, list[k]); flipBoxes(c, S_); const { data } = await w.recognize(c); c.width = 0;
        out[k] = (data.lines || []).map(l => ocrLine(l, S_, list[k], H)).filter(Boolean); out[k].tabs = tabs; done++; tell();
      }
    } finally { await w.terminate(); }
  };
  await Promise.all(Array.from({ length: Math.min(n, rest.length) }, job)); return out;
}let finePr;
function fineOcr() { // PaddleOCR.js chạy trong trình duyệt; không tải được thì giữ kết quả lần đọc đầu
  return finePr ||= (async () => {
    if (!navigator.gpu || !await navigator.gpu.requestAdapter().catch(() => null)) return null;
    const load = import('https://cdn.jsdelivr.net/npm/@paddleocr/paddleocr-js@0.4.2/+esm').then(m => m.PaddleOCR.create({ lang: 'en', ocrVersion: 'PP-OCRv6', textRecognitionBatchSize: 1, ortOptions: { backend: 'webgpu', wasmPaths: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/' } }));
    return Promise.race([load, new Promise((_, no) => setTimeout(() => no(Error('timeout')), 60000))]);
  })().catch(e => { console.warn(e); finePr = null; return null; });
}
// Đổi các khung chữ của PP-OCRv6 thành dòng
function fineLines(items) {
  const bs = items.filter(i => i.text.trim()).map(i => { const xs = i.poly.map(p => p.x ?? p[0]), ys = i.poly.map(p => p.y ?? p[1]); return { text: i.text.trim().replace(/^(\d{1,3})(?=multiple choice)/i, '$1 ').replace(/^([A-F][.)])(?=\S)/, '$1 '), confidence: i.score * 100, bbox: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }; }).sort((a, b) => a.bbox.y0 + a.bbox.y1 - b.bbox.y0 - b.bbox.y1), rows = [];
  for (const b of bs) { const m = (b.bbox.y0 + b.bbox.y1) / 2, h = b.bbox.y1 - b.bbox.y0, r = rows.at(-1); if (r && Math.abs(r.m - m) < Math.min(h, r.h) * .5) r.words.push(b); else rows.push({ m, h, words: [b] }); }
  for (const r of rows) r.words.sort((a, b) => a.bbox.x0 - b.bbox.x0); return rows;
}
// Tìm bảng có đường kẻ: từ ba đường ngang cùng độ rộng trở lên
function ruled(c, S_, p) {
  const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, rs = [], out = [];
  for (let y = 0; y < H; y++) { let a = -1, gap = 0; for (let x = 0; x <= W; x++) { const k = (y * W + x) * 4, on = x < W && d[k] + d[k + 1] + d[k + 2] < 500; if (on) { if (a < 0) a = x; gap = 0; } else if (a >= 0 && (++gap > 2 || x === W)) { const b = x - gap; if (b - a > 55 * S_) { const l = rs.find(r => y - r.y1 <= 3 && Math.abs(r.a - a) < 6 * S_ && Math.abs(r.b - b) < 6 * S_); l ? l.y1 = y : rs.push({ a, b, y0: y, y1: y }); } a = -1; gap = 0; } } }
  for (const r of rs) { if (r.y1 - r.y0 > 4 * S_) continue; const g = out.find(g => Math.abs(g.a - r.a) < 6 * S_ && Math.abs(g.b - r.b) < 6 * S_ && r.y0 - g.y1 < 70 * S_); if (g) { g.y1 = r.y1; g.n++; } else out.push({ ...r, n: 1 }); }
  return out.filter(g => g.n > 2).map(g => ({ p, x0: g.a / S_, x1: g.b / S_, y0: g.y0 / S_, y1: g.y1 / S_ }));
}
// Làm sạch ảnh trước khi nhận dạng: bỏ nền nhạt, xóa ô tròn trước phương án, đảo màu số câu in trắng trong ô đậm
function flipBoxes(c, S_) {
  const x = c.getContext('2d'), W = c.width, H = c.height, im = x.getImageData(0, 0, W, H), d = im.data, z = 4, gw = Math.floor(W / z), gh = Math.floor(H / z);
  const grid = fn => { const g = new Uint8Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { let s = 0, lo = 255; for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) { const k = ((j * z + b) * W + i * z + a) * 4, v = (d[k] + d[k + 1] + d[k + 2]) / 3; s += v; if (v < lo) lo = v; } g[j * gw + i] = fn(s / (z * z), lo) ? 1 : 0; } return g; };
  const blobs = g => { const out = []; for (let s = 0; s < g.length; s++) { if (g[s] !== 1) continue; let x0 = gw, x1 = 0, y0 = gh, y1 = 0, n = 0; const q = [s]; g[s] = 2; while (q.length) { const k = q.pop(), i = k % gw, j = (k - i) / gw; n++; x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = k + b * gw + a; if (i + a >= 0 && i + a < gw && o >= 0 && o < g.length && g[o] === 1) { g[o] = 2; q.push(o); } } } out.push({ x0, x1, y0, y1, n, w: (x1 - x0 + 1) * z / S_, h: (y1 - y0 + 1) * z / S_ }); } return out; };
  const paint = (b, m, f) => { for (let j = Math.max(0, b.y0 * z - m); j < Math.min(H, (b.y1 + 1) * z + m); j++) for (let i = Math.max(0, b.x0 * z - m); i < Math.min(W, (b.x1 + 1) * z + m); i++) { const k = (j * W + i) * 4; d[k] = d[k + 1] = d[k + 2] = f((d[k] + d[k + 1] + d[k + 2]) / 3, i, j); } };
  const dark = blobs(grid(m => m < 125)).filter(b => b.w >= 9 && b.w < 420 && b.h >= 7 && b.h < 34 && b.n > (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) * .6), ink = grid((m, lo) => lo < 215), rings = blobs(ink.slice()).filter(b => {
    if (b.w < 7 || b.w > 17 || Math.abs(b.w - b.h) > 3) return false; const cx = (b.x0 + b.x1) >> 1, cy = (b.y0 + b.y1) >> 1; for (let a = -1; a < 2; a++) for (let q = -1; q < 2; q++) if (ink[(cy + q) * gw + cx + a]) return false; // giữa rỗng
    for (let j = b.y0; j <= b.y1; j++) for (let a = 1; a < 4; a++) if ((b.x1 + a < gw && ink[j * gw + b.x1 + a]) || (b.x0 - a >= 0 && ink[j * gw + b.x0 - a])) return false; return true; // đứng riêng, không phải chữ O
  });
  for (const b of rings) paint(b, 1, () => 255);
  for (const b of dark) paint(b, 2, (v, i, j) => (i < b.x0 * z + 3 || i > (b.x1 + 1) * z - 4 || j < b.y0 * z + 3 || j > (b.y1 + 1) * z - 4 || v < 165 ? 255 : 0));
  for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 690) d[k] = d[k + 1] = d[k + 2] = 255;
  x.putImageData(im, 0, 0);
}
// Tiêu đề "13 Multiple Choice 1 point": số nào đọc sai thì sửa theo cả dãy
function mcHeads(out) {
  const hs = out.map(l => [l, l.t.match(/^[\W_]{0,3}(?:(\d{1,4})\b\W{0,3}\w?\W{0,2})?\s*multiple choice\b/i)]).filter(x => x[1]); if (hs.length < 2) return;
  const off = hs.map(([, m], i) => (m[1] ? +m[1] - i : null)); let d = null;
  hs.forEach(([l], i) => {
    const c = {}; for (let j = Math.max(0, i - 2); j < Math.min(hs.length, i + 4); j++) if (off[j] !== null) c[off[j]] = (c[off[j]] || 0) + 1;
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (off[i] !== null && off[i] === +top?.[0] && top[1] > 1) d = off[i]; else if (d === null && top?.[1] > 1) d = +top[0];
    const n = i + (d ?? 1); l.t = 'Question ' + n; l.cells = []; l.unsure = off[i] !== n - i;
  });
}
// Bộ nhận dạng chỉ đọc chữ Latinh không dấu: trả lại dấu cho các tiêu đề tiếng Việt ở đầu dòng
const viHead = t => t.replace(/^\W{0,2}C[\p{L}4]u\s*(?=\d{1,3}\b)/iu, 'Câu ').replace(/^\W{0,2}[DĐPBÐ][aáàâäãé4]p\s*[aáàâäãé4]n(?=\W|$)/iu, 'Đáp án').replace(/^\W{0,2}Gi[\p{L}]{1,2}i\s*th[\p{L}]{1,2}ch(?=\W|$)/iu, 'Giải thích').replace(/^\W{0,2}L[\p{L}]{1,2}i\s*gi[\p{L}]{1,2}i(?=\W|$)/iu, 'Lời giải');
function ocrLine(l, S_, p, H) {
  let ws = l.words.filter(w => w.text.trim() && (w.confidence > 20 || /[\p{L}\d]{2}|^[A-F][.)]$/u.test(w.text))); if (!ws.length) return null;
  const at = ws.findIndex(w => /^[A-F][.)]/.test(w.text)); if (at > 0 && at < 3 && ws.slice(0, at).every(w => /^[^\p{L}\d]*[O0oQC©®@]?[^\p{L}\d]*$/u.test(w.text))) ws = ws.slice(at); // bỏ ô tròn đứng trước phương án
  const h = Math.min(30, ws.map(w => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b)[ws.length >> 1] / S_), cells = [];
  for (const w of ws) { const x0 = w.bbox.x0 / S_, x1 = w.bbox.x1 / S_, c = cells.at(-1); if (c && x0 - c.x1 < h * 2) { c.t += ' ' + w.text; c.x1 = x1; } else cells.push({ t: w.text, x0, x1 }); }
  const t = viHead(fixChars(ws.map(w => w.text).join(' ').replace(/[|¦]/g, 'I').replace(/^([A-F])[,;](?=\s)/, '$1.'))); return t && { t, p, y: Math.max(...ws.map(w => w.bbox.y1)) / S_, h, x0: cells[0].x0, x1: cells.at(-1).x1, cells, H, ocr: true };
}

/* Một số PDF làm mất chữ ghép fi, ff, fl. Chữ đúng được suy ra từ các từ thường gặp. */
const LIG = [['ffi', 'e#cien|su#cien|co#cien|di#cult|o#ce|o#cial|a#rm|tra#c|a#liat'], ['ff', 'e#ect|a#ect|di#er|o#er|o#set|o#shore|e#ort|su#er|bu#er|sta#|payo#|tari#|spino#|cuto#|tradeo#|write-o#|layo#|sto#|o#ic|cli#|o#'], ['fl', '^#ow|in#ow|out#ow|cash#ow|in#at|de#at|re#ect|in#uenc|con#ict|#exib|#oat|#oor|#at|#uct|#ed|#uid|in#ect|over#ow|#ip'], ['fi', '#']];
function fixLig(s) {
  if (!s || !s.includes('\0')) return s;
  return s.replace(/[\p{L}\d-]*\0[\p{L}\d\0-]*/gu, w => { let g = 9; while (w.includes('\0') && g--) { const i = w.indexOf('\0'), k = w.slice(0, i).toLowerCase() + '#' + w.slice(i + 1).toLowerCase().replace(/\0/g, ''); w = w.slice(0, i) + LIG.find(([, l]) => new RegExp(l).test(k))[0] + w.slice(i + 1); } return w; });
}

/* ---------- 2. Tách câu hỏi ---------- */
const RE = {
  q: /^(?:câu(?:\s+hỏi)?|question|q)\s*[.#]?\s*#?(\d{1,5})(?:\s*(?:of|\/|trên)\s*\d{1,3})?\s*(?:[:.)–-]\s*|\s+|$)(.*)$/i,
  of: /^(?:câu(?:\s+hỏi)?|question|q)\s*[.#]?\s*#?(\d{1,3})\s*(?:of|\/|trên)\s*(\d{1,3})(?!\d)/i,
  qid: /^.{0,14}\bID\s*:?\s*#?\s*\d+\s*/i,
  bare: /^(\d{1,3})\s*[.)]\s*(.*)$/,
  opt: /^(\*?)\s*[([]?([A-Fa-f])\s*[).\]:]\s*(.*)$/,
  ans: /^(?:đáp án(?:\s+đúng)?|answer|ans|correct\s+(?:answer|option|choice)|the correct (?:answer|option|choice)|key)(?:\s+is|\s+là)?\s*[:.–-]?\s*(?:option\s+|choice\s+)?[([]?([A-F])(?![\p{L}\d])[)\].:,–-]*\s*(.*)$/iu,
  is: /^(?:(?:option|choice|answer|phương án|đáp án)\s+)?[([]?([A-F])[)\]]?\s+(?:is (?:the )?correct|là đáp án đúng|đúng vì)\b(?: answer| option| choice)?[.:,]?\s*(.*)$/i,
  ex: /^(?:giải thích|lời giải|hướng dẫn giải|explanation|rationale|feedback|solution)(?!\s+(?:for|of|is|to|in)\b)\s*[:.–-]?\s*(.*)$/i,
  key: /^(?:bảng\s+)?(?:đáp án|answer key|answers?|answers? and (?:solutions?|explanations?|rationales?)|solutions?|đáp án (?:và|kèm) (?:lời )?giải(?: thích)?|lời giải(?: chi tiết)?)\s*:?$/i,
  sol: /^.{0,70}\((?:solutions?|answers?|đáp án|lời giải)\)\s*$/i,
  right: /^(correct|incorrect|đúng|sai|not correct)\b\s*(?:because|vì|\.|,|:|–|-)/i,
  los: /^([A-Z][\w &-]{5,50}?)\s*:\s*(?:describe|explain|calculate|compare|contrast|identify|interpret|evaluate|define|demonstrate|analy[sz]e|discuss|distinguish|formulate|determine|estimate|construct|recommend|classify|summarize)\b/i,
  mod: /\(?\s*(?:study session \d+,?\s*)?module\s+\d+(?:\.\d+)?,\s*LOS\s+\d+\.[a-z]+\s*\)?/gi,
  vig: /^(?:.*\b)?(?:questions?|câu(?:\s+hỏi)?)\s+(\d{1,3})\s*(?:-|–|—|to|through|đến|tới)\s*(?:câu\s+)?(\d{1,3})\b/i,
  topic: /^(?:topic|chủ đề|môn(?:\s+học)?)\s*[:–-]\s*(.+)$/i,
  ses: /^(?:session|phiên|part|phần)\s+(?:[12]|I{1,2})\b.{0,30}$/i
};
const BUL = /^[•●▪◦‣∙]\s*/;
const glue = (a, b) => (!a ? b : a + (/\n$/.test(a) || (/[-‐]$/.test(a) && /^[a-z]/.test(b)) ? '' : ' ') + b);
// Nối các dòng thành đoạn: giữ gạch đầu dòng, đoạn mới và bảng số liệu
const sameCols = (a, b) => a?.cells?.length > 1 && b?.cells?.length === a.cells.length && a.p === b.p && b.y > a.y && b.y - a.y < a.h * 3.2 && a.cells.every((c, k) => !k || Math.abs(c.x0 - b.cells[k].x0) < a.h || Math.abs(c.x1 - b.cells[k].x1) < a.h || Math.abs(c.x0 + c.x1 - b.cells[k].x0 - b.cells[k].x1) < a.h * 2); // hai hàng liền nhau của một bảng
function tabPrep(ls, table) { // chuẩn hóa các hàng của bảng
  const same = sameCols;
  ls = ls.map(l => (l.cells?.length > 1 && /^(?:[•●▪◦‣∙–-]|\(?(?:\d{1,2}|[ivx]{1,4}|[a-z])[.)])$/i.test(l.cells[0].t.trim()) ? { ...l, cells: l.cells.slice(1) } : l)); // dấu đầu dòng không phải một cột của bảng
  // Hàng có hai cột đứng sát nhau bị dính làm một: tách theo vị trí cột của hàng bảng kề bên
  const near = (a, b) => a.p === b.p && Math.abs(a.y - b.y) < a.h * 3.2, split = (l, r) => {
    if (!l?.it || !r || r.cells?.length < 2 || !r.cells || l.cells?.length >= r.cells.length || !near(l, r) || Math.abs(l.x0 - r.x0) > l.h * 1.2) return null; const cut = [];
    for (let k = r.cells.length - 1; k > 0; k--) { const c = r.cells[k], j = l.it.findIndex((x, i) => i > 0 && i < (cut[0] ?? l.it.length) && (Math.abs(x.x0 - c.x0) < l.h * .5 || (Math.abs(x.x1 - c.x1) < l.h * .5 && x.t.length < 16))); if (j < 1) return null; cut.unshift(j); }
    const at = [0, ...cut, l.it.length], cells = at.slice(1).map((e, i) => { const g = l.it.slice(at[i], e); return { t: fixChars(g.map(x => x.t).join(' ')), x0: g[0].x0, x1: g.at(-1).x1 }; }); return cells.every(c => c.t) ? { ...l, cells } : null;
  };
  // Hàng tiêu đề canh giữa trên từng cột: mỗi cụm chữ thuộc cột gần nhất
  const headRow = (l, r, r2) => {
    if (!l?.it || l.it.length < 2 || !same(r, r2) || l.cells?.length >= r.cells.length || !near(l, r) || l.t.length > 90 || /[.:?,;!]$/.test(l.t)) return null; const mid = r.cells.map((c, k) => { const d = r2.cells[k]; return (Math.min(c.x0, d.x0) + Math.max(c.x1, d.x1)) / 2; }), g = mid.map(() => []); let last = 0;
    for (const x of l.it) { if (!x.t.trim()) continue; const m = (x.x0 + x.x1) / 2, k = mid.reduce((b, v, i) => (Math.abs(v - m) < Math.abs(mid[b] - m) ? i : b), 0); if (k < last) return null; last = k; g[k].push(x); }
    if (g.slice(1).some(a => !a.length)) return null; const cells = g.map((a, k) => (a.length ? { t: fixChars(a.map(x => x.t).join(' ')), x0: a[0].x0, x1: a.at(-1).x1 } : { t: '', x0: r.cells[k].x0, x1: r.cells[k].x1 }));
    for (let k = 1; k < cells.length; k++) if (cells[k].t && cells[k - 1].t && cells[k].x0 - cells[k - 1].x1 < l.h * .45) return null; return { ...l, cells, hd: true };
  };
  if (table) { for (let i = 1; i < ls.length; i++) ls[i] = split(ls[i], ls[i - 1]) || ls[i]; for (let i = ls.length - 2; i >= 0; i--) ls[i] = split(ls[i], ls[i + 1]) || ls[i]; for (let i = ls.length - 3; i >= 0; i--) if (!same(ls[i], ls[i + 1])) ls[i] = headRow(ls[i], ls[i + 1], ls[i + 2]) || ls[i]; }
  return ls;
}
function flow(ls, table) {
  const same = sameCols; ls = tabPrep(ls, table);
  let out = '', bx = null;
  ls.forEach((l, i) => {
    const p = ls[i - 1], t = unmark(l.t); if (!t) return;
    if (l.hd || same(p, l) || same(l, ls[i + 1])) { const row = table ? '|' + l.cells.map(c => c.t.replace(/\|/g, '/')).join('|') + '|' : l.cells.map(c => c.t).join('   '); out += (out && !/\n$/.test(out) ? '\n' : '') + row + '\n'; bx = null; return; }
    const nl = BUL.test(t) || (bx !== null && l.x0 !== undefined && l.x0 < bx + 2) || /^\((?:choice|option) [A-F]\)/i.test(t) || (p && p.p === l.p && l.y - p.y > l.h * 2.3 && /[.:?!)”"]$/.test(p.t));
    out = nl && out ? out.trimEnd() + '\n' + t : glue(out, t); if (BUL.test(t)) bx = l.x0 ?? null; else if (nl) bx = null;
  });
  return out.trim();
}
// File đã qua nhận dạng chữ hay sai ở đầu dòng: "1/ Q.", "8." thay cho "B.", phương án in lộn thứ tự
function tidyHeads(lines) {
  const sl = /^(\d{1,3})\s*[.)]?\s*\/\s*(?!\s*\d)/, many = lines.filter(l => sl.test(l.t)).length > 2, set = (l, t) => (t === l.t ? l : { ...l, t, cells: null });
  let out = lines.map(l => { let t = l.t.replace(/^[ΑΒСАВ](?=\s*[.)])/, c => ({ 'Α': 'A', 'А': 'A', 'Β': 'B', 'В': 'B', 'С': 'C' })[c]); if (many) t = t.replace(sl, '$1. '); if (/^\d{1,3}\. /.test(t)) t = t.replace(/^(\d{1,3}\. )(?:Q\s*[.:]\s*(?=\p{L})|Solution\s*:?\s*$)/u, '$1').trim(); return set(l, t.replace(/^Q\s*[.:]\s+(?=\p{Lu}\p{Ll}|A )/u, '')); });
  const L_ = (i, c) => out[i] && new RegExp(`^\\*?\\s*[([]?${c}\\s*[).\\]:]\\s*\\S`).test(out[i].t), stop = i => !out[i] || RE.q.test(out[i].t) || L_(i, 'A'), find = (i, c, n) => { for (let j = i + 1; j <= i + n; j++) { if (stop(j)) return -1; if (L_(j, c)) return j; } return -1; };
  for (let i = 0; i < out.length; i++) {
    if (!L_(i, 'A')) continue; let b = find(i, 'B', 9), c = find(i, 'C', 14);
    if (b < 0) { const e = c > 0 ? c : Math.min(out.length, i + 5); for (let j = i + 1; j < e; j++) { if (stop(j)) break; const m = out[j].t.match(/^(?:8|6|13|ß|b|3)\s*[.),]\s*(?=\S)/); if (m && (c > 0 || L_(j + 1, 'C'))) { out[j] = set(out[j], 'B. ' + out[j].t.slice(m[0].length)); b = j; break; } } }
    if (b > 0 && c < 0 && !/^D\b/.test(out[b + 1]?.t || '')) for (let j = b + 1; j < Math.min(out.length, b + 5); j++) { if (stop(j) || RE.bare.test(out[j].t)) break; const m = out[j].t.match(/^(?:(?:G|c|€|©|\(|O|0)\s*[.),]\s*|C\s+)(?=\S)/); if (m) { out[j] = set(out[j], 'C. ' + out[j].t.slice(m[0].length)); c = j; break; } }
    if (b > 0 && c > 0 && c < b) { let z = b + 1; while (z < out.length && z < b + 5 && !stop(z) && !RE.bare.test(out[z].t) && !RE.opt.test(out[z].t)) z++; out = [...out.slice(0, c), ...out.slice(b, z), ...out.slice(c, b), ...out.slice(z)]; }
  }
  for (const k of ['ocr', 'tabs']) if (lines[k] !== undefined) out[k] = lines[k]; return out;
}
function parseText(lines, level) {
  lines = tidyHeads(lines);
  const qs = [], keys = []; let q = null, mode = '', part = 1, last = 0, topic = null, vig = null, key = false, kc = null, kp = 1, nums = null, total = 0, inSol = false;
  const add = (o, k, t) => { o[k] = glue(o[k] || '', t); };
  // Kiểu đánh số của file: "Question 1 of 24", "Câu 1", "Q.1074" hoặc chỉ "1."
  const nOf = lines.filter(l => RE.of.test(l.t)).length, nQ = lines.filter(l => RE.q.test(l.t)).length, nBare = lines.filter((l, i) => RE.bare.test(l.t) && hasA(i)).length, byOf = nOf > 1 && nOf >= nQ * .5, named = nQ > 2 && nQ >= nBare * .8;
  function hasA(i) { for (let j = i; j < Math.min(lines.length, i + 40); j++) { const t = j === i ? lines[i].t.replace(/^\S+\s*/, '') : lines[j].t; if (/^\*?[([]?A\s*[).\]:]/.test(t) || (j > i && /^A \S/.test(t))) return true; if (j > i && (RE.bare.test(t) || RE.q.test(t) || RE.ex.test(t))) return false; } return false; }
  const start = (n, rest, l) => { if (n <= last && n <= 1) part++; last = n; const v = vig && n >= vig.a && n <= vig.b ? vig : null; if (!v) vig = null; q = { n, part, sl: [], options: [], ol: [], answer: null, el: [], topic, page: l.p, v, head: l, cut: mode === 'ex', sol: inSol, nq: !!l.unsure }; qs.push(q); mode = 'stem'; if (rest) q.sl.push({ ...l, t: rest, cells: null }); };
  const bareOpts = i => { // phương án kiểu "A lower." không có dấu chấm sau chữ cái. Có "A." thật ở dưới thì đây là hàng của bảng
    for (let j = i; j < Math.min(lines.length, i + 40) && !(j > i && (RE.q.test(lines[j].t) || (!named && RE.bare.test(lines[j].t)))); j++) if (/(?:^|\s)\*?[([]?A\s*[).\]:]\s*\S/.test(lines[j].t) && !/\be\.?g\.|\bU\.S/i.test(lines[j].t)) return false;
    let want = 'B'; for (let j = i + 1; j < Math.min(lines.length, i + 14) && want <= 'C'; j++) { const t = lines[j].t; if (RE.q.test(t) || RE.bare.test(t) || (want === 'B' && t.startsWith('A '))) return false; if (t.startsWith(want + ' ')) want = String.fromCharCode(want.charCodeAt(0) + 1); } return want > 'C';
  };
  const setAns = (i, how) => { if (q.answer === null) { q.answer = i; q.how = how; } };
  const option = (star, text, l) => { // tách "A. x  B. y  C. z" nằm trên một dòng
    let i = q.options.length, rest = text; const br = /^\*?\s*[([]/.test(l.t) ? '[([]' : ''; const put = (t, st) => { const tick = TICK.test(t), m = unmark(t).match(/^(.*?)\s*(?:\(\*\)|\[x\]|\*|\((?:correct|đúng|đáp án đúng)\))$/i), star1 = m && !(/\*$/.test(t) && !/\(\*\)$/.test(t) && /\*.*\*/.test(t) || /[=+(]/.test(m[1]) && /\s\*$/.test(t)); if (st || star1 || tick) setAns(q.options.length, 'tick'); q.options.push((star1 ? m[1] : unmark(t)).trim()); q.ol.push([l]); };
    let st = star; for (;;) { i++; const c = String.fromCharCode(65 + i), m = rest.match(new RegExp(`^(.*?)\\s+(\\*?)${br}${c}[).\\]:]\\s*(.*)$`)); if (!m || i > 5 || (!m[3] && !/[.;]$/.test(m[1]))) { put(rest, st); break; } put(m[1], st); st = m[2]; rest = m[3]; }
    mode = 'opt';
  };
  const own = (l, t) => ({ ...l, t, cells: null });
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], { t } = l; let m;
    if (RE.key.test(t) && qs.length && q.options.length > 1 && !(mode === 'opt' && lines[i + 1] && !RE.bare.test(lines[i + 1].t) && !RE.q.test(lines[i + 1].t) && !/\d/.test(lines[i + 1].t))) { key = true; kc = null; kp = 1; nums = null; continue; }
    if (key) {
      const ns = t.replace(/^(?:câu(?:\s+hỏi)?|question|q|stt|no\.?)\s*:?\s*/i, ''), ls = t.replace(/^(?:đáp án|answers?|ans|key)\s*:?\s*/i, '');
      if (/^\d{1,3}(?:[\s|,]+\d{1,3})+$/.test(ns)) { nums = ns.split(/[\s|,]+/).map(Number); continue; }
      if (nums && /^[A-F](?:[\s|,]+[A-F])*$/.test(ls)) { const l = ls.split(/[\s|,]+/); if (l.length === nums.length) { if (keys.length && nums[0] === 1) kp++; nums.forEach((n, j) => keys.push({ n, part: kp, a: l[j], ex: '' })); } nums = null; continue; }
      const pair = [...t.matchAll(/(?:câu\s*)?(\d{1,3})\s*[.):–-]?\s*[([]?([A-F])[)\]]?(?=$|[\s,;|.])/gi)];
      if (pair.length && t.replace(/(?:câu\s*)?\d{1,3}\s*[.):–-]?\s*[([]?[A-F][)\]]?(?=$|[\s,;|.])/gi, '').replace(/[\s,;|.]/g, '') === '') { for (const x of pair) { const n = +x[1]; if (n === 1 && keys.length) kp++; kc = { n, part: kp, a: x[2].toUpperCase(), ex: '' }; keys.push(kc); } continue; }
      m = t.match(RE.q) || t.match(RE.bare);
      if (m && (!kc || +m[1] === kc.n + 1 || +m[1] === 1 || RE.q.test(t))) { const n = +m[1]; if (n === 1 && keys.length) kp++; kc = { n, part: kp, a: null, ex: '' }; keys.push(kc); const r = m[2], a = r.match(RE.ans) || r.match(RE.is) || r.match(/^[([]?([A-F])[)\].:–-]\s*(.*)$/) || r.match(/^([A-F])$/); if (a) { kc.a = a[1].toUpperCase(); kc.ex = (a[2] || '').replace(/^(?:giải thích|explanation|rationale)\s*[:.]\s*/i, ''); } else kc.ex = r; continue; }
      if (kc) { m = t.match(RE.ans) || (!kc.a && t.match(RE.is)); if (m && !kc.a) { kc.a = m[1].toUpperCase(); if (m[2]) add(kc, 'ex', m[2]); } else { m = t.match(RE.ex); const x = m ? m[1] : t; if (x) add(kc, 'ex', x); } }
      continue;
    }
    const full = !q || q.options.length > 1;
    if (full && q && RE.sol.test(t)) { last = 0; mode = 'skip'; part++; inSol = true; continue; } // tiêu đề của phần lời giải
    if ((m = t.match(RE.topic)) && topicByName(level, m[1])) { topic = topicByName(level, m[1]); mode = 'skip'; continue; }
    if (full && /^\p{Lu}/u.test(t) && !/[.,;]$/.test(t) && topicByName(level, t) && (mode !== 'ex' && mode !== 'opt' || t.length >= topicOf(level, topicByName(level, t)).name.length * .7 && /[.?!:)\]]$|^\W*$/.test(lines[i - 1]?.t || ''))) { topic = topicByName(level, t); mode = 'skip'; continue; } // một chữ "portfolio" xuống hàng không phải tiêu đề môn
    if (full && q && (m = t.match(RE.los)) && (topicCell(level, m[1]))) { q.topic = topicCell(level, m[1]); mode = 'skip'; continue; } // dòng ghi môn và LOS dưới lời giải
    if (full && RE.ses.test(t)) { mode = 'skip'; continue; }
    if ((m = t.match(RE.vig)) && +m[2] > +m[1] && +m[2] - +m[1] < 13 && full) { vig = { a: +m[1], b: +m[2], text: '', id: 'g' + part + '-' + m[1] }; mode = 'vig'; const r = t.slice(m.index + m[0].length).replace(/^\s*[:.]\s*/, ''); if (/^\s*[:.]/.test(t.slice(m.index + m[0].length)) && r) vig.text = r; continue; }
    if ((m = t.match(RE.q)) && (!byOf || RE.of.test(t))) {
      const rest = m[2].replace(RE.qid, '').trim(), of = t.match(RE.of); if (of) total = Math.max(total, +of[2]);
      if (full || +m[1] !== q.n) { start(+m[1], rest, l); continue; }
      if (byOf || !rest) continue; // tiêu đề câu lặp lại khi sang trang
    }
    if (!named && (m = t.match(RE.bare)) && (q ? (full && (+m[1] === last + 1 || +m[1] === 1)) || (+m[1] > last && +m[1] < last + 5 && mode === 'opt' && hasA(i)) : +m[1] === 1 || (vig && +m[1] === vig.a)) && !/^\d/.test(m[2]) && (mode !== 'ex' || hasA(i))) { start(+m[1], m[2], l); continue; }
    if (inSol && !named && (m = t.match(RE.bare)) && +m[1] > last && +m[1] < last + 7 && m[2].length < 3 && /^[A-C]\s*[.)]\s*(?:in)?correct\b/i.test(lines[i + 1]?.t || '')) { start(+m[1], '', l); continue; } // lời giải thiếu vài số hoặc chỉ có phương án đúng
    if (inSol && q && (m = t.match(/^([A-C])\s*[.)]\s*((?:in)?correct\b.*)$/i)) && m[1].charCodeAt(0) - 65 > q.options.length) { while (q.options.length < m[1].charCodeAt(0) - 65) { q.options.push(''); q.ol.push([l]); } option('', m[2], l); continue; }
    if (mode === 'vig') { vig.text += (vig.text ? '\n' : '') + t; continue; }
    if (!q) continue;
    if ((m = t.match(RE.opt)) && mode !== 'ex' && m[2].toUpperCase().charCodeAt(0) - 65 === q.options.length && (m[2] === m[2].toUpperCase() || /^\*?\s*[([]?[a-f]\s*[).\]]/.test(t))) { option(m[1], m[3], l); continue; }
    if (l.ocr && m && mode !== 'ex' && m[2] <= 'C' && m[2].charCodeAt(0) - 65 === q.options.length + 1) { q.options.push(''); q.ol.push([l]); q.flag = L(`Ảnh scan mờ, không đọc được phương án ${letter(q.options.length - 1)}`, `The scan is unclear, option ${letter(q.options.length - 1)} could not be read`); option(m[1], m[3], l); continue; }
    if (mode !== 'ex' && q.options.length < 6 && t.match(/^[A-F] \S/) && t.charCodeAt(0) - 65 === q.options.length && (q.options.length ? q.loose : bareOpts(i))) { q.loose = true; option('', t.slice(2), l); continue; }
    if (q.options.length > 1 && ((m = t.match(RE.ans)) || (m = t.match(RE.is)))) { setAns(m[1].toUpperCase().charCodeAt(0) - 65, 'text'); mode = 'ex'; const r = (m[2] || '').replace(/^(?:giải thích|explanation|rationale)\s*[:.]\s*/i, ''); if (r) q.el.push(own(l, r)); continue; }
    if (q.options.length > 1 && (m = t.match(RE.ex))) { mode = 'ex'; if (m[1]) q.el.push(own(l, m[1])); continue; }
    if (mode === 'stem') q.sl.push(l); else if (mode === 'ex') q.el.push(l);
    else if (mode === 'opt') { if (TICK.test(t)) setAns(q.options.length - 1, 'tick'); const x = unmark(t); q.options[q.options.length - 1] = x ? glue(q.options.at(-1), x) : q.options.at(-1); q.ol.at(-1).push(l); }
  }
  // Danh sách "1. … 2. …" nằm trong lời giải không phải câu hỏi
  for (let i = 1; i < qs.length; i++) if (qs[i].cut && qs[i].options.length < 2 && level !== 'cfa3') { qs[i - 1].el.push(own(qs[i].head, qs[i].head.t), ...qs[i].sl.slice(1)); qs.splice(i--, 1); }
  // Phương án in bằng dấu chấm đầu dòng thay cho A, B, C
  if (qs.filter(x => x.options.length > 2).length > qs.length * .5) for (const x of qs) {
    if (x.options.length || x.sl.length < 4) continue; const at = x.sl.map((l, i) => (BUL.test(l.t) ? i : -1)).filter(i => i > 0); if (at.length !== 3 || !/[:?.]$/.test(x.sl[at[0] - 1].t)) continue;
    at.forEach((a, k) => { const g = x.sl.slice(a, at[k + 1]); x.options.push(g.map(l => l.t.replace(BUL, '')).join(' ').trim()); x.ol.push(g); }); x.sl = x.sl.slice(0, at[0]);
  }
  for (const x of qs) { x.stem = flow(x.sl, true); x.ex = flow(x.el, false).replace(RE.mod, ' ').replace(/[ \t]+\n/g, '\n').trim(); }
  return { ...solutions(qs, keys), total };
}
// Phần lời giải kiểu "A. Correct because… B. Incorrect because…" được chuyển thành đáp án của câu cùng số
function solutions(qs, keys) {
  const isSol = q => q.sol && !q.stem || q.options.filter(o => RE.right.test(o)).length > 1 || (many && !q.stem), many = qs.filter(q => q.options.filter(o => RE.right.test(o)).length > 1).length > qs.length * .6, sol = qs.filter(isSol); if (!sol.length) return { qs, keys };
  const rest = qs.filter(q => !isSol(q) && !(q.stem === '' && !q.options.length)), pq = [...new Set(rest.map(q => q.part))], ps = [...new Set(sol.map(q => q.part))];
  rest.forEach(q => { q.part = pq.indexOf(q.part) + 1; });
  for (const s of sol) keys.push({ n: s.n, part: pq.length > 1 ? Math.min(pq.length, ps.indexOf(s.part) + 1) : 1, a: s.options.filter(o => /^(?:correct|đúng)/i.test(o)).length === 1 ? letter(s.options.findIndex(o => /^(?:correct|đúng)/i.test(o))) : null, ex: s.ex, why: s.options.some(Boolean) ? s.options : null, topic: s.topic, how: 'text' });
  return { qs: rest, keys };
}
const keyTarget = (qs, keys, k) => qs.find(q => q.n === k.n && q.part === k.part) || (keys.every(x => x.part === 1) && qs.filter(q => q.n === k.n).length === 1 && qs.find(q => q.n === k.n)) || null;
const keyIndex = (k, q) => (k.a ? k.a.charCodeAt(0) - 65 : k.raw ? q.options.findIndex(o => o && o.trim() === k.raw) : -1);
function mergeKeys(qs, keys) { for (const k of keys) { const q = keyTarget(qs, keys, k); if (!q) continue; const i = keyIndex(k, q); if (i >= 0) { q.answer = i; q.how = k.how || 'key'; } if (k.why && !q.why && !q.ex) q.why = k.why; else if (k.ex && !q.ex) q.ex = k.ex; if (k.topic && !q.topic) q.topic = k.topic; } }

/* ---------- 3. Đáp án đánh dấu bằng màu, dấu tích, chữ đậm; hình trong câu hỏi ---------- */
const soleHit = (a, min) => { const i = a.indexOf(Math.max(...a)); return a[i] >= min && a.every((x, j) => j === i || x < a[i] * .3) ? i : -1; };
async function pdfMarks(pdf, qs, st) {
  const need = qs.filter(q => q.answer === null && q.options.length > 1 && q.ol[0]?.[0]?.y !== undefined), byPage = new Map();
  for (const q of need) { q.sg = q.options.map(() => ({ g: 0, r: 0, y: 0, b: 0, n: 0 })); q.ol.forEach((ls, j) => { for (const l of ls) { if (!byPage.has(l.p)) byPage.set(l.p, []); byPage.get(l.p).push([q.sg[j], l, l === ls[0]]); } }); }
  const S_ = 1.5; let done = 0, clue = false;
  const E = [...byPage], step = Math.max(1, Math.ceil(E.length / 14)), order = E.map((_, i) => i).sort((a, b) => a % step - b % step || a - b), probe = Math.ceil(E.length / step); // xem trước các trang rải đều cả file
  for (const [p, rows] of order.map(i => E[i])) {
    st?.(L(`Đang tìm đáp án, trang ${++done}/${byPage.size}…`, `Finding answers, page ${done}/${byPage.size}…`));
    const pg = await pdf.getPage(p), v = pg.getViewport({ scale: S_ }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const x = c.getContext('2d', { willReadFrequently: true });
    try { await pg.render({ canvasContext: x, viewport: v, intent: 'print' }).promise; } catch (e) { console.warn(e); continue; }
    const bold = f => { try { const o = pg.commonObjs.has(f) && pg.commonObjs.get(f); return !!o && (o.bold || o.black || /bold|black|heavy|demi/i.test(o.name || '')); } catch (e) { return false; } };
    for (const [s, l, first] of rows) {
      const y0 = Math.max(0, Math.floor((l.y - l.h * .95) * S_)), hh = Math.min(c.height - y0, Math.ceil(l.h * 1.3 * S_)); if (hh < 1) continue; const d = x.getImageData(0, y0, c.width, hh).data;
      for (let k = 0; k < d.length; k += 4) { const r = d[k], g = d[k + 1], b = d[k + 2]; if (g > r + 12 && g > b + 8) s.g++; else if (r > g + 70 && r > b + 50) s.r++; else if (r > 200 && g > 180 && b < 170 && r - b > 60) s.y++; }
      l.fs?.forEach(([f, n], k) => { const w = first && !k ? Math.max(0, n - 2) : n; s.n += w; if (w && bold(f)) s.b += w; });
    }
    pg.cleanup(); if (rows.some(([s]) => s.g >= 25 || s.r >= 25 || s.y >= 60 || (s.n && s.b / s.n > .6))) clue = true; if (done >= probe && !clue) break; // không trang nào có dấu thì file chỉ có đề
  }
  const vote = { green: [], bold: [], yellow: [], red: [] };
  for (const q of need) {
    const a = k => q.sg.map(s => s[k]), bf = q.sg.map(s => (s.n ? s.b / s.n : 0)), hit = (k, i) => { if (i >= 0) vote[k].push([q, i]); }, reds = a('r').map(x => x >= 25);
    const g = soleHit(a('g'), 25), one = reds.filter(x => !x).length === 1 && reds.length > 2 ? reds.indexOf(false) : -1; hit('green', g >= 0 ? g : one);
    hit('bold', bf.filter(x => x > .6).length === 1 ? bf.findIndex(x => x > .6) : -1); hit('yellow', soleHit(a('y'), 60)); hit('red', soleHit(a('r'), 25)); delete q.sg;
  }
  // Màu xanh đủ tin cậy ở từng câu. Các dấu hiệu khác chỉ dùng khi lặp lại ở phần lớn số câu.
  for (const k of ['green', 'bold', 'yellow', 'red']) if (k === 'green' || vote[k].length >= Math.max(2, need.length * .5)) for (const [q, i] of vote[k]) if (q.answer === null) { q.answer = i; q.how = k; }
  for (const q of need) if (q.answer === null && q.ex) { // lời giải chỉ ra đáp án
    const m = q.ex.match(/\bcorrect (?:answer|choice|option) is (?:choice |option )?\(?([A-F])\b/i) || q.ex.match(/\b(?:choice|option) ([A-F]) is correct/i), no = new Set([...q.ex.matchAll(/\((?:choice|option)s? ([A-F])\)/gi)].map(x => x[1].toUpperCase())), left = q.options.map((_, i) => letter(i)).filter(c => !no.has(c));
    if (m) { q.answer = m[1].toUpperCase().charCodeAt(0) - 65; q.how = 'text'; } else if (no.size && left.length === 1) { q.answer = left[0].charCodeAt(0) - 65; q.how = 'infer'; q.flag = L(`Đáp án ${left[0]} suy ra từ lời giải, nên kiểm tra lại`, `Answer ${left[0]} was inferred from the solution, please check`); }
  }
}
// Ảnh nằm giữa đề bài và phương án A được cắt kèm câu hỏi
const stemBox = q => { const a = q.head, o = q.ol?.[0]?.[0], end = o && o.p === a.p ? o.y - o.h : a.H - 30; return { p: a.p, y0: a.y - a.h, y1: end }; };
async function pdfFigures(pdf, qs) {
  const O = (await pdfLib).OPS, U = (await pdfLib).Util, pages = new Map(), count = {}, want = new Set(qs.filter(q => q.head?.y !== undefined).map(q => q.head.p));
  for (const p of want) {
    const pg = await pdf.getPage(p), v = pg.getViewport({ scale: 1 }), ops = await pg.getOperatorList(), out = []; let m = v.transform; const stack = [];
    ops.fnArray.forEach((f, i) => {
      const a = ops.argsArray[i];
      if (f === O.save) stack.push(m); else if (f === O.restore) m = stack.pop() || m; else if (f === O.transform) m = U.transform(m, a);
      else if (f === O.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = U.transform(m, a[0]); } else if (f === O.paintFormXObjectEnd) m = stack.pop() || m;
      else if (f === O.paintImageXObject || f === O.paintInlineImageXObject) { const xs = [m[4], m[4] + m[0] + m[2]], ys = [m[5], m[5] + m[1] + m[3]], b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; if (b.x1 - b.x0 > 60 && b.y1 - b.y0 > 35 && (b.y1 - b.y0) * (b.x1 - b.x0) < v.width * v.height * .7) { b.k = [b.x0, b.y0, b.x1, b.y1].map(z => Math.round(z / 4)).join(); count[b.k] = (count[b.k] || 0) + 1; out.push(b); } }
    });
    pages.set(p, out); pg.cleanup();
  }
  for (const q of qs) { if (q.head?.y === undefined) continue; const b = stemBox(q), l = (pages.get(b.p) || []).filter(i => count[i.k] < 3 && (i.y0 + i.y1) / 2 > b.y0 && (i.y0 + i.y1) / 2 < b.y1); if (l.length) q.img = await cropPdf(pdf, { p: b.p, y0: Math.min(...l.map(i => i.y0)) - 4, y1: Math.max(...l.map(i => i.y1)) + 4, x0: Math.min(...l.map(i => i.x0)) - 4, x1: Math.max(...l.map(i => i.x1)) + 4 }); }
}
// Bảng trong đề scan dễ đọc sai, nên giữ nguyên hình của bảng
async function scanTables(pdf, qs, tabs) {
  const row = l => (l.cells?.length > 1 && !/^(?:[•●▪◦‣∙–-]|\(?(?:\d{1,2}|[ivx]{1,4}|[a-z])[.)])$/i.test(l.cells[0].t.trim())) || /(?:^|\s)[I[\]]\s+\S.*\s[I[\]](?:\s|$)|^[[\]I]$/.test(l.t);
  for (const q of qs) {
    if (q.head?.y === undefined) continue; const b = stemBox(q), T = tabs.filter(t => t.p === b.p && (t.y0 + t.y1) / 2 > b.y0 && (t.y0 + t.y1) / 2 < b.y1);
    if (T.length) {
      const y0 = Math.min(...T.map(t => t.y0)), y1 = Math.max(...T.map(t => t.y1)); q.img = await cropPdf(pdf, { p: b.p, y0: y0 - 1, y1: y1 + 1.5, x0: Math.min(...T.map(t => t.x0)) - 5, x1: Math.max(...T.map(t => t.x1)) + 5 });
      q.stem = flow(q.sl.filter(l => l.p !== b.p || l.y - l.h / 2 < y0 || l.y - l.h / 2 > y1), true) || q.stem;
    } else if (q.sl.filter(row).length > 1) { q.img = await cropPdf(pdf, b); q.flag = [q.flag, L('Có bảng số liệu trong bản scan, hãy đối chiếu với hình', 'This scan has a table, please compare with the figure')].filter(Boolean).join('. '); } // bảng không kẻ khung: giữ chữ và kèm hình cả đề bài
  }
}// Bảng có tiêu đề nhiều tầng hoặc ô trống dễ tách sai: thay bằng hình cắt từ chính PDF
async function oddTables(pdf, qs) {
  for (const q of qs) {
    if (q.img || !q.sl.length || q.sl[0].y === undefined) continue; const ls = tabPrep(q.sl, true), R = ls.map((l, i) => l.hd || sameCols(ls[i - 1], l) || sameCols(l, ls[i + 1])); if (!R.includes(true)) continue; const p = ls[R.indexOf(true)].p;
    const loose = l => l && l.p === p && l.it && l.t.length < 90 && !/[.:?;!]$/.test(l.t) && l.it.filter(x => x.t.trim()).some((x, i, a) => i && x.x0 - a[i - 1].x1 > l.h * .45), near = (a, b) => Math.abs(a.y - b.y) < a.h * 3.2; let odd = false, a = R.indexOf(true), b = R.lastIndexOf(true);
    while (a > 0 && loose(ls[a - 1]) && near(ls[a - 1], ls[a])) { a--; odd = true; } while (b < ls.length - 1 && loose(ls[b + 1]) && near(ls[b + 1], ls[b])) { b++; odd = true; } for (let i = a; i <= b; i++) if (!R[i] && loose(ls[i])) odd = true;
    if (!odd || ls[b].p !== p || b === ls.length - 1 && a === 0) continue; const top = a && ls[a - 1].p === p && ls[a - 1].t.length < 40 && !/[.:?]$/.test(ls[a - 1].t) ? --a : a;
    q.img = await cropPdf(pdf, { p, y0: ls[top].y - ls[top].h * 1.4, y1: ls[b].y + ls[b].h * .7, x0: Math.min(...ls.slice(top, b + 1).map(l => l.x0)) - 12, x1: Math.max(...ls.slice(top, b + 1).map(l => l.x1)) + 12 }); q.stem = flow([...q.sl.slice(0, a), ...q.sl.slice(b + 1)], true) || q.stem;
  }
}
async function cropPdf(pdf, b) {
  const pg = await pdf.getPage(b.p), v1 = pg.getViewport({ scale: 1 }), x0 = Math.max(0, b.x0 ?? 30), x1 = Math.min(v1.width, b.x1 ?? v1.width - 30), k = Math.min(2, 1000 / (x1 - x0)), v = pg.getViewport({ scale: k, offsetX: -x0 * k, offsetY: -Math.max(0, b.y0) * k }), c = document.createElement('canvas');
  c.width = Math.round((x1 - x0) * k); c.height = Math.max(20, Math.round((b.y1 - Math.max(0, b.y0)) * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: x, viewport: v, intent: 'print' }).promise; return c.toDataURL('image/jpeg', .86);
}
async function readPdf(f, level, st) {
  const pdf = await openPdf(await f.arrayBuffer());
  try {
    const lines = await pdfLines(pdf, (p, n) => st(L(`Đang đọc trang ${p}/${n}…`, `Reading page ${p}/${n}…`)), st);
    if (lines.reduce((s, l) => s + l.t.length, 0) < pdf.numPages * 25) throw Error(L('Không nhận ra chữ trong file này. Ảnh scan có thể quá mờ. Hãy scan lại rõ hơn hoặc dùng file Excel mẫu.', 'No text could be recognised. The scan may be too faint. Scan it again or use the Excel template.'));
    const r = parseText(lines, level), keyed = new Set(r.keys.map(k => keyTarget(r.qs, r.keys, k)));
    await pdfMarks(pdf, r.qs.filter(q => !keyed.has(q)), st); lines.ocr ? await scanTables(pdf, r.qs, lines.tabs) : (await pdfFigures(pdf, r.qs), await oddTables(pdf, r.qs));
    for (const q of r.qs) { if (q.options.length > 2 && !q.flag && !/[.?:!)]$/.test(q.stem) && /\w\?\s+\S/.test(q.options[0])) q.flag = L('Trong PDF, phương án A bị in lẫn chữ của đề bài', 'In the PDF, option A is mixed with the question text'); q.stem = fixLig(q.stem); q.ex = fixLig(q.ex); q.options = q.options.map(fixLig); } for (const k of r.keys) { k.ex = fixLig(k.ex); if (k.why) k.why = k.why.map(fixLig); }
    return { ...r, qs: foldRepeats(r.qs), pdf: true, ocr: lines.ocr, lines };
  } finally { pdf.destroy(); }
}

/* ---------- 4. Ghép file câu hỏi với file đáp án ---------- */
const RX_ANS = /(?:^|[\s_\-–(.])(?:answers?(?: key)?|solutions?|ans|key|đáp[ _]?án|dap[ _]?an|lời[ _]?giải|loi[ _]?giai|giải[ _]?thích)(?:[\s_\-–).]|$)/i, RX_QUE = /(?:^|[\s_\-–(.])(?:questions?|câu[ _]?hỏi|cau[ _]?hoi|đề[ _]?bài)(?:[\s_\-–).]|$)/i;
const roleOf = n => (RX_ANS.test(n.normalize('NFC').replace(/\.[^.]+$/, '')) ? 'a' : 'q');
const bareName = n => n.normalize('NFC').replace(/\.[^.]+$/, '').replace(RX_ANS, ' ').replace(RX_QUE, ' ').replace(/[-_ ]*\d{3,5}-taptin\d*/i, ' ').replace(/\(\s*\)|_+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–]+|[\s\-–]+$/g, '').trim();
const bagOf = s => new Set(plain(String(s)).replace(/[^\p{L}\d]+/gu, ' ').split(' ').filter(x => x.length > 1).slice(0, 60));
const alike = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.max(a.size, b.size); };
function applyAnswers(r, a) { // trả về số câu nhận được đáp án hoặc lời giải
  const has = a.qs.filter(x => x.answer !== null || x.ex || x.why), keys = [...a.keys]; let n = 0;
  if (!has.length && !keys.length && a.lines) keys.push(...parseText([...textLines('1. x\nA. x\nB. x\nANSWER KEY'), ...a.lines], 'cfa1').keys);
  mergeKeys(a.qs, a.keys); const W = r.qs.map(q => bagOf(q.stem + ' ' + q.options.join(' '))), used = new Set();
  for (const x of a.qs) {
    if (x.answer === null && !x.ex && !x.why) continue; const w = bagOf(x.stem + ' ' + x.options.join(' ')); let i = r.qs.findIndex((q, j) => q.n === x.n && !used.has(j) && alike(W[j], w) > .6);
    if (i < 0) { const s = W.map((y, j) => (used.has(j) ? 0 : alike(y, w))), m = Math.max(...s); i = m > .75 ? s.indexOf(m) : -1; } if (i < 0) continue;
    used.add(i); n++; const q = r.qs[i], same = x.answer === null ? -1 : q.options.findIndex(o => plain(o).replace(/\W/g, '') === plain(x.options[x.answer] || '').replace(/\W/g, '')); // phương án có thể bị đảo thứ tự
    if (x.answer !== null) { q.answer = same >= 0 ? same : x.answer; q.how = 'file'; } if (!q.ex && !q.why) { q.ex = x.ex; if (x.why) q.why = x.why; } if (!q.topic || q.guess) q.topic = x.topic || q.topic; if (x.flag && !q.flag) q.flag = x.flag;
  }
  if (!used.size) { // file đáp án chỉ có số câu: ghép theo số, rồi đối chiếu lời giải với nội dung câu
    mergeKeys(r.qs, keys); const Q = r.qs.map(q => bagOf(q.stem + ' ' + q.options.join(' '))), df = new Map(); for (const s of Q) for (const x of s) df.set(x, (df.get(x) || 0) + 1);
    const fit = (s, w) => { let a = 0, b = 0; for (const x of s) { const v = 1 / df.get(x); b += v; if (w.has(x)) a += v; } return b ? a / b : 0; };
    // Hai câu cùng chủ đề dùng chung nhiều từ, nên một câu lẻ giống câu khác chưa phải là lệch.
    // Chỉ báo khi nhiều câu gần nhau lệch cùng một khoảng, hoặc lời giải không liên quan gì tới câu của nó.
    const M = keys.map(k => {
      const q = keyTarget(r.qs, keys, k); if (!q) return null; n++; const tx = [k.ex, ...(k.why || [])].filter(Boolean).join(' '), at = r.qs.indexOf(q); if (tx.length <= 120) return { q, at };
      const w = new Set(plain(tx).replace(/[^\p{L}\d]+/gu, ' ').split(' ')), s = Q.map(y => fit(y, w)), own = s[at], m = Math.max(...s), to = s.indexOf(m); return { q, at, s, to, off: m - own > .22, lost: own < .05 && m - own > .5 };
    }).filter(Boolean);
    for (const x of M) {
      const note = [], c = {}; if (x.s) for (const y of M) if (y.off && Math.abs(y.at - x.at) < 6) c[y.to - y.at] = (c[y.to - y.at] || 0) + 1;
      const run = Object.keys(c).map(Number).find(d => c[d] > 2 && (x.s?.[x.at + d] ?? 0) > x.s[x.at]); if (run) x.to = x.at + run;
      if (run || x.lost) note.push(L(`Lời giải có vẻ thuộc câu ${r.qs[x.to].n}, hãy đối chiếu`, `The solution looks like question ${r.qs[x.to].n}, please compare`));
      if (x.q.nq) note.push(L('Số câu đọc từ ảnh scan chưa chắc, hãy đối chiếu đáp án', 'The question number was hard to read in the scan, please check the answer')); if (note.length) x.q.flag = [x.q.flag, ...note].filter(Boolean).join('. ');
    }
  }  return n;
}
// File gộp in câu hỏi trước, rồi in lại chính các câu đó kèm đáp án: gộp về một câu
function foldRepeats(qs) {
  const first = new Map(), out = [];
  for (const q of qs) {
    const f = first.get(q.n), same = f && f.part !== q.part && f.options.length === q.options.length && alike(bagOf(f.stem + ' ' + f.options.join(' ')), bagOf(q.stem + ' ' + q.options.join(' '))) > .75;
    if (!same) { if (!f) first.set(q.n, q); out.push(q); continue; }
    if (f.answer === null && q.answer !== null) { f.answer = q.answer; f.how = q.how; } if (!f.ex) f.ex = q.ex; if (!f.img) f.img = q.img; if (!f.flag) f.flag = q.flag;
  }
  if (out.length < qs.length) { const ps = [...new Set(out.map(q => q.part))]; out.forEach(q => { q.part = ps.indexOf(q.part) + 1; }); }
  return out;
}
async function readGroup(files, ans, level, st) {
  const r = files.length === 2 ? await readTwo(files, level, st) : await readAny(files[0], level, st); mergeKeys(r.qs, r.keys || []); r.only = !r.qs.length && !!r.keys?.length; r.keys = [];
  if (r.pdf && r.lines?.length) { const i = r.qs.findLastIndex(q => q.answer !== null), k = r.qs.length - 1 - i; if (i > 3 && k > 1 && r.qs.slice(0, i + 1).filter(q => q.answer !== null).length > (i + 1) * .85) r.short = { p: r.lines.at(-1).p, a: r.qs[i + 1].n, b: r.qs.at(-1).n }; } // lời giải dừng giữa chừng
  if (ans?.length) { const l = []; for (const [i, f] of ans.entries()) { const x = await readAny(f, level, st); if (ans.length === 2 && files.length === 2) [...x.qs, ...x.keys].forEach(k => { k.part = i + 1; }); l.push(x); } let n = 0; for (const x of l) { if (!r.qs.length) r.qs = x.qs; n += applyAnswers(r, x); } r.fromAns = n; }
  return r;
}
