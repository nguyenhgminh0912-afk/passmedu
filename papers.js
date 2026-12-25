'use strict';
/* ================= ĐỀ THEO NĂM: ĐĂNG LÊN WEBSITE VÀ MỞ THEO GÓI =================
   1. Quản trị viên nhập đề, chọn phần (2026, 2025...), rồi tải papers.json ở mục Đăng đề.
   2. Đề trả phí được mã hóa AES-GCM. Khóa của từng phần suy ra từ file khóa riêng, không nằm trên web.
   3. Mã kích hoạt của học viên mang theo khóa của đúng những phần đã mua. */

const YEARS = ['2027', '2026', '2025', '2024', '2023'];
/* Tên các ngăn đề do quản trị viên đặt, nằm trong shelves.json: { names: { "cfa1:2026": "..." } }. Chỉ là tên hiển thị, không đổi gói hay khóa mở đề. */
let SHELF = {};
const cleanShelf = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, String(v ?? '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)]).filter(([, v]) => v));
const shelfDef = v => (v === 'free' ? L('Miễn phí', 'Free') : v === 'sys' ? 'PassM' : v);
const shelfName = (lv, v) => SHELF[`${lv}:${v}`] || shelfDef(v);
async function loadShelves() { try { const r = await fetch('shelves.json?t=' + Math.floor(Date.now() / 3e4), { cache: 'no-cache' }); if (r.ok) SHELF = cleanShelf((await r.json()).names); } catch (e) { console.warn('shelves.json', e); } }
const setName = s => (YEARS.includes(s) ? SHELF['cfa1:' + s] || L(`Đề ${s}`, `${s} papers`) : L('Đề bổ sung', 'Extra papers'));
const setId = e => (YEARS.includes(e.set) ? e.set : 'extra');
const setScope = e => (YEARS.includes(e.set) ? 'y' + e.set : 'mock');
const scopeIn = (p, s) => s === 'any' || p.scope.includes(s) || (p.scope.includes('years') && /^y\d/.test(s));
const paperPlan = e => (e.level !== 'cfa1' ? CONFIG.levels[e.level]?.plan :  ['2025', '2026', '2027'].includes(e.set) ? `one${e.set.slice(2)}_cfa` : ['2023', '2024'].includes(e.set) ? 'past_cfa' : 'pro_cfa_l1');

let PUB = { exams: [], questions: [] }, SETKEYS = {}, GHKEY = '', GHTOKEN = '';
const localExams = () => db.exams.filter(canSee);
const allExams = () => [...localExams(), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id)), ...SAMPLE.exams];
const allPacks = () => allExams().filter(e => e.pk); // gói Practice Pack theo năm: cùng cách nhập, mã hóa và đăng như đề, nhưng không tính là đề thi thử
const paperCount = (level, sets) => PUB.exams.filter(e => e.level === level && !e.pk && !e.free && (!sets || sets.includes(e.set))).length;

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

/* ---------- Đọc đề đã đăng ----------
   papers.json chỉ là danh sách đề. Nội dung mỗi đề nằm ở file riêng (e.f), chỉ tải khi máy này có khóa mở.
   Danh sách kiểu cũ, có sẵn nội dung (e.enc hoặc e.q), vẫn đọc được. */
async function loadPapers() {
  try { const r = await fetch('papers.json?t=' + Math.floor(Date.now() / 3e4), { cache: 'no-cache' }); if (!r.ok) throw Error('HTTP ' + r.status); const l = (await r.json()).exams; if (!Array.isArray(l)) throw Error('format'); PUB.exams = l.map(e => ({ ...e, pub: true, shared: true })); PUB.err = false; }
  catch (e) { console.warn('papers.json', e); PUB.err = true; } // giữ danh sách đang có
  await openPapers();
}
const bodyMemo = new Map();
async function paperBody(e) { // { enc } hoặc { q }
  if (e.enc || e.q || !e.f) return e; if (bodyMemo.has(e.f)) return bodyMemo.get(e.f);
  for (let i = 0; ; i++) try { const r = await fetch(e.f, i ? { cache: 'reload' } : {}); if (!r.ok) throw Error('HTTP ' + r.status); const b = await r.json(); bodyMemo.set(e.f, b); return b; } catch (x) { if (i >= 2) throw x; await new Promise(r => setTimeout(r, 600 * (i + 1))); }
}
const openMemo = new Map();
async function openPapers() { // mở những đề mà máy này đang có khóa, mỗi lượt 6 đề
  const keys = Object.assign({}, ...db.users.flatMap(u => subsOf(u).map(s => s.k || {})), SETKEYS), list = PUB.exams.slice(), got = new Map(); let i = 0;
  const work = async () => { while (i < list.length) { const e = list[i++], k = keys[`${e.level}:${setId(e)}`]; if (!e.free && !e.q && !k) continue; try { const b = await paperBody(e), m = e.f && e.f + '|' + (k || ''); let q = b.q || (m && openMemo.get(m)); if (!q && b.enc && k) { q = await openQs(b.enc, k); if (m) openMemo.set(m, q); } if (q) got.set(e.id, q.map(x => ({ ...x, exam: e.id, level: e.level, set: e.set || '', is_free: !!e.free }))); } catch (x) { console.warn('paper', e.id, x.name, x.message); } } };
  await Promise.all(Array.from({ length: 6 }, work));
  PUB.questions = list.flatMap(e => got.get(e.id) || []); buildBank();
}
const paperReady = m => !m.e || m.e.sessions.every(s => s.ids.every(id => byId.has(id)));

// Câu hỏi của các đề trong một năm, dùng để luyện theo môn
const yearQs = y => allExams().filter(e => e.level === 'cfa1' && !e.pk && e.set === y).flatMap(e => e.sessions.flatMap(s => s.ids)).map(id => byId.get(id)).filter(q => q && canUse(q));
/* ---------- Quản trị: đăng đề ---------- */
const setOpts = (v, pk) => opt(pk ? YEARS.map(y => [y, `Practice Pack ${y}`]) : [...YEARS.map(y => [y, setName(y)]), ['', setName('')]], v || '');
const pkTopic = qs => { const t = new Set(qs.map(q => q.topic)); return t.size === 1 ? [...t][0] : ''; }; // gói chỉ có một môn thì ghi tên môn đó
const setField = () => `<div><label class="lab" for="is-pk">${L('Dùng làm', 'Use as')}</label><select id="is-pk" name="pk" class="fld" data-c="imPk">${opt([['', L('Đề thi thử', 'Mock exam')], ['1', 'Practice Pack']], IM.pk ? '1' : '')}</select></div><div><label class="lab" for="is-set">${L('Đề thuộc phần', 'Set')}</label><select id="is-set" name="set" class="fld" data-i="imSet">${setOpts(IM.set, IM.pk)}</select></div>`;
ui.pub = {}; ui.off = {}; // pub: đề mới có đăng hay không; off: đề đang trên website được đánh dấu gỡ
const pubOn = e => ui.pub[e.id] ?? (e.pub || PUB.exams.some(x => x.id === e.id) || e.shared);
const pubList = () => [...db.exams.filter(e => e.owner === ownerId()), ...PUB.exams.filter(e => !db.exams.some(x => x.id === e.id))];
const noSol = e => e.pub ? 0 : e.sessions.flatMap(s => s.ids).filter(id => { const q = db.custom[id]; return q && !LO(q.explanation) && !q.options.some(o => LO(o.why)); }).length;
const ghErr = s => ({ 401: L('GitHub không nhận token này: token sai hoặc đã hết hạn. Hãy nối lại.', 'GitHub rejected the token: it is wrong or expired. Connect again.'), 403: L('Token chưa có quyền ghi. Khi tạo token, mục Contents phải là Read and write.', 'The token cannot write. Set Contents to Read and write.'), 404: L('Token chưa được phép vào kho passmedu. Khi tạo token, hãy chọn đúng kho này.', 'The token has no access to the passmedu repository.'), 409: L('Website vừa được cập nhật ở nơi khác. Hãy bấm đăng lại.', 'The site was just updated elsewhere. Publish again.') }[s] || L(`GitHub báo lỗi ${s}. Hãy thử lại sau ít phút.`, `GitHub returned error ${s}. Try again in a few minutes.`));
async function gh(path, o = {}, token = GHTOKEN) {
  let r; try { r = await fetch((path[0] === '/' ? REPO.replace('/contents/', '') : REPO) + path, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...o.headers } }); } catch (e) { throw Error(L('Không kết nối được GitHub. Kiểm tra mạng rồi thử lại.', 'Could not reach GitHub. Check your connection.')); }
  if (!r.ok) { const e = Error(ghErr(r.status)); e.status = r.status; throw e; } return r;
}
const ghState = t => { const e = $('#ghs'); if (e) e.textContent = t; };
/* ---------- Gửi lên GitHub ----------
   Luôn lấy danh sách mới nhất trên GitHub làm gốc rồi thêm hoặc cập nhật vào đó. Đề chỉ bị gỡ khi được đánh dấu gỡ (ui.off).
   Mọi file của một lần đăng nằm trong một commit. */
const inWeb = id => PUB.exams.some(x => x.id === id);
const willPub = e => !e.pub && !inWeb(e.id) && pubOn(e);
const sha8 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
const fileOf = (id, h) => `de/${id.replace(/[^\w-]/g, '')}-${h}.json`;
// Đề trên máy này cần có trên website: { x: dòng trong danh sách, body: hàm tạo nội dung file }
async function localPapers() {
  const out = new Map(), skip = [];
  for (const e of db.exams.filter(e => e.owner === ownerId() && !ui.off[e.id] && (inWeb(e.id) || pubOn(e)))) {
    const ids = e.sessions.flatMap(s => s.ids), raw = ids.map(id => db.custom[id]); if (!ids.length || raw.some(q => !q)) { skip.push(e.name); continue; } // thiếu câu thì không đăng, giữ bản trên web
    const qs = raw.map(({ owner, shared, file, page, exam, is_free, required_plan, level, set, ...q }) => q), h = await sha8(JSON.stringify([qs, e.level, setId(e), !!e.free]));
    out.set(e.id, { x: { id: e.id, name: e.name, level: e.level, set: e.set || '', free: !!e.free, sessions: e.sessions, breakMin: e.breakMin || 0, ts: e.ts, ...(e.pk ? { pk: true, tp: pkTopic(raw) } : {}), h, f: fileOf(e.id, h) }, body: async () => JSON.stringify(e.free ? { q: qs } : { enc: await sealQs(qs, SETKEYS[`${e.level}:${setId(e)}`]) }) });
  }
  return { out, skip };
}
// Ghép vào danh sách đang có; trả về danh sách mới và các file cần gửi
async function mergePapers(now, mine, off) {
  const exams = [], files = new Map(), left = new Map(mine);
  for (const x of now) {
    if (off[x.id]) continue; const m = left.get(x.id); left.delete(x.id);
    if (m) { if (x.f !== m.x.f) files.set(m.x.f, m.body); exams.push(m.x); }
    else if (x.enc || x.q) { const { enc, q, ...r } = x, t = JSON.stringify(enc ? { enc } : { q }), f = fileOf(x.id, await sha8(t)); files.set(f, async () => t); exams.push({ ...r, f }); } // tách nội dung kiểu cũ ra file riêng
    else exams.push(x);
  }
  for (const m of left.values()) { files.set(m.x.f, m.body); exams.push(m.x); }
  return { exams, files };
}
const ghJson = async (p, o) => (await gh(p, o)).json(), ghPost = (p, b, method = 'POST') => ghJson(p, { method, body: JSON.stringify(b) });
async function pushPapers(mine, off) {
  const blobs = new Map();
  for (let tryNo = 0; ; tryNo++) {
    ghState(L('Đang đọc danh sách đề trên website…', 'Reading the list on the site…'));
    const head = (await ghJson('/git/ref/heads/main')).object.sha, base = (await ghJson('/git/commits/' + head)).tree.sha, has = (await ghJson('/git/trees/' + base)).tree.some(x => x.path === 'papers.json');
    const now = has ? (await ghJson('papers.json?ref=' + head, { headers: { Accept: 'application/vnd.github.raw+json' } })).exams : []; if (!Array.isArray(now)) throw Error(L('Không đọc được danh sách đề trên website, nên chưa đăng gì.', 'Could not read the list on the site, so nothing was published.'));
    const { exams, files } = await mergePapers(now, mine, off), text = JSON.stringify({ v: 2, exams });
    if (!files.size && JSON.stringify(now) === JSON.stringify(exams)) return { text, n: exams.length, same: true };
    let i = 0; for (const [f, body] of files) { i++; if (blobs.has(f)) continue; ghState(L(`Đang gửi đề ${i}/${files.size}…`, `Uploading ${i} of ${files.size}…`)); blobs.set(f, (await ghPost('/git/blobs', { content: await body(), encoding: 'utf-8' })).sha); }
    const list = (await ghPost('/git/blobs', { content: text, encoding: 'utf-8' })).sha;
    const tree = (await ghPost('/git/trees', { base_tree: base, tree: [...[...files.keys()].map(f => [f, blobs.get(f)]), ['papers.json', list]].map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })) })).sha;
    const c = (await ghPost('/git/commits', { message: `Update papers.json (${exams.length})`, tree, parents: [head] })).sha;
    try { await ghPost('/git/refs/heads/main', { sha: c, force: false }, 'PATCH'); return { text, n: exams.length }; } catch (e) { if (![409, 422].includes(e.status) || tryNo >= 3) throw e; } // có lần đăng khác vừa chen vào: đọc lại rồi ghép tiếp
  }
}
async function waitSite({ text, n }) {
  ghState(L('Đã gửi. Website đang cập nhật, thường mất khoảng một phút…', 'Sent. The site is updating, usually within a minute…'));
  for (let i = 0; i < 75; i++) {
    await new Promise(r => setTimeout(r, PUBWAIT));
    try { const r = await fetch('papers.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok && await r.text() === text) { await loadPapers(); Store.ch?.postMessage('papers'); ui.pub = {}; ui.off = {}; if (parts()[1] === 'publish') render(); ghState(''); toast(L(`Đã đăng. Website đang có ${n} đề.`, `Published. The site now has ${n} papers.`)); return true; } } catch (e) { /* thử lại ở vòng sau */ }
  }
  ghState(L(`Đã gửi ${n} đề lên GitHub, website cập nhật chậm hơn thường lệ. Không cần đăng lại, hãy tải lại trang sau vài phút.`, `${n} papers were sent, but the site is slow to refresh. No need to publish again; reload in a few minutes.`)); return false;
}
let PUBWAIT = 4000, PUBBUSY = false;
const ghSetup = () => `<details class="card mt2" ${GHTOKEN ? '' : 'open'}><summary class="b">${GHTOKEN ? L('Đã nối với GitHub. Đổi hoặc ngắt kết nối', 'Connected to GitHub. Change or disconnect') : L('Nối với GitHub một lần để đăng đề bằng một nút', 'Connect GitHub once to publish with one button')}</summary>
  <ol class="mt2" style="list-style:decimal;padding-left:22px;display:grid;gap:6px"><li><a class="link" target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=PassM+Edu+dang+de&description=Dang+papers.json&contents=write">${L('Mở trang tạo token của GitHub', 'Open the GitHub token page')}</a> ${L('và đăng nhập tài khoản chứa website.', 'and sign in to the account that holds the site.')}</li><li>${L('Mục <b>Repository access</b>: chọn <b>Only select repositories</b>, rồi chọn <b>passmedu</b>.', 'Under <b>Repository access</b>, choose <b>Only select repositories</b>, then <b>passmedu</b>.')}</li><li>${L('Mục <b>Permissions</b>: <b>Contents</b> là <b>Read and write</b>. Không cần quyền nào khác.', 'Under <b>Permissions</b>, set <b>Contents</b> to <b>Read and write</b>. Nothing else is needed.')}</li><li>${L('Bấm <b>Generate token</b>, sao chép và dán vào ô dưới.', 'Press <b>Generate token</b>, copy it and paste it below.')}</li></ol>
  <form data-s="ghSave" class="row wrapx mt2" novalidate><input type="password" name="tk" class="fld" style="flex:1 1 260px;width:auto" autocomplete="off" spellcheck="false" placeholder="github_pat_…" aria-label="Token GitHub"><button class="btn">${L('Kiểm tra và lưu', 'Check and save')}</button>${GHTOKEN ? `<button type="button" class="btn dan" data-a="ghOff">${L('Ngắt kết nối', 'Disconnect')}</button>` : ''}<p class="err" role="alert" style="flex-basis:100%"></p></form>
  <p class="mut sm mt1">${L('Token chỉ lưu trên máy này và được mã hóa bằng file khóa của bạn. Không gửi token cho ai. Khi token hết hạn, bạn tạo cái mới và dán lại.', 'The token stays on this device, encrypted with your key file. Never share it. When it expires, create a new one and paste it here.')}</p></details>`;
// Đề Level II, III luôn có tình huống. Đề không có tình huống nào mà nằm ở Level II, III thì gần như chắc chắn chọn nhầm cấp độ.
const examQs = e => e.sessions.flatMap(s => s.ids).map(id => byId.get(id));
const wrongLevel = e => { if (e.level === 'cfa1') return false; const q = examQs(e); return q.length > 0 && q.every(x => x && !x.vignette && !isEssay(x)); };
const canMove = e => !e.pub || examQs(e).every(Boolean);
const pubDiff = e => { const w = !e.pub && PUB.exams.find(x => x.id === e.id); return !!w && ['name', 'level', 'set', 'free'].some(k => (w[k] || '') !== (e[k] || '')); };
// Đề chỉ có trên website: chép về máy này để sửa, giữ nguyên mã đề và mã câu
function localExam(id) {
  const x = db.exams.find(y => y.id === id); if (x) return x; const w = PUB.exams.find(y => y.id === id); if (!w || !canMove(w)) return null;
  const { pub, shared, enc, q, f, h, ...r } = w, ids = new Set(w.sessions.flatMap(s => s.ids)); for (const y of examQs(w)) db.custom[y.id] = { ...y, owner: me.id, shared: true };
  db.deleted = db.deleted.filter(d => !ids.has(d)); const e = { ...r, sessions: structuredClone(w.sessions), owner: me.id, shared: true, src: `Website, ${me.name}`, file: null, showSrc: false }; db.exams.push(e); return e;
}
async function moveLevel(id, lv) {
  if (lv === 'cfa1') await loadTopicModel(); const e = localExam(id); if (!e || e.level === lv) return 0; const from = e.level, qs = e.sessions.flatMap((s, i) => s.ids.map(k => ({ k, part: i + 1, q: db.custom[k] }))).filter(x => x.q); e.level = lv; let n = 0;
  if (from !== 'cfa1' && lv === 'cfa1') for (const s of e.sessions) if (s.min === s.ids.length * 3) s.min = Math.round(s.ids.length * 1.5); // thời gian đặt theo Level II
  const l = qs.map(({ k, part, q }) => ({ k, part, topic: topics(lv).some(t => t.id === q.topic) ? q.topic : '', stem: q.stem, options: q.options.map(o => LO(o.text)), los: q.los, ex: LO(q.explanation), why: q.options.map(o => LO(o.why)), v: q.vignette ? { text: LO(q.vignette) } : null }));
  assignTopics(lv, l); for (const x of l) { const t = x.clash || x.topic; if (t !== db.custom[x.k].topic) n++; db.custom[x.k] = { ...db.custom[x.k], level: lv, topic: t }; }
  save(); buildBank(); return n;
}
// Gửi tên ngăn của một cấp độ lên GitHub, giữ nguyên tên ở các cấp độ khác
async function pushShelves(lv, mine) {
  for (let tryNo = 0; ; tryNo++) {
    let sha, now = {};
    try { const j = await ghJson('shelves.json?ref=main'); sha = j.sha; now = cleanShelf(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g, '')), x => x.charCodeAt(0)))).names); } catch (e) { if (e.status !== 404) throw e; }
    const names = { ...Object.fromEntries(Object.entries(now).filter(([k]) => !k.startsWith(lv + ':'))), ...mine }, u8 = new TextEncoder().encode(JSON.stringify({ v: 1, names }, null, 2));
    try { await gh('shelves.json', { method: 'PUT', body: JSON.stringify({ message: 'Rename paper shelves', content: btoa(String.fromCharCode(...u8)), branch: 'main', ...(sha ? { sha } : {}) }) }); return names; } catch (e) { if (e.status !== 409 || tryNo >= 2) throw e; }
  }
}
const shownName = (e, name) => sesName(examTitle({ ...e, name }));
function pubRow(e) {
  const mv = canMove(e), c = e.sessions.reduce((s, x) => s + x.ids.length, 0), web = inWeb(e.id), off = !!ui.off[e.id], id = esc(e.id);
  const state = off ? `<span class="tag bad">${L('Sẽ gỡ khỏi website', 'Will be removed')}</span>` : pubDiff(e) ? `<span class="tag blue">${L('Sẽ cập nhật', 'Will be updated')}</span>` : web ? `<span class="tag ok">${L('Đang trên website', 'On the website')}</span>` : pubOn(e) ? `<span class="tag blue">${L('Sẽ đăng', 'Will be published')}</span>` : `<span class="tag">${L('Chỉ trên máy này', 'This device only')}</span>`;
  const info = `<span><b style="overflow-wrap:anywhere">${esc(sesName(e.name))}</b> ${state}<span class="mut sm" style="display:block">${CONFIG.levels[e.level].name}, ${e.pk ? `Practice Pack ${e.set}` : setName(e.set)}, ${c} ${L('câu', 'questions')}${noSol(e) ? `, <b style="color:var(--warnink)">${noSol(e)} ${L('câu thiếu lời giải', 'without a solution')}</b>` : ''}</span>${wrongLevel(e) ? `<span class="sm b" style="display:block;color:var(--warnink)">${L(`Đề này không có tình huống nên có vẻ là Level I. Học viên Level I chưa thấy đề này. Hãy đổi cấp độ rồi đăng.`, `This paper has no cases, so it looks like Level I. Level I students cannot see it. Change the level, then publish.`)}</span>` : ''}</span>`;
  return `<div class="row wrapx btw" style="padding:14px 18px">${web ? `<div class="grow" style="min-width:220px">${info}</div>` : `<label class="row grow" style="min-width:220px"><input type="checkbox" data-c="pubOn" data-v="${id}" ${pubOn(e) ? 'checked' : ''} style="width:20px;height:20px;flex:none">${info}</label>`}
    <span class="row wrapx" style="gap:8px">${mv ? `<button class="btn s" data-a="pubName" data-v="${id}">${ico('pencil')}${L('Đổi tên', 'Rename')}</button>` : ''}${!mv ? `<span class="mut sm">${e.free ? L('miễn phí', 'free') : L('trả phí', 'paid')}</span>` : `<select class="fld" style="width:auto" data-c="pubLevel" data-v="${id}" aria-label="${L('Cấp độ', 'Level')}">${opt(Object.entries(CONFIG.levels).filter(([k]) => /^cfa/.test(k)).map(([k, l]) => [k, l.name]), e.level)}</select><select class="fld" style="width:auto" data-c="pubSet" data-v="${id}" aria-label="${L('Phần đề', 'Set')}">${setOpts(e.set, e.pk)}</select><select class="fld" style="width:auto" data-c="pubFree" data-v="${id}" aria-label="${L('Ai được làm', 'Who can take it')}">${opt([['', L('Học viên đã mua', 'Buyers')], ['1', L('Miễn phí', 'Free')]], e.free ? '1' : '')}</select>`}${web ? `<button class="btn s ${off ? '' : 'dan'}" data-a="pubOff" data-v="${id}">${off ? L('Giữ lại', 'Keep') : L('Gỡ khỏi web', 'Take down')}</button>` : `<button class="btn ic dan" data-a="exDel" data-v="${id}" aria-label="${L('Xóa đề', 'Delete paper')} ${esc(e.name)}">${ico('trash-2')}</button>`}</span></div>`;
}
function aPublish() {
  if (!SITE.publicKey) return aBilling();
  if (!KEYPAIR) return keyBox();
  const l = pubList(), add = l.filter(willPub).length, off = l.filter(e => ui.off[e.id]).length, mod = l.filter(e => !ui.off[e.id] && pubDiff(e)).length;
  return `<div class="card"><h2>${L('Đăng đề lên website', 'Publish papers')}</h2><p class="mut mt1" style="max-width:70ch">${L('Nhập và đăng bao nhiêu đề cũng được. Đăng đề mới không ảnh hưởng đề đang có; đề chỉ bị gỡ khi bạn bấm <b>Gỡ khỏi web</b>.', 'Import and publish as many papers as you like. Publishing never affects papers already on the site; a paper is removed only when you press <b>Take down</b>.')}</p>
    ${PUB.err ? `<p class="note warn mt2">${L('Chưa tải được danh sách đề đang có trên website. Kiểm tra mạng rồi tải lại trang. Đăng lúc này vẫn an toàn, đề cũ được giữ nguyên.', 'The list of papers on the site could not be loaded. Check your connection and reload. Publishing is still safe: existing papers are kept.')}</p>` : ''}
    <p class="b mt2">${L(`Website đang có ${PUB.exams.length} đề. Lần đăng này: thêm ${add} đề${mod ? `, cập nhật ${mod} đề` : ''}${off ? `, gỡ ${off} đề` : ''}.`, `The site has ${PUB.exams.length} papers. This time: add ${add}${mod ? `, update ${mod}` : ''}${off ? `, remove ${off}` : ''}.`)}</p>
    <div class="row wrapx mt2"><button class="btn" data-a="go" data-v="import">${ico('upload')}${L('Nhập một hoặc nhiều đề', 'Import papers')}</button><button class="btn pri" data-a="pubGo" ${l.length && GHTOKEN && !PUBBUSY ? '' : 'disabled'}>${ico('upload')}${add ? L(`Đăng ${add} đề mới lên website`, `Publish ${add} new`) : L('Cập nhật website', 'Update the site')}</button></div><p id="ghs" class="sm b mt1" role="status" style="color:var(--blueink)"></p>
    <details class="sm mt1"><summary>${L('Cách khác: tự tải file lên GitHub', 'Other way: upload the file yourself')}</summary><div class="row wrapx mt1"><button class="btn s" data-a="pubSave" ${l.length ? '' : 'disabled'}>${ico('download')}${L('Tải papers.json', 'Download papers.json')}</button><a class="btn s" target="_blank" rel="noopener" href="https://github.com/nguyenhgminh0912-afk/passmedu/upload/main">${L('Mở trang tải lên GitHub', 'Open GitHub upload')}</a></div></details></div>${ghSetup()}
  <div class="card list mt2">${l.map(pubRow).join('') || `<p class="mut" style="padding:22px 18px">${L('Chưa có đề nào. Bấm Nhập đề mới để bắt đầu.', 'No papers yet. Import one to begin.')}</p>`}</div>`;
}
Object.assign(I, { pubName(e) { const x = pubList().find(y => y.id === e.dataset.v), n = e.value.trim(); if (x) $('#pn-p').textContent = n ? shownName(x, n) : ''; } });
Object.assign(S, {
  pubName(d, f) {
    if (!isAdmin()) return; const v = f.dataset.v, name = d.name.trim().replace(/\s+/g, ' '); if (!name) return err(f, L('Hãy nhập tên đề.', 'Enter a name.'));
    const now = pubList().find(x => x.id === v); if (!now || now.name === name) return closeModal();
    if (pubList().some(x => x.id !== v && x.level === now.level && x.name.trim().toLowerCase() === name.toLowerCase())) return err(f, L('Đã có đề khác dùng tên này. Hãy chọn tên khác.', 'Another paper already has this name.'));
    const e = localExam(v); if (!e) return err(f, L('Chưa mở được đề này trên máy. Hãy tải lại trang rồi thử lại.', 'This paper could not be opened here. Reload and try again.'));
    e.name = name; if (!save()) return; buildBank(); closeModal(); render(); toast(inWeb(v) ? L('Đã đổi tên. Bấm Cập nhật website để học viên thấy tên mới.', 'Renamed. Press Update the site so students see it.') : L('Đã đổi tên đề.', 'Paper renamed.'));
  },
  async shelfNames(d, f) {
    if (!isAdmin() || !GHTOKEN) return; const lv = f.dataset.v, all = Object.keys(d), mine = cleanShelf(Object.fromEntries(all.map(v => [`${lv}:${v}`, d[v]]))), show = all.map(v => (mine[`${lv}:${v}`] || shelfDef(v)).toLowerCase());
    for (const v of all) if (mine[`${lv}:${v}`] === shelfDef(v)) delete mine[`${lv}:${v}`];
    if (new Set(show).size < show.length) return err(f, L('Hai ngăn đang trùng tên. Hãy đặt tên khác nhau.', 'Two shelves have the same name.'));
    err(f, ''); try { SHELF = await pushShelves(lv, mine); } catch (e) { return err(f, e.message); }
    closeModal(); render(); toast(L('Đã đổi tên. Học viên sẽ thấy tên mới sau khoảng một phút.', 'Renamed. Students will see it in about a minute.'));
  },
  async ghSave(d, f) {
    if (!isAdmin() || !KEYPAIR) return; const tk = d.tk.trim(); if (!tk) return err(f, L('Hãy dán token.', 'Paste the token.')); err(f, L('Đang kiểm tra…', 'Checking…'));
    try { const r = await gh('?ref=main', {}, tk); await r.json(); } catch (e) { return err(f, e.message); }
    GHTOKEN = tk; LS.set('pm2_gh', await sealQs(tk, GHKEY)); render(); toast(L('Đã nối với GitHub. Giờ bạn có thể đăng đề bằng một nút.', 'Connected. You can now publish with one button.'));
  }
});
Object.assign(A, {
  yDrill(v) { const [y, id] = v.split('|'); needLogin(() => { const l = shuffle(yearQs(y).filter(q => q.topic === id)).slice(0, 15); startPractice(l, 'tutor', `${setName(y)}, ${topicOf('cfa1', id).name}`); }); },
  ghOff() { LS.del('pm2_gh'); GHTOKEN = ''; render(); toast(L('Đã ngắt kết nối trên máy này. Muốn hủy hẳn, xóa token trong GitHub.', 'Disconnected on this device. To revoke it fully, delete the token on GitHub.')); },
  shelfEdit() {
    if (!isAdmin()) return; const lv = ui.level, vs = ['free', ...(lv === 'cfa1' ? YEARS : []), 'sys'];
    modal(`${mhead(L('Đổi tên ngăn đề', 'Rename shelves'))}${GHTOKEN ? `<form data-s="shelfNames" data-v="${lv}" class="stack" novalidate><p class="mut sm">${L('Để trống thì dùng tên gốc. Đổi tên không ảnh hưởng đề, gói bán hay quyền mở của học viên.', 'Leave blank for the default. Renaming does not affect papers, plans or access.')}</p>${vs.map(v => `<div class="mx-rn"><label for="sn-${v}">${shelfDef(v)}</label><input id="sn-${v}" name="${v}" class="fld" maxlength="40" autocomplete="off" value="${esc(SHELF[`${lv}:${v}`] || '')}" placeholder="${shelfDef(v)}"></div>`).join('')}<p class="err" role="alert"></p><button class="btn pri full">${L('Lưu và cập nhật website', 'Save and update the site')}</button></form>` : `<p>${L('Để đổi tên cho mọi học viên, hãy chọn file khóa và nối GitHub ở trang Đăng đề trước, rồi quay lại đây.', 'To rename for everyone, first choose your key file and connect GitHub on the Publish page, then come back.')}</p><button class="btn pri full mt3" data-a="shelfKey">${L('Mở trang Đăng đề', 'Open the Publish page')}</button>`}`);
  },
  shelfKey() { closeModal(); go('admin/publish'); },
  pubName(v) {
    const e = pubList().find(x => x.id === v); if (!isAdmin() || !e || !canMove(e)) return;
    modal(`${mhead(L('Đổi tên đề', 'Rename paper'))}<form data-s="pubName" data-v="${esc(v)}" class="stack" novalidate><div><label class="lab" for="pn-n">${L('Tên đề', 'Name')}</label><input id="pn-n" name="name" class="fld" maxlength="150" autocomplete="off" value="${esc(e.name)}" data-i="pubName" data-v="${esc(v)}"></div><p class="mut sm">${L('Học viên sẽ thấy:', 'Students will see:')} <b id="pn-p" style="overflow-wrap:anywhere">${esc(shownName(e, e.name))}</b></p><p class="mut sm">${L('Tên hiện đúng như bạn gõ. Đề chia hai file thì giữ chữ <b>Session 1</b>, <b>Session 2</b> trong tên để web ghép thành một đề.', 'The name appears exactly as typed. If a paper is split into two files, keep <b>Session 1</b> and <b>Session 2</b> in the names so they are paired.')}</p><p class="err" role="alert"></p><button class="btn pri full">${L('Lưu tên', 'Save name')}</button></form>`);
    const i = $('#pn-n'); i.focus(); i.select();
  },
  pubOff(v) { ui.off[v] = !ui.off[v]; render(); },
  async pubGo() {
    if (!isAdmin() || !KEYPAIR || !GHTOKEN || PUBBUSY) return;
    const off = { ...ui.off }, gone = PUB.exams.filter(e => off[e.id]);
    const run = async () => {
      if (PUBBUSY) return; PUBBUSY = true; const btn = $('[data-a=pubGo]'); if (btn) btn.disabled = true;
      try {
        const { out, skip } = await localPapers(), r = await pushPapers(out, off); if (skip.length) toast(L(`Chưa đăng vì thiếu câu hỏi trên máy này: ${skip.join(', ')}. Hãy nhập lại đề đó.`, `Not published, questions are missing on this device: ${skip.join(', ')}. Import them again.`));
        if (r.same) { await loadPapers(); ui.pub = {}; if (parts()[1] === 'publish') render(); ghState(L(`Website đã có đủ ${r.n} đề, không có gì mới để đăng.`, `The site already has all ${r.n} papers.`)); } else await waitSite(r);
      } catch (e) { console.warn(e); ghState(e.message); }
      PUBBUSY = false; const b = $('[data-a=pubGo]'); if (b) b.disabled = false;
    };
    if (!gone.length) return run();
    ask(L(`Gỡ ${gone.length} đề khỏi website?`, `Remove ${gone.length} papers from the site?`), `${L(`Sẽ gỡ: <b>${gone.map(e => esc(e.name)).join(', ')}</b>. Học viên đã mua sẽ không mở được nữa.`, `This removes: <b>${gone.map(e => esc(e.name)).join(', ')}</b>. Buyers will lose access.`)}${gone.length >= PUB.exams.length ? ` <b>${L('Website sẽ không còn đề nào ngoài đề đăng mới lần này.', 'The site will have no papers except those added now.')}</b>` : ''}`, L('Gỡ và đăng', 'Remove and publish'), () => { closeModal(); run(); }, true);
  },
  async pubSave() { // một file có đủ nội dung, dùng khi không nối được GitHub
    if (!isAdmin() || !KEYPAIR) return;
    try {
      if (PUB.err) throw Error(L('Chưa tải được danh sách đề đang có trên website. Hãy tải lại trang rồi thử lại.', 'The list on the site could not be loaded. Reload and try again.'));
      const { out } = await localPapers(), exams = [], full = async (x, b) => { const { f, h, ...r } = x; return { ...r, ...(b.enc ? { enc: b.enc } : { q: b.q }) }; };
      for (const { pub, shared, ...x } of PUB.exams) if (!ui.off[x.id] && !out.has(x.id)) exams.push(await full(x, await paperBody(x)));
      for (const m of out.values()) exams.push(await full(m.x, JSON.parse(await m.body())));
      download('papers.json', JSON.stringify({ v: 1, exams }), 'application/json'); toast(L('Đã tải papers.json. Đưa file này lên GitHub để học viên thấy đề.', 'papers.json downloaded. Upload it to GitHub to publish.'));
    } catch (e) { toast(e.message); }
  }
});
Object.assign(C, {
  pubOn(e) { ui.pub[e.dataset.v] = e.checked; render(); },
  async pubLevel(e) { const v = e.dataset.v, n = await moveLevel(v, e.value); ui.pub[v] ??= inWeb(v); render(); toast(L(`Đã đổi cấp độ${n ? ` và chỉnh lại môn của ${n} câu theo nội dung` : ''}. Bấm nút đăng để website cập nhật.`, `Level changed${n ? `, and ${n} Topics corrected` : ''}. Publish to update the site.`)); },
  pubSet(e) { const x = localExam(e.dataset.v); if (!x) return; x.set = e.value; save(); buildBank(); render(); },
  pubFree(e) { const x = localExam(e.dataset.v); if (!x) return; x.free = !!e.value; for (const id of x.sessions.flatMap(s => s.ids)) if (db.custom[id]) db.custom[id].is_free = x.free; save(); buildBank(); render(); }});
