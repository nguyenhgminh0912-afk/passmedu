'use strict';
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
    return readPdf(f, level, st);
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
/* ---------- Chọn file: đề và đáp án thả chung một ô, hệ thống tự ghép ---------- */
let UPF = []; // [{ f, role }], role: q là đề, a là đáp án
const pickKey = f => { const n = bareName(f.name), m = n.match(RX_SES); return { k: plain(m ? n.replace(m[0], ' ') : n).replace(/\s+/g, ' ').trim(), s: m ? m[1] : '' }; };
const byFile = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
function pickGroups(l) {
  let q = l.filter(x => x.role !== 'a').map(x => x.f), a = l.filter(x => x.role === 'a').map(x => x.f).sort(byFile); if (!q.length) { q = a; a = []; }
  const gs = bulkGroups(q).map(g => ({ ...g, ans: [], name: bareName(g.name + '.x') || g.name }));
  const own = f => gs.some(g => g.files.some(x => pickKey(x).k === pickKey(f).k));
  if (gs.length === 1 && !a.some(own)) gs[0].ans = a; // một đề và file đáp án đặt tên khác: ghép luôn
  else for (const f of a) { // file đáp án không khớp đề nào thì đọc riêng, vì nhiều file đáp án in lại cả câu hỏi
    const k = pickKey(f), g = gs.find(g => g.files.some(x => { const y = pickKey(x); return y.k === k.k && (!y.s || !k.s || y.s === k.s); })) || gs.find(g => g.files.some(x => pickKey(x).k === k.k)); g ? g.ans.push(f) : gs.push({ files: [f], ans: [], s: new Set(), name: bareName(f.name) || paperName(f.name) });
  }
  return gs;
}
const upFind = f => UPF.findIndex(x => x.f === f);
function fileList() {
  const gs = pickGroups(UPF), row = f => { const i = upFind(f), x = UPF[i]; return `<div class="up-f">${ico(/\.pdf$/i.test(f.name) ? 'file-text' : 'file-spreadsheet')}<span class="grow"><b>${esc(f.name)}</b><small>${mb(f.size)}</small></span><select class="fld" data-c="upRole" data-v="${i}" aria-label="${L('Loại file', 'File type')} ${esc(f.name)}">${opt([['q', L('Đề bài', 'Questions')], ['a', L('Đáp án', 'Answers')]], x.role)}</select><button type="button" class="btn ic" data-a="upDel" data-v="${i}" aria-label="${L('Bỏ file', 'Remove')} ${esc(f.name)}">${ico('x')}</button></div>`; };
  return `<div class="up-l">${gs.map((g, i) => `<div class="up-g">${gs.length > 1 ? `<p class="sm mut">${L('Bộ', 'Set')} ${i + 1}</p>` : ''}${[...g.files, ...g.ans].map(row).join('')}</div>`).join('')}</div><p class="sm mut">${gs.length > 1 ? L(`${gs.length} bộ câu hỏi, được đọc lần lượt.`, `${gs.length} sets, read one after another.`) : gs[0].ans.length ? L('Đáp án sẽ được ghép vào đề theo số câu và nội dung.', 'Answers are matched to questions by number and content.') : L('Nếu đáp án nằm ở file khác, thả thêm file đó vào ô trên.', 'If answers are in another file, drop it in the box above too.')}</p>`;
}

/* ---------- Sau khi đọc xong ---------- */
// Các số câu bị thiếu so với dãy số trong file
function missing(qs, total) {
  const out = [], ps = [...new Set(qs.map(q => q.part))];
  for (const p of ps) {
    const ns = qs.filter(q => q.part === p).map(q => q.n), s = new Set(ns), lo = Math.min(...ns), a = lo <= 5 ? 1 : lo, b = Math.max(...ns, ps.length === 1 ? total || 0 : 0), l = []; if (s.size < ns.length || ns.some(n => !n)) continue;
    for (let n = a; n <= b; n++) if (!s.has(n)) l.push(ps.length > 1 ? L(`${n} (phiên ${ps.indexOf(p) + 1})`, `${n} (session ${ps.indexOf(p) + 1})`) : n);
    if (l.length <= (b - a + 1) * .4) out.push(...l);
  }
  return out;
}
const HOW = () => ({ tick: L('dấu tích', 'tick marks'), green: L('màu xanh', 'green marking'), red: L('màu đỏ', 'red marking'), yellow: L('chữ tô vàng', 'yellow highlight'), bold: L('chữ đậm', 'bold text'), text: L('chữ trong file', 'text in the file'), key: L('bảng đáp án', 'the answer key'), file: L('file đáp án', 'the answer file'), infer: L('lời giải', 'the solution'), hand: L('bạn nhập', 'your input') });
// File chỉ học một môn: tên file hoặc phần lớn số câu cho biết môn của những câu còn phân vân
const READING = { ethics: /guidance for standard|code of ethics|ethics and trust|gips/, quant: /probabilit|hypothesis|regression|time value|rates and return|statistical|sampling|simulation|portfolio math|big data|estimation|parametric/, econ: /business cycle|fiscal|monetary|geopolit|international trade|exchange rate|capital flow|aggregate output|market structure|demand and supply/, fsa: /income statement|balance sheet|cash flows?|inventor|long (term|lived) (asset|liabilit)|income tax|financial (report|analysis|statement)/, corp: /governance|working capital|capital (invest|structure|allocat)|business model|stakeholder|organi[sz]ational form/, equity: /market organi[sz]ation|security market ind|market efficiency|industry and compan|company analysis/, fixed: /yield|duration|convexity|credit|securiti[sz]ation|asset backed|mortgage|mbs|term structure/, deriv: /forward|futures|options?\b|swap|arbitrage|put call|binomial/, alts: /hedge fund|private (capital|equity|debt)|real estate|infrastructure|natural resource|digital asset|commodit/, pm: /risk and return|behavioral|risk management|portfolio (planning|management)|technical analysis/ };
function oneTopic(qs, name) {
  const nm = plain(name), hit = Object.keys(READING).filter(k => READING[k].test(nm)), g = guessName(name, 'cfa1').topic || (hit.length === 1 ? hit[0] : null), c = {}; for (const q of qs) c[q.topic] = (c[q.topic] || 0) + 1;
  const [t, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0], by = g && (c[g] || 0) >= qs.length * .4 ? g : qs.length >= 8 && n >= qs.length * .75 ? t : null; if (!by) return;
  for (const q of qs) if (q.guess && (by === g || !q.sure)) { q.topic = by; q.sure = true; }
}
function finish(r, level, file, name, py = '') { // py: năm của Practice Pack, để trống nếu là đề thi thử
  if (!r.qs.length && r.only) throw Error(L('File này chỉ có đáp án. Hãy thả thêm file đề bài rồi đọc lại.', 'This file only has answers. Add the question file and read again.'));
  if (!r.qs.length) throw Error(L('Không nhận ra câu hỏi nào. Câu hỏi cần đánh số (Câu 1, 1., Question 1) và phương án cần có A, B, C.', 'No questions recognised. Questions need numbers (Question 1, 1.) and options need A, B, C.'));
  mergeKeys(r.qs, r.keys || []); const inline = !r.fromAns && r.qs.some(q => q.answer !== null || q.ex);
  for (const q of r.qs) { q.essay = level === 'cfa3' && !q.options.length; q.stem = money(q.stem.trim()); q.options = q.options.map(o => money(o.trim())); q.ex = money((q.ex || '').trim()); if (q.why) q.why = q.why.map(money); if (q.v && !q.v.done) { q.v.text = money(q.v.text); q.v.done = 1; } }
  const cs = {}; for (const q of r.qs) cs[q.options.length] = (cs[q.options.length] || 0) + 1; const std = +Object.entries(cs).sort((a, b) => b[1] - a[1])[0][0];
  if (cs[std] >= r.qs.length * .8 && cs[std] > 4) for (const q of r.qs) if (!q.essay && q.options.length > 1 && q.options.length !== std) q.flag = [q.flag, L(`Câu này có ${q.options.length} phương án, các câu khác có ${std}`, `This question has ${q.options.length} options, the others have ${std}`)].filter(Boolean).join('. ');
  assignTopics(level, r.qs); const tagged = r.qs.filter(q => !q.guess), odd = tagged.filter(q => q.clash).length;
  if (r.pdf && odd >= 5 && odd > tagged.length * .3) { for (const q of tagged) q.topic = null; assignTopics(level, r.qs); } // nhãn môn trong PDF trái nội dung hàng loạt thì dựa vào nội dung
  if (level === 'cfa1') oneTopic(r.qs, name);
  const parts_ = py ? 1 : new Set(r.qs.map(q => q.part)).size, gv = level === 'cfa1' ? [] : r.qs.map((q, i) => q.v && q.v.id !== r.qs[i - 1]?.v?.id ? i : -1).filter(i => i >= 0), two = !py && (parts_ === 2 || r.qs.length === (level === 'cfa1' ? 180 : 88) || gv.length === 22);
  const perQ = level === 'cfa1' ? 1.5 : 3, first = parts_ === 2 ? r.qs.filter(q => q.part === r.qs[0].part).length : two ? (gv.length === 22 ? gv[11] : Math.ceil(r.qs.length / 2)) : r.qs.length, sets1 = gv.filter(i => i < first).length;
  IM = { set: py || name.match(/20(?:2[3-7])/)?.[0] || '2026', pk: !!py, qs: r.qs, level, file: r.pdf ? file : null, name: bareName(name) || name, src: r.pdf ? 'PDF' : file && !/\.txt$/i.test(name) ? 'Excel' : 'TXT', two, first, min: Math.max(1, sets1 ? sets1 * 12 : Math.round(first * perQ)), showSrc: !!r.pdf && !inline, tp: '', shown: 40, miss: missing(r.qs, r.total), ocr: r.ocr || 0, short: r.short, uniq: r.qs.every(q => q.n) && new Set(r.qs.map(q => q.n)).size === r.qs.length };
  if (/\.csv$/i.test(name)) IM.src = 'CSV';
}
const qNo = (q, i) => (IM.uniq ? q.n : i + 1); // giữ số câu của file để dễ đối chiếu
const impSteps = n => `<ol class="im-st" aria-label="${L('Các bước', 'Steps')}">${[L('Chọn file', 'Choose files'), L('Kiểm tra câu', 'Check'), L('Lưu và đăng', 'Save and publish')].map((t, i) => `<li class="${i + 1 < n ? 'done' : ''}" ${i + 1 === n ? 'aria-current="step"' : ''}><b>${i + 1 < n ? ico('check') : i + 1}</b>${t}</li>`).join('')}</ol>`;
function importPage() {
  if (!me) return `<h1>${L('Nhập câu hỏi', 'Import questions')}</h1><div class="card mt3" style="max-width:640px"><p>${L('Đăng nhập để tải đề PDF hoặc Excel và lưu vào danh sách đề của bạn.', 'Sign in to upload a PDF or Excel paper to your list.')}</p><button class="btn pri mt2" data-a="login">${L('Đăng nhập', 'Sign in')}</button></div>`;
  if (IM) return importCheck();
  if (BQ.length) return bulkPage();
  const py = ui.impY, use = (v, on, t, d) => `<button type="button" class="card im-u" data-a="impUse" data-v="${v}" aria-pressed="${on}"><b>${t}</b><span class="mut sm">${d}</span></button>`;
  return `<div class="row wrapx btw"><h1>${L('Nhập câu hỏi', 'Import questions')}</h1><button class="btn" data-a="go" data-v="guide">${ico('book-open')}${L('Hướng dẫn chuẩn bị file', 'File guide')}</button></div>${impSteps(1)}
  <form data-s="impRead" class="grid split mt3" novalidate><div class="card stack"><fieldset class="im-fs"><legend class="lab">${L('Câu hỏi này dùng cho', 'Use these questions for')}</legend><div class="grid g2" style="gap:10px">${use(py || '2026', !!py, 'Practice Pack', L('Học viên luyện từng câu, xem lời giải ngay', 'Practise one by one with instant solutions'))}${use('', !py, L('Đề thi thử', 'Mock exam'), L('Học viên thi có tính giờ', 'Timed exam'))}</div>
    ${py ? `<div class="row wrapx mt2" style="gap:8px" role="group" aria-label="${L('Năm', 'Year')}">${YEARS.map(y => `<button type="button" class="btn s ${y === py ? 'on' : ''}" data-a="impUse" data-v="${y}" aria-pressed="${y === py}">${y}</button>`).join('')}</div>` : ''}</fieldset>
    <label class="drop">${ico('upload')}<span class="b" style="display:block">${UPF.length ? L('Thả thêm file', 'Add more files') : L('Thả file đề và đáp án vào đây', 'Drop question and answer files here')}</span><span class="mut sm">${L('PDF, kể cả bản scan, Excel, CSV hoặc TXT', 'PDF, including scans, Excel, CSV or TXT')}</span><input type="file" name="f" multiple accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt" data-c="impPick"></label>
    ${UPF.length ? fileList() : ''}
    <details ${ui.impT ? 'open' : ''}><summary class="b sm">${L('Hoặc dán nội dung đề', 'Or paste the text')}</summary><textarea name="t" class="fld mt1" style="min-height:170px" data-i="impT" aria-label="${L('Nội dung đề', 'Paper text')}">${esc(ui.impT || '')}</textarea></details>
    <div><label class="lab" for="im-l">${L('Chương trình', 'Programme')}</label><select id="im-l" name="level" class="fld" data-c="impLv">${opt(openLevels().map(([k, l]) => [k, l.name]), ui.impLv || 'cfa1')}</select></div>
    <p class="err" role="alert"></p><p class="sm mut" id="im-st" role="status"></p><button class="btn pri full" id="im-go">${UPF.length > 1 ? L(`Đọc ${UPF.length} file`, `Read ${UPF.length} files`) : L('Đọc file', 'Read file')}</button></div>
  <div class="card"><h2>${L('Hệ thống đọc được gì?', 'What can be read?')}</h2><ul class="im-ok mt2">${[L('Câu hỏi, phương án, lời giải, bảng số liệu và hình', 'Questions, options, solutions, tables and figures'), L('Đáp án ghi bằng chữ, dấu tích, tô màu hoặc chữ đậm', 'Answers given as text, ticks, colour or bold'), L('Đáp án ở cuối file hoặc ở một file riêng', 'Answers at the end or in a separate file'), L('Câu nào thiếu đáp án sẽ được chỉ ra, không tự đoán', 'Missing answers are pointed out, never guessed')].map(t => `<li>${ico('check')}<span>${t}</span></li>`).join('')}</ul><h3 class="mt3">${L('Chưa có file?', 'No file yet?')}</h3><p class="mut sm mt1">${L('Tải mẫu, điền câu hỏi rồi thả vào ô bên cạnh.', 'Download a template, fill it in and drop it in the box.')}</p><div class="stack mt2"><button type="button" class="btn full" data-a="tplX">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level I</button><button type="button" class="btn full" data-a="tplL" data-v="cfa2">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level II</button><button type="button" class="btn full" data-a="tplL" data-v="cfa3">${ico('file-spreadsheet')}${L('Mẫu Excel', 'Excel template')} Level III</button><a class="btn full" href="files/mau-de-thi.pdf" download>${ico('file-text')}${L('Mẫu PDF', 'PDF sample')}</a></div></div></form>`;
}

/* ---------- Kiểm tra câu ---------- */
const noAns = q => !q.essay && q.stem && q.options.length > 1 && q.options.every(Boolean) && (q.answer === null || !(q.answer < q.options.length));
const imLists = () => ({ '': IM.qs, bad: IM.qs.filter(issue), noex: IM.qs.filter(q => !exOf(q)), flag: IM.qs.filter(q => q.flag), low: IM.level === 'cfa1' ? IM.qs.filter(topicAsk) : [] });
// "1, 2, 3, 7" thành "1–3, 7"
function spans(ns) { const o = []; for (const n of ns) { const l = o.at(-1); if (l && typeof n === 'number' && l[1] === n - 1) l[1] = n; else o.push([n, n]); } return o.map(([a, b]) => (a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', '); }
function importCheck() {
  const ls = imLists(), n = IM.qs.length, { bad, noex, flag, low } = ls; if (IM.tp in ls && IM.tp && !ls[IM.tp].length) IM.tp = '';
  const l = ls[IM.tp] || IM.qs.filter(q => q.topic === IM.tp), cnt = byTopic(IM.qs), tp = topics(IM.level).map(t => [t.id, t.name]), at = new Map(IM.qs.map((q, i) => [q, i])), blank = IM.qs.filter(noAns), broken = bad.length - blank.length;
  const tile = (k, v, t, c) => `<button class="card im-t ${v && c ? c : ''}" data-a="imTp" data-v="${k}" aria-pressed="${IM.tp === k}" ${v ? '' : 'disabled'}><b class="num">${v}</b><span>${t}</span></button>`;
  const how = {}; for (const q of IM.qs) if (q.how && q.answer !== null) how[HOW()[q.how]] = (how[HOW()[q.how]] || 0) + 1;
  return `<button class="link" data-a="imBack">← ${IM.bulk ? L('Giữ thay đổi, về danh sách đề', 'Keep changes, back to the list') : L('Chọn file khác', 'Choose another file')}</button><h1 class="mt1">${L('Kiểm tra câu hỏi', 'Check the questions')}</h1>${impSteps(2)}
  <div class="im-ts mt3">${tile('', n, L('câu đọc được', 'questions found'))}${tile('bad', bad.length, L('câu cần sửa', 'to fix'), 'bad')}${tile('low', low.length, L('câu cần xác nhận môn', 'Topics to confirm'), 'warn')}${tile('flag', flag.length, L('câu nên soát lại', 'to double-check'), 'warn')}${tile('noex', noex.length, L('câu thiếu lời giải', 'without a solution'), 'warn')}</div>
  ${bad.length ? '' : `<p class="note mt2">${L('Mọi câu đã có đáp án. Bạn xem lướt qua rồi lưu.', 'Every question has an answer. Skim through, then save.')}</p>`}
  ${IM.miss?.length ? `<div class="note warn mt2"><b>${L(`Chưa đọc được câu ${spans(IM.miss)}`, `Not read: question ${spans(IM.miss)}`)}</b><p class="sm mt1">${L('File đánh số các câu này nhưng nội dung không tách được. Bạn có thể nhập tay các câu còn thiếu.', 'The numbering includes them but their text could not be separated. You can type them in.')}</p><button class="btn s mt1" data-a="imAdd">${ico('plus')}${L('Thêm câu', 'Add a question')}</button></div>` : ''}
  ${blank.length ? `<section class="card im-fix mt2"><h2>${L(`${blank.length} câu chưa có đáp án`, `${blank.length} without an answer`)}</h2><p class="mut mt1">${IM.short ? L(`File bạn tải lên chỉ có đến trang ${IM.short.p} và bị cắt giữa phần lời giải. Lời giải câu ${IM.short.a}–${IM.short.b} không nằm trong file. Hãy tải bản PDF đầy đủ, hoặc thêm đáp án bằng một trong các cách dưới đây.`, `This file ends at page ${IM.short.p}, in the middle of the solutions. Solutions ${IM.short.a}–${IM.short.b} are not in it. Use the complete PDF, or add the answers below.`) + ' ' : ''}${L('Chưa có đáp án: câu', 'No answer yet: question')} ${spans(blank.map(q => qNo(q, at.get(q))))}.</p><div class="row wrapx mt2" style="gap:8px"><label class="btn pri">${ico('upload')}<span id="im-ast">${L('Thêm file đáp án', 'Add an answer file')}</span><input type="file" class="im-hid" multiple accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt" data-c="impAns"></label><button class="btn" data-a="imKeys">${ico('keyboard')}${L('Gõ nhanh đáp án', 'Type answers')}</button><button class="btn" data-a="imTp" data-v="bad">${L('Chọn từng câu', 'One by one')}</button></div></section>` : ''}
  ${broken ? `<p class="note warn mt2">${L(`${broken} câu thiếu đề bài hoặc phương án. Bấm bút chì ở câu đó để điền nốt.`, `${broken} questions miss text or options. Use the pencil to complete them.`)}</p>` : ''}
  <details class="card mt2" ${innerWidth > 760 ? 'open' : ''}><summary class="b">${L('Đến nhanh một câu', 'Jump to a question')}</summary><div class="im-n mt2">${IM.qs.map((q, i) => { const c = issue(q) ? 'bad' : q.flag || (IM.level === 'cfa1' && topicAsk(q)) ? 'warn' : ''; return `<button class="${c}" data-a="imJump" data-v="${i}" aria-label="${L('Câu', 'Question')} ${qNo(q, i)}${c ? ', ' + (c === 'bad' ? L('cần sửa', 'to fix') : L('nên soát', 'to check')) : ''}">${qNo(q, i)}</button>`; }).join('')}</div>${Object.keys(how).length ? `<p class="mut sm mt2">${L('Đáp án lấy từ', 'Answers come from')} ${Object.entries(how).map(([k, v]) => `${k} (${v} ${L('câu', v > 1 ? 'questions' : 'question')})`).join(', ')}.${IM.ocr ? ' ' + L('File là bản scan nên hãy đối chiếu kỹ chữ và số.', 'This is a scan, so compare words and numbers carefully.') : ''}</p>` : ''}</details>
  <div class="card mt2"><div class="row wrapx btw"><h2>${L('Môn học', 'Topics')}</h2><span class="row wrapx" style="gap:8px">${low.length ? `<button class="btn s" data-a="imKeep">${L(`Đồng ý môn gợi ý cho ${low.length} câu`, `Accept ${low.length} suggested Topics`)}</button>` : ''}<select class="fld im-all" data-c="imAll" aria-label="${L('Đặt mọi câu vào một môn', 'Set one Topic for all')}">${opt([['', L('Đặt mọi câu vào môn…', 'Set all to…')], ...topics(IM.level).filter(t => t.weight[1]).map(t => [t.id, t.name])], '')}</select></span></div><div class="row wrapx mt2" style="gap:6px"><button class="btn s ${IM.tp ? '' : 'on'}" data-a="imTp" data-v="">${L('Tất cả', 'All')} (${n})</button>${topics(IM.level).map(t => [t, cnt.find(c => c.id === t.id)?.n || 0]).filter(([, k]) => k).map(([t, k]) => `<button class="btn s ${IM.tp === t.id ? 'on' : ''}" data-a="imTp" data-v="${t.id}">${t.short || t.name} (${k})</button>`).join('')}</div></div>
  <div class="grid split mt3 im-g"><div class="card list">${IM.tp === 'bad' ? `<div class="row wrapx btw" style="padding:12px 18px"><b>${L(`${bad.length} câu cần sửa`, `${bad.length} to fix`)}</b><button class="btn s dan" data-a="imDrop">${L(`Bỏ ${bad.length} câu này`, `Remove these ${bad.length}`)}</button></div>` : ''}${l.slice(0, IM.shown).map(q => imRow(q, at.get(q), tp)).join('')}
  ${l.length > IM.shown ? `<div style="padding:14px 18px"><button class="btn full" data-a="imMore">${L(`Xem thêm (${l.length - IM.shown} câu)`, `Show more (${l.length - IM.shown})`)}</button></div>` : ''}</div>${imForm(n - bad.length)}</div>`;
}
function imRow(q, i, tp) {
  const e = issue(q), ib = (a, v, ic, t, c = '') => `<button class="btn ic ${c}" data-a="${a}" data-v="${v}" title="${t}" aria-label="${t}">${ico(ic)}</button>`;
  return `<div class="iq" id="iq-${i}"><div class="row wrapx btw"><b>${L('Câu', 'Question')} ${qNo(q, i)}</b><span class="row" style="gap:6px"><select class="fld sm" style="width:auto;min-height:36px;padding:4px 8px" data-c="imTopic" data-v="${i}" aria-label="Topic">${opt(tp, q.topic)}</select>${IM.file && q.page ? ib('imSrc', q.page, 'file-text', L('Xem trang gốc', 'View original page')) + (q.img || q.head?.y === undefined ? '' : ib('imFig', i, 'image-plus', L('Kèm hình cắt từ PDF', 'Attach the figure from the PDF'))) : ''}${ib('imEdit', i, 'pencil', L('Sửa', 'Edit'))}${ib('imDel', i, 'trash-2', L('Xóa', 'Delete'), 'dan')}</span></div>${topicPick(q, i, IM.level)}
    ${e || q.flag ? `<p class="sm b mt1" style="color:var(--warnink)">${esc([e, q.flag].filter(Boolean).join('. '))}</p>` : ''}${q.v ? `<details class="sm mt1"><summary>${L('Tình huống', 'Case')}</summary><p class="mut">${tex(q.v.text)}</p></details>` : ''}<div class="mt1">${stemOf(q)}</div>${q.img ? `<button class="link sm" data-a="imNoFig" data-v="${i}">${L('Bỏ hình này', 'Remove this figure')}</button>` : ''}${q.options.map((o, j) => `<button class="opt ${q.answer === j ? 'ok' : ''}" data-a="imAns" data-v="${i}|${j}" aria-pressed="${q.answer === j}"><span class="k">${letter(j)}</span><span class="grow">${tex(o)}</span>${q.answer === j ? ico('check') : ''}</button>`).join('')}${exOf(q) ? `<details class="sm mt1"><summary>${L('Lời giải', 'Solution')}</summary><p class="mut">${tex(exOf(q))}</p></details>` : ''}</div>`;
}
function imForm(ok) {
  return `<form data-s="impSave" class="card stack im-s" novalidate><h2>${IM.pk ? L('Lưu gói câu', 'Save the pack') : L('Cài đặt đề', 'Paper settings')}</h2><div><label class="lab" for="is-n">${IM.pk ? L('Tên gói câu', 'Pack name') : L('Tên đề', 'Name')}</label><input id="is-n" name="name" class="fld" value="${esc(IM.name)}" data-i="imSet"></div>${setField()}
  ${IM.pk ? `<div><label class="lab" for="is-m">${L('Số phút khi làm tính giờ', 'Minutes when timed')}</label><input id="is-m" name="min" type="number" min="1" max="600" class="fld" value="${IM.min}" data-i="imSet"></div>` : `<div class="grid g2"><div><label class="lab" for="is-s">${L('Số phiên', 'Sessions')}</label><select id="is-s" name="two" class="fld" data-c="imTwo">${opt([['', '1'], ['1', '2']], IM.two ? '1' : '')}</select></div><div><label class="lab" for="is-m">${L('Phút mỗi phiên', 'Minutes each')}</label><input id="is-m" name="min" type="number" min="1" max="600" class="fld" value="${IM.min}" data-i="imSet"></div></div>`}
  ${IM.two ? `<div><label class="lab" for="is-f">${L('Số câu của phiên 1', 'Questions in session 1')}</label><input id="is-f" name="first" type="number" class="fld" min="1" max="${IM.qs.length - 1}" value="${IM.first}" data-i="imSet"></div>` : ''}${IM.bulk ? '' : audience().replace('value="free" selected', 'value="free"').replace('value="pro"', 'value="pro" selected')}
  ${IM.file ? `<label class="row" style="align-items:flex-start"><input type="checkbox" name="showSrc" ${IM.showSrc ? 'checked' : ''} data-i="imSet" style="width:20px;height:20px;flex:none;margin-top:3px"><span>${L('Cho mở trang PDF gốc khi thi', 'Allow the original page during the exam')}<span class="mut sm" style="display:block">${L('Tắt nếu trang đề có in đáp án.', 'Turn off if the page shows answers.')}</span></span></label>` : ''}
  <p class="err" role="alert"></p>${IM.bulk ? `<button type="button" class="btn pri full" data-a="imBack">${L('Xong, về danh sách đề', 'Done, back to the list')}</button>` : `<button class="btn pri full" name="go" value="pub" ${ok ? '' : 'disabled'}>${GHTOKEN ? L('Lưu và đăng lên website', 'Save and publish') : L('Lưu và sang bước đăng', 'Save, then publish')}</button><button class="btn full" name="go" value="1" ${ok ? '' : 'disabled'}>${L('Lưu và làm thử trước', 'Save and try it first')}</button><button class="btn full" name="go" value="" ${ok ? '' : 'disabled'}>${L('Chỉ lưu', 'Save only')}</button>`}</form>`;
}
function saveExam(d) {
  const id = uid('e'), aud = audOf(d.aud), ids = IM.qs.map((_, i) => `${id}-${i + 1}`), n = IM.qs.length, first = IM.two ? +d.first : n;
  const old = [db.exams.length, Object.keys(db.custom).length];
  IM.qs.forEach((q, i) => { db.custom[ids[i]] = { id: ids[i], exam: id, owner: me.id, shared: aud.shared, level: IM.level, topic: q.topic, los: q.los || '', difficulty: q.diff || 'medium', is_free: aud.free, stem: q.stem, options: q.options.map((text, j) => ({ text, ...(q.why?.[j] ? { why: { vi: q.why[j], en: q.why[j] } } : {}) })), answer: q.essay ? null : q.answer, ...(q.essay ? { type: 'essay', points: Math.min(20, q.pts || +(q.stem.match(/\((\d{1,2})\s*(?:points?|marks?|điểm)\)/i)?.[1] || 4)), model: { vi: q.ex, en: '' } } : {}), ...(q.ex ? { explanation: { vi: q.ex, en: '' } } : {}), ...(q.v ? { vignette: q.v.text, group: id + q.v.id } : {}), ...(q.img && IMG_OK.test(q.img) ? { img: q.img } : {}), ...(IM.file ? { file: id, page: q.page } : {}) }; });
  const mk = l => ({ min: +d.min, ids: l });
  db.exams.push({ id, name: d.name.trim(), level: IM.level, owner: me.id, set: d.set || '', ...(IM.pk && YEARS.includes(d.set) ? { pk: true, tp: pkTopic(IM.qs) } : {}), ...aud, sessions: IM.two ? [mk(ids.slice(0, first)), mk(ids.slice(first))] : [mk(ids)], breakMin: IM.two ? 30 : 0, src: `${IM.src}, ${me.name}`, file: IM.file ? id : null, showSrc: !!d.showSrc, ts: Date.now() });
  if (!save()) { db.exams.length = old[0]; ids.forEach(k => delete db.custom[k]); return null; }
  return id;
}

/* ================= HƯỚNG DẪN ================= */
function guide() {
  const card = (t, h) => `<section class="card mt2"><h2 style="margin-bottom:12px">${t}</h2>${h}</section>`;
  return `<div class="guide" style="max-width:860px"><h1>${L('Hướng dẫn nhập file', 'File import guide')}</h1><p class="mut mt1">${L('Từ file PDF hoặc Excel đến phòng thi trong bốn bước.', 'From PDF or Excel to the exam room in four steps.')}</p>
  ${card(L('Bốn bước nhập đề', 'Four steps'), `<ol>${[L('Đăng nhập, mở <b>Thi thử</b> và bấm <b>Tải đề PDF, Excel</b>. Với Practice Pack, mở năm cần thêm rồi bấm <b>Thêm gói câu</b>.', 'Sign in, open <b>Mock exams</b> and click <b>Upload PDF or Excel</b>. For a Practice Pack, open the year and click <b>Add questions</b>.'), L('Thả file đề vào ô. Nếu đáp án ở file khác, thả chung vào ô đó, hệ thống tự ghép. Bấm <b>Đọc file</b>.', 'Drop the paper in the box. If answers are in another file, drop it in the same box and it is matched for you. Click <b>Read file</b>.'), L('Xem các câu được đánh dấu. Câu thiếu đáp án: thêm file đáp án, bấm <b>Gõ nhanh đáp án</b>, hoặc bấm vào phương án đúng.', 'Look at the marked questions. For missing answers, add an answer file, use <b>Type answers</b>, or click the correct option.'), L('Đặt tên, chọn số phiên và số phút. Bấm <b>Lưu và đăng lên website</b>, hoặc <b>Lưu và thi thử trước</b> để tự kiểm tra.', 'Set the name, sessions and minutes. Click <b>Save and publish</b>, or <b>Save and try it first</b>.')].map(x => `<li>${x}</li>`).join('')}</ol><button class="btn pri mt2" data-a="go" data-v="import">${L('Tải đề lên', 'Upload a paper')}</button>`)}
  ${card(L('File Excel: mỗi hàng là một câu', 'Excel: one question per row'), `<div class="scroll"><table style="min-width:640px"><thead><tr><th>${L('Câu hỏi', 'Question')}</th><th>A</th><th>B</th><th>C</th><th>${L('Đáp án', 'Answer')}</th><th>${L('Giải thích', 'Explanation')}</th><th>Topic</th></tr></thead><tbody><tr><td>If yields rise, bond prices will:</td><td>fall</td><td>rise</td><td>not change</td><td>A</td><td>Giá đi ngược lợi suất.</td><td>Fixed Income</td></tr></tbody></table></div><p class="mt2">${L('Bắt buộc có <b>Câu hỏi, A, B, Đáp án</b>. Có thể thêm C, D, Giải thích (hoặc Giải thích A, Giải thích B, Giải thích C), Topic, LOS, Độ khó, Tình huống, Phiên, Nguồn đáp án, Ghi chú. Thứ tự cột không quan trọng, tên cột tiếng Việt hay tiếng Anh đều được.', '<b>Question, A, B, Answer</b> are required. Optional: C, D, Explanation, Topic, LOS, Difficulty, Vignette, Session. Column order does not matter.')}</p><button class="btn mt2" data-a="tplX">${ico('file-spreadsheet')}${L('Tải mẫu Excel', 'Excel template')}</button>`)}
  ${card(L('Đề Level II và Level III', 'Level II and Level III papers'), `<ul><li>${L('Chọn đúng <b>Chương trình</b> trước khi đọc file.', 'Choose the right <b>Programme</b> before reading the file.')}</li><li>${L('Các câu chung một tình huống: dán cùng một đoạn văn vào cột <b>Tình huống</b>. Bảng số liệu viết mỗi hàng một dòng dạng <code>|Năm|EPS|</code>.', 'Questions that share a case use the same text in the <b>Vignette</b> column. Write tables one row per line, such as <code>|Year|EPS|</code>.')}</li><li>${L('Câu tự luận Level III: để trống A, B, C, ghi đáp án mẫu vào <b>Giải thích</b> và số điểm vào <b>Điểm</b>. Câu tự luận chỉ nhập được bằng Excel.', 'Level III written questions: leave A, B and C empty, put the model answer in <b>Explanation</b> and the marks in <b>Points</b>. Written questions need Excel.')}</li><li>${L('Cột <b>Phiên</b> ghi 1 hoặc 2. Mỗi phiên đủ 11 tình huống thì web tự đặt 132 phút.', 'Put 1 or 2 in <b>Session</b>. With 11 sets per session, the time is set to 132 minutes.')}</li></ul><div class="row wrapx mt2"><button class="btn" data-a="tplL" data-v="cfa2">${ico('file-spreadsheet')}${L('Tải mẫu Level II', 'Level II template')}</button><button class="btn" data-a="tplL" data-v="cfa3">${ico('file-spreadsheet')}${L('Tải mẫu Level III', 'Level III template')}</button></div>`)}
  ${card(L('File PDF: viết theo dạng này', 'PDF: use this layout'), `<pre class="ex">Câu 1. If yields rise, bond prices will most likely:
A. fall.
B. rise.
C. not change.
Đáp án: A
Giải thích: Giá trái phiếu đi ngược lợi suất.

Câu 2. ...</pre><p class="mt2">${L('Cũng nhận "Question 1", "1." và "1)". Đáp án có thể ghi dưới mỗi câu, đánh dấu ✓, tô xanh, viết dạng <b>A. Correct because…</b>, để ở file riêng, hoặc gom ở cuối dưới dòng <b>ĐÁP ÁN</b> hay <b>ANSWER KEY</b>:', '"Question 1", "1." and "1)" also work. Answers can follow each question, be ticked ✓ or marked green, read <b>A. Correct because…</b>, sit in a separate file, or come at the end under <b>ANSWER KEY</b>:')}</p><pre class="ex mt1">ĐÁP ÁN
1. A   2. C   3. B</pre><p class="mt2">${L('Nhóm câu dùng chung tình huống: đặt dòng <b>Câu 13-15 dựa trên tình huống sau:</b> phía trên đoạn văn.', 'For a shared case, put <b>Questions 13-15 relate to the following:</b> above the text.')}</p><a class="btn mt2" href="files/mau-de-thi.pdf" download>${ico('file-text')}${L('Tải mẫu PDF', 'PDF sample')}</a>`)}
  ${card(L('Tải tài liệu CFA theo 10 môn', 'Upload materials for the 10 Topics'), `<ol><li>${L('Mở <b>Tài liệu</b> và thả nhiều file PDF vào ô trên cùng.', 'Open <b>Library</b> and drop your PDFs into the box at the top.')}</li><li>${L('Hệ thống đọc tên file và vài trang đầu để đề xuất môn và loại. Sửa lại dòng nào sai, rồi bấm <b>Lưu tất cả</b>.', 'File names and first pages are used to suggest a Topic and type. Correct any row, then press <b>Save all</b>.')}</li><li>${L('Bấm <b>Đọc</b> để mở và ghi chú theo trang. Với file bộ câu hỏi, bấm <b>Tách câu hỏi</b> để đưa vào phòng thi.', 'Press <b>Read</b> to open and annotate. For question banks, press <b>Extract questions</b> to build a mock.')}</li></ol><button class="btn mt2" data-a="go" data-v="library">${L('Mở tủ tài liệu', 'Open the library')}</button>`)}  ${card(L('Khi file không đọc đúng', 'If a file is not read correctly'), `<ul><li><b>${L('Báo là ảnh scan.', 'Reported as a scan.')}</b> ${L('Hệ thống tự nhận dạng chữ tiếng Anh, mất khoảng một phút cho mỗi đề. Bản scan mờ dễ sai số, nên hãy đối chiếu với trang gốc.', 'English text is recognised automatically, in about a minute per paper. Faint scans can misread numbers, so compare with the original page.')}</li><li><b>${L('Bảng hoặc công thức bị rối.', 'Tables or formulas are scrambled.')}</b> ${L('Bấm nút hình ở câu đó để kèm ảnh cắt từ PDF.', 'Click the picture button on that question to attach a crop from the PDF.')}</li><li><b>${L('Hai câu bị dính nhau hoặc thiếu câu.', 'Questions merged or missing.')}</b> ${L('Trang kiểm tra ghi rõ thiếu câu số mấy. Bấm <b>Thêm câu</b> để nhập tay, hoặc dùng mẫu Excel với đề phức tạp.', 'The check page lists missing numbers. Use <b>Add a question</b>, or the Excel template for complex papers.')}</li></ul>`)}
  <p class="note warn mt2">${L('Đề vừa lưu chỉ nằm trong trình duyệt này. Muốn học viên thấy, mở <b>Quản trị, Đăng đề</b> rồi bấm <b>Đăng lên website</b>.', 'A saved paper stays in this browser. To show it to students, open <b>Admin, Publish papers</b> and press <b>Publish to the site</b>.')}</p></div>`;
}

/* ================= SỰ KIỆN ================= */
const keepScroll = fn => { const y = scrollY; fn(); render(); scrollTo(0, y); };
// "1A 2C 3B" hoặc "ACBB…" hoặc một cột chữ cái dán từ Excel
function parseKeys(t, from) {
  const p = [...t.matchAll(/(\d{1,3})\s*[.):,\-–]?\s*[([]?([A-F])(?![\p{L}])/giu)].map(m => [+m[1], m[2].toUpperCase()]); if (p.length) return p.map(([n, a]) => ({ n, a }));
  const s = t.replace(/[\s,;.|\-–]+/g, ''); return /^[A-F]+$/i.test(s) ? [...s.toUpperCase()].map((a, k) => ({ i: from + k, a })) : [];
}
Object.assign(A, {
  // Mẫu có ô chọn 10 môn nên là file dựng sẵn, không tạo trong trình duyệt
  tplX() { const a = document.createElement('a'); a.href = 'files/mau-de-thi.xlsx?v=20'; a.download = 'mau-de-thi.xlsx'; a.click(); },
  impUse(v) { ui.impY = v; render(); }, upDel(v) { UPF.splice(+v, 1); render(); },
  imBack() { const drop = () => { IM = null; render(); scrollTo(0, 0); }; if (!IM || IM.bulk || !IM.touched) return drop(); ask(L('Bỏ các câu đã sửa?', 'Discard your edits?'), L('Những chỗ bạn vừa sửa chưa được lưu. File gốc trên máy vẫn còn.', 'Your edits are not saved yet. The original file is kept.'), L('Bỏ và chọn file khác', 'Discard'), drop, true); },
  imTp(v) { IM.tp = v; IM.shown = 40; keepScroll(() => {}); if (v) $('.im-g')?.scrollIntoView({ block: 'start' }); }, imMore() { IM.shown += 60; keepScroll(() => {}); },
  imJump(v) { const i = +v, q = IM.qs[i], l = imLists()[IM.tp] || IM.qs.filter(x => x.topic === IM.tp); if (!l.includes(q)) IM.tp = ''; const k = IM.tp ? l.indexOf(q) : i; if (k >= IM.shown) IM.shown = k + 20; render(); const e = $('#iq-' + i); if (e) { e.scrollIntoView({ block: 'center' }); e.classList.add('hit'); } },
  imDrop() { const n = IM.qs.filter(issue).length; ask(L(`Bỏ ${n} câu cần sửa?`, `Remove ${n} questions?`), L(`Còn lại ${IM.qs.length - n} câu đã đủ đáp án.`, `${IM.qs.length - n} complete questions remain.`), L('Bỏ các câu này', 'Remove'), () => { imQs(IM.qs.filter(q => !issue(q))); IM.tp = ''; IM.touched = true; if (!IM.qs.length) IM = null; render(); }, true); },
  imDel(v) { const q = IM.qs[+v]; keepScroll(() => { imQs(IM.qs.filter(x => x !== q)); IM.touched = true; if (!IM.qs.length) IM = null; }); },
  imAns(v) { const [i, j] = v.split('|').map(Number); keepScroll(() => { IM.qs[i].answer = j; IM.qs[i].how = 'hand'; IM.touched = true; }); },
  imKeep() { keepScroll(() => { for (const q of IM.qs.filter(topicAsk)) setTopic(q, q.topic); IM.touched = true; }); },
  imNoFig(v) { keepScroll(() => { IM.qs[+v].img = null; IM.touched = true; }); },
  async imFig(v, b) { const q = IM.qs[+v]; b.disabled = true; try { const pdf = await openPdf(await IM.file.arrayBuffer()); try { q.img = await cropPdf(pdf, stemBox(q)); } finally { pdf.destroy(); } keepScroll(() => { IM.touched = true; }); } catch (e) { console.warn(e); b.disabled = false; toast(L('Không cắt được hình ở câu này.', 'Could not crop a figure for this question.')); } },
  imKeys() { const k = IM.qs.findIndex(noAns); modal(`${mhead(L('Gõ nhanh đáp án', 'Type answers'))}<form data-s="imKeys" class="stack" novalidate><p class="mut">${L('Viết số câu kèm chữ cái, ví dụ <b>43A 44C 45B</b>. Hoặc chỉ viết chữ cái theo thứ tự, ví dụ <b>ACBBA</b>, hoặc dán một cột từ Excel.', 'Write numbers with letters, such as <b>43A 44C 45B</b>. Or letters in order, such as <b>ACBBA</b>, or paste a column from Excel.')}</p><div><label class="lab" for="ik-t">${L('Đáp án', 'Answers')}</label><textarea id="ik-t" name="t" class="fld" style="min-height:130px" autocomplete="off" spellcheck="false"></textarea></div><div><label class="lab" for="ik-f">${L('Nếu chỉ viết chữ cái, bắt đầu từ câu', 'Letters only: start at question')}</label><input id="ik-f" name="from" class="fld" style="max-width:120px" type="number" min="1" value="${k < 0 ? qNo(IM.qs[0], 0) : qNo(IM.qs[k], k)}"></div><p class="err" role="alert"></p><button class="btn pri full">${L('Điền đáp án', 'Fill in')}</button></form>`, 520); },
  imAdd() { imModal({ stem: '', options: [], ex: '', answer: null }, 'new', L('Thêm câu', 'Add a question'), IM.miss?.find(n => typeof n === 'number') || Math.max(0, ...IM.qs.map(q => q.n || 0)) + 1); },
  async imSrc(v) { await Files.put('tmp', IM.file); showPage('tmp', +v); },
  imEdit(v) { imModal(IM.qs[+v], v, L('Sửa câu', 'Edit question') + ' ' + qNo(IM.qs[+v], +v)); },
  exDel(v) { const e = db.exams.find(x => x.id === v && x.owner === ownerId()); if (!e) return; ask(L('Xóa đề này?', 'Delete this paper?'), L(`"${esc(e.name)}" sẽ bị xóa khỏi danh sách. Kết quả các lần thi trước vẫn còn.`, `"${esc(e.name)}" will be removed. Past results are kept.`), L('Xóa', 'Delete'), async () => { db.exams = db.exams.filter(x => x !== e); db.deleted.push(...e.sessions.flatMap(s => s.ids)); if (X.saved()?.k.includes(v)) LS.del(X.key()); save(); buildBank(); if (!db.attempts.some(a => a.examKey === v)) await Files.del(v).catch(() => {}); render(); toast(L('Đã xóa.', 'Deleted.')); }, true); }
});
function imModal(q, v, title, no) {
  const u = s => esc(String(s || '').replace(/\\\$/g, '$'));
  modal(`${mhead(title)}<form data-s="imEdit" data-v="${v}" class="stack" novalidate>${no ? `<div><label class="lab" for="ie-n">${L('Số câu', 'Number')}</label><input id="ie-n" name="n" type="number" min="1" class="fld" style="max-width:120px" value="${no}"></div>` : ''}<div><label class="lab" for="ie-s">${L('Câu hỏi', 'Question')}</label><textarea id="ie-s" name="stem" class="fld" style="min-height:120px">${u(q.stem)}</textarea><p class="mut sm mt1">${L('Bảng số liệu: mỗi hàng một dòng, dạng', 'Tables: one row per line, as')} <code>|Year|EPS|</code></p></div><p class="lab">${L('Phương án, chấm tròn vào đáp án đúng', 'Options, mark the correct one')}</p>${[0, 1, 2, 3, 4].map(i => `<div class="row"><input type="radio" name="answer" value="${i}" ${q.answer === i ? 'checked' : ''} aria-label="${L('Đáp án đúng', 'Correct answer')} ${letter(i)}" style="width:20px;height:20px"><b>${letter(i)}</b><input class="fld" name="o${i}" value="${u(q.options[i] || '')}" aria-label="${L('Phương án', 'Option')} ${letter(i)}"></div>${q.why ? `<input class="fld sm" name="w${i}" value="${u(q.why[i] || '')}" placeholder="${L('Giải thích', 'Explanation')} ${letter(i)}" aria-label="${L('Giải thích', 'Explanation')} ${letter(i)}">` : ''}`).join('')}<div><label class="lab" for="ie-e">${L('Lời giải', 'Solution')}</label><textarea id="ie-e" name="ex" class="fld">${u(q.ex)}</textarea></div><p class="err" role="alert"></p><button class="btn pri full">${L('Lưu', 'Save')}</button></form>`, 640);
}
function imQs(l) { const cut = IM.two ? IM.qs[+IM.first] : null, at = cut ? l.indexOf(cut) : -1; IM.qs = l; if (IM.two) IM.first = Math.max(1, Math.min(at > 0 ? at : +IM.first, l.length - 1)); }
Object.assign(C, {
  impPick(e) { for (const f of e.files) if (!UPF.some(x => x.f.name === f.name && x.f.size === f.size)) UPF.push({ f, role: roleOf(f.name) }); render(); }, upRole(e) { UPF[+e.dataset.v].role = e.value; render(); }, impLv(e) { ui.impLv = e.value; },
  async impAns(e) {
    const s = $('#im-ast'), st = t => { if (s.isConnected) s.textContent = t; }, im = IM, files = [...e.files].sort(byFile); if (!files.length) return; const n0 = im.qs.filter(noAns).length;
    try { for (const f of files) applyAnswers(im, await readAny(f, im.level, st)); if (IM !== im) return; for (const q of im.qs) { q.ex = money(q.ex || ''); if (q.why) q.why = q.why.map(money); } im.touched = true; const d = n0 - im.qs.filter(noAns).length; keepScroll(() => {}); toast(d ? L(`Đã thêm đáp án cho ${d} câu.`, `Answers added to ${d} questions.`) : L('File này không có đáp án khớp với các câu còn thiếu.', 'This file has no answers for the missing questions.')); }
    catch (x) { console.warn(x); st(L('Thêm file đáp án', 'Add an answer file')); e.value = ''; toast(x.message); }
  },
  imAll(e) { const t = e.value; if (!t) return; keepScroll(() => { IM.qs.forEach(q => setTopic(q, t)); IM.tp = ''; IM.touched = true; }); toast(L(`Đã đặt ${IM.qs.length} câu vào ${topicOf(IM.level, t).name}.`, `${IM.qs.length} questions set to ${topicOf(IM.level, t).name}.`)); },
  imTopic(e) { const q = IM.qs[+e.dataset.v]; keepScroll(() => { setTopic(q, e.value); IM.touched = true; }); }, imPk(e) { IM.pk = !!e.value; if (IM.pk) { if (!YEARS.includes(IM.set)) IM.set = '2026'; if (IM.two) { IM.two = false; IM.min *= 2; } } keepScroll(() => {}); }, imTwo(e) { IM.two = !!e.value; if (IM.two) { IM.first = Math.ceil(IM.qs.length / 2); IM.min = Math.max(1, Math.round(IM.min / 2)); } else IM.min *= 2; keepScroll(() => {}); }
});
Object.assign(I, { imSet(e) { IM[e.name] = e.type === 'checkbox' ? e.checked : e.value; }, impT(e) { ui.impT = e.value; } });
async function imStore(d, f, by) {
  const file = IM.file, id = saveExam(d); if (!id) return; if (!await Store.flush()) { dropExam(id); return err(f, L('Máy đã hết chỗ lưu đề. Hãy dọn bớt ổ đĩa rồi lưu lại.', 'There is no room left on this device. Free some disk space, then save again.')); } navigator.storage?.persist?.();
  if (file) try { await Files.put(id, file); } catch (e) { db.exams.at(-1).file = null; db.exams.at(-1).showSrc = false; for (const k in db.custom) if (db.custom[k].exam === id) delete db.custom[k].file; save(); toast(L('Đã lưu đề, nhưng không đủ chỗ lưu file PDF gốc.', 'Saved, but there was no room for the source PDF.')); }
  const pk = IM.pk; ui.impY = ui.impT = ''; UPF = []; buildBank(); IM = null; ui.msrc = 'all'; if (!pk) go('mocks'); if (by === 'pub') { ui.pub[id] = true; go('admin/publish'); if (GHTOKEN && KEYPAIR) setTimeout(() => A.pubGo(), 300); else toast(L('Đã lưu đề trên máy này. Bấm đăng để học viên thấy.', 'Saved on this device. Publish it so students can see it.')); } else if (by) { if (pk) go('practice/nam/' + d.set); A.mock(id); } else { go('admin/publish'); toast(L('Đã lưu đề trên máy này. Đăng lên website để học viên thấy.', 'Saved on this device. Publish it so students can see it.')); }
}
Object.assign(S, {
  async impRead(d, f) {
    const b = $('#im-go'), st = t => { const e = $('#im-st'); if (e) e.textContent = t; }, py = ui.impY; err(f, ''); if (!UPF.length && !d.t.trim()) return err(f, L('Hãy chọn một file đề hoặc dán nội dung.', 'Choose a paper or paste the text.'));
    b.disabled = true; b.setAttribute('aria-busy', 'true'); ui.level = d.level;
    try {
      const gs = UPF.length ? pickGroups(UPF) : [], g = gs[0], want = d.level; if (gs.length > 1) { UPF = []; return bulkRead(gs, d.level); }
      const { r, level } = await readFit(async lv => (g ? readGroup(g.files, g.ans, lv, st) : { ...parseText(textLines(d.t), lv) }), want); ui.level = level; if (want !== level) toast(L('Đề không có tình huống nên được xếp vào Level I.', 'This paper has no cases, so it was placed in Level I.'));
      if (!f.isConnected && parts()[0] !== 'import') return; finish(r, level, g?.files[0], g ? g.name + '.' + g.files[0].name.split('.').pop() : py ? `Practice Pack ${py}` : L('Đề dán tay', 'Pasted paper'), py); render(); scrollTo(0, 0);
    } catch (e) { console.warn(e); err(f, e.message); st(''); b.disabled = false; b.removeAttribute('aria-busy'); }
  },
  imKeys(d, f) {
    const at = IM.uniq ? IM.qs.findIndex(q => q.n === +d.from) : +d.from - 1, l = parseKeys(d.t, Math.max(0, at)); if (!l.length) return err(f, L('Chưa đọc được đáp án. Hãy viết như 43A 44C, hoặc ACBBA.', 'No answers recognised. Write them like 43A 44C, or ACBBA.')); if (at < 0 && l[0].i !== undefined) return err(f, L('Không có số câu bắt đầu này.', 'That starting number does not exist.'));
    const miss = []; let n = 0; for (const k of l) { const q = k.i !== undefined ? IM.qs[k.i] : IM.uniq ? IM.qs.find(x => x.n === k.n) : IM.qs[k.n - 1], j = k.a.charCodeAt(0) - 65; if (!q || j >= q.options.length) { miss.push((k.n || '') + k.a); continue; } q.answer = j; q.how = 'hand'; n++; }
    IM.touched = true; closeModal(); keepScroll(() => {}); toast(L(`Đã điền ${n} đáp án.`, `${n} answers filled in.`) + (miss.length ? ' ' + L(`Không dùng được: ${miss.slice(0, 8).join(', ')}.`, `Not used: ${miss.slice(0, 8).join(', ')}.`) : ''));
  },
  imEdit(d, f) {
    const add = f.dataset.v === 'new', o = [0, 1, 2, 3, 4].map(i => d['o' + i].trim()); while (o.length && !o.at(-1)) o.pop(); if (!d.stem.trim() || o.length < 2 || o.some(x => !x)) return err(f, L('Cần nội dung câu hỏi và ít nhất hai phương án liền nhau.', 'A question and at least two consecutive options are required.'));
    const n = +d.n; if (add && (!(n >= 1) || (IM.uniq && IM.qs.some(q => q.n === n)))) return err(f, L('Số câu này đã có hoặc chưa hợp lệ.', 'This number is taken or invalid.'));
    const q = add ? { n, part: 1, options: [], answer: null, ex: '', guess: true } : IM.qs[+f.dataset.v]; q.stem = money(d.stem.trim()); q.options = o.map(money); q.ex = money(d.ex.trim()); q.flag = ''; if (q.why) { q.why = o.map((_, i) => money((d['w' + i] || '').trim())); if (!q.why.some(Boolean)) q.why = null; } q.answer = d.answer !== undefined && +d.answer < o.length ? +d.answer : null; q.how = 'hand';
    if (add) { assignTopics(IM.level, [q]); const k = IM.uniq ? IM.qs.findIndex(x => x.n > n) : -1, l = [...IM.qs]; q.part = (IM.qs[k < 0 ? l.length - 1 : k] || q).part; l.splice(k < 0 ? l.length : k, 0, q); imQs(l); if (IM.miss) IM.miss = IM.miss.filter(x => x !== n); }
    IM.touched = true; closeModal(); keepScroll(() => {});
  },
  impSave(d, f, by) {
    if (!d.name.trim()) return err(f, L('Hãy đặt tên đề.', 'Enter a name.')); if (!(+d.min >= 1 && +d.min <= 600)) return err(f, L('Số phút cần từ 1 đến 600.', 'Minutes must be 1 to 600.')); if (IM.two && !(+d.first >= 1 && +d.first < IM.qs.length)) return err(f, L('Số câu của phiên 1 chưa hợp lệ.', 'Invalid number of questions in session 1.'));
    const ok = IM.qs.filter(q => !issue(q)), bad = IM.qs.length - ok.length, low = topicTodo({ ...IM, qs: ok });
    if (low) { IM.tp = 'low'; IM.shown = 40; render(); $('.im-g').scrollIntoView(); return err($('[data-s=impSave]'), L(`Còn ${low} câu cần xác nhận môn. Bấm môn đúng ở từng câu, hoặc bấm Đồng ý môn gợi ý.`, `${low} questions need a Topic. Pick one on each, or accept the suggestions.`)); }
    if (!bad) return imStore(d, f, by); if (IM.two && ok.length < 2) return err(f, L('Chưa đủ câu cho hai phiên.', 'Not enough questions for two sessions.'));
    ask(L(`Còn ${bad} câu chưa xong`, `${bad} unfinished questions`), L(`Lưu ${ok.length} câu đã đủ và bỏ ${bad} câu này? Bạn cũng có thể quay lại để điền đáp án.`, `Save the ${ok.length} complete questions and leave out these ${bad}? You can also go back and fill them in.`), L(`Lưu ${ok.length} câu`, `Save ${ok.length}`), () => { imQs(ok); return imStore({ ...d, first: IM.first }, f, by); });
  }
});
