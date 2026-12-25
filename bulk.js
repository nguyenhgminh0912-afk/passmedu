'use strict';
/* ================= ĐĂNG NHIỀU ĐỀ MỘT LƯỢT =================
   Chọn nhiều file, hệ thống đọc lần lượt, tự ghép Session 1 với Session 2, rồi lưu và đăng cùng lúc. */
let BQ = [];
const RX_SES = /(?:[ _\-.]+|(?<=\d)|^)(?:session|phiên|phien|ses|ss|s)[ _\-.]*([12])(?!\d)/i;
const noExt = s => s.normalize('NFC').replace(/\.[^.]+$/, '');
const paperName = s => noExt(s).replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
function bulkGroups(files) {
  const out = [], open = new Map();
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const n = noExt(f.name), m = n.match(RX_SES), base = m && n.replace(m[0], ' '), k = m && plain(base).replace(/\s+/g, ' ').trim(), g = m && open.get(k);
    if (g && !g.s.has(m[1])) { g.files.push(f); g.s.add(m[1]); g.name = paperName(base + '.x'); if (m[1] === '1') g.files.reverse(); continue; }
    const x = { files: [f], s: new Set(m ? [m[1]] : []), name: paperName(f.name) }; out.push(x); if (m) open.set(k, x);
  }
  return out;
}
const bulkBad = x => (x.im ? x.im.qs.filter(issue).length : 0);
const bulkAsk = x => (x.im ? topicTodo(x.im) : 0); // số câu cần xác nhận môn
const bulkOk = x => x.st === 'ok' && x.im.qs.length > 0 && !bulkBad(x) && !bulkAsk(x) && x.im.name.trim();
const bulkDup = x => allExams().some(e => plain(e.name).trim() === plain(x.im.name).trim());
const bulkSel = () => BQ.filter(x => x.on && bulkOk(x));
async function bulkRead(groups, level) {
  if (!isAdmin()) return;
  const add = groups.map(g => ({ id: uid('b'), files: g.files, ans: g.ans || [], name: g.name, level, st: 'wait', im: null, on: true, aud: 'pro', err: '', py: ui.impY })); BQ.push(...add); go('import');
  const paint = () => { if (parts()[0] === 'import' && !IM && !/INPUT|SELECT/.test(document.activeElement?.tagName)) render(); };
  for (const x of add) {
    if (!BQ.includes(x)) continue; x.st = 'read'; paint();
    try {
      const st = t => { x.msg = t; const e = $(`[data-bq="${x.id}"]`); if (e) e.textContent = t; }, { r, level: lv } = await readFit(async v => readGroup(x.files, x.ans, v, st), level), keep = IM; x.level = lv;
      try { finish(r, lv, x.files[0], x.name + '.' + x.files[0].name.split('.').pop(), x.py); x.im = IM; } finally { IM = keep; }
      x.im.name = x.name; x.im.bulk = x.id; x.st = 'ok'; x.on = !bulkDup(x);
    } catch (e) { console.warn(e); x.st = 'bad'; x.err = e.message; }
    await new Promise(r => setTimeout(r)); paint();
  }
  if (parts()[0] === 'import' && !IM) render();
}
function bulkRow(x, i) {
  const del = `<button type="button" class="btn ic" data-a="bqDel" data-v="${x.id}" aria-label="${L('Bỏ khỏi danh sách', 'Remove from the list')} ${esc(x.name)}">${ico('x')}</button>`;
  if (x.st !== 'ok') return `<div class="bq"><span></span><div class="grow"><b style="overflow-wrap:anywhere">${esc(x.name)}</b><p class="sm ${x.st === 'bad' ? 'err' : 'mut'}" data-bq="${x.id}">${x.st === 'bad' ? esc(x.err) : x.st === 'read' ? esc(x.msg || L('Đang đọc…', 'Reading…')) : L('Đang chờ', 'Waiting')}</p></div>${del}</div>`;
  const m = x.im, bad = bulkBad(x), tq = bulkAsk(x), no = m.qs.filter(q => !exOf(q)).length, dup = bulkDup(x), nx = BQ[i + 1], join = !m.pk && !m.two && nx?.st === 'ok' && !nx.im.two && nx.level === x.level;
  return `<div class="bq"><input type="checkbox" data-c="bqOn" data-v="${x.id}" ${x.on && bulkOk(x) ? 'checked' : ''} ${bulkOk(x) ? '' : 'disabled'} aria-label="${L('Chọn đề', 'Select')} ${esc(m.name)}">
    <div class="grow"><input class="fld" value="${esc(m.name)}" data-i="bqName" data-v="${x.id}" aria-label="${L('Tên đề', 'Name')}"><p class="sm mut mt1">${CONFIG.levels[m.level].name}, ${m.qs.length} ${L('câu', 'questions')}, ${m.two ? L('hai phiên', 'two sessions') : L('một phiên', 'one session')}, ${m.min} ${L('phút mỗi phiên', 'minutes each')}</p>
      <p class="row wrapx mt1" style="gap:6px">${bad || !m.qs.length ? `<span class="tag bad">${L(`${bad} câu cần sửa`, `${bad} to fix`)}</span>` : tq ? '' : `<span class="tag ok">${L('Sẵn sàng', 'Ready')}</span>`}${tq ? `<span class="tag warn">${L(`${tq} câu cần xác nhận môn`, `${tq} Topics to confirm`)}</span>` : ''}${no ? `<span class="tag warn">${L(`${no} câu thiếu lời giải`, `${no} without a solution`)}</span>` : ''}${dup ? `<span class="tag warn">${L('Trùng tên với đề đã có', 'Same name as an existing paper')}</span>` : ''}</p></div>
    <div class="row wrapx bqs"><select class="fld" data-c="bqSet" data-v="${x.id}" aria-label="${L('Phần đề', 'Set')}">${setOpts(m.set, m.pk)}</select><select class="fld" data-c="bqAud" data-v="${x.id}" aria-label="${L('Ai được làm', 'Who can take it')}">${opt([['pro', L('Học viên đã mua', 'Buyers')], ['free', L('Miễn phí', 'Free')]], x.aud)}</select><button type="button" class="btn s ${bad || tq ? 'pri' : ''}" data-a="bqEdit" data-v="${x.id}">${bad ? L('Sửa câu lỗi', 'Fix') : tq ? L('Xác nhận môn', 'Confirm Topics') : L('Xem lại', 'Check')}</button>${join ? `<button type="button" class="btn s" data-a="bqJoin" data-v="${x.id}">${L('Ghép với đề dưới', 'Join with next')}</button>` : ''}${del}</div></div>`;
}
function bulkPage() {
  const busy = BQ.some(x => x.st === 'wait' || x.st === 'read'), n = bulkSel().length, fix = BQ.filter(x => x.st === 'ok' && !bulkOk(x)).length, dead = BQ.filter(x => x.st === 'bad').length, done = BQ.filter(x => x.st === 'ok' || x.st === 'bad').length;
  return `<div class="row wrapx btw"><div><h1>${L('Đăng nhiều đề', 'Publish several papers')}</h1><p class="mut mt1" role="status">${busy ? L(`Đang đọc file: xong ${done}/${BQ.length} đề.`, `Reading files: ${done} of ${BQ.length} done.`) : [L(`${BQ.length} đề`, `${BQ.length} papers`), n && L(`${n} đề được chọn`, `${n} selected`), fix && L(`${fix} đề cần sửa`, `${fix} to fix`), dead && L(`${dead} file không đọc được`, `${dead} unreadable`)].filter(Boolean).join(', ') + '.'}</p></div><button class="btn" data-a="bqClear">${L('Bỏ hết, chọn lại', 'Clear and start again')}</button></div>
  ${busy ? `<div class="pbar mt2"><b style="width:${pct(done, BQ.length)}%"></b></div>` : ''}
  <form data-s="bulk" novalidate><div class="card list mt3">${BQ.map(bulkRow).join('')}</div>
  <div class="card mt2"><p class="mut sm">${GHTOKEN && KEYPAIR ? L('Các đề được chọn sẽ được lưu và lên website cùng lúc. Đề đang có trên website được giữ nguyên.', 'Selected papers are saved and published together. Papers already on the site are kept.') : L('Máy này chưa sẵn sàng đăng thẳng. Đề sẽ được lưu, rồi trang Đăng đề hướng dẫn bước tiếp theo.', 'This device is not ready to publish directly. Papers are saved, then the publish page shows the next step.')}</p>
    <p class="err mt1" role="alert"></p><div class="row wrapx mt2"><button class="btn pri" name="go" value="pub" ${n && !busy ? '' : 'disabled'}>${ico('upload')}${GHTOKEN && KEYPAIR ? L(`Lưu và đăng ${n} đề`, `Save and publish ${n}`) : L(`Lưu ${n} đề và sang bước đăng`, `Save ${n}, then publish`)}</button><button class="btn" name="go" value="" ${n && !busy ? '' : 'disabled'}>${L('Chỉ lưu', 'Save only')}</button></div></div></form>`;
}
const bqOf = v => BQ.find(x => x.id === v);
Object.assign(A, {
  bqDel(v) { BQ = BQ.filter(x => x.id !== v); render(); },
  bqClear() { ask(L('Bỏ danh sách này?', 'Clear this list?'), L('Các đề chưa lưu trong danh sách sẽ bị bỏ. File gốc trên máy bạn vẫn còn.', 'Unsaved papers in the list are dropped. Your original files are kept.'), L('Bỏ danh sách', 'Clear'), () => { BQ = []; IM = null; render(); }, true); },
  bqEdit(v) { const x = bqOf(v); if (!x?.im) return; IM = x.im; IM.tp = bulkBad(x) ? 'bad' : bulkAsk(x) ? 'low' : ''; IM.shown = 40; render(); scrollTo(0, 0); },
  bqJoin(v) {
    const i = BQ.findIndex(x => x.id === v), a = BQ[i], b = BQ[i + 1]; if (!a?.im || !b?.im) return;
    const part = (m, p) => m.qs.map(q => ({ ...q, part: p, page: undefined, v: q.v && { ...q.v, id: `j${p}${q.v.id}` } })), m = a.im;
    a.im = { ...m, qs: [...part(m, 1), ...part(b.im, 2)], two: true, first: m.qs.length, min: Math.max(+m.min, +b.im.min), file: null, showSrc: false, name: paperName(m.name.replace(RX_SES, ' ') + '.x') || m.name };
    a.files = [...a.files, ...b.files]; a.on = !bulkDup(a); BQ.splice(i + 1, 1); render();
  }
});
Object.assign(C, {
  bqOn(e) { bqOf(e.dataset.v).on = e.checked; render(); }, bqSet(e) { bqOf(e.dataset.v).im.set = e.value; }, bqAud(e) { bqOf(e.dataset.v).aud = e.value; }
});
Object.assign(I, { bqName(e) { bqOf(e.dataset.v).im.name = e.value; } });
Object.assign(S, {
  async bulk(d, f, by) {
    if (!isAdmin() || IM) return; const l = bulkSel(); if (!l.length) return err(f, L('Hãy chọn ít nhất một đề sẵn sàng.', 'Select at least one ready paper.'));
    let n = 0, stop = '';
    for (const x of l) {
      const m = x.im, file = m.file; let id; IM = m;
      try { id = saveExam({ name: m.name, min: m.min, first: m.first, set: m.set, aud: x.aud, showSrc: m.showSrc }); } finally { IM = null; }
      if (id && !await Store.flush()) { dropExam(id); id = null; }
      if (!id) { stop = L(`Máy đã hết chỗ sau ${n} đề. Các đề đó đã lưu xong. Hãy dọn bớt ổ đĩa rồi lưu tiếp phần còn lại.`, `This device ran out of space after ${n} papers, which are saved. Free some disk space, then continue.`); break; }
      if (file) try { await Files.put(id, file); } catch (e) { const ex = db.exams.find(z => z.id === id); ex.file = null; ex.showSrc = false; for (const k in db.custom) if (db.custom[k].exam === id) delete db.custom[k].file; save(); }
      if (by === 'pub') ui.pub[id] = true; BQ = BQ.filter(z => z !== x); n++;
    }
    if (!BQ.length) ui.impY = ''; buildBank(); if (stop) { render(); return err($('[data-s=bulk]'), stop); }
    ui.msrc = 'all'; go('admin/publish');
    if (by === 'pub' && GHTOKEN && KEYPAIR) setTimeout(() => A.pubGo(), 300);
    else toast(L(`Đã lưu ${n} đề trên máy này. Đăng lên website để học viên thấy.`, `${n} papers saved on this device. Publish them so students can see them.`));
  }
});
