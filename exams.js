'use strict';
/* ================= TRANG THI THỬ =================
   Chọn năm, rồi chọn đề. Mỗi đề là một thẻ gồm Phiên 1, Phiên 2 và nút thi trọn đề.
   Hai file Session 1, Session 2 của cùng một số đề tự gom về một thẻ dựa vào tên đề. */

/* ---------- Gom phiên thành đề ---------- */
function nameParts(name) { // "CFA Premium Mock 2027 De1 Session1" → đề 1, phiên 1
  const n = name.normalize('NFC'), s = n.match(RX_SES), rest = (s ? n.replace(s[0], ' ') : n).replace(/20\d\d/g, ' ');
  const m = rest.match(/(?:mock|đề|test|exam|paper|(?:^|[\s_\-])de?)[\s_\-]*(?:số|so|no\.?|#)?[\s_\-]*0*(\d{1,3})(?!\d)/i);
  return { no: m ? +m[1] : null, ses: s ? +s[1] : null };
}
// Tên đề không kèm "Session 1", "Session 2": dùng cho thẻ gồm hai phiên
const baseName = s => s.replace(RX_SES, ' ').replace(/\s+/g, ' ').replace(/[\s,_-]+$/, '').trim() || s;
const joinName = l => [...new Set(l.map(baseName))].join(' / ');
function papersOf(exams) {
  const out = new Map();
  const put = (k, no, name) => { if (!out.has(k)) out.set(k, { no, name, slots: [] }); return out.get(k); };
  for (const e of exams.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const p = nameParts(e.name), part = e.sessions.map((s, i) => ({ e, i, ids: s.ids, n: s.ids.length, min: s.min, k: e.sessions.length > 1 ? `p:${e.id}:${i}` : e.id }));
    if (p.no === null) { const g = put(e.id, null, e.name); if (part.length === 1 && p.ses) { g.slots[p.ses - 1] = part[0]; g.half = true; } else g.slots = part; continue; }
    let k = 'n' + p.no, c = 1; const at = part.length > 1 ? null : p.ses ? p.ses - 1 : 0, busy = x => x && (at === null ? x.slots.some(Boolean) : x.slots[at] || x.whole);
    while (busy(out.get(k))) k = `n${p.no}-${++c}`;
    const g = put(k, p.no, c > 1 ? e.name : ''); g.copy = c; if (at === null) { g.slots = part; g.whole = true; } else { g.slots[at] = part[0]; g.half = !!p.ses; }
  }
  return [...out.values()].map(g => {
    const have = [0, 1].map(i => g.slots[i]).filter(Boolean);
    return { ...g, have, title: g.half ? joinName(have.map(x => x.e.name)) : have[0].e.name, full: have.length < 2 ? null : g.whole || have[0].e === have[1].e ? have[0].e.id : `j:${have[0].e.id}+${have[1].e.id}` };
  }).sort((a, b) => (a.no ?? 1e3) - (b.no ?? 1e3) || (a.copy || 1) - (b.copy || 1) || a.title.localeCompare(b.title));
}
const examTitle = e => e.name; // học viên thấy đúng tên đề đã đặt
// Đề ghép từ hai phiên (j:) và một phiên lấy ra từ đề hai phiên (p:)
function virtualExam(k) {
  const find = id => allExams().find(x => x.id === id);
  if (k.startsWith('j:')) { const [a, b] = k.slice(2).split('+').map(find); return a && b && { ...a, id: k, name: joinName([a.name, b.name]), sessions: [...a.sessions, ...b.sessions], breakMin: 30, file: null, showSrc: false, free: !!(a.free && b.free) }; }
  if (k.startsWith('p:')) { const [, id, i] = k.split(':'), e = find(id), s = e?.sessions[+i]; return s && { ...e, id: k, name: `${e.name} · Session ${+i + 1}`, sessions: [s], breakMin: 0 }; }
  return null;
}
// Kết quả gần nhất và cao nhất của một phiên, dù thi riêng hay thi trong cả đề
function sesResult(slot) {
  const all_ = new Set(slot.ids), set = new Set(slot.ids.filter(id => !isEssay(byId.get(id)))), all = [];
  for (const a of myAttempts()) if (a.mode === 'mock') { const l = a.items.filter(i => set.has(i.id)); const w = (a.essays || []).filter(e => all_.has(e.id)); if (l.length + w.length && l.length + w.length >= all_.size) all.push({ id: a.id, s: w.length ? scoreMixed(l, w).pct : pct(l.filter(i => i.ok).length, l.length) }); }
  return all.length ? { last: all[0], best: Math.max(...all.map(x => x.s)), n: all.length } : null;
}

/* ---------- Các ngăn chọn ---------- */
function examShelves(lv) {
  const l = allMocks().filter(m => m.level === lv), ex = allExams().filter(e => e.level === lv && !e.pk), sys = l.filter(m => !m.e), S_ = (v, name, exams, own = []) => ({ v, name, papers: papersOf(exams), own });
  return [S_('free', shelfName(lv, 'free'), ex.filter(e => e.free), sys.filter(m => m.free)), ...(lv === 'cfa1' ? YEARS.map(y => S_(y, shelfName(lv, y), ex.filter(e => !e.free && e.set === y))) : []), S_('sys', shelfName(lv, 'sys'), ex.filter(e => !e.free && (lv !== 'cfa1' || !YEARS.includes(e.set))), sys.filter(m => !m.free))]
    .map(s => {
      const slots = s.papers.flatMap(p => p.have), defs = [...slots.map(x => mockDef(x.k)), ...s.own], done = slots.filter(sesResult).length + s.own.filter(m => myAttempts().some(a => a.examKey === m.k)).length;
      return { ...s, n: s.papers.length + s.own.length, qs: slots.reduce((t, x) => t + x.n, 0) + s.own.reduce((t, m) => t + m.ses.reduce((a, x) => a + x[0], 0), 0), units: slots.length + s.own.length, done, open: defs.length > 0 && defs.every(mockOpen), plan: s.v === 'free' ? null : slots[0] ? paperPlan(slots[0].e) : lv === 'cfa1' ? 'mock_cfa' : CONFIG.levels[lv].plan };
    });
}
const shelfNow = all => all.find(s => s.v === ui.msrc && s.n) || all.find(s => s.n && s.open && YEARS.includes(s.v)) || all.find(s => s.n && s.open) || all.find(s => s.n);
function shelfCard(s, on) {
  return `<button class="mx-s ${on ? 'on' : ''}" data-a="msrc" data-v="${s.v}" aria-pressed="${on}"><span class="mx-n">${esc(s.name)}${s.open || s.v === 'free' ? '' : ico('lock')}</span><span class="mx-m">${s.n} ${L('đề', s.n > 1 ? 'papers' : 'paper')}${s.open ? `, ${L('xong', 'done')} ${s.done}/${s.units}` : canSell(s.plan) ? `, ${vnd(priceOf(s.plan, 12))}` : ''}</span><span class="pbar"><b style="width:${s.open ? pct(s.done, s.units) : 0}%"></b></span></button>`;
}
// Thẻ trên cùng: bài đang dở, hoặc phiên nên làm tiếp trong ngăn đang chọn
function nextCard(s, next, saved) {
  const m = !saved && next && mockDef(next); if (!saved && !m) return '';
  const r = s ? s.papers.flatMap(p => p.have).map(sesResult).filter(Boolean) : [], at = x => myAttempts().findIndex(a => a.id === x.last.id), last = r.length ? r.slice().sort((a, b) => at(a) - at(b))[0].last.s : null;
  const st = !s?.open ? [] : [[`${s.done}/${s.units}`, L('phiên đã làm', 'sessions done')], ...(r.length ? [[last + '%', L('điểm gần nhất', 'latest score')], [Math.max(...r.map(x => x.best)) + '%', L('điểm cao nhất', 'best score')]] : [])];
  const n = m && m.ses.reduce((t, x) => t + x[0], 0), min = m && m.ses.reduce((t, x) => t + x[1], 0);
  return `<section class="card mx-next mt3"><div class="grow"><p class="mut sm">${saved ? L('Bài đang làm dở', 'Unfinished exam') : s.done ? L('Làm tiếp', 'Up next') : L('Bắt đầu từ đây', 'Start here')}</p><h2>${esc(sesName(saved ? saved.title : m.title))}</h2><p class="mut sm">${saved ? L('Đáp án đã được lưu, vào lại là làm tiếp đúng chỗ.', 'Your answers are saved. Pick up where you left off.') : `${n} ${L('câu', 'questions')}, ${hm(min)}`}</p></div>
    ${st.length ? `<dl>${st.map(([b, t]) => `<div><dt>${t}</dt><dd>${b}</dd></div>`).join('')}</dl>` : ''}<div class="mx-go">${saved ? `<button class="btn pri" data-a="go" data-v="exam">${L('Tiếp tục', 'Resume')}</button><button class="btn dan" data-a="xDrop">${L('Bỏ bài', 'Discard')}</button>` : `<button class="btn pri" data-a="mock" data-v="${esc(next)}">${L('Vào thi', 'Start')}</button>`}</div></section>`;
}
/* ---------- Thẻ đề ---------- */
const hm = m => (m % 60 ? `${Math.floor(m / 60) ? Math.floor(m / 60) + L(' giờ ', ' h ') : ''}${m % 60} ${L('phút', 'min')}` : `${m / 60} ${L('giờ', 'h')}`);
const goBtn = (k, ok, again, main, text) => `<button class="btn s ${main && ok ? 'pri' : ''}" data-a="mock" data-v="${esc(k)}">${ok ? text || (again ? L('Thi lại', 'Retake') : L('Vào thi', 'Start')) : ico('lock') + L('Mở khóa', 'Unlock')}</button>`;
const paperDone = p => p.have.every(sesResult);
function paperCard(p, nextK) {
  const res = p.have.map(sesResult), done = res.filter(Boolean).length, slots = p.half ? [p.slots[0], p.slots[1]] : p.have, n = p.have.reduce((s, x) => s + x.n, 0), min = p.have.reduce((s, x) => s + x.min, 0), ok = p.have.every(x => mockOpen(mockDef(x.k)));
  const tag = !ok || !done ? '' : done === p.have.length ? `<span class="tag ok">${L('Đã xong', 'Done')}</span>` : `<span class="tag blue">${L('Còn một phiên', 'One session left')}</span>`;
  return `<article class="card pc mx-p"><div class="row btw"><h3>${esc(p.title)}</h3>${tag}</div><p class="mut sm">${n} ${L('câu', 'questions')}, ${hm(min)}</p>
    ${slots.map((x, i) => { const r = x && res[p.have.indexOf(x)]; return `<div class="ps ${x ? '' : 'off'}"><span class="mx-i ${r ? 'ok' : ''}" aria-hidden="true">${r ? ico('check') : slots.length > 1 ? i + 1 : ico('file-text')}</span><div class="grow"><b>${slots.length > 1 ? `${L('Phiên', 'Session')} ${i + 1}` : L('Cả đề', 'Whole paper')}</b><span class="mut sm" style="display:block">${x ? `${x.n} ${L('câu', 'questions')}, ${x.min} ${L('phút', 'minutes')}` : L('Đang biên soạn', 'In preparation')}</span></div>${r ? `<button class="tag ${band(r.best)[0]}" data-a="go" data-v="review/${r.last.id}" title="${L('Điểm cao nhất. Bấm để xem lại bài gần nhất', 'Best score. Click to review the latest attempt')}" aria-label="${L('Cao nhất', 'Best')} ${r.best}%, ${L('xem lại bài', 'review')}">${r.best}%</button>` : ''}${x ? goBtn(x.k, ok, !!r, x.k === nextK) : ''}</div>`; }).join('')}
    ${p.full && ok ? `<button class="mx-f" data-a="mock" data-v="${esc(p.full)}">${ico('timer')}<span><b>${L('Thi trọn đề', 'Sit both sessions')}</b> ${L('như ngày thi thật, có nghỉ giữa giờ', 'like exam day, with a break')}</span>${ico('chevron-right')}</button>` : ''}</article>`;
}
function ownCard(m, nextK) {
  const l = myAttempts().filter(a => a.examKey === m.k), best = l.length ? Math.max(...l.map(a => a.score)) : null, n = m.ses.reduce((s, x) => s + x[0], 0), min = m.ses.reduce((s, x) => s + x[1], 0), ok = mockOpen(m);
  return `<article class="card pc mx-p"><div class="row btw"><h3>${esc(m.title)}</h3>${ok ? (l.length ? `<span class="tag ok">${L('Đã xong', 'Done')}</span>` : '') : ''}</div><p class="mut sm">${esc(m.sub)}</p><div class="ps"><span class="mx-i ${l.length ? 'ok' : ''}" aria-hidden="true">${ico(l.length ? 'check' : 'file-text')}</span><div class="grow"><b>${n} ${L('câu', 'questions')}</b><span class="mut sm" style="display:block">${hm(min)}</span></div>${best === null ? '' : `<button class="tag ${band(best)[0]}" data-a="go" data-v="review/${l[0].id}">${best}%</button>`}${goBtn(m.k, ok, l.length > 0, m.k === nextK)}</div></article>`;
}
function topicDrills(s) {
  const qs = yearQs(s.v); if (!qs.length) return ''; const ids = new Set(qs.map(q => q.id)), n = {}, st = Object.fromEntries(byTopic(myAttempts('cfa1').flatMap(a => a.items).filter(i => ids.has(i.id))).map(x => [x.id, x.score])); for (const q of qs) n[q.topic] = (n[q.topic] || 0) + 1;
  const ts = topics('cfa1').filter(t => n[t.id]).sort((a, b) => (st[a.id] ?? 101) - (st[b.id] ?? 101));
  return `<div class="card mt3"><h2>${L('Luyện theo môn bằng câu trong đề', 'Drill these papers by Topic')}</h2><p class="mut sm mt1">${L('Mỗi lượt 15 câu, có lời giải ngay. Nên làm sau khi đã thi đề, vì bạn sẽ thấy trước câu hỏi.', '15 questions with instant solutions. Best after sitting the paper, since you will see its questions.')}</p><div class="row wrapx mt2" style="gap:6px">${ts.map(t => `<button class="btn s" data-a="yDrill" data-v="${s.v}|${t.id}">${t.short || t.name} (${n[t.id]})${st[t.id] === undefined ? '' : ` <span class="tag ${band(st[t.id])[0]}">${st[t.id]}%</span>`}</button>`).join('')}</div></div>`;
}
function mocks() {
  const saved = X.saved(), all = examShelves(ui.level), s = shelfNow(all), yr = s && YEARS.includes(s.v);
  const next = s?.open ? s.papers.flatMap(p => p.have).find(x => !sesResult(x))?.k || s.own.find(m => !myAttempts().some(a => a.examKey === m.k))?.k : null;
  const buy = s && !s.open ? `<div class="note mt2 row wrapx btw"><span>${L(`Mở ${s.n} đề trong phần này: thi như thật, có lời giải từng phương án.`, `Unlock all ${s.n} papers here, with a rationale for every option.`)}</span><span class="row wrapx" style="gap:8px">${canSell('pro_cfa_l1') && ui.level === 'cfa1' ? `<button class="btn s" data-a="buy" data-v="pro_cfa_l1">${L('Trọn bộ', 'Full pack')} ${vnd(priceOf('pro_cfa_l1', 12))}</button>` : ''}${canSell(s.plan) ? `<button class="btn s pri" data-a="buy" data-v="${s.plan}">${L('Mua', 'Buy')} ${CONFIG.plans[s.plan].name}, ${vnd(priceOf(s.plan, 12))}</button>` : ''}</span></div>` : '';
  const has_ = all.filter(x => x.n), soon = all.filter(x => !x.n && YEARS.includes(x.v)), cards = !s ? [] : [...s.papers.map(p => [paperDone(p), () => paperCard(p, next)]), ...s.own.map(m => [myAttempts().some(a => a.examKey === m.k), () => ownCard(m, next)])];
  const nd = cards.filter(x => x[0]).length, flt = s?.open && cards.length > 3 && nd > 0 && nd < cards.length, f = flt ? ui.mf || 'all' : 'all', view = cards.filter(x => f === 'all' || x[0] === (f === 'done'));
  return `<div class="row wrapx btw mx-h"><div><h1>${L('Thi thử', 'Mock exams')}</h1><p class="mut mt1">${ui.level === 'cfa1' ? L('Mỗi đề gồm hai phiên. Thi từng phiên hoặc thi trọn đề như ngày thật.', 'Each paper has two sessions. Sit one at a time, or both as on exam day.') : LV_INFO()[ui.level].slice(0, 2).join('. ') + '.'}</p></div><div class="row wrapx">${levelTabs()}${isAdmin() ? `<button class="btn s" data-a="go" data-v="admin/publish">${L('Quản lý đề', 'Manage papers')}</button>` : ''}</div></div>
  ${nextCard(s, next, saved)}
  <div class="mx-row mt3"><div class="mx-ss" role="group" aria-label="${L('Chọn bộ đề', 'Choose a set')}">${has_.map(x => shelfCard(x, x === s)).join('')}</div>${isAdmin() ? `<button class="btn s" data-a="shelfEdit">${ico('pencil')}${L('Đổi tên', 'Rename')}</button>` : ''}</div>
  ${soon.length ? `<p class="mut sm mt1">${L('Sắp có:', 'Coming soon:')} ${soon.map(x => esc(x.name)).join(', ')}</p>` : ''}
  ${s ? `<div class="row wrapx btw mt3"><h2>${s.v === 'free' && !SHELF[`${ui.level}:free`] ? L('Đề miễn phí', 'Free papers') : s.v === 'sys' && !SHELF[`${ui.level}:sys`] ? L('Đề PassM', 'PassM papers') : YEARS.includes(s.v) ? esc(setName(s.v)) : esc(s.name)}</h2>${flt ? `<div class="mx-seg" role="group" aria-label="${L('Lọc đề', 'Filter papers')}">${[['all', L('Tất cả', 'All'), cards.length], ['todo', L('Chưa xong', 'To do'), cards.length - nd], ['done', L('Đã xong', 'Done'), nd]].map(([k, t, c]) => `<button data-a="mxf" data-v="${k}" aria-pressed="${f === k}">${t} <span class="num">${c}</span></button>`).join('')}</div>` : ''}</div>${s.v === 'sys' && s.own.length ? `<p class="mut sm mt1" style="max-width:70ch">${L('Mỗi lần thi, hệ thống chọn câu mới theo trọng số từng môn. Ngân hàng còn nhỏ nên có nhiều câu tính toán cùng dạng.', 'Each attempt draws new questions by Topic weight. The bank is small, so many calculation questions share a pattern.')}</p>` : ''}${buy}
  <div class="pcs mx-c mt2">${view.map(x => x[1]()).join('')}</div>${yr && s.open ? topicDrills(s) : ''}` : ''}${fullFormat(ui.level)}`;
}
Object.assign(A, { mxf(v) { ui.mf = v; render(); } });
