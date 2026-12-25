'use strict';
/* ================= PHÒNG THI LEVEL II, LEVEL III =================
   Level II: tình huống, mỗi tình huống 4 câu trắc nghiệm.
   Level III: tình huống trắc nghiệm và bộ câu tự luận. Tự luận do học viên tự chấm theo thang điểm.
   Đề mẫu trong file này do PassM Edu tự soạn, không lấy từ đề thi thật. */

const isEssay = q => q?.type === 'essay';
const MCQ_PT = 3; // Level III: mỗi tình huống 4 câu là 12 điểm
const secOf = lv => (lv === 'cfa1' ? CONFIG.targetSec : 180); // Level II, III: 12 phút cho 4 câu

/* ---------- Bảng số liệu trong tình huống: các dòng viết dạng |a|b| ---------- */
const IMG_OK = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const fig = q => (q.img && IMG_OK.test(q.img) ? `<img class="qfig" src="${q.img}" alt="${L('Hình trong câu hỏi', 'Figure for this question')}">` : ''); // hình cắt từ PDF
const stemOf = q => (/^\|.*\|\s*$/m.test(q.stem) ? vtx(q.stem) : tex(q.stem)) + fig(q);
function vtx(s) {
  const out = []; let t = [], p = [];
  const endT = () => { if (t.length) { const raw = t.map(r => r.slice(1, -1).split('|').map(c => c.trim())), num = raw.length > 1 && raw[0].length > 1 && raw[0].slice(1).every(c => /^[-−(]*[\\$€£]*\s*\d/.test(c) && !/^(?:19|20)\d\d(?!\d)/.test(c)) && /[^\d\s]/.test(raw[0][0]), rows = raw.map(r => r.map(tex)), h = num ? null : rows[0], b = num ? rows : rows.slice(1); /* hàng đầu toàn số thì không phải tiêu đề */ out.push(`<div class="xtb"><table>${h ? `<thead><tr>${h.map(c => `<th>${c}</th>`).join('')}</tr></thead>` : ''}<tbody>${b.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); t = []; } };
  const endP = () => { const x = p.join('\n').trim(); if (x) out.push(`<p>${tex(x)}</p>`); p = []; };
  for (const l of String(s ?? '').split('\n')) if (/^\|.*\|\s*$/.test(l)) { endP(); t.push(l.trim()); } else { endT(); if (l.trim()) p.push(l); else endP(); }
  endT(); endP(); return out.join('');
}

/* ---------- Soạn đề mẫu ---------- */
const SAMPLE = (() => {
  const questions = [], ids = { cfa2: [], cfa3: [] };
  const set = (level, key, topic, vignette, list) => list.forEach((x, i) => {
    const id = `${level}-s-${key}-${i + 1}`; ids[level].push(id);
    const base = { id, exam: level + '-sample', level, topic, los: x.los, difficulty: x.d || 'medium', is_free: true, group: `${level}-${key}`, vignette, stem: x.q };
    questions.push(x.pts ? { ...base, type: 'essay', points: x.pts, options: [], answer: null, model: x.model, rubric: x.rubric } : { ...base, options: x.o.map(([text, vi, en]) => ({ text, why: { vi, en } })), answer: x.a, ...(x.trap ? { trap: x.trap } : {}) });
  });

  /* ===== LEVEL II: 5 tình huống, 20 câu, 60 phút ===== */
  set('cfa2', 'eth', 'ethics', `Linh Tran, CFA, is a senior equity analyst at Meridian Capital, which manages accounts for pension plans and individuals. David Okoro, CFA, is a portfolio manager at the same firm.

Event 1. Tran covers Orlo Foods. In an airport lounge she overhears Orlo's chief financial officer tell a colleague that next week's earnings will be 40% below guidance. Orlo has not disclosed this. Tran does not trade, but that afternoon she lowers her published recommendation on Orlo from "buy" to "sell", citing "weaker channel checks".

Event 2. A client offers Tran a week at the client's beach house if the client's account beats its benchmark this year. Tran describes the offer and its terms to her supervisor in writing and accepts it only after he consents in writing.

Event 3. Okoro asks for 80,000 shares of an oversubscribed IPO for eight client accounts and receives 20,000. One of the eight is the fee-paying account of his brother. Okoro allocates the shares pro rata to the other seven accounts and gives his brother's account none, to avoid any appearance of favouritism.

Event 4. Tran resigns to join a competitor. She has signed no non-compete agreement. After leaving, she contacts former clients whose names she remembers and whose phone numbers she finds in public directories. She rebuilds her valuation model from public sources and memory, and takes no files with her.`, [
    { los: 'Standard II(A)', q: 'With respect to Event 1, did Tran violate the Standards?', a: 2, o: [
      ['No, because she did not trade Orlo shares.', 'Sai. Standard II(A) cấm cả việc khiến người khác giao dịch, không chỉ tự mình giao dịch.', 'Incorrect. Standard II(A) also bars causing others to act on the information, not only trading.'],
      ['No, because she obtained the information by accident.', 'Sai. Nghe được tình cờ vẫn là thông tin trọng yếu chưa công bố.', 'Incorrect. Information heard by accident is still material and nonpublic.'],
      ['Yes, because she changed her recommendation on the basis of the information.', 'Đúng. Khuyến nghị "sell" dựa trên thông tin trọng yếu chưa công bố sẽ khiến khách hàng giao dịch theo.', 'Correct. A "sell" based on material nonpublic information causes clients to act on it.']], trap: { vi: 'Bẫy: nghĩ rằng không tự mua bán thì không vi phạm.', en: 'Trap: assuming that not trading personally means no violation.' } },
    { los: 'Standard IV(B)', q: 'With respect to Event 2, Tran most likely:', a: 1, o: [
      ['violated the Standard on independence and objectivity by accepting the offer.', 'Sai. Phần thưởng từ khách hàng, đã báo và được đồng ý, không phải quà của bên muốn mua ảnh hưởng.', 'Incorrect. The reward comes from a client, was disclosed and was approved.'],
      ['complied with the Standard on additional compensation arrangements.', 'Đúng. Standard IV(B) đòi văn bản đồng ý của mọi bên liên quan trước khi nhận. Khách đưa ra đề nghị, cấp trên đã đồng ý bằng văn bản.', 'Correct. Standard IV(B) requires written consent from all parties before acceptance. The client made the offer and the employer consented in writing.'],
      ["violated the Standard on additional compensation because Meridian's other clients did not consent.", 'Sai. Standard không đòi sự đồng ý của các khách hàng khác.', 'Incorrect. Consent from other clients is not required.']] },
    { los: 'Standard III(B)', q: "With respect to Event 3, Okoro's allocation most likely:", a: 0, o: [
      ["violated the Standard on fair dealing by excluding his brother's account.", 'Đúng. Tài khoản người nhà mà là khách hàng trả phí thì phải được đối xử như mọi khách hàng khác.', 'Correct. A family account that is a normal fee-paying client must be treated like any other.'],
      ['complied with the Standards because it removed a potential conflict of interest.', 'Sai. Muốn tránh xung đột thì công bố, không được để khách hàng đó chịu thiệt.', 'Incorrect. Conflicts are handled by disclosure, not by disadvantaging a client.'],
      ['violated the Standards because client accounts of relatives may never take part in an IPO.', 'Sai. Không có lệnh cấm như vậy với tài khoản khách hàng.', 'Incorrect. No such ban exists for client accounts.']], trap: { vi: 'Bẫy: tưởng loại người nhà ra là công bằng. Loại ra cũng là đối xử không công bằng.', en: 'Trap: excluding a relative looks fair, but it treats that client unfairly.' } },
    { los: 'Standard IV(A)', q: "With respect to Event 4, Tran's actions after leaving Meridian most likely:", a: 0, o: [
      ['complied with the Standard on loyalty to employers.', 'Đúng. Không có thỏa thuận cấm cạnh tranh, tên khách nhớ được và thông tin công khai được dùng, và mô hình dựng lại không từ file của công ty cũ.', 'Correct. There is no non-compete, the contact details are public, and the model was rebuilt without employer files.'],
      ['violated the Standard on loyalty because she contacted former clients.', 'Sai. Sau khi nghỉ việc, liên hệ khách cũ được phép nếu không dùng tài liệu của công ty cũ và không vi phạm hợp đồng.', 'Incorrect. After leaving, contact is allowed if no employer records are used and no agreement is breached.'],
      ['violated the Standard on loyalty because she recreated a model first built at Meridian.', 'Sai. Kỹ năng và kinh nghiệm là của cá nhân. Chỉ sai khi chép file hoặc dữ liệu của công ty cũ.', 'Incorrect. Skills and experience belong to the individual. Copying files would be the violation.']] }]);

  set('cfa2', 'fsa', 'fsa', `Halden Group reports under IFRS. On 1 January it pays €480 million in cash for 80% of Norvik AS. Ignore taxes throughout.

|Norvik at 1 January|€ million|
|Book value of equity|400|
|Fair value of machinery above book value|100|
|Fair value of the 20% non-controlling interest|115|

All other identifiable assets and liabilities have fair values equal to book values. The machinery has a remaining life of 10 years and is depreciated on a straight-line basis.

For the year, Norvik reports net income of €70 million before any adjustment for the acquisition, and pays dividends of €20 million.

Halden also studied an alternative: buying 25% of Norvik on 1 January for €140 million, which would have given it significant influence but not control.`, [
    { los: 'Business combinations', q: 'Using the partial goodwill method, goodwill at the acquisition date is closest to:', a: 0, o: [
      ['€80 million.', 'Đúng. 480 − 80% × (400 + 100) = 480 − 400 = 80.', 'Correct. 480 − 80% × (400 + 100) = 480 − 400 = 80.'],
      ['€95 million.', 'Sai. Đây là full goodwill: (480 + 115) − 500 = 95.', 'Incorrect. This is full goodwill: (480 + 115) − 500 = 95.'],
      ['€160 million.', 'Sai. Quên cộng 100 triệu chênh lệch giá trị hợp lý của máy móc: 480 − 80% × 400.', 'Incorrect. This ignores the €100 million fair value adjustment: 480 − 80% × 400.']] },
    { los: 'Full and partial goodwill', q: "Compared with the partial goodwill method, the full goodwill method makes Halden's consolidated total assets at the acquisition date higher by an amount closest to:", a: 1, o: [
      ['€0.', 'Sai. Chỉ tài sản nhận diện được là giống nhau, goodwill thì khác.', 'Incorrect. Identifiable assets are the same, but goodwill differs.'],
      ['€15 million.', 'Đúng. Full goodwill 95 trừ partial goodwill 80. Bên nguồn vốn, NCI cũng cao hơn 115 − 100 = 15.', 'Correct. 95 − 80 = 15, matched by a higher non-controlling interest (115 − 100).'],
      ['€115 million.', 'Sai. Đây là toàn bộ giá trị hợp lý của NCI, không phải phần chênh.', 'Incorrect. This is the whole fair value of the non-controlling interest.']] },
    { los: 'Non-controlling interest', q: "The non-controlling interest's share of Norvik's net income for the year is closest to:", a: 1, o: [
      ['€8 million.', 'Sai. Trừ thêm cổ tức khỏi lợi nhuận: (70 − 10 − 20) × 20%.', 'Incorrect. Dividends are not deducted from income: (70 − 10 − 20) × 20%.'],
      ['€12 million.', 'Đúng. Lợi nhuận sau khấu hao tăng thêm: 70 − 100/10 = 60. Phần NCI: 60 × 20% = 12.', 'Correct. Income after extra depreciation: 70 − 100/10 = 60. NCI share: 60 × 20% = 12.'],
      ['€14 million.', 'Sai. Quên khấu hao phần tăng giá trị máy móc: 70 × 20%.', 'Incorrect. This omits depreciation on the fair value adjustment: 70 × 20%.']], trap: { vi: 'Bẫy: phần chênh giá trị hợp lý phải khấu hao, và NCI cũng chịu phần khấu hao đó.', en: 'Trap: the fair value adjustment is depreciated, and the NCI bears its share.' } },
    { los: 'Equity method', q: 'Under the alternative, the carrying value of the investment at year-end is closest to:', a: 0, d: 'hard', o: [
      ['€150.0 million.', 'Đúng. 140 + 25% × (70 − 10) − 25% × 20 = 140 + 15 − 5 = 150.', 'Correct. 140 + 25% × (70 − 10) − 25% × 20 = 150.'],
      ['€152.5 million.', 'Sai. Quên khấu hao phần chênh: 140 + 17,5 − 5.', 'Incorrect. This omits the extra depreciation: 140 + 17.5 − 5.'],
      ['€155.0 million.', 'Sai. Quên trừ cổ tức nhận được: 140 + 15.', 'Incorrect. This does not deduct dividends received: 140 + 15.']] }]);

  set('cfa2', 'eq', 'equity', `Sofia Marin values Calder Industries with three models. She applies each model on its own, and the three sets of forecasts are not meant to be consistent with one another.

|Dividend model| |
|Dividend just paid|\\$2.40|
|Current dividend growth rate|14%|
|Long-run dividend growth rate|5%|
|Period over which growth falls in a straight line|8 years|
|Required return on equity|10%|

|Residual income model| |
|Book value per share today|\\$30.00|
|Expected earnings per share next year|\\$4.20|
|Persistence factor for residual income after next year|0.60|

|Free cash flow model (\\$ million)| |
|EBIT, current year|500|
|Tax rate|25%|
|Depreciation|120|
|Capital expenditure|180|
|Increase in working capital|40|
|WACC|9%|
|Growth rate of FCFF, constant|4%|
|Market value of debt|1,500|
|Shares outstanding (million)|100|

Marin's colleague adds that Calder plans to double its debt over the next five years.`, [
    { los: 'H-model', q: 'Using the H-model, the value of one Calder share is closest to:', a: 1, o: [
      ['\\$50.40.', 'Sai. Bỏ qua giai đoạn tăng trưởng cao: 2,40 × 1,05 / 0,05.', 'Incorrect. This ignores the high-growth phase: 2.40 × 1.05 / 0.05.'],
      ['\\$67.68.', 'Đúng. H = 8/2 = 4. V = 2,40 × [1,05 + 4 × (0,14 − 0,05)] / (0,10 − 0,05) = 2,40 × 1,41 / 0,05 = 67,68.', 'Correct. H = 8/2 = 4. V = 2.40 × [1.05 + 4 × 0.09] / 0.05 = 67.68.'],
      ['\\$84.96.', 'Sai. Dùng H = 8. H là một nửa thời gian giảm tốc.', 'Incorrect. This uses H = 8. H is half the length of the decline.']], trap: { vi: 'Bẫy: H là nửa thời gian, không phải cả thời gian.', en: 'Trap: H is half the period, not the full period.' } },
    { los: 'Residual income', q: 'Using the residual income model, the value of one Calder share is closest to:', a: 1, d: 'hard', o: [
      ['\\$31.09.', 'Sai. Chỉ tính residual income một năm: 30 + 1,20 / 1,10.', 'Incorrect. This values one year of residual income only: 30 + 1.20 / 1.10.'],
      ['\\$32.40.', 'Đúng. RI = 4,20 − 10% × 30 = 1,20. V = 30 + 1,20 / (1 + 0,10 − 0,60) = 32,40.', 'Correct. RI = 4.20 − 10% × 30 = 1.20. V = 30 + 1.20 / (1 + 0.10 − 0.60) = 32.40.'],
      ['\\$42.00.', 'Sai. Coi residual income kéo dài mãi: 30 + 1,20 / 0,10.', 'Incorrect. This treats residual income as a perpetuity: 30 + 1.20 / 0.10.']] },
    { los: 'FCFF valuation', q: 'Using the free cash flow model, the value of one Calder share is closest to:', a: 1, o: [
      ['\\$40.00.', 'Sai. Dùng FCFF năm nay thay vì năm sau: 275 / 0,05 − 1.500 = 4.000.', 'Incorrect. This uses current rather than next-year FCFF: 275 / 0.05 − 1,500 = 4,000.'],
      ['\\$42.20.', 'Đúng. FCFF = 500 × 0,75 + 120 − 180 − 40 = 275. Giá trị công ty = 275 × 1,04 / 0,05 = 5.720. Trừ nợ 1.500, chia 100 triệu cổ phiếu.', 'Correct. FCFF = 500 × 0.75 + 120 − 180 − 40 = 275. Firm value = 275 × 1.04 / 0.05 = 5,720. Less debt of 1,500, divided by 100 million shares.'],
      ['\\$57.20.', 'Sai. Quên trừ nợ để ra giá trị vốn cổ phần.', 'Incorrect. This does not subtract debt.']] },
    { los: 'Choosing a model', q: "Given the colleague's comment, the most appropriate approach for Calder is to discount:", a: 0, o: [
      ['FCFF.', 'Đúng. Khi đòn bẩy sắp thay đổi mạnh, FCFF ít bị ảnh hưởng bởi vay và trả nợ hơn FCFE.', 'Correct. When leverage will change a lot, FCFF is less distorted by borrowing than FCFE.'],
      ['FCFE at a constant required return on equity.', 'Sai. FCFE biến động theo việc vay nợ, và chi phí vốn cổ phần cũng đổi theo đòn bẩy.', 'Incorrect. FCFE swings with net borrowing, and the cost of equity moves with leverage.'],
      ['dividends with the constant-growth model.', 'Sai. Mô hình này cần tăng trưởng và chính sách tài chính ổn định.', 'Incorrect. That model needs stable growth and financial policy.']] }]);

  set('cfa2', 'fi', 'fixed', `Jonas Weber values two bonds with a binomial interest rate tree calibrated to the government benchmark curve. The two rates one year from now are equally likely.

|Date|One-year benchmark rate|
|Today|3.0%|
|One year from now, up|5.0%|
|One year from now, down|3.5%|

Bond A is an option-free bond with two years to maturity, a 5% annual coupon and a par value of 100.

Bond B is a corporate bond with the same coupon, maturity and par value. The issuer can call it at 100 one year from now, right after the coupon is paid. Assume the issuer calls whenever the value of the bond exceeds 100.

Bond B trades at 101.20.`, [
    { los: 'Binomial valuation', q: 'The value of Bond A is closest to:', a: 1, o: [
      ['101.94.', 'Sai. Đây là giá trị của trái phiếu có quyền mua lại.', 'Incorrect. This is the value of the callable bond.'],
      ['102.65.', 'Đúng. Sau một năm: 105/1,05 = 100,00 và 105/1,035 = 101,45. Hôm nay: [0,5 × (100,00 + 5) + 0,5 × (101,45 + 5)] / 1,03 = 102,65.', 'Correct. In one year: 105/1.05 = 100.00 and 105/1.035 = 101.45. Today: [0.5 × 105.00 + 0.5 × 106.45] / 1.03 = 102.65.'],
      ['103.35.', 'Sai. Chỉ dùng nhánh lãi suất giảm: 106,45 / 1,03.', 'Incorrect. This uses only the down path: 106.45 / 1.03.']] },
    { los: 'Callable bonds', q: 'Using the benchmark tree, the value of the call option embedded in Bond B is closest to:', a: 1, o: [
      ['0.00.', 'Sai. Ở nhánh giảm, trái phiếu đáng giá 101,45 nên quyền mua lại có giá trị.', 'Incorrect. In the down state the bond is worth 101.45, so the call has value.'],
      ['0.70.', 'Đúng. Bond B = (100 + 5) / 1,03 = 101,94 ở cả hai nhánh. Giá trị quyền = 102,65 − 101,94 ≈ 0,70.', 'Correct. Bond B = (100 + 5) / 1.03 = 101.94. Option value = 102.65 − 101.94 ≈ 0.70.'],
      ['1.41.', 'Sai. Quên nhân xác suất 50%: 1,45 / 1,03.', 'Incorrect. This omits the 50% probability: 1.45 / 1.03.']] },
    { los: 'Volatility and option value', q: 'If expected interest rate volatility rises and everything else is unchanged, the values of Bond A and Bond B will most likely:', a: 0, o: [
      ['stay the same for Bond A and fall for Bond B.', 'Đúng. Biến động tăng làm quyền mua lại đắt hơn. Nhà đầu tư đang bán quyền đó nên Bond B giảm. Bond A không có quyền chọn.', 'Correct. Higher volatility raises the call value. The investor is short the call, so Bond B falls. Bond A has no option.'],
      ['fall for both bonds.', 'Sai. Trái phiếu không có quyền chọn không phụ thuộc vào biến động khi cây được hiệu chỉnh lại theo đường cong chuẩn.', 'Incorrect. An option-free bond does not depend on volatility when the tree is recalibrated to the curve.'],
      ['stay the same for Bond A and rise for Bond B.', 'Sai. Chiều này đúng với trái phiếu có quyền bán lại.', 'Incorrect. That is the direction for a putable bond.']] },
    { los: 'Option-adjusted spread', q: "At its current market price, Bond B's option-adjusted spread to the benchmark is most likely:", a: 2, o: [
      ['negative.', 'Sai. OAS âm khi giá thị trường cao hơn giá mô hình.', 'Incorrect. The OAS is negative when the market price is above the model value.'],
      ['zero.', 'Sai. OAS bằng 0 khi giá thị trường đúng bằng 101,94.', 'Incorrect. It would be zero only at a price of 101.94.'],
      ['positive.', 'Đúng. Giá thị trường 101,20 thấp hơn giá mô hình 101,94, nên phải cộng một mức spread dương vào các lãi suất để hai giá bằng nhau.', 'Correct. The market price of 101.20 is below the model value of 101.94, so a positive spread must be added to the rates.']], trap: { vi: 'Nhớ: giá thấp thì spread cao.', en: 'Remember: a lower price means a higher spread.' } }]);

  set('cfa2', 'der', 'deriv', `Mai Ortega manages derivatives on Tarn Corp, a stock that pays no dividends. The stock trades at \\$80 today. The risk-free rate is 4% with annual compounding.

Contract 1 is a one-year forward on one Tarn share, entered into today at the no-arbitrage price. Three months later the stock trades at \\$86 and the risk-free rate has not changed.

Contract 2 is a one-year European call on Tarn with an exercise price of \\$80. Ortega values it with a one-period binomial model in which the stock either rises by 25% or falls by 20%.

Ortega has sold calls on 1,000 shares of Tarn on the terms of Contract 2 and wants to hedge the position with shares.`, [
    { los: 'Forward pricing', q: 'The no-arbitrage price of Contract 1 today is closest to:', a: 2, o: [
      ['\\$76.92.', 'Sai. Chiết khấu thay vì tính lãi: 80 / 1,04.', 'Incorrect. This discounts instead of compounding: 80 / 1.04.'],
      ['\\$80.00.', 'Sai. Bỏ qua chi phí vốn khi giữ cổ phiếu một năm.', 'Incorrect. This ignores the cost of carrying the stock for a year.'],
      ['\\$83.20.', 'Đúng. F = 80 × 1,04 = 83,20.', 'Correct. F = 80 × 1.04 = 83.20.']] },
    { los: 'Forward valuation', q: 'Three months later, the value of the long position in Contract 1 is closest to:', a: 1, o: [
      ['\\$2.80.', 'Sai. Lấy giá cổ phiếu trừ giá kỳ hạn mà không chiết khấu: 86 − 83,20.', 'Incorrect. The forward price is not discounted: 86 − 83.20.'],
      ['\\$5.21.', 'Đúng. V = 86 − 83,20 / 1,04^0,75 = 86 − 80,79 = 5,21.', 'Correct. V = 86 − 83.20 / 1.04^0.75 = 86 − 80.79 = 5.21.'],
      ['\\$6.00.', 'Sai. Đây chỉ là mức tăng của giá cổ phiếu.', 'Incorrect. This is only the change in the stock price.']], trap: { vi: 'Bẫy: còn 9 tháng nên số mũ là 0,75, không phải 0,25.', en: 'Trap: nine months remain, so the exponent is 0.75, not 0.25.' } },
    { los: 'Binomial option pricing', q: 'The value of Contract 2 per share is closest to:', a: 1, o: [
      ['\\$9.62.', 'Sai. Dùng xác suất 50% thay cho xác suất trung hòa rủi ro.', 'Incorrect. This uses a 50% probability instead of the risk-neutral one.'],
      ['\\$10.26.', 'Đúng. π = (1,04 − 0,80) / (1,25 − 0,80) = 0,5333. c = 0,5333 × 20 / 1,04 = 10,26.', 'Correct. π = (1.04 − 0.80) / (1.25 − 0.80) = 0.5333. c = 0.5333 × 20 / 1.04 = 10.26.'],
      ['\\$10.67.', 'Sai. Quên chiết khấu về hôm nay: 0,5333 × 20.', 'Incorrect. This is not discounted: 0.5333 × 20.']] },
    { los: 'Hedge ratio', q: "To hedge the calls she has sold, the number of Tarn shares Ortega should buy is closest to:", a: 1, o: [
      ['444.', 'Sai. Đây là phần bù 1 − 0,556, tức hedge ratio của quyền bán.', 'Incorrect. This is 1 − 0.556, the hedge ratio for the put.'],
      ['556.', 'Đúng. Hedge ratio = (20 − 0) / (100 − 64) = 0,5556. Mua 0,5556 × 1.000 = 556 cổ phiếu.', 'Correct. Hedge ratio = (20 − 0) / (100 − 64) = 0.5556. Buy 556 shares.'],
      ['1,000.', 'Sai. Mua đủ 1.000 cổ phiếu là covered call, không phải vị thế phòng hộ trung hòa.', 'Incorrect. Buying 1,000 shares creates a covered call, not a neutral hedge.']] }]);

  /* ===== LEVEL III: 3 tình huống trắc nghiệm và 2 bộ tự luận, 60 phút, 60 điểm ===== */
  set('cfa3', 'aa', 'asset', `Bryce University has an endowment of \\$600 million. It spends 4.0% of assets a year, expects inflation of 2.5% and pays management costs of 0.5% of assets. The board wants to keep the real value of the endowment after spending and costs.

The investment staff runs a mean–variance optimisation over nine asset classes. The optimal portfolio puts all of its weight in three of them, and small changes in expected returns move the weights a great deal.

The board also compares three candidate portfolios. It uses the utility function $U = E(R) - 0.005\\lambda\\sigma^2$, with returns and standard deviations in per cent and a risk aversion coefficient $\\lambda$ of 4.

|Portfolio|Expected return|Standard deviation|
|P|7.5%|12%|
|Q|8.4%|15%|
|R|6.4%|8%|

Finally, the staff sets rebalancing corridors around the target weight of each asset class.`, [
    { los: 'Return requirement', q: "Compounding the components geometrically, the endowment's required nominal return is closest to:", a: 2, o: [
      ['6.50%.', 'Sai. Cộng 4,0% và 2,5%, bỏ qua chi phí quản lý.', 'Incorrect. This adds 4.0% and 2.5% and omits costs.'],
      ['6.60%.', 'Sai. Nhân ghép nhưng bỏ qua chi phí quản lý: 1,04 × 1,025 − 1.', 'Incorrect. This omits management costs: 1.04 × 1.025 − 1.'],
      ['7.13%.', 'Đúng. 1,04 × 1,025 × 1,005 − 1 = 7,13%.', 'Correct. 1.04 × 1.025 × 1.005 − 1 = 7.13%.']] },
    { los: 'Mean–variance optimisation', q: 'Which approach most directly addresses the problems the staff observes in its optimisation?', a: 0, o: [
      ['Reverse optimisation combined with the Black–Litterman model', 'Đúng. Bắt đầu từ lợi suất hàm ý của danh mục thị trường rồi thêm quan điểm riêng cho danh mục phân tán và ổn định hơn.', 'Correct. Starting from market-implied returns and adding views gives diversified, more stable weights.'],
      ['A higher risk aversion coefficient', 'Sai. Chỉ chuyển sang điểm khác trên cùng đường biên, vẫn nhạy với đầu vào.', 'Incorrect. This moves along the same frontier and stays sensitive to inputs.'],
      ['Removal of the constraint on short selling', 'Sai. Bỏ ràng buộc làm trọng số càng cực đoan.', 'Incorrect. Fewer constraints make weights more extreme.']] },
    { los: 'Utility', q: "Based on the board's utility function, the preferred portfolio is:", a: 2, o: [
      ['Portfolio P.', 'Sai. U = 7,5 − 0,02 × 144 = 4,62.', 'Incorrect. U = 7.5 − 0.02 × 144 = 4.62.'],
      ['Portfolio Q.', 'Sai. U = 8,4 − 0,02 × 225 = 3,90. Lợi suất cao nhất nhưng rủi ro phạt nặng nhất.', 'Incorrect. U = 8.4 − 0.02 × 225 = 3.90. It has the highest return and the largest risk penalty.'],
      ['Portfolio R.', 'Đúng. U = 6,4 − 0,02 × 64 = 5,12, cao nhất trong ba danh mục.', 'Correct. U = 6.4 − 0.02 × 64 = 5.12, the highest of the three.']], trap: { vi: 'Bẫy: công thức nhận số phần trăm (12), không phải số thập phân (0,12).', en: 'Trap: the formula takes 12, not 0.12.' } },
    { los: 'Rebalancing', q: 'All else equal, which characteristic of an asset class most supports a wider rebalancing corridor?', a: 1, o: [
      ['Higher volatility of the asset class', 'Sai. Biến động cao khiến tỷ trọng dễ lệch xa, nên cần khoảng hẹp hơn.', 'Incorrect. Higher volatility makes large drifts more likely and supports a narrower corridor.'],
      ['Higher transaction costs', 'Đúng. Giao dịch đắt thì nên cân bằng lại ít lần hơn.', 'Correct. Costly trading favours rebalancing less often.'],
      ['Lower correlation with the rest of the portfolio', 'Sai. Tương quan thấp làm tỷ trọng lệch nhanh hơn, nên cần khoảng hẹp hơn.', 'Incorrect. Lower correlation makes weights diverge faster and supports a narrower corridor.']] }]);

  set('cfa3', 'drm', 'deriv', `Elena Rossi oversees risk for a US-based fund. She plans four changes for the next three months.

Change 1. The fund holds \\$120 million of US equities with a beta of 1.10. Rossi wants to lower the beta to 0.80 with index futures. The futures price is 4,800, the multiplier is \\$50 and the beta of the futures contract is 1.00.

Change 2. The fund holds \\$80 million of bonds with a modified duration of 6.50. Rossi wants to lower it to 5.00 with bond futures. The basis point value of the cheapest-to-deliver bond is \\$80 per contract, and its conversion factor is 0.90.

Change 3. The fund holds euro-denominated shares. Rossi will sell euros forward for three months. The spot rate is 1.1000 USD/EUR and the forward rate is 1.0950 USD/EUR.

Change 4. The fund owns a large position in one stock. Rossi wants to limit the loss on it over the next three months while keeping the net premium close to zero. She is willing to give up some of the upside.`, [
    { los: 'Equity futures', q: 'To make Change 1, Rossi should sell a number of index futures contracts closest to:', a: 0, o: [
      ['150.', 'Đúng. (0,80 − 1,10) / 1,00 × 120.000.000 / (4.800 × 50) = −0,30 × 500 = −150.', 'Correct. (0.80 − 1.10) / 1.00 × 120,000,000 / (4,800 × 50) = −150.'],
      ['400.', 'Sai. Dùng beta mục tiêu thay vì mức thay đổi beta: 0,80 × 500.', 'Incorrect. This uses the target beta instead of the change: 0.80 × 500.'],
      ['550.', 'Sai. Số này đưa beta về 0: 1,10 × 500.', 'Incorrect. This would take beta to zero: 1.10 × 500.']] },
    { los: 'Bond futures', q: 'To make Change 2, Rossi should sell a number of bond futures contracts closest to:', a: 0, d: 'hard', o: [
      ['135.', 'Đúng. BPV hiện tại 80.000.000 × 6,50 × 0,0001 = 52.000, mục tiêu 40.000. (40.000 − 52.000) / 80 × 0,90 = −135.', 'Correct. Current BPV is 80,000,000 × 6.50 × 0.0001 = 52,000 and the target is 40,000. (40,000 − 52,000) / 80 × 0.90 = −135.'],
      ['150.', 'Sai. Quên nhân conversion factor.', 'Incorrect. This omits the conversion factor.'],
      ['167.', 'Sai. Chia cho conversion factor thay vì nhân.', 'Incorrect. This divides by the conversion factor instead of multiplying.']], trap: { vi: 'BPV của hợp đồng = BPV của CTD / CF, nên khi đưa lên tử số thì nhân CF.', en: 'Futures BPV = CTD BPV / CF, so the CF multiplies the ratio.' } },
    { los: 'Currency hedging', q: 'If the spot rate does not change, the roll yield on the currency hedge in Change 3 is most likely:', a: 0, o: [
      ['negative.', 'Đúng. Bán euro kỳ hạn ở 1,0950, thấp hơn giá giao ngay 1,1000, nên mỗi lần đáo hạn quỹ mất phần chênh.', 'Correct. The fund sells euros forward at 1.0950, below spot of 1.1000, and loses the difference.'],
      ['zero.', 'Sai. Roll yield chỉ bằng 0 khi giá kỳ hạn bằng giá giao ngay.', 'Incorrect. It is zero only if the forward equals spot.'],
      ['positive.', 'Sai. Dương khi bán đồng tiền có giá kỳ hạn cao hơn giao ngay.', 'Incorrect. It is positive when the currency sold trades at a forward premium.']] },
    { los: 'Option strategies', q: 'The strategy most appropriate for Change 4 is a:', a: 1, o: [
      ['covered call.', 'Sai. Có thu phí nhưng không chặn được khoản lỗ khi giá giảm sâu.', 'Incorrect. It earns premium but does not limit a large loss.'],
      ['collar.', 'Đúng. Mua quyền bán để chặn lỗ, bán quyền mua để bù phí, đổi lại mất phần tăng giá phía trên.', 'Correct. The long put limits the loss and the short call funds it, at the cost of some upside.'],
      ['long straddle.', 'Sai. Tốn hai khoản phí và là cược vào biến động, không phải bảo vệ vị thế.', 'Incorrect. It costs two premiums and is a bet on volatility.']] }]);

  set('cfa3', 'perf', 'perf', `Oakridge Partners reviews its balanced account for the year. The report uses the Brinson–Fachler model, and shows interaction separately from selection.

|Sector|Portfolio weight|Benchmark weight|Portfolio return|Benchmark return|
|Equities|70%|60%|8.0%|7.0%|
|Bonds|30%|40%|2.0%|3.0%|

For a second account, Oakridge compares the manager with the median return of a peer group. A data provider calculates the median after the end of each quarter.`, [
    { los: 'Active return', q: "The balanced account's return in excess of its benchmark is closest to:", a: 1, o: [
      ['0.40%.', 'Sai. Đây chỉ là phần allocation.', 'Incorrect. This is the allocation effect only.'],
      ['0.80%.', 'Đúng. Danh mục: 0,7 × 8 + 0,3 × 2 = 6,2%. Benchmark: 0,6 × 7 + 0,4 × 3 = 5,4%.', 'Correct. Portfolio: 0.7 × 8 + 0.3 × 2 = 6.2%. Benchmark: 0.6 × 7 + 0.4 × 3 = 5.4%.'],
      ['1.00%.', 'Sai. Đây là chênh lệch lợi suất riêng của nhóm cổ phiếu.', 'Incorrect. This is the return difference in equities alone.']] },
    { los: 'Allocation effect', q: 'The total allocation effect is closest to:', a: 1, o: [
      ['0.20%.', 'Sai. Đây là selection hoặc interaction.', 'Incorrect. This equals the selection or interaction effect.'],
      ['0.40%.', 'Đúng. (0,7 − 0,6) × (7,0 − 5,4) + (0,3 − 0,4) × (3,0 − 5,4) = 0,16 + 0,24 = 0,40%.', 'Correct. (0.7 − 0.6) × (7.0 − 5.4) + (0.3 − 0.4) × (3.0 − 5.4) = 0.16 + 0.24 = 0.40%.'],
      ['0.80%.', 'Sai. Đây là toàn bộ lợi suất vượt trội.', 'Incorrect. This is the whole excess return.']] },
    { los: 'Selection effect', q: 'The total selection effect, excluding interaction, is closest to:', a: 1, o: [
      ['0.00%.', 'Sai. Cộng 1% và −1% mà không nhân trọng số.', 'Incorrect. This adds 1% and −1% without weights.'],
      ['0.20%.', 'Đúng. Dùng trọng số benchmark: 0,6 × (8 − 7) + 0,4 × (2 − 3) = 0,20%.', 'Correct. With benchmark weights: 0.6 × (8 − 7) + 0.4 × (2 − 3) = 0.20%.'],
      ['0.40%.', 'Sai. Dùng trọng số danh mục nên đã gộp interaction: 0,7 × 1 − 0,3 × 1.', 'Incorrect. Portfolio weights include interaction: 0.7 × 1 − 0.3 × 1.']], trap: { vi: 'Bẫy: selection riêng dùng trọng số benchmark, gộp interaction dùng trọng số danh mục.', en: 'Trap: pure selection uses benchmark weights. Portfolio weights add interaction.' } },
    { los: 'Benchmark quality', q: "The main weakness of the second account's benchmark is that it:", a: 2, o: [
      ['is based on returns that managers have actually earned.', 'Sai. Điều này không phải khuyết điểm chính.', 'Incorrect. This is not the main weakness.'],
      ['is too easy for a skilled manager to beat.', 'Sai. Một nửa số quản lý luôn ở dưới trung vị, không phụ thuộc dễ hay khó.', 'Incorrect. Half of managers always fall below the median.'],
      ['cannot be specified in advance or invested in.', 'Đúng. Trung vị chỉ biết sau khi hết quý và không thể mua để nắm giữ, trái với hai tiêu chí của một benchmark tốt.', 'Correct. The median is known only after the quarter and cannot be held as an alternative, failing two tests of a valid benchmark.']] }]);

  set('cfa3', 'ips', 'asset', `Anh Dao, 52, has just sold her logistics business and retired. Her investable assets are \\$5.0 million. She has no other income.

Dao needs \\$160,000 after tax for living expenses in the coming year, and expects this amount to rise with inflation of 3%. In one month she will give her son \\$500,000 to buy a home. She wants to keep the real value of the remaining portfolio. All investment returns are taxed at 20%, and the tax is paid from the portfolio.

Dao tells her adviser, Peter Lund, CFA, that she would sell everything after a loss of more than 10% in a single year.

Lund proposes a portfolio with an expected annual return of 8.2% and a standard deviation of 12%. He assumes that returns are normally distributed, so that the return at the 5% worst case is 1.65 standard deviations below the mean.`, [
    { los: 'Return objective', pts: 4, q: "Calculate Dao's required pre-tax nominal rate of return for the coming year. Show your calculations. (4 points)", rubric: [[1, 'Tài sản đầu tư sau khi trừ quà cho con: 4,5 triệu', 'Investable base after the gift: $4.5 million'], [1, 'Lợi suất thực sau thuế: 3,56%', 'After-tax real return: 3.56%'], [1, 'Cộng lạm phát 3%', 'Adds inflation of 3%'], [1, 'Quy về trước thuế: 8,19%, hoặc 8,33% nếu nhân ghép', 'Grosses up for tax: 8.19%, or 8.33% if compounded']], model: { vi: 'Tài sản đầu tư: 5.000.000 − 500.000 = 4.500.000.\nLợi suất thực sau thuế: 160.000 / 4.500.000 = 3,56%.\nLợi suất danh nghĩa sau thuế: 3,56% + 3,00% = 6,56%.\nTrước thuế: 6,56% / (1 − 0,20) = 8,19%.\nNhân ghép cũng được chấp nhận: 1,0356 × 1,03 − 1 = 6,66%, trước thuế là 8,33%.', en: 'Investable base: 5,000,000 − 500,000 = 4,500,000.\nAfter-tax real return: 160,000 / 4,500,000 = 3.56%.\nAfter-tax nominal return: 3.56% + 3.00% = 6.56%.\nPre-tax: 6.56% / (1 − 0.20) = 8.19%.\nCompounding is also accepted: 1.0356 × 1.03 − 1 = 6.66%, or 8.33% pre-tax.' } },
    { los: 'Ability to take risk', pts: 4, q: "Identify two factors that reduce Dao's ability to take risk. Justify each with information from the case. (4 points)", rubric: [[1, 'Nêu yếu tố thứ nhất', 'Identifies the first factor'], [1, 'Gắn yếu tố đó với dữ kiện', 'Links it to the case'], [1, 'Nêu yếu tố thứ hai', 'Identifies the second factor'], [1, 'Gắn yếu tố đó với dữ kiện', 'Links it to the case']], model: { vi: 'Hai trong các ý sau:\nPhụ thuộc hoàn toàn vào danh mục: Dao đã nghỉ hưu, không có thu nhập khác, nên khoản lỗ không bù được bằng lương.\nMục tiêu giữ giá trị thực: Dao phải rút khoảng 3,6% mỗi năm và vẫn muốn bảo toàn vốn, nên ít chỗ cho sai số.\nNhu cầu thanh khoản gần: 500.000, bằng 10% tài sản, phải chi trong một tháng.\nLưu ý: "không chịu được lỗ trên 10%" là mức sẵn sàng chịu rủi ro, không phải khả năng, nên không được tính điểm.', en: 'Any two of the following:\nFull reliance on the portfolio: Dao is retired with no other income, so losses cannot be replaced from salary.\nGoal of preserving real value: she withdraws about 3.6% a year and still wants to protect capital, leaving little room for error.\nNear-term liquidity need: $500,000, or 10% of assets, is due in one month.\nNote: her statement about a 10% loss shows willingness, not ability, and earns no credit here.' } },
    { los: 'Risk objective', pts: 4, q: "Calculate the one-year return of Lund's proposed portfolio in the 5% worst case. Determine whether the portfolio is consistent with Dao's stated loss limit. Justify your answer. (4 points)", rubric: [[2, 'Tính đúng −11,6%', 'Calculates −11.6%'], [1, 'Kết luận: không phù hợp', 'Concludes: not consistent'], [1, 'So sánh −11,6% với giới hạn −10%', 'Compares −11.6% with the −10% limit']], model: { vi: 'Lợi suất ở mức xấu nhất 5%: 8,2% − 1,65 × 12% = −11,6%.\nKhông phù hợp. Khoản lỗ 11,6% vượt giới hạn 10%, tức xác suất lỗ quá 10% cao hơn 5%. Lund cần giảm độ lệch chuẩn hoặc trao đổi lại với Dao về mục tiêu lợi suất.', en: 'Return in the 5% worst case: 8.2% − 1.65 × 12% = −11.6%.\nNot consistent. The loss of 11.6% exceeds the 10% limit, so the chance of losing more than 10% is above 5%. Lund should reduce volatility or revisit the return goal with Dao.' } }]);

  set('cfa3', 'ldi', 'pm', `Kestrel Insurance must make a single payment of €50.0 million in six years. The present value of the payment at a yield of 4.0% is €39.5 million. Kestrel wants to immunise the liability and compares three bond portfolios of equal quality and cost.

|Portfolio|Market value (€ million)|Macaulay duration|Convexity|
|X|39.5|6.0|38|
|Y|39.5|6.0|52|
|Z|39.5|5.2|33|

One year after the purchase, Kestrel has not rebalanced. The portfolio's Macaulay duration is now 5.3, and five years remain until the payment.

Kestrel then considers bond futures to bring the duration back in line. The portfolio has a market value of €41.0 million and a modified duration of 5.10. The target modified duration is 4.80. The basis point value of one futures contract is €82.`, [
    { los: 'Immunisation', pts: 4, q: 'Select the portfolio that is most appropriate for immunising the liability. Justify your selection with two reasons. (4 points)', rubric: [[2, 'Chọn Portfolio X', 'Selects Portfolio X'], [1, 'Macaulay duration bằng kỳ hạn của khoản nợ', 'Macaulay duration equals the horizon'], [1, 'Convexity thấp nhất trong các danh mục khớp duration', 'Lowest convexity among duration-matched portfolios']], model: { vi: 'Chọn Portfolio X.\nLý do 1: Macaulay duration 6,0 bằng thời gian đến ngày trả nợ, nên rủi ro giá và rủi ro tái đầu tư bù trừ nhau. Portfolio Z chỉ có 5,2 nên không khớp.\nLý do 2: X và Y cùng duration, nhưng X có convexity thấp hơn, tức dòng tiền tập trung quanh ngày trả nợ hơn. Rủi ro cấu trúc khi đường cong lợi suất xoắn vì thế nhỏ hơn.', en: 'Select Portfolio X.\nReason 1: its Macaulay duration of 6.0 equals the time to the payment, so price risk and reinvestment risk offset. Portfolio Z, at 5.2, does not match.\nReason 2: X and Y have the same duration, but X has lower convexity, so its cash flows sit closer to the payment date. This reduces structural risk from curve twists.' } },
    { los: 'Rebalancing', pts: 4, q: 'Explain the interest rate risk Kestrel faces one year after the purchase. Recommend an action, without using derivatives, to remove it. (4 points)', rubric: [[1, 'Duration 5,3 dài hơn thời gian còn lại 5,0', 'Duration of 5.3 exceeds the 5.0-year horizon'], [1, 'Lãi suất tăng thì thiếu tiền trả nợ', 'A rise in yields creates a shortfall'], [2, 'Chuyển sang trái phiếu ngắn hơn để duration về 5,0', 'Shifts to shorter bonds to bring duration to 5.0']], model: { vi: 'Macaulay duration 5,3 dài hơn 5,0 năm còn lại, nên rủi ro giá lớn hơn rủi ro tái đầu tư. Nếu lợi suất tăng, giá danh mục giảm nhiều hơn phần lãi tái đầu tư bù lại, và Kestrel có thể thiếu tiền trả nợ.\nNên bán một phần trái phiếu dài và mua trái phiếu ngắn hơn để đưa Macaulay duration về 5,0, rồi cân bằng lại định kỳ.', en: 'A Macaulay duration of 5.3 exceeds the five years remaining, so price risk outweighs reinvestment risk. If yields rise, the price loss exceeds the gain from reinvestment and Kestrel may fall short of the payment.\nSell some longer bonds and buy shorter ones to bring Macaulay duration to 5.0, then rebalance regularly.' } },
    { los: 'Duration with futures', pts: 4, q: 'Calculate the number of futures contracts Kestrel needs to reach the target duration. State whether it should buy or sell them. Show your calculations. (4 points)', rubric: [[1, 'BPV của danh mục: 20.910', 'Portfolio BPV: 20,910'], [1, 'BPV mục tiêu: 19.680', 'Target BPV: 19,680'], [1, '15 hợp đồng', '15 contracts'], [1, 'Bán', 'Sell']], model: { vi: 'BPV hiện tại: 41.000.000 × 5,10 × 0,0001 = 20.910.\nBPV mục tiêu: 41.000.000 × 4,80 × 0,0001 = 19.680.\nSố hợp đồng: (19.680 − 20.910) / 82 = −15.\nBán 15 hợp đồng, vì cần giảm duration.', en: 'Current BPV: 41,000,000 × 5.10 × 0.0001 = 20,910.\nTarget BPV: 41,000,000 × 4.80 × 0.0001 = 19,680.\nContracts: (19,680 − 20,910) / 82 = −15.\nSell 15 contracts, because duration must fall.' } }]);

  const mk = (level, name) => ({ id: level + '-sample', name, level, set: '', free: true, builtin: true, pub: true, shared: true, sessions: [{ min: 60, ids: ids[level] }], breakMin: 0, src: 'PassM' });
  return { questions, exams: [mk('cfa2', 'CFA Level II Sample Mock'), mk('cfa3', 'CFA Level III Sample Mock')] };
})();

/* ---------- Tự luận: làm bài, chấm điểm ---------- */
const essayBox = (q, it) => `<div class="xe"><label class="lab" for="xes">${L('Bài làm của bạn', 'Your response')}</label><textarea id="xes" data-i="xEs" spellcheck="false" placeholder="${L('Viết ngắn gọn, đủ ý. Ghi rõ các bước tính.', 'Be brief and complete. Show your calculations.')}"></textarea><p class="xe-n">${q.points} ${L('điểm', 'points')}. <span id="xesn">${wordsOf(it.c)}</span> ${L('từ. Bài tự lưu khi bạn gõ.', 'words. Saved as you type.')}</p></div>`;
const wordsOf = s => (s || '').trim().split(/\s+/).filter(Boolean).length;
I.xEs = e => { const it = X.items()[X.s.idx]; it.c = e.value.trim() ? e.value : null; X.save(); $('#xesn').textContent = wordsOf(e.value); X.state(); if (X.drawer) X.side(); };

// Tách bài tự luận khỏi phần trắc nghiệm để các phân tích theo môn chỉ dùng câu có đáp án chắc chắn
const splitEssays = l => [l.filter(i => !isEssay(byId.get(i.id))), l.filter(i => isEssay(byId.get(i.id))).map(i => ({ id: i.id, topic: i.topic, txt: i.c || '', pt: i.c ? null : 0, sec: Math.round(i.sec), f: i.f }))];
const ptOf = e => byId.get(e.id)?.points || 4;
// Chỉ tính trên phần đã chấm; bài bỏ trống là 0 điểm
function scoreMixed(items, essays) {
  const done = essays.filter(e => e.pt !== null), got = items.filter(i => i.ok).length * MCQ_PT + done.reduce((s, e) => s + e.pt, 0), max = items.length * MCQ_PT + done.reduce((s, e) => s + ptOf(e), 0);
  return { got, max, pct: pct(got, max), wait: essays.length - done.length };
}
function essayTop(a) { // dòng trạng thái ở đầu trang kết quả
  if (!a.essays?.length) return '';
  const s = scoreMixed(a.items, a.essays);
  return s.wait ? `<div class="note warn mt2 row wrapx btw"><span><b>${L('Điểm tạm tính.', 'Provisional score.')}</b> ${L(`Còn ${s.wait} câu tự luận chưa chấm. So bài với đáp án mẫu rồi tự cho điểm.`, `${s.wait} written answers are not marked yet. Compare them with the model answers and award points.`)}</span><button class="btn s pri" data-a="esJump">${L('Chấm tự luận', 'Mark now')}</button></div>` : `<p class="note mt2">${L(`Đã chấm xong: ${s.got}/${s.max} điểm. Trắc nghiệm ${MCQ_PT} điểm mỗi câu, tự luận theo thang điểm từng câu.`, `All marked: ${s.got} of ${s.max} points. Multiple-choice questions carry ${MCQ_PT} points each.`)}</p>`;
}
function essayReview(a) {
  if (!a.essays?.length) return ''; let last = '';
  return `<h2 class="mt4" id="esr">${L('Phần tự luận', 'Written answers')}</h2><p class="mut mt1" style="max-width:70ch">${L('Bạn tự chấm theo thang điểm bên dưới. Muốn có thêm ý kiến, bấm Nhờ AI chấm để lấy lời nhắn soạn sẵn.', 'Mark your answers with the scale below. For a second opinion, press Ask AI to mark for a ready-made prompt.')}</p>
  ${a.essays.map((e, n) => { const q = byId.get(e.id); if (!q) return ''; const v = q.vignette && q.vignette !== last ? `<details class="vig" ${n ? '' : 'open'}><summary class="b">${L('Tình huống', 'Case')}</summary><div class="mt1">${vtx(q.vignette)}</div></details>` : ''; last = q.vignette; const top = ptOf(e);
    return `<div class="card qcard mt2" id="es-${n}"><div class="row wrapx btw" style="margin-bottom:12px"><div><b>${L('Tự luận', 'Written')} ${n + 1}</b> <span class="mut sm">${esc(topicOf(a.level, q.topic).name)}${e.sec ? ', ' + dur(e.sec) : ''}</span></div><span class="tag ${e.pt === null ? 'warn' : e.pt >= top * .7 ? 'ok' : e.pt >= top / 2 ? 'warn' : 'bad'}">${e.pt === null ? L('Chưa chấm', 'Not marked') : `${e.pt}/${top} ${L('điểm', 'points')}`}</span></div>${v}<div class="stem mt1">${stemOf(q)}</div>
      <div class="grid g2 mt2 esg"><div><p class="b sm">${L('Bài làm của bạn', 'Your response')}</p><div class="esa">${e.txt ? esc(e.txt).replace(/\n/g, '<br>') : `<span class="mut">${L('Bỏ trống', 'Left blank')}</span>`}</div></div><div><p class="b sm">${L('Đáp án mẫu', 'Model answer')}</p><div class="esa ok">${tex(LO(q.model) || LO(q.explanation))}</div></div></div>
      ${q.rubric ? `<p class="b sm mt2">${L('Thang điểm', 'Marking scale')}</p><ul class="esr">${q.rubric.map(([p, vi, en]) => `<li><b class="num">${p}</b> ${tex(L(vi, en))}</li>`).join('')}</ul>` : ''}
      <div class="row wrapx mt2" style="gap:6px"><span class="b sm" id="esl-${n}">${L('Bạn cho mình mấy điểm?', 'Points earned')}</span><span class="row wrapx" role="group" aria-labelledby="esl-${n}" style="gap:6px">${Array.from({ length: top + 1 }, (_, p) => `<button class="btn s ${e.pt === p ? 'on' : ''}" data-a="esPt" data-v="${a.id}|${n}|${p}" aria-pressed="${e.pt === p}">${p}</button>`).join('')}</span>${e.txt ? `<button class="btn s" data-a="esAi" data-v="${a.id}|${n}">${ico('sparkles')}${L('Nhờ AI chấm', 'Ask AI to mark')}</button>` : ''}</div></div>`; }).join('')}`;
}
Object.assign(A, {
  esJump() { const a = $('#esr'); a?.scrollIntoView({ behavior: 'smooth' }); },
  esPt(v) {
    const [id, n, p] = v.split('|'), a = db.attempts.find(x => x.id === id && x.userId === ownerId()), e = a?.essays?.[+n]; if (!e) return;
    e.pt = +p; a.score = scoreMixed(a.items, a.essays).pct; save(); render();
  },
  esAi(v) {
    const [id, n] = v.split('|'), a = db.attempts.find(x => x.id === id && x.userId === ownerId()), e = a?.essays?.[+n], q = e && byId.get(e.id); if (!q) return;
    const plainT = s => String(s || '').replace(/\\\$/g, '$');
    aiBox(L('Nhờ AI chấm bài tự luận', 'Ask AI to mark this answer'), `${L('Bạn là giám khảo CFA Level III. Hãy chấm bài tự luận dưới đây theo đúng thang điểm, chỉ cho điểm khi bài làm có nêu ý đó. Nêu số điểm từng ý, ý còn thiếu và một câu trả lời ngắn đạt điểm tối đa. Trả lời bằng tiếng Việt, giữ thuật ngữ tiếng Anh.', 'You are a CFA Level III grader. Mark the answer below strictly to the scale and give credit only for points that are actually made. List the points per item, what is missing, and a short full-credit answer.')}\n\nCASE:\n${plainT(q.vignette)}\n\nQUESTION:\n${plainT(q.stem)}\n\nMARKING SCALE:\n${(q.rubric || []).map(([p, vi, en]) => `${p}: ${en || vi}`).join('\n') || q.points + ' points'}\n\nMODEL ANSWER:\n${plainT(q.model?.en || LO(q.model) || LO(q.explanation))}\n\nMY ANSWER:\n${e.txt}`, '');
  },
  lvMock(v) { ui.level = v; ui.msrc = 'free'; go('mocks'); }
});

/* ---------- Trang Thi thử của Level II, III ---------- */
// Khung đề chuẩn: cho biết đề đủ hai phiên trông thế nào khi chưa có đề nào được đăng
function fullFormat(lv) {
  if (lv === 'cfa1' || paperCount(lv)) return ''; const e = earlyOf(lv), two = lv === 'cfa2' ? [['11 item sets', 44], ['11 item sets', 44]] : [['6 item sets, 5 essay sets', 0], ['5 item sets, 6 essay sets', 0]];
  return `<h2 class="mt4">${L('Đề đầy đủ', 'Full papers')}</h2><div class="pcs mt2"><article class="card pc"><div class="row btw"><h3 class="yn">${CONFIG.levels[lv].name}</h3><span class="tag warn">${L('Đang biên soạn', 'In preparation')}</span></div><p class="mut sm">${lv === 'cfa2' ? L('22 tình huống, 88 câu', '22 item sets, 88 questions') : L('11 tình huống trắc nghiệm, 11 bộ tự luận', '11 item sets, 11 essay sets')}, ${hm(264)}</p>${two.map(([t, n], i) => `<div class="ps off"><div class="grow"><b>${L('Phiên', 'Session')} ${i + 1}</b><span class="sm" style="display:block">${t}${n ? `, ${n} ${L('câu', 'questions')}` : ''}, 132 ${L('phút', 'minutes')}</span></div></div>`).join('')}
    ${e?.left ? `<div class="pf"><span class="sm">${L(`Giữ giá ${vnd(e.price)}, chưa thu tiền bây giờ.`, `Hold the ${vnd(e.price)} price, nothing to pay now.`)}</span><button class="btn s pri" data-a="early" data-v="${lv}">${L('Đăng ký sớm', 'Register early')}</button></div>` : ''}</article></div>`;
}

/* ---------- Mẫu Excel cho Level II, Level III ---------- */
A.tplL = async lv => {
  try {
    const X_ = await loadXlsx(), c1 = 'Vela Corp pays a dividend that has just been raised to $2.00. The required return on equity is 9%.\n|Year|Expected EPS|\n|1|4.10|\n|2|4.35|', c2 = 'A pension fund holds $50 million of bonds with a modified duration of 6.0.';
    const g = [['STT', 'Phiên', 'Tình huống', 'Câu hỏi', 'A', 'B', 'C', 'Đáp án', 'Giải thích', 'Giải thích A', 'Giải thích B', 'Giải thích C', 'Topic', 'LOS', 'Điểm'],
      [1, 1, c1, 'If dividends grow at 4% forever, the value of one share is closest to:', '$22.22', '$40.00', '$41.60', 'C', '', 'Sai. Chia 2,00 cho 9%, bỏ qua tăng trưởng.', 'Sai. Dùng D0 thay vì D1.', 'Đúng. 2,00 × 1,04 / (0,09 − 0,04) = 41,60.', lv === 'cfa2' ? 'Equities' : 'Portfolio Construction', 'Gordon growth', ''],
      [2, 1, c1, 'If the required return rises, the value of one share will most likely:', 'fall.', 'rise.', 'not change.', 'A', 'Suất chiết khấu tăng thì giá trị giảm.', '', '', '', lv === 'cfa2' ? 'Equities' : 'Portfolio Construction', 'Gordon growth', ''],
      ...(lv === 'cfa3' ? [[3, 2, c2, 'Calculate the change in value if yields rise by 0.50%. Show your calculations. (4 points)', '', '', '', '', '−6,0 × 0,50% = −3,0%. 50 triệu × −3,0% = −1,5 triệu.', '', '', '', 'Portfolio Construction', 'Duration', 4]] : [[3, 2, c2, 'If yields rise by 0.50%, the change in value is closest to:', '−$3.0 million.', '−$1.5 million.', '$1.5 million.', 'B', '50 triệu × −6,0 × 0,50% = −1,5 triệu.', '', '', '', 'Fixed Income', 'Duration', '']])];
    const ws = X_.utils.aoa_to_sheet(g), wb = X_.utils.book_new(); ws['!cols'] = [5, 7, 55, 55, 18, 18, 18, 9, 40, 30, 30, 30, 26, 18, 7].map(wch => ({ wch })); X_.utils.book_append_sheet(wb, ws, 'Câu hỏi');
    const h = X_.utils.aoa_to_sheet([['Cột', 'Cách điền'], ['Phiên', lv === 'cfa2' ? '1 hoặc 2. Mỗi phiên 11 tình huống, 44 câu.' : '1 hoặc 2. Phiên có 6 tình huống trắc nghiệm và 5 bộ tự luận, phiên kia ngược lại.'], ['Tình huống', 'Các câu chung tình huống dán cùng một đoạn văn. Bảng viết mỗi hàng một dòng: |Cột 1|Cột 2|'], ['Topic', topics(lv).filter(t => t.weight[1]).map(t => t.name).join('; ')], ...(lv === 'cfa3' ? [['Câu tự luận', 'Để trống A, B, C và Đáp án. Ghi đáp án mẫu vào Giải thích, số điểm vào Điểm.']] : [])]); h['!cols'] = [{ wch: 18 }, { wch: 110 }]; X_.utils.book_append_sheet(wb, h, 'Hướng dẫn');
    X_.writeFile(wb, `mau-de-${lv === 'cfa2' ? 'level-2' : 'level-3'}.xlsx`);
  } catch (e) { toast(e.message); }
};