'use strict';
/* ================= HỌC CÙNG AI =================
   Phần phân tích và chiến lược tính ngay trên máy từ kết quả làm bài, không dùng AI.
   Phần hỏi đáp soạn sẵn câu hỏi để học viên dán vào ChatGPT, Gemini hoặc Claude của mình.
   Website không có máy chủ nên không đặt khóa API ở đây. */

/* ---------- Dữ liệu ---------- */
const dayKey = t => day0(t);
function streak() {
  const d = new Set(myAttempts().map(a => dayKey(a.finishedAt))), prev = t => day0(t - 36e5); let t = day0(Date.now()), n = 0;
  if (!d.has(t)) t = prev(t);
  while (d.has(t)) { n++; t = prev(t); }
  return n;
}
function dailyQ(lv) { // mỗi ngày một câu, mọi học viên cùng câu
  const l = bank.filter(q => q.level === lv && q.is_free && !q.exam && !q.vignette && q.topic !== 'other').sort((a, b) => (a.id < b.id ? -1 : 1)); if (!l.length) return null;
  const d = new Date(); return l[(Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) * 7) % l.length];
}
// Thói quen làm bài khiến mất điểm. Chỉ nêu khi có đủ câu để so sánh
function habits(lv) {
  const at = myAttempts(lv), items = at.flatMap(a => a.items), done = items.filter(i => i.c !== null), acc = l => pct(l.filter(i => i.ok).length, l.length), out = [], all = acc(done);
  if (done.length < 20) return { out, n: done.length };
  const fast = done.filter(i => i.sec > 0 && i.sec < 30), slow = done.filter(i => i.sec > 120), blank = at.filter(a => a.mode === 'mock').flatMap(a => a.items).filter(i => i.c === null);
  if (fast.length >= 8 && acc(fast) < all - 5) out.push([L('Trả lời quá nhanh', 'Answering too fast'), L(`${fast.length} câu làm dưới 30 giây chỉ đúng ${acc(fast)}%, trong khi trung bình của bạn là ${all}%.`, `${fast.length} answers under 30 seconds were ${acc(fast)}% correct, against ${all}% overall.`), L('Trước khi chọn, đọc lại từ "most", "least", "except" và đơn vị của số liệu.', 'Before choosing, re-read "most", "least", "except" and the units.')]);
  if (slow.length >= 8 && acc(slow) < all - 5) out.push([L('Mắc kẹt ở câu khó', 'Getting stuck'), L(`${slow.length} câu tốn hơn 2 phút nhưng chỉ đúng ${acc(slow)}%.`, `${slow.length} questions took over 2 minutes, yet ${acc(slow)}% were correct.`), L('Tới 90 giây mà chưa ra thì chọn tạm, cắm cờ rồi đi tiếp.', 'At 90 seconds, pick an answer, flag it and move on.')]);
  if (blank.length >= 3) out.push([L('Bỏ trống câu', 'Leaving blanks'), L(`Bạn để trống ${blank.length} câu trong các bài thi thử.`, `You left ${blank.length} mock questions blank.`), L('CFA không trừ điểm câu sai. Để dành 5 phút cuối để chọn hết câu còn trống.', 'There is no penalty for wrong answers. Keep 5 minutes to fill every blank.')]);
  const long = at.filter(a => a.mode === 'mock' && a.items.length >= 60), a1 = [], a3 = [];
  for (const a of long) for (const s of new Set(a.items.map(i => i.s))) { const l = a.items.filter(i => i.s === s), k = Math.floor(l.length / 3); a1.push(...l.slice(0, k)); a3.push(...l.slice(-k)); }
  if (a1.length >= 20 && acc(a3) < acc(a1) - 8) out.push([L('Đuối sức cuối phiên', 'Fading late in the session'), L(`Một phần ba đầu đúng ${acc(a1)}%, một phần ba cuối chỉ còn ${acc(a3)}%.`, `The first third was ${acc(a1)}% correct, the last third ${acc(a3)}%.`), L('Mỗi tuần làm ít nhất một phiên đủ 90 câu, không dừng giữa chừng.', 'Sit at least one full 90-question session a week without pausing.')]);
  const two = new Map(); for (const a of at.slice().reverse()) for (const i of a.items) if (i.c !== null) { const x = two.get(i.id) || []; x.push(i.ok); two.set(i.id, x); }
  const rep = [...two.values()].filter(x => x.length > 1 && !x.at(-1) && !x.at(-2)).length;
  if (rep >= 3) out.push([L('Sai lặp lại', 'Repeating the same mistakes'), L(`${rep} câu bạn đã làm sai ít nhất hai lần liên tiếp.`, `You missed ${rep} questions at least twice in a row.`), L('Ghi một dòng vì sao sai vào Sổ lỗi sai trước khi làm lại.', 'Write one line on why you missed it in the mistake log before retrying.')]);
  return { out, n: done.length };
}
// Chia giờ học: môn trọng số cao và điểm còn thấp được nhiều giờ hơn
function strategy(lv) {
  const st = Object.fromEntries(byTopic(myAttempts(lv).flatMap(a => a.items)).map(s => [s.id, s])), goal = db.goal[ownerId()], left = goal ? Math.ceil((new Date(goal + 'T00:00') - day0(Date.now())) / 864e5) : null, hw = LS.get('pm2_hw') || 10;
  const l = topics(lv).filter(t => t.weight[1]).map(t => { const s = st[t.id], w = (t.weight[0] + t.weight[1]) / 2, sure = s ? Math.min(1, s.n / 10) : 0, sc = s ? s.score * sure + 50 * (1 - sure) : 50; return { t, w, s, k: w * Math.max(12, 100 - sc) }; }), sum = l.reduce((a, x) => a + x.k, 0);
  const weeks = left > 0 ? Math.max(1, Math.round(left / 7)) : null, mock = weeks ? (weeks >= 10 ? 4 : weeks >= 6 ? 3 : weeks >= 3 ? 2 : 1) : null;
  return { goal, left, hw, weeks, mock: weeks && Math.min(mock, weeks), learn: weeks && Math.max(0, weeks - mock), rows: l.map(x => ({ ...x, h: hw * x.k / sum })).sort((a, b) => b.h - a.h) };
}

/* ---------- Soạn câu hỏi cho AI ---------- */
const AIS = [['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app'], ['Claude', 'https://claude.ai/new']];
const rawQ = (q, o) => [q.vignette ? 'Case: ' + q.vignette : '', q.stem, ...ordOf(q, o).map((i, p) => `${letter(p)}. ${q.options[i].text}`)].filter(Boolean).join('\n').replace(/\\\$/g, '$');
const tutorHead = () => L('Bạn là gia sư CFA Level I, trả lời bằng tiếng Việt, giữ thuật ngữ tiếng Anh. Nếu không chắc điều gì thì nói rõ, không đoán.', 'You are a CFA Level I tutor. If you are unsure of anything, say so instead of guessing.');
function askQ(kind, q, c, o) {
  const m = modOf(q), base = `${tutorHead()}\n\n${rawQ(q, o)}\n\n${L('Đáp án đúng', 'Correct answer')}: ${posL(q, o, q.answer)}.${c !== null && c !== q.answer ? ` ${L('Tôi đã chọn', 'I chose')}: ${posL(q, o, c)}.` : ''}`;
  return `${base}\n\n${{
    why: L('Hãy: 1) giải thích từng bước vì sao đáp án đúng; 2) chỉ ra tôi có thể đã hiểu sai ở đâu; 3) cho một mẹo nhận ra dạng này khi thi; 4) hỏi lại tôi một câu ngắn để kiểm tra tôi đã hiểu.', 'Please: 1) explain step by step why the answer is correct; 2) show where my thinking may have gone wrong; 3) give one tip to recognise this type; 4) ask me one short check question.'),
    more: L(`Hãy soạn 5 câu trắc nghiệm mới, ba phương án, cùng kiến thức${m ? ` "${m.n}"` : ''}, từ dễ đến khó. Đưa từng câu một, đợi tôi trả lời rồi mới chấm và giải thích.`, `Write 5 new three-option questions on the same idea${m ? ` ("${m.n}")` : ''}, from easy to hard. Give one at a time, wait for my answer, then mark and explain it.`),
    easy: L('Hãy giải thích kiến thức nền của câu này như cho người mới học, bằng một ví dụ đời thường và một ví dụ số.', 'Explain the underlying concept to a beginner, with one everyday example and one numerical example.')
  }[kind]}`;
}
function askAll(kind) {
  const lv = ui.level, items = myAttempts(lv).flatMap(a => a.items), st = byTopic(items).filter(s => s.id !== 'other').map(s => `- ${topicOf(lv, s.id).name} (${topicOf(lv, s.id).weight.join('–')}%): ${s.score}%, ${s.n} ${L('câu', 'questions')}`).join('\n'), d = diagnose(items, lv), mods = d.flatMap(x => x.mods.slice(0, 2)).slice(0, 6).map(x => `- ${x.m.n}: ${x.ok}/${x.n}`).join('\n'), s = strategy(lv), h = habits(lv).out.map(x => `- ${x[1]}`).join('\n');
  const data = `${L('Kết quả luyện tập của tôi theo môn (trọng số đề thi)', 'My results by Topic (exam weight)')}:\n${st || '- ' + L('chưa có', 'none yet')}${mods ? `\n\n${L('Mảng sai nhiều', 'Weak areas')}:\n${mods}` : ''}${h ? `\n\n${L('Thói quen làm bài', 'Test habits')}:\n${h}` : ''}\n\n${s.left > 0 ? L(`Còn ${s.left} ngày tới ngày thi`, `${s.left} days until my exam`) : L('Chưa chốt ngày thi', 'No exam date yet')}, ${L(`mỗi tuần học được ${s.hw} giờ.`, `${s.hw} study hours a week.`)}`;
  return `${tutorHead()}\n\n${data}\n\n${{
    plan: L('Hãy lập lịch học từng tuần, nêu rõ môn nào học trước và vì sao, mỗi buổi làm gì, khi nào thi thử. Nêu cả điều bạn chưa đủ dữ liệu để kết luận.', 'Build a week-by-week schedule: which Topics first and why, what to do in each session and when to sit mocks. State what the data cannot tell you.'),
    errors: L('Hãy phân tích kiểu lỗi tôi hay mắc, xếp theo mức ảnh hưởng tới điểm, và cho mỗi lỗi một bài tập cụ thể để sửa trong tuần này.', 'Analyse my error patterns, rank them by impact on my score and give one concrete exercise for each this week.'),
    quiz: L('Hãy kiểm tra tôi 10 câu trắc nghiệm ba phương án vào đúng các mảng yếu nhất. Đưa từng câu một, đợi tôi trả lời rồi mới chấm và giải thích.', 'Quiz me with 10 three-option questions on my weakest areas. Give one at a time, wait for my answer, then mark and explain it.')
  }[kind]}`;
}
function aiBox(title, text, tabs = '') {
  modal(`${mhead(title)}<p class="mut sm">${L('Bấm một trợ lý bên dưới. Câu hỏi được sao chép sẵn, bạn chỉ cần dán vào ô chat (Ctrl + V) rồi gửi. Nội dung không chứa tên hay email của bạn.', 'Choose an assistant below. The prompt is copied, so just paste it into the chat (Ctrl + V) and send. It does not include your name or email.')}</p>${tabs}<textarea id="ai-t" class="fld mt2" style="min-height:220px;font-size:.88rem" spellcheck="false" aria-label="${L('Nội dung gửi AI', 'Prompt')}">${esc(text)}</textarea><div class="row wrapx mt2">${AIS.map(([n], i) => `<button class="btn ${i ? '' : 'pri'}" data-a="aiGo" data-v="${i}">${L('Mở', 'Open')} ${n}</button>`).join('')}<button class="btn" data-a="aiGo" data-v="copy">${ico('copy')}${L('Chỉ sao chép', 'Copy only')}</button></div><p class="mut sm mt2">${L('AI có thể tính sai hoặc nhầm quy định. Hãy đối chiếu với lời giải trên PassM Edu và giáo trình.', 'AI can miscalculate or misstate rules. Check it against the solutions here and your curriculum.')}</p>`, 640);
}
let AIQ = null;
const aiTabs = () => `<div class="row wrapx mt2" style="gap:6px">${[['why', L('Vì sao sai, vì sao đúng', 'Why right or wrong')], ['easy', L('Giảng lại từ đầu', 'Teach the basics')], ['more', L('Cho 5 câu tương tự', '5 similar questions')]].map(([k, t]) => `<button class="btn s ${AIQ.k === k ? 'on' : ''}" data-a="aiKind" data-v="${k}" aria-pressed="${AIQ.k === k}">${t}</button>`).join('')}</div>`;

/* ---------- Trang Học cùng AI ---------- */
function coachPage() {
  const lv = ui.level, items = myAttempts(lv).flatMap(a => a.items), stats = byTopic(items), rd = readiness(stats, lv), h = habits(lv), s = strategy(lv), d = diagnose(items, lv), dq = dailyQ(lv), did = dq && myAttempts(lv).some(a => dayKey(a.finishedAt) === day0(Date.now()) && a.items.some(i => i.id === dq.id)), sk = streak(), due = dueQs(lv).length, pro = isPro(lv, 'any');
  const head = `<div class="row wrapx btw"><div><h1>${L('Học cùng AI', 'AI study')}</h1><p class="mut mt1">${L('Tìm lỗi sai, biết nên học gì trước, rồi hỏi AI phần chưa hiểu.', 'Find your errors, see what to study first, then ask AI about the rest.')}</p></div>${levelTabs()}</div>`;
  const today = `<div class="grid g3 mt3"><div class="card tdy"><h3>${L('Câu hỏi hôm nay', 'Question of the day')}</h3><p class="mut sm">${dq ? (did ? L('Bạn đã làm câu hôm nay. Mai có câu mới.', 'Done for today. A new one arrives tomorrow.') : esc(topicOf(lv, dq.topic).name)) : L('Chưa có câu phù hợp.', 'None available.')}</p><button class="btn s ${did || !dq ? '' : 'pri'}" data-a="dailyGo" ${dq ? '' : 'disabled'}>${did ? L('Làm lại', 'Try again') : L('Làm câu này', 'Answer it')}</button></div>
    <div class="card tdy"><h3>${L('Chuỗi ngày học', 'Study streak')}</h3><p class="num" style="font-size:1.7rem;font-weight:800;margin:0">${sk} ${L('ngày', sk === 1 ? 'day' : 'days')}</p><p class="mut sm">${sk ? L('Làm ít nhất một bài mỗi ngày để giữ chuỗi.', 'Finish one session a day to keep it.') : L('Hoàn thành một bài hôm nay để bắt đầu.', 'Finish a session today to start.')}</p></div>
    <div class="card tdy"><h3>${L('Mức sẵn sàng', 'Readiness')}</h3><p class="num" style="font-size:1.7rem;font-weight:800;margin:0">${rd ? rd.score + '%' : '–'}</p><p class="mut sm">${rd ? L(`Tính theo trọng số, từ các môn chiếm ${rd.cover}% đề. Đây là ước lượng, không phải dự báo đỗ.`, `Weighted, from Topics covering ${rd.cover}% of the exam. An estimate, not a pass prediction.`) : L('Cần kết quả làm bài để tính.', 'Needs some results first.')}</p></div></div>`;
  const wait = `<div class="card mt2"><h2>${L('Lỗi sai của bạn', 'Your errors')}</h2><p class="mut mt1">${L(`Cần khoảng 20 câu đã làm để nhận ra kiểu lỗi. Bạn đã làm ${h.n} câu.`, `About 20 answers are needed to spot patterns. You have ${h.n}.`)}</p><button class="btn pri mt2" data-a="go" data-v="mocks">${L('Làm Mini-Mock 20 câu', 'Take the 20-question Mini-Mock')}</button></div>`;
  const errs = h.n < 20 ? wait : `<div class="card mt2"><h2>${L('Lỗi sai của bạn', 'Your errors')}</h2>${h.out.length ? h.out.map(([t, a, b]) => `<div class="hb"><b>${t}</b><p>${a}</p><p class="mut">${b}</p></div>`).join('') : `<p class="mt1">${L('Chưa thấy thói quen làm bài nào gây mất điểm rõ rệt.', 'No clear habit is costing you marks.')}</p>`}
    ${d.length ? `<h3 class="mt3">${L('Môn đang làm mất nhiều điểm nhất', 'Topics costing you the most')}</h3>${d.slice(0, pro ? 4 : 1).map(x => `<div class="hb row wrapx btw"><span class="grow" style="min-width:210px"><b>${topicOf(lv, x.id).name}</b><span class="mut sm" style="display:block">${L(`Đúng ${x.ok}/${x.n} câu.`, `${x.ok} of ${x.n} correct.`)} ${x.mods[0] ? L(`Yếu nhất ở ${x.mods[0].m.n}.`, `Weakest: ${x.mods[0].m.n}.`) : ''}</span></span><button class="btn s" data-a="${x.mods[0] ? 'drillM' : 'drill'}" data-v="${x.mods[0] ? x.mods[0].m.id : lv + '/' + x.id}">${L('Luyện ngay', 'Drill now')}</button></div>`).join('')}` : ''}
    <div class="row wrapx mt3"><button class="btn" data-a="go" data-v="dashboard/weak">${L('Xem phân tích từng môn', 'Full Topic analysis')}</button><button class="btn" data-a="go" data-v="dashboard/mistakes">${L('Mở Sổ lỗi sai', 'Open mistake log')}</button>${due ? `<button class="btn" data-a="dueGo">${L(`Ôn ${Math.min(20, due)} câu đến hạn`, `Review ${Math.min(20, due)} due`)}</button>` : ''}</div></div>`;
  const plan = `<div class="card mt2"><div class="row wrapx btw"><h2>${L('Chiến lược học', 'Study strategy')}</h2><div class="row wrapx" style="gap:10px"><label class="row sm" style="gap:8px">${L('Ngày thi', 'Exam date')}<input type="date" class="fld" style="width:auto" value="${s.goal || ''}" data-c="goalQ"></label><label class="row sm" style="gap:8px">${L('Giờ mỗi tuần', 'Hours a week')}<select class="fld" style="width:auto" data-c="hw">${opt([5, 8, 10, 15, 20, 30].map(x => [x, x]), s.hw)}</select></label></div></div>
    <p class="mt2">${s.left > 0 ? (s.learn ? L(`Còn ${s.left} ngày. Dành ${s.learn} tuần đầu học và luyện theo môn, ${s.mock} tuần cuối thi thử đủ hai phiên và sửa lỗi.`, `${s.left} days left. Spend the first ${s.learn} weeks on Topics, then ${s.mock} on full mocks and error review.`) : L(`Còn ${s.left} ngày. Tập trung thi thử, ôn câu sai và công thức, không mở thêm phần mới.`, `${s.left} days left. Focus on mocks, mistakes and formulas rather than new material.`)) : L('Đặt ngày thi để biết nên dành bao nhiêu tuần học và bao nhiêu tuần thi thử.', 'Set your exam date to split the weeks between study and mocks.')}</p>
    <p class="mut sm mt1">${L('Giờ mỗi tuần được chia theo trọng số đề thi và điểm hiện tại. Môn chưa làm hoặc làm ít được tính ở mức trung bình.', 'Weekly hours follow exam weight and your scores. Topics with little data count as average.')}</p>
    <div class="mt2">${s.rows.map(x => `<div class="tb"><span><button class="link" style="text-align:left" data-a="go" data-v="learn/${lv}/${x.t.id}">${x.t.name}</button></span><span class="trk"><b class="c-blue" style="width:${pct(x.h, s.rows[0].h)}%"></b></span><b class="num">${x.h.toFixed(1)}h</b><span class="mut sm">${x.s ? L(`đang ${x.s.score}%`, `now ${x.s.score}%`) : L('chưa làm', 'not started')}</span></div>`).join('')}</div>
    <button class="btn mt2" data-a="planNew">${ico('calendar-check')}${L('Lập kế hoạch 7 ngày', 'Make a 7-day plan')}</button></div>`;
  const ask = `<div class="card mt2"><h2>${L('Hỏi AI', 'Ask AI')}</h2><p class="mut mt1" style="max-width:70ch">${L('PassM Edu soạn sẵn câu hỏi kèm kết quả của bạn. Bạn dán vào ChatGPT, Gemini hoặc Claude bằng tài khoản của mình, dùng bản miễn phí cũng được.', 'PassM Edu writes the prompt with your results. Paste it into ChatGPT, Gemini or Claude with your own account. Free versions work.')}</p><div class="grid g3 mt2">${[['errors', L('Phân tích lỗi sai', 'Analyse my errors'), L('Vì sao mất điểm và cách sửa trong tuần này.', 'Why you lose marks and how to fix it this week.')], ['plan', L('Lập lịch học chi tiết', 'Build a detailed schedule'), L('Từng tuần, từng buổi, tới ngày thi.', 'Week by week until your exam.')], ['quiz', L('Kiểm tra vấn đáp', 'Quiz me'), L('10 câu mới vào đúng phần bạn đang yếu.', '10 new questions on your weak areas.')]].map(([k, t, x]) => `<button class="card stp" data-a="aiAll" data-v="${k}"><b>${t}</b><span class="mut sm">${x}</span></button>`).join('')}</div><p class="mut sm mt2">${L('Muốn hỏi về một câu cụ thể, bấm Hỏi AI ngay dưới lời giải của câu đó.', 'To ask about one question, press Ask AI under its solution.')}</p></div>`;
  return head + today + errs + plan + ask;
}
Object.assign(A, {
  dailyGo() { const q = dailyQ(ui.level); if (q) startPractice([q], 'tutor', L('Câu hỏi hôm nay', 'Question of the day')); },
  askAI(v) { const [id, c, o] = v.split('|'), q = byId.get(id); if (!q) return; AIQ = { id, c: c === '' ? null : +c, o: o ? o.split(',').map(Number) : undefined, k: 'why' }; A.aiKind('why'); },
  aiKind(k) { if (!AIQ) return; AIQ.k = k; aiBox(L('Hỏi AI về câu này', 'Ask AI about this question'), askQ(k, byId.get(AIQ.id), AIQ.c, AIQ.o), aiTabs()); },
  aiAll(k) { aiBox({ errors: L('Phân tích lỗi sai', 'Analyse my errors'), plan: L('Lập lịch học chi tiết', 'Build a detailed schedule'), quiz: L('Kiểm tra vấn đáp', 'Quiz me') }[k], askAll(k)); },
  async aiGo(v) {
    const e = $('#ai-t'), a = AIS[v], w = navigator.clipboard?.writeText(e.value); let ok = false;
    try { await w; ok = !!w; } catch (x) { e.select(); ok = document.execCommand('copy'); }
    toast(ok ? L('Đã sao chép. Dán vào ô chat bằng Ctrl + V.', 'Copied. Paste it into the chat with Ctrl + V.') : L('Trình duyệt chặn sao chép. Hãy bôi đen nội dung rồi nhấn Ctrl + C.', 'Copying is blocked. Select the text and press Ctrl + C.'));
    if (ok && a) window.open(a[1], '_blank', 'noopener');
  }
});
Object.assign(C, {
  goalQ(e) { if (e.value) db.goal[ownerId()] = e.value; else delete db.goal[ownerId()]; save(); render(); },
  hw(e) { LS.set('pm2_hw', +e.value); render(); }
});
