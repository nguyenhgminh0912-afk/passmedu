'use strict';
/* ================= KHO ĐỀ TRÊN MÁY =================
   Đề và câu hỏi đã nhập nằm trong IndexedDB, mỗi đề một bản ghi { id, e, qs }, nên không bị giới hạn 5 MB của localStorage.
   Mỗi lần lưu chỉ ghi những đề có thay đổi: hai tab mở cùng lúc không xóa đề của nhau.
   Trình duyệt chặn IndexedDB thì mọi thứ vẫn lưu trong localStorage như trước. */
const Store = {
  ready: false, dirty: new Set(), sig: new Map(), job: Promise.resolve(true), ch: null,
  open() {
    return this.p ||= new Promise((ok, no) => {
      const r = indexedDB.open(dk('pm2_exams'), 1); r.onupgradeneeded = () => r.result.createObjectStore('e', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => { this.p = null; no(r.error); };
    });
  },
  async run(mode, fn) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction('e', mode), r = fn(t.objectStore('e')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || Error('IndexedDB')); }); },
  all() { return this.run('readonly', s => s.getAll()); },
  group: q => q?.exam || 'loose',
  fill(recs) { // đưa các bản ghi vào db, theo dõi thay đổi của db.custom
    const exams = [], custom = {}; for (const r of recs) if (!r.id.startsWith('_')) { if (r.e) exams.push(r.e); for (const q of r.qs) custom[q.id] = q; }
    db.exams = exams.sort((a, b) => (a.ts || 0) - (b.ts || 0)); this.sig = new Map(db.exams.map(e => [e.id, JSON.stringify(e)])); this.watch(custom);
  },
  watch(custom) {
    const mark = q => this.dirty.add(this.group(q));
    db.custom = new Proxy(custom, { set(t, k, v) { if (t[k]) mark(t[k]); t[k] = v; mark(v); return true; }, deleteProperty(t, k) { if (t[k]) mark(t[k]); delete t[k]; return true; } });
  },
  async load() {
    const oldE = db.exams || [], oldQ = db.custom || {}; db.exams = oldE; db.custom = oldQ;
    try {
      const wait = new Promise((_, no) => setTimeout(() => no(Error('timeout')), 6000)), recs = await Promise.race([this.all(), wait]);
      const n = Object.keys(oldQ).length;
      if (oldE.length || n) { // chuyển dữ liệu cũ sang kho mới, giữ một bản sao nguyên trạng, và chỉ dọn chỗ cũ khi đã đọc lại đủ
        const by = new Map(recs.map(r => [r.id, { ...r, qs: [...r.qs || []] }])), at = id => { if (!by.has(id)) by.set(id, { id, e: null, qs: [] }); return by.get(id); };
        const g = {}; for (const q of Object.values(oldQ)) (g[this.group(q)] ||= []).push(q);
        for (const e of oldE) at(e.id).e = e; for (const [k, qs] of Object.entries(g)) { const r = at(k), ids = new Set(qs.map(q => q.id)); r.qs = [...r.qs.filter(q => !ids.has(q.id)), ...qs]; }
        if (!by.has('_legacy')) by.set('_legacy', { id: '_legacy', qs: [], raw: JSON.stringify({ exams: oldE, custom: oldQ }) });
        await this.run('readwrite', s => { for (const r of by.values()) s.put(r); });
        const back = await this.all(), have = new Set(back.flatMap(r => (r.id.startsWith('_') ? [] : r.qs.map(q => q.id)))), ex = new Set(back.filter(r => r.e).map(r => r.id));
        if (!oldE.every(e => ex.has(e.id)) || !Object.keys(oldQ).every(k => have.has(k))) throw Error('verify');
        this.fill(back); this.ready = true; save();
      } else { this.fill(recs); this.ready = true; }
      this.listen();
    } catch (e) { console.warn('store', e); this.ready = false; }
  },
  sync() { // gọi trong save(): ghi những đề vừa thay đổi
    const now = new Set(); for (const e of db.exams) { now.add(e.id); const s = JSON.stringify(e); if (this.sig.get(e.id) !== s) { this.sig.set(e.id, s); this.dirty.add(e.id); } }
    for (const id of [...this.sig.keys()]) if (!now.has(id)) { this.sig.delete(id); this.dirty.add(id); }
    if (!this.dirty.size) return; const keys = [...this.dirty]; this.dirty.clear();
    const g = Object.fromEntries(keys.map(k => [k, []])); for (const q of Object.values(db.custom)) g[this.group(q)]?.push(q);
    const recs = keys.map(k => ({ id: k, e: db.exams.find(e => e.id === k) || null, qs: g[k] }));
    this.job = this.job.then(() => this.run('readwrite', s => { for (const r of recs) r.e || r.qs.length ? s.put(r) : s.delete(r.id); })).then(() => { this.ch?.postMessage('exams'); return true; }, e => { console.warn('store', e); for (const k of keys) { this.dirty.add(k); this.sig.delete(k); } toast(L('Không lưu được đề: ổ đĩa đã đầy hoặc trình duyệt chặn lưu trữ.', 'Could not save the paper: the disk is full or storage is blocked.')); return false; });
  },
  flush() { return this.ready ? this.job : Promise.resolve(true); },
  listen() { // tab khác vừa lưu hoặc đăng đề thì tab này lấy danh sách mới
    if (this.ch || !window.BroadcastChannel) return; this.ch = new BroadcastChannel(dk('pm2_exams'));
    this.ch.onmessage = async m => {
      if (X.s) return; if (m.data === 'papers') await loadPapers(); else { await this.job; if (this.dirty.size) return; this.fill(await this.all()); buildBank(); }
      if (!IM && !$('#dlg').open && (parts()[0] === 'mocks' || parts()[1] === 'publish')) render();
    };
  }
};
// Bỏ một đề vừa lưu dở (khi máy hết chỗ)
function dropExam(id) { db.exams = db.exams.filter(e => e.id !== id); for (const k of Object.keys(db.custom)) if (db.custom[k].exam === id) delete db.custom[k]; save(); buildBank(); }
