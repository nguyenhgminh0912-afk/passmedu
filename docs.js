'use strict';
/* ================= ĐĂNG TÀI LIỆU VÀ PRACTICE PACK THEO NĂM =================
   docs.json là danh sách tài liệu. File PDF nằm trong thư mục tl/.
   Tài liệu theo gói được mã hóa AES-GCM bằng đúng khóa của năm đó (hoặc khóa "extra" nếu dùng chung), nên mã kích hoạt đã cấp vẫn mở được.
   db.docs trên máy quản trị chỉ giữ bản nháp: tài liệu mới, hoặc thay đổi chưa đăng. Đăng xong thì bản nháp tự dọn. */

const PP_YEARS = ['2027', '2026', '2025', '2024'], DOC_MAX = 25 * 1048576;
const DOC_META = ['title', 'desc', 'toc', 'kind', 'level', 'topic', 'year', 'src', 'ver', 'free', 'dl'];
let DOCS = { list: [], err: false };
const SAMPLE_DOCS = [
  { id: 's-note-cfa', title: 'Key Notes CFA Level I', kind: 'note', level: 'cfa1', topic: '', year: '', url: 'files/key-notes-cfa1.pdf', free: true, shared: true, src: 'PassM' },
  { id: 's-form-cfa', title: 'Formula Sheet CFA Level I', kind: 'form', level: 'cfa1', topic: '', year: '', url: 'files/formula-sheet-cfa1.pdf', free: false, shared: true, src: 'PassM' }
];
const KINDS = () => [['sgk', L('Sách, giáo trình', 'Textbook')], ['note', L('Note, tóm tắt', 'Notes')], ['form', L('Công thức', 'Formulas')], ['pp', 'Practice Pack PDF'], ['bank', L('Bộ câu hỏi', 'Question bank')]];

/* ---------- 1. Danh sách và quyền xem ---------- */
async function loadDocs() {
  try { const r = await fetch('docs.json?t=' + Math.floor(Date.now() / 3e4), { cache: 'no-cache' }); if (r.status === 404) DOCS = { list: [], err: false }; else { if (!r.ok) throw Error('HTTP ' + r.status); const l = (await r.json()).docs; if (!Array.isArray(l)) throw Error('format'); DOCS = { list: l.filter(d => CONFIG.levels[d.level]), err: false }; } }
  catch (e) { console.warn('docs.json', e); DOCS.err = true; }
}
const webDoc = id => DOCS.list.find(d => d.id === id);
const drafts = () => (isAdmin() ? db.docs.filter(d => d.owner === ownerId() && CONFIG.levels[d.level]) : []);
const adminDocs = () => { const l = drafts(), ids = new Set(l.map(d => d.id)); return [...l.map(d => ({ ...webDoc(d.id), ...d })), ...DOCS.list.filter(d => !ids.has(d.id))].sort((a, b) => (b.upd || b.ts || 0) - (a.upd || a.ts || 0)); };
const allDocs = () => [...adminDocs(), ...SAMPLE_DOCS];
const docYear = d => (YEARS.includes(d.year) ? d.year : '');
const docScope = d => (docYear(d) ? 'y' + d.year : 'study');
const docOpen = d => (d.free ? has(d.level) : isPro(d.level, docScope(d))) || !!d.owner && d.owner === ownerId();
const docPlans = d => lvPlans(d.level).filter(k => canSell(k) && (d.free || scopeIn(CONFIG.plans[k], docScope(d))));
const docNew = d => !!d.ts && Date.now() - d.ts < 14 * 864e5;
const docKey = d => `${d.level}:${docYear(d) || 'extra'}`;
const allKeys = () => Object.assign({}, ...db.users.filter(u => u.id === me?.id).flatMap(u => activeSubs(u).map(s => s.k || {})), SETKEYS);

/* ---------- 2. Đọc và mã hóa file ---------- */
async function docBytes(w) { // tải file đã đăng, giải mã nếu cần
  const r = await fetch(w.f); if (!r.ok) throw Error(L('Không tải được tài liệu. Hãy tải lại trang rồi thử lại.', 'Could not load the document. Reload and try again.'));
  const b = await r.arrayBuffer(); if (w.free) return b;
  const k = allKeys()[docKey(w)]; if (!k) throw Error(L('Máy này chưa có khóa mở tài liệu. Hãy nhập lại mã kích hoạt ở mục Gói của tôi.', 'This device has no key for this document. Enter your activation code again under My plans.'));
  try { return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aesKey(k, 'decrypt'), b.slice(12)); }
  catch (e) { throw Error(L('Không mở được tài liệu bằng mã hiện tại. Hãy nhập lại mã kích hoạt hoặc nhắn PassM Edu.', 'Your current code cannot open this document. Enter it again or message PassM Edu.')); }
}
async function docData(d) { // bản nháp có file trên máy thì đọc file đó trước
  if (d.url) { const r = await fetch(d.url); if (!r.ok) throw Error(L('Không tải được tài liệu.', 'Could not load the document.')); return r.arrayBuffer(); }
  if (d.owner && !d.web) { const b = await Files.get(d.id); if (b) return b.arrayBuffer(); }
  const w = webDoc(d.id); if (w) return docBytes(w);
  throw Error(L('File không còn trong trình duyệt này.', 'The file is no longer in this browser.'));
}
async function sealFile(buf, key) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(key, 'encrypt'), buf)), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }
const to64 = u8 => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([u8])); });
const hexOf = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
// In email người đọc mờ trên trang của tài liệu theo gói
function stampPage(c, d) {
  if (!d?.f || d.free || !me || isAdmin()) return; const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .1; g.fillStyle = '#25304A'; g.font = `600 ${Math.round(c.width / 34)}px sans-serif`; g.textAlign = 'center';
  for (const y of [.25, .6, .92]) { g.save(); g.translate(c.width / 2, c.height * y); g.rotate(-.32); g.fillText(`${me.email}  PassM Edu`, 0, 0); g.restore(); } g.restore();
}

/* ---------- 3. Thẻ tài liệu và trang chi tiết ---------- */
const docTopic = d => (d.topic ? topicOf(d.level, d.topic).name : L('Mọi môn', 'All Topics'));
const docFacts = d => [d.pages && `${d.pages} ${L('trang', 'pages')}`, d.size && mb(d.size)].filter(Boolean).join(', ');
function coverBox(d, tag = 'button', attr = '') {
  return `<${tag} class="cover ddc ${esc(d.kind)}" ${attr}><span class="ddc-t"><i>${KIND(d.kind)}</i>${docYear(d) ? `<i>${d.year}</i>` : ''}${docNew(d) ? `<i class="n">${L('Mới', 'New')}</i>` : ''}</span><b>${esc(d.title)}</b><span>${CONFIG.levels[d.level].name}</span></${tag}>`;
}
function bookCard(d) {
  const ok = docOpen(d), pg = db.lastPage[ownerId()]?.[d.id], id = esc(d.id);
  return `<div class="card book">${coverBox(d, 'button', `data-a="docGo" data-v="${id}" aria-label="${L('Chi tiết', 'Details')} ${esc(d.title)}"`)}<div class="grow ddc-b"><p class="sm b">${docTopic(d)}</p>${d.desc ? `<p class="sm ddc-d">${esc(d.desc)}</p>` : ''}<p class="mut sm">${[esc(d.src || ''), docFacts(d)].filter(Boolean).join(', ')}</p></div>
  <div class="row btw" style="padding:0 15px 14px"><button class="btn s ${ok ? 'pri' : ''}" data-a="readDoc" data-v="${id}">${ok ? (pg > 1 ? L(`Đọc tiếp trang ${pg}`, `Resume page ${pg}`) : L('Đọc', 'Read')) : ico('lock') + L('Mở khóa', 'Unlock')}</button>${isAdmin() && !d.url ? `<button class="btn ic" data-a="docEdit" data-v="${id}" aria-label="${L('Sửa', 'Edit')} ${esc(d.title)}">${ico('pencil')}</button>` : `<button class="link sm" data-a="docGo" data-v="${id}">${L('Chi tiết', 'Details')}</button>`}</div></div>`;
}
const buyRows = plans => `<div class="card list mt2">${plans.map(k => `<div class="row wrapx btw" style="padding:13px 16px"><span><b>${CONFIG.plans[k].name}</b><span class="mut sm" style="display:block">${planFeatures(k)[0]}</span></span><span class="row"><b class="num">${vnd(priceOf(k, 12))}</b><button class="btn s pri" data-a="buy" data-v="${k}">${L('Mua', 'Buy')}</button></span></div>`).join('')}</div>`;
function docPage(id) {
  const d = allDocs().find(x => x.id === id); if (!d) return `<h1>${L('Không tìm thấy tài liệu', 'Document not found')}</h1><p class="mut mt1">${L('Tài liệu có thể đã được gỡ hoặc đổi địa chỉ.', 'It may have been removed or moved.')}</p><button class="btn mt2" data-a="go" data-v="library">${L('Về tủ tài liệu', 'Back to library')}</button>`;
  const ok = docOpen(d), pg = db.lastPage[ownerId()]?.[id], plans = ok ? [] : docPlans(d), v = esc(d.id), toc = (d.toc || '').split('\n').map(x => x.trim()).filter(Boolean);
  const rel = allDocs().filter(x => x.id !== id && x.level === d.level && (d.topic && x.topic === d.topic || docYear(d) && x.year === d.year)).slice(0, 4);
  const facts = [[L('Loại', 'Type'), KIND(d.kind)], [L('Chương trình', 'Programme'), CONFIG.levels[d.level].name], [L('Môn', 'Topic'), docTopic(d)], [L('Năm', 'Year'), docYear(d) || L('Dùng chung các năm', 'All years')], [L('Số trang', 'Pages'), d.pages], [L('Dung lượng', 'Size'), d.size && mb(d.size)], [L('Phiên bản', 'Version'), esc(d.ver || '')], [L('Nguồn', 'Source'), esc(d.src || '')], [L('Ngày đăng', 'Published'), d.f && d.ts ? day(d.ts) : ''], [L('Cập nhật', 'Updated'), d.f && d.upd && day(d.upd) !== day(d.ts) ? day(d.upd) : '']].filter(x => x[1]);
  return `<button class="link" data-a="go" data-v="library">← ${L('Tủ tài liệu', 'Library')}</button>
  <div class="ddp mt2"><aside>${coverBox(d, 'div')}<div class="stack mt2">${ok ? `<button class="btn pri full" data-a="readDoc" data-v="${v}">${ico('book-open')}${pg > 1 ? L(`Đọc tiếp trang ${pg}`, `Resume page ${pg}`) : L('Đọc ngay', 'Read now')}</button>${d.dl ? `<button class="btn full" data-a="docDl" data-v="${v}">${ico('download')}${L('Tải PDF về máy', 'Download PDF')}</button>` : ''}` : ''}${isAdmin() && !d.url ? `<button class="btn full" data-a="docEdit" data-v="${v}">${ico('pencil')}${L('Sửa thông tin', 'Edit details')}</button>` : ''}</div></aside>
  <div><h1>${esc(d.title)}</h1><p class="mt1 row wrapx" style="gap:6px"><span class="tag">${docTopic(d)}</span>${docYear(d) ? `<span class="tag blue">${L('Năm', 'Year')} ${d.year}</span>` : ''}${ok ? `<span class="tag ok">${L('Bạn đang mở được', 'Open for you')}</span>` : `<span class="tag warn">${ico('lock')}${L('Cần gói', 'Needs a plan')}</span>`}</p>
    ${d.desc ? `<p class="mt2 ddp-d">${esc(d.desc)}</p>` : ''}
    ${ok ? '' : plans.length ? `<h2 class="mt3">${L('Gói mở được tài liệu này', 'Plans that include this')}</h2>${buyRows(plans)}` : `<p class="note mt2">${L('Tài liệu này chưa mở bán.', 'This document is not on sale yet.')}</p>`}
    ${toc.length ? `<h2 class="mt3">${L('Nội dung', 'Contents')}</h2><ol class="card ddp-t mt2">${toc.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <h2 class="mt3">${L('Thông tin tài liệu', 'Details')}</h2><dl class="card ddp-f mt2">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div></div>
  ${rel.length ? `<h2 class="mt4" style="margin-bottom:12px">${L('Tài liệu liên quan', 'Related')}</h2><div class="books">${rel.map(bookCard).join('')}</div>` : ''}`;
}

/* ---------- 4. Bộ lọc trong tủ tài liệu ---------- */
const DSORT = () => [['new', L('Mới cập nhật', 'Recently updated')], ['name', L('Tên A đến Z', 'Name A to Z')], ['topic', L('Theo môn', 'By Topic')]];
const docFiltered = () => ui.ly !== 'all' || ui.lib !== 'all' || ui.lo;
function docFilter(l) {
  const at = t => topics(ui.level).findIndex(x => x.id === t);
  l = l.filter(d => (ui.ly === 'all' || docYear(d) === ui.ly) && (ui.lib === 'all' || d.kind === ui.lib) && (!ui.lo || docOpen(d)));
  return ui.ls === 'name' ? l.slice().sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true })) : ui.ls === 'topic' ? l.slice().sort((a, b) => at(a.topic) - at(b.topic)) : l;
}
function docBar() {
  const l = allDocs().filter(d => d.level === ui.level), ys = YEARS.filter(y => PP_YEARS.includes(y) || l.some(d => d.year === y)), row = (t, a, cur, list) => `<div class="dfl-r"><span>${t}</span><div role="group" aria-label="${t}">${list.map(([v, n]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${cur === v}">${n}</button>`).join('')}</div></div>`;
  return `<div class="dfl card mt3">${row(L('Năm', 'Year'), 'ly', ui.ly, [['all', L('Tất cả', 'All')], ...ys.map(y => [y, `${y} (${l.filter(d => d.year === y).length})`]), ['', L('Dùng chung', 'All years')]])}${row(L('Loại', 'Type'), 'libK', ui.lib, [['all', L('Tất cả', 'All')], ...KINDS()])}
    <div class="dfl-r"><span>${L('Sắp xếp', 'Sort')}</span><div><select class="fld" data-c="ls" aria-label="${L('Sắp xếp', 'Sort')}">${opt(DSORT(), ui.ls)}</select>${isAdmin() ? '' : `<button data-a="lo" aria-pressed="${ui.lo}">${L('Chỉ tài liệu tôi mở được', 'Only what I can open')}</button>`}</div></div></div>`;
}

/* ---------- 5. Practice Pack theo năm ---------- */
const packExams = (lv, y) => allPacks().filter(e => e.level === lv && e.set === y).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const yearDocs = (lv, y) => allDocs().filter(d => d.level === lv && d.year === y);
const packYears = lv => YEARS.filter(y => PP_YEARS.includes(y) || packExams(lv, y).length || yearDocs(lv, y).length);
const packIds = e => e.sessions.flatMap(s => s.ids);
const packTopic = e => e.tp || '';
const packPlan = (lv, y) => [paperPlan({ level: lv, set: y }), CONFIG.levels[lv].plan].find(canSell) || CONFIG.levels[lv].plan;
function yearStat(lv, y) {
  const p = packExams(lv, y), qs = lv === 'cfa1' ? yearQs(y) : [], d = yearDocs(lv, y).length, mocks_ = PUB.exams.some(e => !e.pk && !e.free && e.level === lv && e.set === y), n = p.reduce((s, e) => s + packIds(e).length, 0) + qs.length;
  return { p, qs, d, n, mocks: mocks_, open: isPro(lv, 'y' + y), any: p.length > 0 || d > 0 || mocks_ || qs.length > 0 };
}
function yearCards(cur) {
  const lv = ui.level; if (lv !== 'cfa1' && !allPacks().some(e => e.level === lv)) return '';
  return `<section class="mt3" aria-label="${L('Practice Pack theo năm', 'Practice Pack by year')}"><h2>${L('Practice Pack theo năm', 'Practice Pack by year')}</h2><div class="dyk mt2">${packYears(lv).slice().reverse().map(y => { const s = yearStat(lv, y), t = !s.any ? L('Đang biên soạn', 'In preparation') : [s.n && `${s.n} ${L('câu', 'questions')}`, s.d && `${s.d} ${L('tài liệu', 'documents')}`].filter(Boolean).join(', ') || L('Chia theo 10 môn', 'Across 10 Topics'); return `<button class="${cur === y ? 'on' : ''} ${s.any ? '' : 'soon'}" data-a="go" data-v="practice/nam/${y}" ${cur === y ? 'aria-current="page"' : ''}><b>${y}${s.any && !s.open ? ico('lock') : ''}</b><span>${t}</span></button>`; }).join('')}</div></section>`;
}
function packYearRows(y) {
  const lv = ui.level, s = yearStat(lv, y), r = recall(lv), k = plain((ui.pyq || '').trim()), hit = (n, t) => (ui.pyt === 'all' || t === ui.pyt) && (!k || plain(n + ' ' + (t ? topicOf(lv, t).name : '')).includes(k));
  const line = (src, name, n, min, did, sc, btns) => `<div class="dpr"><div class="grow"><span class="dpr-s">${src}</span><b>${name}</b>${did ? `<span class="mut sm">${L(`Đã làm ${did}/${n} câu, đúng ${sc}%`, `${did}/${n} done, ${sc}% correct`)}</span>` : ''}</div><span class="num dpr-n">${n} ${L('câu', 'questions')}</span><span class="num dpr-n">${min} ${L('phút', 'min')}</span><span class="row dpr-b">${btns}</span></div>`;
  const stat = ids => { const d = ids.filter(i => r.has(i)); return [d.length, d.length ? pct(d.filter(i => r.get(i).ok).length, d.length) : 0]; };
  const packs = s.p.filter(e => hit(e.name, packTopic(e))).map(e => { const ids = packIds(e), m = mockDef(e.id), ok = mockOpen(m), id = esc(e.id); return line(`Practice Pack ${y}, ${packTopic(e) ? topicOf(lv, packTopic(e)).name : L('nhiều môn', 'mixed Topics')}`, esc(e.name), ids.length, e.sessions.reduce((a, x) => a + x.min, 0), ...stat(ids), ok ? `<button class="btn s" data-a="mock" data-v="${id}">${L('Tính giờ', 'Timed')}</button><button class="btn s pri" data-a="ppGo" data-v="${id}">${L('Luyện', 'Practise')}</button>` : `<button class="btn s" data-a="buy" data-v="${packPlan(lv, y)}">${ico('lock')}${L('Mở khóa', 'Unlock')}</button>`); }).join('');
  const auto = s.qs.length ? topics(lv).filter(t => t.weight[1] && hit(t.name, t.id)).map(t => { const l = s.qs.filter(q => q.topic === t.id); return l.length ? line(L(`Câu trong đề ${y}`, `From the ${y} papers`), t.name, l.length, Math.round(l.length * 1.5), ...stat(l.map(q => q.id)), `<button class="btn s pri" data-a="yDrill" data-v="${y}|${t.id}">${L(`Luyện ${Math.min(15, l.length)} câu`, `Practise ${Math.min(15, l.length)}`)}</button>`) : ''; }).join('') : '';
  const docs = yearDocs(lv, y).filter(d => hit(d.title, d.topic));
  return `${packs ? `<div class="card list">${packs}</div>` : ''}${auto ? `<h3 class="${packs ? 'mt3' : ''}">${L(`Luyện theo môn bằng câu trong đề ${y}`, `Drill the ${y} papers by Topic`)}</h3><p class="mut sm mt1">${L('Nên làm sau khi đã thi đề, vì bạn sẽ thấy trước câu hỏi.', 'Best after sitting the papers, since you will see their questions.')}</p><div class="card list mt2">${auto}</div>` : ''}${docs.length ? `<h3 class="${packs || auto ? 'mt3' : ''}" style="margin-bottom:12px">${L(`Tài liệu năm ${y}`, `${y} documents`)}</h3><div class="books">${docs.map(bookCard).join('')}</div>` : ''}` || (s.any ? `<div class="card"><p class="mut">${s.open ? L('Không có gói nào khớp. Thử chọn môn khác hoặc xóa ô tìm.', 'Nothing matches. Try another Topic or clear the search.') : L(`Câu hỏi năm ${y} hiện ra theo từng môn khi bạn mở gói.`, `The ${y} questions appear by Topic once your plan is active.`)}</p></div>` : `<div class="card"><h3>${L(`Practice Pack ${y} đang được biên soạn`, `Practice Pack ${y} is in preparation`)}</h3><p class="mut mt1">${L('Gói và tài liệu sẽ hiện ở đây ngay khi PassM Edu đăng.', 'Packs and documents appear here as soon as they are published.')}</p></div>`);
}
function practiceYear(y) {
  const lv = ui.level; if (!packYears(lv).includes(y)) y = packYears(lv)[0]; ui.py = y;
  const s = yearStat(lv, y), sell = packPlan(lv, y), n = t => s.p.filter(e => packTopic(e) === t).length + (s.qs.some(q => q.topic === t) ? 1 : 0) + yearDocs(lv, y).filter(d => d.topic === t).length;
  return `<button class="link" data-a="go" data-v="practice">← Practice Pack</button><div class="row wrapx btw mt1"><div><h1>Practice Pack ${y}</h1><p class="mut mt1">${s.any ? [s.p.length && L(`${s.p.length} gói`, `${s.p.length} packs`), s.n && `${s.n} ${L('câu có lời giải', 'solved questions')}`, s.d && `${s.d} ${L('tài liệu PDF', 'PDFs')}`].filter(Boolean).join(', ') || CONFIG.levels[lv].name : L('Đang biên soạn', 'In preparation')}</p></div>${isAdmin() ? `<div class="row wrapx" style="gap:8px"><button class="btn s" data-a="ppNew" data-v="${y}">${ico('list-plus')}${L('Thêm câu hỏi', 'Add questions')}</button><button class="btn s" data-a="ppDoc" data-v="${y}">${ico('upload')}${L('Thêm PDF', 'Add PDF')}</button></div>` : ''}</div>
  ${yearCards(y)}
  ${s.any && !s.open ? `<div class="note mt3 row wrapx btw"><span>${ico('lock')} ${L(`Practice Pack ${y} mở theo gói có năm ${y}.`, `Practice Pack ${y} comes with plans that include ${y}.`)}</span>${canSell(sell) ? `<button class="btn s pri" data-a="buy" data-v="${sell}">${L('Mua', 'Buy')} ${CONFIG.plans[sell].name}, ${vnd(priceOf(sell, 12))}</button>` : ''}</div>` : ''}
  <div class="packs mt3"><aside class="card"><label class="lab" for="pyq">${L('Tìm trong năm này', 'Search this year')}</label><input id="pyq" class="fld" type="search" value="${esc(ui.pyq || '')}" data-i="pyq" placeholder="${L('Tên gói hoặc môn', 'Pack or Topic')}"><div class="side mt2">${[['all', L('Tất cả môn', 'All Topics'), 0], ...topics(lv).filter(t => t.weight[1]).map(t => [t.id, t.name, n(t.id)])].map(([v, t, c]) => `<button class="${ui.pyt === v ? 'on' : ''}" data-a="pyt" data-v="${v}" aria-pressed="${ui.pyt === v}"><span>${t}</span>${c ? `<span class="num">${c}</span>` : ''}</button>`).join('')}</div></aside><div id="pyl">${packYearRows(y)}</div></div>`;
}

/* ---------- 6. Quản trị: đăng tài liệu ---------- */
Object.assign(ui, { dpub: {}, doff: {}, ly: 'all', ls: 'new', lo: false, pyt: 'all', pyq: '', impY: '', dy: '', dk: '' });
const docDiff = d => { const w = webDoc(d.id); return !!w && !!d.owner && (DOC_META.some(k => (w[k] || '') !== (d[k] || '')) || !d.web && (w.fts || 0) !== (d.fts || 0)); };
const dpubOn = d => ui.dpub[d.id] ?? (!!webDoc(d.id) || !!d.rdy);
const dTodo = () => drafts().filter(d => !ui.doff[d.id] && dpubOn(d) && (!webDoc(d.id) || docDiff(d)));
const ACCESS = d => (d.free ? L('Mọi học viên có gói', 'All students with a plan') : docYear(d) ? L(`Gói có năm ${d.year}`, `Plans with ${d.year}`) : L('Gói Trọn bộ', 'Full pack'));
function docForm(d) { // đủ mọi thông tin của một tài liệu
  const v = esc(d.id), f = (n, t, h, hint = '') => `<div><label class="lab" for="de-${n}">${t}</label>${h}${hint ? `<p class="mut sm mt1">${hint}</p>` : ''}</div>`, inp = (n, ph = '') => `<input id="de-${n}" name="${n}" class="fld" value="${esc(d[n] || '')}" placeholder="${ph}" maxlength="160">`;
  modal(`${mhead(L('Thông tin tài liệu', 'Document details'))}<form data-s="docE" data-v="${v}" class="stack" novalidate>
    ${f('title', L('Tên tài liệu', 'Title'), inp('title'))}
    ${f('desc', L('Mô tả', 'Description'), `<textarea id="de-desc" name="desc" class="fld" maxlength="900" placeholder="${L('Tài liệu này giúp gì, nên đọc khi nào', 'What it helps with and when to read it')}">${esc(d.desc || '')}</textarea>`)}
    ${f('toc', L('Mục lục, mỗi dòng một phần', 'Contents, one part per line'), `<textarea id="de-toc" name="toc" class="fld" maxlength="4000">${esc(d.toc || '')}</textarea>`)}
    <div class="grid g2">${f('level', L('Chương trình', 'Programme'), `<select id="de-level" name="level" class="fld" data-c="deLv">${opt(openLevels().map(([k, l]) => [k, l.name]), d.level)}</select>`)}${f('topic', L('Môn', 'Topic'), `<select id="de-topic" name="topic" class="fld">${docTopics(d.level, d.topic)}</select>`)}
      ${f('kind', L('Loại', 'Type'), `<select id="de-kind" name="kind" class="fld">${opt(KINDS(), d.kind)}</select>`)}${f('year', L('Năm', 'Year'), `<select id="de-year" name="year" class="fld">${opt([...YEARS.map(y => [y, y]), ['', L('Dùng chung các năm', 'All years')]], docYear(d))}</select>`)}
      ${f('src', L('Tác giả hoặc nguồn', 'Author or source'), inp('src', 'PassM Edu'))}${f('ver', L('Phiên bản', 'Version'), inp('ver', L('Ví dụ: Bản 2, 12/2026', 'e.g. Version 2, 12/2026')))}</div>
    ${f('free', L('Ai được xem', 'Who can see it'), `<select id="de-free" name="free" class="fld">${opt([['', L('Theo gói: đúng năm đã chọn, hoặc Trọn bộ', 'By plan: the chosen year, or the full pack')], ['1', L('Mọi học viên có gói', 'All students with a plan')]], d.free ? '1' : '')}</select>`, L('Chọn "Mọi học viên có gói" thì file không được mã hóa: ai có đường dẫn file đều tải được.', 'With "All students with a plan" the file is not encrypted: anyone with its link can download it.'))}
    <label class="row" style="align-items:flex-start"><input type="checkbox" name="dl" value="1" ${d.dl ? 'checked' : ''} style="width:20px;height:20px;flex:none;margin-top:3px"><span>${L('Cho học viên tải PDF về máy', 'Let students download the PDF')}</span></label>
    ${f('file', L('Thay file PDF (không bắt buộc)', 'Replace the PDF (optional)'), `<input id="de-file" name="file" type="file" accept="application/pdf,.pdf" class="fld">`, `${L('File hiện tại', 'Current file')}: ${docFacts(d) || L('chưa có', 'none')}`)}
    <p class="err" role="alert"></p><button class="btn pri full">${L('Lưu', 'Save')}</button></form>`, 640);
}
function docRow(d) {
  const w = webDoc(d.id), v = esc(d.id), off = !!ui.doff[d.id], diff = d.owner && docDiff(d), miss = [!d.desc && L('mô tả', 'description'), !d.toc && L('mục lục', 'contents'), !d.topic && d.kind !== 'form' && L('môn', 'Topic')].filter(Boolean);
  const st = off ? ['bad', L('Sẽ gỡ khỏi website', 'Will be removed')] : diff ? ['blue', L('Sẽ cập nhật', 'Will be updated')] : w ? ['ok', L('Đang trên website', 'On the website')] : dpubOn(d) ? ['blue', L('Sẽ đăng', 'Will be published')] : ['', L('Bản nháp trên máy này', 'Draft on this device')];
  const info = `<span><b style="overflow-wrap:anywhere">${esc(d.title)}</b> <span class="tag ${st[0]}">${st[1]}</span><span class="mut sm" style="display:block">${[KIND(d.kind), CONFIG.levels[d.level].name, docTopic(d), docYear(d) || L('dùng chung', 'all years'), docFacts(d)].filter(Boolean).join(', ')}. ${ACCESS(d)}${d.dl ? L(', cho tải về', ', download on') : ''}</span>${miss.length ? `<span class="sm" style="display:block;color:var(--warnink)">${L('Chưa có', 'Missing')} ${miss.join(', ')}</span>` : ''}</span>`;
  return `<div class="row wrapx btw" style="padding:14px 18px">${w ? `<div class="grow" style="min-width:220px">${info}</div>` : `<label class="row grow" style="min-width:220px"><input type="checkbox" data-c="dPub" data-v="${v}" ${dpubOn(d) ? 'checked' : ''} style="width:20px;height:20px;flex:none">${info}</label>`}<span class="row wrapx" style="gap:8px"><button class="btn s" data-a="docEdit" data-v="${v}">${ico('pencil')}${L('Chi tiết', 'Details')}</button><button class="btn s" data-a="docGo" data-v="${v}">${L('Xem trước', 'Preview')}</button>${['bank', 'pp'].includes(d.kind) ? `<button class="btn s" data-a="docQ" data-v="${v}">${L('Tách câu hỏi', 'Extract questions')}</button>` : ''}${w ? `${diff ? `<button class="btn s" data-a="docUndo" data-v="${v}">${L('Bỏ thay đổi', 'Undo changes')}</button>` : ''}<button class="btn s ${off ? '' : 'dan'}" data-a="docOff" data-v="${v}">${off ? L('Giữ lại', 'Keep') : L('Gỡ khỏi web', 'Take down')}</button>` : `<button class="btn ic dan" data-a="delDoc" data-v="${v}" aria-label="${L('Xóa', 'Delete')} ${esc(d.title)}">${ico('trash-2')}</button>`}</span></div>`;
}
function aDocs() {
  if (!SITE.publicKey) return aBilling();
  const l = adminDocs(), todo = dTodo(), add = todo.filter(d => !webDoc(d.id)).length, off = l.filter(d => ui.doff[d.id]).length, size = DOCS.list.reduce((s, d) => s + (d.size || 0), 0), n = todo.length + off, lv = 'cfa1';
  return `${KEYPAIR ? '' : keyBox() + '<div class="mt2"></div>'}<div class="card"><h2>${L('Đăng tài liệu', 'Publish documents')}</h2><p class="mut mt1" style="max-width:70ch">${L('Thả PDF vào ô dưới, điền thông tin, rồi đăng. Tài liệu theo gói được mã hóa trước khi lên website.', 'Drop PDFs below, fill in the details, then publish. Plan documents are encrypted before upload.')}</p>
    ${DOCS.err ? `<p class="note warn mt2">${L('Chưa tải được danh sách tài liệu trên website. Kiểm tra mạng rồi tải lại trang.', 'The document list could not be loaded. Check your connection and reload.')}</p>` : ''}
    <label class="drop mt2">${ico('upload')}<span class="b" style="display:block">${L('Thả tài liệu PDF vào đây, hoặc bấm để chọn', 'Drop PDFs here, or click to choose')}</span><span class="mut sm">${ui.dy ? L(`File mới sẽ vào Practice Pack năm ${ui.dy}`, `New files go to Practice Pack ${ui.dy}`) : L('Nhiều file một lần, tối đa 25 MB mỗi file. Môn, loại và năm được đề xuất từ tên file.', 'Many files at once, up to 25 MB each. Topic, type and year are suggested.')}</span><input type="file" accept="application/pdf,.pdf" multiple data-c="docBulk"></label>${ST.length ? stageBox() : ''}
    <p class="b mt3">${L(`Website đang có ${DOCS.list.length} tài liệu${size ? `, ${mb(size)}` : ''}. Lần đăng này: thêm ${add}, cập nhật ${todo.length - add}, gỡ ${off}.`, `The site has ${DOCS.list.length} documents${size ? `, ${mb(size)}` : ''}. This time: add ${add}, update ${todo.length - add}, remove ${off}.`)}</p>
    ${todo.length ? `<label class="row mt2" style="align-items:flex-start"><input type="checkbox" data-c="dOk" ${ui.dok ? 'checked' : ''} style="width:20px;height:20px;flex:none;margin-top:3px"><span>${L('Tôi là tác giả hoặc có quyền phân phối các tài liệu này', 'I wrote these documents or have the right to distribute them')}<span class="mut sm" style="display:block">${L('Sách và Practice Pack của CFA Institute, Kaplan Schweser, UWorld cần được chủ sở hữu cho phép.', 'Books and packs from CFA Institute, Kaplan Schweser or UWorld need their owner\'s permission.')}</span></span></label>` : ''}
    <div class="row wrapx mt2"><button class="btn pri" data-a="docPub" ${n && KEYPAIR && GHTOKEN && !PUBBUSY && (ui.dok || !todo.length) ? '' : 'disabled'}>${ico('upload')}${add ? L(`Đăng ${add} tài liệu`, `Publish ${add}`) : L('Cập nhật website', 'Update the site')}</button></div><p id="ghs" class="sm b mt1" role="status" style="color:var(--blueink)"></p></div>
  ${GHTOKEN || !KEYPAIR ? '' : ghSetup()}
  <div class="card mt2"><h2>${L('Practice Pack theo năm', 'Practice Pack by year')}</h2><p class="mut mt1">${L('Mỗi năm gồm gói câu hỏi có chấm điểm và tài liệu PDF.', 'Each year holds scored question packs and PDFs.')}</p>${PP_YEARS.map(y => { const p = packExams(lv, y); return `<div class="row wrapx btw" style="padding:13px 0;border-top:1px solid var(--line);margin-top:13px"><span><b>${y}</b><span class="mut sm" style="display:block">${p.length} ${L('gói câu hỏi', 'question packs')}, ${yearDocs(lv, y).length} ${L('tài liệu', 'documents')}</span></span><span class="row wrapx" style="gap:8px"><button class="btn s" data-a="ppNew" data-v="${y}">${ico('list-plus')}${L('Nhập câu hỏi', 'Import questions')}</button><button class="btn s" data-a="ppDoc" data-v="${y}">${ico('upload')}${L('Thêm PDF', 'Add PDF')}</button><button class="btn s" data-a="go" data-v="practice/nam/${y}">${L('Xem trang', 'View page')}</button></span></div>`; }).join('')}</div>
  <h2 class="mt3">${L('Tất cả tài liệu', 'All documents')}</h2><div class="card list mt2">${l.map(docRow).join('') || `<p class="mut" style="padding:22px 18px">${L('Chưa có tài liệu nào. Thả file PDF vào ô phía trên để bắt đầu.', 'No documents yet. Drop a PDF into the box above.')}</p>`}</div>`;
}

/* ---------- 7. Gửi lên GitHub: mọi file của một lần đăng nằm trong một commit ---------- */
const docFile = (id, h, free) => `tl/${id.replace(/[^\w-]/g, '')}-${h}.${free ? 'pdf' : 'bin'}`;
async function buildDoc(d) { // { x: dòng trong danh sách, body: nội dung file hoặc null nếu file không đổi }
  const w = webDoc(d.id), x = { id: d.id, ...Object.fromEntries(DOC_META.map(k => [k, d[k] || (k === 'free' || k === 'dl' ? false : '')])), pages: d.pages || 0, size: d.size || 0, ts: w?.ts || Date.now(), upd: Date.now(), fts: d.web ? w?.fts || 0 : d.fts || 0 };
  if (w && d.web && !!w.free === !!d.free && docKey(w) === docKey(d)) return { x: { ...x, h: w.h, f: w.f }, body: null };
  const raw = await docData(d); if (raw.byteLength > DOC_MAX) throw Error(L(`"${d.title}" lớn hơn 25 MB. Hãy nén PDF rồi thử lại.`, `"${d.title}" is larger than 25 MB. Compress it and retry.`));
  const key = d.free ? '' : SETKEYS[docKey(d)]; if (!d.free && !key) throw Error(L('Chưa có khóa để mã hóa tài liệu. Hãy chọn lại file khóa.', 'No key to encrypt the document. Choose your key file again.'));
  const h = await hexOf(new TextEncoder().encode([await hexOf(raw), docKey(d), !!d.free].join('|')));
  return { x: { ...x, size: raw.byteLength, h, f: docFile(d.id, h, d.free) }, body: async () => to64(d.free ? new Uint8Array(raw) : await sealFile(raw, key)) };
}
function mergeDocs(now, mine, off) {
  const left = new Map(mine), docs = []; for (const x of now) { if (off.has(x.id)) continue; const m = left.get(x.id); left.delete(x.id); docs.push(m ? m.x : x); }
  for (const m of left.values()) docs.push(m.x); const keep = new Set(docs.map(d => d.f));
  return { docs, drop: now.map(d => d.f).filter(f => f && /^tl\//.test(f) && !keep.has(f)) };
}
async function pushDocs(mine, off) {
  const blobs = new Map(), up = [...mine.values()].filter(m => m.body);
  for (let i = 0; i < up.length; i++) { ghState(L(`Đang gửi file ${i + 1}/${up.length}: ${up[i].x.title}`, `Uploading ${i + 1} of ${up.length}: ${up[i].x.title}`)); blobs.set(up[i].x.f, (await ghPost('/git/blobs', { content: await up[i].body(), encoding: 'base64' })).sha); }
  for (let tryNo = 0; ; tryNo++) {
    ghState(L('Đang cập nhật danh sách tài liệu…', 'Updating the document list…'));
    const head = (await ghJson('/git/ref/heads/main')).object.sha, base = (await ghJson('/git/commits/' + head)).tree.sha, root = (await ghJson('/git/trees/' + base)).tree;
    const now = root.some(x => x.path === 'docs.json') ? (await ghJson('docs.json?ref=' + head, { headers: { Accept: 'application/vnd.github.raw+json' } })).docs : []; if (!Array.isArray(now)) throw Error(L('Không đọc được danh sách tài liệu trên website, nên chưa đăng gì.', 'Could not read the list on the site, so nothing was published.'));
    const { docs, drop } = mergeDocs(now, mine, off), text = JSON.stringify({ v: 1, docs }), dir = root.find(x => x.path === 'tl'), have = new Set(dir && drop.length ? (await ghJson('/git/trees/' + dir.sha)).tree.map(x => 'tl/' + x.path) : []);
    const list = (await ghPost('/git/blobs', { content: text, encoding: 'utf-8' })).sha, ent = (path, sha) => ({ path, mode: '100644', type: 'blob', sha });
    const tree = (await ghPost('/git/trees', { base_tree: base, tree: [...[...blobs].map(([f, s]) => ent(f, s)), ...drop.filter(f => have.has(f)).map(f => ent(f, null)), ent('docs.json', list)] })).sha;
    const c = (await ghPost('/git/commits', { message: `Update docs.json (${docs.length})`, tree, parents: [head] })).sha;
    try { await ghPost('/git/refs/heads/main', { sha: c, force: false }, 'PATCH'); return { text, n: docs.length }; } catch (e) { if (![409, 422].includes(e.status) || tryNo >= 3) throw e; }
  }
}
async function tidyDrafts() { // bản nháp đã giống bản trên website thì dọn khỏi máy
  const done = drafts().filter(d => webDoc(d.id) && !docDiff(d)); if (!done.length) return;
  db.docs = db.docs.filter(d => !done.includes(d)); save(); for (const d of done) await Files.del(d.id).catch(() => {});
}
async function waitDocs({ text, n }) {
  ghState(L('Đã gửi. Website đang cập nhật, thường mất khoảng một phút…', 'Sent. The site is updating, usually within a minute…'));
  for (let i = 0; i < 75; i++) {
    await new Promise(r => setTimeout(r, PUBWAIT));
    try { const r = await fetch('docs.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok && await r.text() === text) { DOCS = { list: JSON.parse(text).docs, err: false }; Reader.d = null; await tidyDrafts(); Object.assign(ui, { dpub: {}, doff: {}, dok: false }); PUBBUSY = false; if (parts()[1] === 'docs') render(); toast(L(`Đã đăng. Website đang có ${n} tài liệu.`, `Published. The site now has ${n} documents.`)); return; } } catch (e) { /* thử lại ở vòng sau */ }
  }
  ghState(L('Đã gửi lên GitHub, website cập nhật chậm hơn thường lệ. Không cần đăng lại, hãy tải lại trang sau vài phút.', 'Sent, but the site is slow to refresh. No need to publish again; reload in a few minutes.'));
}

/* ---------- 8. Sự kiện ---------- */
EXTRA_PAGES.doc = docPage; HIDDEN_PAGES.push('doc');
const adm = fn => (...a) => (isAdmin() ? fn(...a) : toast(L('Chỉ quản trị viên được đăng tài liệu.', 'Only administrators can publish documents.')));
Object.assign(A, {
  docGo(v) { go('doc/' + v); }, ly(v) { ui.ly = v; render(); }, libReset() { ui.ly = ui.lib = 'all'; ui.lo = false; render(); }, lo() { ui.lo = !ui.lo; render(); }, pyt(v) { ui.pyt = v; render(); },
  async docDl(v) { const d = allDocs().find(x => x.id === v); if (!d || !d.dl || !docOpen(d)) return; try { download(d.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf', await docData(d), 'application/pdf'); } catch (e) { toast(e.message); } },
  ppGo(v) { const e = allPacks().find(x => x.id === v); if (!e) return; if (!mockOpen(mockDef(v)) || !paperReady(mockDef(v))) return A.mock(v); needLogin(() => startPractice(packIds(e).map(i => byId.get(i)).filter(q => q && !isEssay(q)), 'tutor', e.name)); },
  ppNew: adm(v => { ui.impY = v; IM = null; go('import'); }), ppOff: adm(() => { ui.impY = ''; render(); }),
  ppDoc: adm(v => { ui.dy = v; ui.dk = 'pp'; go('admin/docs'); setTimeout(() => $('.drop')?.scrollIntoView({ block: 'center' }), 60); }),
  docEdit: adm(v => { const d = adminDocs().find(x => x.id === v); if (d) docForm(d); }),
  docOff: adm(v => { ui.doff[v] = !ui.doff[v]; render(); }),
  docUndo: adm(async v => { db.docs = db.docs.filter(x => x.id !== v || x.owner !== ownerId()); save(); await Files.del(v).catch(() => {}); render(); }),
  docPub: adm(async () => {
    if (!KEYPAIR || !GHTOKEN || PUBBUSY) return; const off = new Set(DOCS.list.filter(d => ui.doff[d.id]).map(d => d.id)), todo = dTodo(); if (todo.length && !ui.dok) return;
    const run = async () => {
      if (PUBBUSY) return; PUBBUSY = true; render();
      try { ghState(L('Đang chuẩn bị file…', 'Preparing files…')); const mine = new Map(); for (const d of todo) mine.set(d.id, await buildDoc({ ...d })); await waitDocs(await pushDocs(mine, off)); } catch (e) { console.warn(e); ghState(e.message); }
      PUBBUSY = false; const b = $('[data-a=docPub]'); if (b && (dTodo().length || Object.values(ui.doff).some(Boolean)) && (ui.dok || !dTodo().length)) b.disabled = false;
    };
    if (!off.size) return run(); const names = DOCS.list.filter(d => off.has(d.id)).map(d => esc(d.title)).join(', ');
    ask(L(`Gỡ ${off.size} tài liệu khỏi website?`, `Remove ${off.size} documents?`), L(`Sẽ gỡ: <b>${names}</b>. Học viên sẽ không mở được nữa.`, `This removes: <b>${names}</b>. Students will lose access.`), L('Gỡ và đăng', 'Remove and publish'), () => { closeModal(); run(); }, true);
  })
});
Object.assign(C, {
  ls(e) { ui.ls = e.value; render(); }, dPub(e) { ui.dpub[e.dataset.v] = e.checked; render(); }, dOk(e) { ui.dok = e.checked; render(); }, deLv(e) { $('#de-topic').innerHTML = docTopics(e.value, ''); }
});
Object.assign(I, { pyq(e) { ui.pyq = e.value; $('#pyl').innerHTML = packYearRows(ui.py); icons(); } });
S.docE = async (d, f) => {
  const v = f.dataset.v, cur = adminDocs().find(x => x.id === v), file = f.elements.file?.files[0]; if (!isAdmin() || !cur) return; if (!d.title.trim()) return err(f, L('Hãy nhập tên tài liệu.', 'Enter a title.'));
  const set = { title: d.title.trim(), desc: d.desc.trim(), toc: d.toc.trim(), level: d.level, topic: d.topic, kind: d.kind, year: d.year, src: d.src.trim(), ver: d.ver.trim(), free: !!d.free, dl: !!d.dl };
  if (file) try {
    if (file.size > DOC_MAX) throw Error(L('File lớn hơn 25 MB. Hãy nén PDF rồi thử lại.', 'The file is larger than 25 MB. Compress it and retry.')); if (!await isPdf(file)) throw Error(L('Đây không phải file PDF.', 'This is not a PDF.'));
    const pdf = await openPdf(await file.arrayBuffer()); set.pages = pdf.numPages; pdf.destroy(); set.size = file.size; await Files.put(v, file); set.fts = Date.now(); set.web = false;
  } catch (e) { return err(f, e.message); }
  let x = db.docs.find(y => y.id === v && y.owner === ownerId()); if (!x) { const { h, f: _, ...r } = cur; x = { ...r, owner: me.id, web: true }; db.docs.push(x); }
  Object.assign(x, set); if (!save()) return err(f, L('Trình duyệt hết chỗ lưu. Hãy dọn bớt bản nháp.', 'Browser storage is full. Remove some drafts.')); Reader.d = null; await tidyDrafts(); closeModal(); render(); toast(webDoc(v) ? L('Đã lưu trên máy này. Bấm Cập nhật website để học viên thấy.', 'Saved here. Press Update the site so students see it.') : L('Đã lưu bản nháp.', 'Draft saved.'));
};
