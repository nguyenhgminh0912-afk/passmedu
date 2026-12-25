'use strict';
/* ================= NHẬN DIỆN 10 MÔN CFA LEVEL I KHI NHẬP ĐỀ =================
   1. File có cột môn thì dùng cột đó, và đối chiếu lại với nội dung câu.
   2. File không ghi môn thì mô hình (topic-model.json) phân loại theo nội dung, có xét đề thuộc Session 1 hay 2.
   3. Câu chưa đủ chắc hoặc nhãn trong file mâu thuẫn với nội dung thì người nhập phải chọn môn trước khi lưu. */
const T10 = ['ethics', 'quant', 'econ', 'fsa', 'corp', 'equity', 'fixed', 'deriv', 'alts', 'pm']; // 5 môn đầu thi ở Session 1
const SURE_AT = .9, CLASH_AT = .97;

/* ---------- Tên môn trong cột của file ---------- */
const TOPIC_ALIAS = {
  ethics: 'ethics|ethic|ethical|ethical and professional standards|ethical & professional standards|đạo đức|đạo đức nghề nghiệp|đạo đức và chuẩn mực nghề nghiệp',
  quant: 'quant|quants|qm|quantitative|quantitative methods|quantitative method|phương pháp định lượng|định lượng',
  econ: 'econ|eco|economic|economics|kinh tế|kinh tế học',
  fsa: 'fsa|fra|financial reporting and analysis|financial reporting|financial statement analysis|financial statements analysis|phân tích báo cáo tài chính|báo cáo tài chính',
  corp: 'corp|ci|cf|corporate|corporate issuers|corporate issuer|corporate finance|tài chính doanh nghiệp|doanh nghiệp phát hành',
  equity: 'equity|equities|eq|equity investments|equity investment|cổ phiếu|đầu tư cổ phiếu|vốn cổ phần',
  fixed: 'fixed|fi|fixed income|fixed-income|trái phiếu|thu nhập cố định|chứng khoán thu nhập cố định',
  deriv: 'deriv|der|derivative|derivatives|derivatives and risk management|phái sinh|chứng khoán phái sinh',
  alts: 'alts|alt|ai|alternative|alternatives|alternative investments|alternative investment|đầu tư thay thế|đầu tư khác',
  pm: 'pm|portfolio|portfolio management|portfolio construction|portfolio management and wealth planning|quản lý danh mục|quản lý danh mục đầu tư|quản trị danh mục|quản trị danh mục đầu tư|xây dựng danh mục'
};
const ALIAS_OF = new Map(Object.entries(TOPIC_ALIAS).flatMap(([t, s]) => s.split('|').map(k => [k, t])));
// Đọc ô môn: "Fixed Income", "7. Fixed Income", "FI", "Fixed Income: Duration", "Trái phiếu"
function topicCell(level, s) {
  const c = String(s ?? '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' '); if (!c) return null;
  const direct = topicByName(level, c); if (direct && direct !== 'other') return direct; if (level === 'cfa3') return null;
  const k = c.replace(/^(?:(?:topic|môn|subject)\s*)?\d{0,2}\s*[.):–-]?\s*/, '').replace(/[.:]$/, '').trim();
  const hit = x => ALIAS_OF.get(x) || (x.length > 5 && topicByName(level, x)) || null;
  return hit(k) || hit(k.replace(/\s*\(.*\)$/, '')) || hit(k.split(/\s*[:|/>–—]\s*|\s+-\s+/)[0]) || null;
}

/* ---------- Mô hình ---------- */
const T_STOP = new Set('the a an of to in is are was were be been and or for on at by with as that this it its from than then which who has have had will would most least likely closest following if not no only both one two three their his her he she they i ii iii iv because so can may more less when also all any each per using use used based given does do did correct incorrect answer option question statement information candidate'.split(' '));
const t_stem = w => w.replace(/'s$/, '').replace(/ies$/, 'y').replace(/(ss|us|is)$/, '$1~').replace(/s$/, '').replace(/~$/, '');
function topicTokens(t) {
  const ws = t.toLowerCase().replace(/\\[a-z]+/g, ' ').replace(/[^\p{L}\/&'-]+/gu, ' ').split(/\s+/).map(x => x.replace(/^['&\/-]+|['&\/-]+$/g, '')).filter(x => x.length > 1).map(t_stem), s = new Set(); let p = null;
  for (const w of ws) { if (T_STOP.has(w)) { p = null; continue; } s.add(w); if (p) s.add(p + ' ' + w); p = w; }
  return s;
}
let TM = null, tmLoad;
const loadTopicModel = () => tmLoad ||= (async () => {
  try {
    const r = await fetch('topic-model.json?v=20'); if (!r.ok) throw Error(r.status); const d = await r.json();
    TM = { vocab: new Map(d.vocab.split('|').map((t, i) => [t, i])), w: new Int8Array(Uint8Array.from(atob(d.w), c => c.charCodeAt(0)).buffer), scale: d.scale };
  } catch (e) { console.warn('topic-model', e); tmLoad = null; } // không tải được thì dùng cách đoán theo từ khóa
})();
// Xác suất của từng môn trong T10
function topicProbs(text) {
  const K = T10.length, z = Array(K).fill(0), hit = [...topicTokens(text)].filter(t => TM.vocab.has(t)), { tot } = topicTotals('cfa1', text), V = TM.vocab.size;
  const add = (row, v) => { for (let k = 0; k < K; k++) z[k] += TM.w[row * K + k] * TM.scale * v; };
  for (const t of hit) add(TM.vocab.get(t), 3 / Math.sqrt(hit.length)); T10.forEach((t, j) => { if (tot[t]) add(V + j, Math.min(tot[t], 12) * .25); }); add(V + K, 1);
  const m = Math.max(...z), e = z.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map(x => x / s);
}
// Phần lớn câu của một phiên thuộc cùng một nhóm 5 môn thì giảm khả năng của nhóm còn lại
function bySession(ps) {
  if (ps.length < 20) return ps; const a = ps.reduce((s, p) => s + p.slice(0, 5).reduce((x, y) => x + y, 0), 0) / ps.length, f = a > .8 ? [1, .04] : a < .2 ? [.04, 1] : null;
  return f ? ps.map(p => { const q = p.map((x, i) => x * f[i < 5 ? 0 : 1]), s = q.reduce((x, y) => x + y, 0); return q.map(x => x / s); }) : ps;
}
const topicText = q => [q.v?.text, q.stem, q.options.join(' '), q.los, q.ex, (q.why || []).join(' ')].filter(Boolean).join(' ');
/* Gán môn cho cả đề. Mỗi câu nhận: topic, guess (máy phân loại), sure (đủ chắc), top (các môn gợi ý), clash (môn mà nội dung cho thấy, khi khác nhãn trong file) */
function assignTopics(level, qs) {
  const old = q => { q.guess = !q.topic; if (q.guess) { const c = classify(level, topicText(q)); q.topic = c.t; q.sure = c.sure; } };
  if (level !== 'cfa1') return qs.forEach(old);
  if (!TM) return qs.forEach(q => { old(q); if (q.guess) q.sure = false; }); // thiếu mô hình thì không tự nhận là chắc
  for (const part of new Set(qs.map(q => q.part))) {
    const g = qs.filter(q => q.part === part), ps = bySession(g.map(q => topicProbs(topicText(q))));
    g.forEach((q, i) => {
      const r = ps[i].map((p, k) => [T10[k], p]).sort((a, b) => b[1] - a[1]), [t, p] = r[0];
      q.guess = !q.topic || q.topic === 'other'; q.top = r.slice(0, 3).map(x => x[0]); q.clash = null;
      if (q.guess) { q.topic = t; q.sure = p >= SURE_AT; } else if (t !== q.topic && p >= CLASH_AT) { q.clash = t; q.top = [q.topic, t]; }
    });
  }
}
const topicAsk = q => !!q.clash || (q.guess && !q.sure);           // câu cần người nhập xem lại môn
const topicTodo = im => (im.level === 'cfa1' ? im.qs.filter(topicAsk).length : 0); // số câu chặn việc lưu
const setTopic = (q, t) => { q.topic = t; q.guess = false; q.sure = true; q.clash = null; };
function topicPick(q, i, level) {
  if (level !== 'cfa1' || !topicAsk(q)) return '';
  const say = q.clash ? L(`File ghi <b>${shortT(level, q.topic)}</b>, nhưng nội dung giống <b>${shortT(level, q.clash)}</b>. Chọn môn đúng:`, `The file says <b>${shortT(level, q.topic)}</b>, but the content looks like <b>${shortT(level, q.clash)}</b>. Pick the right Topic:`) : L('Câu này thuộc môn nào? Bấm để xác nhận:', 'Which Topic is this? Click to confirm:');
  return `<div class="note warn mt1"><p class="sm">${say}</p><div class="row wrapx mt1" style="gap:6px">${q.top?.length ? q.top.map((t, k) => `<button type="button" class="btn s ${k ? '' : 'pri'}" data-a="imPick" data-v="${i}|${t}">${shortT(level, t)}</button>`).join('') : ''}<span class="mut sm">${L('hoặc chọn môn khác ở ô phía trên', 'or choose another in the list above')}</span></div></div>`;
}
Object.assign(A, { imPick(v) { const [i, t] = v.split('|'); setTopic(IM.qs[+i], t); if (IM.tp === 'low' && !IM.qs.some(topicAsk)) IM.tp = ''; render(); } });
