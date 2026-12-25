'use strict';
/* ================= TRANG PRACTICE PACK =================
   Bốn khu tách bạch:
   practice            Luyện theo môn: ngân hàng câu của PassM, chia theo mảng kiến thức. practice/mon/<môn> là lộ trình một môn.
   practice/nam/<năm>  Practice Pack theo năm: file PDF và gói câu làm trên web mà quản trị viên đăng.
   practice/de/<năm>   Câu trong đề: câu của đề thi thử năm đó, xếp lại theo môn.
   practice/custom     Tự chọn câu. */

const PZ_ICON = { ethics: 'scale', quant: 'sigma', econ: 'globe', fsa: 'file-spreadsheet', corp: 'building-2', equity: 'trending-up', fixed: 'landmark', deriv: 'git-branch', alts: 'gem', pm: 'briefcase' };
const pzIco = t => `<span class="pz-i" aria-hidden="true">${ico(PZ_ICON[t] || 'book-open')}</span>`;
const pzTopics = lv => topics(lv).filter(t => t.weight[1]);
// Số câu đã làm và tỷ lệ đúng của một nhóm câu, tính theo lần làm gần nhất
function pzStat(ids, r) { const d = ids.filter(i => r.has(i)), ok = d.filter(i => r.get(i).ok).length; return { n: ids.length, did: d.length, ok, wrong: d.length - ok, score: d.length ? pct(ok, d.length) : null }; }
const pzRing = (did, n) => `<span class="pz-r" style="--p:${pct(did, n || 1)}" role="img" aria-label="${L('Đã làm', 'Done')} ${did}/${n}"><b>${pct(did, n || 1)}%</b></span>`;
const pzScore = s => (s === null ? '' : `<span class="tag ${band(s)[0]}">${L('Đúng', 'Correct')} ${s}%</span>`);
const pzBar = (did, n) => `<span class="pbar"><b style="width:${pct(did, n || 1)}%"></b></span>`;

/* ---------- Khung chung ---------- */
const mockYears = lv => (lv === 'cfa1' ? YEARS.filter(y => allExams().some(e => !e.pk && !e.free && e.level === lv && e.set === y)) : []);
const ppDocs = (lv, y) => yearDocs(lv, y).filter(d => d.kind === 'pp').sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }));
const pzHasYears = lv => lv === 'cfa1' || isAdmin() || packYears(lv).some(y => packExams(lv, y).length || ppDocs(lv, y).length);
function pzHead(cur) {
  const lv = ui.level, tabs = [['', 'layers', L('Luyện theo môn', 'By Topic'), L('Học từng mảng kiến thức', 'One area at a time')],
    ...(pzHasYears(lv) ? [['nam', 'file-text', L('Practice Pack theo năm', 'Packs by year'), L('File PDF và gói câu từng năm', 'PDFs and question packs')]] : []),
    ...(mockYears(lv).length ? [['de', 'list-checks', L('Câu trong đề', 'Exam questions'), L('Câu của đề thi, xếp theo môn', 'Paper questions by Topic')]] : []),
    ['custom', 'sliders-horizontal', L('Tự chọn câu', 'Build your own'), L('Chọn độ khó và số câu', 'Pick difficulty and length')]];
  return `<div class="row wrapx btw"><h1>Practice Pack</h1>${levelTabs()}</div>
    <nav class="pz-n mt2" aria-label="Practice Pack">${tabs.map(([k, i, t, d]) => `<button data-a="go" data-v="practice${k ? '/' + k : ''}" ${cur === k ? 'aria-current="page"' : ''}>${ico(i)}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}</nav>
    ${P ? `<div class="note mt2 row wrapx btw"><span>${L('Phiên luyện đang dở', 'Unfinished session')}: <b>${esc(sesName(P.title))}</b>, ${L('câu', 'question')} ${P.idx + 1}/${P.items.length}</span><button class="btn s pri" data-a="go" data-v="practice/run">${L('Làm tiếp', 'Resume')}</button></div>` : ''}`;
}
function practice(sub, y) {
  if (P && P.owner !== ownerId()) P = null;
  if (sub === 'run' && P) return runPractice();
  if (sub === 'nam' && pzHasYears(ui.level)) return pzYear(y);
  if (sub === 'de' && mockYears(ui.level).length) return pzExam(y);
  if (sub === 'mon' && pzTopics(ui.level).some(t => t.id === y)) return pzTopic(y);
  if (sub === 'custom') return pzHead('custom') + customPractice();
  return pzHome();
}

/* ---------- 1. Luyện theo môn ---------- */
// Chỉ gợi ý một việc nên làm nhất: ôn câu đến hạn, sửa mảng yếu, rồi mới học phần mới
function pzNext(lv, all, r) {
  const due = dueQs(lv, r).length, weak = all.filter(p => p.did >= 2 && p.score < 70 && p.open).sort((a, b) => a.score - b.score)[0], next = all.find(p => p.st === 'new' && p.open) || all.find(p => p.st === 'doing' && p.did < p.open), l = [];
  if (due) l.push([L(`Ôn lại ${Math.min(due, 20)} câu đến hạn`, `Review ${Math.min(due, 20)} due questions`), L('Ôn đúng lúc sắp quên thì nhớ lâu nhất.', 'Reviewing just before you forget works best.'), 'dueGo', '', L('Ôn ngay', 'Review now')]);
  if (weak) l.push([`${L('Sửa điểm yếu', 'Fix a weak area')}: ${esc(weak.n)}`, L(`Bạn mới đúng ${weak.ok}/${weak.did} câu ở mảng này.`, `${weak.ok} of ${weak.did} correct so far.`), 'pack', weak.id, L('Luyện lại', 'Practise again')]);
  if (next) l.push([`${next.did ? L('Học tiếp', 'Continue') : L('Học phần mới', 'Learn next')}: ${esc(next.n)}`, `${topicOf(lv, next.t).name}, ${next.qs.length} ${L('câu', 'questions')}`, 'pack', next.id, L('Bắt đầu', 'Start')]);
  return l;
}
function pzHome() {
  const lv = ui.level, r = recall(lv), all = statsOf(lv, r), n = k => all.filter(p => p.st === k).length, [first, ...more] = pzNext(lv, all, r);
  const total = all.reduce((s, p) => s + p.qs.length, 0), did = all.reduce((s, p) => s + p.did, 0), ok = all.reduce((s, p) => s + p.ok, 0);
  return `${pzHead('')}
    <section class="pz-h mt3" aria-label="${L('Nên học hôm nay', 'Suggested today')}"><div class="pz-hl"><span>${L('Nên học hôm nay', 'Suggested today')}</span>${first ? `<h2>${first[0]}</h2><p>${first[1]}</p><button class="btn pz-go" data-a="${first[2]}" data-v="${first[3]}">${ico('play')}${first[4]}</button>${more.length ? `<div class="pz-m">${more.map(m => `<button data-a="${m[2]}" data-v="${m[3]}">${m[0]}${ico('chevron-right')}</button>`).join('')}</div>` : ''}` : `<h2>${L('Bạn đã làm hết các câu đang mở', 'You have finished every open question')}</h2><p>${L('Câu cần ôn sẽ tự hiện lại ở đây theo lịch.', 'Questions return here when they are due.')}</p>`}</div>
      <dl><div><dt>${L('Đã làm', 'Done')}</dt><dd>${did}<small>/${total} ${L('câu', 'questions')}</small></dd>${pzBar(did, total)}</div><div><dt>${L('Trả lời đúng', 'Correct')}</dt><dd>${did ? pct(ok, did) + '%' : '–'}</dd><small>${did ? L('Nên đạt từ 70% ở mỗi môn', 'Aim for 70% in each Topic') : L('Có sau khi bạn làm bài', 'Shown once you practise')}</small></div><div><dt>${L('Mảng đã vững', 'Solid areas')}</dt><dd>${n('done')}<small>/${all.length}</small></dd>${pzBar(n('done'), all.length)}</div></dl></section>
    <div class="pz-f mt3"><input class="fld" type="search" value="${esc(ui.pq)}" data-i="pq" placeholder="${L('Tìm mảng kiến thức, ví dụ duration', 'Find an area, e.g. duration')}" aria-label="${L('Tìm mảng kiến thức', 'Find an area')}"><div role="group" aria-label="${L('Lọc theo trạng thái', 'Filter by status')}">${[['all', L('Tất cả', 'All'), all.length], ...Object.entries(PSTATE()).map(([k, [, t]]) => [k, t, n(k)])].map(([k, t, c]) => `<button data-a="ps" data-v="${k}" aria-pressed="${ui.ps === k}">${t} <span class="num">${c}</span></button>`).join('')}</div></div>
    <div id="pkl">${packRows()}</div>`;
}
function packRows() { // chưa lọc: thẻ từng môn; đang tìm hoặc lọc: danh sách mảng khớp
  const lv = ui.level, k = plain(ui.pq.trim()), all = statsOf(lv);
  if (k || ui.ps !== 'all') {
    const l = all.filter(p => (ui.ps === 'all' || p.st === ui.ps) && (!k || plain(p.n + ' ' + topicOf(lv, p.t).name).includes(k)));
    return l.length ? `<div class="card list mt2">${l.map(p => pzRow(p, true)).join('')}</div>` : `<div class="card mt2"><p class="mut">${L('Không có mảng nào khớp. Thử xóa bớt bộ lọc.', 'No matching areas. Try clearing the filters.')}</p></div>`;
  }
  return sessionGroups(lv).map(([name, ts]) => `${name ? `<h2 class="pz-t">${name}</h2>` : '<div class="mt3"></div>'}<div class="pz-g">${ts.map(t => {
    const l = all.filter(p => p.t === t.id), n = l.reduce((s, p) => s + p.qs.length, 0), did = l.reduce((s, p) => s + p.did, 0), ok = l.reduce((s, p) => s + p.ok, 0), lock = n && !l.some(p => p.open);
    return `<button class="card pz-c" data-a="go" data-v="practice/mon/${t.id}">${pzIco(t.id)}<span class="grow"><b>${t.name}</b><small>${t.weight[0]}–${t.weight[1]}% ${L('đề thi', 'of the exam')}, ${l.length} ${L('mảng', 'areas')}</small><span class="pz-s">${lock ? `<span class="tag">${ico('lock')}${L('Cần gói', 'Needs a plan')}</span>` : did ? `${pzScore(pct(ok, did))}<small>${did}/${n} ${L('câu', 'questions')}</small>` : `<small>${n ? L(`${n} câu, chưa học`, `${n} questions, not started`) : L('Chưa có câu hỏi', 'No questions yet')}</small>`}</span></span>${pzRing(did, n)}</button>`;
  }).join('')}</div>`).join('');
}
function pzRow(p, withTopic, no) {
  const [c, t] = PSTATE()[p.st], m = ui.level === 'cfa1' && MODS.find(x => x.id === p.id), main = no && p.open && p.st !== 'done';
  return `<div class="pz-p ${p.st}">${no ? `<span class="pz-d" aria-hidden="true">${p.st === 'done' ? ico('check') : no}</span>` : ''}<div class="grow"><b>${esc(p.n)}</b><small>${withTopic ? topicOf(ui.level, p.t).name + ', ' : ''}${p.did ? L(`đã làm ${p.did}/${p.qs.length} câu, đúng ${p.score}%`, `${p.did}/${p.qs.length} done, ${p.score}% correct`) : `${p.qs.length} ${L('câu', p.qs.length > 1 ? 'questions' : 'question')}`}</small>${m && !withTopic ? `<details><summary>${L('Ý chính cần nhớ', 'Key idea')}</summary><p>${esc(LO(m.core))}</p></details>` : ''}</div><span class="tag ${c}">${t}</span><button class="btn s ${main ? 'pri' : ''}" data-a="pack" data-v="${p.id}">${p.open ? (p.did ? L('Luyện tiếp', 'Continue') : L('Luyện', 'Practise')) : ico('lock') + L('Mở khóa', 'Unlock')}</button></div>`;
}
function pzTopic(id) {
  const lv = ui.level, t = topicOf(lv, id), all = statsOf(lv), l = all.filter(p => p.t === id), n = l.reduce((s, p) => s + p.qs.length, 0), did = l.reduce((s, p) => s + p.did, 0), ok = l.reduce((s, p) => s + p.ok, 0), ts = pzTopics(lv), i = ts.findIndex(x => x.id === id), side = (x, a) => (x ? `<button class="link" data-a="go" data-v="practice/mon/${x.id}">${a < 0 ? '← ' : ''}${shortT(lv, x.id)}${a > 0 ? ' →' : ''}</button>` : '<span></span>');
  const steps = studySteps(lv, t, all).slice(0, 2);
  return `${pzHead('')}<button class="link mt3" data-a="go" data-v="practice">← ${L('Tất cả môn', 'All Topics')}</button>
    <section class="card pz-th mt2">${pzIco(id)}<div class="grow"><h2>${t.name}</h2><p class="mut">${L(`Chiếm ${t.weight[0]}–${t.weight[1]}% đề thi. Đã làm ${did}/${n} câu.`, `${t.weight[0]}–${t.weight[1]}% of the exam. ${did} of ${n} questions done.`)} ${pzScore(did ? pct(ok, did) : null)}</p></div>${pzRing(did, n)}</section>
    <h3 class="pz-t">${L('Trước khi luyện', 'Before you practise')}</h3><div class="pz-b">${steps.map(([a, v, s, nm, d, on]) => `<button class="card" data-a="${a}" data-v="${v}" ${on ? '' : 'disabled'}>${ico(a === 'go' ? 'book-open' : 'layers')}<span><b>${s} ${nm}</b><small>${d}</small></span></button>`).join('')}<button class="card" data-a="drill" data-v="${lv}/${id}" ${n ? '' : 'disabled'}>${ico('shuffle')}<span><b>${L('Trộn 15 câu', 'Mix 15 questions')}</b><small>${L('Kiểm tra nhanh cả môn', 'Quick check on the whole Topic')}</small></span></button></div>
    <h3 class="pz-t">${L('Lộ trình luyện', 'Practice path')}</h3>${l.length ? `<div class="card list pz-l">${l.map((p, j) => pzRow(p, false, j + 1)).join('')}</div>` : `<div class="card"><p class="mut">${L('Môn này chưa có câu hỏi.', 'No questions for this Topic yet.')}</p></div>`}
    <div class="row btw mt3">${side(ts[i - 1], -1)}${side(ts[i + 1], 1)}</div>`;
}

/* ---------- Thanh chọn năm, dùng cho hai khu theo năm ---------- */
const pzYears = (base, cur, list) => `<div class="dyk mt3" role="group" aria-label="${L('Chọn năm', 'Choose a year')}">${list.map(([y, t, any, open]) => `<button class="${cur === y ? 'on' : ''} ${any ? '' : 'soon'}" data-a="go" data-v="practice/${base}/${y}" ${cur === y ? 'aria-current="page"' : ''}><b>${y}${any && !open ? ico('lock') : ''}</b><span>${t}</span></button>`).join('')}</div>`;
function pzLock(lv, y, what) {
  const k = packPlan(lv, y); return `<div class="note mt3 row wrapx btw"><span>${ico('lock')} ${what}</span>${canSell(k) ? `<button class="btn s pri" data-a="buy" data-v="${k}">${L('Mua', 'Buy')} ${CONFIG.plans[k].name}, ${vnd(priceOf(k, 12))}</button>` : ''}</div>`;
}
const pzPick = (list, cur) => (list.length < 2 ? '' : `<div class="pz-f mt2"><div role="group" aria-label="${L('Lọc theo môn', 'Filter by Topic')}">${[['all', L('Mọi môn', 'All Topics')], ...list].map(([v, t]) => `<button data-a="pyt" data-v="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div></div>`);

/* ---------- 2. Practice Pack theo năm: PDF và gói câu làm trên web ---------- */
function pdfRow(d) {
  const ok = docOpen(d), id = esc(d.id), pg = db.lastPage[ownerId()]?.[d.id] || 0, read = ok && pg > 1 && d.pages;
  return `<article class="card pz-f1"><button class="pz-pdf" data-a="docGo" data-v="${id}" aria-label="${L('Chi tiết', 'Details')} ${esc(d.title)}">${ico('file-text')}<span>PDF</span></button><div class="grow"><h3>${esc(d.title)}</h3><p class="mut sm">${[docTopic(d), docFacts(d), esc(d.ver || '')].filter(Boolean).join(', ')}</p>${d.desc ? `<p class="sm ddc-d">${esc(d.desc)}</p>` : ''}${read ? `<div class="pz-rd">${pzBar(pg, d.pages)}<small>${L(`Trang ${pg}/${d.pages}`, `Page ${pg}/${d.pages}`)}</small></div>` : ''}
    <div class="row wrapx" style="gap:8px"><button class="btn s ${ok ? 'pri' : ''}" data-a="readDoc" data-v="${id}">${ok ? (read ? L('Đọc tiếp', 'Resume') : L('Đọc', 'Read')) : ico('lock') + L('Mở khóa', 'Unlock')}</button>${ok && d.dl ? `<button class="btn s" data-a="docDl" data-v="${id}">${ico('download')}${L('Tải về', 'Download')}</button>` : ''}<button class="link sm" data-a="docGo" data-v="${id}">${L('Chi tiết', 'Details')}</button></div></div></article>`;
}
function webPack(e, r) {
  const ids = packIds(e), s = pzStat(ids, r), ok = mockOpen(mockDef(e.id)), id = esc(e.id), t = packTopic(e);
  return `<div class="pz-p">${pzIco(t)}<div class="grow"><b>${esc(e.name)}</b><small>${t ? topicOf(e.level, t).name : L('Nhiều môn', 'Mixed Topics')}, ${ids.length} ${L('câu', 'questions')}, ${e.sessions.reduce((a, x) => a + x.min, 0)} ${L('phút', 'min')}${s.did ? L(`, đã làm ${s.did}/${s.n}`, `, ${s.did}/${s.n} done`) : ''}</small></div>${pzScore(s.score)}<span class="row" style="gap:8px">${ok ? `<button class="btn s" data-a="mock" data-v="${id}">${L('Tính giờ', 'Timed')}</button><button class="btn s pri" data-a="ppGo" data-v="${id}">${s.did ? L('Luyện tiếp', 'Continue') : L('Luyện', 'Practise')}</button>` : `<button class="btn s" data-a="buy" data-v="${packPlan(e.level, e.set)}">${ico('lock')}${L('Mở khóa', 'Unlock')}</button>`}</span></div>`;
}
function pzYear(y) {
  const lv = ui.level, ys = YEARS.filter(x => PP_YEARS.includes(x) || packExams(lv, x).length || ppDocs(lv, x).length), info = x => { const d = ppDocs(lv, x).length, p = packExams(lv, x).length; return [x, [d && `${d} PDF`, p && `${p} ${L('gói câu', p > 1 ? 'packs' : 'pack')}`].filter(Boolean).join(', ') || L('Đang biên soạn', 'In preparation'), d + p > 0, isPro(lv, 'y' + x)]; };
  if (!ys.includes(y)) y = ys.find(x => info(x)[2] && info(x)[3]) || ys.find(x => info(x)[2]) || ys[0];
  const r = recall(lv), docs = ppDocs(lv, y), packs = packExams(lv, y), ts = pzTopics(lv).filter(t => docs.some(d => d.topic === t.id) || packs.some(e => packTopic(e) === t.id)), cur = ts.some(t => t.id === ui.pyt) ? ui.pyt : 'all', hit = t => cur === 'all' || t === cur, D = docs.filter(d => hit(d.topic)), E = packs.filter(e => hit(packTopic(e))), any = docs.length + packs.length > 0, more = yearDocs(lv, y).length - docs.length;
  const add = isAdmin() ? `<div class="row wrapx" style="gap:8px"><button class="btn s" data-a="ppDoc" data-v="${y}">${ico('upload')}${L('Thêm PDF', 'Add PDF')}</button><button class="btn s" data-a="ppNew" data-v="${y}">${ico('list-plus')}${L('Thêm gói câu', 'Add questions')}</button></div>` : '';
  const none = t => `<div class="card pz-0"><p class="mut">${t}</p></div>`;
  return `${pzHead('nam')}${pzYears('nam', y, ys.slice().reverse().map(info))}
    <div class="row wrapx btw mt3"><h2>Practice Pack ${y}</h2>${add}</div>
    ${any && !isPro(lv, 'y' + y) ? pzLock(lv, y, L(`Practice Pack ${y} mở theo gói có năm ${y}.`, `Practice Pack ${y} comes with plans that include ${y}.`)) : ''}
    ${any ? `${pzPick(ts.map(t => [t.id, shortT(lv, t.id)]), cur)}
    <h3 class="pz-t">${ico('file-text')}${L('File PDF', 'PDF files')} <span class="mut num">${D.length}</span></h3>${D.length ? `<div class="pz-fs">${D.map(pdfRow).join('')}</div>` : none(L('Chưa có file PDF ở mục này.', 'No PDFs here yet.'))}
    <h3 class="pz-t">${ico('monitor')}${L('Làm bài trên web', 'Practise online')} <span class="mut num">${E.length}</span></h3>${E.length ? `<div class="card list">${E.map(e => webPack(e, r)).join('')}</div>` : none(L('Chưa có gói câu làm trên web ở mục này.', 'No online packs here yet.'))}` : `<div class="card pz-0 mt2">${ico('clock')}<div><h3>${L(`Practice Pack ${y} đang được biên soạn`, `Practice Pack ${y} is in preparation`)}</h3><p class="mut mt1">${L('File PDF và gói câu sẽ hiện ở đây ngay khi PassM Edu đăng. Trong lúc chờ, bạn luyện theo môn nhé.', 'PDFs and packs appear here once published. Meanwhile, practise by Topic.')}</p><button class="btn s mt2" data-a="go" data-v="practice">${L('Luyện theo môn', 'Practise by Topic')}</button></div></div>`}
    ${more > 0 ? `<p class="mt3"><button class="link" data-a="pzLib" data-v="${y}">${L(`Xem ${more} tài liệu khác của năm ${y} trong Tủ tài liệu`, `See ${more} more ${y} documents in the Library`)}</button></p>` : ''}`;
}

/* ---------- 3. Câu trong đề, xếp theo môn ---------- */
function pzExam(y) {
  const lv = ui.level, ys = mockYears(lv), nE = x => papersOf(allExams().filter(e => !e.pk && !e.free && e.level === lv && e.set === x)).length;
  if (!ys.includes(y)) y = ys.find(x => isPro(lv, 'y' + x)) || ys[0];
  const open = isPro(lv, 'y' + y), r = recall(lv), qs = yearQs(y), s = pzStat(qs.map(q => q.id), r), sat = myAttempts(lv).some(a => allExams().some(e => !e.pk && e.set === y && String(a.examKey || '').includes(e.id)));
  const rows = pzTopics(lv).map(t => { const l = qs.filter(q => q.topic === t.id); if (!l.length) return ''; const x = pzStat(l.map(q => q.id), r), left = x.n - x.did;
    return `<div class="pz-p pz-e">${pzIco(t.id)}<div class="grow"><b>${t.name}</b><small>${L(`Đã làm ${x.did}/${x.n} câu`, `${x.did}/${x.n} done`)}</small></div><span class="pz-eb">${pzBar(x.did, x.n)}</span>${pzScore(x.score)}<span class="row" style="gap:8px">${x.wrong ? `<button class="btn s" data-a="yWrong" data-v="${y}|${t.id}">${L(`Làm lại ${Math.min(15, x.wrong)} câu sai`, `Redo ${Math.min(15, x.wrong)} wrong`)}</button>` : ''}<button class="btn s pri" data-a="yDrill" data-v="${y}|${t.id}">${left ? L(`Luyện ${Math.min(15, left)} câu mới`, `Practise ${Math.min(15, left)} new`) : L(`Luyện lại ${Math.min(15, x.n)} câu`, `Repeat ${Math.min(15, x.n)}`)}</button></span></div>`; }).join('');
  return `${pzHead('de')}${pzYears('de', y, ys.slice().reverse().map(x => [x, `${nE(x)} ${L('đề', 'papers')}`, true, isPro(lv, 'y' + x)]))}
    <div class="row wrapx btw mt3"><div><h2>${L(`Câu trong đề ${y}`, `${y} exam questions`)}</h2><p class="mut mt1">${qs.length ? `${L(`${s.n} câu, đã làm ${s.did}`, `${s.n} questions, ${s.did} done`)} ${pzScore(s.score)}` : L('Câu hỏi của các đề thi thử, xếp lại theo từng môn.', 'Mock exam questions, sorted by Topic.')}</p></div><button class="btn s" data-a="pzMock" data-v="${y}">${ico('timer')}${L(`Thi đề ${y}`, `Sit a ${y} paper`)}</button></div>
    ${!open ? pzLock(lv, y, L(`Câu trong đề ${y} mở theo gói có năm ${y}.`, `These questions come with plans that include ${y}.`)) : !sat && qs.length ? `<p class="note warn mt2">${L('Bạn chưa thi đề nào của năm này. Nên thi trước rồi mới luyện ở đây, vì luyện trước sẽ lộ câu trong đề.', 'You have not sat a paper from this year. Sit one first, because practising here reveals its questions.')}</p>` : ''}
    ${rows ? `<div class="card list mt3">${rows}</div>` : open ? `<div class="card pz-0 mt3"><p class="mut">${L('Máy này chưa có khóa mở đề. Hãy nhập lại mã kích hoạt PassM Edu đã gửi.', 'This device does not have the paper key. Enter your activation code again.')}</p><button class="btn s" data-a="go" data-v="activate">${L('Nhập mã', 'Enter code')}</button></div>` : ''}`;
}

/* ---------- Sự kiện ---------- */
const yearDrill = (v, wrong) => { const [y, id] = v.split('|'); needLogin(() => { const r = recall('cfa1'), l = yearQs(y).filter(q => q.topic === id), bad = l.filter(q => r.has(q.id) && !r.get(q.id).ok), fresh = l.filter(q => !r.has(q.id)); startPractice(shuffle(wrong ? bad : fresh.length ? fresh : l).slice(0, 15), 'tutor', `${wrong ? L('Câu sai', 'Mistakes') + ', ' : ''}${setName(y)}, ${topicOf('cfa1', id).name}`); }); };
Object.assign(A, {
  yDrill(v) { yearDrill(v, false); }, yWrong(v) { yearDrill(v, true); },
  pzMock(v) { ui.msrc = v; go('mocks'); }, pzLib(v) { ui.ly = v; ui.lib = 'all'; ui.lt = 'all'; ui.lq = ''; go('library'); },
  topicPk(v) { const [lv, t] = v.split('/'); ui.level = lv; ui.pq = ''; ui.ps = 'all'; go('practice/mon/' + t); },
  topicPack(v) { ui.level = 'cfa1'; go('practice/mon/' + v); }
});
