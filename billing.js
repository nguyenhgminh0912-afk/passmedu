'use strict';
/* ================= GÓI PHÍ, ĐƠN HÀNG, MÃ KÍCH HOẠT =================
   Trang tĩnh không có máy chủ nên quy trình là:
   1. Học viên tạo đơn, chuyển khoản theo VietQR với nội dung là mã đơn.
   2. Quản trị viên thấy tiền vào, ký một mã kích hoạt bằng khóa riêng (không bao giờ nằm trên web).
   3. Trang web kiểm tra chữ ký bằng khóa công khai trong site-config.json rồi mở gói. */

/* ---------- 1. Danh mục gói ---------- */
const FULL = ['bank', 'mock', 'study'];
CONFIG.plans = {
  y27_cfa: { name: 'Đề 2027', sets: ['2027'], levels: ['cfa1'], scope: ['y2027'], price: { 12: 199000 } },
  old_cfa: { name: 'Đề 2023–2025', sets: ['2025', '2024', '2023'], levels: ['cfa1'], scope: ['y2025', 'y2024', 'y2023'], price: { 12: 199000 } },
  y26_cfa: { name: 'Đề 2026', sets: ['2026'], levels: ['cfa1'], scope: ['y2026'], price: { 12: 249000 } },
  pro_cfa_l1: { name: 'Trọn bộ CFA Level I', levels: ['cfa1'], scope: [...FULL, 'years'], price: { 12: 299000 } },
  mock_cfa: { name: 'Đề PassM', single: true, levels: ['cfa1'], scope: ['mock'], price: { 12: 149000 } },
  bank_cfa: { name: 'Practice Pack', single: true, levels: ['cfa1'], scope: ['bank'], price: { 12: 199000 } },
  pro_acca: { name: 'Pro ACCA AA', single: true, hide: true, levels: ['aa'], scope: [...FULL, 'years'], price: { 12: 149000 } },
  all_access: { name: 'CFA + ACCA', single: true, hide: true, levels: ['cfa1', 'aa'], scope: [...FULL, 'years'], price: { 12: 399000 } },
  sprint_cfa: { name: 'CFA Sprint', hide: true, levels: ['cfa1'], scope: [...FULL, 'years'], price: { 1: 300000 } }
};
// Giá của các thời hạn đã ngừng bán, chỉ để cấp mã cho đơn tạo trước ngày đổi bảng giá
const OLD_PRICES = { pro_cfa_l1: { 3: 199000, 6: 349000 }, pro_acca: { 3: 199000, 6: 349000 }, all_access: { 3: 899000, 6: 1490000 }, mock_cfa: { 6: 149000 }, bank_cfa: { 6: 199999 } };
const planIds = () => Object.keys(CONFIG.plans).filter(k => !CONFIG.plans[k].hide);
// Gói theo năm chỉ bán được khi website đã có đề của năm đó
const canSell = id => { const p = CONFIG.plans[id]; return !!p && !p.hide && (!p.sets || paperCount('cfa1', p.sets) > 0); };
const termOf = (plan, m) => { const p = CONFIG.plans[plan].price; return p[m] ? +m : +Object.keys(p)[0]; };
const priceOf = (plan, m) => CONFIG.plans[plan].price[termOf(plan, m)];
const termText = m => (m === 1 ? L('30 ngày', '30 days') : `${m} ${L('tháng', 'months')}`);
const finalPrice = (plan, m, off) => Math.round(priceOf(plan, m) * (100 - (off || 0)) / 100000) * 1000;

/* ---------- 2. Cấu hình trang ---------- */
const EMPTY_SITE = { bank: { bin: '', account: '', holder: '' }, contact: { email: '', zalo: '', facebook: '' }, coupons: {}, prices: {}, refundDays: 0, publicKey: null, rev: 0 };
let SITE = EMPTY_SITE, FILE_LIVE = false, KEYPAIR = null;
const isLive = s => !!(s.bank.bin && s.bank.account && s.bank.holder && s.publicKey && (s.contact.email || s.contact.zalo || s.contact.facebook));
const live = () => isLive(SITE);
const BANKS = [['970436', 'Vietcombank'], ['970407', 'Techcombank'], ['970422', 'MB Bank'], ['970416', 'ACB'], ['970418', 'BIDV'], ['970415', 'VietinBank'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970441', 'VIB'], ['970405', 'Agribank'], ['970437', 'HDBank'], ['970443', 'SHB'], ['970448', 'OCB'], ['970426', 'MSB']];
function useSite(s) {
  SITE = { ...EMPTY_SITE, ...s, bank: { ...EMPTY_SITE.bank, ...s?.bank }, contact: { ...EMPTY_SITE.contact, ...s?.contact } };
  CONFIG.coupons = SITE.coupons || {};
  for (const [k, p] of Object.entries(SITE.prices || {})) if (CONFIG.plans[k]) for (const m in p) if (CONFIG.plans[k].price[m] && +p[m] > 0) CONFIG.plans[k].price[m] = +p[m];
}
async function loadSite() {
  let f = {};
  try { const r = await fetch('site-config.json', { cache: 'no-cache' }); if (r.ok) f = await r.json(); } catch (e) { console.warn('site-config.json', e); }
  useSite(f); FILE_LIVE = live();
  const draft = LS.get('pm2_site_draft'); if (draft && (draft.rev || 0) < SITE.rev) LS.del('pm2_site_draft'); else if (draft) useSite(draft); // bản nháp chỉ quản trị viên trên máy này thấy
}
// Khi đã bán thật: tài khoản mẫu có mật khẩu công khai không còn dùng được, quản trị viên vào bằng file khóa
const DEMO_IDS = ['u-free', 'u-pro', 'u-admin'];
function lockDemo() {
  if (!FILE_LIVE) return;
  for (const u of db.users) if (u.role === 'admin' && u.id !== 'u-admin') u.role = 'student';
  if (me && DEMO_IDS.includes(me.id)) { me = null; LS.del(KEY.user); }
}

/* ---------- 3. Quyền theo gói (một người có thể có nhiều gói) ---------- */
const subsOf = u => (u ? (u.subs ||= u.plan && u.plan !== 'free' && u.planUntil ? [{ id: 'old', plan: u.plan, until: u.planUntil }] : []) : []);
const activeSubs = u => subsOf(u).filter(s => s.until > Date.now() && CONFIG.plans[s.plan]);
function hasScope(u, level, scope) { return activeSubs(u).some(s => { const p = CONFIG.plans[s.plan]; return p.levels.includes(level) && scopeIn(p, scope); }); }
function syncPlan(u) { // giữ hai trường cũ để những chỗ hiển thị khác vẫn đúng
  if (!u) return; const rank = s => CONFIG.plans[s.plan].levels.length * 10 + CONFIG.plans[s.plan].scope.length;
  const s = activeSubs(u).sort((a, b) => rank(b) - rank(a) || b.until - a.until)[0]; u.plan = s ? s.plan : 'free'; u.planUntil = s ? s.until : null;
}
function addSub(u, plan, months, id, from = Date.now()) {
  const l = subsOf(u); if (l.some(s => s.id === id)) return l.find(s => s.id === id);
  const start = Math.max(from, ...l.filter(s => s.plan === plan).map(s => s.until)), until = months === 1 ? start + 30 * 864e5 : addMonths(start, months), s = { id, plan, until };
  l.push(s); syncPlan(u); return s;
}

/* ---------- 4. Chữ ký số ---------- */
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pubKey = jwk => crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, ALG, true, ['verify']);
async function signCode(data) { const body = new TextEncoder().encode(JSON.stringify(data)); return b64(body) + '.' + b64(await crypto.subtle.sign(SIG, KEYPAIR, body)); }
async function readCode(text) {
  const t = String(text || '').trim().replace(/^.*#\/activate\//s, '').replace(/\s+/g, ''), [a, b] = t.split('.');
  if (!a || !b || !SITE.publicKey) return null;
  try { const body = unb64(a); return await crypto.subtle.verify(SIG, await pubKey(SITE.publicKey), unb64(b), body) ? JSON.parse(new TextDecoder().decode(body)) : null; } catch (e) { return null; }
}
async function redeem(text) { // trả về câu báo lỗi, hoặc '' khi đã mở gói
  const d = await readCode(text);
  if (!d || !CONFIG.plans[d.p]) return L('Mã không đúng hoặc bị thiếu ký tự. Hãy sao chép lại toàn bộ mã.', 'The code is invalid or incomplete. Copy the whole code again.');
  if (d.e !== me.email) return L('Mã này cấp cho một email khác. Hãy đăng nhập đúng email đã đặt mua.', 'This code belongs to another email. Sign in with the email used for the order.');
  const s = addSub(me, d.p, d.m, d.o, d.t); if (d.k) s.k = d.k; const o = db.orders.find(x => x.id === d.o && x.userId === me.id);
  if (o) { o.status = 'paid'; o.paidAt = d.t; } else db.orders.push({ id: d.o, userId: me.id, plan: d.p, months: d.m, amount: d.a, method: 'VietQR', status: 'paid', ts: d.t, paidAt: d.t });
  save(); await openPapers();
  if (s.until < Date.now()) return L('Gói của mã này đã hết hạn.', 'The plan for this code has expired.');
  toast(L(`Đã mở ${CONFIG.plans[d.p].name} đến ${day(s.until)}.`, `${CONFIG.plans[d.p].name} is active until ${day(s.until)}.`)); return '';
}

/* ---------- 5. Bảng giá ---------- */
const nQ = (level, free) => bank.filter(q => q.level === level && !q.exam && q.topic !== 'other' && (!free || q.is_free)).length;
function planFeatures(id) {
  const c = nQ('cfa1'), a = nQ('aa');
  return {
    free: [L(`${nQ('cfa1', true)} câu CFA miễn phí`, `${nQ('cfa1', true)} CFA questions free`), L('Một Mini-Mock 20 câu', 'One 20-question Mini-Mock'), L('Lịch sử và biểu đồ theo môn', 'History and Topic chart')],
    old_cfa: [L('Đề của ba năm 2023, 2024 và 2025', 'Papers from 2023, 2024 and 2025'), L('Lời giải từng câu, chấm điểm ngay', 'Full solutions and instant scoring'), L('Luyện lại câu trong đề theo từng môn', 'Practise the same questions by Topic')],
    y27_cfa: [L('Bộ đề riêng của năm 2027', 'The 2027 set'), L('Lời giải từng phương án, biết vì sao sai', 'A rationale for every option'), L('Luyện lại câu trong đề theo từng môn', 'Practise the same questions by Topic')],
    y26_cfa: [L('Bộ đề riêng của năm 2026', 'The 2026 set'), L('Biết ngay môn nào đang kéo điểm xuống', 'See which Topics cost you marks'), L('Kế hoạch 7 ngày dựng từ bài thi của bạn', 'A 7-day plan built from your results')],
    pro_cfa_l1: [L('Mở tất cả đề theo năm. Đề mới đăng tự vào gói', 'Every yearly set, with new papers added automatically'), L('Full Mock 180 câu và Half-Mock của PassM', 'PassM 180-question Full Mock and Half-Mock'), L(`Toàn bộ ${c} câu luyện theo môn, có lời giải`, `All ${c} practice questions with solutions`), L('Công thức, flashcard và tài liệu Pro', 'Formulas, flashcards and Pro materials')],
    mock_cfa: [L('Full Mock và Half-Mock, thi lại không giới hạn', 'Full Mock and Half-Mock, unlimited retakes'), L('Lời giải từng câu và phân tích điểm yếu', 'Full solutions and weak-area analysis')],
    bank_cfa: [L(`Toàn bộ ${c} câu, chia theo 10 môn`, `All ${c} questions across 10 Topics`), L('Lời giải từng câu và sổ lỗi sai', 'Full solutions and a mistake log')],
    pro_acca: [L(`${a} câu AA (F8), đang bổ sung thêm`, `${a} AA (F8) questions, with more on the way`), L('Đề Section A có tình huống', 'Section A mock with a case')],
    all_access: [L('Trọn bộ CFA Level I và Pro ACCA AA', 'Full CFA Level I plus Pro ACCA AA'), L('Học cả hai trong một tài khoản', 'Both in one account')]
  }[id];
}
function planCard(id) {
  const p = CONFIG.plans[id], m = termOf(id, ui.months), v = priceOf(id, m), top = id === 'pro_cfa_l1', own = activeSubs(me).find(s => s.plan === id), ok = canSell(id), n = p.sets ? paperCount('cfa1', p.sets) : 0;
  // Chỉ so với tổng giá lẻ của những phần đang bán thật
  const parts = top ? ['y27_cfa', 'old_cfa', 'y26_cfa', 'mock_cfa', 'bank_cfa'] : id === 'all_access' ? ['pro_cfa_l1', 'pro_acca'] : [], sum = parts.filter(canSell).reduce((s, k) => s + priceOf(k, 12), 0), save_ = sum - v;
  return `<div class="card plan ${top ? 'top-plan' : ''}"><div class="row wrapx btw"><h3>${p.name}</h3>${own ? `<span class="tag ok">${L('Đang dùng', 'Active')}</span>` : top ? `<span class="tag blue">${L('Đầy đủ nhất', 'Most complete')}</span>` : !ok ? `<span class="tag warn">${L('Sắp mở bán', 'Coming soon')}</span>` : ''}</div>
    <p class="num price">${vnd(v)}</p><p class="mut sm">${m === 1 ? L('dùng trong 30 ngày', 'for 30 days') : L(`dùng ${m} tháng, khoảng ${vnd(Math.round(v / m / 1000) * 1000)} mỗi tháng`, `for ${m} months, about ${vnd(Math.round(v / m / 1000) * 1000)} a month`)}</p>
    ${save_ > 0 ? `<p class="sm b mt1" style="color:var(--okink)">${L(`Mua lẻ từng phần hết ${vnd(sum)}, tiết kiệm ${vnd(save_)}`, `${vnd(sum)} bought separately, save ${vnd(save_)}`)}</p>` : ''}
    <ul class="mt2 sm">${p.sets && ok ? `<li>${ico('check')}<b>${(l => L(`Đang có ${l.length} đề, ${l.reduce((s, v) => s + v.have.length, 0)} phiên`, `${l.length} papers, ${l.reduce((s, v) => s + v.have.length, 0)} sessions`))(p.sets.flatMap(y => papersOf(PUB.exams.filter(e => e.level === 'cfa1' && !e.free && e.set === y))))}</b></li>` : ''}${planFeatures(id).map(x => `<li>${ico('check')}<span>${x}</span></li>`).join('')}</ul>
    ${ok ? `<button class="btn full ${top ? 'pri' : ''}" data-a="buy" data-v="${id}">${own ? L('Gia hạn', 'Extend') : L('Mua', 'Buy') + ' ' + p.name}</button>` : `<a class="btn full" href="https://www.facebook.com/passmedu/" target="_blank" rel="noopener">${L('Nhận tin khi mở bán', 'Get notified')}</a>`}</div>`;
}
function priceCards() {
  const ids = planIds().sort((a, b) => canSell(b) - canSell(a) || (CONFIG.plans[b].sets?.[0] || '') .localeCompare(CONFIG.plans[a].sets?.[0] || '')); // gói mua được đứng trước, năm mới đứng trước
  return `<div class="plans mt3">${ids.filter(k => !CONFIG.plans[k].single).map(planCard).join('')}</div>
  <h3 class="mt4" style="font-size:1.1rem">${L('Chỉ cần một phần', 'Only need one part')}</h3><div class="plans mt2">${ids.filter(k => CONFIG.plans[k].single).map(planCard).join('')}</div>
  <div class="note mt3 row wrapx btw"><span>${L('Chưa muốn mua?', 'Not ready to buy?')} ${planFeatures('free').slice(0, 2).join('. ')}.</span><button class="btn s" data-a="buy" data-v="free">${L('Học miễn phí', 'Start free')}</button></div>`;
}
function compareTable() {
  const ids = ['free', ...planIds()], sc = (id, x) => id !== 'free' && CONFIG.plans[id].scope.includes(x), y = `<span class="yes">${ico('check')}<span class="sr">${L('Có', 'Yes')}</span></span>`, n = `<span class="mut">–<span class="sr">${L('Không', 'No')}</span></span>`;
  const rows = [
    [L('Ngân hàng câu hỏi', 'Question bank'), id => (id === 'free' ? L('Câu miễn phí', 'Free ones') : sc(id, 'bank') ? L('Toàn bộ', 'All') : L('Câu miễn phí', 'Free ones'))],
    [L('Đề theo năm', 'Yearly papers'), id => (id === 'free' ? n : sc(id, 'years') ? L('Tất cả', 'All') : CONFIG.plans[id].sets ? (CONFIG.plans[id].sets.length > 1 ? '2023–2025' : CONFIG.plans[id].sets[0]) : n)],
    [L('Đề PassM', 'PassM papers'), id => (sc(id, 'mock') ? L('Tất cả', 'All') : 'Mini-Mock')],
    [L('Lời giải từng phương án', 'Rationale for every option'), id => (id === 'free' ? n : y)],
    [L('Phân tích điểm yếu chi tiết', 'Detailed weak areas'), id => (id === 'free' ? n : y)],
    [L('Công thức, flashcard, tài liệu Pro', 'Formulas, flashcards, Pro materials'), id => (sc(id, 'study') ? y : n)]
  ];
  return `<div class="card scroll mt2"><table class="cmp"><thead><tr><th>${L('Quyền lợi', 'Benefit')}</th>${ids.map(id => `<th>${id === 'free' ? 'Free' : CONFIG.plans[id].name}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, f]) => `<tr><th scope="row">${t}</th>${ids.map(id => `<td>${f(id)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const payFaq = () => [
  [L('Khi nào có đề theo năm?', 'When are yearly papers available?'), L('Mỗi phần chỉ mở bán khi đã có đề, và số đề đang có ghi ngay trên gói. Nếu bạn mua Trọn bộ, đề đăng sau tự mở trong thời hạn gói, không tính thêm tiền.', 'Each set goes on sale only once it has papers, with the number shown on the plan. With the full pack, papers added later open automatically during your term at no extra cost.')],
  [L('Thanh toán thế nào?', 'How do I pay?'), live() ? L('Bạn tạo đơn, quét mã VietQR bằng app ngân hàng rồi gửi mã đơn cho PassM Edu. Khi thấy tiền vào, PassM Edu gửi lại mã kích hoạt để mở gói.', 'Create an order, scan the VietQR code in your banking app and send us the order code. Once the transfer arrives, we send an activation code that unlocks the plan.') : L('PassM Edu chưa mở bán. Hiện bạn có thể kích hoạt gói demo để xem trước, không mất tiền.', 'Sales are not open yet. You can activate a demo plan at no cost to look around.')],
  [L('Gói có tự gia hạn không?', 'Does it renew automatically?'), L('Không. Bạn trả một lần, hết hạn thì tài khoản về Free. Kết quả và ghi chú vẫn còn.', 'No. You pay once, and the account returns to Free at the end. Results and notes stay.')],
  [L('Gia hạn sớm có mất ngày còn lại không?', 'Do I lose days if I extend early?'), L('Không. Thời hạn mới được cộng nối tiếp vào ngày hết hạn của cùng gói.', 'No. The new term is added after the current end date of the same plan.')],
  [L('Dùng trên máy khác được không?', 'Can I use another device?'), L('Được. Tạo tài khoản bằng đúng email đã mua trên máy đó rồi nhập lại mã kích hoạt. Kết quả làm bài thì chưa đồng bộ giữa các máy.', 'Yes. Register with the same email on that device and enter the activation code again. Results do not sync between devices yet.')],
  ...(SITE.refundDays > 0 ? [[L('Có hoàn tiền không?', 'Are refunds available?'), L(`Có, trong ${SITE.refundDays} ngày kể từ khi thanh toán nếu bạn chưa dùng nội dung Pro. Hãy liên hệ PassM Edu kèm mã đơn.`, `Yes, within ${SITE.refundDays} days of payment if you have not used Pro content. Contact us with the order code.`)]] : [])
];
// Ba cấp CFA. Level II và III chưa có câu hỏi nên chỉ giới thiệu, không ghi giá và không có nút mua.
ui.pl = 1;
const PRICE_LEVELS = () => [
  { n: 1, name: 'CFA Level I', d: L('Trắc nghiệm ba phương án, 180 câu', '180 three-option questions') },
  { n: 2, name: 'CFA Level II', d: L('Item set: trả lời theo tình huống', 'Item sets based on vignettes'), plans: [
    [L('Trọn bộ CFA Level II', 'Full CFA Level II'), [L('Toàn bộ nội dung Level II trong một gói', 'All Level II content in one pack'), L('Đề mới đăng tự vào gói', 'New papers added automatically')], true],
    [L('Đề Level II', 'Level II papers'), [L('Đề hai phiên theo dạng item set', 'Two-session papers in item-set format'), L('Lời giải từng phương án', 'A rationale for every option')]],
    ['Practice Pack', [L('Luyện từng tình huống theo môn', 'Vignettes grouped by Topic'), L('Sổ lỗi sai và lịch ôn lại', 'Mistake log and review schedule')]]] },
  { n: 3, name: 'CFA Level III', d: L('Tự luận kết hợp item set', 'Constructed response and item sets'), plans: [
    [L('Trọn bộ CFA Level III', 'Full CFA Level III'), [L('Toàn bộ nội dung Level III trong một gói', 'All Level III content in one pack'), L('Đề mới đăng tự vào gói', 'New papers added automatically')], true],
    [L('Đề Level III', 'Level III papers'), [L('Đề hai phiên, có câu tự luận', 'Two-session papers with written answers'), L('Đáp án mẫu để tự chấm', 'Model answers for self-marking')]],
    ['Practice Pack', [L('Luyện câu tự luận và item set theo môn', 'Written answers and item sets by Topic'), L('Sổ lỗi sai và lịch ôn lại', 'Mistake log and review schedule')]]] }
];
function levelPrices(x) {
  return `<div class="note mt3">${L(`PassM Edu đang chuẩn bị nội dung ${x.name}. Gói sẽ mở bán khi có đề, lúc đó giá mới được công bố.`, `${x.name} content is in preparation. Plans go on sale, with prices, once papers are ready.`)}</div>
  <div class="plans three mt2">${x.plans.map(([n, f, top]) => `<div class="card plan ${top ? 'top-plan' : ''}"><div class="row wrapx btw"><h3>${n}</h3><span class="tag warn">${L('Sắp mở bán', 'Coming soon')}</span></div><p class="mut mt1">${L('Chưa công bố giá', 'Price to be announced')}</p><ul class="mt2 sm">${f.map(t => `<li>${ico('check')}<span>${t}</span></li>`).join('')}</ul><a class="btn full" href="https://www.facebook.com/passmedu/" target="_blank" rel="noopener">${L('Nhận tin khi mở bán', 'Get notified')}</a></div>`).join('')}</div>
  <div class="note mt3 row wrapx btw"><span>${L('Đang học Level I?', 'Studying Level I?')}</span><button class="btn s" data-a="priceLv" data-v="1">${L('Xem gói CFA Level I', 'See CFA Level I plans')}</button></div>`;
}
function pricing() {
  const all = PRICE_LEVELS(), x = all.find(v => v.n === ui.pl) || all[0], from = Math.min(...planIds().filter(canSell).map(k => priceOf(k, 12)));
  return `<div class="row wrapx btw"><div><h1>${L('Bảng giá', 'Pricing')}</h1><p class="mut mt1">${live() ? L('Mua một lần, luyện 12 tháng. Không tự gia hạn, không phí phát sinh.', 'Pay once, practise for 12 months. No auto-renewal, no extra fees.') : L('Chưa mở bán: giá để tham khảo, gói demo mở miễn phí.', 'Not on sale yet: prices are indicative and demo plans are free.')}</p></div>${monthPick()}</div>
  <div class="plv mt3" role="group" aria-label="${L('Chọn cấp độ', 'Choose a level')}">${all.map(v => `<button class="yc ${v === x ? 'on' : ''}" data-a="priceLv" data-v="${v.n}" aria-pressed="${v === x}"><span class="row btw wrapx" style="gap:4px 10px"><span class="yn">${v.name}</span><span class="tag ${v.plans ? 'warn' : 'ok'}">${v.plans ? L('Sắp mở bán', 'Coming soon') : L('Đang mở bán', 'On sale')}</span></span><span class="sm mut">${v.d}</span><span class="b num">${v.plans ? L('Chưa công bố giá', 'Price to be announced') : L(`Từ ${vnd(from)}`, `From ${vnd(from)}`)}</span></button>`).join('')}</div>
  ${x.plans ? levelPrices(x) : `${priceCards()}
  <h2 class="mt4">${L('So sánh quyền lợi', 'Compare plans')}</h2>${compareTable()}`}
  <div class="row wrapx mt3"><button class="btn" data-a="go" data-v="activate">${ico('key-round')}${L('Tôi đã có mã kích hoạt', 'I have an activation code')}</button></div>
  <h2 class="mt4" style="margin-bottom:12px">${L('Hỏi về thanh toán', 'Payment questions')}</h2>${payFaq().map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}`;
}
A.priceLv = v => { ui.pl = +v; render(); };
/* ---------- 6. Đặt mua ---------- */
ui.co = { code: '', off: 0, why: '' };
function upgrade(plan, why) {
  if (CONFIG.plans[plan] && !CONFIG.plans[plan].levels.every(l => LEVELS_ON.includes(l))) return toast(L('Phần này đang tạm ngừng bán.', 'This part is not on sale at the moment.'));
  if (!canSell(plan)) plan = 'pro_cfa_l1';
  if (isAdmin()) return toast(L('Tài khoản quản trị đã xem được mọi nội dung.', 'Admins already have full access.'));
  needLogin(() => { ui.co.why = why || ''; closeModal(); go('checkout/' + plan); });
}
const signFirst = () => `<h1>${L('Hãy đăng nhập trước', 'Please sign in first')}</h1><p class="mut mt1">${L('Đơn hàng và gói học gắn với email của bạn.', 'Orders and plans are tied to your email.')}</p><button class="btn pri mt2" data-a="loginHere">${L('Đăng nhập', 'Sign in')}</button>`;
function checkout(plan) {
  if (!canSell(plan) || !CONFIG.plans[plan].levels.every(l => LEVELS_ON.includes(l))) plan = 'pro_cfa_l1';
  if (!me) return signFirst();
  const p = CONFIG.plans[plan], m = termOf(plan, ui.months), base = priceOf(plan, m), total = finalPrice(plan, m, ui.co.off), terms = Object.keys(p.price).map(Number);
  return `<h1>${L('Đặt mua gói', 'Order a plan')}</h1>${ui.co.why ? `<p class="mut mt1">${ui.co.why}</p>` : ''}<div class="grid split mt3"><div class="stack">
    <fieldset class="card"><legend class="sr">${L('Gói', 'Plan')}</legend><h2>${L('Gói', 'Plan')}</h2>${planIds().filter(canSell).map(id => [id, CONFIG.plans[id]]).map(([id, x]) => `<button class="opt ${id === plan ? 'sel' : ''}" data-a="coPlan" data-v="${id}" aria-pressed="${id === plan}"><span class="grow"><b>${x.name}</b><span class="mut sm" style="display:block">${planFeatures(id)[0]}</span></span><span class="num b">${vnd(priceOf(id, ui.months))}</span></button>`).join('')}</fieldset>
    ${terms.length > 1 ? `<div class="card"><h2 style="margin-bottom:12px">${L('Thời hạn', 'Duration')}</h2><div class="row wrapx" style="gap:8px">${terms.map(t => `<button class="btn ${t === m ? 'on' : ''}" data-a="months" data-v="${t}" aria-pressed="${t === m}">${termText(t)}</button>`).join('')}</div></div>` : ''}</div>
    <div class="card"><h2>${L('Đơn của bạn', 'Your order')}</h2><dl class="sum mt2"><div><dt>${p.name}, ${termText(m)}</dt><dd class="num">${vnd(base)}</dd></div>${ui.co.off ? `<div><dt>${L('Giảm giá', 'Discount')} ${esc(ui.co.code)} (${ui.co.off}%)</dt><dd class="num">−${vnd(base - total)}</dd></div>` : ''}<div class="tot"><dt>${L('Tổng', 'Total')}</dt><dd class="num">${vnd(total)}</dd></div></dl>
    <form data-s="coupon" class="row mt2"><input class="fld" name="code" value="${esc(ui.co.code)}" placeholder="${L('Mã giảm giá', 'Discount code')}" aria-label="${L('Mã giảm giá', 'Discount code')}"><button class="btn">${L('Áp dụng', 'Apply')}</button></form>
    <p class="sm mut mt2">${L('Gói mở cho', 'Plan for')} <b>${esc(me.email)}</b></p>
    ${live() ? `<button class="btn pri full mt2" data-a="placeOrder" data-v="${plan}">${L('Tạo đơn và lấy mã QR', 'Create order and get QR')}</button><p class="sm mut mt1">${L('Khi tạo đơn, bạn đồng ý với', 'By ordering you accept the')} <a class="link" href="#/terms">${L('điều khoản sử dụng', 'terms of use')}</a>.</p>` : `<p class="note warn sm mt2">${L('PassM Edu chưa mở bán. Nút dưới đây mở gói demo, bạn không mất tiền.', 'Sales are not open yet. This button activates a demo plan at no cost.')}</p><button class="btn pri full mt2" data-a="demoPlan" data-v="${plan}">${L('Mở gói demo', 'Activate demo plan')}</button>`}</div></div>`;
}
const newOrderId = () => 'PM' + [...crypto.getRandomValues(new Uint8Array(7))].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const orderLine = o => ['PASSM', o.id, o.plan, o.months, o.coupon || '-', me.email].join('|');
const ST_ = s => ({ paid: ['ok', L('Đã mở gói', 'Active')], pending: ['warn', L('Chờ thanh toán', 'Awaiting payment')], cancelled: ['', L('Đã hủy', 'Cancelled')] }[s] || ['', 'Demo']);
const copyRow = (t, v, raw) => `<div class="cp"><span class="mut sm">${t}</span><b class="num">${esc(v)}</b><button class="btn s" data-a="copy" data-v="${esc(raw ?? v)}" aria-label="${L('Sao chép', 'Copy')} ${t}">${ico('copy')}</button></div>`;
const codeForm = () => `<form data-s="redeem" class="stack" novalidate><div><label class="lab" for="rd">${L('Mã kích hoạt', 'Activation code')}</label><textarea id="rd" name="code" class="fld" style="font-family:monospace;font-size:.85rem" spellcheck="false"></textarea></div><p class="err" role="alert"></p><button class="btn pri">${L('Mở gói', 'Unlock plan')}</button></form>`;
function contactBtns(o) {
  const c = SITE.contact, msg = o ? orderLine(o) : '';
  return `${o ? `<button class="btn" data-a="copy" data-v="${esc(msg)}">${ico('copy')}${L('Sao chép thông tin đơn', 'Copy order details')}</button>` : ''}${c.zalo ? `<a class="btn" target="_blank" rel="noopener" href="https://zalo.me/${encodeURIComponent(c.zalo)}">Zalo ${esc(c.zalo)}</a>` : ''}${c.facebook ? `<a class="btn" target="_blank" rel="noopener" href="${esc(c.facebook)}">Facebook</a>` : ''}${c.email ? `<a class="btn" href="mailto:${esc(c.email)}${o ? `?subject=${encodeURIComponent('PassM Edu ' + o.id)}&body=${encodeURIComponent(msg)}` : ''}">${ico('mail')}Email</a>` : ''}`;
}
function order(id) {
  if (!me) return signFirst();
  const o = db.orders.find(x => x.id === id && x.userId === me.id); if (!o) return `<h1>${L('Không tìm thấy đơn này', 'Order not found')}</h1><button class="btn mt2" data-a="go" data-v="orders">${L('Đơn hàng của tôi', 'My orders')}</button>`;
  const [c, t] = ST_(o.status), b = SITE.bank, sub = subsOf(me).find(s => s.id === o.id), head = `<div class="row wrapx btw"><h1>${L('Đơn', 'Order')} ${esc(o.id)}</h1><span class="tag ${c}">${t}</span></div><p class="mut mt1">${CONFIG.plans[o.plan]?.name || o.plan}, ${termText(o.months)}, ${vnd(o.amount)}</p>`;
  if (o.status !== 'pending' || !live()) return `${head}<div class="card mt3"><h2>${L('Chi tiết đơn', 'Order details')}</h2><dl class="sum mt2"><div><dt>${L('Người mua', 'Buyer')}</dt><dd>${esc(me.name)}, ${esc(me.email)}</dd></div><div><dt>${L('Ngày tạo', 'Created')}</dt><dd class="num">${when(o.ts)}</dd></div>${sub ? `<div><dt>${L('Dùng đến', 'Valid until')}</dt><dd class="num">${day(sub.until)}</dd></div>` : ''}<div class="tot"><dt>${L('Tổng', 'Total')}</dt><dd class="num">${vnd(o.amount)}</dd></div></dl></div><div class="row wrapx mt2 noprint">${sub ? `<button class="btn pri" data-a="go" data-v="mocks">${L('Vào học', 'Start studying')}</button>` : ''}<button class="btn" data-a="print">${ico('printer')}${L('In xác nhận', 'Print confirmation')}</button><button class="btn" data-a="go" data-v="orders">${L('Đơn hàng của tôi', 'My orders')}</button></div>`;
  const bn = BANKS.find(x => x[0] === b.bin)?.[1] || b.bin, qr = `https://img.vietqr.io/image/${encodeURIComponent(b.bin)}-${encodeURIComponent(b.account)}-qr_only.png?amount=${o.amount}&addInfo=${encodeURIComponent(o.id)}&accountName=${encodeURIComponent(b.holder)}`;
  return `${head}<div class="grid g2 mt3" style="align-items:start"><div class="card"><h2>1. ${L('Chuyển khoản', 'Transfer')}</h2><div class="qr mt2"><img src="${esc(qr)}" width="230" height="230" alt="${L('Mã VietQR cho đơn', 'VietQR code for order')} ${esc(o.id)}"></div>
    ${copyRow(L('Ngân hàng', 'Bank'), bn)}${copyRow(L('Số tài khoản', 'Account'), b.account)}${copyRow(L('Chủ tài khoản', 'Holder'), b.holder)}${copyRow(L('Số tiền', 'Amount'), vnd(o.amount), String(o.amount))}${copyRow(L('Nội dung', 'Message'), o.id)}<p class="note warn sm mt2">${L('Giữ nguyên số tiền và nội dung để PassM Edu tìm thấy khoản chuyển của bạn.', 'Keep the amount and message unchanged so we can match your transfer.')}</p></div>
    <div class="stack"><div class="card"><h2>2. ${L('Báo cho PassM Edu', 'Tell PassM Edu')}</h2><p class="mut mt1">${L('Gửi thông tin đơn qua một trong các kênh dưới đây sau khi chuyển.', 'After the transfer, send your order details through one of these channels.')}</p><div class="row wrapx mt2" style="gap:8px">${contactBtns(o)}</div></div>
    <div class="card"><h2 style="margin-bottom:12px">3. ${L('Nhập mã kích hoạt', 'Enter the activation code')}</h2>${codeForm()}</div><button class="btn dan" data-a="cancelOrder" data-v="${esc(o.id)}">${L('Hủy đơn này', 'Cancel this order')}</button></div></div>`;
}
function orders() {
  if (!me) return signFirst();
  const l = db.orders.filter(o => o.userId === me.id).slice().reverse(), s = activeSubs(me);
  return `<h1>${L('Gói và đơn hàng của tôi', 'My plans and orders')}</h1><h2 class="mt3">${L('Gói đang dùng', 'Active plans')}</h2><div class="card list mt1">${s.map(x => `<div class="row wrapx btw" style="padding:15px 18px"><span><b>${CONFIG.plans[x.plan].name}</b><span class="mut sm" style="display:block">${L('đến', 'until')} ${day(x.until)}</span></span><button class="btn s" data-a="buy" data-v="${x.plan}">${L('Gia hạn', 'Extend')}</button></div>`).join('') || `<div style="padding:20px"><p class="mut">${L('Bạn đang dùng gói Free.', 'You are on the Free plan.')}</p><button class="btn pri s mt2" data-a="go" data-v="pricing">${L('Xem các gói', 'See plans')}</button></div>`}</div>
  <h2 class="mt3">${L('Đơn hàng', 'Orders')}</h2><div class="card list mt1">${l.map(o => { const [c, t] = ST_(o.status); return `<div class="row wrapx btw" style="padding:15px 18px"><span><b class="num">${esc(o.id)}</b><span class="mut sm" style="display:block">${CONFIG.plans[o.plan]?.name || o.plan}, ${termText(o.months)}, ${when(o.ts)}</span></span><span class="row"><b class="num">${vnd(o.amount)}</b><span class="tag ${c}">${t}</span><button class="btn s" data-a="go" data-v="order/${esc(o.id)}">${L('Xem', 'View')}</button></span></div>`; }).join('') || `<p class="mut" style="padding:20px">${L('Chưa có đơn hàng nào.', 'No orders yet.')}</p>`}</div>
  <button class="btn mt2" data-a="go" data-v="activate">${ico('key-round')}${L('Nhập mã kích hoạt', 'Enter an activation code')}</button>`;
}
function activate(code) {
  if (!me) return signFirst();
  if (code) setTimeout(() => { const e = $('#rd'); if (e && !e.value) e.value = code; });
  return `<div style="max-width:620px"><h1>${L('Nhập mã kích hoạt', 'Enter an activation code')}</h1><p class="mut mt1">${L('Dán toàn bộ mã PassM Edu đã gửi. Mã chỉ dùng được với email', 'Paste the full code we sent you. It only works with')} <b>${esc(me.email)}</b>.</p>${SITE.publicKey ? '' : `<p class="note warn mt2">${L('PassM Edu chưa mở bán nên chưa có mã kích hoạt nào.', 'Sales are not open yet, so no activation codes exist.')}</p>`}<div class="card mt3">${codeForm()}</div></div>`;
}

/* ---------- 7. Điều khoản và quyền riêng tư ---------- */
const doc = (t, l) => `<article style="max-width:70ch"><h1>${t}</h1>${l.map(([h, p]) => `<h2 class="mt3">${h}</h2><p class="mt1">${p}</p>`).join('')}<div class="row wrapx mt3">${contactBtns()}</div></article>`;
const terms = () => doc(L('Điều khoản sử dụng', 'Terms of use'), [
  [L('Dịch vụ', 'The service'), L('PassM Edu cung cấp câu hỏi luyện tập, đề thi thử và công cụ phân tích kết quả. Đây là công cụ tự học, không cam kết kết quả thi.', 'PassM Edu provides practice questions, mock exams and result analysis. It is a self-study tool and does not guarantee exam results.')],
  [L('Gói học', 'Plans'), L('Mỗi gói dành cho một người, gắn với email đặt mua và có thời hạn ghi trên đơn. Gói không tự gia hạn.', 'Each plan is for one person, tied to the order email, with the term shown on the order. Plans do not renew automatically.')],
  [L('Mã kích hoạt', 'Activation codes'), L('Hãy giữ mã của bạn và không chia sẻ cho người khác. Bạn cần mã này khi đổi máy.', 'Keep your code and do not share it. You will need it when you change devices.')],
  [L('Hoàn tiền', 'Refunds'), SITE.refundDays > 0 ? L(`Bạn được hoàn tiền trong ${SITE.refundDays} ngày kể từ khi thanh toán nếu chưa dùng nội dung Pro.`, `Refunds are available within ${SITE.refundDays} days of payment if Pro content has not been used.`) : L('Nếu gói không mở được do lỗi của PassM Edu, hãy liên hệ kèm mã đơn để được xử lý.', 'If a plan cannot be unlocked because of a fault on our side, contact us with the order code.')],
  [L('Nội dung', 'Content'), L('Không sao chép, bán lại hoặc đăng công khai câu hỏi và tài liệu của PassM Edu.', 'Do not copy, resell or publicly post PassM Edu questions and materials.')]
]);
const privacy = () => doc(L('Quyền riêng tư', 'Privacy'), [
  [L('Dữ liệu nằm ở đâu', 'Where data is kept'), L('Tài khoản, kết quả làm bài, ghi chú và đơn hàng được lưu trong trình duyệt của bạn, không gửi về máy chủ của PassM Edu. Xóa dữ liệu trình duyệt sẽ mất chúng.', 'Your account, results, notes and orders are stored in your browser and are not sent to a PassM Edu server. Clearing browser data removes them.')],
  [L('Khi bạn đặt mua', 'When you order'), L('PassM Edu nhận email và mã đơn khi bạn tự gửi thông tin đơn. Ảnh mã QR do VietQR.io tạo từ số tiền, mã đơn và tài khoản nhận tiền.', 'We receive your email and order code when you choose to send them. The QR image is generated by VietQR.io from the amount, order code and receiving account.')],
  [L('Dịch vụ bên ngoài', 'External services'), L('Trang web tải phông chữ và thư viện từ Google Fonts, jsDelivr và unpkg. Các dịch vụ này thấy địa chỉ IP của bạn như khi mở mọi trang web khác.', 'The site loads fonts and libraries from Google Fonts, jsDelivr and unpkg, which see your IP address as any website would.')]
]);

/* ---------- 8. Quản trị: cấp mã và cài đặt bán hàng ---------- */
const keyBox = () => `<div class="card"><h2>${L('Mở khóa ký', 'Load the signing key')}</h2><p class="mut mt1">${L('Chọn file passm-private-key.json bạn đã lưu. File chỉ được đọc trên máy này và sẽ mất khi đóng trang.', 'Choose the passm-private-key.json file you saved. It is read on this device only and forgotten when the page closes.')}</p><input type="file" accept=".json" class="fld mt2" data-c="keyFile" aria-label="${L('File khóa riêng', 'Private key file')}"></div>`;
function aBilling() {
  if (!SITE.publicKey) return `<div class="note warn">${L('Chưa có khóa ký. Hãy tạo khóa trong mục Cài đặt bán hàng trước.', 'No signing key yet. Create one in Sales settings first.')}<br><button class="btn s mt2" data-a="go" data-v="admin/settings">${L('Mở cài đặt bán hàng', 'Open sales settings')}</button></div>`;
  if (!KEYPAIR) return keyBox();
  const l = (db.issued || []).slice().reverse();
  return `<div class="card"><h2>${L('Cấp mã kích hoạt', 'Issue an activation code')}</h2><form data-s="issue" class="stack mt2" novalidate><div><label class="lab" for="is-t">${L('Thông tin đơn học viên gửi', 'Order details from the student')}</label><input id="is-t" name="line" class="fld" data-i="issue" placeholder="PASSM|PM...|pro_cfa_l1|12|-|email" autocomplete="off"></div><div id="is-p"></div><p class="err" role="alert"></p><button class="btn pri">${L('Tạo mã', 'Create code')}</button></form><div id="is-out"></div></div>
  <h2 class="mt3">${L('Mã đã cấp', 'Issued codes')}</h2>${l.length ? `<div class="card scroll mt1"><table style="min-width:640px"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Đơn', 'Order')}</th><th>Email</th><th>${L('Gói', 'Plan')}</th><th class="r">${L('Số tiền', 'Amount')}</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td class="num">${when(x.t)}</td><td class="num">${esc(x.o)}</td><td>${esc(x.e)}</td><td>${CONFIG.plans[x.p]?.name || x.p}, ${termText(x.m)}</td><td class="r num">${vnd(x.a)}</td><td><button class="btn s" data-a="copy" data-v="${esc(x.code)}">${ico('copy')}${L('Mã', 'Code')}</button></td></tr>`).join('')}</tbody></table></div><p class="sm mut mt1">${L('Danh sách này chỉ lưu trên máy bạn đang dùng.', 'This list is stored on this device only.')}</p>` : `<p class="mut mt1">${L('Chưa cấp mã nào.', 'No codes issued yet.')}</p>`}`;
}
function parseOrder(t) { // số tiền luôn tính lại từ bảng giá, không tin số học viên gửi
  const m = String(t).match(/PASSM\|(PM[A-Z0-9]{7})\|(\w+)\|(\d+)\|([^|]*)\|([^\s|@]+@[^\s|]+)/); if (!m) return null;
  const [, o, p, mm, c, e] = m; const base = CONFIG.plans[p]?.price[mm] || (CONFIG.plans[p] && OLD_PRICES[p]?.[mm]); if (!base) return null;
  const off = CONFIG.coupons[c] || 0; return { o, p, m: +mm, c, off, e: e.toLowerCase(), a: Math.round(base * (100 - off) / 100000) * 1000 };
}
function aSettings() {
  const s = SITE, inp = (n, t, v, ph = '', ty = 'text') => `<div><label class="lab" for="st-${n}">${t}</label><input id="st-${n}" name="${n}" type="${ty}" class="fld" value="${esc(v)}" placeholder="${esc(ph)}"></div>`;
  return `<p class="note ${FILE_LIVE ? '' : 'warn'}">${FILE_LIVE ? L('Website đang mở bán.', 'The website is open for sales.') : L('Website đang ở chế độ demo. Điền đủ tài khoản nhận tiền, một kênh liên hệ và khóa ký, rồi tải site-config.json lên GitHub để mở bán.', 'The website is in demo mode. Fill in the receiving account, one contact channel and the signing key, then upload site-config.json to GitHub to start selling.')}</p>
  <div class="card mt2"><h2>${L('Khóa ký mã kích hoạt', 'Activation signing key')}</h2><p class="mut mt1">${s.publicKey ? L('Đã có khóa. Tạo khóa mới sẽ làm mọi mã đã cấp hết tác dụng trên máy mới.', 'A key exists. Creating a new one stops issued codes from working on new devices.') : L('Tạo một lần. File khóa riêng tải về máy: hãy cất kỹ, không gửi cho ai và không đưa lên GitHub.', 'Create this once. A private key file downloads: keep it safe, never share it and never upload it to GitHub.')}</p><button class="btn mt2 ${s.publicKey ? 'dan' : 'pri'}" data-a="newKey">${ico('key-round')}${s.publicKey ? L('Tạo khóa mới', 'Create a new key') : L('Tạo khóa', 'Create key')}</button></div>
  <form data-s="site" class="stack mt2" novalidate><div class="card"><h2 style="margin-bottom:12px">${L('Tài khoản nhận tiền', 'Receiving account')}</h2><div class="grid g3"><div><label class="lab" for="st-bin">${L('Ngân hàng', 'Bank')}</label><select id="st-bin" name="bin" class="fld">${opt([['', L('Chọn ngân hàng', 'Choose a bank')], ...BANKS], s.bank.bin)}</select></div>${inp('account', L('Số tài khoản', 'Account number'), s.bank.account)}${inp('holder', L('Tên chủ tài khoản', 'Account holder'), s.bank.holder)}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Liên hệ', 'Contact')}</h2><div class="grid g3">${inp('email', 'Email', s.contact.email)}${inp('zalo', L('Số Zalo', 'Zalo number'), s.contact.zalo)}${inp('facebook', L('Link Facebook', 'Facebook link'), s.contact.facebook, 'https://')}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Giá bán (đồng)', 'Prices (VND)')}</h2><div class="grid g3">${planIds().map(k => [k, CONFIG.plans[k]]).flatMap(([k, p]) => Object.entries(p.price).map(([m, v]) => inp(`pr.${k}.${m}`, `${p.name}, ${termText(+m)}`, v, '', 'number'))).join('')}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Ưu đãi và hoàn tiền', 'Discounts and refunds')}</h2><div class="grid g2"><div><label class="lab" for="st-cp">${L('Mã giảm giá, mỗi dòng một mã', 'Discount codes, one per line')}</label><textarea id="st-cp" name="coupons" class="fld" placeholder="PASSM20=20">${esc(Object.entries(s.coupons || {}).map(([k, v]) => `${k}=${v}`).join('\n'))}</textarea></div>${inp('refundDays', L('Số ngày hoàn tiền (0 là không áp dụng)', 'Refund days (0 for none)'), s.refundDays, '', 'number')}</div></div>
  <p class="err" role="alert"></p><div class="row wrapx"><button class="btn pri">${ico('download')}${L('Lưu và tải site-config.json', 'Save and download site-config.json')}</button>${LS.get('pm2_site_draft') ? `<button type="button" class="btn" data-a="dropDraft">${L('Bỏ bản nháp trên máy này', 'Discard the draft on this device')}</button>` : ''}</div></form>`;
}
function saveDraft(s) { LS.set('pm2_site_draft', s); useSite(s); download('site-config.json', JSON.stringify(s, null, 2), 'application/json'); }
async function loadKey(text) {
  try {
    const j = JSON.parse(text), k = await crypto.subtle.importKey('jwk', j, ALG, false, ['sign']), t = crypto.getRandomValues(new Uint8Array(16));
    if (!SITE.publicKey || !await crypto.subtle.verify(SIG, await pubKey(SITE.publicKey), await crypto.subtle.sign(SIG, k, t), t)) return false;
    KEYPAIR = k; await deriveSetKeys(j.d); return true;
  } catch (e) { return false; }
}
// Trang vào quản trị khi đã bán thật: #/admin-key
function adminKey() { return isAdmin() && KEYPAIR ? (setTimeout(() => go('admin/billing')), '') : `<div style="max-width:560px"><h1>${L('Vào khu quản trị', 'Admin sign-in')}</h1><div class="mt3">${keyBox()}</div></div>`; }

/* ---------- 9. Sự kiện ---------- */
const EXTRA_PAGES = { checkout, order, orders, activate, terms, privacy, 'admin-key': adminKey };
Object.assign(A, {
  loginHere() { const h = location.hash; afterLogin = () => { location.hash === h ? render() : location.hash = h; }; auth('login'); },
  months(v) { ui.months = +v; render(); },
  coPlan(v) { go('checkout/' + v); },
  demoPlan(v) { if (!me || live()) return; const m = termOf(v, ui.months), id = newOrderId(), s = addSub(me, v, m, id); db.orders.push({ id, userId: me.id, plan: v, months: m, amount: 0, method: 'Demo', status: 'demo', ts: Date.now() }); ui.co = { code: '', off: 0, why: '' }; save(); buildBank(); go('orders'); toast(L(`Đã mở ${CONFIG.plans[v].name} đến ${day(s.until)}.`, `${CONFIG.plans[v].name} is active until ${day(s.until)}.`)); },
  placeOrder(v) {
    if (!me || !live() || !canSell(v)) return; const m = termOf(v, ui.months), amount = finalPrice(v, m, ui.co.off), old = db.orders.find(o => o.userId === me.id && o.status === 'pending' && o.plan === v && o.months === m && o.amount === amount);
    if (old) return go('order/' + old.id);
    const o = { id: newOrderId(), userId: me.id, plan: v, months: m, amount, coupon: ui.co.off ? ui.co.code : '', method: 'VietQR', status: 'pending', ts: Date.now() }; db.orders.push(o); ui.co = { code: '', off: 0, why: '' }; save(); go('order/' + o.id);
  },
  cancelOrder(v) { ask(L('Hủy đơn này?', 'Cancel this order?'), L('Nếu bạn đã chuyển khoản, đừng hủy mà hãy liên hệ PassM Edu.', 'If you have already paid, do not cancel. Contact PassM Edu instead.'), L('Hủy đơn', 'Cancel order'), () => { const o = db.orders.find(x => x.id === v && x.userId === me?.id); if (o) { o.status = 'cancelled'; save(); render(); } }, true, L('Giữ đơn', 'Keep order')); },
  copy(v) { navigator.clipboard.writeText(v).then(() => toast(L('Đã sao chép.', 'Copied.')), () => toast(L('Trình duyệt chặn sao chép. Hãy chọn và chép thủ công.', 'Copying is blocked. Select and copy it manually.'))); },
  acct(v) { closeModal(); go(v); },
  newKey() {
    if (!isAdmin()) return; const run = async () => { const k = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']), prv = await crypto.subtle.exportKey('jwk', k.privateKey), { kty, crv, x, y } = prv; download('passm-private-key.json', JSON.stringify(prv, null, 2), 'application/json'); KEYPAIR = k.privateKey; await deriveSetKeys(prv.d); const s = { ...SITE, publicKey: { kty, crv, x, y } }; LS.set('pm2_site_draft', s); useSite(s); render(); toast(L('Đã tạo khóa. Hãy cất file passm-private-key.json thật kỹ.', 'Key created. Keep passm-private-key.json safe.')); };
    SITE.publicKey ? ask(L('Tạo khóa mới?', 'Create a new key?'), L('Mã đã cấp bằng khóa cũ sẽ không nhập được nữa. Gói đã mở trên máy học viên vẫn dùng bình thường.', 'Codes signed with the old key can no longer be entered. Plans already unlocked keep working.'), L('Tạo khóa mới', 'Create key'), run, true) : run();
  },
  dropDraft() { LS.del('pm2_site_draft'); location.reload(); }
});
Object.assign(S, {
  coupon(d) { const c = d.code.trim().toUpperCase(), off = Object.hasOwn(CONFIG.coupons, c) ? CONFIG.coupons[c] : 0; Object.assign(ui.co, { code: c, off }); render(); toast(off ? L(`Đã giảm ${off}%.`, `${off}% off applied.`) : L('Mã không hợp lệ.', 'Invalid code.')); },
  async redeem(d, f) { const e = await redeem(d.code); if (e) return err(f, e); go('orders'); },
  async issue(d, f) {
    if (!isAdmin() || !KEYPAIR) return; const x = parseOrder(d.line); if (!x) return err(f, L('Thông tin đơn chưa đúng. Hãy dán nguyên dòng học viên gửi.', 'Order details are not valid. Paste the full line from the student.'));
    if (!d.ok) return err(f, L('Hãy xác nhận đã nhận đủ tiền.', 'Confirm that the payment has arrived.'));
    if ((db.issued ||= []).some(i => i.o === x.o)) return err(f, L('Đơn này đã được cấp mã. Xem danh sách bên dưới.', 'A code already exists for this order. See the list below.'));
    const data = { o: x.o, e: x.e, p: x.p, m: x.m, a: x.a, t: Date.now(), k: planKeys(x.p) }, code = await signCode(data); db.issued.push({ ...data, code }); save(); render();
    const link = location.origin + location.pathname + '#/activate/' + code; $('#is-out').innerHTML = `<div class="note mt2"><b>${L('Đã tạo mã cho', 'Code created for')} ${esc(x.e)}</b><pre class="ex mt1" style="word-break:break-all">${code}</pre><div class="row wrapx mt1"><button class="btn s" data-a="copy" data-v="${code}">${ico('copy')}${L('Sao chép mã', 'Copy code')}</button><button class="btn s" data-a="copy" data-v="${esc(link)}">${ico('link')}${L('Sao chép link kích hoạt', 'Copy activation link')}</button></div></div>`; icons();
  },
  site(d, f) {
    if (!isAdmin()) return; const prices = {}, coupons = {};
    for (const [k, v] of Object.entries(d)) if (k.startsWith('pr.')) { const [, p, m] = k.split('.'); if (!(+v >= 1000)) return err(f, L('Giá mỗi gói phải từ 1.000đ.', 'Every price must be at least 1,000 VND.')); (prices[p] ||= {})[m] = +v; }
    for (const l of d.coupons.split('\n').map(x => x.trim()).filter(Boolean)) { const m = l.toUpperCase().match(/^([A-Z0-9]{3,20})\s*=\s*(\d{1,2})$/); if (!m || +m[2] < 1) return err(f, L(`Mã giảm giá "${l}" chưa đúng dạng TÊNMÃ=20.`, `Discount code "${l}" must look like CODE=20.`)); coupons[m[1]] = +m[2]; }
    if (d.account && !/^[A-Za-z0-9]{4,25}$/.test(d.account.trim())) return err(f, L('Số tài khoản chỉ gồm chữ và số.', 'The account number may only contain letters and digits.'));
    if (d.facebook && !/^https:\/\//.test(d.facebook.trim())) return err(f, L('Link Facebook phải bắt đầu bằng https://', 'The Facebook link must start with https://'));
    const n = +d.refundDays; if (!Number.isInteger(n) || n < 0 || n > 365) return err(f, L('Số ngày hoàn tiền từ 0 đến 365.', 'Refund days must be 0 to 365.'));
    saveDraft({ bank: { bin: d.bin, account: d.account.trim(), holder: d.holder.trim() }, contact: { email: d.email.trim(), zalo: d.zalo.replace(/\s/g, ''), facebook: d.facebook.trim() }, coupons, prices, refundDays: n, publicKey: SITE.publicKey, rev: SITE.rev });
    render(); toast(live() ? L('Đã lưu. Tải file này lên GitHub để mở bán.', 'Saved. Upload this file to GitHub to start selling.') : L('Đã lưu, nhưng còn thiếu thông tin để mở bán.', 'Saved, but some details are still missing.'));
  }
});
Object.assign(C, {
  keyFile(e) { e.files[0]?.text().then(async t => { if (!await loadKey(t)) return toast(L('File này không khớp với khóa của website.', 'This file does not match the website key.')); if (!isAdmin()) { me = db.users.find(u => u.id === 'u-admin'); me.role = 'admin'; } await openPapers(); go('admin/billing'); toast(L('Đã mở khóa ký.', 'Signing key loaded.')); }); }
});
Object.assign(I, {
  issue(e) { const x = parseOrder(e.value); $('#is-p').innerHTML = x ? `<dl class="sum">${[[L('Mã đơn', 'Order'), x.o], ['Email', x.e], [L('Gói', 'Plan'), `${CONFIG.plans[x.p].name}, ${termText(x.m)}`], ...(x.off ? [[L('Giảm giá', 'Discount'), `${x.c} (${x.off}%)`]] : [])].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}<div class="tot"><dt>${L('Cần nhận đủ', 'Expected')}</dt><dd class="num">${vnd(x.a)}</dd></div></dl><label class="row mt2"><input type="checkbox" name="ok" value="1" style="width:20px;height:20px"><span>${L('Tôi đã thấy đúng số tiền và mã đơn này trong tài khoản ngân hàng.', 'I have seen this exact amount and order code in the bank account.')}</span></label>` : ''; }
});
