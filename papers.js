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
const paperPlan = e => (e.level !== 'cfa1' ? CONFIG.levels[e.level]?.plan :  e.set === '2026' ? 'y26_cfa' : ['2023', '2024', '2025'].includes(e.set) ? 'old_cfa' : 'pro_cfa_l1');

let PUB = { exams: [], questions: [] }, SETKEYS = {}, GHKEY = '', GHTOKEN = '';
const localExams = () => db.exams.filter(canSee);
const allExams = () => [...localExams(), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id)), ...SAMPLE.exams];
const paperCount = (level, sets) => PUB.exams.filter(e => e.level === level && !e.free && (!sets || sets.includes(e.set))).length;

/* ---------- Mã hóa ---------- */
const bytes64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const aesKey = (k, use) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, [use]);
const REPO = 'https://api.github.com/repos/nguyenhgminh0912-afk/passmedu/contents/';
async function deriveSetKeys(d) {
  // Token GitHub lưu trên máy ở dạng mã hóa, chỉ đọc được sau khi chọn đúng file khóa
  GHKEY = bytes64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`passm-gh|${d}`))).subarray(0, 16)); GHTOKEN = '';
  const saved = LS.get('pm2_gh'); if (saved) try { GHTOKEN = await openQs(saved, GHKEY); } catch (e) { console.warn('gh token', e.name); }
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

// Câu hỏi của các đề trong một năm, dùng để luyện theo môn
const yearQs = y => allExams().filter(e => e.level === 'cfa1' && e.set === y).flatMap(e => e.sessions.flatMap(s => s.ids)).map(id => byId.get(id)).filter(q => q && canUse(q));
/* ---------- Quản trị: đăng đề ---------- */
const setOpts = v => opt([...YEARS.map(y => [y, setName(y)]), ['', setName('')]], v || '');
const setField = () => `<div><label class="lab" for="is-set">${L('Đề thuộc phần', 'Set')}</label><select id="is-set" name="set" class="fld" data-i="imSet">${setOpts(IM.set)}</select></div>`;
ui.pub = {};
const pubOn = e => ui.pub[e.id] ?? (e.pub || PUB.exams.some(x => x.id === e.id) || e.shared);
const pubList = () => [...db.exams.filter(e => e.owner === ownerId()), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id))];
const noSol = e => e.pub ? 0 : e.sessions.flatMap(s => s.ids).filter(id => { const q = db.custom[id]; return q && !LO(q.explanation) && !q.options.some(o => LO(o.why)); }).length;
const ghErr = s => ({ 401: L('GitHub không nhận token này: token sai hoặc đã hết hạn. Hãy nối lại.', 'GitHub rejected the token: it is wrong or expired. Connect again.'), 403: L('Token chưa có quyền ghi. Khi tạo token, mục Contents phải là Read and write.', 'The token cannot write. Set Contents to Read and write.'), 404: L('Token chưa được phép vào kho passmedu. Khi tạo token, hãy chọn đúng kho này.', 'The token has no access to the passmedu repository.'), 409: L('Website vừa được cập nhật ở nơi khác. Hãy bấm đăng lại.', 'The site was just updated elsewhere. Publish again.') }[s] || L(`GitHub báo lỗi ${s}. Hãy thử lại sau ít phút.`, `GitHub returned error ${s}. Try again in a few minutes.`));
async function gh(path, o = {}, token = GHTOKEN) {
  let r; try { r = await fetch(REPO + path, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...o.headers } }); } catch (e) { throw Error(L('Không kết nối được GitHub. Kiểm tra mạng rồi thử lại.', 'Could not reach GitHub. Check your connection.')); }
  if (!r.ok) { const e = Error(ghErr(r.status)); e.status = r.status; throw e; } return r;
}
const ghState = t => { const e = $('#ghs'); if (e) e.textContent = t; };
async function sendPapers(P, sha) {
  const text = JSON.stringify(P), u8 = new TextEncoder().encode(text); let bin = ''; for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192));
  ghState(L('Đang gửi đề lên…', 'Uploading…'));
  await gh('papers.json', { method: 'PUT', body: JSON.stringify({ message: `Update papers.json (${P.exams.length})`, content: btoa(bin), branch: 'main', ...(sha ? { sha } : {}) }) });
  ghState(L('Đã gửi. Website đang cập nhật, thường mất khoảng một phút…', 'Sent. The site is updating, usually within a minute…'));
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, PUBWAIT));
    try { const r = await fetch('papers.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok && await r.text() === text) { await loadPapers(); ui.pub = {}; if (parts()[1] === 'publish') render(); toast(L(`Đã đăng. Website đang có ${P.exams.length} đề.`, `Published. The site now has ${P.exams.length} papers.`)); return true; } } catch (e) { /* thử lại ở vòng sau */ }
  }
  ghState(L('Đã gửi lên GitHub nhưng website chưa cập nhật xong. Tải lại trang sau vài phút để kiểm tra.', 'Sent to GitHub, but the site has not refreshed yet. Reload in a few minutes.')); return false;
}
let PUBWAIT = 4000, PUBBUSY = false;
const ghSetup = () => `<details class="card mt2" ${GHTOKEN ? '' : 'open'}><summary class="b">${GHTOKEN ? L('Đã nối với GitHub. Đổi hoặc ngắt kết nối', 'Connected to GitHub. Change or disconnect') : L('Nối với GitHub một lần để đăng đề bằng một nút', 'Connect GitHub once to publish with one button')}</summary>
  <ol class="mt2" style="list-style:decimal;padding-left:22px;display:grid;gap:6px"><li><a class="link" target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=PassM+Edu+dang+de&description=Dang+papers.json&contents=write">${L('Mở trang tạo token của GitHub', 'Open the GitHub token page')}</a> ${L('và đăng nhập tài khoản chứa website.', 'and sign in to the account that holds the site.')}</li><li>${L('Mục <b>Repository access</b>: chọn <b>Only select repositories</b>, rồi chọn <b>passmedu</b>.', 'Under <b>Repository access</b>, choose <b>Only select repositories</b>, then <b>passmedu</b>.')}</li><li>${L('Mục <b>Permissions</b>: <b>Contents</b> là <b>Read and write</b>. Không cần quyền nào khác.', 'Under <b>Permissions</b>, set <b>Contents</b> to <b>Read and write</b>. Nothing else is needed.')}</li><li>${L('Bấm <b>Generate token</b>, sao chép và dán vào ô dưới.', 'Press <b>Generate token</b>, copy it and paste it below.')}</li></ol>
  <form data-s="ghSave" class="row wrapx mt2" novalidate><input type="password" name="tk" class="fld" style="flex:1 1 260px;width:auto" autocomplete="off" spellcheck="false" placeholder="github_pat_…" aria-label="Token GitHub"><button class="btn">${L('Kiểm tra và lưu', 'Check and save')}</button>${GHTOKEN ? `<button type="button" class="btn dan" data-a="ghOff">${L('Ngắt kết nối', 'Disconnect')}</button>` : ''}<p class="err" role="alert" style="flex-basis:100%"></p></form>
  <p class="mut sm mt1">${L('Token chỉ lưu trên máy này và được mã hóa bằng file khóa của bạn. Không gửi token cho ai. Khi token hết hạn, bạn tạo cái mới và dán lại.', 'The token stays on this device, encrypted with your key file. Never share it. When it expires, create a new one and paste it here.')}</p></details>`;
function aPublish() {
  if (!SITE.publicKey) return aBilling();
  if (!KEYPAIR) return keyBox();
  const l = pubList(), n = l.filter(pubOn).length;
  return `<div class="card"><h2>${L('Đăng đề lên website', 'Publish papers')}</h2><p class="mut mt1" style="max-width:70ch">${L('Đề bạn nhập chỉ nằm trên máy này cho tới khi được đăng. Tick những đề muốn có trên website rồi bấm đăng. Đề bỏ tick sẽ không còn trên website.', 'Imported papers stay on this device until published. Tick the papers you want on the site, then publish. Unticked papers are removed from the site.')}</p>
    <div class="row wrapx mt2"><button class="btn" data-a="go" data-v="import">${ico('upload')}${L('Nhập một hoặc nhiều đề', 'Import papers')}</button><button class="btn pri" data-a="pubGo" ${l.length && GHTOKEN && !PUBBUSY ? '' : 'disabled'}>${ico('upload')}${L(`Đăng lên website (${n} đề)`, `Publish to the site (${n})`)}</button></div><p id="ghs" class="sm b mt1" role="status" style="color:var(--blueink)"></p>
    <details class="sm mt1"><summary>${L('Cách khác: tự tải file lên GitHub', 'Other way: upload the file yourself')}</summary><div class="row wrapx mt1"><button class="btn s" data-a="pubSave" ${l.length ? '' : 'disabled'}>${ico('download')}${L('Tải papers.json', 'Download papers.json')}</button><a class="btn s" target="_blank" rel="noopener" href="https://github.com/nguyenhgminh0912-afk/passmedu/upload/main">${L('Mở trang tải lên GitHub', 'Open GitHub upload')}</a></div></details></div>${ghSetup()}
  <div class="card list mt2">${l.map(e => { const c = e.sessions.reduce((s, x) => s + x.ids.length, 0), p = PUB.exams.some(x => x.id === e.id); return `<div class="row wrapx btw" style="padding:14px 18px"><label class="row grow" style="min-width:220px"><input type="checkbox" data-c="pubOn" data-v="${esc(e.id)}" ${pubOn(e) ? 'checked' : ''} style="width:20px;height:20px;flex:none"><span><b style="overflow-wrap:anywhere">${esc(sesName(e.name))}</b><span class="mut sm" style="display:block">${CONFIG.levels[e.level].name}, ${c} ${L('câu', 'questions')}, ${p ? L('đang có trên website', 'on the website') : L('chưa đăng', 'not published')}${noSol(e) ? `, <b style="color:var(--warnink)">${noSol(e)} ${L('câu thiếu lời giải', 'without a solution')}</b>` : ''}</span></span></label>
    ${e.pub ? `<span class="mut sm">${setName(e.set)}, ${e.free ? L('miễn phí', 'free') : L('trả phí', 'paid')}</span>` : `<span class="row wrapx" style="gap:8px"><select class="fld" style="width:auto" data-c="pubSet" data-v="${esc(e.id)}" aria-label="${L('Phần đề', 'Set')}">${setOpts(e.set)}</select><select class="fld" style="width:auto" data-c="pubFree" data-v="${esc(e.id)}" aria-label="${L('Ai được làm', 'Who can take it')}">${opt([['', L('Học viên đã mua', 'Buyers')], ['1', L('Miễn phí', 'Free')]], e.free ? '1' : '')}</select><button class="btn ic dan" data-a="exDel" data-v="${esc(e.id)}" aria-label="${L('Xóa đề', 'Delete paper')} ${esc(e.name)}">${ico('trash-2')}</button></span>`}</div>`; }).join('') || `<p class="mut" style="padding:22px 18px">${L('Chưa có đề nào. Bấm Nhập đề mới để bắt đầu.', 'No papers yet. Import one to begin.')}</p>`}</div>`;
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
Object.assign(S, {
  async ghSave(d, f) {
    if (!isAdmin() || !KEYPAIR) return; const tk = d.tk.trim(); if (!tk) return err(f, L('Hãy dán token.', 'Paste the token.')); err(f, L('Đang kiểm tra…', 'Checking…'));
    try { const r = await gh('?ref=main', {}, tk); await r.json(); } catch (e) { return err(f, e.message); }
    GHTOKEN = tk; LS.set('pm2_gh', await sealQs(tk, GHKEY)); render(); toast(L('Đã nối với GitHub. Giờ bạn có thể đăng đề bằng một nút.', 'Connected. You can now publish with one button.'));
  }
});
Object.assign(A, {
  yDrill(v) { const [y, id] = v.split('|'); needLogin(() => { const l = shuffle(yearQs(y).filter(q => q.topic === id)).slice(0, 15); startPractice(l, 'tutor', `${setName(y)}, ${topicOf('cfa1', id).name}`); }); },
  ghOff() { LS.del('pm2_gh'); GHTOKEN = ''; render(); toast(L('Đã ngắt kết nối trên máy này. Muốn hủy hẳn, xóa token trong GitHub.', 'Disconnected on this device. To revoke it fully, delete the token on GitHub.')); },
  async pubGo() {
    if (!isAdmin() || !KEYPAIR || !GHTOKEN || PUBBUSY) return; PUBBUSY = true; const btn = $('[data-a=pubGo]'); if (btn) btn.disabled = true;
    const end = () => { PUBBUSY = false; const b = $('[data-a=pubGo]'); if (b) b.disabled = false; };
    try {
      ghState(L('Đang kiểm tra những đề đang có trên website…', 'Checking what is on the site…'));
      const f = (await (await gh('?ref=main')).json()).find(x => x.name === 'papers.json'), now = f ? (await (await gh('papers.json?ref=main', { headers: { Accept: 'application/vnd.github.raw+json' } })).json()).exams || [] : [];
      const P = await buildPapers(), gone = now.filter(e => !P.exams.some(x => x.id === e.id));
      const run = async () => { PUBBUSY = true; try { await sendPapers(P, f?.sha); } catch (e) { ghState(e.message); } end(); };
      if (!gone.length) return await run();
      end(); ghState(''); ask(L('Gỡ đề khỏi website?', 'Remove papers from the site?'), L(`Lần đăng này sẽ gỡ: <b>${gone.map(e => esc(e.name)).join(', ')}</b>. Học viên đã mua sẽ không mở được nữa. Muốn giữ, hãy quay lại và tick những đề đó.`, `This will remove: <b>${gone.map(e => esc(e.name)).join(', ')}</b>. Buyers will lose access. To keep them, go back and tick them.`), L('Gỡ và đăng', 'Remove and publish'), () => { closeModal(); run(); }, true);
    } catch (e) { ghState(e.message); end(); }
  },
  async pubSave() { if (!isAdmin() || !KEYPAIR) return; const p = await buildPapers(); download('papers.json', JSON.stringify(p), 'application/json'); toast(L('Đã tải papers.json. Đưa file này lên GitHub để học viên thấy đề.', 'papers.json downloaded. Upload it to GitHub to publish.')); }
});
Object.assign(C, {
  pubOn(e) { ui.pub[e.dataset.v] = e.checked; render(); },
  pubSet(e) { const x = db.exams.find(y => y.id === e.dataset.v); x.set = e.value; save(); render(); },
  pubFree(e) { const x = db.exams.find(y => y.id === e.dataset.v); x.free = !!e.value; for (const id of x.sessions.flatMap(s => s.ids)) if (db.custom[id]) db.custom[id].is_free = x.free; save(); buildBank(); render(); }
});
