'use strict';
/* ================= PRACTICE PACK VÀ TỦ TÀI LIỆU =================
   Cả hai trang xếp theo cùng một trật tự: phiên thi, rồi môn, rồi mảng kiến thức. */

/* ---------- Ôn cách quãng ---------- */
// Câu sai ôn lại sau 1 ngày; đúng liên tiếp càng nhiều thì khoảng cách càng dài
const GAPS = [1, 3, 7, 21, 45];
function recall(lv) {
  const r = new Map();
  for (const a of myAttempts(lv).slice().reverse()) for (const i of a.items) if (i.c !== null) r.set(i.id, { ok: i.ok, n: i.ok ? (r.get(i.id)?.n || 0) + 1 : 0, t: a.finishedAt });
  return r;
}
const dueQs = (lv, r = recall(lv)) => [...r].filter(([id, x]) => byId.has(id) && canUse(byId.get(id)) && Date.now() >= x.t + GAPS[Math.min(x.n, GAPS.length - 1)] * 864e5).sort((a, b) => a[1].ok - b[1].ok || a[1].t - b[1].t).map(([id]) => byId.get(id));

/* ---------- Trạng thái từng gói ---------- */
const PSTATE = () => ({ new: ['', L('Chưa học', 'New')], doing: ['blue', L('Đang học', 'In progress')], weak: ['bad', L('Cần ôn', 'Needs work')], done: ['ok', L('Đã vững', 'Solid')] });
function packStat(p, r) {
  const did = p.qs.filter(q => r.has(q.id)), ok = did.filter(q => r.get(q.id).ok).length, open = p.qs.filter(canUse).length, score = did.length ? pct(ok, did.length) : null;
  return { ...p, did: did.length, ok, open, score, st: !did.length ? 'new' : score < 70 ? 'weak' : did.length < p.qs.length ? 'doing' : 'done' };
}
const statsOf = (lv, r = recall(lv)) => packList(lv).filter(p => p.qs.length).map(p => packStat(p, r));
const sessionGroups = lv => { const t = topics(lv).filter(x => x.weight[1]); return lv === 'cfa1' ? [[L('Phiên 1 của đề thi', 'Exam session 1'), t.filter(x => SES1.includes(x.id))], [L('Phiên 2 của đề thi', 'Exam session 2'), t.filter(x => !SES1.includes(x.id))]] : [['', t]]; };

/* ---------- Tủ tài liệu ---------- */
// Ba bước cho mỗi môn: đọc, nhớ, luyện
function studySteps(lv, t, all) {
  const known = new Set(db.known[ownerId()] || []), d = deck(lv, t.id), k = d.filter(c => known.has(c.id)).length, mine = all.filter(p => p.t === t.id), n = mine.reduce((s, p) => s + p.qs.length, 0), did = mine.reduce((s, p) => s + p.did, 0);
  return [
    ['go', `learn/${lv}/${t.id}`, L('Đọc', 'Read'), 'Key Notes', L(`${(t.notes[lang] || []).length} ý chính${t.formulas.length ? `, ${t.formulas.length} công thức` : ''}`, `${(t.notes[lang] || []).length} key points${t.formulas.length ? `, ${t.formulas.length} formulas` : ''}`), true],
    ['deck', `${lv}/${t.id}`, L('Nhớ', 'Recall'), 'Flashcard', d.length ? L(`Đã nhớ ${k}/${d.length} thẻ`, `${k}/${d.length} known`) : L('Môn này chưa có thẻ', 'No cards yet'), !!d.length],
    ['topicPk', `${lv}/${t.id}`, L('Luyện', 'Practise'), 'Practice Pack', L(`Đã làm ${did}/${n} câu`, `${did}/${n} done`), !!n]
  ];
}
function libGrid() {
  const lv = ui.level, k = plain(ui.lq.trim()), all = statsOf(lv), docs = docFilter(allDocs().filter(d => d.level === lv && (!k || plain(`${d.title} ${d.desc || ''} ${d.src || ''} ${d.year || ''} ${d.topic ? topicOf(lv, d.topic).name : ''}`).includes(k))));
  const books = l => `<div class="books">${l.map(bookCard).join('')}</div>`;
  const sec = (t, h) => `<h2 style="margin:0 0 12px">${t}</h2>${h}`;
  if (docFiltered()) { const l = ui.lt === 'all' ? docs : docs.filter(d => (d.topic || '') === ui.lt); return l.length ? sec(L(`${l.length} tài liệu`, `${l.length} documents`), books(l)) : `<div class="card"><p class="mut">${L('Chưa có tài liệu nào khớp bộ lọc này.', 'No documents match these filters yet.')}</p><button class="btn s mt2" data-a="libReset">${L('Xóa bộ lọc', 'Clear filters')}</button></div>`; }
  if (ui.lt !== 'all' && !k) {
    const t = ui.lt && topicOf(lv, ui.lt), l = docs.filter(d => (d.topic || '') === ui.lt);
    return `${t ? `<h2>${t.name}</h2><p class="mut mt1">${L(`Chiếm ${t.weight[0]}–${t.weight[1]}% đề thi. Học theo thứ tự ba bước dưới đây.`, `${t.weight[0]}–${t.weight[1]}% of the exam. Follow the three steps below.`)}</p><div class="grid g3 mt2">${studySteps(lv, t, all).map(([a, v, s, n, d, on], i) => `<button class="card stp" data-a="${a}" data-v="${v}" ${on ? '' : 'disabled'}><span class="mut sm">${L('Bước', 'Step')} ${i + 1}: ${s}</span><b>${n}</b><span class="mut sm">${d}</span></button>`).join('')}</div><div class="mt3"></div>` : ''}
      ${sec(t ? L('Sách và tài liệu PDF', 'Books and PDFs') : L('Dùng cho mọi môn', 'For all Topics'), `${l.length ? books(l) : `<div class="card"><p class="mut">${isAdmin() ? L('Môn này chưa có file PDF. Thả file vào ô phía trên để thêm.', 'No PDFs for this Topic yet. Drop files into the box above.') : L('Môn này chưa có file PDF. Bạn học theo ba bước ở trên nhé.', 'No PDFs for this Topic yet. Use the three steps above.')}</p></div>`}`)}`;
  }
  const gen = docs.filter(d => !d.topic), own = docs.filter(d => d.topic);
  const table = sessionGroups(lv).map(([name, ts]) => {
    const rows = ts.filter(t => !k || plain(t.name).includes(k)).map(t => { const c = docs.filter(d => d.topic === t.id).length; return `<div class="lr"><button class="lrn" data-a="lt" data-v="${t.id}"><b>${t.name}</b><span class="mut sm" style="display:block">${t.weight[0]}–${t.weight[1]}% ${L('đề thi', 'of the exam')}${c ? `, ${c} ${L('file PDF', c > 1 ? 'PDFs' : 'PDF')}` : ''}</span></button>${studySteps(lv, t, all).map(([a, v, , n, d, on]) => `<button class="lrs" data-a="${a}" data-v="${v}" ${on ? '' : 'disabled'}><span class="link">${n}</span><span class="mut sm" style="display:block">${d}</span></button>`).join('')}</div>`; }).join('');
    return rows ? `${name ? `<h3 class="mt3" style="margin-bottom:8px">${name}</h3>` : ''}<div class="card list">${rows}</div>` : '';
  }).join('');
  if (k) return docs.length || table ? `${docs.length ? sec(L('Sách và tài liệu PDF', 'Books and PDFs'), books(docs)) : ''}${table}` : `<div class="card"><p class="mut">${L('Không có tài liệu nào khớp.', 'No matching documents.')}</p></div>`;
  return `${sec(L('Học theo môn', 'Study by Topic'), table)}${gen.length ? `<div class="mt4"></div>${sec(L('Dùng cho mọi môn', 'For all Topics'), books(gen))}` : ''}${own.length ? `<div class="mt4"></div>${sec(L('Sách và tài liệu theo môn', 'Books by Topic'), books(own))}` : ''}`;
}
function library() {
  const lv = ui.level, docs = allDocs().filter(d => d.level === lv), n = t => docs.filter(d => (d.topic || '') === t).length, wait = drafts().filter(d => !webDoc(d.id) || docDiff(d)).length;
  const item = ([v, t, c]) => `<button class="${ui.lt === v ? 'on' : ''}" data-a="lt" data-v="${v}" aria-pressed="${ui.lt === v}"><span>${t}</span>${c ? `<span class="num">${c}</span>` : ''}</button>`;
  return `<div class="row wrapx btw"><div><h1>${L('Tủ tài liệu', 'Library')}</h1><p class="mut mt1">${L('Chọn một môn, rồi đọc, ghi nhớ và luyện.', 'Pick a Topic, then read, recall and practise.')}</p></div><div class="row wrapx">${levelTabs()}${isAdmin() ? `<button class="btn s" data-a="go" data-v="admin/docs">${ico('upload')}${L('Đăng tài liệu', 'Publish documents')}</button>` : ''}</div></div>
  ${isAdmin() ? `<label class="drop mt3">${ico('upload')}<span class="b" style="display:block">${L('Thả tài liệu PDF vào đây, hoặc bấm để chọn', 'Drop PDFs here, or click to choose')}</span><span class="mut sm">${ui.lt !== 'all' && ui.lt ? L(`File mới sẽ vào môn ${topicOf(lv, ui.lt).name}`, `New files go to ${topicOf(lv, ui.lt).name}`) : L('Nhiều file một lần, tối đa 25 MB mỗi file. Môn được đề xuất tự động.', 'Many files at once, up to 25 MB each. Topics are suggested.')}</span><input type="file" accept="application/pdf,.pdf" multiple data-c="docBulk"></label>${ST.length ? stageBox() : ''}${wait ? `<p class="note mt2 row wrapx btw"><span>${L(`${wait} tài liệu có thay đổi chưa đăng, học viên chưa thấy.`, `${wait} documents have unpublished changes.`)}</span><button class="btn s" data-a="go" data-v="admin/docs">${L('Mở trang đăng', 'Open publishing')}</button></p>` : ''}` : ''}
  ${docBar()}
  <div class="packs mt3"><aside class="card"><label class="lab" for="lq">${L('Tìm tài liệu', 'Find a document')}</label><input id="lq" class="fld" type="search" value="${esc(ui.lq)}" data-i="lq" placeholder="${L('Tên môn hoặc tài liệu', 'Topic or title')}"><div class="side mt2">${[['all', L('Tất cả môn', 'All Topics'), 0], ['', L('Dùng cho mọi môn', 'For all Topics'), n('')]].map(item).join('')}</div>${sessionGroups(lv).map(([name, ts]) => `${name ? `<p class="lab mt2">${name}</p>` : ''}<div class="side">${ts.map(t => item([t.id, t.name, n(t.id)])).join('')}</div>`).join('')}</aside><div id="libg">${libGrid()}</div></div>`;
}

Object.assign(ui, { ps: 'all' });
Object.assign(A, {
  ps(v) { ui.ps = v; render(); },
  dueGo() { const l = dueQs(ui.level).slice(0, 20); startPractice(shuffle(l), 'tutor', L('Ôn câu đến hạn', 'Due for review')); },
});
