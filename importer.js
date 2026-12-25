'use strict';
/* ================= ĐỌC CHỮ TỪ PDF ================= */
// Trả về các dòng [{t: chữ, p: trang}], đã bỏ đầu trang, chân trang và số trang
async function pdfLines(pdf, onPage) {
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    onPage?.(p, pdf.numPages);
    const items = (await (await pdf.getPage(p)).getTextContent()).items, lines = []; let cur = '', y = null, x = 0, h = 10;
    const push = () => { const t = cur.replace(/\s+/g, ' ').trim().normalize('NFC'); if (t) lines.push(t); cur = ''; y = null; };
    for (const i of items) {
      if (i.str === undefined) continue;
      const [, , , sz, ix, iy] = i.transform;
      if (i.str.trim()) { if (y !== null && (Math.abs(iy - y) > Math.max(h, 6) * .6 || ix < x - Math.max(h, 6) * 3)) push(); if (y !== null && ix - x > h * .18 && !/\s$/.test(cur)) cur += ' '; if (y === null) y = iy; h = Math.abs(sz) || h; cur += i.str; x = ix + i.width; }
      else if (y !== null) cur += ' ';
      if (i.hasEOL) push();
    }
    push(); pages.push(lines);
  }
  const norm = t => t.replace(/\d+/g, '#').toLowerCase(), seen = {}, isQ = t => RE.q.test(t) || RE.opt.test(t) || RE.bare.test(t);
  const edge = l => [...new Set([0, 1, l.length - 2, l.length - 1])].filter(i => i >= 0 && i < l.length);
  for (const l of pages) for (const k of new Set(edge(l).map(i => norm(l[i])))) seen[k] = (seen[k] || 0) + 1;
  return pages.flatMap((l, p) => l.filter((t, i) => !(edge(l).includes(i) && !isQ(t) && ((pages.length > 2 && seen[norm(t)] > pages.length * .5) || /^(?:page|trang)?\s*\d{1,4}(?:\s*(?:\/|of|trên)\s*\d{1,4})?$/i.test(t)))).map(t => ({ t, p: p + 1 })));
}

/* ================= TÁCH CÂU HỎI ================= */
const RE = {
  q: /^(?:câu(?:\s+hỏi)?|question|q)\s*\.?\s*(\d{1,3})(?:\s*(?:of|\/|trên)\s*\d{1,3})?\s*(?:[:.)–-]\s*|\s+|$)(.*)$/i,
  bare: /^(\d{1,3})\s*[.)]\s*(.*)$/,
  opt: /^(\*?)\s*[([]?([A-Fa-f])\s*[).\]:]\s*(.*)$/,
  ans: /^(?:đáp án(?:\s+đúng)?|answer|ans|correct\s+(?:answer|option)|the correct answer|key)(?:\s+is|\s+là)?\s*[:.–-]?\s*[([]?([A-F])(?![\p{L}\d])[)\].:,–-]*\s*(.*)$/iu,
  is: /^([A-F])\s+(?:is correct|là đáp án đúng|đúng vì)\b[.:,]?\s*(.*)$/,
  ex: /^(?:giải thích|lời giải|hướng dẫn giải|explanation|rationale|feedback|solution)\s*[:.–-]?\s*(.*)$/i,
  key: /^(?:bảng\s+)?(?:đáp án|answer key|answers?|answers? and (?:solutions?|explanations?|rationales?)|solutions?|đáp án (?:và|kèm) (?:lời )?giải(?: thích)?|lời giải(?: chi tiết)?)\s*:?$/i,
  vig: /^(?:.*\b)?(?:questions?|câu(?:\s+hỏi)?)\s+(\d{1,3})\s*(?:-|–|—|to|through|đến|tới)\s*(?:câu\s+)?(\d{1,3})\b/i,
  topic: /^(?:topic|chủ đề|môn(?:\s+học)?)\s*[:–-]\s*(.+)$/i,
  ses: /^(?:session|phiên|part|phần)\s+(?:[12]|I{1,2})\b.{0,30}$/i
};
const KW = {
  cfa1: { ethics: 'standard code of ethics professional conduct member candidate gips misconduct fiduciary suitability analyst employee employer client disclosed disclose disclosure violation violated violate violating confidential resign referred compliance', quant: 'hypothesis regression probability distribution standard error sample present value confidence interval variance null time-weighted', econ: 'gdp inflation monetary fiscal currency exchange elasticity oligopoly central bank tariff', fsa: 'ifrs gaap inventory lifo fifo depreciation goodwill lease eps receivable cash flow statement deferred tax balance sheet', corp: 'wacc npv irr capital structure governance working capital stakeholder board dividend policy', equity: 'p/e dividend discount gordon index market efficiency preferred share equity stock justified', fixed: 'bond coupon yield duration convexity spread maturity credit par callable', deriv: 'option forward futures swap put call strike exercise underlying clearinghouse', alts: 'hedge fund private equity real estate commodity infrastructure high-water incentive fee digital', pm: 'portfolio beta capm efficient frontier sharpe systematic risk tolerance ips sml cml' },
  cfa3: { ethics: 'standard code ethics professional conduct member candidate fiduciary violation disclosure', asset: 'allocation liability-relative goals-based rebalancing strategic tactical liabilities surplus corridor', pm: 'mandate benchmark tracking immunization overlay liquidity active passive', perf: 'attribution appraisal gips composite benchmark selection manager', deriv: 'option futures swap forward hedge collar straddle delta currency volatility', path: 'infrastructure wealth estate trust bequest inheritance buyout venture succession' },
  aa: { framework: 'independence threat ethics engagement letter governance corporate regulation isqm assurance', risk: 'materiality inherent detection planning analytical audit risk understanding', control: 'control deficiency segregation authorisation walkthrough internal', evidence: 'assertion sample confirmation inventory count receivable substantive existence procedure', report: 'opinion qualified adverse disclaimer subsequent going concern emphasis key audit report representation' }
};
KW.cfa2 = KW.cfa1;
const words = s => ' ' + s.toLowerCase().replace(/[^\p{L}\d/-]+/gu, ' ') + ' ';
const topicByName = (level, s) => { const k = s.trim().toLowerCase().replace(/[.:]$/, ''); return k && topics(level).find(t => t.id === k || t.name.toLowerCase() === k || t.old?.[0].toLowerCase() === k || t.short?.toLowerCase() === k || (k.length > 5 && t.name.toLowerCase().startsWith(k)))?.id; };
// Dấu $ là tiền tệ trừ khi bên trong rõ ràng là công thức
const money = s => String(s ?? '').replace(/\\\$/g, '$').replace(/\$([^$\n]+)\$|\$/g, (m, x) => (x && /[\\^_{}]|^[A-Za-z]$|=/.test(x) && !/^\s*\d[\d,.]*\s+[a-z]/i.test(x) && !(/^\s*\d/.test(x) && /(?:^|[^\\a-z])[a-z]{3,}/i.test(x)) ? m : m.replace(/\$/g, '\\$')));

function parseText(lines, level) {
  const qs = [], keys = []; let q = null, mode = '', part = 1, last = 0, topic = null, vig = null, key = false, kc = null, kp = 1, nums = null;
  const add = (o, k, t) => { o[k] = o[k] ? o[k] + (/[-‐]$/.test(o[k]) && /^[a-z]/.test(t) ? '' : ' ') + t : t; };
  const start = (n, rest, p) => { if (n <= last && n <= 1) part++; last = n; const v = vig && n >= vig.a && n <= vig.b ? vig : null; if (!v) vig = null; q = { n, part, stem: '', options: [], answer: null, ex: '', topic, page: p, v }; qs.push(q); mode = 'stem'; if (rest) q.stem = rest; };
  const bareOpts = i => { // phương án kiểu "A lower." không có dấu chấm sau chữ cái
    let want = 'B'; for (let j = i + 1; j < Math.min(lines.length, i + 14) && want <= 'C'; j++) { const t = lines[j].t; if (RE.q.test(t) || RE.bare.test(t) || (want === 'B' && t.startsWith('A '))) return false; if (t.startsWith(want + ' ')) want = String.fromCharCode(want.charCodeAt(0) + 1); } return want > 'C';
  };
  const option = (star, text) => { // tách "A. x  B. y  C. z" nằm trên một dòng
    let i = q.options.length, rest = text; const put = (t, st) => { const m = t.match(/^(.*?)\s*(?:\(\*\)|\[x\]|\*)$/i); if (st || m) q.answer = q.options.length; q.options.push((m ? m[1] : t).trim()); };
    let st = star; for (;;) { i++; const c = String.fromCharCode(65 + i), m = rest.match(new RegExp(`^(.*?)\\s+(\\*?)[([]?${c}[).\\]:]\\s*(.*)$`)); if (!m || i > 5) { put(rest, st); break; } put(m[1], st); st = m[2]; rest = m[3]; }
    mode = 'opt';
  };
  for (let i = 0; i < lines.length; i++) {
    const { t, p } = lines[i]; let m;
    if (RE.key.test(t) && qs.length && (q.options.length > 1)) { key = true; kc = null; kp = 1; nums = null; continue; }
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
    if ((m = t.match(RE.topic)) && topicByName(level, m[1])) { topic = topicByName(level, m[1]); mode = 'skip'; continue; }
    if (topicByName(level, t) && (!q || q.options.length > 1)) { topic = topicByName(level, t); mode = 'skip'; continue; }
    if (RE.ses.test(t) && (!q || q.options.length > 1)) { mode = 'skip'; continue; }
    if ((m = t.match(RE.vig)) && +m[2] > +m[1] && +m[2] - +m[1] < 13 && (!q || q.options.length > 1)) { vig = { a: +m[1], b: +m[2], text: '', id: 'g' + part + '-' + m[1] }; mode = 'vig'; const r = t.slice(m.index + m[0].length).replace(/^\s*[:.]\s*/, ''); if (/^\s*[:.]/.test(t.slice(m.index + m[0].length)) && r) vig.text = r; continue; }
    if ((m = t.match(RE.q)) && (!q || q.options.length > 1 || +m[1] !== q.n)) { start(+m[1], m[2], p); continue; }
    if ((m = t.match(RE.bare)) && (q ? q.options.length > 1 && (+m[1] === last + 1 || +m[1] === 1) : +m[1] === 1 || (vig && +m[1] === vig.a)) && !/^\d/.test(m[2])) { start(+m[1], m[2], p); continue; }
    if (mode === 'vig') { vig.text += (vig.text ? '\n' : '') + t; continue; }
    if (!q) continue;
    if ((m = t.match(RE.opt)) && mode !== 'ex' && m[2].toUpperCase().charCodeAt(0) - 65 === q.options.length && (m[2] === m[2].toUpperCase() || /^\*?\s*[([]?[a-f]\s*[).\]]/.test(t))) { option(m[1], m[3]); continue; }
    if (mode !== 'ex' && q.options.length < 6 && t.match(/^[A-F] \S/) && t.charCodeAt(0) - 65 === q.options.length && (q.options.length ? q.loose : bareOpts(i))) { q.loose = true; option('', t.slice(2)); continue; }
    if (q.options.length > 1 && ((m = t.match(RE.ans)) || (m = t.match(RE.is)))) { q.answer ??= m[1].toUpperCase().charCodeAt(0) - 65; mode = 'ex'; if (m[2]) add(q, 'ex', m[2].replace(/^(?:giải thích|explanation|rationale)\s*[:.]\s*/i, '')); continue; }
    if (q.options.length > 1 && (m = t.match(RE.ex))) { mode = 'ex'; if (m[1]) add(q, 'ex', m[1]); continue; }
    if (mode === 'stem') add(q, 'stem', t); else if (mode === 'opt') q.options[q.options.length - 1] += ' ' + t; else if (mode === 'ex') add(q, 'ex', t);
  }
  return { qs, keys };
}
const keyTarget = (qs, keys, k) => qs.find(q => q.n === k.n && q.part === k.part) || (keys.every(x => x.part === 1) && qs.filter(q => q.n === k.n).length === 1 && qs.find(q => q.n === k.n)) || null;
const keyIndex = (k, q) => (k.a ? k.a.charCodeAt(0) - 65 : k.raw ? q.options.findIndex(o => o && o.trim() === k.raw) : -1);
function mergeKeys(qs, keys) { for (const k of keys) { const q = keyTarget(qs, keys, k); if (!q) continue; const i = keyIndex(k, q); if (i >= 0) q.answer = i; if (k.why && !q.why && !q.ex) q.why = k.why; else if (k.ex && !q.ex) q.ex = k.ex; } }

/* ================= EXCEL, CSV ================= */
let xlsxLib;
const loadXlsx = () => xlsxLib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.onload = () => ok(XLSX); s.onerror = () => { xlsxLib = null; s.remove(); no(Error(L('Không tải được bộ đọc Excel. Kiểm tra mạng rồi thử lại.', 'Could not load the Excel reader. Check your connection.'))); }; document.head.append(s); });
const COL = { n: /^(stt|số|số câu|câu|câu số|no\.?|#|id|question (?:no\.?|number|#))$/, stem: /^(câu hỏi|nội dung( câu hỏi)?|đề bài|question( text)?|stem)$/, answer: /^(đáp án( đúng)?|answer|correct( answer| option)?|key|trả lời)$/, ex: /^((tóm tắt )?(giải thích|lời giải)( chi tiết)?( đáp án( đúng)?)?|(?:correct )?(?:answer )?explanation(_vi|_en)?|rationale|feedback|solution)$/, topic: /^(?:tên )?(?:topics?|chủ đề|phân môn|môn|subjects?)(?: (?:học|thi|area|name))?(?: cfa)?(?: (?:level|cấp độ) ?(?:i{1,3}|[1-3]))?$/, src: /^nguồn( đáp án)?$/, note: /^(ghi chú|notes?)$/, los: /^(los|syllabus)$/, diff: /^(độ khó|difficulty)$/, vig: /^(tình huống|vignette|case|dữ kiện)$/, ses: /^(phiên|session)$/, pts: /^(điểm|số điểm|points?|marks?)$/ };
const colOf = h => { h = String(h ?? '').trim().toLowerCase().replace(/\s+/g, ' ').normalize('NFC'); const y = h.match(/^(?:giải thích|lời giải|explanation|rationale|feedback)[ _]?(?:(?:cho )?(?:phương án|đáp án|option) )?\(?([a-f])\)?$/); if (y) return 'w' + (y[1].charCodeAt(0) - 97); const z = h.match(/^(?:option|choice|phương án|đáp án)[ _]\(?([a-f])\)?[ _](?:feedback|explanation|rationale|giải thích|lời giải)$/); if (z) return 'w' + (z[1].charCodeAt(0) - 97); const o = h.match(/^(?:(?:option|phương án|lựa chọn|đáp án|choice)[ _]?)?\(?([a-f])\)?\.?$/); if (o) return 'o' + (o[1].charCodeAt(0) - 97); return Object.keys(COL).find(k => COL[k].test(h)); };
/* Đáp án có thể là cột cạnh câu hỏi, một sheet riêng trong cùng file, hoặc một file chỉ có đáp án (cột Câu và Đáp án). */
const cellLetter = a => { const m = a.match(/^(?:đáp án\s*)?[([]?([A-F])[)\].]?$/i); return m ? m[1].toUpperCase() : /^[1-6]$/.test(a) ? String.fromCharCode(64 + +a) : null; };
function parseSheets(sheets, level, names = []) {
  const qs = [], keys = []; let why = '';
  const renum = l => { // giữ số câu trong file; nếu số bị trùng hoặc thiếu thì đánh số lại theo thứ tự
    for (const p of [1, 2]) { const g = l.filter(x => x.part === p); if (g.some(x => !x.n) || new Set(g.map(x => x.n)).size < g.length) g.forEach((x, i) => { x.n = i + 1; }); }
  };
  sheets.forEach((rows, si) => {
    const name = String(names[si] || '').normalize('NFC'), sheetPart = /(?:session|ses|phiên|phien)[ _-]*2(?!\d)/i.test(name) ? 2 : 1, heads = rows.slice(0, 10).map(r => r.map(colOf));
    const cell = (r, map, k) => { const i = map.indexOf(k); return i < 0 ? '' : String(r[i] ?? '').trim().normalize('NFC'); }, num = s => +(s.match(/^\D{0,12}(\d{1,3})\D{0,2}$/)?.[1] || 0);
    const partOf = s => (s ? (/2/.test(s) ? 2 : 1) : sheetPart), whyOf = (g, n) => { const w = Array.from({ length: n }, (_, i) => bare(g('w' + i))); return w.some(Boolean) ? w : null; };
    const hi = heads.findIndex(c => c.includes('stem') && c.includes('o0') && c.includes('o1'));
    if (hi < 0) { // sheet chỉ có đáp án
      const ki = heads.findIndex(c => c.includes('answer') && !c.includes('o0') && (c.includes('n') || c.includes('stem') || /đáp án|answer|key/i.test(name)));
      if (ki < 0) { why = why || L('Không thấy hàng tiêu đề. Cần các cột: Câu hỏi, A, B, C, Đáp án.', 'No header row found. Required columns: Question, A, B, C, Answer.'); return; }
      const map = heads[ki], nc = map.includes('n') ? 'n' : map.includes('stem') ? 'stem' : ''; let i = 0;
      for (const r of rows.slice(ki + 1)) {
        const g = k => cell(r, map, k), raw = g('answer'); if (!raw) continue; i++; const n = nc ? num(g(nc)) : i; if (!n) continue;
        keys.push({ n, part: partOf(g('ses')), a: cellLetter(raw), raw, ex: g('ex'), why: whyOf(g, 6) });
      }
      return;
    }
    const map = heads[hi];
    rows.slice(hi + 1).forEach((r, ri) => {
      const g = k => cell(r, map, k); if (!g('stem') && !g('o0')) return;
      const options = [0, 1, 2, 3, 4, 5].map(i => g('o' + i)); while (options.length && !options.at(-1)) options.pop();
      const a = g('answer'), same = options.findIndex(o => o && o === a), l = cellLetter(a), answer = l && !(same >= 0 && /^\d$/.test(a)) ? l.charCodeAt(0) - 65 : same;
      const v = g('vig'), w = whyOf(g, options.length), flag = [/^ai$/i.test(g('src')) ? L('Đáp án do AI giải', 'Answer solved by AI') : '', g('note')].filter(Boolean).join('. '); let ex = g('ex'); if (w && w.includes(bare(ex))) ex = ''; if (!options.length && !ex) ex = a;
      qs.push({ why: w, flag, n: num(g('n')), part: partOf(g('ses')), pts: num(g('pts')), stem: g('stem'), options, answer: answer < 0 ? null : answer, ex, topic: topicCell(level, g('topic')), los: g('los'), diff: { dễ: 'easy', easy: 'easy', khó: 'hard', hard: 'hard' }[g('diff').toLowerCase()] || 'medium', v: v ? { id: 'g' + v.slice(0, 60), text: v } : null, row: hi + ri + 2 });
    });
  });
  renum(qs); renum(keys);
  if (!qs.length) return { qs, keys, why };
  const rest = []; // đáp án cạnh câu hỏi được ưu tiên; hai nơi ghi khác nhau thì báo để kiểm tra
  for (const k of keys) { const q = keyTarget(qs, keys, k); if (!q) continue; const i = keyIndex(k, q); if (q.answer !== null && i >= 0 && i !== q.answer) { q.flag = [q.flag, L(`Cột đáp án ghi ${letter(q.answer)}, sheet đáp án ghi ${letter(i)}`, `The answer column says ${letter(q.answer)}, the answer sheet says ${letter(i)}`)].filter(Boolean).join('. '); rest.push({ ...k, a: null, raw: '' }); } else rest.push(k); }
  for (const k of rest) { const q = keyTarget(qs, keys, k); mergeKeys([q], [{ ...k, n: q.n, part: q.part }]); }
  return { qs, keys: [], why };
}

/* ================= QUY TRÌNH NHẬP ================= */
let IM = null;
const exOf = q => q.ex || (q.why || []).map((x, j) => x && letter(j) + ': ' + x).filter(Boolean).join(' ');
const issue = q => !q.stem ? L('Thiếu nội dung câu hỏi', 'Missing question text') : q.essay ? (q.ex ? '' : L('Câu tự luận cần đáp án mẫu ở cột Giải thích', 'A written question needs a model answer in the Explanation column')) : q.options.length < 2 || q.options.some(o => !o) ? L('Chưa đọc đủ phương án', 'Options are incomplete') : q.answer === null || !(q.answer < q.options.length) ? L('Chưa có đáp án, bấm vào phương án đúng', 'No answer: click the correct option') : '';
async function readAny(f, level, st) {
  if (level === 'cfa1') await loadTopicModel();
  const ext = f.name.split('.').pop().toLowerCase();
  if (ext === 'pdf' || await isPdf(f)) {
    const pdf = await openPdf(await f.arrayBuffer()), lines = await pdfLines(pdf, (p, n) => st(L(`Đang đọc trang ${p}/${n}…`, `Reading page ${p}/${n}…`))), n = pdf.numPages; pdf.destroy();
    if (lines.reduce((s, l) => s + l.t.length, 0) < n * 25) throw Error(L('PDF này là ảnh scan nên không có chữ để đọc. Hãy chạy OCR (Google Drive: mở bằng Google Tài liệu) hoặc dùng file Excel mẫu.', 'This PDF is a scan with no selectable text. Run OCR first (for example, open it with Google Docs) or use the Excel template.'));
    return { ...parseText(lines, level), pdf: true, lines };
  }
  if (['xlsx', 'xls', 'xlsm', 'csv', 'ods'].includes(ext)) {
    st(L('Đang đọc bảng tính…', 'Reading spreadsheet…')); const X_ = await loadXlsx();
    const wb = ext === 'csv' ? X_.read(new TextDecoder().decode(await f.arrayBuffer()).replace(/^\uFEFF/, ''), { type: 'string', raw: true }) : X_.read(await f.arrayBuffer());
    const r = parseSheets(wb.SheetNames.map(n => X_.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })), level, ext === 'csv' ? [] : wb.SheetNames); if (!r.qs.length && !r.keys.length) throw Error(r.why || L('File không có câu hỏi nào.', 'No questions in this file.')); return r;
  }
  if (ext === 'txt') return { ...parseText(textLines(await f.text()), level), keys2: 1 };
  throw Error(L('Chỉ nhận PDF, Excel (.xlsx, .xls), CSV hoặc TXT.', 'Only PDF, Excel (.xlsx, .xls), CSV or TXT files are supported.'));
}
// Hai file của một đề: file đầu là phiên 1, file sau là phiên 2
async function readTwo(files, level, st) {
  const qs = [];
  for (const [i, f] of files.entries()) { const r = await readAny(f, level, st); mergeKeys(r.qs, r.keys || []); if (!r.qs.length) throw Error(L(`Không đọc được câu nào trong ${f.name}.`, `No questions found in ${f.name}.`)); qs.push(...r.qs.map(q => ({ ...q, part: i + 1, page: undefined, v: q.v && { ...q.v, id: `s${i + 1}${q.v.id}` } }))); }
  return { qs, keys: [] };
}
// Level II, III luôn có tình huống. Chọn nhầm cấp độ cho đề không có tình huống thì đọc lại theo Level I.
const plainPaper = r => r.qs.length > 0 && r.qs.every(q => !q.v && q.options.length);
async function readFit(read, level) { let r = await read(level); if (level !== 'cfa1' && plainPaper(r)) { level = 'cfa1'; r = await read(level); } if (level === 'cfa1') await loadTopicModel(); return { r, level }; }
const textLines = t => t.replace(/^\uFEFF/, '').normalize('NFC').split(/\r?\n/).map(x => ({ t: x.replace(/\s+/g, ' ').trim(), p: 0 })).filter(x => x.t);
function finish(r, level, file, name, py = '') { // py: năm của Practice Pack, để trống nếu là đề thi thử
  if (!r.qs.length) throw Error(L('Không nhận ra câu hỏi nào. Câu hỏi cần đánh số (Câu 1, 1., Question 1) và phương án cần có A, B, C.', 'No questions recognised. Questions need numbers (Question 1, 1.) and options need A, B, C.'));
  const keyPages = r.pdf && r.keys.length, inline = r.qs.some(q => q.answer !== null || q.ex);
  mergeKeys(r.qs, r.keys);
  for (const q of r.qs) { q.essay = level === 'cfa3' && !q.options.length; q.stem = money(q.stem.trim()); q.options = q.options.map(o => money(o.trim())); q.ex = money((q.ex || '').trim()); if (q.why) q.why = q.why.map(money); if (q.v && !q.v.done) { q.v.text = money(q.v.text); q.v.done = 1; } }
  assignTopics(level, r.qs);
  const parts_ = py ? 1 : new Set(r.qs.map(q => q.part)).size, gv = level === 'cfa1' ? [] : r.qs.map((q, i) => q.v && q.v.id !== r.qs[i - 1]?.v?.id ? i : -1).filter(i => i >= 0), two = !py && (parts_ === 2 || r.qs.length === (level === 'cfa1' ? 180 : 88) || gv.length === 22);
  const perQ = level === 'cfa1' ? 1.5 : 3, first = parts_ === 2 ? r.qs.filter(q => q.part === r.qs[0].part).length : two ? (gv.length === 22 ? gv[11] : Math.ceil(r.qs.length / 2)) : r.qs.length, sets1 = gv.filter(i => i < first).length;
  IM = { set: py || name.match(/20(?:2[3-7])/)?.[0] || '2026', pk: !!py, qs: r.qs, level, file: r.pdf ? file : null, name: name.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim(), src: r.pdf ? 'PDF' : 'Excel', two, first, min: Math.max(1, sets1 ? sets1 * 12 : Math.round(first * perQ)), showSrc: !!r.pdf && !inline && !!keyPages || !!r.pdf && !inline, only: false, shown: 40 };
  if (/\.csv$/i.test(name)) IM.src = 'CSV';
}
function importPage() {
  if (!me) return `<h1>${L('Tải đề lên phòng thi', 'Upload a paper')}</h1><div class="card mt3" style="max-width:640px"><p>${L('Đăng nhập để tải đề PDF hoặc Excel và lưu vào danh sách đề của bạn.', 'Sign in to upload a PDF or Excel paper to your list.')}</p><button class="btn pri mt2" data-a="login">${L('Đăng nhập', 'Sign in')}</button></div>`;
  if (IM) return importCheck();
  if (BQ.length) return bulkPage();
  return `${ui.impY ? `<div class="note row wrapx btw" style="margin-bottom:16px"><span>${L(`Câu hỏi nhập lần này sẽ vào <b>Practice Pack ${ui.impY}</b>, không tính là đề thi thử.`, `Questions imported now go to <b>Practice Pack ${ui.impY}</b>, not the mock exams.`)}</span><button class="btn s" data-a="ppOff">${L('Nhập đề thi thử', 'Import a mock instead')}</button></div>` : ''}<div class="row wrapx btw"><div><h1>${ui.impY ? `Practice Pack ${ui.impY}` : L('Tải đề lên phòng thi', 'Upload a paper')}</h1><p class="mut mt1">${L('Hệ thống tự tách câu hỏi, phương án và đáp án. Bạn kiểm tra lại trước khi thi.', 'Questions, options and answers are extracted for you to check before the exam.')}</p></div><button class="btn" data-a="go" data-v="guide">${ico('book-open')}${L('Hướng dẫn chuẩn bị file', 'File guide')}</button></div>
  <form data-s="impRead" class="grid split mt3" novalidate><div class="card stack"><div><label class="lab" for="im-l">${L('Chương trình', 'Programme')}</label><select id="im-l" name="level" class="fld">${opt(openLevels().map(([k, l]) => [k, l.name]), 'cfa1')}</select><p class="mut sm mt1">${L('Đề không có tình huống luôn được xếp vào Level I.', 'Papers without cases always go to Level I.')}</p></div>
    <label class="drop">${ico('upload')}<span class="b" style="display:block" data-n>${L('Kéo thả hoặc chọn file đề', 'Drop or choose the paper')}</span><span class="mut sm">${L('PDF, Excel, CSV, TXT. Chọn được nhiều đề một lượt. File Session 1 và Session 2 cùng tên tự ghép thành một đề.', 'PDF, Excel, CSV, TXT. Select many papers at once. Session 1 and Session 2 files with the same name are joined.')}</span><input type="file" name="f" multiple accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt" data-c="impPick"></label>
    <div><label class="lab" for="im-k">${L('File đáp án riêng (nếu có)', 'Separate answer file (optional)')}</label><input id="im-k" type="file" name="k" class="fld" accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt"><p class="mut sm mt1">${L('Excel: đáp án có thể ở cột Đáp án, ở một sheet riêng, hoặc ở file riêng có cột Câu và Đáp án.', 'Excel: answers can sit in an Answer column, on their own sheet, or in a separate file with Question number and Answer columns.')}</p></div>
    <details><summary class="b sm">${L('Hoặc dán nội dung đề', 'Or paste the text')}</summary><textarea name="t" class="fld mt1" style="min-height:170px" aria-label="${L('Nội dung đề', 'Paper text')}"></textarea></details>
    <p class="err" role="alert"></p><button class="btn pri full" id="im-go">${L('Đọc file', 'Read file')}</button></div>
  <div class="card"><h2>${L('Chưa có file?', 'No file yet?')}</h2><p class="mut mt1">${L('Tải file mẫu, điền câu hỏi của bạn vào, rồi tải lên lại.', 'Download a sample, fill in your questions and upload it.')}</p><div class="stack mt2"><button type="button" class="btn full" data-a="tplX">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level I</button><button type="button" class="btn full" data-a="tplL" data-v="cfa2">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level II</button><button type="button" class="btn full" data-a="tplL" data-v="cfa3">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level III</button><a class="btn full" href="files/mau-de-thi.pdf" download>${ico('file-text')}${L('Mẫu PDF', 'PDF sample')}</a></div><p class="mut sm mt2">${L('Excel cho kết quả chính xác nhất. PDF tiện hơn nhưng nên kiểm tra kỹ bảng và công thức.', 'Excel is the most accurate. PDF is convenient, but check tables and formulas.')}</p></div></form>`;
}
function importCheck() {
  const bad = IM.qs.filter(issue).length, unsure = topicAsk, low = IM.qs.filter(unsure).length, noEx = IM.qs.filter(q => !exOf(q)), flags = IM.qs.filter(q => q.flag), l = IM.only && bad ? IM.qs.filter(issue) : IM.tp === 'noex' ? noEx : IM.tp === 'flag' ? flags : IM.tp === 'low' && low ? IM.qs.filter(unsure) : IM.tp ? IM.qs.filter(q => q.topic === IM.tp) : IM.qs, cnt = byTopic(IM.qs), tp = topics(IM.level).map(t => [t.id, t.name]), guess = IM.qs.filter(q => q.guess).length;
  return `<button class="link" data-a="imBack">← ${IM.bulk ? L('Lưu sửa đổi, về danh sách đề', 'Keep changes, back to the list') : L('Chọn file khác', 'Choose another file')}</button><h1 class="mt1">${L('Kiểm tra câu hỏi', 'Check the questions')}</h1>
  <p class="mt1">${L(`Đọc được <b>${IM.qs.length}</b> câu.`, `<b>${IM.qs.length}</b> questions found.`)} ${bad ? `<span class="tag warn">${L(`${bad} câu cần xem lại`, `${bad} to fix`)}</span>` : `<span class="tag ok">${L('Tất cả đã đủ đáp án', 'All have answers')}</span>`} ${noEx.length ? `<button class="btn s ${IM.tp === 'noex' ? 'on' : ''}" data-a="imTp" data-v="noex">${L(`${noEx.length} câu thiếu lời giải`, `${noEx.length} without a solution`)}</button>` : `<span class="tag ok">${L('Đủ lời giải', 'All have solutions')}</span>`} ${flags.length ? `<button class="btn s ${IM.tp === 'flag' ? 'on' : ''}" data-a="imTp" data-v="flag">${L(`${flags.length} câu có ghi chú cần soát`, `${flags.length} flagged`)}</button>` : ''}</p>
  ${noEx.length > IM.qs.length / 2 ? `<p class="note warn mt2">${L('Phần lớn câu chưa có lời giải. Nếu file của bạn có lời giải, hãy đặt tên cột là <b>Giải thích</b>, hoặc <b>Giải thích A</b>, <b>Giải thích B</b>, <b>Giải thích C</b>, rồi chọn lại file.', 'Most questions have no solution. If your file has them, name the column <b>Explanation</b>, or <b>Explanation A</b>, <b>B</b>, <b>C</b>, then choose the file again.')}</p>` : ''}
  <div class="card mt2"><div class="row wrapx btw"><h2>${L('Câu hỏi thuộc môn nào', 'Questions by Topic')}</h2>${low ? `<button class="btn s ${IM.tp === 'low' ? 'on' : ''}" data-a="imTp" data-v="low">${L(`${low} câu cần xác nhận môn`, `${low} to confirm`)}</button>` : `<span class="tag ok">${L('Đã rõ môn của mọi câu', 'Every Topic is set')}</span>`}</div><div class="row wrapx mt2" style="gap:6px"><button class="btn s ${IM.tp ? '' : 'on'}" data-a="imTp" data-v="">${L('Tất cả', 'All')} (${IM.qs.length})</button>${topics(IM.level).map(t => [t, cnt.find(c => c.id === t.id)?.n || 0]).filter(([t, n]) => n || t.weight[1]).map(([t, n]) => `<button class="btn s ${IM.tp === t.id ? 'on' : ''}" data-a="imTp" data-v="${t.id}" ${n ? '' : 'disabled'}>${t.short || t.name} (${n})</button>`).join('')}</div></div>
  <div class="grid split mt3" style="grid-template-columns:${innerWidth > 1000 ? 'minmax(0,1.7fr) minmax(300px,1fr)' : 'minmax(0,1fr)'}"><div><div class="card list">${bad ? `<div class="row wrapx btw" style="padding:12px 18px"><button class="btn s ${IM.only ? 'on' : ''}" data-a="imOnly" aria-pressed="${IM.only}">${L('Chỉ hiện câu cần xem lại', 'Only show issues')}</button><button class="btn s dan" data-a="imDrop">${L(`Bỏ ${bad} câu này`, `Remove these ${bad}`)}</button></div>` : ''}
  ${l.slice(0, IM.shown).map(q => { const i = IM.qs.indexOf(q), e = issue(q); return `<div class="iq"><div class="row wrapx btw"><b>${L('Câu', 'Question')} ${i + 1}${unsure(q) ? ` <span class="tag warn">${L('Cần xác nhận môn', 'Confirm Topic')}</span>` : ''}</b><span class="row" style="gap:6px"><select class="fld sm" style="width:auto;min-height:36px;padding:4px 8px" data-c="imTopic" data-v="${i}" aria-label="Topic">${opt(tp, q.topic)}</select>${IM.file && q.page ? `<button class="btn ic" data-a="imSrc" data-v="${q.page}" aria-label="${L('Xem trang gốc', 'View original page')}">${ico('file-text')}</button>` : ''}<button class="btn ic" data-a="imEdit" data-v="${i}" aria-label="${L('Sửa', 'Edit')}">${ico('pencil')}</button><button class="btn ic dan" data-a="imDel" data-v="${i}" aria-label="${L('Xóa', 'Delete')}">${ico('trash-2')}</button></span></div>${topicPick(q, i, IM.level)}
    ${e || q.flag ? `<p class="sm b mt1" style="color:var(--warnink)">${esc([e, q.flag].filter(Boolean).join('. '))}</p>` : ''}${q.v ? `<details class="sm mt1"><summary>${L('Tình huống', 'Case')}</summary><p class="mut">${tex(q.v.text)}</p></details>` : ''}<p class="mt1">${tex(q.stem)}</p>${q.options.map((o, j) => `<button class="opt ${q.answer === j ? 'ok' : ''}" data-a="imAns" data-v="${i}|${j}" aria-pressed="${q.answer === j}"><span class="k">${letter(j)}</span><span class="grow">${tex(o)}</span>${q.answer === j ? ico('check') : ''}</button>`).join('')}${exOf(q) ? `<p class="mut sm mt1">${tex(exOf(q))}</p>` : ''}</div>`; }).join('')}
  ${l.length > IM.shown ? `<div style="padding:14px 18px"><button class="btn full" data-a="imMore">${L(`Xem thêm (${l.length - IM.shown} câu)`, `Show more (${l.length - IM.shown})`)}</button></div>` : ''}</div></div>
  <form data-s="impSave" class="card stack" novalidate style="position:sticky;top:80px"><h2>${L('Cài đặt đề', 'Paper settings')}</h2><div><label class="lab" for="is-n">${L('Tên đề', 'Name')}</label><input id="is-n" name="name" class="fld" value="${esc(IM.name)}" data-i="imSet"></div>
  <div class="grid g2"><div><label class="lab" for="is-s">${L('Số phiên', 'Sessions')}</label><select id="is-s" name="two" class="fld" data-c="imTwo">${opt([['', '1'], ['1', '2']], IM.two ? '1' : '')}</select></div><div><label class="lab" for="is-m">${L('Phút mỗi phiên', 'Minutes each')}</label><input id="is-m" name="min" type="number" min="1" max="600" class="fld" value="${IM.min}" data-i="imSet"></div></div>
  ${IM.two ? `<div><label class="lab" for="is-f">${L('Số câu của phiên 1', 'Questions in session 1')}</label><input id="is-f" name="first" type="number" class="fld" min="1" max="${IM.qs.length - 1}" value="${IM.first}" data-i="imSet"></div>` : ''}${setField()}${IM.bulk ? '' : audience().replace('value="pro"', 'value="pro" selected')}
  ${IM.file ? `<label class="row" style="align-items:flex-start"><input type="checkbox" name="showSrc" ${IM.showSrc ? 'checked' : ''} data-i="imSet" style="width:20px;height:20px;flex:none;margin-top:3px"><span>${L('Cho mở trang PDF gốc khi thi', 'Allow the original page during the exam')}<span class="mut sm" style="display:block">${L('Hữu ích khi có bảng hoặc hình. Tắt nếu trang đề có in đáp án.', 'Useful for tables and figures. Turn off if the page shows answers.')}</span></span></label>` : ''}
  ${guess ? `<p class="mut sm">${L(`Môn của ${guess} câu do hệ thống phân loại theo nội dung vì file không ghi môn. Để chính xác nhất, thêm cột <b>Môn</b> vào file Excel.`, `Topics for ${guess} questions were classified from their content because the file has none. For the best accuracy, add a <b>Topic</b> column to the Excel file.`)}</p>` : ''}
  <p class="err" role="alert"></p>${IM.bulk ? `<button type="button" class="btn pri full" data-a="imBack">${L('Xong, về danh sách đề', 'Done, back to the list')}</button>` : `<button class="btn pri full" name="go" value="pub">${GHTOKEN ? L('Lưu và đăng lên website', 'Save and publish') : L('Lưu và sang bước đăng', 'Save, then publish')}</button><button class="btn full" name="go" value="1">${L('Lưu và thi thử trước', 'Save and try it first')}</button><button class="btn full" name="go" value="">${L('Chỉ lưu đề', 'Save only')}</button>`}</form></div>`;
}
function saveExam(d) {
  const id = uid('e'), aud = audOf(d.aud), ids = IM.qs.map((_, i) => `${id}-${i + 1}`), n = IM.qs.length, first = IM.two ? +d.first : n;
  const old = [db.exams.length, Object.keys(db.custom).length];
  IM.qs.forEach((q, i) => { db.custom[ids[i]] = { id: ids[i], exam: id, owner: me.id, shared: aud.shared, level: IM.level, topic: q.topic, los: q.los || '', difficulty: q.diff || 'medium', is_free: aud.free, stem: q.stem, options: q.options.map((text, j) => ({ text, ...(q.why?.[j] ? { why: { vi: q.why[j], en: q.why[j] } } : {}) })), answer: q.essay ? null : q.answer, ...(q.essay ? { type: 'essay', points: Math.min(20, q.pts || +(q.stem.match(/\((\d{1,2})\s*(?:points?|marks?|điểm)\)/i)?.[1] || 4)), model: { vi: q.ex, en: '' } } : {}), ...(q.ex ? { explanation: { vi: q.ex, en: '' } } : {}), ...(q.v ? { vignette: q.v.text, group: id + q.v.id } : {}), ...(IM.file ? { file: id, page: q.page } : {}) }; });
  const mk = l => ({ min: +d.min, ids: l });
  db.exams.push({ id, name: d.name.trim(), level: IM.level, owner: me.id, set: d.set || '', ...(IM.pk && YEARS.includes(d.set) ? { pk: true, tp: pkTopic(IM.qs) } : {}), ...aud, sessions: IM.two ? [mk(ids.slice(0, first)), mk(ids.slice(first))] : [mk(ids)], breakMin: IM.two ? 30 : 0, src: `${IM.src}, ${me.name}`, file: IM.file ? id : null, showSrc: !!d.showSrc, ts: Date.now() });
  if (!save()) { db.exams.length = old[0]; ids.forEach(k => delete db.custom[k]); return null; }
  return id;
}

/* ================= HƯỚNG DẪN ================= */
function guide() {
  const card = (t, h) => `<section class="card mt2"><h2 style="margin-bottom:12px">${t}</h2>${h}</section>`;
  return `<div class="guide" style="max-width:860px"><h1>${L('Hướng dẫn nhập file', 'File import guide')}</h1><p class="mut mt1">${L('Từ file PDF hoặc Excel đến phòng thi trong bốn bước.', 'From PDF or Excel to the exam room in four steps.')}</p>
  ${card(L('Bốn bước nhập đề', 'Four steps'), `<ol>${[L('Đăng nhập, mở <b>Thi thử</b> và bấm <b>Tải đề PDF, Excel</b>.', 'Sign in, open <b>Mock exams</b> and click <b>Upload PDF or Excel</b>.'), L('Kéo thả file đề. Nếu đáp án ở file khác, chọn thêm ở ô <b>File đáp án riêng</b>. Bấm <b>Đọc file</b>.', 'Choose the programme and drop the paper. If answers are in another file, add it under <b>Separate answer file</b>. Click <b>Read file</b>.'), L('Kiểm tra từng câu. Câu có cảnh báo màu vàng là câu thiếu đáp án: bấm vào phương án đúng, hoặc bấm bút chì để sửa.', 'Check each question. For yellow warnings, click the correct option or the pencil to edit.'), L('Đặt tên, chọn số phiên và số phút. Bấm <b>Lưu và đăng lên website</b>, hoặc <b>Lưu và thi thử trước</b> để tự kiểm tra.', 'Set the name, sessions and minutes. Click <b>Save and publish</b>, or <b>Save and try it first</b>.')].map(x => `<li>${x}</li>`).join('')}</ol><button class="btn pri mt2" data-a="go" data-v="import">${L('Tải đề lên', 'Upload a paper')}</button>`)}
  ${card(L('File Excel: mỗi hàng là một câu', 'Excel: one question per row'), `<div class="scroll"><table style="min-width:640px"><thead><tr><th>${L('Câu hỏi', 'Question')}</th><th>A</th><th>B</th><th>C</th><th>${L('Đáp án', 'Answer')}</th><th>${L('Giải thích', 'Explanation')}</th><th>Topic</th></tr></thead><tbody><tr><td>If yields rise, bond prices will:</td><td>fall</td><td>rise</td><td>not change</td><td>A</td><td>Giá đi ngược lợi suất.</td><td>Fixed Income</td></tr></tbody></table></div><p class="mt2">${L('Bắt buộc có <b>Câu hỏi, A, B, Đáp án</b>. Có thể thêm C, D, Giải thích (hoặc Giải thích A, Giải thích B, Giải thích C), Topic, LOS, Độ khó, Tình huống, Phiên, Nguồn đáp án, Ghi chú. Thứ tự cột không quan trọng, tên cột tiếng Việt hay tiếng Anh đều được.', '<b>Question, A, B, Answer</b> are required. Optional: C, D, Explanation, Topic, LOS, Difficulty, Vignette, Session. Column order does not matter.')}</p><button class="btn mt2" data-a="tplX">${ico('file-spreadsheet')}${L('Tải mẫu Excel', 'Excel template')}</button>`)}
  ${card(L('Đề Level II và Level III', 'Level II and Level III papers'), `<ul><li>${L('Chọn đúng <b>Chương trình</b> trước khi đọc file.', 'Choose the right <b>Programme</b> before reading the file.')}</li><li>${L('Các câu chung một tình huống: dán cùng một đoạn văn vào cột <b>Tình huống</b>. Bảng số liệu viết mỗi hàng một dòng dạng <code>|Năm|EPS|</code>.', 'Questions that share a case use the same text in the <b>Vignette</b> column. Write tables one row per line, such as <code>|Year|EPS|</code>.')}</li><li>${L('Câu tự luận Level III: để trống A, B, C, ghi đáp án mẫu vào <b>Giải thích</b> và số điểm vào <b>Điểm</b>. Câu tự luận chỉ nhập được bằng Excel.', 'Level III written questions: leave A, B and C empty, put the model answer in <b>Explanation</b> and the marks in <b>Points</b>. Written questions need Excel.')}</li><li>${L('Cột <b>Phiên</b> ghi 1 hoặc 2. Mỗi phiên đủ 11 tình huống thì web tự đặt 132 phút.', 'Put 1 or 2 in <b>Session</b>. With 11 sets per session, the time is set to 132 minutes.')}</li></ul><div class="row wrapx mt2"><button class="btn" data-a="tplL" data-v="cfa2">${ico('file-spreadsheet')}${L('Tải mẫu Level II', 'Level II template')}</button><button class="btn" data-a="tplL" data-v="cfa3">${ico('file-spreadsheet')}${L('Tải mẫu Level III', 'Level III template')}</button></div>`)}
  ${card(L('File PDF: viết theo dạng này', 'PDF: use this layout'), `<pre class="ex">Câu 1. If yields rise, bond prices will most likely:
A. fall.
B. rise.
C. not change.
Đáp án: A
Giải thích: Giá trái phiếu đi ngược lợi suất.

Câu 2. ...</pre><p class="mt2">${L('Cũng nhận "Question 1", "1." và "1)". Đáp án có thể để dưới mỗi câu, hoặc gom ở cuối dưới dòng <b>ĐÁP ÁN</b> hay <b>ANSWER KEY</b>:', '"Question 1", "1." and "1)" also work. Answers can follow each question or sit at the end under <b>ANSWER KEY</b>:')}</p><pre class="ex mt1">ĐÁP ÁN
1. A   2. C   3. B</pre><p class="mt2">${L('Nhóm câu dùng chung tình huống: đặt dòng <b>Câu 13-15 dựa trên tình huống sau:</b> phía trên đoạn văn.', 'For a shared case, put <b>Questions 13-15 relate to the following:</b> above the text.')}</p><a class="btn mt2" href="files/mau-de-thi.pdf" download>${ico('file-text')}${L('Tải mẫu PDF', 'PDF sample')}</a>`)}
  ${card(L('Tải tài liệu CFA theo 10 môn', 'Upload materials for the 10 Topics'), `<ol><li>${L('Mở <b>Tài liệu</b> và thả nhiều file PDF vào ô trên cùng.', 'Open <b>Library</b> and drop your PDFs into the box at the top.')}</li><li>${L('Hệ thống đọc tên file và vài trang đầu để đề xuất môn và loại. Sửa lại dòng nào sai, rồi bấm <b>Lưu tất cả</b>.', 'File names and first pages are used to suggest a Topic and type. Correct any row, then press <b>Save all</b>.')}</li><li>${L('Bấm <b>Đọc</b> để mở và ghi chú theo trang. Với file bộ câu hỏi, bấm <b>Tách câu hỏi</b> để đưa vào phòng thi.', 'Press <b>Read</b> to open and annotate. For question banks, press <b>Extract questions</b> to build a mock.')}</li></ol><button class="btn mt2" data-a="go" data-v="library">${L('Mở tủ tài liệu', 'Open the library')}</button>`)}  ${card(L('Khi file không đọc đúng', 'If a file is not read correctly'), `<ul><li><b>${L('Báo là ảnh scan.', 'Reported as a scan.')}</b> ${L('Mở PDF bằng Google Tài liệu để chuyển thành chữ, rồi xuất lại PDF.', 'Open it with Google Docs to convert it to text, then export again.')}</li><li><b>${L('Bảng hoặc công thức bị rối.', 'Tables or formulas are scrambled.')}</b> ${L('Bật <b>Cho mở trang PDF gốc khi thi</b> để xem đúng trang gốc.', 'Turn on <b>Allow the original page during the exam</b>.')}</li><li><b>${L('Hai câu bị dính nhau hoặc thiếu câu.', 'Questions merged or missing.')}</b> ${L('Kiểm tra số thứ tự có liên tục không. Với đề phức tạp, dùng mẫu Excel.', 'Check that numbering is continuous. For complex papers, use Excel.')}</li></ul>`)}
  <p class="note warn mt2">${L('Đề vừa lưu chỉ nằm trong trình duyệt này. Muốn học viên thấy, mở <b>Quản trị, Đăng đề</b> rồi bấm <b>Đăng lên website</b>.', 'A saved paper stays in this browser. To show it to students, open <b>Admin, Publish papers</b> and press <b>Publish to the site</b>.')}</p></div>`;
}

/* ================= SỰ KIỆN ================= */
Object.assign(A, {
  // Mẫu có ô chọn 10 môn nên là file dựng sẵn, không tạo trong trình duyệt
  tplX() { const a = document.createElement('a'); a.href = 'files/mau-de-thi.xlsx?v=20'; a.download = 'mau-de-thi.xlsx'; a.click(); },
  imBack() { IM = null; render(); scrollTo(0, 0); }, imTp(v) { IM.tp = v; IM.only = false; IM.shown = 40; render(); }, imOnly() { IM.only = !IM.only; IM.shown = 40; render(); }, imMore() { IM.shown += 60; render(); },
  imDrop() { imQs(IM.qs.filter(q => !issue(q))); IM.only = false; render(); if (!IM.qs.length) A.imBack(); }, imDel(v) { imQs(IM.qs.filter((_, i) => i !== +v)); IM.qs.length ? render() : A.imBack(); },
  imAns(v) { const [i, j] = v.split('|').map(Number); IM.qs[i].answer = j; render(); },
  async imSrc(v) { await Files.put('tmp', IM.file); showPage('tmp', +v); },
  imEdit(v) { const q = IM.qs[+v], u = s => esc(s.replace(/\\\$/g, '$')); modal(`${mhead(L('Sửa câu', 'Edit question') + ' ' + (+v + 1))}<form data-s="imEdit" data-v="${v}" class="stack" novalidate><div><label class="lab" for="ie-s">${L('Câu hỏi', 'Question')}</label><textarea id="ie-s" name="stem" class="fld" style="min-height:120px">${u(q.stem)}</textarea></div>${[0, 1, 2, 3, 4].map(i => `<div class="row"><input type="radio" name="answer" value="${i}" ${q.answer === i ? 'checked' : ''} aria-label="${L('Đáp án đúng', 'Correct answer')} ${letter(i)}" style="width:20px;height:20px"><b>${letter(i)}</b><input class="fld" name="o${i}" value="${u(q.options[i] || '')}" aria-label="${L('Phương án', 'Option')} ${letter(i)}"></div>${q.why ? `<input class="fld sm" name="w${i}" value="${u(q.why[i] || '')}" placeholder="${L('Giải thích', 'Explanation')} ${letter(i)}" aria-label="${L('Giải thích', 'Explanation')} ${letter(i)}">` : ''}`).join('')}<div><label class="lab" for="ie-e">${L('Giải thích', 'Explanation')}</label><textarea id="ie-e" name="ex" class="fld">${u(q.ex)}</textarea></div><p class="err" role="alert"></p><button class="btn pri full">${L('Lưu', 'Save')}</button></form>`, 640); },
  exDel(v) { const e = db.exams.find(x => x.id === v && x.owner === ownerId()); if (!e) return; ask(L('Xóa đề này?', 'Delete this paper?'), L(`"${esc(e.name)}" sẽ bị xóa khỏi danh sách. Kết quả các lần thi trước vẫn còn.`, `"${esc(e.name)}" will be removed. Past results are kept.`), L('Xóa', 'Delete'), async () => { db.exams = db.exams.filter(x => x !== e); db.deleted.push(...e.sessions.flatMap(s => s.ids)); if (X.saved()?.k.includes(v)) LS.del(X.key()); save(); buildBank(); if (!db.attempts.some(a => a.examKey === v)) await Files.del(v).catch(() => {}); render(); toast(L('Đã xóa.', 'Deleted.')); }, true); }
});
function imQs(l) { IM.qs = l; if (IM.two) IM.first = Math.max(1, Math.min(IM.first, l.length - 1)); }
Object.assign(C, { impPick(e) { const n = $('[data-n]', e.closest('.drop')); n.textContent = [...e.files].map(x => x.name).join(' + ') || L('Kéo thả hoặc chọn file gồm đề và đáp án', 'Drop or choose the file with questions and answers'); }, imTopic(e) { const q = IM.qs[+e.dataset.v]; setTopic(q, e.value); render(); }, imPk(e) { IM.pk = !!e.value; if (IM.pk) { if (!YEARS.includes(IM.set)) IM.set = '2026'; if (IM.two) { IM.two = false; IM.min *= 2; } } render(); }, imTwo(e) { IM.two = !!e.value; if (IM.two) { IM.first = Math.ceil(IM.qs.length / 2); IM.min = Math.max(1, Math.round(IM.min / 2)); } else IM.min *= 2; render(); } });
Object.assign(I, { imSet(e) { IM[e.name] = e.type === 'checkbox' ? e.checked : e.value; } });
Object.assign(S, {
  async impRead(d, f) {
    const b = $('#im-go'), file = f.elements.f.files[0], kf = f.elements.k.files[0], st = t => { b.textContent = t; }; err(f, ''); if (!file && !d.t.trim()) return err(f, L('Hãy chọn một file đề hoặc dán nội dung.', 'Choose a paper or paste the text.'));
    b.disabled = true; ui.level = d.level;
    try {
      const many = [...f.elements.f.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); const groups = bulkGroups(many); if (groups.length > 1) { if (kf) throw Error(L('File đáp án riêng chỉ dùng khi nhập một đề.', 'A separate answer file works with one paper only.')); return bulkRead(groups, d.level); }
      const py = ui.impY, want = d.level, fit = await readFit(async lv => many.length === 2 ? readTwo(many, lv, st) : file ? readAny(file, lv, st) : { ...parseText(textLines(d.t), lv) }, want), r = fit.r; ui.level = d.level = fit.level; if (want !== fit.level) toast(L('Đề không có tình huống nên được xếp vào Level I.', 'This paper has no cases, so it was placed in Level I.'));
      if (kf) { const k = await readAny(kf, d.level, st), lines = k.lines || textLines(await kf.text()); const has = k.qs.filter(q => q.answer !== null); r.keys.push(...k.keys, ...has.map(q => ({ n: q.n, part: q.part, a: letter(q.answer), ex: q.ex, why: q.why }))); if (!r.keys.length) r.keys.push(...parseText([...textLines('1. x\nA. x\nB. x\nANSWER KEY'), ...lines], d.level).keys); if (!r.keys.length) toast(L('Không đọc được đáp án trong file riêng.', 'No answers found in the separate file.')); }
      finish(r, d.level, file, many.length === 2 ? many[0].name.replace(/[ _-]*(?:session|phiên|phien|s)[ _-]*1(?!\d)/i, '') : file?.name || (py ? `Practice Pack ${py}` : L('Đề dán tay', 'Pasted paper')), py); render(); scrollTo(0, 0);
    } catch (e) { console.warn(e); err(f, e.message); b.disabled = false; st(L('Đọc file', 'Read file')); }
  },
  imEdit(d, f) { const q = IM.qs[+f.dataset.v], o = [0, 1, 2, 3, 4].map(i => d['o' + i].trim()); while (o.length && !o.at(-1)) o.pop(); if (!d.stem.trim() || o.length < 2 || o.some(x => !x)) return err(f, L('Cần nội dung câu hỏi và ít nhất hai phương án liền nhau.', 'A question and at least two consecutive options are required.')); q.stem = money(d.stem.trim()); q.options = o.map(money); q.ex = money(d.ex.trim()); if (q.why) { q.why = o.map((_, i) => money((d['w' + i] || '').trim())); if (!q.why.some(Boolean)) q.why = null; } q.answer = d.answer !== undefined && +d.answer < o.length ? +d.answer : null; closeModal(); render(); },
  async impSave(d, f, by) {
    const bad = IM.qs.filter(issue).length; if (bad) { IM.only = true; render(); return err($('[data-s=impSave]'), L(`Còn ${bad} câu chưa xong. Chọn đáp án, sửa hoặc bỏ các câu đó.`, `${bad} questions need attention. Pick an answer, edit or remove them.`)); }
    const ask_ = topicTodo(IM); if (ask_) { IM.only = false; IM.tp = 'low'; IM.shown = 40; render(); scrollTo(0, 0); return err($('[data-s=impSave]'), L(`Còn ${ask_} câu cần xác nhận môn. Bấm môn đúng ở từng câu rồi lưu lại.`, `${ask_} questions need a Topic. Click the right one on each, then save again.`)); }
    if (!d.name.trim()) return err(f, L('Hãy đặt tên đề.', 'Enter a name.')); if (!(+d.min >= 1 && +d.min <= 600)) return err(f, L('Số phút cần từ 1 đến 600.', 'Minutes must be 1 to 600.')); if (IM.two && !(+d.first >= 1 && +d.first < IM.qs.length)) return err(f, L('Số câu của phiên 1 chưa hợp lệ.', 'Invalid number of questions in session 1.'));
    const file = IM.file, id = saveExam(d); if (!id) return; if (!await Store.flush()) { dropExam(id); return err(f, L('Máy đã hết chỗ lưu đề. Hãy dọn bớt ổ đĩa rồi lưu lại.', 'There is no room left on this device. Free some disk space, then save again.')); } navigator.storage?.persist?.();
    if (file) try { await Files.put(id, file); } catch (e) { db.exams.at(-1).file = null; db.exams.at(-1).showSrc = false; for (const k in db.custom) if (db.custom[k].exam === id) delete db.custom[k].file; save(); toast(L('Đã lưu đề, nhưng không đủ chỗ lưu file PDF gốc.', 'Saved, but there was no room for the source PDF.')); }
    const pk = IM.pk; ui.impY = ''; buildBank(); IM = null; ui.msrc = 'all'; if (!pk) go('mocks'); if (by === 'pub') { ui.pub[id] = true; go('admin/publish'); if (GHTOKEN && KEYPAIR) setTimeout(() => A.pubGo(), 300); else toast(L('Đã lưu đề trên máy này. Bấm đăng để học viên thấy.', 'Saved on this device. Publish it so students can see it.')); } else if (by) { if (pk) go('practice/nam/' + d.set); A.mock(id); } else { go('admin/publish'); toast(L('Đã lưu đề trên máy này. Đăng lên website để học viên thấy.', 'Saved on this device. Publish it so students can see it.')); }
  }
});
