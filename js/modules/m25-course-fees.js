/* m25 — Course fees: one fee structure per course, used by the course form, the course action menu,
   the course workspace "Fees" tab, the "Course Fees" sub-menu and the counselling wizard. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const esc = RV.esc; const ic = RV.icon;
  const inr = (n) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
  const fees = (RV.fees = RV.fees || {});

  /* fee structure of a course; courses saved before fees existed get a default from their duration */
  fees.get = (c) => {
    if (c && c.fee && typeof c.fee === 'object') return c.fee;
    const hours = (c && c.hours) || 40;
    return { total: Math.round(hours * 150 / 500) * 500, reg: 1000, gst: 0, inst: 3, disc: 10, from: (c && c.createdOn) || RV.today(), derived: true };
  };
  fees.gstAmt = (f) => Math.round((+f.total || 0) * (+f.gst || 0) / 100);
  fees.net = (c) => { const f = fees.get(c); return (+f.total || 0) + fees.gstAmt(f); };

  const FIELDS = [
    { type: 'section', label: 'Course fees' },
    { key: 'feeTotal', label: 'Course fee (₹)', type: 'number', min: 0, required: true },
    { key: 'feeReg', label: 'Registration / admission fee (₹)', type: 'number', min: 0, hint: 'Part of the course fee, collected at joining.' },
    { key: 'feeGst', label: 'GST (%)', type: 'number', min: 0, max: 28 },
    { key: 'feeInst', label: 'Max instalments', type: 'number', min: 1, max: 24 },
    { key: 'feeDisc', label: 'Max discount (%)', type: 'number', min: 0, max: 100 },
    { key: 'feeFrom', label: 'Effective from', type: 'date' }];
  fees.fields = () => FIELDS.map((f) => Object.assign({}, f));

  fees.toForm = (v, rec) => { const f = fees.get(rec || { hours: v.hours }); v.feeTotal = f.total; v.feeReg = f.reg; v.feeGst = f.gst; v.feeInst = f.inst; v.feeDisc = f.disc; v.feeFrom = f.from; };
  /* pull the fee values out of a submitted course form so they are not saved as loose fields */
  fees.take = (v) => { const o = { total: +v.feeTotal || 0, reg: +v.feeReg || 0, gst: +v.feeGst || 0, inst: Math.max(1, +v.feeInst || 1), disc: +v.feeDisc || 0, from: v.feeFrom || RV.today() }; ['feeTotal', 'feeReg', 'feeGst', 'feeInst', 'feeDisc', 'feeFrom'].forEach((k) => delete v[k]); return o; };
  fees.check = (o) => (o.reg > o.total ? 'Registration fee cannot be more than the course fee.' : '');
  fees.set = (c, o, why) => {
    const old = c.fee && typeof c.fee === 'object' ? c.fee : null;
    const same = old && ['total', 'reg', 'gst', 'inst', 'disc', 'from'].every((k) => old[k] === o[k]);
    if (same) return;
    c.fee = { total: o.total, reg: o.reg, gst: o.gst, inst: o.inst, disc: o.disc, from: o.from };
    c.feeLog = c.feeLog || [];
    c.feeLog.unshift({ at: RV.stamp(), by: RV.me().id, total: o.total, reg: o.reg, gst: o.gst, inst: o.inst, disc: o.disc, from: o.from, was: old ? old.total : null, why: why || '' });
    RV.audit('courses', 'Fee updated', `${c.code}: ${old ? inr(old.total) + ' → ' : ''}${inr(o.total)}`);
  };

  fees.editModal = (c, after) => {
    const vals = {}; fees.toForm(vals, c);
    UI.formModal({ title: 'Course fees — ' + c.name, subtitle: c.id + ' · ' + c.code, size: 'sm', fields: fees.fields().filter((f) => f.type !== 'section').concat([{ key: 'why', label: 'Reason for change', span: 2 }]), values: vals,
      validate: (v) => fees.check(fees.take(Object.assign({}, v))),
      submit: 'Save fees',
      onSubmit: (v) => { const why = v.why || ''; const o = fees.take(v); fees.set(c, o, why); RV.save(); UI.toast('Course fees saved.'); if (after) after(); } });
  };

  fees.historyModal = (c) => {
    const log = c.feeLog || [];
    UI.modal({ title: 'Fee history — ' + c.name, subtitle: c.id, size: 'md',
      body: log.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>By</th><th class="num">Course fee</th><th class="num">Registration</th><th>GST</th><th>Reason</th></tr></thead><tbody>${log.map((x) => `<tr><td>${RV.fmtDT(x.at)}</td><td>${esc(RV.name('users', x.by))}</td><td class="num">${x.was != null ? `<small class="muted">${inr(x.was)} → </small>` : ''}${inr(x.total)}</td><td class="num">${inr(x.reg)}</td><td>${x.gst}%</td><td>${esc(x.why || '—')}</td></tr>`).join('')}</tbody></table></div>` : UI.empty('clock', 'No fee changes recorded yet'),
      footer: [{ label: 'Close', cls: 'ghost' }] });
  };

  /* "Fees" tab inside the course workspace */
  fees.panel = (p, c, ro, after) => {
    const draw = () => {
      const f = fees.get(c); const gst = fees.gstAmt(f); const can = !ro && RV.can('courses', 'edit') && c.status !== 'Archived'; const log = c.feeLog || [];
      p.innerHTML = `${UI.kv([['Course fee', `<b>${inr(f.total)}</b>`], ['Registration fee', inr(f.reg)], ['GST', f.gst + '% · ' + inr(gst)], ['Payable in total', `<b>${inr(fees.net(c))}</b>`], ['Balance after registration', inr(fees.net(c) - f.reg)], ['Max instalments', f.inst], ['Max discount', f.disc + '%'], ['Effective from', RV.fmtDate(f.from)]])}
        ${f.derived ? `<div class="dv-banner">${ic('info', 16)} No fee has been set for this course yet — the amounts above are a suggested default.</div>` : ''}
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">${log.length ? `<button class="btn ghost" data-fh>${ic('clock', 16)}Fee history</button>` : ''}${can ? `<button class="btn primary" data-fe>${ic('edit', 16)}${f.derived ? 'Set fees' : 'Edit fees'}</button>` : ''}</div>`;
      const fe = RV.$('[data-fe]', p); if (fe) fe.onclick = () => fees.editModal(c, () => { draw(); if (after) after(); });
      const fh = RV.$('[data-fh]', p); if (fh) fh.onclick = () => fees.historyModal(c);
    };
    draw();
  };

  /* "Course Fees" sub-menu page */
  RV.modules.coursefees = {
    render(host) {
      host.innerHTML = UI.head({ num: 4, group: 'Academic Core', title: 'Course Fees', sub: 'Fee structure of every course — used for counselling, enrolment and payments.', actions: UI.scopeNote() }) + '<div id="pnl"></div>';
      const canEdit = () => RV.can('courses', 'edit');
      const rows = () => RV.vis.courses().filter((c) => c.status !== 'Archived' || RV.role() === 'admin');
      UI.dataView(RV.$('#pnl', host), { mod: 'courses', entity: 'courses', noun: 'course', exportName: 'course-fees', searchPlaceholder: 'Search course, code, category…', sort: 'name', deletable: false,
        rows, search: (c) => [c.id, c.name, c.code, c.category].join(' '),
        stats: (rs) => { const t = rs.map((c) => fees.net(c)); const set = rs.filter((c) => c.fee).length; return [{ label: 'Courses', value: rs.length, icon: 'book', tone: 'blue', sub: 'In the catalogue' }, { label: 'Fees set', value: set, icon: 'check', tone: 'green', sub: rs.length - set + ' still on default' }, { label: 'Lowest fee', value: t.length ? inr(Math.min.apply(null, t)) : '—', icon: 'wallet', tone: 'amber', sub: 'Payable' }, { label: 'Highest fee', value: t.length ? inr(Math.max.apply(null, t)) : '—', icon: 'wallet', tone: 'violet', sub: 'Payable' }]; },
        filters: [{ key: 'st', label: 'Lifecycle', all: 'Any status', options: () => RV.opt.list(['Draft', 'Published', 'Archived']), match: (c, v) => c.status === v }, { key: 'set', label: 'Fee', all: 'Any', options: () => [{ v: 'set', l: 'Fee set' }, { v: 'def', l: 'Default (not set)' }], match: (c, v) => (v === 'set' ? !!c.fee : !c.fee) }],
        columns: [{ key: 'name', label: 'Course', sort: (c) => c.name, render: (c) => `<div class="person"><span class="thumb" style="--h:${c.hue}">${esc(c.code)}</span><div><b>${esc(c.name)}</b><small>${esc(c.id)} · ${esc(c.category)}</small></div></div>`, text: (c) => c.name },
          { key: 'total', label: 'Course fee', cls: 'num', sort: (c) => fees.get(c).total, render: (c) => inr(fees.get(c).total) + (c.fee ? '' : ' <small class="muted">default</small>'), text: (c) => fees.get(c).total },
          { key: 'reg', label: 'Registration', cls: 'num', render: (c) => inr(fees.get(c).reg), text: (c) => fees.get(c).reg },
          { key: 'gst', label: 'GST', cls: 'num', render: (c) => fees.get(c).gst + '%', text: (c) => fees.get(c).gst },
          { key: 'net', label: 'Payable', cls: 'num', sort: (c) => fees.net(c), render: (c) => `<b>${inr(fees.net(c))}</b>`, text: (c) => fees.net(c) },
          { key: 'inst', label: 'Instalments', cls: 'ctr', render: (c) => fees.get(c).inst, text: (c) => fees.get(c).inst },
          { key: 'disc', label: 'Max discount', cls: 'ctr', render: (c) => fees.get(c).disc + '%', text: (c) => fees.get(c).disc },
          { key: 'from', label: 'Effective from', render: (c) => RV.fmtDate(fees.get(c).from), text: (c) => fees.get(c).from },
          { key: 'status', label: 'Lifecycle', render: (c) => UI.badge(c.status), text: (c) => c.status }],
        actions: [{ id: 'fee', label: 'Edit fees', icon: 'edit', tone: 'primary', perm: () => canEdit(), when: (c) => c.status !== 'Archived', run: (c, dv) => fees.editModal(c, () => dv.refresh()) },
          { id: 'fh', label: 'Fee history', icon: 'clock', perm: 'view', when: (c) => !!(c.feeLog && c.feeLog.length), run: (c) => fees.historyModal(c) }] });
    }
  };
})();
