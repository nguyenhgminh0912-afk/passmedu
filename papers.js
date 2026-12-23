'use strict';
/* ================= ĐỀ THEO NĂM: ĐĂNG LÊN WEBSITE VÀ MỞ THEO GÓI =================
   1. Quản trị viên nhập đề, chọn phần (2026, 2025...), rồi tải papers.json ở mục Đăng đề.
   2. Đề trả phí được mã hóa AES-GCM. Khóa của từng phần suy ra từ file khóa riêng, không nằm trên web.
   3. Mã kích hoạt của học viên mang theo khóa của đúng những phần đã mua. */

const YEARS = ['2027', '2026', '2025', '2024', '2023'];
const setName = s => (YEARS.includes(s) ? L(`Đề ${s}`, `${s} papers`) : L('Đề bổ sung', 'Extra papers'));
const setId = e => (YEARS.includes(e.set) ? e.set : 'extra');
const setScope = e => (YEARS.includes(e.set) ? 'y' + e.set : 'mock');
const scopeIn = (p, s) => s === 'any' || p.scope.includes(s) || (p.scope.includes('years') && /^y\d/.test(s));
const paperPlan = e => (e.level !== 'cfa1' ? CONFIG.levels[e.level]?.plan : e.set === '2026' ? 'y26_cfa' : ['2023', '2024', '2025'].includes(e.set) ? 'old_cfa' : 'pro_cfa_l1');

let PUB = { exams: [], questions: [] }, SETKEYS = {};
const localExams = () => db.exams.filter(canSee);
const allExams = () => [...localExams(), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id))];
const paperCount = (level, sets) => PUB.exams.filter(e => e.level === level && !e.free && (!sets || sets.includes(e.set))).length;

/* ---------- Mã hóa ---------- */
const bytes64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const aesKey = (k, use) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, [use]);
async function deriveSetKeys(d) {
  SETKEYS = {};
  for (const lv of Object.keys(CONFIG.levels)) for (const s of [...YEARS, 'extra']) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`passm-set|${d}|${lv}|${s}`));
    SETKEYS[`${lv}:${s}`] = bytes64(new Uint8Array(h).subarray(0, 16));
  }
}
const planKeys = plan => { const p = CONFIG.plans[plan]; return Object.fromEntries(Object.entries(SETKEYS).filter(([k]) => { const [lv, s] = k.split(':'); return p.levels.includes(lv) && scopeIn(p, s === 'extra' ? 'mock' : 'y' + s); })); };
async function sealQs(qs, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(key, 'encrypt'), new TextEncoder().encode(JSON.stringify(qs)));
  return bytes64(iv) + '.' + bytes64(new Uint8Array(c));
}
async function openQs(t, key) {
  const [iv, c] = t.split('.');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(key, 'decrypt'), unb64(c))));
}

/* ---------- Đọc đề đã đăng ---------- */
async function loadPapers() {
  try { const r = await fetch('papers.json', { cache: 'no-cache' }); if (r.ok) PUB.exams = ((await r.json()).exams || []).map(e => ({ ...e, pub: true, shared: true })); } catch (e) { console.warn('papers.json', e); }
  await openPapers();
}
async function openPapers() { // mở những đề mà máy này đang có khóa
  const keys = Object.assign({}, ...db.users.flatMap(u => subsOf(u).map(s => s.k || {})), SETKEYS), out = [];
  for (const e of PUB.exams) {
    let q = e.q; const k = keys[`${e.level}:${setId(e)}`];
    if (!q && e.enc && k) try { q = await openQs(e.enc, k); } catch (x) { console.warn('paper', e.id, x.name); }
    if (q) out.push(...q.map(x => ({ ...x, exam: e.id, level: e.level, set: e.set || '', is_free: !!e.free })));
  }
  PUB.questions = out; buildBank();
}
const paperReady = m => !m.e || m.e.sessions.every(s => s.ids.every(id => byId.has(id)));

/* ---------- Danh sách đề chia theo phần ---------- */
function mockSections(list, src) {
  const block = (t, d, l) => `<section><h2 class="mt3">${t}</h2>${d ? `<p class="mut sm mt1">${d}</p>` : ''}<div class="card list mt1">${l.map(examRow).join('')}</div></section>`;
  const free = list.filter(m => m.free), paid = list.filter(m => !m.free), own = paid.filter(m => !m.e), out = [], soon = [];
  if (free.length && (src === 'all' || src === 'free')) out.push(block(L('Làm thử miễn phí', 'Free papers'), L('Làm ngay để biết mình đang ở đâu.', 'Start here to see where you stand.'), free));
  for (const y of YEARS) {
    const l = paid.filter(m => m.e?.set === y);
    if (l.length) { if (src === 'all' || src === y) out.push(block(setName(y), '', l)); } else soon.push(y);
  }
  if (own.length && (src === 'all' || src === 'sys')) out.push(block(L('Đề PassM', 'PassM papers'), L('Mỗi lần thi, hệ thống chọn câu mới theo trọng số từng môn.', 'Each attempt draws new questions using the Topic weights.'), own));
  const extra = paid.filter(m => m.e && !YEARS.includes(m.e.set)); if (extra.length && (src === 'all' || src === 'sys')) out.push(block(L('Đề bổ sung', 'Extra papers'), '', extra));
  if (soon.length && ui.level === 'cfa1' && src === 'all') out.push(`<div class="note mt3"><b>${L('Đang biên soạn', 'In preparation')}:</b> ${soon.slice().sort().map(setName).join(', ')}. ${L('Mỗi phần sẽ mở bán khi đã có đề.', 'Each set goes on sale once it has papers.')}</div>`);
  return out.join('');
}
function mockFilters(list) {
  const f = [['all', L('Tất cả', 'All')], ...(list.some(m => m.free) ? [['free', L('Miễn phí', 'Free')]] : []), ...YEARS.filter(y => list.some(m => !m.free && m.e?.set === y)).map(y => [y, setName(y)]), ...(list.some(m => !m.free && !YEARS.includes(m.e?.set)) ? [['sys', L('Đề PassM', 'PassM papers')]] : [])];
  if (f.length === 1) return '';
  return `<div class="row wrapx" style="gap:6px" role="group" aria-label="${L('Phần đề', 'Set')}">${f.map(([v, t]) => `<button class="btn s ${ui.msrc === v ? 'on' : ''}" data-a="msrc" data-v="${v}" aria-pressed="${ui.msrc === v}">${t}</button>`).join('')}</div>`;
}

/* ---------- Quản trị: đăng đề ---------- */
const setOpts = v => opt([...YEARS.map(y => [y, setName(y)]), ['', setName('')]], v || '');
const setField = () => `<div><label class="lab" for="is-set">${L('Đề thuộc phần', 'Set')}</label><select id="is-set" name="set" class="fld" data-i="imSet">${setOpts(IM.set)}</select></div>`;
ui.pub = {};
const pubOn = e => ui.pub[e.id] ?? (e.pub || PUB.exams.some(x => x.id === e.id) || e.shared);
const pubList = () => [...db.exams.filter(e => e.owner === ownerId()), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id))];
const noSol = e => e.pub ? 0 : e.sessions.flatMap(s => s.ids).filter(id => { const q = db.custom[id]; return q && !LO(q.explanation) && !q.options.some(o => LO(o.why)); }).length;
/* Mỗi năm một khu: ô tải lên riêng, danh sách đề riêng. File thả vào khu nào thì đề thuộc khu đó. */
const YQ = { list: [], busy: null, err: [] }; // hàng chờ đọc file
ui.yr = 'all';
const SES_RE = /[ _-]*(?:session|ses|phiên|phien|(?<=[ _\-\d])s)[ _-]*([12])(?!\d)/i;
function pairFiles(files) { // hai file cùng tên, chỉ khác Session 1 và Session 2, là một đề hai phiên
  const out = [], half = new Map();
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const n = f.name.normalize('NFC'), m = n.match(SES_RE), key = m && n.replace(SES_RE, '').replace(/\.[^.]+$/, '').toLowerCase(), first = m && half.get(key);
    if (first && m[1] === '2' && first.files.length === 1) { first.files.push(f); first.name = first.files[0].name.normalize('NFC').replace(SES_RE, ''); continue; }
    const j = { files: [f], name: n }; if (m && m[1] === '1') half.set(key, j); out.push(j);
  }
  return out;
}
async function yrNext() { // đọc file kế tiếp trong hàng chờ rồi mở trang kiểm tra
  if (YQ.busy) return; const j = YQ.list.shift(); if (!j) return go('admin/publish');
  YQ.busy = j; go('admin/publish');
  const st = t => { const e = $('#yr-st'); if (e) e.textContent = `${j.name}: ${t}`; };
  try {
    const r = j.files.length === 2 ? await readTwo(j.files, j.level, st) : await readAny(j.files[0], j.level, st);
    finish(r, j.level, j.files[0], j.name);
    const y = j.name.match(/20(?:2[3-7])/)?.[0];
    Object.assign(IM, { set: j.set, yr: true, mis: y && y !== j.set ? y : '' }); ui.level = j.level;
  } catch (e) { console.warn(e); YQ.err.push(`${j.name}: ${e.message}`); YQ.busy = null; return yrNext(); }
  YQ.busy = null; go('import'); scrollTo(0, 0);
}
const paperRow = e => {
  const c = e.sessions.reduce((s, x) => s + x.ids.length, 0), p = PUB.exams.some(x => x.id === e.id);
  return `<div class="row wrapx btw" style="padding:14px 18px"><label class="row grow" style="min-width:220px"><input type="checkbox" data-c="pubOn" data-v="${esc(e.id)}" ${pubOn(e) ? 'checked' : ''} style="width:20px;height:20px;flex:none"><span><b style="overflow-wrap:anywhere">${esc(e.name)}</b><span class="mut sm" style="display:block">${c} ${L('câu', 'questions')}, ${e.sessions.length} ${L('phiên', e.sessions.length > 1 ? 'sessions' : 'session')}, ${p ? L('đang có trên website', 'on the website') : L('chưa đăng', 'not published')}${noSol(e) ? `, <b style="color:var(--warnink)">${noSol(e)} ${L('câu thiếu lời giải', 'without a solution')}</b>` : ''}</span></span></label>
    ${e.pub ? `<span class="mut sm">${e.free ? L('Miễn phí', 'Free') : L('Trả phí', 'Paid')}</span>` : `<span class="row wrapx" style="gap:8px"><select class="fld" style="width:auto" data-c="pubSet" data-v="${esc(e.id)}" aria-label="${L('Chuyển sang phần khác', 'Move to another set')}">${setOpts(e.set)}</select><select class="fld" style="width:auto" data-c="pubFree" data-v="${esc(e.id)}" aria-label="${L('Ai được làm', 'Who can take it')}">${opt([['', L('Học viên đã mua', 'Buyers')], ['1', L('Miễn phí', 'Free')]], e.free ? '1' : '')}</select><button class="btn ic dan" data-a="exDel" data-v="${esc(e.id)}" aria-label="${L('Xóa đề', 'Delete paper')} ${esc(e.name)}">${ico('trash-2')}</button></span>`}</div>`;
};
function yearBlock(s, l) {
  const v = s || 'extra', on = l.filter(e => PUB.exams.some(x => x.id === e.id)).length, plan = CONFIG.plans[paperPlan({ level: ui.level, set: s })]?.name;
  return `<section class="card list yr mt2" id="yr-${v}" aria-labelledby="yr-h-${v}"><div class="yr-h"><div class="grow"><h2 id="yr-h-${v}">${setName(s)}</h2><p class="mut sm mt1">${l.length ? L(`${l.length} đề, ${on} đang có trên website.`, `${l.length} papers, ${on} on the website.`) : L('Chưa có đề.', 'No papers yet.')} ${plan ? L(`Mở bằng gói ${plan}.`, `Unlocked by ${plan}.`) : ''}</p><button class="link sm" data-a="yrKey" data-v="${s}">${L('Đáp án nằm ở file riêng', 'Answers are in a separate file')}</button></div>
    <label class="drop yr-d">${ico('upload')}<span class="b" style="display:block">${L(`Tải đề lên ${setName(s)}`, `Upload to ${setName(s)}`)}</span><span class="mut sm">${L('Excel gồm cả đề và đáp án, hoặc PDF. Được nhiều file.', 'Excel with questions and answers, or PDF. Several at once.')}</span><input type="file" multiple accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt" data-c="yrPick" data-v="${s}"></label></div>${l.map(paperRow).join('')}</section>`;
}
function aPublish() {
  if (!SITE.publicKey) return aBilling();
  if (!KEYPAIR) return keyBox();
  const all = pubList(), n = all.filter(pubOn).length, off = all.filter(e => PUB.exams.some(x => x.id === e.id) && !pubOn(e)).length, mine = all.filter(e => e.level === ui.level), of = s => mine.filter(e => (YEARS.includes(e.set) ? e.set : '') === s), sets = [...YEARS, ''], wait = YQ.list.length + (IM ? 1 : 0);
  return `<div class="card"><h2>${L('Đăng đề lên website', 'Publish papers')}</h2><ol class="mut mt1 yr-ol"><li>${L('Thả file vào đúng năm bên dưới, kiểm tra câu hỏi rồi lưu.', 'Drop files into the right year below, check the questions and save.')}</li><li>${L('Tải papers.json. File này gồm mọi đề đang tick, cả đề cũ và cả hai chương trình.', 'Download papers.json. It holds every ticked paper, old and new, in both programmes.')}</li><li>${L('Mở GitHub, thả papers.json vào và bấm Commit changes.', 'Open GitHub, drop papers.json in and click Commit changes.')}</li></ol>
    <div class="row wrapx mt2"><button class="btn pri" data-a="pubSave" ${all.length ? '' : 'disabled'}>${ico('download')}${L(`Tải papers.json (${n} đề)`, `Download papers.json (${n})`)}</button><a class="btn" target="_blank" rel="noopener" href="https://github.com/nguyenhgminh0912-afk/passmedu/upload/main">${L('Mở trang tải lên GitHub', 'Open GitHub upload')}</a></div>
    ${off ? `<p class="note warn mt2">${L(`${off} đề đang có trên website sẽ bị gỡ xuống vì bạn đã bỏ tick.`, `${off} live papers will be removed because they are unticked.`)}</p>` : ''}</div>
  ${YQ.busy ? `<p class="note mt2" role="status"><b>${L('Đang đọc file.', 'Reading.')}</b> <span id="yr-st" style="overflow-wrap:anywhere">${esc(YQ.busy.name)}</span></p>` : wait ? `<div class="note warn mt2 row wrapx btw"><span>${L(`Còn ${wait} đề đang chờ bạn kiểm tra.`, `${wait} papers are waiting for your check.`)}</span><button class="btn s pri" data-a="yrGo">${L('Kiểm tra tiếp', 'Continue')}</button></div>` : ''}
  ${YQ.err.length ? `<div class="note bad mt2"><b>${L('Không đọc được:', 'Could not read:')}</b>${YQ.err.map(x => `<p class="sm mt1" style="overflow-wrap:anywhere">${esc(x)}</p>`).join('')}<button class="btn s mt2" data-a="yrErr">${L('Đóng', 'Dismiss')}</button></div>` : ''}
  <div class="row wrapx mt3" style="gap:10px 24px">${levelTabs()}<div class="row wrapx" style="gap:6px" role="group" aria-label="${L('Phần đề', 'Set')}">${[['all', L('Tất cả', 'All'), mine.length], ...sets.map(s => [s || 'extra', setName(s), of(s).length])].map(([v, t, c]) => `<button class="btn s ${ui.yr === v ? 'on' : ''}" data-a="yrTab" data-v="${v}" aria-pressed="${ui.yr === v}">${t} (${c})</button>`).join('')}</div></div>
  ${sets.filter(s => ui.yr === 'all' || ui.yr === (s || 'extra')).map(s => yearBlock(s, of(s))).join('')}`;
}
async function buildPapers() {
  const exams = [];
  for (const e of pubList().filter(pubOn)) {
    const raw = PUB.exams.find(x => x.id === e.id);
    if (e.pub) { const { pub, shared, ...x } = raw; exams.push(x); continue; }
    const qs = e.sessions.flatMap(s => s.ids).map(id => db.custom[id]).filter(Boolean).map(({ owner, shared, file, page, exam, is_free, required_plan, level, set, ...q }) => q);
    const x = { id: e.id, name: e.name, level: e.level, set: e.set || '', free: !!e.free, sessions: e.sessions, breakMin: e.breakMin || 0, ts: e.ts };
    if (e.free) x.q = qs; else x.enc = await sealQs(qs, SETKEYS[`${e.level}:${setId(e)}`]);
    exams.push(x);
  }
  return { v: 1, exams };
}
Object.assign(A, {
  yrTab(v) { ui.yr = v; render(); }, yrErr() { YQ.err = []; render(); },
  yrGo() { if (isAdmin()) IM ? go('import') : yrNext(); },
  yrKey(v) { if (!isAdmin()) return; if (IM) return toast(L('Hãy kiểm tra xong đề đang chờ trước.', 'Finish checking the waiting paper first.')); ui.impSet = v; ui.impKey = true; go('import'); },
  async pubSave() { if (!isAdmin() || !KEYPAIR) return; const p = await buildPapers(); download('papers.json', JSON.stringify(p), 'application/json'); toast(L('Đã tải papers.json. Đưa file này lên GitHub để học viên thấy đề.', 'papers.json downloaded. Upload it to GitHub to publish.')); }
});
Object.assign(C, {
  yrPick(e) {
    if (!isAdmin() || !e.files.length) return; const set = e.dataset.v, level = ui.level;
    YQ.err = []; YQ.list.push(...pairFiles(e.files).map(j => ({ ...j, set, level })));
    if (IM || YQ.busy) { render(); toast(L('Đã thêm vào hàng chờ.', 'Added to the queue.')); } else yrNext();
  },
  pubOn(e) { ui.pub[e.dataset.v] = e.checked; render(); },
  pubSet(e) { const x = db.exams.find(y => y.id === e.dataset.v); x.set = e.value; save(); render(); },
  pubFree(e) { const x = db.exams.find(y => y.id === e.dataset.v); x.free = !!e.value; for (const id of x.sessions.flatMap(s => s.ids)) if (db.custom[id]) db.custom[id].is_free = x.free; save(); buildBank(); render(); }
});
