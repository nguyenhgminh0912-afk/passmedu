'use strict';
/* ================= GÓI PHÍ, ĐƠN HÀNG, MÃ KÍCH HOẠT =================
   Trang tĩnh không có máy chủ nên quy trình là:
   1. Học viên tạo đơn, chuyển khoản theo VietQR với nội dung là mã đơn.
   2. Quản trị viên thấy tiền vào, ký một mã kích hoạt bằng khóa riêng (không bao giờ nằm trên web).
   3. Trang web kiểm tra chữ ký bằng khóa công khai trong site-config.json rồi mở gói. */

/* ---------- 1. Danh mục gói ---------- */
const FULL = ['bank', 'mock', 'study'];
CONFIG.plans = {
  one25_cfa: { name: 'Đề lẻ 2025', sets: ['2025'], levels: ['cfa1'], scope: ['y2025', 'bank'], price: { 12: 400000 } },
  one26_cfa: { name: 'Đề lẻ 2026', sets: ['2026'], levels: ['cfa1'], scope: ['y2026', 'bank'], price: { 12: 400000 } },
  one27_cfa: { name: 'Đề lẻ 2027', sets: ['2027'], levels: ['cfa1'], scope: ['y2027', 'bank'], price: { 12: 400000 } },
  past_cfa: { name: 'Đề năm cũ 2023–2026', sets: ['2023', '2024', '2025', '2026'], levels: ['cfa1'], scope: ['y2023', 'y2024', 'y2025', 'y2026', 'bank'], price: { 12: 1000000 } },
  new3_cfa: { name: 'Đề 2025 + 2026 + 2027', sets: ['2025', '2026', '2027'], levels: ['cfa1'], scope: ['y2025', 'y2026', 'y2027', 'bank'], price: { 12: 1200000 } },
  // y27_cfa, old_cfa, y26_cfa: ngừng bán từ 12/2026, giữ lại để mã đã cấp vẫn dùng được
  y27_cfa: { name: 'Đề 2027', hide: true, sets: ['2027'], levels: ['cfa1'], scope: ['y2027'], price: { 12: 199000 } },
  old_cfa: { name: 'Đề 2023–2025', hide: true, sets: ['2025', '2024', '2023'], levels: ['cfa1'], scope: ['y2025', 'y2024', 'y2023'], price: { 12: 199000 } },
  y26_cfa: { name: 'Đề 2026', hide: true, sets: ['2026'], levels: ['cfa1'], scope: ['y2026'], price: { 12: 249000 } },
  pro_cfa_l1: { name: 'Trọn bộ CFA Level I', levels: ['cfa1'], scope: [...FULL, 'years'], price: { 12: 299000 } },
  mock_cfa: { name: 'Đề PassM', single: true, levels: ['cfa1'], scope: ['mock'], price: { 12: 149000 } },
  bank_cfa: { name: 'Practice Pack', single: true, levels: ['cfa1'], scope: ['bank'], price: { 12: 199000 } },
  // Level II, III: bán được khi đã có đề và quản trị viên đã đặt giá trong Cài đặt bán hàng
  pro_cfa_l2: { name: 'Trọn bộ CFA Level II', later: true, levels: ['cfa2'], scope: [...FULL, 'years'], price: { 12: 0 } },
  pro_cfa_l3: { name: 'Trọn bộ CFA Level III', later: true, levels: ['cfa3'], scope: [...FULL, 'years'], price: { 12: 0 } },
  // Đã ngừng bán, giữ lại để mã đã cấp vẫn dùng được
  pro_acca: { name: 'Pro ACCA AA', hide: true, levels: ['aa'], scope: [...FULL, 'years'], price: { 12: 149000 } },
  all_access: { name: 'Toàn quyền (gói cũ)', hide: true, levels: ['cfa1', 'aa'], scope: [...FULL, 'years'], price: { 12: 399000 } },
  sprint_cfa: { name: 'CFA Sprint', hide: true, levels: ['cfa1'], scope: [...FULL, 'years'], price: { 1: 300000 } }
};
// Giá của các thời hạn đã ngừng bán, chỉ để cấp mã cho đơn tạo trước ngày đổi bảng giá
const OLD_PRICES = { pro_cfa_l1: { 3: 199000, 6: 349000 }, pro_acca: { 3: 199000, 6: 349000 }, all_access: { 3: 899000, 6: 1490000 }, mock_cfa: { 6: 149000 }, bank_cfa: { 6: 199999 } };
const planIds = () => Object.keys(CONFIG.plans).filter(k => !CONFIG.plans[k].hide && (!CONFIG.plans[k].later || canSell(k)));
const lvPlans = lv => planIds().filter(k => CONFIG.plans[k].levels.includes(lv));
const lvHas = lv => paperCount(lv) > 0 || DATA.questions.some(q => q.level === lv && !q.is_free);
// Gói theo năm chỉ bán được khi website đã có đề của năm đó
const canSell = id => { const p = CONFIG.plans[id]; return !!p && !p.hide && priceOf(id) > 0 && (!p.sets || paperCount('cfa1', p.sets) > 0) && (!p.later || lvHas(p.levels[0])); };
const termOf = (plan, m) => { const p = CONFIG.plans[plan].price; return p[m] ? +m : +Object.keys(p)[0]; };
const listPrice = (plan, m) => CONFIG.plans[plan].price[termOf(plan, m)];
// Khuyến mãi: chỉ chạy đến đúng hạn, hết hạn thì giá tự về giá thường
const promoEnd = () => Date.parse((SITE.promo.until || '') + ':00+07:00') || 0;
const promoPrice = (plan, m) => { const v = +SITE.promo.prices?.[plan] || 0; return termOf(plan, m) === 12 && v > 0 && v < listPrice(plan, m) ? v : 0; };
const bonusMonths = (plan, m) => (termOf(plan, m) === 12 ? +SITE.promo.bonus?.[plan] || 0 : 0); // số tháng tặng thêm của đợt khuyến mãi
const bonusOf = (plan, m) => (promoEnd() > Date.now() ? bonusMonths(plan, m) : 0);
// Giá thường chỉ áp dụng sau hạn ưu đãi, nên ghi "từ ngày ..." chứ không gạch như giá cũ
const nextDay = () => day(promoEnd() + 60000);
const laterPrice = (plan, m) => L(`Từ ${nextDay()}: ${vnd(listPrice(plan, m))}`, `From ${nextDay()}: ${vnd(listPrice(plan, m))}`);
const promoName = () => SITE.promo.name || L('Ưu đãi có hạn', 'Limited offer');
const promoOn = () => promoEnd() > Date.now() && planIds0().some(k => promoPrice(k, 12) || bonusMonths(k, 12));
const planIds0 = () => Object.keys(CONFIG.plans).filter(k => !CONFIG.plans[k].hide);
const priceOf = (plan, m) => (promoEnd() > Date.now() && promoPrice(plan, m)) || listPrice(plan, m);
const termText = m => (m === 1 ? L('30 ngày', '30 days') : `${m} ${L('tháng', 'months')}`);
// Thời hạn theo kỳ thi: SITE.exams = { cfa1: { '2702': '2027-02-28' } }, mã là năm + tháng, giá trị là ngày cuối của kỳ thi
const examEnd = d => Date.parse(d + 'T23:59:59+07:00');
const examMap = plan => SITE.exams?.[CONFIG.plans[plan]?.levels[0]] || {};
const examsFor = plan => Object.keys(examMap(plan)).sort().filter(k => examEnd(examMap(plan)[k]) > Date.now() + 7 * 864e5);
const examName = k => L(`kỳ thi tháng ${+k.slice(2)}/20${k.slice(0, 2)}`, `the ${k.slice(2)}/20${k.slice(0, 2)} exam`);
const examPick = plan => (examsFor(plan).includes(ui.co.exam) ? ui.co.exam : '');
// Mã giảm giá không cộng dồn với giá khuyến mãi: khách được mức thấp hơn trong hai mức
const cut = (v, off) => Math.round(v * (100 - (off || 0)) / 100000) * 1000;
const finalPrice = (plan, m, off) => Math.min(priceOf(plan, m), cut(listPrice(plan, m), off));

/* ---------- 2. Cấu hình trang ---------- */
const EMPTY_SITE = { bank: { bin: '', account: '', holder: '' }, contact: { email: '', zalo: '', facebook: '' }, coupons: {}, prices: {}, promo: { name: '', until: '', prices: {}, bonus: {} }, exams: {}, early: {}, retake: false, refundDays: 0, publicKey: null, rev: 0 };
let SITE = EMPTY_SITE, FILE_LIVE = false, KEYPAIR = null;
const isLive = s => !!(s.bank.bin && s.bank.account && s.bank.holder && s.publicKey && (s.contact.email || s.contact.zalo || s.contact.facebook));
const live = () => isLive(SITE);
const BANKS = [['970436', 'Vietcombank'], ['970407', 'Techcombank'], ['970422', 'MB Bank'], ['970416', 'ACB'], ['970418', 'BIDV'], ['970415', 'VietinBank'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970441', 'VIB'], ['970405', 'Agribank'], ['970437', 'HDBank'], ['970443', 'SHB'], ['970448', 'OCB'], ['970426', 'MSB']];
function useSite(s) {
  SITE = { ...EMPTY_SITE, ...s, bank: { ...EMPTY_SITE.bank, ...s?.bank }, contact: { ...EMPTY_SITE.contact, ...s?.contact }, promo: { ...EMPTY_SITE.promo, ...s?.promo } };
  CONFIG.coupons = SITE.coupons || {};
  for (const [k, p] of Object.entries(SITE.prices || {})) if (CONFIG.plans[k]) for (const m in p) if (m in CONFIG.plans[k].price && +p[m] > 0) CONFIG.plans[k].price[m] = +p[m];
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
function addSub(u, plan, months, id, from = Date.now(), end = 0) { // end: gói theo kỳ thi, mở đến đúng ngày này
  const l = subsOf(u); if (l.some(s => s.id === id)) return l.find(s => s.id === id);
  const start = Math.max(from, ...l.filter(s => s.plan === plan).map(s => s.until)), until = end ? end : months === 1 ? start + 30 * 864e5 : addMonths(start, months), s = { id, plan, until };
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
  const s = addSub(me, d.p, d.m, d.o, d.t, d.u); if (d.k) s.k = d.k; const o = db.orders.find(x => x.id === d.o && x.userId === me.id);
  if (o) { o.status = 'paid'; o.paidAt = d.t; } else db.orders.push({ id: d.o, userId: me.id, plan: d.p, months: d.m, amount: d.a, method: 'VietQR', status: 'paid', ts: d.t, paidAt: d.t });
  save(); await openPapers();
  if (s.until < Date.now()) return L('Gói của mã này đã hết hạn.', 'The plan for this code has expired.');
  toast(L(`Đã mở ${CONFIG.plans[d.p].name} đến ${day(s.until)}.`, `${CONFIG.plans[d.p].name} is active until ${day(s.until)}.`)); return '';
}

/* ---------- 5. Bảng giá ---------- */
const nQ = (level, free) => bank.filter(q => q.level === level && !q.exam && q.topic !== 'other' && (!free || q.is_free)).length;
function planFeatures(id) {
  const c = nQ('cfa1'), later = CONFIG.plans[id]?.later && [L('Mọi đề của cấp độ này. Đề mới đăng tự vào gói', 'Every paper for this level, new ones added automatically'), L('Lời giải từng câu và phân tích điểm yếu', 'Full solutions and weak-area analysis')];
  if (later) return later; if (PK_YEARS[id]) return packFeatures(id);
  return {
    free: [L(`${nQ('cfa1', true)} câu CFA miễn phí`, `${nQ('cfa1', true)} CFA questions free`), L('Một Mini-Mock 20 câu', 'One 20-question Mini-Mock'), L('Lịch sử và biểu đồ theo môn', 'History and Topic chart')],
    old_cfa: [L('Đề của ba năm 2023, 2024 và 2025', 'Papers from 2023, 2024 and 2025'), L('Lời giải từng câu, chấm điểm ngay', 'Full solutions and instant scoring'), L('Luyện lại câu trong đề theo từng môn', 'Practise the same questions by Topic')],
    y27_cfa: [L('Bộ đề riêng của năm 2027', 'The 2027 set'), L('Lời giải từng phương án, biết vì sao sai', 'A rationale for every option'), L('Luyện lại câu trong đề theo từng môn', 'Practise the same questions by Topic')],
    y26_cfa: [L('Bộ đề riêng của năm 2026', 'The 2026 set'), L('Biết ngay môn nào đang kéo điểm xuống', 'See which Topics cost you marks'), L('Kế hoạch 7 ngày dựng từ bài thi của bạn', 'A 7-day plan built from your results')],
    pro_cfa_l1: [L('Mở tất cả đề theo năm. Đề mới đăng tự vào gói', 'Every yearly set, with new papers added automatically'), L('Full Mock 180 câu và Half-Mock của PassM', 'PassM 180-question Full Mock and Half-Mock'), L(`Toàn bộ ${c} câu luyện theo môn, có lời giải`, `All ${c} practice questions with solutions`), L('Công thức, flashcard và tài liệu Pro', 'Formulas, flashcards and Pro materials')],
    mock_cfa: [L('Full Mock và Half-Mock, thi lại không giới hạn', 'Full Mock and Half-Mock, unlimited retakes'), L('Lời giải từng câu và phân tích điểm yếu', 'Full solutions and weak-area analysis')],
    bank_cfa: [L(`Toàn bộ ${c} câu, chia theo 10 môn`, `All ${c} questions across 10 Topics`), L('Lời giải từng câu và sổ lỗi sai', 'Full solutions and a mistake log')]  }[id];
}
const oTerm = o => (o.exam ? L('học đến hết ', 'until the end of ') + examName(o.exam) : termText(o.months)) + (o.bonus ? L(` + tặng ${o.bonus} tháng`, ` + ${o.bonus} free months`) : '');
// Khung ưu đãi: giá trị từng phần lấy đúng từ bảng giá đang niêm yết, phần chưa có đề ghi rõ là sắp mở
function offerPanel() {
  const id = 'pro_cfa_l1', v = priceOf(id, 12), full = listPrice(id, 12), down = full - v, b = bonusOf(id, 12), byExam = examsFor(id).length, months = 12 + b, own = activeSubs(me).some(s => s.plan === id);
  if (own || isAdmin() || !canSell(id)) return '';
  const rows = [['y26_cfa', L('Đề 2026', '2026 papers')], ['old_cfa', L('Đề 2023, 2024, 2025', '2023, 2024, 2025 papers')], ['bank_cfa', L(`Practice Pack ${nQ('cfa1')} câu có lời giải`, `Practice Pack, ${nQ('cfa1')} solved questions`)], ['mock_cfa', L('Full Mock và Half-Mock', 'Full Mock and Half-Mock')]], sum = rows.reduce((s, [k]) => s + priceOf(k, 12), 0), soon = rows.some(([k]) => !canSell(k)), perDay = Math.ceil(v / (months * 365 / 12) / 100) * 100;
  return `<div class="offer mt3"><div class="of-l">${b ? `<p class="of-tag">${ico('gift')}${esc(promoName())}</p><h3>${L(`Trả 12 tháng,<br>học <em>${months} tháng</em>`, `Pay for 12 months,<br>study for <em>${months}</em>`)}</h3><p class="of-p">${L(`Mua Trọn bộ CFA Level I hôm nay, PassM Edu tặng thêm ${b} tháng. Tháng tặng được cộng sẵn vào mã kích hoạt.`, `Buy the full CFA Level I pack and get ${b} extra months, added to your activation code.`)}</p>` : down ? `<p class="of-tag">${ico('tag')}${esc(promoName())}</p><h3>${L(`Trọn bộ Level I,<br>mua sớm nhẹ hơn <em>${vnd(down)}</em>`, `Full Level I pack,<br>buy early, pay <em>${vnd(down)}</em> less`)}</h3><p class="of-p">${L('Câu hỏi luyện tập, đề thi thử, công thức và tài liệu trong một gói. Đề theo năm tự mở khi có. Trả một lần, học đến lúc thi.', 'Practice questions, mocks, formulas and materials in one pack. Yearly papers open as they arrive. Pay once, study until your exam.')}</p>` : `<h3>${L('Một gói,<br>đủ mọi thứ cho <em>Level I</em>', 'One pack,<br>everything for <em>Level I</em>')}</h3>`}
    <div class="of-price"><b class="num">${vnd(v)}</b><span>${byExam ? L('học đến hết kỳ thi bạn chọn', 'until the end of your chosen exam') : L(`khoảng ${vnd(perDay)} mỗi ngày`, `about ${vnd(perDay)} a day`)}</span></div>${down ? `<p class="of-was"><b class="num">${laterPrice(id, 12)}</b></p>` : ''}
    ${promoOn() ? `<div class="cd" role="timer" aria-live="off">${cdParts().map((x, i) => `<div><b class="num">${x}</b><span>${[L('NGÀY', 'DAYS'), L('GIỜ', 'HOURS'), L('PHÚT', 'MIN'), L('GIÂY', 'SEC')][i]}</span></div>`).join('')}</div>` : ''}
    <button class="btn of-btn" data-a="buy" data-v="${id}">${b ? L(`Mua Trọn bộ, nhận thêm ${b} tháng`, `Buy and get ${b} extra months`) : down ? L(`Mua ngay với giá ${vnd(v)}`, `Buy now for ${vnd(v)}`) : L('Mua Trọn bộ', 'Buy the full pack')}</button>${promoOn() ? `<p class="of-s">${L(`Cho đơn tạo và thanh toán trước ${when(promoEnd())}.`, `For orders placed and paid before ${when(promoEnd())}.`)}${down ? L(` Từ ${nextDay()} giá là ${vnd(full)}.`, ` From ${nextDay()} the price is ${vnd(full)}.`) : ''}</p>` : ''}</div>
    <div class="of-r"><h4>${L('Trong gói của bạn', 'What you get')}</h4><ul>${papers27() ? `<li><span>${L(`Đề 2027, đang có ${papers27()} đề`, `2027 papers, ${papers27()} available`)}</span><b class="only">${L('Chỉ có ở Trọn bộ', 'Full pack only')}</b></li>` : ''}${rows.map(([k, n]) => `<li><span>${n}${canSell(k) ? '' : ` <i>${L('sắp mở', 'coming soon')}</i>`}</span><b class="num">${vnd(priceOf(k, 12))}</b></li>`).join('')}<li><span>${L('Công thức, flashcard và tài liệu Pro', 'Formulas, flashcards and Pro materials')}</span><b class="only">${L('Chỉ có ở Trọn bộ', 'Full pack only')}</b></li>${b ? `<li class="gift"><span>${ico('gift')}${L(`Tặng thêm ${b} tháng sử dụng`, `${b} extra months`)}</span><b>${L('Miễn phí', 'Free')}</b></li>` : ''}</ul>
    ${sum > v ? `<div class="of-sum"><span>${L('Giá lẻ khi mua đủ bốn phần', 'All four parts bought separately')}</span><b class="num">${vnd(sum)}</b></div><div class="of-tot"><span>${L('Giá Trọn bộ', 'Full pack')}</span><b class="num">${vnd(v)}</b></div><p class="of-save">${L(`Nhẹ hơn ${vnd(sum - v)} so với mua đủ bốn phần`, `${vnd(sum - v)} less than all four parts`)}</p>` : ''}${soon ? `<p class="of-n">${L('Phần ghi "sắp mở" chưa có đề. Khi PassM Edu đăng đề trong thời hạn gói, đề tự mở và bạn không trả thêm.', 'Parts marked "coming soon" have no papers yet. They open automatically during your term at no extra cost.')}</p>` : ''}</div></div>
  <ul class="trust">${[...(SITE.refundDays > 0 ? [['shield-check', L(`Hoàn tiền trong ${SITE.refundDays} ngày`, `${SITE.refundDays}-day refund`), L('nếu bạn chưa dùng nội dung Pro', 'if Pro content is unused')]] : []), ...(SITE.retake ? [['life-buoy', L('Chưa đậu, học tiếp miễn phí', 'Study again free if you fail'), L('thêm một kỳ thi với gói Trọn bộ', 'one more exam window with the full pack')]] : []), ['repeat', L('Trả một lần', 'Pay once'), L('không tự gia hạn, không phí ẩn', 'no renewal, no hidden fees')], ['key-round', L('Kích hoạt bằng mã', 'Activate with a code'), L('nhập một lần là vào học', 'enter it once to start')]].map(([i, a, c]) => `<li>${ico(i)}<span><b>${a}</b>${c}</span></li>`).join('')}</ul>`;
}
/* Đăng ký sớm cho cấp độ chưa mở bán. SITE.early = { cfa2: { price, slots, left } }.
   Trang tĩnh không tự đếm được người đăng ký: quản trị viên sửa số suất còn lại trong Cài đặt bán hàng. */
const EARLY_LV = ['cfa2', 'cfa3'];
const earlyOf = lv => { const e = SITE.early?.[lv]; return e && +e.price > 0 && !lvPlans(lv).some(canSell) ? { price: +e.price, slots: +e.slots || 10, left: Math.max(0, Math.min(+(e.left ?? e.slots ?? 10), +e.slots || 10)) } : null; };
function earlyPanel(lv) {
  const e = earlyOf(lv), n = CONFIG.levels[lv].name, used = e.slots - e.left;
  return `<div class="offer mt3"><div class="of-l"><p class="of-tag">${ico('ticket')}${L(`${e.slots} suất đăng ký sớm`, `${e.slots} early places`)}</p><h3>${L(`${n},<br>giá mở bán <em>${vnd(e.price)}</em>`, `${n},<br>launch price <em>${vnd(e.price)}</em>`)}</h3>
    <p class="of-p">${L(`Dành cho ${e.slots} bạn đăng ký sớm nhất. PassM Edu giữ giá này cho bạn đến ngày mở bán.`, `For the first ${e.slots} people to register. We hold this price for you until launch day.`)}</p>
    <div class="slots" role="img" aria-label="${L(`Còn ${e.left} trên ${e.slots} suất`, `${e.left} of ${e.slots} places left`)}">${Array.from({ length: e.slots }, (_, i) => `<i class="${i < used ? 'used' : ''}"></i>`).join('')}<b class="num">${e.left ? L(`Còn ${e.left}/${e.slots} suất`, `${e.left}/${e.slots} left`) : L('Đã đủ người', 'All taken')}</b></div>
    ${e.left ? `<button class="btn of-btn" data-a="early" data-v="${lv}">${L(`Giữ suất giá ${vnd(e.price)}`, `Hold my place at ${vnd(e.price)}`)}</button>` : `<a class="btn of-btn" href="${esc(fbLink())}" target="_blank" rel="noopener">${L('Nhận tin khi mở bán', 'Get notified')}</a>`}${has(lv) ? `<button class="btn of-try" data-a="lvMock" data-v="${lv}">${L('Vào phòng thi mẫu', 'Open the sample exam')}</button>` : ''}
    <p class="of-s">${L(`Chưa thu tiền bây giờ. Bạn chỉ thanh toán khi ${n} đã có đề và mở bán.`, `Nothing to pay now. You pay only once ${n} has papers and goes on sale.`)}</p></div>
    <div class="of-r"><h4>${L('Kỳ thi', 'The exam')} ${n}</h4><ul class="of-c">${LV_INFO()[lv].map(x => `<li>${ico('circle-dot')}<span>${x}</span></li>`).join('')}</ul><h4 class="mt3">${L('Gói sẽ gồm', 'The plan will include')}</h4><ul class="of-c">${planFeatures(CONFIG.levels[lv].plan).map(x => `<li>${ico('check')}<span>${x}</span></li>`).join('')}</ul><p class="of-n"><span class="tag warn">${L('Đang biên soạn', 'In preparation')}</span></p></div></div>`;
}
const earlyMsg = (lv, d) => `${L('Đăng ký sớm', 'Early registration')} ${CONFIG.levels[lv].name}, ${L('giá', 'price')} ${vnd(earlyOf(lv).price)}. ${L('Họ tên', 'Name')}: ${d.name}. Email: ${d.email}.`;
const promoPct = id => Math.round((1 - priceOf(id, 12) / listPrice(id, 12)) * 100);
const promoBar = page => DEMO || !promoOn() || isAdmin() || !(bonusOf('pro_cfa_l1', 12) || promoPct('pro_cfa_l1')) || activeSubs(me).some(s => s.plan === 'pro_cfa_l1') || ['checkout', 'order', 'activate', 'admin-key'].includes(page) ? '' : `<button class="pbarx noprint" data-a="toOffer"><span>${ico('gift')}<b>${esc(promoName())}:</b> ${promoPct('pro_cfa_l1') ? L(`Trọn bộ CFA Level I ${vnd(priceOf('pro_cfa_l1', 12))}, từ ${nextDay()} là ${vnd(listPrice('pro_cfa_l1', 12))}`, `full CFA Level I pack ${vnd(priceOf('pro_cfa_l1', 12))}, ${vnd(listPrice('pro_cfa_l1', 12))} from ${nextDay()}`) : L(`mua Trọn bộ tặng thêm ${bonusOf('pro_cfa_l1', 12)} tháng`, `${bonusOf('pro_cfa_l1', 12)} extra months with the full pack`)}</span><span class="pb-t num" data-cdt>${cdText()}</span></button>`;
const cdText = () => { const [d, h, m, s] = cdParts(); return L(`Còn ${+d} ngày ${h}:${m}:${s}`, `${+d} days ${h}:${m}:${s} left`); };
const planNote = id => ({ old_cfa: L('Gồm cả 2023, 2024 và 2025, mua một lần', '2023, 2024 and 2025 in one purchase'), y26_cfa: L('Bộ đề riêng của năm 2026', 'The 2026 set on its own'), pro_cfa_l1: L('Tất cả các năm, cộng ngân hàng câu hỏi và tài liệu', 'Every year, plus the question bank and materials') }[id] || '');
const papers27 = () => papersOf(PUB.exams.filter(e => e.level === 'cfa1' && !e.pk && !e.free && e.set === '2027')).length; // hai phiên của một đề chỉ tính một
function planCard(id) {
  const p = CONFIG.plans[id], m = termOf(id, ui.months), v = priceOf(id, m), full = listPrice(id, m), top = p.scope.includes('years'), own = activeSubs(me).find(s => s.plan === id), ok = canSell(id), n = p.sets ? paperCount('cfa1', p.sets) : 0, n27 = papers27(), bn = bonusOf(id, m), tm = m + bn;
  // Chỉ so với tổng giá lẻ của những phần đang bán thật
  const parts = id === 'pro_cfa_l1' ? ['old_cfa', 'y26_cfa', 'mock_cfa', 'bank_cfa'] : [], sum = parts.filter(canSell).reduce((s, k) => s + priceOf(k, 12), 0), save_ = sum - v;
  const badge = own ? L('Đang dùng', 'Active') : bn ? L(`Tặng thêm ${bn} tháng`, `${bn} extra months`) : ok && v < full ? L(`Ưu đãi −${promoPct(id)}%`, `${promoPct(id)}% off`) : top ? L('Đầy đủ nhất', 'Most complete') : !ok ? L('Sắp mở bán', 'Coming soon') : id === 'y26_cfa' ? L('Đề mới', 'New papers') : '';
  const next = id === 'y26_cfa' ? (n27 ? L(`<b>Đề 2027</b> đã có ${n27} đề, nằm trong gói Trọn bộ`, `<b>2027:</b> ${n27} papers, in the full pack`) : L('<b>Đề 2027</b> đang được biên soạn', '<b>2027 papers</b> are in preparation')) : id === 'pro_cfa_l1' ? (n27 ? L(`<b>Đề 2027</b> đã có ${n27} đề trong gói này`, `<b>2027:</b> ${n27} papers included`) : L('<b>Đề 2027</b> sẽ được thêm vào gói', '<b>2027 papers</b> will be added')) : '';
  return `<div class="card plan pc ${top ? 'top-plan' : ''}">${badge ? `<span class="bdg ${!ok && !own ? 'soon' : ''}">${badge}</span>` : ''}<h3>${p.name}</h3>
    <p class="num price">${vnd(v)}</p>${v < full ? `<p class="lt num">${laterPrice(id, m)}</p>` : ''}<p class="mut sm">${examsFor(id).length ? L('học đến hết kỳ thi bạn chọn', 'until the end of your chosen exam') : m === 1 ? L('dùng trong 30 ngày', 'for 30 days') : L(`dùng ${tm} tháng, khoảng ${vnd(Math.round(v / tm / 1000) * 1000)} mỗi tháng`, `for ${tm} months, about ${vnd(Math.round(v / tm / 1000) * 1000)} a month`)}</p>
    ${planNote(id) ? `<p class="pn">${planNote(id)}</p>` : ''}${save_ > 0 ? `<p class="sv">${L(`Mua lẻ từng phần hết ${vnd(sum)}, tiết kiệm ${vnd(save_)}`, `${vnd(sum)} bought separately, save ${vnd(save_)}`)}</p>` : ''}
    <ul>${p.sets && ok ? `<li>${ico('check')}<b>${L(`Đang có ${n} đề`, `${n} papers available`)}</b></li>` : ''}${planFeatures(id).map(x => `<li>${ico('check')}<span>${x}</span></li>`).join('')}</ul>
    ${ok ? `<button class="btn full ${top ? 'pri' : ''}" data-a="buy" data-v="${id}">${own ? L('Gia hạn', 'Extend') : L('Mua', 'Buy') + ' ' + p.name}</button>` : `<a class="btn full" href="${esc(fbLink())}" target="_blank" rel="noopener">${L('Nhận tin khi mở bán', 'Get notified')}</a>`}${next ? `<p class="nx">${next}</p>` : ''}</div>`;
}
const cdParts = () => { const s = Math.max(0, Math.floor((promoEnd() - Date.now()) / 1000)); return [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60].map(x => String(x).padStart(2, '0')); };
const countdown = () => !promoOn() ? '' : `<div class="cdw"><p class="b">${L(`Giá ưu đãi đến ${when(promoEnd())}`, `Offer ends ${when(promoEnd())}`)}</p><div class="cd" role="timer" aria-live="off">${cdParts().map((x, i) => `<div><b class="num">${x}</b><span>${[L('NGÀY', 'DAYS'), L('GIỜ', 'HOURS'), L('PHÚT', 'MIN'), L('GIÂY', 'SEC')][i]}</span></div>`).join('')}</div></div>`;
let cdLive = false;
setInterval(() => {
  const l = $$('.cd'), t = $('[data-cdt]'); if (!l.length && !t) return;
  if (cdLive && !promoOn()) { cdLive = false; return render(); } cdLive = true;
  for (const c of l) cdParts().forEach((x, i) => { const b = $$('b', c)[i]; if (b.textContent !== x) b.textContent = x; });
  if (t) t.textContent = cdText();
}, 1000);
function priceCards() {
  const lv = ui.level, ids = lvPlans(lv), main = ids.filter(k => !CONFIG.plans[k].single), one = ids.filter(k => CONFIG.plans[k].single);
  const off = lv === 'cfa1' ? offerPanel() : '';
  return `${off || !ids.some(k => promoPrice(k, 12) || bonusMonths(k, 12)) ? '' : countdown()}<div class="lvt mt3">${levelTabs()}</div>${off}${off ? `<h3 class="pcs-h">${L('So với các gói khác', 'Compare with other packs')}</h3>` : ''}${main.length ? `<div class="plans ${main.length > 1 ? 'three' : 'solo'} pcs">${main.map(planCard).join('')}</div>` : earlyOf(lv) ? earlyPanel(lv) : `<div class="card soonbox"><span class="tag warn">${L('Đang biên soạn', 'In preparation')}</span><h3>${CONFIG.levels[lv].name}</h3><p class="mut">${L('Gói này chỉ mở bán khi đã có đề. Bạn nhắn PassM Edu để được báo ngay khi mở.', 'This plan goes on sale only once papers are ready. Message us to hear first.')}</p><ul>${LV_INFO()[lv].map(x => `<li>${x}</li>`).join('')}</ul><a class="btn pri" href="${esc(fbLink())}" target="_blank" rel="noopener">${L('Nhận tin khi mở bán', 'Get notified')}</a></div>`}
  ${one.length ? `<h3 class="mt4" style="font-size:1.1rem">${L('Chỉ cần một phần', 'Only need one part')}</h3><div class="grid g2 mt2">${one.map(planCard).join('')}</div>` : ''}
  `;
}
function compareTable() {
  const ids = lvPlans('cfa1').filter(canSell), sc = (id, x) => id !== 'free' && CONFIG.plans[id].scope.includes(x), y = `<span class="yes">${ico('check')}<span class="sr">${L('Có', 'Yes')}</span></span>`, n = `<span class="mut">–<span class="sr">${L('Không', 'No')}</span></span>`;
  const rows = [
    [L('Ngân hàng câu hỏi', 'Question bank'), id => (id === 'free' ? L('Câu miễn phí', 'Free ones') : sc(id, 'bank') ? L('Toàn bộ', 'All') : L('Câu mẫu', 'Sample ones'))],
    [L('Đề theo năm', 'Yearly papers'), id => (id === 'free' ? n : sc(id, 'years') ? L('Tất cả', 'All') : CONFIG.plans[id].sets ? CONFIG.plans[id].sets.join(', ') : n)],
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
  [L('Gói có tự gia hạn không?', 'Does it renew automatically?'), L('Không. Bạn trả một lần, hết hạn thì phần học tự khóa. Kết quả và ghi chú vẫn lưu trên máy và mở lại khi bạn mua gói tiếp.', 'No. You pay once, and study access closes at the end. Results and notes stay on your device and reopen with your next plan.')],
  examsFor('pro_cfa_l1').length ? [L('Gói dùng được đến khi nào?', 'How long does a plan last?'), L(`Đến hết ngày cuối của kỳ thi bạn chọn khi đặt mua, giá như nhau cho mọi kỳ. Level I hiện có: ${examsFor('pro_cfa_l1').map(k => `${examName(k)} (đến ${day(examEnd(examMap('pro_cfa_l1')[k]))})`).join(', ')}. Muốn học tiếp cho kỳ sau, bạn mua gói cho kỳ đó.`, `Until the last day of the exam window you choose when ordering, at the same price for every window. Level I now: ${examsFor('pro_cfa_l1').map(k => `${examName(k)} (to ${day(examEnd(examMap('pro_cfa_l1')[k]))})`).join(', ')}. To study for a later window, buy a plan for it.`)] : [L('Gia hạn sớm có mất ngày còn lại không?', 'Do I lose days if I extend early?'), L('Không. Thời hạn mới được cộng nối tiếp vào ngày hết hạn của cùng gói.', 'No. The new term is added after the current end date of the same plan.')],
  [L('Dùng trên máy khác được không?', 'Can I use another device?'), L('Được. Tạo tài khoản bằng đúng email đã mua trên máy đó rồi nhập lại mã kích hoạt. Kết quả làm bài thì chưa đồng bộ giữa các máy.', 'Yes. Register with the same email on that device and enter the activation code again. Results do not sync between devices yet.')],
  ...(SITE.retake ? [[L('Nếu mình thi chưa đậu thì sao?', 'What if I do not pass?'), L('Nếu bạn mua Trọn bộ CFA Level I và chưa đậu kỳ thi đã chọn, PassM Edu mở lại gói miễn phí cho kỳ thi kế tiếp. Bạn gửi kết quả thi của CFA Institute kèm mã đơn trong 60 ngày sau khi có kết quả. Mỗi đơn áp dụng một lần.', 'If you bought the full CFA Level I pack and do not pass the exam window you chose, we reopen the pack free for the next window. Send your CFA Institute result with the order code within 60 days of the result. Once per order.')]] : []),
  ...(SITE.refundDays > 0 ? [[L('Có hoàn tiền không?', 'Are refunds available?'), L(`Có, trong ${SITE.refundDays} ngày kể từ khi thanh toán nếu bạn chưa dùng nội dung Pro. Hãy liên hệ PassM Edu kèm mã đơn.`, `Yes, within ${SITE.refundDays} days of payment if you have not used Pro content. Contact us with the order code.`)]] : [])
];
function pricing() {
  return `<div class="row wrapx btw"><div><h1>${L('Mua một lần, học đến lúc thi', 'Pay once, study until your exam')}</h1><p class="mut mt1">${live() ? L('Chọn đúng phần bạn cần. Không tự gia hạn, không phí phát sinh.', 'Choose the part you need. No auto-renewal, no extra fees.') : L('Chưa mở bán: giá để tham khảo, gói demo mở miễn phí.', 'Not on sale yet: prices are indicative and demo plans are free.')}</p></div>${monthPick()}</div>${priceCards()}
  <h2 class="mt4">${L('So sánh quyền lợi', 'Compare plans')}</h2>${compareTable()}
  <div class="row wrapx mt3"><button class="btn" data-a="go" data-v="activate">${ico('key-round')}${L('Tôi đã có mã kích hoạt', 'I have an activation code')}</button></div>
  <h2 class="mt4" style="margin-bottom:12px">${L('Hỏi về thanh toán', 'Payment questions')}</h2>${payFaq().map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}`;
}
/* ---------- 6. Đặt mua ---------- */
ui.co = { code: '', off: 0, why: '' };
function upgrade(plan, why) {
  if (CONFIG.plans[plan]?.later && !canSell(plan)) return toast(L(`${CONFIG.plans[plan].name} chưa mở bán.`, `${CONFIG.plans[plan].name} is not on sale yet.`));
  if (!canSell(plan)) plan = 'pro_cfa_l1';
  if (isAdmin()) return toast(L('Tài khoản quản trị đã xem được mọi nội dung.', 'Admins already have full access.'));
  needLogin(() => { ui.co.why = why || ''; closeModal(); go('checkout/' + plan); });
}
const signFirst = () => `<h1>${L('Hãy đăng nhập trước', 'Please sign in first')}</h1><p class="mut mt1">${L('Đơn hàng và gói học gắn với email của bạn.', 'Orders and plans are tied to your email.')}</p><button class="btn pri mt2" data-a="loginHere">${L('Đăng nhập', 'Sign in')}</button>`;
function checkout(plan) {
  if (!canSell(plan)) plan = 'pro_cfa_l1';
  if (!me) return signFirst();
  const p = CONFIG.plans[plan], m = termOf(plan, ui.months), base = priceOf(plan, m), total = finalPrice(plan, m, ui.co.off), terms = Object.keys(p.price).map(Number);
  return `<h1>${L('Đặt mua gói', 'Order a plan')}</h1>${ui.co.why ? `<p class="mut mt1">${ui.co.why}</p>` : ''}<div class="grid split mt3"><div class="stack">
    <fieldset class="card"><legend class="sr">${L('Gói', 'Plan')}</legend><h2>${L('Gói', 'Plan')}</h2>${lvPlans(p.levels[0]).filter(canSell).map(id => [id, CONFIG.plans[id]]).map(([id, x]) => `<button class="opt ${id === plan ? 'sel' : ''}" data-a="coPlan" data-v="${id}" aria-pressed="${id === plan}"><span class="grow"><b>${x.name}</b><span class="mut sm" style="display:block">${planFeatures(id)[0]}</span></span><span class="num b">${vnd(priceOf(id, ui.months))}</span></button>`).join('')}</fieldset>
    ${terms.length > 1 ? `<div class="card"><h2 style="margin-bottom:12px">${L('Thời hạn', 'Duration')}</h2><div class="row wrapx" style="gap:8px">${terms.map(t => `<button class="btn ${t === m ? 'on' : ''}" data-a="months" data-v="${t}" aria-pressed="${t === m}">${termText(t)}</button>`).join('')}</div></div>` : ''}${examsFor(plan).length ? `<fieldset class="card" id="co-ex"><legend class="sr">${L('Kỳ thi của bạn', 'Your exam')}</legend><h2>${L('Bạn thi kỳ nào?', 'Which exam are you taking?')}</h2><p class="mut sm mt1">${L('Gói mở từ lúc kích hoạt đến hết ngày cuối của kỳ thi. Giá như nhau cho mọi kỳ.', 'Your plan runs from activation to the last day of the exam window. The price is the same for every window.')}</p>${examsFor(plan).map(k => `<button class="opt ${examPick(plan) === k ? 'sel' : ''}" data-a="coExam" data-v="${k}" aria-pressed="${examPick(plan) === k}"><span class="grow"><b>${L('Kỳ thi tháng', 'Exam')} ${+k.slice(2)}/20${k.slice(0, 2)}</b></span><span class="num">${L('đến', 'until')} ${day(examEnd(examMap(plan)[k]))}</span></button>`).join('')}</fieldset>` : ''}</div>
    <div class="card"><h2>${L('Đơn của bạn', 'Your order')}</h2><dl class="sum mt2"><div><dt>${p.name}${examsFor(plan).length ? (examPick(plan) ? ', ' + oTerm({ exam: examPick(plan) }) : '') : ', ' + termText(m)}</dt><dd class="num">${vnd(base)}</dd></div>${base < listPrice(plan, m) ? `<div class="giftrow"><dt>${ico('tag')} ${esc(promoName())}</dt><dd class="num">${laterPrice(plan, m)}</dd></div>` : ''}${bonusOf(plan, m) ? `<div class="giftrow"><dt>${ico('gift')} ${L(`Tặng thêm ${bonusOf(plan, m)} tháng, dùng tổng ${m + bonusOf(plan, m)} tháng`, `${bonusOf(plan, m)} extra months, ${m + bonusOf(plan, m)} in total`)}</dt><dd>${L('Miễn phí', 'Free')}</dd></div>` : ''}${ui.co.off && total < base ? `<div><dt>${L('Giảm giá', 'Discount')} ${esc(ui.co.code)} (${ui.co.off}%)</dt><dd class="num">−${vnd(base - total)}</dd></div>` : ''}<div class="tot"><dt>${L('Tổng', 'Total')}</dt><dd class="num">${vnd(total)}</dd></div></dl>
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
  const [c, t] = ST_(o.status), b = SITE.bank, sub = subsOf(me).find(s => s.id === o.id), head = `<div class="row wrapx btw"><h1>${L('Đơn', 'Order')} ${esc(o.id)}</h1><span class="tag ${c}">${t}</span></div><p class="mut mt1">${CONFIG.plans[o.plan]?.name || o.plan}, ${oTerm(o)}, ${vnd(o.amount)}</p>`;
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
  <h2 class="mt3">${L('Đơn hàng', 'Orders')}</h2><div class="card list mt1">${l.map(o => { const [c, t] = ST_(o.status); return `<div class="row wrapx btw" style="padding:15px 18px"><span><b class="num">${esc(o.id)}</b><span class="mut sm" style="display:block">${CONFIG.plans[o.plan]?.name || o.plan}, ${oTerm(o)}, ${when(o.ts)}</span></span><span class="row"><b class="num">${vnd(o.amount)}</b><span class="tag ${c}">${t}</span><button class="btn s" data-a="go" data-v="order/${esc(o.id)}">${L('Xem', 'View')}</button></span></div>`; }).join('') || `<p class="mut" style="padding:20px">${L('Chưa có đơn hàng nào.', 'No orders yet.')}</p>`}</div>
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
  <h2 class="mt3">${L('Mã đã cấp', 'Issued codes')}</h2>${l.length ? `<div class="card scroll mt1"><table style="min-width:640px"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Đơn', 'Order')}</th><th>Email</th><th>${L('Gói', 'Plan')}</th><th class="r">${L('Số tiền', 'Amount')}</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td class="num">${when(x.t)}</td><td class="num">${esc(x.o)}</td><td>${esc(x.e)}</td><td>${CONFIG.plans[x.p]?.name || x.p}, ${x.u ? L('đến ', 'until ') + day(x.u) : termText(x.m)}</td><td class="r num">${vnd(x.a)}</td><td><button class="btn s" data-a="copy" data-v="${esc(x.code)}">${ico('copy')}${L('Mã', 'Code')}</button>${SITE.retake && x.p === 'pro_cfa_l1' && x.u && !x.r && !l.some(y => y.o === x.o + 'R') ? ` <button class="btn s" data-a="retake" data-v="${esc(x.o)}">${L('Mở lại, chưa đậu', 'Reopen after a fail')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="sm mut mt1">${L('Danh sách này chỉ lưu trên máy bạn đang dùng.', 'This list is stored on this device only.')}</p>` : `<p class="mut mt1">${L('Chưa cấp mã nào.', 'No codes issued yet.')}</p>`}`;
}
function parseOrder(t) { // số tiền luôn tính lại từ bảng giá, không tin số học viên gửi
  const m = String(t).match(/PASSM\|(PM[A-Z0-9]{7})\|(\w+)\|(\d+)\|([^|]*)\|([^\s|@]+@[^\s|]+)/); if (!m) return null;
  const [, o, p, mm, c, e] = m; const base = CONFIG.plans[p]?.price[mm] || (CONFIG.plans[p] && OLD_PRICES[p]?.[mm]); if (!base) return null;
  const tk = c.split('+'), kmo = tk.includes('KM') || promoEnd() > Date.now(), km = kmo ? promoPrice(p, +mm) : 0, b = kmo ? bonusMonths(p, +mm) : 0, exam = tk.find(x => /^E\d{4}$/.test(x))?.slice(1) || '', cc = tk.find(x => x !== 'KM' && x !== 'E' + exam) || '-', off = CONFIG.coupons[cc] || 0; // KM: đơn tạo trong đợt khuyến mãi
  if (exam && !examMap(p)[exam]) return null;
  const end = exam ? examEnd(examMap(p)[exam]) : 0;
  return { o, p, m: +mm, exam, u: end && b ? addMonths(end, b) : end, c: cc, off, km: km || b, b, e: e.toLowerCase(), a: Math.min(km || base, cut(base, off)) };
}
function aSettings() {
  const s = SITE, inp = (n, t, v, ph = '', ty = 'text') => `<div><label class="lab" for="st-${n}">${t}</label><input id="st-${n}" name="${n}" type="${ty}" class="fld" value="${esc(v)}" placeholder="${esc(ph)}"></div>`;
  return `<p class="note ${FILE_LIVE ? '' : 'warn'}">${FILE_LIVE ? L('Website đang mở bán.', 'The website is open for sales.') : L('Website đang ở chế độ demo. Điền đủ tài khoản nhận tiền, một kênh liên hệ và khóa ký, rồi tải site-config.json lên GitHub để mở bán.', 'The website is in demo mode. Fill in the receiving account, one contact channel and the signing key, then upload site-config.json to GitHub to start selling.')}</p>
  <div class="card mt2"><h2>${L('Khóa ký mã kích hoạt', 'Activation signing key')}</h2><p class="mut mt1">${s.publicKey ? L('Đã có khóa. Tạo khóa mới sẽ làm mọi mã đã cấp hết tác dụng trên máy mới.', 'A key exists. Creating a new one stops issued codes from working on new devices.') : L('Tạo một lần. File khóa riêng tải về máy: hãy cất kỹ, không gửi cho ai và không đưa lên GitHub.', 'Create this once. A private key file downloads: keep it safe, never share it and never upload it to GitHub.')}</p><button class="btn mt2 ${s.publicKey ? 'dan' : 'pri'}" data-a="newKey">${ico('key-round')}${s.publicKey ? L('Tạo khóa mới', 'Create a new key') : L('Tạo khóa', 'Create key')}</button></div>
  <form data-s="site" class="stack mt2" novalidate><div class="card"><h2 style="margin-bottom:12px">${L('Tài khoản nhận tiền', 'Receiving account')}</h2><div class="grid g3"><div><label class="lab" for="st-bin">${L('Ngân hàng', 'Bank')}</label><select id="st-bin" name="bin" class="fld">${opt([['', L('Chọn ngân hàng', 'Choose a bank')], ...BANKS], s.bank.bin)}</select></div>${inp('account', L('Số tài khoản', 'Account number'), s.bank.account)}${inp('holder', L('Tên chủ tài khoản', 'Account holder'), s.bank.holder)}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Liên hệ', 'Contact')}</h2><div class="grid g3">${inp('email', 'Email', s.contact.email)}${inp('zalo', L('Số Zalo', 'Zalo number'), s.contact.zalo)}${inp('facebook', L('Link Facebook', 'Facebook link'), s.contact.facebook, 'https://')}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Giá bán (đồng)', 'Prices (VND)')}</h2><div class="grid g3">${planIds0().map(k => [k, CONFIG.plans[k]]).flatMap(([k, p]) => Object.entries(p.price).map(([m, v]) => inp(`pr.${k}.${m}`, `${p.name}, ${termText(+m)}`, v || '', p.later ? L('Để trống nếu chưa bán', 'Leave empty if not on sale') : '', 'number'))).join('')}</div></div>
  <div class="card"><h2>${L('Khuyến mãi có đếm ngược', 'Timed offer')}</h2><p class="mut sm mt1" style="margin-bottom:12px">${L('Đặt giờ kết thúc, rồi chọn giảm giá, tặng thêm tháng, hoặc cả hai. Hết giờ, ưu đãi tự tắt. Để trống nếu không khuyến mãi.', 'Set an end time, then an offer price, extra months, or both. The offer switches off when time is up. Leave empty for no offer.')}</p><div class="grid g3">${inp('promoName', L('Tên chương trình', 'Offer name'), s.promo.name)}${inp('promoUntil', L('Kết thúc lúc (giờ Việt Nam)', 'Ends at (Vietnam time)'), s.promo.until, '', 'datetime-local')}${planIds0().map(k => inp(`pm.${k}`, `${CONFIG.plans[k].name}, ${L('giá ưu đãi', 'offer price')}`, s.promo.prices?.[k] || '', '', 'number')).join('')}${planIds0().map(k => inp(`pb.${k}`, `${CONFIG.plans[k].name}, ${L('tặng thêm (tháng)', 'extra months')}`, s.promo.bonus?.[k] || '', '', 'number')).join('')}</div></div>
  <div class="card"><h2>${L('Đăng ký sớm Level II, Level III', 'Early registration for Levels II and III')}</h2><p class="mut sm mt1" style="margin-bottom:12px">${L('Mỗi khi có bạn đăng ký, giảm số suất còn lại đi 1 rồi tải file lên GitHub. Để trống giá nếu không nhận đăng ký sớm.', 'Lower the places left by 1 for each registration, then upload the file. Leave the price empty to switch this off.')}</p><div class="grid g2">${EARLY_LV.flatMap(k => [inp(`ea.${k}.price`, `${CONFIG.levels[k].name}, ${L('giá đăng ký sớm', 'early price')}`, s.early?.[k]?.price || '', '', 'number'), inp(`ea.${k}.left`, `${CONFIG.levels[k].name}, ${L('số suất còn lại', 'places left')} / ${s.early?.[k]?.slots || 10}`, s.early?.[k]?.left ?? 10, '', 'number')]).join('')}</div></div>
  <div class="card"><h2 style="margin-bottom:12px">${L('Ưu đãi và hoàn tiền', 'Discounts and refunds')}</h2><div class="grid g2"><div><label class="lab" for="st-cp">${L('Mã giảm giá, mỗi dòng một mã', 'Discount codes, one per line')}</label><textarea id="st-cp" name="coupons" class="fld" placeholder="PASSM20=20">${esc(Object.entries(s.coupons || {}).map(([k, v]) => `${k}=${v}`).join('\n'))}</textarea></div>${inp('refundDays', L('Số ngày hoàn tiền (0 là không áp dụng)', 'Refund days (0 for none)'), s.refundDays, '', 'number')}</div><label class="row mt2" style="align-items:flex-start"><input type="checkbox" name="retake" value="1" ${s.retake ? 'checked' : ''} style="width:20px;height:20px;flex:none;margin-top:3px"><span>${L('Trọn bộ Level I: thi chưa đậu được mở lại miễn phí cho kỳ kế tiếp', 'Full Level I pack: free reopening for the next window after a fail')}</span></label></div>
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
  loginHere(v) { const h = location.hash; afterLogin = () => { location.hash === h ? render() : location.hash = h; }; auth(v || 'login'); },
  months(v) { ui.months = +v; render(); },
  retake(v) { // học viên Trọn bộ chưa đậu: cấp mã 0đ cho kỳ thi kế tiếp
    const x = (db.issued || []).find(i => i.o === v); if (!isAdmin() || !KEYPAIR || !x?.u) return;
    const next = Object.values(examMap(x.p)).map(examEnd).sort((a, b) => a - b).find(t => t > x.u && t > Date.now()) || addMonths(Math.max(x.u, Date.now()), 6);
    ask(L('Mở lại gói miễn phí?', 'Reopen the pack for free?'), L(`${esc(x.e)} sẽ học tiếp đến ${day(next)}. Chỉ làm khi bạn đã xem kết quả thi chưa đậu của học viên này.`, `${esc(x.e)} can study until ${day(next)}. Do this only after you have seen the failed result.`), L('Tạo mã 0đ', 'Create a free code'), async () => { closeModal(); const data = { o: x.o + 'R', e: x.e, p: x.p, m: 12, a: 0, t: Date.now(), u: next, k: planKeys(x.p) }, code = await signCode(data); db.issued.push({ ...data, code, r: 1 }); save(); render(); toast(L('Đã tạo mã. Bấm nút Mã ở dòng đầu danh sách để gửi cho học viên.', 'Code created. Copy it from the first row of the list.')); });
  },
  toOffer() { ui.level = 'cfa1'; go('pricing'); },
  coPlan(v) { go('checkout/' + v); },
  coExam(v) { ui.co.exam = v; render(); },
  early(v) {
    const e = earlyOf(v); if (!e || !e.left) return;
    modal(`${mhead(L('Đăng ký sớm', 'Early registration') + ' ' + CONFIG.levels[v].name)}<p class="mut">${L(`Giá ${vnd(e.price)}. Điền tên và email, rồi gửi lời nhắn cho PassM Edu qua kênh bạn dùng.`, `Price ${vnd(e.price)}. Enter your name and email, then send us the message.`)}</p><form data-s="early" data-v="${v}" class="stack mt2" novalidate><div><label class="lab" for="ea-n">${L('Họ và tên', 'Full name')}</label><input id="ea-n" name="name" class="fld" autocomplete="name" value="${esc(me && !DEMO ? me.name : '')}"></div><div><label class="lab" for="ea-e">Email</label><input id="ea-e" name="email" type="email" class="fld" autocomplete="email" value="${esc(me && !DEMO ? me.email : '')}"></div><p class="err" role="alert"></p><button class="btn pri full">${L('Tạo lời nhắn đăng ký', 'Create my message')}</button></form>`, 460);
  },
  demoPlan(v) { if (!me || live()) return; const m = termOf(v, ui.months), id = newOrderId(), s = addSub(me, v, m, id); db.orders.push({ id, userId: me.id, plan: v, months: m, amount: 0, method: 'Demo', status: 'demo', ts: Date.now() }); ui.co = { code: '', off: 0, why: '' }; save(); buildBank(); go('orders'); toast(L(`Đã mở ${CONFIG.plans[v].name} đến ${day(s.until)}.`, `${CONFIG.plans[v].name} is active until ${day(s.until)}.`)); },
  placeOrder(v) {
    if (DEMO) return toast(L('Đây là bản demo, không nhận đơn. Hãy đặt mua ở trang chính thức.', 'This is the demo and takes no orders. Please order on the main site.'));
    if (!me || !live() || !canSell(v)) return; const exam = examPick(v);
    if (examsFor(v).length && !exam) { $('#co-ex')?.scrollIntoView({ block: 'center' }); return toast(L('Hãy chọn kỳ thi của bạn trước.', 'Please choose your exam first.')); }
    const m = termOf(v, ui.months), amount = finalPrice(v, m, ui.co.off), bonus = bonusOf(v, m), coupon = [ui.co.off ? ui.co.code : '', bonus || priceOf(v, m) < listPrice(v, m) ? 'KM' : '', exam ? 'E' + exam : ''].filter(Boolean).join('+'), old = db.orders.find(o => o.userId === me.id && o.status === 'pending' && o.plan === v && o.months === m && o.amount === amount && (o.coupon || '') === coupon);
    if (old) return go('order/' + old.id);
    const o = { id: newOrderId(), userId: me.id, plan: v, months: m, exam, amount, coupon, bonus, method: 'VietQR', status: 'pending', ts: Date.now() }; db.orders.push(o); ui.co = { code: '', off: 0, why: '' }; save(); go('order/' + o.id);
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
  coupon(d) { const c = d.code.trim().toUpperCase(), off = Object.hasOwn(CONFIG.coupons, c) ? CONFIG.coupons[c] : 0; Object.assign(ui.co, { code: c, off }); render(); const pl = parts()[1], better = off && CONFIG.plans[pl] && finalPrice(pl, 12, off) >= priceOf(pl, 12); toast(better ? L('Giá ưu đãi hiện tại đã thấp hơn mã này, bạn đang được giá tốt nhất.', 'The current offer already beats this code, so you have the best price.') : off ? L(`Đã giảm ${off}%.`, `${off}% off applied.`) : L('Mã không hợp lệ.', 'Invalid code.')); },
  early(d, f) {
    const v = f.dataset.v, x = { name: d.name.trim(), email: d.email.trim().toLowerCase() }, c = SITE.contact;
    if (!x.name) return err(f, L('Hãy nhập họ tên.', 'Enter your name.')); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)) return err(f, L('Email chưa đúng định dạng.', 'Enter a valid email.'));
    const m = earlyMsg(v, x);
    modal(`${mhead(L('Gửi lời nhắn này là xong', 'Send this message to finish'))}<pre class="ex">${esc(m)}</pre><button class="btn full mt2" data-a="copy" data-v="${esc(m)}">${ico('copy')}${L('Sao chép lời nhắn', 'Copy the message')}</button><div class="stack mt2">${c.zalo ? `<a class="btn pri full" target="_blank" rel="noopener" href="https://zalo.me/${encodeURIComponent(c.zalo)}">${L('Mở Zalo', 'Open Zalo')} ${esc(c.zalo)}</a>` : ''}<a class="btn full" target="_blank" rel="noopener" href="${esc(fbLink())}">${L('Mở Facebook', 'Open Facebook')}</a>${c.email ? `<a class="btn full" href="mailto:${esc(c.email)}?subject=${encodeURIComponent(L('Đăng ký sớm ', 'Early registration ') + CONFIG.levels[v].name)}&body=${encodeURIComponent(m)}">${ico('mail')}${L('Gửi email', 'Send an email')}</a>` : ''}</div><p class="mut sm mt2">${L('Web không tự gửi. Suất được giữ khi PassM Edu nhắn lại xác nhận, xếp theo thời gian lời nhắn đến.', 'The site does not send it for you. Your place is held once we reply, in order of arrival.')}</p>`, 460);
  },
  async redeem(d, f) { const e = await redeem(d.code); if (e) return err(f, e); go('orders'); },
  async issue(d, f) {
    if (!isAdmin() || !KEYPAIR) return; const x = parseOrder(d.line); if (!x) return err(f, L('Thông tin đơn chưa đúng. Hãy dán nguyên dòng học viên gửi.', 'Order details are not valid. Paste the full line from the student.'));
    if (!d.ok) return err(f, L('Hãy xác nhận đã nhận đủ tiền.', 'Confirm that the payment has arrived.'));
    if ((db.issued ||= []).some(i => i.o === x.o)) return err(f, L('Đơn này đã được cấp mã. Xem danh sách bên dưới.', 'A code already exists for this order. See the list below.'));
    const data = { o: x.o, e: x.e, p: x.p, m: x.m + x.b, a: x.a, t: Date.now(), ...(x.u ? { u: x.u } : {}), k: planKeys(x.p) }, code = await signCode(data); db.issued.push({ ...data, code }); save(); render();
    const link = location.origin + location.pathname + '#/activate/' + code; $('#is-out').innerHTML = `<div class="note mt2"><b>${L('Đã tạo mã cho', 'Code created for')} ${esc(x.e)}</b><pre class="ex mt1" style="word-break:break-all">${code}</pre><div class="row wrapx mt1"><button class="btn s" data-a="copy" data-v="${code}">${ico('copy')}${L('Sao chép mã', 'Copy code')}</button><button class="btn s" data-a="copy" data-v="${esc(link)}">${ico('link')}${L('Sao chép link kích hoạt', 'Copy activation link')}</button></div></div>`; icons();
  },
  site(d, f) {
    if (!isAdmin()) return; const prices = {}, coupons = {}, promo = { name: (d.promoName || '').trim(), until: d.promoUntil || '', prices: {}, bonus: {} };
    for (const [k, v] of Object.entries(d)) if (k.startsWith('pr.')) { const [, p, m] = k.split('.'); if (CONFIG.plans[p].later && !+v) continue; if (!(+v >= 1000)) return err(f, L('Giá mỗi gói phải từ 1.000đ.', 'Every price must be at least 1,000 VND.')); (prices[p] ||= {})[m] = +v; }
    for (const [k, v] of Object.entries(d)) if (k.startsWith('pm.') && +v) { const p = k.slice(3); if (!(+v >= 1000 && +v < (prices[p]?.[12] || 0))) return err(f, L(`Giá ưu đãi của ${CONFIG.plans[p].name} phải từ 1.000đ và thấp hơn giá thường.`, `The offer price for ${CONFIG.plans[p].name} must be at least 1,000 VND and below the regular price.`)); promo.prices[p] = +v; }
    for (const [k, v] of Object.entries(d)) if (k.startsWith('pb.') && +v) { if (!(Number.isInteger(+v) && +v > 0 && +v <= 12)) return err(f, L('Số tháng tặng thêm từ 1 đến 12.', 'Extra months must be 1 to 12.')); promo.bonus[k.slice(3)] = +v; }
    if (Object.keys(promo.prices).length + Object.keys(promo.bonus).length && !(Date.parse(promo.until + ':00+07:00') > Date.now())) return err(f, L('Hãy chọn giờ kết thúc khuyến mãi ở tương lai.', 'Choose a future end time for the offer.'));
    const early = {};
    for (const k of EARLY_LV) { const p = +d[`ea.${k}.price`], left = +d[`ea.${k}.left`], slots = SITE.early?.[k]?.slots || 10; if (!p) continue; if (!(p >= 1000) || !Number.isInteger(left) || left < 0 || left > slots) return err(f, L(`${CONFIG.levels[k].name}: giá từ 1.000đ, số suất còn lại từ 0 đến ${slots}.`, `${CONFIG.levels[k].name}: price from 1,000 VND, places left from 0 to ${slots}.`)); early[k] = { price: p, slots, left }; }
    for (const l of d.coupons.split('\n').map(x => x.trim()).filter(Boolean)) { const m = l.toUpperCase().match(/^([A-Z0-9]{3,20})\s*=\s*(\d{1,2})$/); if (!m || +m[2] < 1) return err(f, L(`Mã giảm giá "${l}" chưa đúng dạng TÊNMÃ=20.`, `Discount code "${l}" must look like CODE=20.`)); coupons[m[1]] = +m[2]; }
    if (d.account && !/^[A-Za-z0-9]{4,25}$/.test(d.account.trim())) return err(f, L('Số tài khoản chỉ gồm chữ và số.', 'The account number may only contain letters and digits.'));
    if (d.facebook && !/^https:\/\//.test(d.facebook.trim())) return err(f, L('Link Facebook phải bắt đầu bằng https://', 'The Facebook link must start with https://'));
    const n = +d.refundDays; if (!Number.isInteger(n) || n < 0 || n > 365) return err(f, L('Số ngày hoàn tiền từ 0 đến 365.', 'Refund days must be 0 to 365.'));
    saveDraft({ bank: { bin: d.bin, account: d.account.trim(), holder: d.holder.trim() }, contact: { email: d.email.trim(), zalo: d.zalo.replace(/\s/g, ''), facebook: d.facebook.trim() }, coupons, prices, promo, exams: SITE.exams, early, retake: !!d.retake, refundDays: n, publicKey: SITE.publicKey, rev: SITE.rev });
    render(); toast(live() ? L('Đã lưu. Tải file này lên GitHub để mở bán.', 'Saved. Upload this file to GitHub to start selling.') : L('Đã lưu, nhưng còn thiếu thông tin để mở bán.', 'Saved, but some details are still missing.'));
  }
});
Object.assign(C, {
  keyFile(e) { e.files[0]?.text().then(async t => { if (!await loadKey(t)) return toast(L('File này không khớp với khóa của website.', 'This file does not match the website key.')); if (!isAdmin()) { me = db.users.find(u => u.id === 'u-admin'); me.role = 'admin'; } await openPapers(); go('admin/billing'); toast(L('Đã mở khóa ký.', 'Signing key loaded.')); }); }
});
Object.assign(I, {
  issue(e) { const x = parseOrder(e.value); $('#is-p').innerHTML = x ? `<dl class="sum">${[[L('Mã đơn', 'Order'), x.o], ['Email', x.e], [L('Gói', 'Plan'), `${CONFIG.plans[x.p].name}, ${oTerm({ months: x.m, bonus: x.b, exam: x.exam })}`], ...(x.off ? [[L('Giảm giá', 'Discount'), `${x.c} (${x.off}%)`]] : []), ...(x.km ? [[L('Khuyến mãi', 'Offer'), L(`chỉ áp dụng nếu tiền vào trước ${when(promoEnd())}`, `valid only if paid before ${when(promoEnd())}`)]] : [])].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}<div class="tot"><dt>${L('Cần nhận đủ', 'Expected')}</dt><dd class="num">${vnd(x.a)}</dd></div></dl><label class="row mt2"><input type="checkbox" name="ok" value="1" style="width:20px;height:20px"><span>${L('Tôi đã thấy đúng số tiền và mã đơn này trong tài khoản ngân hàng.', 'I have seen this exact amount and order code in the bank account.')}</span></label>` : ''; }
});
