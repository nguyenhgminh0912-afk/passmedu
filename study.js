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

/* ---------- Practice Pack ---------- */
function todayBox(lv, all, r) {
  const due = dueQs(lv, r).length, weak = all.filter(p => p.did >= 2 && p.score < 70 && p.open).sort((a, b) => a.score - b.score)[0], next = all.find(p => p.st === 'new' && p.open) || all.find(p => p.st === 'doing' && p.did < p.open);
  const box = (n, t, d, btn) => `<div class="card tdy"><h3>${t}</h3><p class="mut sm">${d}</p>${btn}</div>`;
  return `<section class="mt3" aria-label="${L('Nên học hôm nay', 'Suggested today')}"><h2>${L('Nên học hôm nay', 'Suggested today')}</h2><div class="grid g3 mt2">
    ${box(1, L('Ôn câu đến hạn', 'Review due questions'), due ? L(`${due} câu đã tới lúc ôn lại để khỏi quên.`, `${due} questions are due before you forget them.`) : r.size ? L('Hôm nay chưa có câu nào đến hạn.', 'Nothing is due today.') : L('Sau khi bạn làm bài, câu cần ôn sẽ hiện ở đây theo lịch.', 'Once you practise, questions return here on schedule.'), `<button class="btn s ${due ? 'pri' : ''}" data-a="dueGo" ${due ? '' : 'disabled'}>${due ? L(`Ôn ${Math.min(due, 20)} câu`, `Review ${Math.min(due, 20)}`) : L('Chưa có câu', 'None yet')}</button>`)}
    ${box(2, L('Sửa điểm yếu nhất', 'Fix your weakest area'), weak ? `${esc(weak.n)}: ${L(`đúng ${weak.ok}/${weak.did} câu.`, `${weak.ok} of ${weak.did} correct.`)}` : L('Chưa thấy mảng nào dưới 70%.', 'No area is below 70% so far.'), `<button class="btn s ${weak && !due ? 'pri' : ''}" data-a="pack" data-v="${weak?.id || ''}" ${weak ? '' : 'disabled'}>${weak ? L('Luyện lại', 'Practise again') : L('Chưa có', 'None yet')}</button>`)}
    ${box(3, L('Học phần tiếp theo', 'Continue the course'), next ? `${esc(shortT(lv, next.t))}: ${esc(next.n)}.` : L('Bạn đã làm hết các gói đang mở.', 'You have finished every open pack.'), `<button class="btn s ${!weak && !due && next ? 'pri' : ''}" data-a="pack" data-v="${next?.id || ''}" ${next ? '' : 'disabled'}>${next ? L('Bắt đầu', 'Start') : L('Đã xong', 'Done')}</button>`)}</div></section>`;
}
function packLine(p) {
  const [c, t] = PSTATE()[p.st];
  return `<div class="pk"><div class="grow"><b>${esc(p.n)}</b><span class="mut sm" style="display:block">${p.did ? L(`Đã làm ${p.did}/${p.qs.length} câu, đúng ${p.score}%`, `${p.did}/${p.qs.length} done, ${p.score}% correct`) : `${p.qs.length} ${L('câu', p.qs.length > 1 ? 'questions' : 'question')}`}</span></div><span class="tag ${c}">${t}</span><button class="btn s" data-a="pack" data-v="${p.id}">${p.open ? (p.did ? L('Luyện tiếp', 'Continue') : L('Luyện', 'Practise')) : ico('lock') + L('Mở khóa', 'Unlock')}</button></div>`;
}
function packRows() {
  const lv = ui.level, k = plain(ui.pq.trim()), all = statsOf(lv), hit = p => (ui.ps === 'all' || p.st === ui.ps) && (!k || plain(p.n + ' ' + topicOf(lv, p.t).name).includes(k)), auto = k || ui.ps !== 'all';
  const html = sessionGroups(lv).map(([name, ts]) => {
    const rows = ts.map(t => {
      const mine = all.filter(p => p.t === t.id), l = mine.filter(hit); if (!l.length) return '';
      const n = mine.reduce((s, p) => s + p.qs.length, 0), did = mine.reduce((s, p) => s + p.did, 0), ok = mine.reduce((s, p) => s + p.ok, 0), on = auto || ui.pt === t.id, sc = did ? pct(ok, did) : null;
      return `<div class="tp ${on ? 'on' : ''}"><button class="tph" data-a="pt" data-v="${on && !auto ? 'all' : t.id}" aria-expanded="${!!on}"><span class="grow"><b>${t.name}</b><span class="mut sm" style="display:block">${L(`${t.weight[0]}–${t.weight[1]}% đề thi, ${mine.length} gói, ${n} câu`, `${t.weight[0]}–${t.weight[1]}% of the exam, ${mine.length} packs, ${n} questions`)}</span></span><span class="tpp"><span class="pbar"><b style="width:${pct(did, n)}%"></b></span><span class="mut sm num">${L(`Đã làm ${did}/${n}`, `${did}/${n} done`)}</span></span><span class="tps">${sc === null ? '' : `<span class="tag ${band(sc)[0]}">${sc}%</span>`}</span>${ico(on ? 'chevron-up' : 'chevron-down')}</button>
        ${on ? `<div class="tpb">${l.map(packLine).join('')}<div class="row wrapx tpl"><button class="link" data-a="go" data-v="learn/${lv}/${t.id}">${L('Đọc Key Notes', 'Read Key Notes')}</button>${deck(lv, t.id).length ? `<button class="link" data-a="deck" data-v="${lv}/${t.id}">Flashcard</button>` : ''}<button class="link" data-a="drill" data-v="${lv}/${t.id}">${L('Trộn 15 câu cả môn', 'Mix 15 from this Topic')}</button></div></div>` : ''}</div>`;
    }).join('');
    return rows ? `${name ? `<h2 class="mt3" style="margin-bottom:10px;font-size:1.15rem">${name}</h2>` : '<div class="mt3"></div>'}<div class="card list">${rows}</div>` : '';
  }).join('');
  return html || `<div class="card mt3"><p class="mut">${L('Không có gói nào khớp. Thử xóa bớt bộ lọc.', 'No matching packs. Try clearing the filters.')}</p></div>`;
}
function practice(sub, y) {
  if (P && P.owner !== ownerId()) P = null;
  if (sub === 'run' && P) return runPractice();
  if (sub === 'nam') return practiceYear(y);
  const lv = ui.level, r = recall(lv), all = statsOf(lv, r), n = k => all.filter(p => p.st === k).length;
  const head = `<div class="row wrapx btw"><div><h1>Practice Pack</h1><p class="mut mt1">${L('Luyện từng mảng kiến thức, có lời giải ngay sau mỗi câu.', 'Practise one area at a time, with a solution after every question.')}</p></div>${levelTabs()}</div>${P ? `<div class="note mt2 row wrapx btw"><span>${L('Phiên luyện đang dở', 'Unfinished session')}: <b>${esc(sesName(P.title))}</b>, ${L('câu', 'question')} ${P.idx + 1}/${P.items.length}</span><button class="btn s" data-a="go" data-v="practice/run">${L('Làm tiếp', 'Resume')}</button></div>` : ''}`;
  const tabs = `<div class="tabs mt4">${[['', L('Theo môn thi', 'By exam Topic')], ['custom', L('Tự chọn câu', 'Build your own')]].map(([k, t]) => `<button class="${(sub || '') === k ? 'on' : ''}" data-a="go" data-v="practice${k ? '/' + k : ''}">${t}</button>`).join('')}</div>`;
  if (sub === 'custom') return head + tabs + customPractice();
  return `${head}${todayBox(lv, all, r)}${yearCards()}${tabs}
    <div class="row wrapx mt2" style="gap:8px"><input class="fld" style="flex:1 1 220px;width:auto" type="search" value="${esc(ui.pq)}" data-i="pq" placeholder="${L('Tìm mảng kiến thức, ví dụ duration', 'Find an area, e.g. duration')}" aria-label="${L('Tìm gói', 'Find a pack')}">${[['all', L('Tất cả', 'All'), all.length], ...Object.entries(PSTATE()).map(([k, [, t]]) => [k, t, n(k)])].map(([k, t, c]) => `<button class="btn s ${ui.ps === k ? 'on' : ''}" data-a="ps" data-v="${k}" aria-pressed="${ui.ps === k}">${t} (${c})</button>`).join('')}</div>
    <div id="pkl">${packRows()}</div>`;
}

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
  topicPk(v) { const [lv, t] = v.split('/'); ui.level = lv; ui.pt = t; ui.pq = ''; ui.ps = 'all'; go('practice'); }
});
