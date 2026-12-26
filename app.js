'use strict';
/* ================= 1. HẰNG SỐ ================= */
const CONFIG = {
  brand: 'PassM', suffix: 'Edu', mps: 70, borderline: 50, targetSec: 90, minScreen: 900,
  levels: { cfa1: { name: 'CFA Level I', plan: 'pro_cfa_l1' }, cfa2: { name: 'CFA Level II', plan: 'pro_cfa_l2' }, cfa3: { name: 'CFA Level III', plan: 'pro_cfa_l3' } },
  plans: {}, coupons: {}, // billing.js + site-config.json
  mocks: {
    full: { level: 'cfa1', free: false, sessions: [[90, 135], [90, 135]], breakMin: 30 },
    half: { level: 'cfa1', free: false, sessions: [[30, 45]] },
    mini: { level: 'cfa1', free: true, sessions: [[20, 30]] },
    demo: { level: 'cfa1', free: true, sessions: [[10, 15]] }
  }
};
// demo.html: bản xem thử giao diện học viên, dữ liệu lưu riêng, không nhận đơn
const DEMO = /\/demo(\.html)?$/.test(location.pathname), dk = k => (DEMO ? 'demo_' + k : k);
const KEY = { db: 'pm2_db', user: 'pm2_user', theme: 'pm2_theme', lang: 'pm2_lang', exam: 'pm2_exam_', prac: 'pm2_practice' };

/* ================= 2. TIỆN ÍCH ================= */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(dk(k))); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(dk(k), JSON.stringify(v)); return true; } catch (e) { toast(L('Không lưu được: bộ nhớ trình duyệt đã đầy hoặc bị chặn.', 'Could not save: browser storage is full or blocked.')); return false; } }, del(k) { try { localStorage.removeItem(dk(k)); } catch (e) {} } };
let lang = LS.get(KEY.lang) || 'vi';
let examEn = false; // phòng thi chuẩn dùng giao diện tiếng Anh như khi thi
const L = (vi, en) => (lang === 'vi' && !examEn ? vi : en);
const LO = o => (o ? (typeof o === 'string' ? o : o[lang] || o.vi || o.en || '') : '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
const icons = () => window.lucide && lucide.createIcons();
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const vnd = n => n.toLocaleString('vi-VN') + 'đ';
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const when = t => new Date(t).toLocaleString(L('vi-VN', 'en-GB'), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = t => new Date(t).toLocaleDateString(L('vi-VN', 'en-GB'));
const hms = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), p = n => String(n).padStart(2, '0'); return (h ? h + ':' : '') + p(m) + ':' + p(s % 60); };
const dur = s => { s = Math.round(s); return s < 60 ? s + L(' giây', 's') : Math.floor(s / 60) + L(' phút ', 'm ') + (s % 60 ? s % 60 + L(' giây', 's') : ''); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const addMonths = (t, n) => { const d = new Date(t); d.setMonth(d.getMonth() + n); return d.getTime(); };
function math(x, block) { try { return katex.renderToString(x, { displayMode: !!block, throwOnError: false }); } catch (e) { return `<code>${esc(x)}</code>`; } }
// $...$ là công thức trong dòng, $$...$$ là công thức riêng dòng
function tex(s) { return String(s ?? '').replace(/\\\$/g, '\uE000').split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map((p, i) => (i % 2 ? (p.startsWith('$$') ? math(p.slice(2, -2), true) : math(p.slice(1, -1))) : esc(p).replace(/\n/g, '<br>'))).join('').replace(/\uE000/g, '$'); }
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); try { e.hidePopover(); } catch (x) {} try { e.showPopover(); } catch (x) {} clearTimeout(toast.t); toast.t = setTimeout(() => { e.classList.remove('show'); try { e.hidePopover(); } catch (x) {} }, 3600); }
async function hash(pw, salt) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function modal(html, width = 480) { const d = $('#dlg'); d.style.maxWidth = width + 'px'; d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; icons(); }
const closeModal = () => { const d = $('#dlg'); if (d.open) d.close(); };
const mhead = t => `<div class="row btw" style="margin-bottom:16px"><h2 id="dlg-t">${t}</h2><button class="btn ic" data-a="close" aria-label="${L('Đóng', 'Close')}">${ico('x')}</button></div>`;
let onYes = null;
function ask(title, body, yes, cb, danger, no) { onYes = cb; modal(`${mhead(title)}<p class="mut">${body}</p><div class="row wrapx mt3" style="justify-content:flex-end"><button class="btn" data-a="close">${no || L('Quay lại', 'Go back')}</button><button class="btn ${danger ? 'dan' : 'pri'}" data-a="yes">${yes}</button></div>`, 450); }

/* ================= 3. DỮ LIỆU & QUYỀN ================= */
let DATA = null, db = null, me = null, bank = [], byId = new Map();
async function initDB() {
  db = LS.get(KEY.db);
  if (!db) {
    db = { users: [], attempts: [], orders: [], bookmarks: {}, custom: {}, deleted: [] };
    for (const [id, name, email, pw, role, plan] of [['u-free', 'Minh Anh', 'free@passm.test', 'demo1234', 'student', 'free'], ['u-pro', 'Quốc Bảo', 'pro@passm.test', 'demo1234', 'student', 'all_access'], ['u-admin', 'Quản trị viên', 'admin@passm.test', 'admin1234', 'admin', 'free']])
      db.users.push({ id, name, email, salt: id, hash: await hash(pw, id), role, plan, planUntil: plan === 'free' ? null : addMonths(Date.now(), 12) });
    save();
  }
  await Store.load();
  for (const k of ['exams', 'docs', 'cards']) db[k] ||= [];
  for (const k of ['pageNotes', 'known', 'lastPage', 'plans', 'goal', 'mnotes']) db[k] ||= {};
  me = db.users.find(u => u.id === LS.get(KEY.user)) || null;
  for (const x of db.users) syncPlan(x);
  lockDemo(); buildBank(); if (DEMO) demoUser();
}
function demoUser() { // học viên mẫu kèm vài bài làm mẫu để trang Kết quả có số liệu
  me = db.users.find(u => u.id === 'u-xem'); if (me) return buildBank();
  me = { id: 'u-xem', name: 'Học viên Demo', email: 'demo@example.com', salt: 'x', hash: '-', role: 'student', plan: 'free', planUntil: null }; db.users.push(me); buildBank();
  const q = bank.filter(x => x.level === 'cfa1' && x.is_free && !x.exam && x.topic !== 'other'), now = Date.now();
  [[9, 5], [5, 4], [1, 3]].forEach(([ago, bad], n) => { const items = q.filter((_, i) => i % 3 === n).slice(0, 20).map((x, i) => { const ok = (i * 7 + n) % 10 >= bad; return { id: x.id, topic: x.topic, c: ok ? x.answer : (x.answer + 1) % x.options.length, ok, sec: 55 + (i * 13 + n * 9) % 70 }; }); if (items.length) db.attempts.push({ id: 'demo' + n, userId: me.id, level: 'cfa1', mode: 'practice', seconds: items.reduce((s, x) => s + x.sec, 0), correct: items.filter(x => x.ok).length, total: items.length, title: L('Bài mẫu ', 'Sample ') + (n + 1), items, score: pct(items.filter(x => x.ok).length, items.length), startedAt: now - ago * 864e5 - 18e5, finishedAt: now - ago * 864e5 }); });
  LS.set(KEY.user, me.id); save();
}
function save() { // đề và câu hỏi nằm trong Store, phần còn lại trong localStorage
  if (!Store.ready) return LS.set(KEY.db, db); const { custom, exams, ...rest } = db, ok = LS.set(KEY.db, { ...rest, custom: {}, exams: [] }); Store.sync(); return ok;
}
function buildBank() {
  const base = [...DATA.questions, ...window.GENERATED_QUESTIONS, ...PUB.questions, ...SAMPLE.questions].filter(q => !db.custom[q.id]);
  const gone = new Set(db.deleted);
  bank = [...Object.values(db.custom), ...base].filter(q => CONFIG.levels[q.level] && !isEssay(q) && !gone.has(q.id) && (!q.owner || q.shared || q.owner === ownerId()));
  for (const q of bank) q.required_plan = q.is_free ? 'free' : CONFIG.levels[q.level].plan;
  byId = new Map([...DATA.questions, ...window.GENERATED_QUESTIONS, ...PUB.questions, ...SAMPLE.questions, ...Object.values(db.custom)].map(q => [q.id, q]));
}
const isAdmin = () => me?.role === 'admin';
const planActive = u => !!u && activeSubs(u).length > 0;
const covers = (u, plan, level, scope = 'any') => plan === 'free' || u?.role === 'admin' || hasScope(u, level, scope);
const adminOnly = fn => (...a) => isAdmin() ? fn(...a) : `<h1>${L('Khu vực dành cho quản trị viên', 'Administrators only')}</h1><p class="mut mt1" style="max-width:60ch">${L('Chỉ quản trị viên được nhập đề và tài liệu. Bạn vẫn thi, luyện và đọc tài liệu có sẵn như bình thường.', 'Only administrators can add papers and materials. You can still sit exams, practise and read what is available.')}</p><div class="row wrapx mt2"><button class="btn pri" data-a="go" data-v="mocks">${L('Xem đề thi', 'View exams')}</button>${me ? '' : `<button class="btn" data-a="login">${L('Đăng nhập', 'Sign in')}</button>`}</div>`;
const canUse = q => covers(me, q.required_plan, q.level, q.exam ? setScope(q) : 'bank');
const isPro = (level, scope = 'study') => covers(me, CONFIG.levels[level].plan, level, scope);
const topics = level => DATA.topics[level];
const topicOf = (level, id) => topics(level).find(t => t.id === id) || { id, name: id, weight: [0, 0], notes: { vi: [], en: [] }, formulas: [] };
const ownerId = () => me?.id || 'guest';
const myAttempts = level => db.attempts.filter(a => a.userId === ownerId() && CONFIG.levels[a.level] && (!level || a.level === level)).sort((a, b) => b.finishedAt - a.finishedAt);
const marks = () => db.bookmarks[ownerId()] || [];
const planName = u => u.role === 'admin' ? 'Admin' : planActive(u) ? CONFIG.plans[u.plan].name : 'Free';

function byTopic(items) {
  const m = {};
  for (const i of items) { const t = m[i.topic] ||= { n: 0, ok: 0, sec: 0 }; t.n++; t.ok += i.ok ? 1 : 0; t.sec += i.sec || 0; }
  return Object.entries(m).map(([id, v]) => ({ id, ...v, score: pct(v.ok, v.n), avg: v.sec / v.n }));
}
const band = s => s >= CONFIG.mps ? ['ok', L('Vững', 'Strong')] : s >= CONFIG.borderline ? ['warn', L('Sát mốc', 'Borderline')] : ['bad', L('Cần tập trung', 'Needs focus')];
function weakest(stats) { const s = stats.filter(t => t.n >= 3); return (s.length ? s : stats).slice().sort((a, b) => a.score - b.score || b.n - a.n)[0]; }

/* ================= 4. KHUNG TRANG ================= */
const ui = { nav: false, level: 'cfa1', pf: { topic: 'all', diff: 'all', status: 'all', n: 10, mode: 'tutor' }, months: 6, rf: 'all', rt: 'all', ri: 0, aq: '', al: 'all', an: 40, pay: null, tour: 0, msrc: 'all', newsOff: false, st: null, lib: 'all', card: 0, back: false };
let P = LS.get(KEY.prac); // phiên luyện tập đang làm
if (P && !CONFIG.levels[P.level]) P = null; // phiên của chương trình đã bỏ
// Người chưa đăng nhập chỉ thấy trang chủ và các trang mua gói, điều khoản
const OPEN_PAGES = ['', 'pricing', 'checkout', 'order', 'orders', 'activate', 'terms', 'privacy', 'admin-key'];
const HIDDEN_PAGES = ['mocks', 'practice', 'cards', 'library', 'read', 'learn', 'formulas', 'dashboard', 'review', 'exam', 'admin', 'import', 'guide', 'coach'];
// Phần học chỉ mở cho quản trị viên và học viên có gói còn hạn, đúng cấp độ của gói
const myLevels = () => isAdmin() ? LEVELS_ON : LEVELS_ON.filter(k => activeSubs(me).some(s => CONFIG.plans[s.plan].levels.includes(k)));
const has = lv => myLevels().includes(lv);
const entitled = () => myLevels().length > 0;
const gated = page => HIDDEN_PAGES.includes(page) && !entitled();
function planGate(next) {
  modal(`${mhead(L('Phần này mở theo gói', 'This part comes with a plan'))}<p class="mut">${me ? L('Tài khoản của bạn chưa có gói cho phần này. Bạn chọn gói phù hợp hoặc nhập mã kích hoạt đã nhận.', 'Your account has no plan for this part. Choose a plan or enter your activation code.') : L('Nếu đã mua gói, bạn đăng nhập để vào học. Nếu chưa, bạn xem bảng giá để chọn gói.', 'If you have a plan, sign in to study. If not, see the plans.')}</p><div class="stack mt3"><button class="btn pri full" data-a="helpGo" data-v="pricing">${L('Xem bảng giá', 'See pricing')}</button>${me ? `<button class="btn full" data-a="helpGo" data-v="activate">${L('Nhập mã kích hoạt', 'Enter an activation code')}</button>` : `<button class="btn full" data-a="auth" data-v="login">${L('Đăng nhập', 'Sign in')}</button>`}</div>`, 420);
  if (!me) afterLogin = next || null;
}
const FB = 'https://www.facebook.com/profile.php?id=61598003638449', fbLink = () => SITE.contact.facebook || FB;
const parts = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
function go(path) { ui.nav = false; if (gated(path.split('/')[0])) return planGate(() => go(path)); const h = '#/' + path; if (location.hash === h) { render(); toTop(); } else location.hash = h; }
const toTop = () => { scrollTo(0, 0); if (!me && parts()[0] === 'pricing') document.getElementById('s-price')?.scrollIntoView(); };
const signGate = () => `<div style="max-width:620px"><h1>${L('Phần này dành cho học viên có gói', 'For students with a plan')}</h1><p class="mut mt1">${L('Đề thi, Practice Pack, flashcard, tài liệu và lộ trình mở theo gói bạn đã kích hoạt.', 'Exams, Practice Pack, flashcards, library and curriculum open with your activated plan.')}</p><div class="row wrapx mt3"><button class="btn pri" data-a="go" data-v="pricing">${L('Xem bảng giá', 'See pricing')}</button>${me ? `<button class="btn" data-a="go" data-v="activate">${L('Nhập mã kích hoạt', 'Enter an activation code')}</button>` : `<button class="btn" data-a="loginHere">${L('Đăng nhập', 'Sign in')}</button>`}<button class="btn" data-a="go" data-v="">${L('Về trang chủ', 'Home')}</button></div></div>`;
let afterLogin = null;
function needLogin(next) { if (me) return next(); afterLogin = next; auth('login'); }

const logo = `<span class="logo">Pass<i>M</i><span>${CONFIG.suffix}</span></span>`;
function shell(body, page) {
  const nav = !entitled() ? [['', L('Trang chủ', 'Home')], ['pricing', L('Bảng giá', 'Pricing')], ...(me ? [['orders', L('Gói của tôi', 'My plans')]] : [])] : [['mocks', L('Thi thử', 'Mock exams')], ['practice', 'Practice Pack'], ['cards', 'Flashcard'], ['library', L('Tài liệu', 'Library')], ['coach', L('Học cùng AI', 'AI study')], ['dashboard', L('Kết quả', 'Results')], ['pricing', L('Bảng giá', 'Pricing')]];
  if (isAdmin()) nav.push(['admin', L('Quản trị', 'Admin')]);
  return `<header class="top"><div class="wrap"><a href="#/" aria-label="PassM Edu">${logo}</a>
    <nav class="nav ${ui.nav ? 'open' : ''}">${nav.map(([id, n]) => `<button data-a="go" data-v="${id}" class="${page === id ? 'on' : ''}" ${page === id ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>
    <div class="row" style="gap:8px">${openLevels().length < 2 ? '' : `<select class="fld hs" style="width:auto;min-height:42px;font-size:.88rem" data-c="lvl" aria-label="${L('Chương trình', 'Programme')}">${opt(openLevels().map(([k, l]) => [k, l.name]), ui.level)}</select>`}<button class="btn ic sm" data-a="lang" aria-label="${L('Switch to English', 'Chuyển sang tiếng Việt')}">${lang === 'vi' ? 'EN' : 'VI'}</button>
      <button class="btn ic hs" data-a="theme" aria-label="${L('Đổi giao diện sáng hoặc tối', 'Toggle dark mode')}">${ico('sun-moon')}</button>
      ${me ? `<button class="btn s" data-a="account"><span class="uname">${esc(me.name.split(' ').pop())}</span> <span class="tag ${planActive(me) || isAdmin() ? 'ok' : ''}">${isAdmin() ? 'Admin' : planActive(me) ? 'Pro' : L('Chưa có gói', 'No plan')}</span></button>` : `<button class="btn s" data-a="login">${L('Đăng nhập', 'Sign in')}</button><button class="btn pri s hs" data-a="auth" data-v="register">${L('Đăng ký', 'Register')}</button>`}
      <button class="btn ic menu" data-a="nav" aria-label="Menu" aria-expanded="${ui.nav}">${ico(ui.nav ? 'x' : 'menu')}</button></div></div></header>${DEMO ? `<div class="demobar noprint"><span><b>${L('Bản demo.', 'Demo.')}</b> ${L('Dữ liệu ở đây tách riêng với trang chính.', 'Data here is separate from the main site.')}</span><a class="btn s" href="./">${L('Về trang chính thức', 'Go to the main site')}</a></div>` : ''}${promoBar(page)}${entitled() && page !== "import" && page !== "guide" && !ui.newsOff ? `<div class="news noprint"><div class="wrap"><span class="tag blue">${L("Mới", "New")}</span><span class="grow"><b>${L("Kế hoạch 7 ngày từ điểm yếu của bạn.", "A 7-day plan from your weak areas.")}</b> <span class="hs">${L("Thi xong là có.", "Ready after each exam.")}</span></span><button class="btn s" data-a="go" data-v="dashboard/plan">${L("Xem", "Open")}</button><button class="btn ic" style="border:0;background:none" data-a="newsOff" aria-label="${L("Đóng thông báo", "Dismiss")}">${ico("x")}</button></div></div>` : ""}${body}`;
}
const foot = () => `<footer class="foot"><div class="wrap grid g2"><div><span class="logo" style="color:#fff">Pass<i>M</i><span style="color:#94A3B8">${CONFIG.suffix}</span></span><p class="mt1">${live() ? L('Luyện thi CFA Level I, II, III theo đúng điểm yếu của bạn.', 'Study CFA Level I, II and III where it counts.') : L('Bản demo. Dữ liệu chỉ lưu trong trình duyệt của bạn, và không có khoản thanh toán nào được thực hiện.', 'Demo version. Data stays in your browser and no payment is ever taken.')}</p><p class="mt1 flinks"><a href="/thi-thu-cfa-level-1/">${L('Thi thử CFA Level I', 'Free CFA Level I test')}</a><a href="/luyen-thi-cfa-level-1/">${L('Lộ trình CFA Level I', 'CFA Level I guide')}</a><a href="https://www.facebook.com/profile.php?id=61598003638449" target="_blank" rel="noopener">Facebook</a><a href="#/pricing">${L('B\u1ea3ng gi\u00e1', 'Pricing')}</a><a href="#/orders">${L('\u0110\u01a1n h\u00e0ng', 'Orders')}</a><a href="#/terms">${L('\u0110i\u1ec1u kho\u1ea3n', 'Terms')}</a><a href="#/privacy">${L('Quy\u1ec1n ri\u00eang t\u01b0', 'Privacy')}</a></p></div>
  <p>${L('PassM Edu hoạt động độc lập, không liên kết với CFA Institute hay Prometric. CFA® và Chartered Financial Analyst® là nhãn hiệu của CFA Institute.', 'PassM Edu is independent and is not affiliated with CFA Institute or Prometric. CFA® and Chartered Financial Analyst® are trademarks of CFA Institute.')}</p></div></footer>`;

function render() {
  if (!DATA) return;
  const [page = '', a, b] = parts(), act = document.activeElement?.dataset, key = act?.a ? `[data-a="${act.a}"]${act.v !== undefined ? `[data-v="${CSS.escape(act.v)}"]` : ''}` : '';
  document.documentElement.lang = lang;
  const shut = gated(page);
  document.documentElement.classList.toggle('exam-on', page === 'exam' && !shut); examEn = false; if (page !== 'exam' && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (page === 'exam' && !shut) return X.open();
  if (!levelOpen(ui.level) && !WIDE.includes(page)) ui.level = openLevels()[0][0];
  const pages = { '': landing, pricing, learn, practice, mocks, dashboard, review, admin, formulas, library, read, cards, coach: coachPage, import: adminOnly(importPage), guide: adminOnly(guide), ...EXTRA_PAGES };
  const fn = shut || DEMO && page === 'admin-key' ? signGate : !me && page === 'pricing' ? landing : pages[page] || landing;
  $('#app').innerHTML = shell(fn === landing ? landing() : `<main class="wrap">${fn(a, b)}</main>`, page === 'review' ? 'dashboard' : ['formulas', 'read', 'learn', 'doc'].includes(page) ? 'library' : page === 'import' || page === 'guide' ? (isAdmin() ? 'admin' : 'mocks') : page) + foot() + `<button class="fab noprint" data-a="help">${ico('circle-help')}${L('Trợ giúp', 'Help')}</button><a class="fab fb noprint" href="${esc(fbLink())}" target="_blank" rel="noopener">${ico('message-circle')}${L('Nhắn tin Facebook', 'Facebook')}</a>`;
  icons();
  if (key) $(key)?.focus({ preventScroll: true });
  const cur = $('.prun .qg .cur'); if (cur) cur.parentElement.scrollTop = cur.offsetTop - cur.parentElement.offsetTop - 90; // danh sách dài thì cuộn tới câu đang làm
  if (page === 'read' && !shut) Reader.mount(a);
}

/* ================= 5. TRANG CHỦ & BẢNG GIÁ ================= */
const TOUR = () => [
  ['Mock', 'mocks', L('Phòng thi mô phỏng', 'Exam simulator'), L('Thi theo giờ chuẩn hoặc tự chọn thời gian. Xem đáp án sau khi nộp, hoặc ngay sau từng câu.', 'Use the standard time or set your own. See answers after submission or after each question.'), `<div class="row btw b"><span>Section 1</span><span class="num">02:14:32</span></div><div class="pbar mt1"><b style="width:38%"></b></div>${['4.16', '12.93', '13.76'].map((x, i) => `<div class="opt ${i === 1 ? 'sel' : ''}"><span class="k">${letter(i)}</span>${x}</div>`).join('')}`],
  [L('Sách và Note', 'Books and notes'), 'library', L('Tủ PDF đọc ngay trên web', 'PDF shelf, readable on site'), L('Đọc note và công thức ngay trên web, mở lại đúng trang đang dở và ghi chú theo trang.', 'Read notes and formulas on site, resume on the same page and annotate by page.'), `<div class="grid g2"><div class="cover sgk"><span>SGK</span><b>Fixed Income</b></div><div class="cover"><span>NOTE</span><b>Key Notes</b></div></div>`],
  ['Flashcard', 'cards', L('Nhớ công thức', 'Remember formulas'), L('Lật thẻ theo Topic, đánh dấu thẻ đã nhớ và tự thêm thẻ của bạn.', 'Flip cards by Topic, mark what you know and add your own.'), `<div style="text-align:center;padding:26px 0"><p class="mut">Modified duration</p>${math('D_{mod}=\\frac{D_{mac}}{1+y/m}', true)}</div>`],
  [L('Kết quả', 'Results'), 'dashboard', L('Biết phải ôn gì', 'Know what to revise'), L('Điểm và tốc độ theo Topic, kèm nút luyện ngay phần yếu nhất.', 'Score and pace by Topic, with a one-click drill for the weakest.'), [['Ethics', 82, 'ok'], ['Equity', 61, 'warn'], ['Fixed Income', 43, 'bad']].map(([n, v, c]) => `<div style="margin-bottom:16px"><div class="row btw sm"><span>${n}</span><b>${v}%</b></div><div class="trk"><b class="c-${c}" style="width:${v}%"></b></div></div>`).join('') + `<p class="mut sm">${L('Số liệu minh họa.', 'Sample figures.')}</p>`]
];
const monthPick = () => !planIds().some(k => Object.keys(CONFIG.plans[k].price).length > 1) ? '' : `<div class="row" role="group" aria-label="${L('Thời hạn', 'Duration')}" style="gap:6px">${[3, 6, 12].map(m => `<button class="btn s ${ui.months === m ? 'on' : ''}" data-a="months" data-v="${m}" aria-pressed="${ui.months === m}">${m} ${L('tháng', 'months')}</button>`).join('')}</div>`;

/* ================= 6. ĐĂNG NHẬP ================= */
function auth(mode) {
  const r = mode === 'register';
  modal(`${mhead(r ? L('Tạo tài khoản', 'Create account') : L('Đăng nhập', 'Sign in'))}<form data-s="${mode}" class="stack" novalidate>
    ${r ? `<div><label class="lab" for="a-n">${L('Họ và tên', 'Full name')}</label><input id="a-n" class="fld" name="name" autocomplete="name"></div>` : ''}
    <div><label class="lab" for="a-e">Email</label><input id="a-e" class="fld" name="email" type="email" autocomplete="email"></div>
    <div><label class="lab" for="a-p">${L('Mật khẩu', 'Password')}</label><input id="a-p" class="fld" name="pw" type="password" autocomplete="${r ? 'new-password' : 'current-password'}">${r ? `<p class="mut sm mt1">${L('Ít nhất 8 ký tự. Đừng dùng lại mật khẩu của dịch vụ khác.', 'At least 8 characters. Do not reuse a password from another service.')}</p>` : ''}</div>
    <p class="err" role="alert"></p><button class="btn pri full">${r ? L('Tạo tài khoản', 'Create account') : L('Đăng nhập', 'Sign in')}</button></form>
    <p class="mut sm mt2" style="text-align:center">${r ? L('Đã có tài khoản?', 'Have an account?') : L('Chưa có tài khoản?', 'New here?')} <button class="link" data-a="auth" data-v="${r ? 'login' : 'register'}">${r ? L('Đăng nhập', 'Sign in') : L('Đăng ký miễn phí', 'Register free')}</button></p>`, 420);
}
function signIn(u) {
  me = u; LS.set(KEY.user, u.id); buildBank(); closeModal(); toast(L(`Chào ${u.name}!`, `Welcome, ${u.name}!`));
  const n = afterLogin; afterLogin = null; if (n) n(); else go(entitled() ? 'dashboard' : 'pricing');
}

/* ================= 7. LỘ TRÌNH ================= */
// Cấp độ có nội dung học. Trang chủ, bảng giá và lộ trình (WIDE) luôn hiện đủ ba cấp.
const WIDE = ['', 'pricing', 'checkout'];
const LEVELS_ON = ['cfa1', 'cfa2', 'cfa3'];
const levelOpen = k => (entitled() ? myLevels() : LEVELS_ON).includes(k);
const openLevels = () => Object.entries(CONFIG.levels).filter(([k]) => levelOpen(k));
const tabLevels = () => WIDE.includes(parts()[0] || '') ? Object.entries(CONFIG.levels) : openLevels();
const levelTabs = () => tabLevels().length < 2 ? '' : `<div class="row" style="gap:6px" role="group" aria-label="${L('Chương trình', 'Programme')}">${tabLevels().map(([id, l]) => `<button class="btn s ${ui.level === id ? 'on' : ''}" data-a="level" data-v="${id}" aria-pressed="${ui.level === id}">${l.name}</button>`).join('')}</div>`;
function learn(level, topic) {
  if (CONFIG.levels[level] && levelOpen(level)) { ui.level = level; if (topic) return topicPage(level, topic); }
  const lv = ui.level, st = Object.fromEntries(byTopic(myAttempts(lv).flatMap(a => a.items)).map(s => [s.id, s]));
  return `<div class="row wrapx btw"><div><h1>${L('Lộ trình', 'Curriculum')}</h1><p class="mut mt1">${L('Đọc Key Notes, xem công thức, rồi luyện câu hỏi của Topic đó.', 'Read the Key Notes, review formulas, then drill that Topic.')}</p></div>${levelTabs()}</div>${lvSoon(lv)}
  <div class="card list mt3">${topics(lv).filter(t => t.weight[1]).map(t => { const n = bank.filter(q => q.level === lv && q.topic === t.id).length, s = st[t.id]; return `<button class="row full" style="padding:15px 20px" data-a="go" data-v="learn/${lv}/${t.id}"><span class="grow"><b>${t.name}</b><span class="mut sm" style="display:block">${L('Trọng số', 'Weight')} ${t.weight[0]}–${t.weight[1]}%, ${n} ${L('câu hỏi', 'questions')}</span></span>${s ? `<span class="tag ${band(s.score)[0]}">${s.score}%</span>` : `<span class="mut sm hs">${L('Chưa làm', 'Not started')}</span>`}${ico('chevron-right')}</button>`; }).join('')}</div>
  ${topics(lv).some(t => t.formulas.length) ? `<div class="row wrapx mt2"><button class="btn" data-a="go" data-v="formulas/${lv}">${ico('sigma')}Formula Sheet</button></div>` : ''}`;
}
// Cấp độ chưa có nội dung thì nói rõ, không để trang trống
const lvEmpty = lv => !bank.some(q => q.level === lv) && !allExams().some(e => e.level === lv);
const lvSoon = lv => lvEmpty(lv) ? `<div class="note mt3"><b>${CONFIG.levels[lv].name} ${L('đang được biên soạn.', 'is in preparation.')}</b> ${L('Đề và câu hỏi sẽ hiện ở đây ngay khi PassM Edu đăng. Cấu trúc môn và tỷ trọng bên dưới lấy theo công bố của CFA Institute.', 'Papers and questions appear here as soon as they are published. Topics and weights follow CFA Institute.')}</div>` : '';
const formulaRows = t => t.formulas.length ? t.formulas.map(([n, f]) => `<div style="padding:12px 0;border-top:1px solid var(--line)"><p class="sm mut">${n}</p>${math(f, true)}</div>`).join('') : `<p class="mut">${L('Topic này không có công thức.', 'This Topic has no formulas.')}</p>`;
const lockBox = (level, text) => !canSell(CONFIG.levels[level].plan) ? `<div class="note"><b>${CONFIG.levels[level].name}</b>: ${L('phần này đang được biên soạn, chưa mở bán.', 'this part is in preparation and not on sale yet.')}</div>` : `<div class="note"><p class="b row" style="gap:8px">${ico('lock')}${text}</p><button class="btn pri s mt2" data-a="up" data-v="${CONFIG.levels[level].plan}">${L('Xem gói Pro', 'See Pro plans')}</button></div>`;
function topicPage(level, id) {
  const t = topicOf(level, id), qs = bank.filter(q => q.level === level && q.topic === id), open = qs.filter(canUse).length;
  return `<button class="link" data-a="go" data-v="learn/${level}">← ${CONFIG.levels[level].name}</button><h1 class="mt1">${t.name}</h1><p class="mut mt1">${L('Trọng số đề thi', 'Exam weight')} ${t.weight[0]}–${t.weight[1]}%</p>
  <div class="grid split mt3"><div class="card"><h2>Key Notes</h2>${t.notes[lang].length ? `<ul class="mt2">${t.notes[lang].map(n => `<li style="padding:10px 0;border-top:1px solid var(--line)">${tex(n)}</li>`).join('')}</ul>` : `<p class="mut mt1">${L('Note của môn này đang được biên soạn.', 'Notes for this Topic are in preparation.')}</p>`}</div>
  <div class="card"><h2>${L('Luyện câu hỏi', 'Practice questions')}</h2><p class="mut mt1">${L(`Bạn mở được ${open}/${qs.length} câu.`, `You can access ${open} of ${qs.length} questions.`)}</p><button class="btn pri full mt2" data-a="drill" data-v="${level}/${id}" ${qs.length ? '' : 'disabled'}>${L('Luyện Topic này', 'Practise this Topic')}</button></div></div>
  <div class="card mt2"><div class="row wrapx btw"><h2>${L('Tài liệu PDF', 'PDF materials')}</h2>${isAdmin() ? `<button class="btn s" data-a="upDoc" data-v="${level}/${id}">${ico('upload')}${L('Tải note lên', 'Upload note')}</button>` : ''}</div>${topicDocs(level, id)}</div><div class="card mt2"><h2 style="margin-bottom:12px">${L('Công thức', 'Formulas')}</h2>${t.free || isPro(level) || !t.formulas.length ? formulaRows(t) : lockBox(level, L('Công thức của Topic này thuộc gói Pro.', 'Formulas for this Topic are part of Pro.'))}</div>`;
}
function formulas(level = ui.level) {
  if (!levelOpen(level)) level = openLevels()[0][0];
  const pro = isPro(level);
  return `<div class="row wrapx btw"><div><h1>Formula Sheet</h1><p class="mut mt1">${CONFIG.levels[level].name}</p></div>${pro ? `<button class="btn noprint" data-a="print">${ico('printer')}${L('In hoặc lưu PDF', 'Print or save PDF')}</button>` : ''}</div>
  ${topics(level).filter(t => t.formulas.length && (pro || t.free)).map(t => `<div class="card mt2"><h2 style="margin-bottom:10px">${t.name}</h2>${formulaRows(t)}</div>`).join('')}${pro ? '' : `<div class="mt2">${lockBox(level, L('Mở gói Pro để xem công thức của mọi Topic và lưu PDF.', 'Upgrade to Pro for every Topic and PDF export.'))}</div>`}`;
}

/* ================= 8. CÂU HỎI DÙNG CHUNG ================= */
const letter = i => String.fromCharCode(65 + i);
// Xáo trộn: chỉ đổi thứ tự hiển thị (it.o), đáp án đã chọn và điểm luôn lưu theo vị trí gốc
const mixOn = () => LS.get('pm2_mix') !== 0;
const ordOf = (q, o) => (Array.isArray(o) && o.length === q.options.length ? o : q.options.map((_, i) => i));
const posL = (q, o, i) => letter(ordOf(q, o).indexOf(i));
const RE_REF = /((?:^|[\s(])(?:(?:[Oo]ptions?|[Cc]hoices?|[Aa]nswers?(?: is|:)?|[Pp]hương án|[Đđ]áp án(?: là|:)?)\s+)?\(?)([A-F])(?=\)?\s*(?:is (?:in)?correct|is not correct|is wrong|đúng|sai|không đúng))|((?:[Oo]ptions?|[Cc]hoices?|[Aa]nswers?(?: is|:)?|[Pp]hương án|[Đđ]áp án(?: là|:)?)\s+\(?)([A-F])(?![\wÀ-ỹ])/g;
const RE_LET = /[^\s.:;!?"(][ \t]+A(?!\w)|(?:^|[^\wÀ-ỹ])(?:[B-F](?![\wÀ-ỹ])|A(?![\wÀ-ỹ]|\s+(?!(?:and|or|is|are|và|hoặc|hay|đúng|sai)\s)[a-zà-ỹ]))/;
const RE_POS = /of the above|of these|the above|tất cả (?:các )?(?:đáp án|phương án|ý|câu)|(?:đáp án|phương án|ý|câu) (?:ở )?trên|không (?:có )?(?:đáp án|phương án) nào/i;
const relabel = (s, q, o) => (s && o ? s.replace(RE_REF, (m, a, x, b, y) => { const i = (x || y).charCodeAt(0) - 65; return i < q.options.length ? (a ?? b) + posL(q, o, i) : m; }) : s);
// Câu có phương án nhắc tới nhau (cả A và B, tất cả đáp án trên) thì giữ nguyên thứ tự phương án
function canMix(q) {
  const both = v => (v && typeof v === 'object' ? [v.vi, v.en].filter(Boolean).join('\n') : v || '').replace(/[IVX]+\([A-G]\)/g, 'Rule'), op = q.options.map(o => o.text).join('\n'), ex = [q.explanation, q.trap, ...q.options.map(o => o.why)].map(both).join('\n'), rest = ex.replace(RE_REF, ' ');
  return q.options.length > 1 && !RE_POS.test(op) && !RE_LET.test(op) && !RE_LET.test(rest) && !(rest !== ex && RE_LET.test(q.stem));
}
// Tên đề lưu bằng chữ "Session"; giao diện tiếng Việt hiện "Phiên", phòng thi tiếng Anh giữ nguyên
// Chỉ dịch chữ Session do web tự thêm (và tên kiểu cũ trong các bài đã làm). Tên đề do quản trị viên đặt giữ nguyên.
const sesName = s => (lang === 'vi' && !examEn ? String(s).replace(/ · Session ([12])$/, ' · Phiên $1').replace(/^(CFA(?: Level I+)?(?: 20\d\d)? Mock \d+), Session ([12])$/, '$1, Phiên $2') : s);
const mixOpts = q => (canMix(q) ? { o: shuffle(q.options.map((_, i) => i)) } : {});
// Câu cùng tình huống, hoặc câu nhắc tới câu trước, luôn đi liền nhau
function mixQs(list) {
  const by = new Map(); let last = null;
  for (const q of list) { const k = /previous question|(?:question|câu) \d|câu (?:trước|trên)/i.test(q.stem) && last ? last : q.group || q.vignette || q.id; if (!by.has(k)) by.set(k, []); by.get(k).push(q); last = k; }
  return shuffle([...by.values()]).flat();
}
const mixField = () => `<fieldset class="mt2"><legend class="lab">${L('Thứ tự câu hỏi và đáp án', 'Question and answer order')}</legend><div class="grid g2">${[[1, L('Xáo trộn mỗi lần', 'Shuffle every time'), L('Nhớ kiến thức, không nhớ vị trí đáp án.', 'Learn the idea, not the answer position.')], [0, L('Giữ thứ tự gốc', 'Keep original order'), L('Phương án A, B, C đúng như trong đề.', 'Options stay as printed in the paper.')]].map(([v, t, d]) => `<button type="button" class="opt ${+mixOn() === v ? 'sel' : ''}" style="margin:0" data-a="mix" data-v="${v}" aria-pressed="${+mixOn() === v}"><span><b>${t}</b><span class="mut sm" style="display:block">${d}</span></span></button>`).join('')}</div></fieldset>`;
const optsHTML = (q, chosen, reveal, act, ord) => ordOf(q, ord).map((i, p) => { const o = q.options[i], c = reveal ? (i === q.answer ? 'ok' : i === chosen ? 'no' : '') : i === chosen ? 'sel' : ''; const m = reveal && i === q.answer ? `<span class="tag ok">${L('Đúng', 'Correct')}</span>` : reveal && i === chosen ? `<span class="tag bad">${L('Bạn chọn', 'Your answer')}</span>` : ''; const body = `<span class="k">${letter(p)}</span><span class="grow">${tex(o.text)}</span>${m}`; return reveal ? `<div class="opt ${c}">${body}</div>` : `<button class="opt ${c}" data-a="${act}" data-v="${i}" aria-pressed="${i === chosen}">${body}</button>`; }).join('');
const bmBtn = id => { const on = marks().includes(id); return `<button class="btn s" data-a="bm" data-v="${esc(id)}" aria-pressed="${on}">${ico(on ? 'bookmark-check' : 'bookmark')}${on ? L('Đã lưu', 'Saved') : L('Bookmark', 'Bookmark')}</button>`; };
const vig = q => q.vignette ? `<div class="vig"><b>${L('Tình huống', 'Case')}</b><div class="mt1">${vtx(q.vignette)}</div></div>` : '';

/* ================= 9. LUYỆN TẬP ================= */
function pool() {
  const f = ui.pf, last = {};
  for (const a of myAttempts(ui.level).slice().reverse()) for (const i of a.items) if (i.c !== null) last[i.id] = i.ok;
  const bm = new Set(marks());
  return bank.filter(q => q.level === ui.level && (f.topic === 'all' || q.topic === f.topic) && (f.diff === 'all' || q.difficulty === f.diff) && (f.status === 'all' || (f.status === 'new' && !(q.id in last)) || (f.status === 'wrong' && last[q.id] === false) || (f.status === 'bm' && bm.has(q.id))));
}
function startPractice(list, mode, title) {
  if (!list.length) return toast(L('Không có câu hỏi phù hợp.', 'No matching questions.'));
  if (!has(list[0].level)) return planGate();
  P = { owner: ownerId(), level: list[0].level, mode, title, idx: 0, startedAt: Date.now(), items: list.map(q => ({ id: q.id, topic: q.topic, los: q.los, c: null, sec: 0, ...(mixOn() ? mixOpts(q) : {}) })) };
  LS.set(KEY.prac, P); go('practice/run');
}
function customPractice() {
  const f = ui.pf, all = pool(), open = all.filter(canUse), n = Math.min(f.n, open.length);
  const sel = (id, label, o) => `<div><label class="lab" for="f-${id}">${label}</label><select id="f-${id}" class="fld" data-c="pf" data-v="${id}">${o.map(([v, t]) => `<option value="${v}" ${String(f[id]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
  return `<div class="grid split mt3"><div class="card"><div class="grid g2">${sel('topic', 'Topic', [['all', L('Tất cả', 'All')], ...topics(ui.level).map(t => [t.id, t.name])])}${sel('diff', L('Độ khó', 'Difficulty'), [['all', L('Tất cả', 'All')], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}${sel('status', L('Trạng thái', 'Status'), [['all', L('Tất cả', 'All')], ['new', L('Chưa làm', 'Unseen')], ['wrong', L('Làm sai lần gần nhất', 'Last answer wrong')], ['bm', L('Đã bookmark', 'Bookmarked')]])}${sel('n', L('Số câu', 'Questions'), [5, 10, 15, 20, 30].map(x => [x, x]))}</div>
    <fieldset class="mt2"><legend class="lab">${L('Chế độ', 'Mode')}</legend><div class="grid g2">${[['tutor', 'Tutor Mode', L('Xem đúng sai và giải thích sau mỗi câu.', 'See the result and rationale after each question.')], ['quiz', 'Timed Quiz', L(`Tính giờ ${secOf(ui.level)} giây mỗi câu, chấm điểm khi nộp.`, `${secOf(ui.level)} seconds per question, scored on submission.`)]].map(([v, t, d]) => `<button class="opt ${f.mode === v ? 'sel' : ''}" style="margin:0" data-a="mode" data-v="${v}" aria-pressed="${f.mode === v}"><span><b>${t}</b><span class="mut sm" style="display:block">${d}</span></span></button>`).join('')}</div></fieldset>${mixField()}</div>
  <div class="card"><p class="mut">${L('Câu khớp bộ lọc', 'Matching questions')}</p><p class="b num" style="font-size:2rem">${open.length}</p>${all.length > open.length ? `<p class="mut sm">${L(`Còn ${all.length - open.length} câu nữa trong gói Pro.`, `${all.length - open.length} more in Pro.`)} <button class="link" data-a="up" data-v="${CONFIG.levels[ui.level].plan}">${L('Mở khóa', 'Unlock')}</button></p>` : ''}<button class="btn pri full mt2" data-a="startP" ${n ? '' : 'disabled'}>${n ? L(`Bắt đầu ${n} câu`, `Start ${n} questions`) : L('Không có câu phù hợp', 'No matching questions')}</button></div></div>`;
}
function runPractice() {
  const it = P.items[P.idx], q = byId.get(it.id), tutor = P.mode === 'tutor', done = P.items.filter(i => i.c !== null).length, shown = tutor && it.c !== null, last = P.idx === P.items.length - 1;
  const right = P.items.filter(i => i.c !== null && i.c === byId.get(i.id).answer).length, w = n => pct(n, P.items.length), cls = i => (i.c === null ? '' : !tutor ? 'did' : i.c === byId.get(i.id).answer ? 'ok' : 'no');
  return `<div class="rv prun"><div><div class="row btw pr-h"><div class="grow"><h2>${esc(sesName(P.title))}</h2><p class="mut sm">${tutor ? 'Tutor Mode' : 'Timed Quiz'}, ${L('câu', 'question')} <b class="num">${P.idx + 1}/${P.items.length}</b></p></div><div class="row"><span class="b num" id="pclk">${pClock()}</span><button class="btn s" data-a="quitP">${L('Thoát', 'Exit')}</button></div></div>
  <div class="card qcard"><div class="row btw pr-m">${qMeta(q)}${bmBtn(q.id)}</div>${vig(q)}<div class="stem">${stemOf(q)}</div>${optsHTML(q, it.c, shown, 'pAns', it.o)}
  <div aria-live="polite">${shown ? `<p class="b mt3" style="font-size:1.1rem;color:var(--${it.c === q.answer ? 'ok' : 'bad'}ink)">${it.c === q.answer ? L('Chính xác!', 'Correct!') : L(`Chưa đúng. Đáp án là ${posL(q, it.o, q.answer)}.`, `Not quite. The answer is ${posL(q, it.o, q.answer)}.`)}</p>${explain(q, it.c, it.o)}` : ''}</div>
  <div class="qnav"><button class="btn" data-a="pMove" data-v="-1" ${P.idx ? '' : 'disabled'}>← ${L('Câu trước', 'Previous')}</button>${last ? `<button class="btn pri" data-a="pEnd">${L('Nộp và xem kết quả', 'Finish and see results')}</button>` : `<button class="btn ${it.c !== null ? 'pri' : ''}" data-a="pMove" data-v="1">${L('Câu sau', 'Next')} →</button>`}</div></div></div>
  <aside class="rv-side ${ui.qd ? 'open' : ''}"><div class="card"><div class="qp"><div class="row btw sm"><b>${L('Tiến độ', 'Progress')}</b><button class="link pr-t" data-a="qdT" aria-expanded="${!!ui.qd}">${ui.qd ? L('Ẩn danh sách câu', 'Hide list') : L('Chọn câu', 'All questions')}</button><span class="mut num">${done}/${P.items.length} ${L('câu', 'done')}</span></div><div class="bar" role="progressbar" aria-label="${L('Tiến độ', 'Progress')}" aria-valuemin="0" aria-valuemax="${P.items.length}" aria-valuenow="${done}">${tutor ? `<b class="g" style="width:${w(right)}%"></b><b class="b" style="width:${w(done - right)}%"></b>` : `<b class="n" style="width:${w(done)}%"></b>`}</div></div><div class="qg mt2">${P.items.map((x, n) => `<button class="${cls(x)} ${n === P.idx ? 'cur' : ''}" data-a="pGo" data-v="${n}" ${n === P.idx ? 'aria-current="true"' : ''} aria-label="${L('Câu', 'Question')} ${n + 1}, ${x.c === null ? L('chưa làm', 'unanswered') : !tutor ? L('đã làm', 'answered') : x.c === byId.get(x.id).answer ? L('đúng', 'correct') : L('sai', 'incorrect')}">${n + 1}</button>`).join('')}</div><p class="qk">${tutor ? `<span class="g">${L('Đúng', 'Correct')} ${right}</span><span class="b">${L('Sai', 'Incorrect')} ${done - right}</span>` : `<span class="n">${L('Đã làm', 'Answered')} ${done}</span>`}<span>${L('Chưa làm', 'Unanswered')} ${P.items.length - done}</span></p></div></aside></div>`;
}
const pLeft = () => P.items.length * secOf(P.level) - P.items.reduce((s, i) => s + i.sec, 0);
const pClock = () => P.mode === 'quiz' ? hms(pLeft()) : hms(P.items.reduce((s, i) => s + i.sec, 0));
function record(mode, title, level, items, seconds, startedAt) {
  for (const i of items) i.ok = i.c !== null && i.c === byId.get(i.id).answer;
  const correct = items.filter(i => i.ok).length;
  const a = { id: uid('a'), userId: ownerId(), mode, title, level, startedAt, finishedAt: Date.now(), seconds: Math.round(seconds), items: items.map(i => ({ ...i, sec: Math.round(i.sec) })), correct, total: items.length, score: pct(correct, items.length) };
  db.attempts.push(a); save(); ui.rf = ui.rt = 'all'; ui.ri = 0;
  return a;
}
function endPractice() {
  const items = P.mode === 'tutor' ? P.items.filter(i => i.c !== null) : P.items;
  if (!items.length) { P = null; LS.del(KEY.prac); return go('practice'); }
  const a = record('practice', P.title, P.level, items, items.reduce((s, i) => s + i.sec, 0), P.startedAt);
  P = null; LS.del(KEY.prac); go('review/' + a.id);
}

/* ================= 10. DANH SÁCH ĐỀ ================= */
const mockInfo = k => ({ full: ['Full Mock', L('Hai phiên, nghỉ 30 phút giữa giờ', 'Two sessions, 30-minute break')], half: ['Half-Mock', L('Một phiên ngắn', 'One short session')], mini: ['Mini-Mock', L('Bài thử nhanh', 'Quick test')], demo: [L('Đề mẫu', 'Sample exam'), L('10 câu, 15 phút', '10 questions, 15 minutes')] }[k]);
const canSee = o => o.shared || o.owner === ownerId();
// Gộp đề có sẵn và đề tải lên về cùng một dạng
function mockDef(k) {
  const m = CONFIG.mocks[k];
  if (m) return { k, level: m.level, free: m.free, title: mockInfo(k)[0], sub: mockInfo(k)[1], ses: m.sessions, breakMin: m.breakMin || 0 };
  const e = virtualExam(k) || allExams().find(x => x.id === k);
  return e && { k, e, level: e.level, free: e.free, title: examTitle(e), no: k.startsWith('p:') ? +k.split(':')[2] + 1 : e.sessions.length === 1 ? nameParts(e.name).ses : null, sub: e.pub || PUB.exams.some(x => x.id === e.id) ? L(e.sessions.length > 1 ? 'Hai phiên, có lời giải' : 'Một phiên, có lời giải', e.sessions.length > 1 ? 'Two sessions with solutions' : 'One session with solutions') : e.src + (PUB.exams.some(x => x.id === e.id) ? '' : L(', chưa đăng lên website', ', not published')), ses: e.sessions.map(s => [s.ids.length, s.min]), breakMin: e.breakMin };
}
const mockOpen = m => m.free || isPro(m.level, m.e ? setScope(m.e) : 'mock') || (m.e && m.e.owner === ownerId());
const allMocks = () => [...Object.keys(CONFIG.mocks).filter(k => k !== 'demo'), ...allExams().filter(e => !e.pk).map(e => e.id)].map(mockDef);
function startDlg(k) {
  if (k) { const m = mockDef(k); if (!m) return; ui.st = { k, inst: false, min: m.ses[0][1], strict: true, fs: true }; }
  const s = ui.st, m = mockDef(s.k), std = m.ses[0][1];
  const modes = `<div class="grid g2 mt2" role="group" aria-label="${L('Chế độ', 'Mode')}">${[[1, L('Thi chuẩn Prometric', 'Exam conditions'), L('Giao diện, thời gian và quy trình như phòng thi CFA.', 'Screen, timing and steps modelled on the CFA exam.')], [0, L('Luyện tập', 'Practice'), L('Tự chọn thời gian và cách xem đáp án.', 'Choose the timing and when answers appear.')]].map(([v, t, d]) => `<button type="button" class="opt ${+s.strict === v ? 'sel' : ''}" style="margin:0" data-a="stMode" data-v="${v}" aria-pressed="${+s.strict === v}"><span><b>${t}</b><span class="mut sm" style="display:block">${d}</span></span></button>`).join('')}</div>`;
  if (s.strict) return modal(`${mhead(L('Bắt đầu làm bài', 'Start the exam'))}<p>${esc(sesName(m.title))}</p>${modes}<ol class="flow mt2">${[[L('Cam kết và hướng dẫn', 'Pledge and tutorial'), 19], ...(m.ses.length > 1 ? [[L(`Phiên 1, ${m.ses[0][0]} câu`, `Session 1, ${m.ses[0][0]} questions`), m.ses[0][1]], [L('Nghỉ, không bắt buộc', 'Optional break'), 31], [L('Giới thiệu phiên 2', 'Session 2 introduction'), 1], [L(`Phiên 2, ${m.ses[1][0]} câu`, `Session 2, ${m.ses[1][0]} questions`), m.ses[1][1]]] : [[(m.no ? L(`Phiên ${m.no}`, `Session ${m.no}`) : L('Làm bài', 'Exam')) + L(`, ${m.ses[0][0]} câu`, `, ${m.ses[0][0]} questions`), m.ses[0][1]]])].map(([t, n]) => `<li><span>${t}</span><span class="num">${n} ${L('phút', 'min')}</span></li>`).join('')}</ol>
    <p class="mut sm mt2">${L('Phòng thi hiển thị bằng tiếng Anh. Đáp án chỉ hiện sau khi nộp. Bạn vào thẳng phiên thi được, không cần chờ hết phút hướng dẫn hay giờ nghỉ.', 'Answers appear only after submission. You can move on without waiting for the tutorial or break to end.')}</p>
    <form data-s="start" class="mt2" novalidate><input type="hidden" name="min" value="${std}"><label class="row"><input type="checkbox" name="fs" ${s.fs ? 'checked' : ''} style="width:20px;height:20px">${L('Mở toàn màn hình', 'Open full screen')}</label>${innerWidth < CONFIG.minScreen ? `<p class="note warn mt2 sm">${L('Màn hình của bạn hơi nhỏ. Máy tính sẽ giống phòng thi hơn.', 'Your screen is small. A computer is closer to the real setting.')}</p>` : ''}<p class="err mt1" role="alert"></p><div class="row mt3" style="justify-content:flex-end"><button type="button" class="btn" data-a="close">${L('Quay lại', 'Go back')}</button><button class="btn pri">${L('Vào phòng thi', 'Enter the exam room')}</button></div></form>`, 560);
  modal(`${mhead(L('Bắt đầu làm bài', 'Start the exam'))}<p>${esc(sesName(m.title))}: ${m.ses.map((x, i) => (m.ses.length > 1 ? L('phiên', 'session') + ` ${i + 1} ` : '') + `${x[0]} ${L('câu', 'questions')}`).join(', ')}.</p>${modes}
  <fieldset class="mt2"><legend class="lab">${L('Xem đáp án', 'Show answers')}</legend><div class="grid g2">${[[0, L('Sau khi nộp bài', 'After submission'), L('Giống thi thật: nộp xong mới chấm.', 'Like the real exam: scored at the end.')], [1, L('Ngay sau mỗi câu', 'After each question'), L('Chọn xong là biết đúng sai và lời giải.', 'See the result and rationale at once.')]].map(([v, t, d]) => `<button type="button" class="opt ${+s.inst === v ? 'sel' : ''}" style="margin:0" data-a="stInst" data-v="${v}" aria-pressed="${+s.inst === v}"><span><b>${t}</b><span class="mut sm" style="display:block">${d}</span></span></button>`).join('')}</div></fieldset>
  ${mixField()}<form data-s="start" class="mt2" novalidate><label class="lab" for="st-m">${L('Thời gian mỗi phiên (phút)', 'Minutes per session')}</label><div class="row wrapx"><input id="st-m" name="min" class="fld num" type="number" min="1" max="600" style="width:110px" value="${s.min || ''}" ${s.min ? '' : 'disabled'} data-i="stMin"><button type="button" class="btn s ${s.min === std ? 'on' : ''}" data-a="stMin" data-v="${std}">${L('Chuẩn', 'Standard')} (${std})</button><button type="button" class="btn s ${s.min ? '' : 'on'}" data-a="stMin" data-v="0">${L('Không giới hạn', 'Unlimited')}</button></div>
  ${innerWidth < CONFIG.minScreen ? `<p class="note warn mt2 sm">${L('Màn hình của bạn hơi nhỏ. Máy tính hoặc máy tính bảng sẽ giống phòng thi hơn.', 'Your screen is small. A computer or tablet is closer to the real setting.')}</p>` : ''}<p class="err mt1" role="alert"></p>
  <div class="row mt3" style="justify-content:flex-end"><button type="button" class="btn" data-a="close">${L('Quay lại', 'Go back')}</button><button class="btn pri">${L('Bắt đầu', 'Start')}</button></div></form>`, 560);
}
// Chọn câu theo trọng số Topic; Topic nào hết câu thì phần thiếu chia cho Topic khác
function buildPaper(level, n, freeOnly, only) {
  const by = {};
  for (const q of shuffle(bank.filter(q => q.level === level && !q.exam && q.topic !== 'other' && (!only || only.includes(q.topic)) && (freeOnly ? q.is_free : canUse(q) || isPro(level, 'mock'))))) (by[q.topic] ||= []).push(q);
  const w = Object.fromEntries(topics(level).map(t => [t.id, (t.weight[0] + t.weight[1]) / 2])), got = {}, out = [];
  while (out.length < n) {
    const t = Object.keys(by).filter(k => by[k].length).sort((a, b) => (got[a] || 0) / w[a] - (got[b] || 0) / w[b])[0];
    if (!t) break;
    out.push(by[t].pop()); got[t] = (got[t] || 0) + 1;
  }
  const mixed = shuffle(out.filter(q => !q.group)), groups = {};
  for (const q of out.filter(q => q.group)) (groups[q.group] ||= []).push(q);
  return [...mixed, ...Object.values(groups).flatMap(g => g.sort((a, b) => a.id.localeCompare(b.id)))]; // câu cùng tình huống đứng cạnh nhau
}

/* ================= 11. PHÒNG THI ================= */
const X = {
  s: null, run: false, last: 0, hl: false, drawer: false, pad: false, filter: 'all', padPos: null, co: -1,
  key: () => KEY.exam + ownerId(),
  saved() { const s = LS.get(X.key()); return s && CONFIG.levels[s.level] ? s : null; },
  save() { if (X.s) LS.set(X.key(), X.s); },
  create(k, o = {}) {
    if (!has(mockDef(k)?.level || 'cfa1')) return planGate();
    const m = mockDef(k), total = m.ses.reduce((s, x) => s + x[0], 0), mix = o.mix ?? mixOn(), own = m.e && m.e.sessions.map(s => s.ids.map(id => byId.get(id)).filter(Boolean)).map(l => (mix ? mixQs(l) : l)), qs = own ? own.flat() : k === 'full' ? m.ses.flatMap(([n], i) => buildPaper(m.level, n, false, topics(m.level).map(t => t.id).filter(t => SES1.includes(t) === !i))) : buildPaper(m.level, total, m.free && !isPro(m.level, 'mock'));
    let at = 0;
    X.s = { k, level: m.level, title: m.title, phase: k === 'demo' ? 'run' : 'intro', st: 0, tot: false, si: 0, idx: 0, startedAt: Date.now(), hide: false, note: '', breakMin: o.strict && m.ses.length > 1 ? 31 : m.breakMin, strict: !!o.strict, il: 19 * 60, inst: !!o.inst, mix, unl: o.min === 0, fz: 0, src: m.e?.showSrc ? m.e.file : null,
      ses: m.ses.map(([n, min], i) => ({ min: o.min || min, it: qs.slice(at, at += own ? own[i].length : n).map(q => ({ id: q.id, topic: q.topic, los: q.los, c: null, f: false, x: [], h: [], sec: 0, ...(mix ? mixOpts(q) : {}) })) })).filter(s => s.it.length) };
    X.s.left = X.s.unl ? 0 : X.s.ses[0].min * 60;
    X.run = true; X.hl = X.drawer = X.pad = false; X.filter = 'all'; X.last = Date.now(); X.save(); X.co = k === 'demo' ? 0 : -1; go('exam');
  },
  items() { return X.s.ses[X.s.si].it; },
  open() {
    if (!X.s) {
      const s = X.saved();
      if (!s) return go('mocks');
      X.s = s; X.run = false;
    }
    X.last = Date.now();
    X.shell();
    if (!X.run) {
      onYes = () => { X.run = true; X.last = Date.now(); };
      modal(`<h2 id="dlg-t">${L('Tiếp tục bài thi đang dở?', 'Resume your unfinished exam?')}</h2><p class="mut mt1">${esc(sesName(X.s.title))}. ${L('Đáp án, cờ và phần tô vàng đã được lưu. Đồng hồ:', 'Answers, flags and highlights are saved. Clock:')} <b class="num">${hms(X.s.left)}</b>.</p><div class="row wrapx mt3" style="justify-content:flex-end"><button class="btn" data-a="xLeave">${L('Để sau', 'Later')}</button><button class="btn pri" data-a="yes">${L('Tiếp tục', 'Resume')}</button></div>`, 450);
    }
  },
  shell() {
    const s = X.s, two = s.ses.length > 1, brief = s.phase === 'brief', brk = s.phase === 'break' || brief, intro = s.phase === 'intro'; examEn = !!s.strict && !intro;
    const top = `<div class="xt"><div class="row">${s.strict && !brk ? '' : `<button class="xb" data-a="${brk || intro ? 'xLeave' : 'xEnd'}" aria-label="${L('Thoát', 'Exit')}">✕</button>`}<div style="line-height:1.35"><b id="xpos">${brief ? 'Session 2 Introduction' : brk ? 'Optional Break' : intro ? 'Tutorial' : ''}</b><div style="font-size:.82rem">${esc(me?.name || L('Thí sinh', 'Candidate'))}, ${CONFIG.levels[s.level].name}</div></div></div>
      ${intro && !s.strict ? '<span></span>' : `<div class="clk" id="clk"><button data-a="xTot" class="ct" ${two && !s.unl && !brk && !intro ? '' : 'disabled'} title="${L('Bấm để đổi giữa thời gian phiên và tổng thời gian', 'Switch between section and total time')}"><span id="xtl"></span><b role="timer"></b></button><button data-a="xHide"></button></div>`}
      <div class="rt">${brk || intro ? '' : `<div class="xprog"><div><b id="xprog"></b></div><span id="xpct"></span></div><button class="xb" data-a="xHl">${ico('highlighter')}Highlight</button><button class="xb end" data-a="xEnd">${two && s.si < 1 ? 'Finish Section' : 'Finish Test'}</button>`}</div></div>`;
    if (intro) {
      const ok = s.st === 0;
      $('#app').innerHTML = `<div class="x">${top}<div class="xm"><div class="xc">${ok ? `<h1 style="font-size:1.6rem">${L('Cam kết trước khi thi', 'Candidate pledge')}</h1><p style="margin:12px 0 18px">${L('Kỳ thi thật yêu cầu bạn đồng ý với quy định trước khi thấy câu hỏi. Đây là bản mô phỏng của bước đó.', 'The real exam asks you to accept its rules before showing any question. This simulates that step.')}</p><ul><li>${L('Tôi tự làm bài, không dùng tài liệu hay nhờ người khác.', 'I will work alone, without notes or help.')}</li><li>${L('Tôi chỉ dùng máy tính BA II Plus hoặc HP 12C và giấy nháp trắng.', 'I will use only a BA II Plus or HP 12C and blank scratch paper.')}</li><li>${L('Tôi không sao chép câu hỏi ra ngoài.', 'I will not copy or share the questions.')}</li></ul><div class="row wrapx mt3" style="justify-content:flex-end"><button class="xb" data-a="xLeave">${L('Không đồng ý, thoát', 'Decline and exit')}</button><button class="xb go" data-a="xIntro">${L('Tôi đồng ý', 'I agree')}</button></div>`
        : `<h1 style="font-size:1.6rem">${L('Trước khi bắt đầu', 'Before you start')}</h1><p style="margin:12px 0 18px"><b>${esc(sesName(s.title))}</b>: ${s.ses.map((x, i) => `${two ? `Session ${i + 1}, ` : ''}${x.it.length} ${L('câu', 'questions')}${s.unl ? '' : `, ${x.min} ${L('phút', 'minutes')}`}`).join('. ')}.${two ? ' ' + L(`Giữa hai phiên được nghỉ tối đa ${s.breakMin} phút.`, `Optional break of up to ${s.breakMin} minutes in between.`) : ''}</p><ul>${[...(s.mix ? [L('Lần thi này có thứ tự câu hỏi và đáp án mới. Lời giải đã đổi theo.', 'This attempt has a new question and answer order. Solutions follow it.')] : []), L('Bấm vào phương án để chọn. Bấm lần nữa để bỏ chọn.', 'Click an option to select it. Click again to clear it.'), L('Bấm chuột phải vào phương án để gạch bỏ. Bấm chuột phải lần nữa để bỏ gạch.', 'Right-click an option to strike it out. Right-click again to undo.'), L('Chọn chữ trong câu hỏi rồi bấm Highlight để tô vàng.', 'Select question text, then press Highlight.'), L('Bấm lá cờ để đánh dấu câu cần xem lại. Biểu tượng ô vuông ở góc trái dưới mở màn hình rà soát, dấu ? mở lại hướng dẫn.', 'Use the flag to mark a question. The grid icon at bottom left opens the review screen, and the ? icon reopens this guide.'), L('Không bị trừ điểm khi sai, nên đừng để trống câu nào.', 'There is no penalty for wrong answers, so leave nothing blank.')].map(x => `<li>${x}</li>`).join('')}</ul><p style="margin-top:14px">${L('Đồng hồ chỉ chạy sau khi bạn bấm nút dưới đây.', 'The clock starts when you press the button below.')}</p><div class="row mt3" style="justify-content:flex-end"><button class="xb go" data-a="xIntro">${L('Bắt đầu tính giờ', 'Start the clock')}</button></div>`}</div></div></div>`;
      icons(); return X.clock();
    }
    if (brief) {
      $('#app').innerHTML = `<div class="x">${top}<div class="xm"><div class="xc" style="text-align:center"><h1 style="font-size:1.6rem">Session 2</h1><p style="margin:14px 0 24px">This session has ${s.ses[1].it.length} questions and lasts ${s.ses[1].min} minutes. You cannot return to Session 1.</p><button class="xb go" data-a="xNext">Start Session 2</button></div></div></div>`;
    } else if (brk) {
      $('#app').innerHTML = `<div class="x">${top}<div class="xm"><div class="xc" style="text-align:center"><h1 style="font-size:1.6rem">${L('Phiên 1 đã nộp', 'Session 1 submitted')}</h1><p style="margin:14px 0 24px">${L(`Bạn có tối đa ${s.breakMin} phút nghỉ. Hết giờ nghỉ, phiên 2 tự bắt đầu.`, `You have up to ${s.breakMin} minutes. Session 2 starts automatically when the break ends.`)}</p><button class="xb go" data-a="xNext">${L('Bỏ qua nghỉ, vào phiên 2', s.strict ? 'End Break' : 'Skip Break & Start Session 2')}</button></div></div></div>`;
    } else {
      $('#app').innerHTML = `<div class="x ${s.strict ? 'strict' : ''}">${top}<div class="xstrip"><span>Test: ${esc(sesName(s.title))}${two ? `, Session ${s.si + 1}` : ''}</span><b id="xset"></b><span class="hs">${s.strict ? '' : s.inst ? L('Đáp án: ngay sau mỗi câu', 'Answers: after each question') : L('Đáp án: sau khi nộp', 'Answers: after submission')}</span></div>
        <div class="xbody"><div class="xr" id="xr">${X.items().map((_, i) => `<button data-a="xGo" data-v="${i}">${i + 1}</button>`).join('')}</div><div class="xm" id="xm" style="min-width:0"></div><div id="xside"></div></div>
        <div class="xf"><span class="row" style="gap:6px"><button class="xb" data-a="xNav" aria-label="Review" title="Review">${ico('layout-grid')}</button><button class="xb" data-a="xHelp" aria-label="${L('Hướng dẫn', 'Help')}" title="Help">${ico('circle-help')}</button><button class="xb" data-a="xFz" data-v="-1" aria-label="${L('Chữ nhỏ hơn', 'Smaller text')}">A−</button><button class="xb" data-a="xFz" data-v="1" aria-label="${L('Chữ lớn hơn', 'Larger text')}">A+</button>${s.inst ? `<button class="xb" data-a="xPad" aria-label="Scratchpad">${ico('notebook-pen')}<span class="hs">Scratchpad</span></button>` : ''}<button class="xb" data-a="xSrc" hidden>${ico('file-text')}<span class="hs">${L('Trang PDF gốc', 'Original page')}</span></button></span><span class="row" style="gap:6px"><button class="xb" data-a="xFlag">${ico('flag')}<span class="hs"></span></button><button class="xb" data-a="xMove" data-v="-1">‹ Back</button><button class="xb go" data-a="xMove" data-v="1">Next ›</button></span></div></div>`;      X.q(); X.side();
    }
    icons(); X.clock(); if (X.co >= 0 && X.run) X.coach(X.co);
  },
  q() { // chỉ vẽ lại vùng câu hỏi nên chuyển câu không giật
    const s = X.s, it = X.items()[s.idx], q = byId.get(it.id), m = $('#xm'), es = isEssay(q), done = s.inst && it.c !== null && !es;
    const right = `<div><div class="stem">${stemOf(q)}</div>${es ? essayBox(q, it) : ''}<div style="margin-top:14px">${ordOf(q, it.o).map((i, p) => `<div class="xo ${done ? (i === q.answer ? 'ok' : i === it.c ? 'no' : '') : it.c === i ? 'sel' : ''} ${it.x.includes(i) ? 'cut' : ''}" data-v="${i}"><button class="xa" data-a="xAns" data-v="${i}" aria-pressed="${it.c === i}"><span class="o">${letter(p)}</span><span class="t">${tex(q.options[i].text)}</span></button>${done ? '' : `<button class="xk" data-a="xK" data-v="${i}" title="${L('Gạch bỏ', 'Strike out')}" aria-label="${L('Gạch bỏ', 'Strike out')} ${letter(p)}">${ico('strikethrough')}</button>`}</div>`).join('')}</div>${done ? `<p class="b mt2" role="status">${it.c === q.answer ? L('Chính xác!', 'Correct!') : L(`Chưa đúng. Đáp án là ${posL(q, it.o, q.answer)}.`, `Not quite. The answer is ${posL(q, it.o, q.answer)}.`)}</p>${explain(q, it.c, it.o)}` : ''}</div>`;
    m.style.fontSize = 16 + (s.fz || 0) * 2 + 'px';
    m.innerHTML = `<div class="xq ${q.vignette ? 'two' : ''}" id="xq">${q.vignette ? `<div class="xv"><b>${L('Tình huống', 'Case')}</b>${vtx(q.vignette)}</div>` : ''}${right}</div>`; if (es) $('#xes').value = it.c || '';
    X.paint(it.h);
    X.state(); icons();
  },
  state() {
    const s = X.s, l = X.items(), it = l[s.idx], n = l.filter(i => i.c !== null).length, b = $('[data-a=xSrc]');
    const gs = l.reduce((a, t, i) => { const g = byId.get(t.id), k = g.group || g.vignette || ''; a.push(i && k === a.k ? a[i - 1] : (a[i - 1] || 0) + 1); a.k = k; return a; }, []), cq = byId.get(it.id); if ($('#xset')) $('#xset').textContent = cq.vignette ? `${isEssay(cq) ? 'Essay Set' : 'Item Set'} ${gs[s.idx]} of ${gs.at(-1)}` : '';
    $('#xpos').textContent = `Question ${s.idx + 1} of ${l.length}`;
    $('#xprog').style.width = pct(n, l.length) + '%'; $('#xpct').textContent = `Progress ${pct(n, l.length)}%`;
    b.hidden = !(s.src && byId.get(it.id).page);
    const f = $('[data-a=xFlag]'); f.classList.toggle('on', it.f); f.setAttribute('aria-pressed', it.f); f.setAttribute('aria-label', L('Cắm cờ', 'Flag')); $('span', f).textContent = it.f ? L('Đã cắm cờ', 'Flagged') : L('Cắm cờ', 'Flag');
    for (const [a, v] of [['xHl', X.hl], ['xPad', X.pad], ['xNav', X.drawer]]) { const b = $(`[data-a=${a}]`); if (!b) continue; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); }
    $('[data-a=xMove][data-v="-1"]').disabled = s.idx === 0; $('.xf [data-a=xMove][data-v="1"]').disabled = s.idx === l.length - 1;
    $$('#xr button').forEach((b, i) => { const t = l[i], d = t.c !== null; b.className = (i === s.idx ? 'cur ' : '') + (d ? (s.inst && !isEssay(byId.get(t.id)) ? (t.c === byId.get(t.id).answer ? 'ok ' : 'no ') : 'done ') : '') + (t.f ? 'fl ' : '') + (i && gs[i] !== gs[i - 1] ? 'gs' : ''); });
    const cur = $('#xr .cur'), r = $('#xr'); if (cur && (cur.offsetTop < r.scrollTop || cur.offsetTop > r.scrollTop + r.clientHeight - 40)) r.scrollTop = cur.offsetTop - r.clientHeight / 2;
  },
  side() {
    const s = X.s, l = X.items(), box = $('#xside');
    let h = '';
    if (X.drawer) {
      const f = X.filter, list = l.map((it, i) => [it, i]).filter(([it]) => f === 'all' || (f === 'un' ? it.c === null : f === 'at' ? it.c !== null : it.f)), n = { all: l.length, un: l.filter(i => i.c === null).length, at: l.filter(i => i.c !== null).length, fl: l.filter(i => i.f).length };
      h += `<div class="xd" role="region" aria-label="Navigator"><div class="row btw"><b style="font-size:1.1rem">Review</b><button class="xb" data-a="xNav" aria-label="${L('Đóng', 'Close')}">✕</button></div><p style="margin:8px 0 12px">${L(`Đã làm ${n.all - n.un}/${n.all} câu`, `${n.all - n.un} of ${n.all} answered`)}</p><div class="row wrapx" style="gap:6px;margin-bottom:14px">${[['all', 'All'], ['un', 'Unattempted'], ['at', 'Attempted'], ['fl', 'Flagged']].map(([v, t]) => `<button class="xb ${f === v ? 'on' : ''}" data-a="xFil" data-v="${v}">${t} (${n[v]})</button>`).join('')}</div>
        <div class="qg">${list.map(([it, i]) => `<button class="${it.c !== null ? 'done' : ''} ${it.f ? 'fl' : ''} ${i === s.idx ? 'cur' : ''}" data-a="xGo" data-v="${i}" aria-label="${L('Câu', 'Question')} ${i + 1}, ${it.c !== null ? L('đã làm', 'answered') : L('chưa làm', 'unanswered')}${it.f ? L(', cắm cờ', ', flagged') : ''}">${i + 1}</button>`).join('') || `<p style="grid-column:1/-1">${L('Không có câu nào.', 'None.')}</p>`}</div>
        <p style="font-size:.86rem;margin-top:16px;color:#44505F">${L('Ô xanh đậm: đã làm. Ô trắng: chưa làm. Lá cờ: cần xem lại.', 'Dark: answered. White: unanswered. Flag: marked for review.')}</p></div>`;
    }
    if (X.pad) h += `<div class="xs" id="pad" style="${X.padPos ? `left:${X.padPos[0]}px;top:${X.padPos[1]}px;right:auto` : ''}"><header id="padh">Scratchpad<button class="xb" style="min-height:32px" data-a="xPad" aria-label="${L('Đóng', 'Close')}">✕</button></header><textarea data-i="xNote" aria-label="Scratchpad" placeholder="${L('Ghi nháp tại đây…', 'Rough working…')}">${esc(s.note)}</textarea><p style="padding:8px 13px 11px;font-size:.82rem;border-top:1px solid #E3D48E">${L('Kỳ thi CFA cho dùng máy tính TI BA II Plus và HP 12C (kể cả bản Professional và Platinum). Hãy luyện với máy thật.', 'The CFA exam permits the TI BA II Plus and HP 12C (including Professional and Platinum versions). Practise with the real device.')}</p></div>`;
    box.innerHTML = h;
  },
  // ----- Highlight: lưu theo vị trí ký tự, nên tải lại trang vẫn tô đúng chỗ -----
  nodes() { const w = document.createTreeWalker($('#xq'), NodeFilter.SHOW_TEXT), a = []; let p = 0, n; while ((n = w.nextNode())) { a.push([n, p]); p += n.data.length; } return a; },
  paint(ranges) {
    for (const [node, start] of X.nodes()) {
      if (node.parentElement.closest('.katex-mathml,.xo')) continue;
      const end = start + node.data.length, cuts = ranges.map((r, i) => [Math.max(r[0], start) - start, Math.min(r[1], end) - start, i]).filter(c => c[0] < c[1]).sort((a, b) => a[0] - b[0]);
      if (!cuts.length) continue;
      const f = document.createDocumentFragment(); let at = 0;
      for (const [a, b, i] of cuts) { f.append(node.data.slice(at, a)); const m = document.createElement('mark'); m.dataset.a = 'xUn'; m.dataset.v = i; m.textContent = node.data.slice(a, b); f.append(m); at = b; }
      f.append(node.data.slice(at)); node.replaceWith(f);
    }
  },
  addHl() {
    const sel = getSelection(), root = $('#xq');
    if (!root || !sel.rangeCount || sel.isCollapsed) return false;
    const r = sel.getRangeAt(0);
    if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return false;
    const pre = document.createRange(); pre.selectNodeContents(root); pre.setEnd(r.startContainer, r.startOffset);
    let a = pre.toString().length, b = a + r.toString().length;
    if (a === b) return false;
    const it = X.items()[X.s.idx], keep = [];
    for (const h of it.h) if (h[1] < a || h[0] > b) keep.push(h); else { a = Math.min(a, h[0]); b = Math.max(b, h[1]); }
    it.h = [...keep, [a, b]]; sel.removeAllRanges(); X.save(); X.q(); return true;
  },
  clock() {
    const c = $('#clk'), s = X.s; if (!c || !s) return;
    const low = s.phase === 'run' && !s.unl && s.left < Math.min(900, s.ses[s.si].min * 12);
    const more = s.tot && s.phase === 'run' ? s.ses.slice(s.si + 1).reduce((n, x) => n + x.min * 60, 0) : 0; $('#xtl').textContent = s.phase === 'intro' ? 'Tutorial Time Remaining' : s.phase === 'brief' ? 'Introduction Time Remaining' : s.phase === 'break' ? 'Break Time Remaining' : s.unl ? 'Time Spent' : s.tot ? 'Exam Time Remaining' : 'Section Time Remaining';
    $('b', c).textContent = s.hide && !low ? '–:–' : hms(s.phase === 'intro' ? s.il : s.left + more);
    c.classList.toggle('low', low); const h = $('[data-a=xHide]', c); h.textContent = s.hide ? L('Hiện giờ', 'Show time') : L('Ẩn giờ', 'Hide time');
    h.style.display = low ? 'none' : '';
  },
  brief() { const s = X.s; s.phase = 'brief'; s.left = 60; X.last = Date.now(); X.save(); X.shell(); },
  begin(si) { const s = X.s; s.phase = 'run'; s.si = si; s.idx = 0; s.left = s.unl ? 0 : s.ses[si].min * 60; X.last = Date.now(); X.drawer = false; X.filter = 'all'; X.save(); closeModal(); X.shell(); },
  endSession(auto) {
    const s = X.s; closeModal();
    if (s.si < s.ses.length - 1) { s.phase = 'break'; s.left = s.breakMin * 60; X.last = Date.now(); X.save(); X.shell(); if (auto) toast(L('Hết giờ. Phiên 1 đã được nộp.', 'Time is up. Session 1 was submitted.')); return; }
    const items = s.ses.flatMap((x, i) => x.it.map(t => ({ id: t.id, topic: t.topic, los: t.los, c: t.c, f: t.f, sec: t.sec, s: i + 1, ...(t.o ? { o: t.o } : {}) })));
    const [mc, es] = splitEssays(items), a = record('mock', s.title, s.level, mc, items.reduce((n, i) => n + i.sec, 0), s.startedAt);
    a.examKey = s.k; if (es.length) { a.essays = es; a.score = scoreMixed(a.items, es).pct; } save(); LS.del(X.key()); X.s = null; X.run = false; go('review/' + a.id);
    toast(auto ? L('Hết giờ. Bài thi đã được nộp tự động.', 'Time is up. Your exam was submitted.') : L('Đã nộp bài.', 'Exam submitted.'));
  },
  tick(dt) {
    const s = X.s; if (!s || !X.run || X.co >= 0 || parts()[0] !== 'exam') return;
    if (s.phase === 'intro') { if (!s.strict) return; s.il -= dt; if (s.il > 0) return X.clock(); toast(L('Hết giờ hướng dẫn.', 'Tutorial time is over.')); return s.st ? A.xIntro() : A.xLeave(); }
    if (s.unl && s.phase === 'run') { s.left += dt; X.items()[s.idx].sec += dt; return X.clock(); }
    const d = Math.min(dt, Math.max(0, s.left)); s.left -= dt;
    if (s.phase === 'run') X.items()[s.idx].sec += d;
    if (s.left <= 0) return s.phase === 'break' ? (s.strict ? X.brief() : X.begin(1)) : s.phase === 'brief' ? X.begin(1) : X.endSession(true);
    X.clock();
  },
  locked: () => X.s.inst && X.items()[X.s.idx].c !== null,
  toggle(i) { if (X.locked()) return; const it = X.items()[X.s.idx]; if (it.x.includes(i)) it.x = it.x.filter(v => v !== i); else { it.x.push(i); if (it.c === i) it.c = null; } X.save(); X.opts(); },
  answer(i) { if (X.locked()) return; const it = X.items()[X.s.idx]; if (i >= byId.get(it.id).options.length) return; it.c = it.c === i && !X.s.inst ? null : i; it.x = it.x.filter(v => v !== i); X.save(); if (X.s.inst) { X.q(); if (X.drawer) X.side(); } else X.opts(); },
  opts() { const it = X.items()[X.s.idx]; $$('.xo').forEach(b => { const i = +b.dataset.v; b.classList.toggle('sel', it.c === i); b.classList.toggle('cut', it.x.includes(i)); $('.xa', b).setAttribute('aria-pressed', it.c === i); }); X.state(); if (X.drawer) X.side(); },
  move(i) { const n = X.items().length; X.s.idx = Math.max(0, Math.min(n - 1, i)); X.save(); X.q(); if (X.drawer) X.side(); $('#xm').scrollTop = 0; },
  coach(n) { // hướng dẫn từng bước, đồng hồ tạm dừng
    $('#coach')?.remove(); const en = examEn; examEn = false; try { X.coachAt(n); } finally { examEn = en; }
  },
  coachAt(n) {
    const l = COACH().filter(c => { const e = $(c[0]); return e && e.getBoundingClientRect().width; }), c = l[n];
    if (!c || X.s?.phase !== 'run') { X.co = -1; X.last = Date.now(); LS.set('pm2_coach', 1); return; }
    X.co = n; const r = $(c[0]).getBoundingClientRect(), w = Math.min(320, innerWidth - 24), d = document.createElement('div'), up = r.bottom + 210 > innerHeight && r.top > 230, tall = r.height > innerHeight * .5;
    d.id = 'coach'; d.innerHTML = `<div class="hole" style="left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px"></div><div class="cbox" role="dialog" aria-live="polite" style="width:${w}px;left:${Math.max(12, Math.min(innerWidth - w - 12, tall ? r.right + 16 : r.left))}px;${tall ? `top:${r.top + 60}px` : up ? `bottom:${innerHeight - r.top + 14}px` : `top:${r.bottom + 14}px`}"><b>${c[1]}</b><p>${c[2]}</p><div class="row btw"><span class="num">${n + 1}/${l.length}</span><span class="row" style="gap:12px"><button data-a="coEnd" style="text-decoration:underline">${L('Bỏ qua', 'Skip')}</button><button class="xb go" data-a="coNext">${n === l.length - 1 ? L('Bắt đầu', 'Start') : L('Tiếp', 'Next')} →</button></span></div></div>`;
    $('.x').append(d); $('[data-a=coNext]', d).focus();
  },
  flag() { const it = X.items()[X.s.idx]; it.f = !it.f; X.save(); X.state(); if (X.drawer) X.side(); }
};
let lastTick = Date.now(), sinceSave = 0;
setInterval(() => {
  const now = Date.now(), dt = (now - lastTick) / 1000; lastTick = now;
  if (X.s && X.run) { const xdt = (now - X.last) / 1000; X.last = now; X.tick(xdt); if ((sinceSave += dt) > 5) { sinceSave = 0; X.save(); } }
  if (P && parts()[0] === 'practice' && parts()[1] === 'run') {
    const it = P.items[P.idx];
    if (!(P.mode === 'tutor' && it.c !== null)) it.sec += dt;
    const c = $('#pclk'); if (c) c.textContent = pClock();
    if (P.mode === 'quiz' && pLeft() <= 0) { closeModal(); endPractice(); toast(L('Hết giờ. Bài đã được nộp.', 'Time is up. Quiz submitted.')); }
  }
}, 500);
addEventListener('pagehide', () => { X.save(); if (P) LS.set(KEY.prac, P); });

/* ================= 12. KẾT QUẢ & PHÂN TÍCH ================= */
function timeChart(stats, level) {
  const goal = secOf(level), max = Math.max(goal * 1.4, ...stats.map(s => s.avg));
  return `${stats.slice().sort((a, b) => b.avg - a.avg).map(s => { const slow = s.avg > goal; return `<div class="tb"><span>${topicOf(level, s.id).name}</span><span class="trk"><b class="${slow ? 'c-warn' : 'c-blue'}" style="width:${s.avg / max * 100}%"></b><i style="left:${goal / max * 100}%"></i></span><b class="num r">${Math.round(s.avg)}s</b><span class="tag ${slow ? 'warn' : ''}">${slow ? L('Chậm', 'Slow') : L('Đúng nhịp', 'On pace')}</span></div>`; }).join('')}<p class="mut sm mt1">${L(`Vạch đứng là mục tiêu ${goal} giây mỗi câu.`, `The vertical line is the ${goal}-second target.`)}</p>`;
}
function drillSet(level, topic, n) { return shuffle(bank.filter(q => q.level === level && q.topic === topic && canUse(q))).slice(0, n); }
const historyTable = list => `<div class="card scroll mt2"><table style="min-width:640px"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Bài', 'Attempt')}</th><th>${L('Chế độ', 'Mode')}</th><th class="r">${L('Điểm', 'Score')}</th><th class="r">${L('Thời gian', 'Time')}</th><th></th></tr></thead><tbody>${list.map(a => `<tr><td class="num">${when(a.finishedAt)}</td><td>${esc(sesName(a.title))}</td><td>${a.mode === 'mock' ? 'Mock' : 'Practice'}</td><td class="r num"><b>${a.score}%</b> (${a.correct}/${a.total})</td><td class="r num">${hms(a.seconds)}</td><td class="r"><button class="btn s" data-a="go" data-v="review/${a.id}">Review</button></td></tr>`).join('')}</tbody></table></div>`;
function review(id) {
  const a = db.attempts.find(x => x.id === id && x.userId === ownerId());
  if (!a) return `<h1>${L('Không tìm thấy bài làm', 'Attempt not found')}</h1><button class="btn mt2" data-a="go" data-v="dashboard">${L('Về Kết quả', 'Back to results')}</button>`;
  const stats = byTopic(a.items), sets = { all: [L('Tất cả', 'All'), () => true], bad: [L('Sai', 'Incorrect'), i => !i.ok && i.c !== null], ok: [L('Đúng', 'Correct'), i => i.ok], un: [L('Bỏ trống', 'Unanswered'), i => i.c === null], fl: [L('Cắm cờ', 'Flagged'), i => i.f] };
  const idx = a.items.map((i, n) => n).filter(n => sets[ui.rf][1](a.items[n]) && (ui.rt === 'all' || !stats.some(s => s.id === ui.rt) || a.items[n].topic === ui.rt)), cur = idx.includes(ui.ri) ? ui.ri : idx[0], it = a.items[cur], q = it && byId.get(it.id), gap = a.score - CONFIG.mps, nq = a.total + (a.essays?.length || 0) || 1;
  return `<div class="row wrapx btw"><div><h1>${esc(sesName(a.title))}</h1><p class="mut mt1">${CONFIG.levels[a.level].name}, ${when(a.finishedAt)}</p></div>${a.examKey && a.examKey !== 'demo' && mockDef(a.examKey) ? `<button class="btn" data-a="mock" data-v="${esc(a.examKey)}">${L('Thi lại đề này', 'Retake this paper')}</button>` : ''}</div>
  <div class="card mt3 row wrapx" style="gap:22px 52px"><div><p class="mut sm">${L('Điểm', 'Score')}</p><p class="num b" style="font-size:3.2rem;line-height:1.1;letter-spacing:-.04em">${a.score}%</p></div><div class="grow" style="min-width:240px"><p class="b">${gap >= 0 ? L(`Cao hơn mốc MPS ước tính ${gap} điểm phần trăm`, `${gap} points above the estimated MPS`) : L(`Còn thiếu ${-gap} điểm phần trăm so với mốc MPS ước tính`, `${-gap} points below the estimated MPS`)}</p><p class="mut mt1">${L(`Đúng ${a.correct}/${a.total} câu${a.essays?.length ? ' trắc nghiệm' : ''}, làm trong ${dur(a.seconds)}, trung bình ${Math.round(a.seconds / nq)} giây mỗi câu.`, `${a.correct} of ${a.total} correct in ${dur(a.seconds)}, averaging ${Math.round(a.seconds / nq)}s each.`)}</p></div></div>
  ${essayTop(a)}<div class="mt2">${weakBox(a.items, a.level, 3)}</div>${me ? '' : `<div class="note mt2 row wrapx btw"><span>${L('Tạo tài khoản miễn phí để giữ kết quả này và mở thêm câu hỏi.', 'Create a free account to keep this result and unlock more questions.')}</span><button class="btn pri s" data-a="auth" data-v="register">${L('Đăng ký', 'Register')}</button></div>`}
  <div class="grid g2 mt2" style="align-items:start"><div class="card"><h2 style="margin-bottom:14px">${L('Điểm theo môn', 'Score by Topic')}</h2>${topicChart(stats, a.level)}</div><div class="card"><h2 style="margin-bottom:14px">${L('Tốc độ làm bài', 'Time management')}</h2>${timeChart(stats, a.level)}</div></div>
  <div class="note mt2 row wrapx btw" id="fbFollow"><span>${L('Theo dõi PassM Edu trên Facebook để biết khi có đề và câu hỏi mới.', 'Follow PassM Edu on Facebook to hear about new exams and questions.')}</span><a class="btn s" href="https://www.facebook.com/passmedu/" target="_blank" rel="noopener">${L('Theo dõi trên Facebook', 'Follow on Facebook')}</a></div>
  <h2 class="mt4" id="rq">${L('Xem lại từng câu', 'Question review')}</h2><div class="row wrapx mt2" style="gap:6px">${Object.entries(sets).map(([k, [n, f]]) => `<button class="btn s ${ui.rf === k ? 'on' : ''}" data-a="rf" data-v="${k}" aria-pressed="${ui.rf === k}">${n} (${a.items.filter(f).length})</button>`).join('')}<select class="fld" style="width:auto;min-height:38px;padding:5px 10px" data-c="rt" aria-label="${L('Lọc theo môn', 'Filter by Topic')}">${opt([['all', L('Mọi môn', 'All Topics')], ...stats.map(s => [s.id, `${topicOf(a.level, s.id).name} (${s.n})`])], ui.rt)}</select></div>
  <div class="rv mt2"><div>${q ? `<div class="card qcard"><div class="row wrapx btw" style="margin-bottom:16px"><div><b>${L('Câu', 'Question')} ${cur + 1}</b> <span class="mut sm">${it.c === null ? L('bỏ trống', 'unanswered') : L('làm trong', 'took')} ${it.c === null ? '' : dur(it.sec)}</span>${qMeta(q)}</div>${bmBtn(q.id)}</div>${vig(q)}<div class="stem">${stemOf(q)}</div>${srcBtn(q)}${optsHTML(q, it.c, true, '', it.o)}${explain(q, it.c, it.o)}${topicEdit(q)}
    <div class="qnav"><button class="btn" data-a="ri" data-v="${idx[idx.indexOf(cur) - 1]}" ${idx.indexOf(cur) > 0 ? '' : 'disabled'}>← ${L('Trước', 'Previous')}</button><button class="btn" data-a="ri" data-v="${idx[idx.indexOf(cur) + 1]}" ${idx.indexOf(cur) < idx.length - 1 ? '' : 'disabled'}>${L('Tiếp', 'Next')} →</button></div></div>` : ''}</div>
  <aside class="rv-side"><div class="card"><b class="sm">${L('Danh sách câu', 'Questions')}</b><div class="qg mt1" style="max-height:min(440px,50vh);overflow:auto;padding:4px">${idx.map(n => `<button class="${a.items[n].ok ? 'ok' : a.items[n].c === null ? '' : 'no'} ${a.items[n].f ? 'fl' : ''} ${n === cur ? 'cur' : ''}" data-a="ri" data-v="${n}" aria-label="${L('Câu', 'Question')} ${n + 1}, ${a.items[n].ok ? L('đúng', 'correct') : a.items[n].c === null ? L('bỏ trống', 'unanswered') : L('sai', 'incorrect')}">${n + 1}</button>`).join('') || `<p style="grid-column:1/-1" class="mut">${L('Không có câu nào trong nhóm này.', 'No questions in this group.')}</p>`}</div><p class="qk"><span class="g">${L('Đúng', 'Correct')}</span><span class="b">${L('Sai', 'Incorrect')}</span><span>${L('Bỏ trống', 'Unanswered')}</span></p></div></aside></div>${essayReview(a)}`;
}

/* ================= 13. QUẢN TRỊ ================= */
function admin(sub = 'questions') {
  if (!isAdmin()) return `<h1>${L('Bạn không có quyền xem trang này', 'You do not have access to this page')}</h1>`;
  const tabs = [['questions', L('Câu hỏi', 'Questions')], ['publish', L('Đăng đề', 'Publish')], ['docs', L('Đăng tài liệu', 'Documents')], ['upload', L('Nhập file', 'Uploads')], ['billing', L('C\u1ea5p m\u00e3 k\u00edch ho\u1ea1t', 'Activation codes')], ['settings', L('C\u00e0i \u0111\u1eb7t b\u00e1n h\u00e0ng', 'Sales settings')], ['users', L('Học viên', 'Users')], ['stats', L('Doanh thu và thống kê', 'Revenue and stats')]];
  if (!tabs.some(t => t[0] === sub)) sub = 'questions';
  return `<h1>${L('Quản trị', 'Admin')}</h1><div class="row wrapx mt2" style="gap:6px">${tabs.map(([k, n]) => `<button class="btn s ${sub === k ? 'on' : ''}" data-a="go" data-v="admin/${k}">${n}</button>`).join('')}</div><div class="mt3">${{ questions: aQuestions, publish: aPublish, docs: aDocs, upload: aUpload, users: aUsers, stats: aStats, billing: aBilling, settings: aSettings }[sub]()}</div>`;
}
function aUpload() {
  return `<div class="grid g2">${[['import', 'file-spreadsheet', L('Đề thi', 'Exam papers'), L('Nhập đề PDF, Excel, CSV hoặc TXT vào phòng thi.', 'Add PDF, Excel, CSV or TXT papers to the exam room.'), L('Nhập đề thi', 'Add a paper'), L(`${db.exams.length} đề đã nhập`, `${db.exams.length} papers added`)], ['admin/docs', 'upload', L('Tài liệu', 'Materials'), L('Đăng sách, note, công thức và Practice Pack PDF lên website.', 'Publish PDF books, notes, formulas and Practice Packs.'), L('Đăng tài liệu', 'Add materials'), L(`${DOCS.list.length} tài liệu trên website`, `${DOCS.list.length} documents on the site`)]].map(([v, i, t, d, b, n]) => `<div class="card"><h2>${t}</h2><p class="mut mt1">${d}</p><p class="sm mt1">${n}</p><button class="btn pri mt2" data-a="go" data-v="${v}">${ico(i)}${b}</button></div>`).join('')}</div><p class="mut sm mt2" style="max-width:70ch">${L('Chỉ quản trị viên thấy mục này. Trong bản demo, file bạn nhập chỉ nằm trong trình duyệt này, học viên trên máy khác chưa thấy.', 'Only administrators see this. In the demo, files stay in this browser and are not visible on other devices.')}</p>`;
}
function aQuestions() {
  return `<div class="row wrapx"><button class="btn pri" data-a="qEdit">${ico('plus')}${L('Thêm câu hỏi', 'Add question')}</button><button class="btn" data-a="imp">${ico('upload')}${L('Nhập JSON/CSV', 'Import JSON/CSV')}</button><button class="btn" data-a="exp">${ico('download')}${L('Xuất JSON', 'Export JSON')}</button></div>
  <div class="row wrapx mt2"><input class="fld grow" style="min-width:220px" type="search" data-i="aq" value="${esc(ui.aq)}" placeholder="${L('Tìm theo nội dung, LOS hoặc mã câu', 'Search text, LOS or ID')}" aria-label="${L('Tìm câu hỏi', 'Search questions')}"><select class="fld" style="width:auto" data-c="al" aria-label="${L('Chương trình', 'Programme')}"><option value="all">${L('Tất cả', 'All')}</option>${openLevels().map(([k, l]) => `<option value="${k}" ${ui.al === k ? 'selected' : ''}>${l.name}</option>`).join('')}</select></div><div id="aql" class="mt2">${aqList()}</div>`;
}
function aqList() {
  const k = ui.aq.trim().toLowerCase(), l = bank.filter(q => (ui.al === 'all' ? levelOpen(q.level) : q.level === ui.al) && (!k || (q.id + ' ' + q.stem + ' ' + q.los).toLowerCase().includes(k)));
  return `<p class="mut sm">${l.length} ${L('câu hỏi', 'questions')}</p><div class="card list mt1">${l.slice(0, ui.an).map(q => `<div class="row" style="padding:13px 18px;align-items:flex-start"><div class="grow"><p>${tex(q.stem)}</p><p class="mut sm">${esc(q.id)}, ${topicOf(q.level, q.topic).name}, ${esc(q.los || '')}</p></div><span class="tag ${q.is_free ? 'ok' : 'blue'}">${q.is_free ? 'FREE' : 'PRO'}</span><button class="btn ic" data-a="qEdit" data-v="${esc(q.id)}" aria-label="${L('Sửa', 'Edit')}">${ico('pencil')}</button><button class="btn ic dan" data-a="qDel" data-v="${esc(q.id)}" aria-label="${L('Xóa', 'Delete')}">${ico('trash-2')}</button></div>`).join('') || `<p style="padding:20px" class="mut">${L('Không có câu nào.', 'No questions.')}</p>`}</div>${l.length > ui.an ? `<button class="btn mt2" data-a="more">${L('Xem thêm', 'Show more')}</button>` : ''}`;
}
const opt = (list, cur) => list.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('');
function qForm(id) {
  if (!isAdmin()) return;
  const q = byId.get(id) || { id: '', level: ui.level, topic: '', difficulty: 'medium', is_free: true, stem: '', options: [{}, {}, {}], answer: 0 }, ex = q.explanation || {}, area = (n, l, v, h = 84) => `<div><label class="lab" for="q-${n}">${l}</label><textarea class="fld" id="q-${n}" name="${n}" style="min-height:${h}px" data-i="prev">${esc(v || '')}</textarea></div>`;
  modal(`${mhead(q.id ? L('Sửa câu hỏi', 'Edit question') : L('Thêm câu hỏi', 'Add question'))}<form data-s="q" data-v="${esc(q.id)}" class="stack" novalidate>
    <div class="grid g2"><div><label class="lab" for="q-level">${L('Chương trình', 'Programme')}</label><select id="q-level" name="level" class="fld" data-c="qLevel">${opt(Object.entries(CONFIG.levels).filter(([k]) => levelOpen(k) || k === q.level).map(([k, l]) => [k, l.name]), q.level)}</select></div><div><label class="lab" for="q-topic">Topic</label><select id="q-topic" name="topic" class="fld">${opt(topics(q.level).map(t => [t.id, t.name]), q.topic)}</select></div><div><label class="lab" for="q-diff">${L('Độ khó', 'Difficulty')}</label><select id="q-diff" name="difficulty" class="fld">${opt([['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], q.difficulty)}</select></div><div><label class="lab" for="q-free">${L('Quyền xem', 'Access')}</label><select id="q-free" name="is_free" class="fld">${opt([['1', 'Free'], ['', 'Pro']], q.is_free ? '1' : '')}</select></div></div>
    <div><label class="lab" for="q-los">LOS</label><input class="fld" id="q-los" name="los" value="${esc(q.los || '')}"></div>${area('vignette', L('Tình huống (nếu có)', 'Vignette (optional)'), q.vignette, 60)}${area('stem', L('Câu hỏi, công thức đặt trong $...$', 'Question, with formulas in $...$'), q.stem)}
    <fieldset><legend class="lab">${L('Phương án, chọn nút tròn ở đáp án đúng', 'Options, mark the correct one')}</legend>${[0, 1, 2, 3].map(i => { const o = q.options[i] || {}; return `<div style="padding:8px 0"><div class="row"><input type="radio" name="answer" value="${i}" ${q.answer === i ? 'checked' : ''} aria-label="${letter(i)}" style="width:20px;height:20px"><b>${letter(i)}</b><input class="fld" name="o${i}" value="${esc(o.text || '')}" aria-label="${L('Phương án', 'Option')} ${letter(i)}"></div><div class="grid g2" style="margin:6px 0 0 44px;gap:6px"><input class="fld sm" name="v${i}" value="${esc(o.why?.vi || '')}" placeholder="${L('Vì sao (tiếng Việt)', 'Why (Vietnamese)')}"><input class="fld sm" name="e${i}" value="${esc(o.why?.en || '')}" placeholder="${L('Vì sao (tiếng Anh)', 'Why (English)')}"></div></div>`; }).join('')}</fieldset>
    ${area('ex_vi', L('Giải thích chung (tiếng Việt)', 'Overall rationale (Vietnamese)'), ex.vi, 60)}${area('ex_en', L('Giải thích chung (tiếng Anh)', 'Overall rationale (English)'), ex.en, 60)}<div><label class="lab" for="q-f">${L('Công thức LaTeX', 'LaTeX formula')}</label><input class="fld" id="q-f" name="formula" value="${esc(q.formula || '')}" data-i="prev" style="font-family:monospace"></div>
    <div class="note"><b class="sm">${L('Xem trước', 'Preview')}</b><div id="prev">${tex(q.stem)}${q.formula ? math(q.formula, true) : ''}</div></div>
    <p class="err" role="alert"></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-a="close">${L('Hủy', 'Cancel')}</button><button class="btn pri">${L('Lưu', 'Save')}</button></div></form>`, 740);
}
function clean(r) { // kiểm tra và chuẩn hóa một câu hỏi từ biểu mẫu hoặc file nhập
  if (!r || typeof r !== 'object') return { e: L('không phải câu hỏi hợp lệ', 'not a valid question') };
  const s = v => String(v ?? '').trim(), find = (list, v) => list.find(([a, b]) => a === s(v).toLowerCase() || b.toLowerCase() === s(v).toLowerCase())?.[0];
  const level = find(Object.entries(CONFIG.levels).map(([k, l]) => [k, l.name]), r.level); if (!level) return { e: `level "${s(r.level)}" ${L('không hợp lệ', 'is invalid')}` };
  const topic = find(topics(level).flatMap(t => [[t.id, t.name], ...(t.old ? [[t.id, t.old[0]]] : [])]), r.topic); if (!topic) return { e: `topic "${s(r.topic)}" ${L('không thuộc', 'is not in')} ${level}` };
  const difficulty = s(r.difficulty) ? find([['easy', 'easy'], ['medium', 'medium'], ['hard', 'hard']], r.difficulty) : 'medium'; if (!difficulty) return { e: `difficulty "${s(r.difficulty)}" ${L('không hợp lệ', 'is invalid')}` };
  const stem = s(r.stem || r.question); if (!stem) return { e: L('thiếu nội dung câu hỏi', 'missing question text') };
  const options = (Array.isArray(r.options) ? r.options : []).map(o => (o && typeof o === 'object' ? { text: s(o.text), ...(o.why && (s(o.why.vi) || s(o.why.en)) ? { why: { vi: s(o.why.vi), en: s(o.why.en) } } : {}) } : { text: s(o) }));
  while (options.length && !options.at(-1).text) options.pop();
  if (options.length < 2 || options.length > 6 || options.some(o => !o.text)) return { e: L('cần 2 đến 6 phương án, không bỏ trống ở giữa', 'needs 2 to 6 options with no gaps') };
  let answer = r.answer; if (typeof answer !== 'number') answer = /^[a-f]$/i.test(s(answer)) ? s(answer).toUpperCase().charCodeAt(0) - 65 : -1;
  if (!Number.isInteger(answer) || !options[answer]) return { e: L('answer phải là chữ cái của một phương án', 'answer must be the letter of an option') };
  const ex = { vi: s(r.explanation_vi ?? r.explanation?.vi ?? (typeof r.explanation === 'string' ? r.explanation : '')), en: s(r.explanation_en ?? r.explanation?.en) };
  const free = typeof r.is_free === 'boolean' ? r.is_free : !/^(0|false|no|pro)$/i.test(s(r.is_free));
  return { q: { id: s(r.id) || uid('q-'), level, topic, los: s(r.los), difficulty, is_free: free, stem, options, answer, ...(s(r.vignette) ? { vignette: s(r.vignette) } : {}), ...(s(r.group) ? { group: s(r.group) } : {}), ...(s(r.formula) ? { formula: s(r.formula) } : {}), ...(r.trap && typeof r.trap === 'object' ? { trap: { vi: s(r.trap.vi), en: s(r.trap.en) } } : {}), ...(ex.vi || ex.en ? { explanation: ex } : {}), ...(r.generated === true ? { generated: true } : {}) } };
}
function csv(t) {
  const h1 = t.split(/\r?\n/, 1)[0], sep = [',', ';', '\t'].sort((a, b) => h1.split(b).length - h1.split(a).length)[0], rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; } else if (x === '"') q = true; else if (x === sep) { r.push(c); c = ''; } else if (x === '\n') { r.push(c.replace(/\r$/, '')); rows.push(r); r = []; c = ''; } else c += x; }
  if (c || r.length) { r.push(c.replace(/\r$/, '')); rows.push(r); }
  const [h, ...body] = rows.filter(x => x.some(v => v.trim())); if (!h) return [];
  const keys = h.map(x => x.trim().toLowerCase());
  return body.map(b => { const o = Object.fromEntries(keys.map((k, i) => [k, (b[i] || '').trim()])); o.options = ['a', 'b', 'c', 'd', 'e', 'f'].map(k => o['option_' + k] || ''); return o; });
}
function importText(t) {
  if (!isAdmin()) return { e: L('Không có quyền.', 'Not allowed.') };
  t = t.replace(/^\uFEFF/, '').trim(); if (!t) return { e: L('Chưa có nội dung.', 'Nothing to import.') };
  let rows; if (/^[[{]/.test(t)) { try { const j = JSON.parse(t); rows = Array.isArray(j) ? j : j.questions || [j]; } catch (x) { return { e: 'JSON: ' + x.message }; } } else rows = csv(t);
  const res = rows.map(clean), bad = res.map((x, i) => x.e && `${L('Câu', 'Row')} ${i + 1}: ${x.e}`).filter(Boolean);
  if (!rows.length) return { e: L('Không tìm thấy câu hỏi nào.', 'No questions found.') };
  if (bad.length) return { e: L('Chưa nhập câu nào. Hãy sửa rồi thử lại:', 'Nothing was imported. Please fix:') + '\n' + bad.slice(0, 20).join('\n') };
  for (const { q } of res) { db.custom[q.id] = q; db.deleted = db.deleted.filter(d => d !== q.id); }
  save(); buildBank(); return { n: res.length };
}
const TPL = {
  json: JSON.stringify([{ level: 'cfa1', topic: 'fixed', los: 'Duration', difficulty: 'medium', is_free: true, stem: 'A bond has $D_{mod} = 5$. If yields rise by 1%, the price change is closest to:', options: [{ text: '−5%', why: { vi: 'Đúng. Giá đi ngược lợi suất.', en: 'Correct. Price moves inversely to yield.' } }, { text: '0%', why: { vi: 'Sai.', en: 'Incorrect.' } }, { text: '+5%', why: { vi: 'Sai dấu.', en: 'Wrong sign.' } }], answer: 'A', formula: '\\%\\Delta P \\approx -D_{mod}\\,\\Delta y' }], null, 2),
  csv: 'level,topic,los,difficulty,is_free,stem,option_a,option_b,option_c,option_d,answer,explanation_vi,explanation_en,formula,vignette\naa,evidence,D2 Assertions,easy,true,"Which assertion is tested by attending an inventory count?",Existence,Cut-off of wages,Classification,Occurrence of sales,A,"Kiểm kê xác nhận hàng tồn kho có thật.","A count confirms that inventory exists.",,'
};
function download(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
function importForm() {
  modal(`${mhead(L('Nhập câu hỏi hàng loạt', 'Bulk import'))}<form data-s="imp" class="stack" novalidate><p class="mut">${L('Chọn file .json hoặc .csv, hoặc dán nội dung. Câu trùng mã id sẽ được cập nhật.', 'Choose a .json or .csv file, or paste content. Matching IDs are updated.')}</p>
    <div class="row wrapx"><button type="button" class="btn s" data-a="tpl" data-v="json">${ico('download')}${L('Tải mẫu JSON', 'JSON template')}</button><button type="button" class="btn s" data-a="tpl" data-v="csv">${ico('download')}${L('Tải mẫu CSV', 'CSV template')}</button></div>
    <div><label class="lab" for="i-f">File</label><input id="i-f" type="file" class="fld" accept=".json,.csv" data-c="impFile"></div><div><label class="lab" for="i-t">${L('Nội dung', 'Content')}</label><textarea id="i-t" name="t" class="fld" style="min-height:210px;font-family:monospace;font-size:.85rem" spellcheck="false"></textarea></div>
    <details class="sm"><summary>${L('Mã Topic hợp lệ', 'Valid Topic codes')}</summary>${openLevels().map(([k]) => `<p class="mut mt1"><b>${k}</b>: ${topics(k).map(t => t.id).join(', ')}</p>`).join('')}</details>
    <p class="err" role="alert"></p><button class="btn pri full">${L('Nhập', 'Import')}</button></form>`, 660);
}
function aUsers() {
  return `<div class="card list">${db.users.map(u => { const l = db.attempts.filter(a => a.userId === u.id); return `<div class="row wrapx" style="padding:16px 20px"><div class="grow" style="min-width:210px"><b>${esc(u.name)}</b> <span class="tag ${planActive(u) || u.role === 'admin' ? 'ok' : ''}">${planName(u)}</span><p class="mut sm">${esc(u.email)}, ${l.length} ${L('lượt làm bài', 'attempts')}${planActive(u) ? `, ${L('đến', 'until')} ${day(u.planUntil)}` : ''}</p></div>
    ${u.role === 'student' ? `<form data-s="grant" data-v="${u.id}" class="row wrapx" style="gap:6px"><select name="plan" class="fld" style="width:auto" aria-label="${L('Gói', 'Plan')}">${opt(Object.entries(CONFIG.plans).filter(([k, p]) => !p.hide || k === u.plan).map(([k, p]) => [k, p.name]), u.plan)}</select><select name="m" class="fld" style="width:auto" aria-label="${L('Thời hạn', 'Duration')}">${opt([['3', L('3 tháng', '3 months')], ['6', L('6 tháng', '6 months')], ['12', L('12 tháng', '12 months')]], '3')}</select><button class="btn s">${L('Cấp hoặc gia hạn', 'Grant or extend')}</button></form>${planActive(u) ? `<button class="btn s dan" data-a="revoke" data-v="${u.id}">${L('Thu hồi', 'Revoke')}</button>` : ''}` : ''}
    ${u.id !== me.id ? `<button class="btn s" data-a="role" data-v="${u.id}">${u.role === 'admin' ? L('Bỏ quyền Admin', 'Remove admin') : L('Gán Admin', 'Make admin')}</button>` : ''}</div>`; }).join('')}</div>`;
}
function aStats() {
  const rev = db.orders.reduce((s, o) => s + o.amount, 0), who = id => db.users.find(u => u.id === id)?.name || '–';
  return `<dl class="grid g3 kpi">${[[L('Doanh thu demo', 'Demo revenue'), vnd(rev)], [L('Đơn hàng', 'Orders'), db.orders.length], [L('Lượt làm bài', 'Attempts'), db.attempts.length]].map(([a, b]) => `<div class="card"><dt>${a}</dt><dd class="num">${b}</dd></div>`).join('')}</dl>
  ${openLevels().map(([k]) => { const st = byTopic(db.attempts.filter(a => a.level === k).flatMap(a => a.items)); return st.length ? `<div class="card mt2"><h2 style="margin-bottom:14px">${L('Tỷ lệ đúng toàn hệ thống', 'Accuracy across users')}: ${CONFIG.levels[k].name}</h2>${topicChart(st, k)}</div>` : ''; }).join('')}
  <h2 class="mt3">${L('Đơn hàng', 'Orders')}</h2>${db.orders.length ? `<div class="card scroll mt2"><table style="min-width:560px"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Học viên', 'User')}</th><th>${L('Gói', 'Plan')}</th><th>${L('Cách trả', 'Method')}</th><th class="r">${L('Số tiền', 'Amount')}</th></tr></thead><tbody>${db.orders.slice().reverse().map(o => `<tr><td class="num">${when(o.ts)}</td><td>${esc(who(o.userId))}</td><td>${CONFIG.plans[o.plan]?.name || o.plan}, ${oTerm(o)}</td><td>${o.method}</td><td class="r num">${vnd(o.amount)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="mut mt1">${L('Chưa có đơn hàng nào.', 'No orders yet.')}</p>`}`;
}
const setPlan = (u, plan, m) => addSub(u, plan, m, uid('g'));

/* ================= 14. SỰ KIỆN ================= */
const A = {
  close: closeModal, yes() { const f = onYes; onYes = null; closeModal(); f?.(); }, go: v => go(v), nav() { ui.nav = !ui.nav; render(); },
  lang() { lang = lang === 'vi' ? 'en' : 'vi'; LS.set(KEY.lang, lang); render(); },
  theme() { const d = document.documentElement.classList.toggle('dark'); try { localStorage.setItem(KEY.theme, d ? 'dark' : 'light'); } catch (e) {} },
  login() { afterLogin = null; auth('login'); }, auth: v => auth(v),
  account() { modal(`${mhead(esc(me.name))}<p class="mut">${esc(me.email)}</p><p class="mt1">${L('Gói', 'Plan')}: <b>${planName(me)}</b>${planActive(me) ? `, ${L('đến', 'until')} ${day(me.planUntil)}` : ''}</p><div class="stack mt3"><button class="btn full" data-a="theme">${ico('sun-moon')}${L('Đổi sáng hoặc tối', 'Toggle dark mode')}</button>${isAdmin() ? '' : `<button class="btn full" data-a="acct" data-v="orders">${L('G\u00f3i v\u00e0 \u0111\u01a1n h\u00e0ng c\u1ee7a t\u00f4i', 'My plans and orders')}</button><button class="btn full" data-a="acct" data-v="pricing">${L('Nâng cấp hoặc gia hạn', 'Upgrade or extend')}</button>`}<button class="btn full" data-a="logout">${L('Đăng xuất', 'Sign out')}</button></div>`, 400); },
  logout() { X.save(); X.s = null; X.run = false; me = null; P = null; LS.del(KEY.prac); LS.del(KEY.user); IM = null; buildBank(); closeModal(); go(''); toast(L('Đã đăng xuất.', 'Signed out.')); },
  buy(v) { if (v === 'free') return me ? go('practice') : (afterLogin = null, auth('register')); upgrade(v); }, up: v => upgrade(v, L('Nội dung này thuộc gói Pro.', 'This content is part of Pro.')),
  level(v) { ui.level = v; ui.pf.topic = ui.pt = ui.mt = 'all'; if (parts()[0] === 'learn') go('learn/' + v); else render(); }, learn: v => go('learn/' + v), print: () => print(),
  guest() { const q = shuffle(bank.filter(x => x.level === 'cfa1' && x.is_free && !x.exam)), pick = [...q.filter(x => !x.generated).slice(0, 7), ...q.filter(x => x.generated).slice(0, 3)]; startPractice(shuffle(pick), 'tutor', 'Mini-quiz'); },
  drill(v) { const [lv, t] = v.split('/'); needLogin(() => { ui.level = lv; startPractice(drillSet(lv, t, 15), 'tutor', topicOf(lv, t).name); }); },
  mode(v) { ui.pf.mode = v; render(); }, mix(v) { LS.set('pm2_mix', +v); if ($('#dlg').open) startDlg(); else render(); },
  startP() { const f = ui.pf; startPractice(shuffle(pool().filter(canUse)).slice(0, f.n), f.mode, f.topic === 'all' ? L('Luyện tổng hợp', 'Mixed practice') : topicOf(ui.level, f.topic).name); },
  pAns(v) { const i = P.items[P.idx]; if (P.mode === 'tutor' && i.c !== null) return; i.c = +v; LS.set(KEY.prac, P); render(); },
  qdT() { ui.qd = !ui.qd; render(); },
  pGo(v) { ui.qd = false; P.idx = Math.max(0, Math.min(P.items.length - 1, +v)); LS.set(KEY.prac, P); render(); },
  pMove(v) { P.idx = Math.max(0, Math.min(P.items.length - 1, P.idx + +v)); LS.set(KEY.prac, P); render(); scrollTo(0, 0); },
  pEnd() { const n = P.items.filter(i => i.c === null).length; if (n && P.mode === 'quiz') ask(L('Nộp bài?', 'Submit quiz?'), L(`Còn ${n} câu chưa làm, sẽ tính là sai.`, `${n} unanswered questions will count as wrong.`), L('Nộp bài', 'Submit'), endPractice); else endPractice(); },
  quitP() { ask(L('Thoát phiên luyện tập?', 'Exit practice?'), L('Bạn có thể nộp phần đã làm để lưu điểm, hoặc quay lại làm tiếp.', 'Finish now to save your answers, or go back and continue.'), L('Nộp phần đã làm', 'Finish now'), endPractice); },
  bm(v) { const l = db.bookmarks[ownerId()] ||= []; const i = l.indexOf(v); if (i < 0) l.push(v); else l.splice(i, 1); save(); render(); },
  rf(v) { ui.rf = v; ui.ri = 0; render(); }, ri(v) { ui.ri = +v; render(); },
  mock(k) {
    needLogin(() => { const m = mockDef(k); if (!m) return go('mocks'); if (!mockOpen(m)) return upgrade(m.e ? paperPlan(m.e) : CONFIG.levels[m.level].plan, L('Đề này nằm trong gói trả phí.', 'This paper is part of a paid plan.')); if (!paperReady(m)) return ask(L('Chưa mở được đề này', 'This paper is not open yet'), L('Máy này chưa có khóa mở đề. Hãy nhập lại mã kích hoạt PassM Edu đã gửi.', 'This device does not have the paper key. Enter your activation code again.'), L('Nhập mã', 'Enter code'), () => go('activate'));
      if (X.saved()) return ask(L('Bỏ bài đang dở?', 'Discard unfinished exam?'), L('Bạn đang có một bài thi chưa nộp. Bắt đầu đề mới sẽ xóa bài đó.', 'You have an unsubmitted exam. Starting a new one deletes it.'), L('Xóa và bắt đầu đề mới', 'Delete and start new'), () => startDlg(k), true); startDlg(k); });
  },
  tour(v) { ui.tour = +v; render(); }, msrc(v) { ui.msrc = v; render(); }, newsOff() { ui.newsOff = true; render(); }, stInst(v) { ui.st.inst = !!+v; startDlg(); }, stMode(v) { ui.st.strict = !!+v; if (+v) { ui.st.inst = false; ui.st.min = mockDef(ui.st.k).ses[0][1]; } startDlg(); }, stMin(v) { ui.st.min = +v; startDlg(); },
  xFz(v) { X.s.fz = Math.max(-1, Math.min(4, (X.s.fz || 0) + +v)); X.save(); X.q(); }, xHelp() { X.drawer = X.pad = false; X.side(); X.state(); X.coach(0); }, xSrc() { showPage(X.s.src, byId.get(X.items()[X.s.idx].id).page); },
  xNext: () => (X.s.strict && X.s.phase === 'break' ? X.brief() : X.begin(1)), xAns: v => X.answer(+v), xK: v => X.toggle(+v), xTot() { X.s.tot = !X.s.tot; X.save(); X.clock(); }, xIntro() { const s = X.s; if (s.st === 0) { s.st = 1; X.save(); return X.shell(); } s.phase = 'run'; X.last = Date.now(); X.co = LS.get('pm2_coach') ? -1 : 0; X.save(); X.shell(); }, coNext: () => X.coach(X.co + 1), coEnd() { X.coach(1e3); }, xMove: v => X.move(X.s.idx + +v), xGo: v => X.move(+v), xFlag: () => X.flag(),
  xHl() { if (X.addHl()) return; X.hl = !X.hl; X.state(); }, xUn(v) { const it = X.items()[X.s.idx]; it.h.splice(+v, 1); X.save(); X.q(); },
  xPad() { X.pad = !X.pad; X.side(); X.state(); }, xNav() { X.drawer = !X.drawer; X.side(); X.state(); }, xFil(v) { X.filter = v; X.side(); }, xHide() { X.s.hide = !X.s.hide; X.clock(); X.save(); },
  xEnd() { const s = X.s, n = X.items().filter(i => i.c === null).length, f = X.items().filter(i => i.f).length, two = s.si < s.ses.length - 1; onYes = () => X.endSession(false);
    modal(`${mhead(two ? L('Kết thúc phiên 1?', 'End Session 1?') : L('Nộp bài thi?', 'Submit exam?'))}<p>${L(`Chưa làm: ${n} câu. Đang cắm cờ: ${f} câu.`, `Unanswered: ${n}. Flagged: ${f}.`)}</p><p class="mut mt1">${two ? L('Bạn sẽ không quay lại được phiên 1.', 'You cannot return to Session 1.') : L('Sau khi nộp, bạn không sửa được đáp án.', 'Answers cannot be changed after submission.')}</p><label class="row mt2" style="align-items:flex-start"><input type="checkbox" data-c="xYes" style="width:20px;height:20px;flex:none;margin-top:3px"><span>${two ? L('Có, tôi muốn kết thúc phiên này.', 'Yes, I would like to finish this section.') : L('Có, tôi muốn nộp bài.', 'Yes, I would like to finish this test.')}</span></label><div class="row wrapx mt3" style="justify-content:flex-end"><button class="btn" data-a="xLeave">${L('Lưu và thoát', 'Save and exit')}</button><button class="btn" data-a="close">${L('Làm tiếp', 'Keep working')}</button><button class="btn pri" data-a="yes" id="xy" disabled>${two ? L('Kết thúc', 'End session') : L('Nộp bài', 'Submit')}</button></div>`, 480); },
  xLeave() { X.s?.phase === 'intro' ? LS.del(X.key()) : X.save(); X.s = null; X.run = false; closeModal(); go(me ? 'mocks' : ''); },
  xDrop() { const d = () => { LS.del(X.key()); X.s = null; X.run = false; go('mocks'); }; ask(L('Bỏ bài thi này?', 'Discard this exam?'), L('Mọi đáp án của bài đang dở sẽ bị xóa.', 'All answers in the unfinished exam will be deleted.'), L('Bỏ bài', 'Discard'), d, true); },
  qEdit: v => qForm(v), more() { ui.an += 40; $('#aql').innerHTML = aqList(); icons(); }, imp() { if (isAdmin()) importForm(); },
  qDel(v) { if (!isAdmin()) return; ask(L('Xóa câu hỏi?', 'Delete question?'), esc(byId.get(v)?.stem.slice(0, 140)), L('Xóa', 'Delete'), () => { if (!isAdmin()) return; db.deleted.push(v); save(); buildBank(); render(); toast(L('Đã xóa.', 'Deleted.')); }, true); },
  exp() { if (isAdmin()) download('passm-questions.json', JSON.stringify(bank, null, 2), 'application/json'); }, tpl: v => download('passm-template.' + v, (v === 'csv' ? '\uFEFF' : '') + TPL[v], v === 'csv' ? 'text/csv' : 'application/json'),
  revoke(v) { if (!isAdmin()) return; const u = db.users.find(x => x.id === v); ask(L('Thu hồi gói?', 'Revoke plan?'), L(`${esc(u.name)} sẽ về gói Free ngay.`, `${esc(u.name)} returns to Free immediately.`), L('Thu hồi', 'Revoke'), () => { if (!isAdmin()) return; u.subs = []; syncPlan(u); save(); render(); }, true); },
  role(v) { if (!isAdmin()) return; const u = db.users.find(x => x.id === v), up = u.role !== 'admin'; ask(up ? L('Gán quyền Admin?', 'Make admin?') : L('Bỏ quyền Admin?', 'Remove admin?'), esc(u.email), L('Xác nhận', 'Confirm'), () => { if (!isAdmin()) return; u.role = up ? 'admin' : 'student'; save(); render(); }); }
};
const err = (f, m) => { $('.err', f).textContent = m; };
const S = {
  async login(d, f) { if (FILE_LIVE && DEMO_IDS.some(id => db.users.find(x => x.id === id)?.email === d.email.trim().toLowerCase())) return err(f, L('T\u00e0i kho\u1ea3n m\u1eabu \u0111\u00e3 \u0111\u00f3ng.', 'Sample accounts are closed.')); const u = db.users.find(x => x.email === d.email.trim().toLowerCase()); if (!u || u.hash !== await hash(d.pw, u.salt)) return err(f, L('Email hoặc mật khẩu chưa đúng.', 'Incorrect email or password.')); signIn(u); },
  async register(d, f) {
    const email = d.email.trim().toLowerCase(), name = d.name.trim();
    if (!name) return err(f, L('Hãy nhập họ tên.', 'Enter your name.')); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(f, L('Email chưa đúng định dạng.', 'Enter a valid email.')); if (d.pw.length < 8) return err(f, L('Mật khẩu cần ít nhất 8 ký tự.', 'Use at least 8 characters.')); if (db.users.some(u => u.email === email)) return err(f, L('Email này đã có tài khoản.', 'This email is already registered.'));
    const id = uid('u'), u = { id, name, email, salt: id, hash: await hash(d.pw, id), role: 'student', plan: 'free', planUntil: null };
    db.users.push(u); for (const a of db.attempts) if (a.userId === 'guest') a.userId = id; if (db.bookmarks.guest) { db.bookmarks[id] = db.bookmarks.guest; delete db.bookmarks.guest; } save(); signIn(u);
  },
  start(d, f) { const s = ui.st, m = s.min === 0 ? 0 : +d.min; if (m !== 0 && !(m >= 1 && m <= 600)) return err(f, L('Nhập từ 1 đến 600 phút.', 'Enter 1 to 600 minutes.')); closeModal(); LS.del(X.key()); if (s.strict && d.fs) document.documentElement.requestFullscreen?.().catch(() => {}); X.create(s.k, { inst: s.inst && !s.strict, min: m, strict: s.strict }); },
  q(d, f) { if (!isAdmin()) return; const old = byId.get(f.dataset.v) || {}, r = clean({ ...old, ...d, id: f.dataset.v, generated: false, is_free: !!d.is_free, answer: +d.answer, explanation_vi: d.ex_vi, explanation_en: d.ex_en, options: [0, 1, 2, 3].map(i => ({ text: d['o' + i], why: { vi: d['v' + i], en: d['e' + i] } })) }); if (r.e) return err(f, L('Chưa lưu được: ', 'Not saved: ') + r.e + '.'); for (const k of ['exam', 'page', 'file', 'owner', 'shared']) if (old[k] !== undefined) r.q[k] = old[k]; db.custom[r.q.id] = r.q; save(); buildBank(); closeModal(); render(); toast(L('Đã lưu câu hỏi.', 'Question saved.')); },
  imp(d, f) { const r = importText(d.t); if (r.e) return err(f, r.e); closeModal(); render(); toast(L(`Đã nhập ${r.n} câu.`, `${r.n} questions imported.`)); },
  grant(d, f) { if (!isAdmin()) return; const u = db.users.find(x => x.id === f.dataset.v); setPlan(u, d.plan, +d.m); save(); render(); toast(L(`${u.name} có ${CONFIG.plans[u.plan].name} đến ${day(u.planUntil)}.`, `${u.name} has ${CONFIG.plans[u.plan].name} until ${day(u.planUntil)}.`)); }
};
const C = {
  xYes(e) { $('#xy').disabled = !e.checked; },
  pf(e) { ui.pf[e.dataset.v] = e.dataset.v === 'n' ? +e.value : e.value; const id = e.id; render(); $('#' + id)?.focus(); }, al(e) { ui.al = e.value; ui.an = 40; $('#aql').innerHTML = aqList(); icons(); },
  rt(e) { ui.rt = e.value; ui.ri = 0; render(); }, qLevel(e) { e.form.elements.topic.innerHTML = opt(topics(e.value).map(t => [t.id, t.name])); }, impFile(e) { e.files[0]?.text().then(t => { $('#i-t').value = t; }); }
};
const I = { stMin(e) { ui.st.min = +e.value || 1; }, aq(e) { ui.aq = e.value; ui.an = 40; $('#aql').innerHTML = aqList(); icons(); }, xNote(e) { X.s.note = e.value; X.save(); }, prev(e) { const f = e.form.elements; $('#prev').innerHTML = tex(f.stem.value) + (f.formula.value ? math(f.formula.value, true) : ''); } };
// Nút nào mở một việc cần chờ thì hiện vòng quay cho tới khi xong; việc xong ngay thì không nháy
function busy(btn, job) {
  if (!btn || typeof job?.then !== 'function') return;
  const t = setTimeout(() => btn.setAttribute('aria-busy', 'true'), 150), end = () => { clearTimeout(t); btn.removeAttribute('aria-busy'); };
  job.then(end, end);
}
addEventListener('click', e => { const t = e.target.closest?.('[data-a]'); if (t && !t.disabled && t.getAttribute('aria-busy') !== 'true') busy(t, A[t.dataset.a]?.(t.dataset.v, t)); });
addEventListener('change', e => { const t = e.target.closest('[data-c]'); if (t) C[t.dataset.c](t); });
addEventListener('input', e => { const t = e.target.closest('[data-i]'); if (t) I[t.dataset.i](t); });
addEventListener('submit', e => { const f = e.target.closest('[data-s]'); if (!f) return; e.preventDefault(); if (f.querySelector('[aria-busy=true]')) return; busy(e.submitter, S[f.dataset.s](Object.fromEntries(new FormData(f)), f, e.submitter?.value)); });
addEventListener('contextmenu', e => { const o = e.target.closest?.('.xo'); if (o) { e.preventDefault(); X.toggle(+o.dataset.v); } });
addEventListener('mousedown', e => { if (e.target.closest?.('[data-a=xHl]')) e.preventDefault(); }); // giữ vùng chữ đang chọn
addEventListener('pointerup', () => { if (X.s && X.hl && X.s.phase === 'run') setTimeout(() => X.addHl(), 0); });
addEventListener('pointerdown', e => { // kéo giấy nháp
  if (!e.target.closest?.('#padh') || e.target.closest('button')) return;
  const p = $('#pad'), r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  const mv = m => { X.padPos = [Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)), Math.max(0, Math.min(innerHeight - 60, m.clientY - dy))]; Object.assign(p.style, { left: X.padPos[0] + 'px', top: X.padPos[1] + 'px', right: 'auto' }); };
  addEventListener('pointermove', mv); addEventListener('pointerup', () => removeEventListener('pointermove', mv), { once: true });
});
addEventListener('keydown', e => {
  if (!X.s || !X.run || X.s.phase !== 'run' || $('#dlg').open || X.co >= 0 || e.ctrlKey || e.metaKey || e.altKey || /TEXTAREA|INPUT/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (/^[a-f]$/.test(k) && !(k === 'f' && byId.get(X.items()[X.s.idx].id).options.length < 6)) { const it = X.items()[X.s.idx], n = ordOf(byId.get(it.id), it.o)[k.charCodeAt(0) - 97]; if (n !== undefined) X.answer(n); } else if (k === 'arrowright') X.move(X.s.idx + 1); else if (k === 'arrowleft') X.move(X.s.idx - 1); else if (k === 'f') X.flag(); else return;
  e.preventDefault();
});
$('#dlg').addEventListener('cancel', e => { if (X.s && !X.run) e.preventDefault(); }); // hộp hỏi tiếp tục cần một lựa chọn rõ ràng
$('#dlg').addEventListener('close', () => { if (!me) afterLogin = null; });
addEventListener('hashchange', () => { if (parts()[0] !== 'exam' && X.s) { X.save(); X.s = null; X.run = false; } render(); toTop(); });

async function boot() {
  try {
    const r = await fetch('questions.json'); if (!r.ok) throw Error('HTTP ' + r.status);
    DATA = await r.json(); for (const k in DATA.topics) DATA.topics[k].push({ id: 'other', name: 'Chưa phân loại', weight: [0, 0], notes: { vi: [], en: [] }, formulas: [] }); patchTopics(); await loadSite(); await initDB(); await Promise.all([loadPapers(), loadShelves(), loadDocs()]); render(); toTop(); if (new URLSearchParams(location.search).get('thu')) { history.replaceState(null, '', location.pathname + location.hash); A.demoRoom(); }
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = '<p style="padding:60px 20px;text-align:center">Không tải được dữ liệu câu hỏi. Hãy kiểm tra mạng rồi tải lại trang. Nếu bạn mở file trực tiếp từ máy, hãy dùng địa chỉ web thay vì mở file.</p>';
  }
}

const COACH = () => [
  ['.ct', L('Đồng hồ', 'Clock'), L('Thời gian còn lại của phiên. Đề hai phiên thì bấm vào đây để xem tổng thời gian. Đồng hồ đang tạm dừng trong lúc hướng dẫn.', 'Time left in this section. In a two-session exam, click to see total time. The clock is paused during this tour.')],
  ['#xr', L('Cột số câu', 'Question numbers'), L('Bấm số để nhảy đến câu đó. Màu đậm là đã làm, lá cờ là câu đang đánh dấu.', 'Click a number to jump. Shaded means answered, a flag marks questions to review.')],
  ['#xq .xo', L('Chọn đáp án', 'Choose an answer'), L('Bấm vào ô để chọn, bấm lần nữa để bỏ chọn. Bấm chuột phải để gạch bỏ phương án sai.', 'Click a box to select, click again to clear. Right-click to strike out an option.')],
  ['#xq .xk', L('Gạch bỏ', 'Strike out'), L('Loại phương án bạn thấy sai. Bấm chuột phải vào phương án cũng có tác dụng như vậy.', 'Rule out an option. Right-clicking the option does the same.')],
  ['[data-a=xHl]', 'Highlight', L('Chọn chữ trong câu hỏi rồi bấm nút này để tô vàng. Bấm vào chỗ đã tô để xóa.', 'Select question text, then press this. Click a highlight to remove it.')],
  ['[data-a=xFlag]', L('Cắm cờ', 'Flag'), L('Đánh dấu câu muốn xem lại. Phím F cũng được.', 'Mark a question to revisit. The F key works too.')],
  ['[data-a=xNav]', L('Màn hình rà soát', 'Review screen'), L('Lọc câu chưa làm, đã làm hoặc đang cắm cờ trước khi nộp.', 'Filter unattempted, attempted or flagged questions before finishing.')],
  ['.xb.end', L('Kết thúc', 'Finish'), L('Nộp bài khi đã rà soát xong. Sau khi nộp không sửa được đáp án.', 'Finish when you have reviewed everything. Answers cannot be changed afterwards.')]
];
