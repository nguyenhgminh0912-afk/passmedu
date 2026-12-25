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
    return { ...g, have, title: g.no === null ? g.name.replace(RX_SES, ' ').replace(/[\s,_-]+$/, '').trim() || g.name : g.copy > 1 ? `${L('Đề', 'Paper')} ${g.no} (${g.copy})` : `${L('Đề', 'Paper')} ${g.no}`, full: have.length < 2 ? null : g.whole || have[0].e === have[1].e ? have[0].e.id : `j:${have[0].e.id}+${have[1].e.id}` };
  }).sort((a, b) => (a.no ?? 1e3) - (b.no ?? 1e3) || (a.copy || 1) - (b.copy || 1) || a.title.localeCompare(b.title));
}
const examTitle = e => { const p = nameParts(e.name); return p.no === null ? e.name : `${e.level === 'cfa1' ? 'CFA ' : CONFIG.levels[e.level].name + ' '}${YEARS.includes(e.set) ? e.set + ' ' : ''}Mock ${p.no}${p.ses && e.sessions.length === 1 ? `, Session ${p.ses}` : ''}`; };
// Đề ghép từ hai phiên (j:) và một phiên lấy ra từ đề hai phiên (p:)
function virtualExam(k) {
  const find = id => allExams().find(x => x.id === id);
  if (k.startsWith('j:')) { const [a, b] = k.slice(2).split('+').map(find); return a && b && { ...a, id: k, name: examTitle(a).replace(/, Session \d$/, ''), sessions: [...a.sessions, ...b.sessions], breakMin: 30, file: null, showSrc: false, free: !!(a.free && b.free) }; }
  if (k.startsWith('p:')) { const [, id, i] = k.split(':'), e = find(id), s = e?.sessions[+i]; return s && { ...e, id: k, name: `${examTitle(e)}, Session ${+i + 1}`, sessions: [s], breakMin: 0 }; }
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
  const l = allMocks().filter(m => m.level === lv), ex = allExams().filter(e => e.level === lv), sys = l.filter(m => !m.e), S_ = (v, name, exams, own = []) => ({ v, name, papers: papersOf(exams), own });
  return [S_('free', L('Miễn phí', 'Free'), ex.filter(e => e.free), sys.filter(m => m.free)), ...(lv === 'cfa1' ? YEARS.map(y => S_(y, y, ex.filter(e => !e.free && e.set === y))) : []), S_('sys', 'PassM', ex.filter(e => !e.free && (lv !== 'cfa1' || !YEARS.includes(e.set))), sys.filter(m => !m.free))]
    .map(s => {
      const slots = s.papers.flatMap(p => p.have), defs = [...slots.map(x => mockDef(x.k)), ...s.own], done = slots.filter(sesResult).length + s.own.filter(m => myAttempts().some(a => a.examKey === m.k)).length;
      return { ...s, n: s.papers.length + s.own.length, qs: slots.reduce((t, x) => t + x.n, 0) + s.own.reduce((t, m) => t + m.ses.reduce((a, x) => a + x[0], 0), 0), units: slots.length + s.own.length, done, open: defs.length > 0 && defs.every(mockOpen), plan: s.v === 'free' ? null : slots[0] ? paperPlan(slots[0].e) : lv === 'cfa1' ? 'mock_cfa' : CONFIG.levels[lv].plan };
    });
}
const shelfNow = all => all.find(s => s.v === ui.msrc && s.n) || all.find(s => s.n && s.open && YEARS.includes(s.v)) || all.find(s => s.n && s.open) || all.find(s => s.n);
function shelfCard(s, on) {
  if (!s.n) return `<div class="yc off"><span class="yn">${s.name}</span><span class="sm">${L('Đang biên soạn', 'In preparation')}</span></div>`;
  return `<button class="yc ${on ? 'on' : ''}" data-a="msrc" data-v="${s.v}" aria-pressed="${on}"><span class="row btw"><span class="yn">${s.name}</span>${s.v === 'free' ? '' : s.open ? `${ico('lock-open')}<span class="sr">${L('Đã mở', 'Open')}</span>` : ico('lock')}</span><span class="sm">${s.n} ${L('đề', s.n > 1 ? 'papers' : 'paper')}, ${s.qs} ${L('câu', 'questions')}</span>${s.open ? `<span class="pbar"><b style="width:${pct(s.done, s.units)}%"></b></span><span class="mut sm">${L(`Đã làm ${s.done}/${s.units}`, `${s.done}/${s.units} done`)}</span>` : canSell(s.plan) ? `<span class="b num">${vnd(priceOf(s.plan, 12))}</span>` : ''}</button>`;
}

/* ---------- Thẻ đề ---------- */
const hm = m => (m % 60 ? `${Math.floor(m / 60) ? Math.floor(m / 60) + L(' giờ ', ' h ') : ''}${m % 60} ${L('phút', 'min')}` : `${m / 60} ${L('giờ', 'h')}`);
const goBtn = (k, ok, again, main, text) => `<button class="btn s ${main && ok ? 'pri' : ''}" data-a="mock" data-v="${esc(k)}">${ok ? text || (again ? L('Thi lại', 'Retake') : L('Vào thi', 'Start')) : ico('lock') + L('Mở khóa', 'Unlock')}</button>`;
function paperCard(p, nextK) {
  const res = p.have.map(sesResult), done = res.filter(Boolean).length, slots = p.half ? [p.slots[0], p.slots[1]] : p.have, n = p.have.reduce((s, x) => s + x.n, 0), min = p.have.reduce((s, x) => s + x.min, 0), ok = p.have.every(x => mockOpen(mockDef(x.k)));
  const tag = !ok ? '' : done === p.have.length ? `<span class="tag ok">${L('Đã làm', 'Done')}</span>` : done ? `<span class="tag blue">${L('Còn một phiên', 'One session left')}</span>` : `<span class="tag">${L('Chưa làm', 'Not started')}</span>`;
  return `<article class="card pc"><div class="row btw"><h3 class="yn" style="overflow-wrap:anywhere">${esc(p.title)}</h3>${tag}</div><p class="mut sm">${n} ${L('câu', 'questions')}, ${hm(min)}</p>
    ${slots.map((x, i) => { const r = x && res[p.have.indexOf(x)]; return `<div class="ps ${x ? '' : 'off'}"><div class="grow"><b>${slots.length > 1 ? `${L('Phiên', 'Session')} ${i + 1}` : L('Cả đề', 'Whole paper')}</b><span class="mut sm" style="display:block">${x ? `${x.n} ${L('câu', 'questions')}, ${x.min} ${L('phút', 'minutes')}` : L('Đang biên soạn', 'In preparation')}</span></div>${r ? `<button class="tag ${band(r.best)[0]}" data-a="go" data-v="review/${r.last.id}" title="${L('Xem lại bài gần nhất', 'Review the latest attempt')}">${L('Cao nhất', 'Best')} ${r.best}%</button>` : ''}${x ? goBtn(x.k, ok, !!r, x.k === nextK) : ''}</div>`; }).join('')}
    ${p.full && ok ? `<div class="pf"><span class="mut sm">${L('Như ngày thi thật: hai phiên, nghỉ giữa giờ.', 'Like exam day: two sessions with a break.')}</span>${goBtn(p.full, ok, false, false, L('Thi trọn đề', 'Sit both sessions'))}</div>` : ''}</article>`;
}
function ownCard(m, nextK) {
  const l = myAttempts().filter(a => a.examKey === m.k), best = l.length ? Math.max(...l.map(a => a.score)) : null, n = m.ses.reduce((s, x) => s + x[0], 0), min = m.ses.reduce((s, x) => s + x[1], 0), ok = mockOpen(m);
  return `<article class="card pc"><div class="row btw"><h3 class="yn">${esc(m.title)}</h3>${ok ? `<span class="tag ${l.length ? 'ok' : ''}">${l.length ? L('Đã làm', 'Done') : L('Chưa làm', 'Not started')}</span>` : ''}</div><p class="mut sm">${esc(m.sub)}</p><div class="ps"><div class="grow"><b>${n} ${L('câu', 'questions')}</b><span class="mut sm" style="display:block">${hm(min)}</span></div>${best === null ? '' : `<button class="tag ${band(best)[0]}" data-a="go" data-v="review/${l[0].id}">${L('Cao nhất', 'Best')} ${best}%</button>`}${goBtn(m.k, ok, l.length > 0, m.k === nextK)}</div></article>`;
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
  return `<div class="row wrapx btw"><div><h1>${L('Thi thử', 'Mock exams')}</h1><p class="mut mt1">${ui.level === 'cfa1' ? L('Chọn năm, chọn đề, rồi vào phòng thi.', 'Choose a year, choose a paper, then enter the exam room.') : LV_INFO()[ui.level].slice(0, 2).join('. ') + '.'}</p></div><div class="row wrapx">${levelTabs()}${isAdmin() ? `<button class="btn s" data-a="go" data-v="admin/publish">${L('Quản lý đề', 'Manage papers')}</button>` : ''}</div></div>
  ${saved ? `<div class="note warn mt2 row wrapx btw"><span><b>${esc(sesName(saved.title))}</b> ${L('đang làm dở', 'is unfinished')}</span><span class="row"><button class="btn s dan" data-a="xDrop">${L('Bỏ bài', 'Discard')}</button><button class="btn s pri" data-a="go" data-v="exam">${L('Tiếp tục', 'Resume')}</button></span></div>` : ''}
  <div class="years mt3 ${ui.level === 'cfa1' ? '' : 'few'}" role="group" aria-label="${L('Chọn năm', 'Choose a year')}">${all.filter(x => x.n || YEARS.includes(x.v)).map(x => shelfCard(x, x === s)).join('')}</div>
  ${s ? `<h2 class="mt4">${s.v === 'free' ? L('Đề miễn phí', 'Free papers') : s.v === 'sys' ? L('Đề PassM', 'PassM papers') : setName(s.v)}</h2>${s.v === 'sys' && s.own.length ? `<p class="mut sm mt1" style="max-width:70ch">${L('Mỗi lần thi, hệ thống chọn câu mới theo trọng số từng môn. Ngân hàng còn nhỏ nên có nhiều câu tính toán cùng dạng.', 'Each attempt draws new questions by Topic weight. The bank is small, so many calculation questions share a pattern.')}</p>` : ''}${buy}
  <div class="pcs mt2">${s.papers.map(p => paperCard(p, next)).join('')}${s.own.map(m => ownCard(m, next)).join('')}</div>${yr && s.open ? topicDrills(s) : ''}` : ''}${fullFormat(ui.level)}`;
}
