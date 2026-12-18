/* m27 — Accounts: student fees. Each student's own course-fee account (total · paid · pending) and a receipt for every
   payment received from the student. Separate from the institute payout requests (m26): that is money going OUT to institutes,
   this is money coming IN from students. Shown as the "Student fees" tab of Accounts. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const esc = RV.esc; const ic = RV.icon;
  const MODES = ['UPI', 'Cash', 'Card', 'Online', 'NEFT', 'Cheque', 'EMI'];
  const SF = (RV.studentFees = RV.studentFees || {});
  let tabsApi = null;
  const money = (n) => RV.money(n);

  const list = () => (RV.db.studentFeeAccts = RV.db.studentFeeAccts || []);
  const paidOf = (a) => (a.payments || []).reduce((s, p) => s + (+p.amount || 0), 0);
  const pendOf = (a) => Math.max(0, (+a.total || 0) - paidOf(a));
  const statusOf = (a) => { const p = paidOf(a); return p <= 0 ? 'Not paid' : p >= a.total ? 'Paid' : 'Partially paid'; };
  const TONE = { Paid: 'green', 'Partially paid': 'amber', 'Not paid': 'red' };
  const sBadge = (a) => UI.badge(statusOf(a), TONE[statusOf(a)]);
  SF.addPayment = (a, o) => addPayment(a, o);
  SF.paid = paidOf; SF.pending = pendOf; SF.status = statusOf;

  /* fee agreed at counselling, else the course's list fee */
  const agreedFee = (sid, cid) => { const ap = RV.db.appointments.find((x) => x.counsel && x.counsel.studentId === sid && x.counsel.courseId === cid); if (ap && +ap.counsel.fee > 0) return +ap.counsel.fee; const c = RV.get('courses', cid) || {}; return RV.fees ? RV.fees.net(c) : Math.round((c.hours || 40) * 100); };
  SF.ensureFor = (sid, cid, o) => {
    let a = list().find((x) => x.studentId === sid && x.courseId === cid); if (a) return a;
    const st = RV.get('students', sid) || {}; const en = RV.db.enrollments.find((e) => e.studentId === sid && e.courseId === cid) || {};
    a = { id: RV.uid('SF-', 4), studentId: sid, courseId: cid, instituteId: st.instituteId, batchId: en.batchId || st.batchId, total: (o && +o.total) || agreedFee(sid, cid), planMode: (o && o.mode) || '', createdOn: RV.today(), payments: [] };
    list().push(a); return a;
  };
  SF.ensure = () => {
    RV.db.enrollments.forEach((e) => SF.ensureFor(e.studentId, e.courseId));
    if (!RV.db.studentFeeSeed1) { RV.db.studentFeeSeed1 = true; const t = RV.today();
      list().forEach((a, i) => { if (a.payments.length) return; const k = i % 4; if (k === 0) addPayment(a, { amount: a.total, mode: 'UPI', ref: 'UPI' + (7000 + i), notes: 'Full fee', date: RV.addDays(t, -(3 + (i % 9))) });
        else if (k === 1) addPayment(a, { amount: Math.round(a.total / 2), mode: 'Card', ref: '', notes: 'First instalment', date: RV.addDays(t, -(2 + (i % 7))) });
        else if (k === 2) addPayment(a, { amount: Math.round(a.total * 0.3), mode: 'Cash', ref: '', notes: 'Registration + advance', date: RV.addDays(t, -(1 + (i % 5))) }); });
    }
    RV.save();
  };

  const nextNo = () => { const n = list().reduce((s, a) => s + a.payments.length, 0) + 1; return 'SR-' + RV.today().slice(0, 4) + '-' + String(n).padStart(4, '0'); };
  function addPayment(a, o) { const p = { id: nextNo(), date: o.date || RV.today(), at: RV.stamp(), by: RV.me() ? RV.me().id : '', amount: +o.amount, mode: o.mode, ref: o.ref || '', notes: o.notes || '' }; a.payments.push(p); return p; }

  /* ---------- receipt ---------- */
  const receiptSpec = (a, pay) => { const idx = a.payments.indexOf(pay); const upto = a.payments.slice(0, idx + 1).reduce((s, p) => s + p.amount, 0); const bal = Math.max(0, a.total - upto);
    const stu = RV.name('students', a.studentId); const course = RV.name('courses', a.courseId); const inst = RV.name('institutes', a.instituteId); const batch = a.batchId ? RV.name('batches', a.batchId) : '—';
    return { kind: 'receipt', title: 'RECEIPT', number: pay.id, date: pay.date, status: [bal <= 0 ? 'Paid in full' : 'Part payment', bal <= 0 ? 'green' : 'amber'],
      party: { label: 'Received from', name: stu, lines: [a.studentId, inst, 'Batch: ' + batch] }, meta: [['Course', esc(course)], ['Institute', esc(inst)], ['Payment mode', esc(pay.mode)], ['Reference', esc(pay.ref || '—')]],
      cols: ['Description', 'Details', 'Amount'], items: [{ desc: 'Course fee — ' + course, sub: inst, detail: 'Batch ' + batch, amount: pay.amount }],
      totals: [['Course fee', a.total], ['Paid earlier', upto - pay.amount], ['This payment', pay.amount, 'st'], ['Total paid to date', upto], ['Balance due', bal, bal ? 'due' : 'ok']], words: pay.amount,
      history: { title: 'Payment history', head: ['Receipt', 'Date', 'Mode', 'Amount'], rows: a.payments.map((p) => [esc(p.id) + (p === pay ? ' (this receipt)' : ''), RV.fmtDate(p.date), esc(p.mode + (p.ref ? ' — ' + p.ref : '')), money(p.amount)]), hl: idx }, note: pay.notes ? 'Note: ' + pay.notes : '' }; };
  SF.receipt = (a, pay) => RV.bill.show(receiptSpec(a, pay), { title: 'Receipt ' + pay.id, subtitle: RV.name('students', a.studentId) + ' · ' + RV.name('courses', a.courseId) });
  SF.receiptList = (a) => {
    const m = UI.modal({ title: 'Receipts — ' + RV.name('students', a.studentId), subtitle: RV.name('courses', a.courseId), size: 'md',
      body: a.payments.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Mode</th><th class="num">Amount</th><th></th></tr></thead><tbody>${a.payments.map((p, i) => `<tr><td><b>${esc(p.id)}</b></td><td>${RV.fmtDate(p.date)}</td><td>${esc(p.mode)}${p.ref ? '<small class="sub">' + esc(p.ref) + '</small>' : ''}</td><td class="num">${money(p.amount)}</td><td><button class="btn ghost sm" data-rc="${i}">${ic('eye', 14)}View</button></td></tr>`).join('')}</tbody></table></div>` : UI.empty('file', 'No payments received yet'),
      footer: [{ label: 'Close', cls: 'ghost' }] });
    m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-rc]'); if (b) SF.receipt(a, a.payments[+b.dataset.rc]); });
  };

  /* ---------- receive a payment ---------- */
  function receive(a, dv) {
    const pend = pendOf(a);
    UI.formModal({ title: 'Receive course-fee payment', subtitle: RV.name('students', a.studentId) + ' · ' + RV.name('courses', a.courseId), size: 'sm', submit: 'Record & generate receipt',
      values: { amount: pend, mode: a.planMode && MODES.includes(a.planMode) ? a.planMode : 'UPI', date: RV.today(), ref: '', notes: '' },
      intro: `${UI.kv([['Student', esc(RV.name('students', a.studentId))], ['Course', esc(RV.name('courses', a.courseId))], ['Institute', esc(RV.name('institutes', a.instituteId))], ['Course fee', money(a.total)], ['Paid so far', money(paidOf(a))], ['Pending', `<b>${money(pend)}</b>`]])}`,
      fields: [{ key: 'amount', label: 'Amount received (₹)', type: 'number', min: 1, required: true }, { key: 'mode', label: 'Mode of payment', type: 'select', noBlank: true, required: true, options: MODES }, { key: 'date', label: 'Payment date', type: 'date', required: true }, { key: 'ref', label: 'Reference / transaction no.' }, { key: 'notes', label: 'Notes', type: 'textarea', span: 2 }],
      validate: (v) => { const x = +v.amount; if (!(x > 0)) return 'Enter the amount received.'; if (x > pend) return `The amount cannot be more than the pending ${money(pend)}.`; return ''; },
      onSubmit: (v) => { const p = addPayment(a, { amount: +v.amount, mode: v.mode, ref: v.ref, notes: v.notes, date: v.date });
        RV.audit('accounts', 'Fee received', `${RV.name('students', a.studentId)} · ${RV.name('courses', a.courseId)} · ${money(p.amount)} via ${p.mode} · ${p.id}`);
        RV.save(); UI.toast(`Payment recorded — ${statusOf(a)}. Receipt ${p.id} generated.`); if (dv) dv.refresh(); setTimeout(() => SF.receipt(a, p), 50); } });
  }

  function detail(a, dv) {
    UI.modal({ title: RV.name('students', a.studentId), subtitle: RV.name('courses', a.courseId) + ' · ' + RV.name('institutes', a.instituteId), size: 'md',
      body: `${UI.kv([['Payment status', sBadge(a)], ['Course fee', `<b>${money(a.total)}</b>`], ['Paid', money(paidOf(a))], ['Pending', money(pendOf(a))], ['Batch', esc(a.batchId ? RV.name('batches', a.batchId) : '—')], ['Planned mode', esc(a.planMode || '—')]].concat(a.emi ? [['EMI', esc(a.emi.partner) + ' · ' + a.emi.tenure + ' months · financed ' + money(a.emi.financed)]] : []))}
        <div class="sec-t">Payments received</div>${a.payments.length ? `<ul class="timeline">${a.payments.map((p) => `<li class="gold"><b>${esc(p.id)} · ${money(p.amount)} · ${esc(p.mode)}</b><span>${RV.fmtDate(p.date)}${p.ref ? ' · ' + esc(p.ref) : ''}${p.notes ? ' — ' + esc(p.notes) : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing received yet.</p>'}`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(a.payments.length ? [{ label: 'Receipts', cls: 'ghost', icon: 'file', close: false, onClick: () => SF.receiptList(a) }] : []).concat(RV.can('accounts', 'payout') && pendOf(a) > 0 ? [{ label: 'Receive payment', cls: 'primary', icon: 'rupee', onClick: () => receive(a, dv) }] : []) });
  }

  /* ---------- student profile: fee accounts + receipts ---------- */
  SF.profilePanel = (p, s) => {
    SF.ensure();
    const MI = { UPI: 'phone', Cash: 'rupee', Card: 'file', EMI: 'clock', Online: 'send', NEFT: 'send', Cheque: 'file' };
    const draw = () => {
      const accts = list().filter((a) => a.studentId === s.id); const T = accts.reduce((x, a) => x + a.total, 0), Pd = accts.reduce((x, a) => x + paidOf(a), 0); const pct = T ? Math.round(Pd / T * 100) : 0;
      if (!accts.length) { p.innerHTML = UI.empty('rupee', 'No course fees yet', 'Fee accounts appear once the student is enrolled in a course.'); return; }
      const ring = `<div class="sf-ring" style="--p:${pct}"><b>${pct}%</b><small>paid</small></div>`;
      p.innerHTML = `<div class="sf-top">${ring}<div class="sf-tiles"><div class="sf-tile"><small>Total fees</small><b>${money(T)}</b><span>${accts.length} course${accts.length > 1 ? 's' : ''}</span></div><div class="sf-tile ok"><small>Paid</small><b>${money(Pd)}</b><span>${accts.reduce((x, a) => x + a.payments.length, 0)} receipt(s)</span></div><div class="sf-tile ${T - Pd ? 'due' : 'ok'}"><small>Pending</small><b>${money(Math.max(0, T - Pd))}</b><span>${T - Pd ? 'to be collected' : 'all clear'}</span></div></div></div>
        ${accts.map((a, ai) => { const pc = a.total ? Math.min(100, Math.round(paidOf(a) / a.total * 100)) : 0; const st = statusOf(a);
          return `<section class="sf-acct ${st === 'Paid' ? 'paid' : st === 'Not paid' ? 'none' : 'part'}"><header><div class="sf-ct"><b>${esc(RV.name('courses', a.courseId))}</b><small>${esc(RV.name('institutes', a.instituteId))}${a.batchId ? ' · ' + esc(RV.name('batches', a.batchId)) : ''}</small></div>${sBadge(a)}</header>
            <div class="sf-prog"><div class="sf-bar"><i style="width:${pc}%"></i></div><div class="sf-nums"><span><small>Fee</small>${money(a.total)}</span><span class="ok"><small>Paid</small>${money(paidOf(a))}</span><span class="${pendOf(a) ? 'due' : 'ok'}"><small>Pending</small>${money(pendOf(a))}</span></div></div>
            ${a.payments.length ? `<ul class="sf-pay">${a.payments.map((x, pi) => `<li><span class="sf-ic">${ic(MI[x.mode] || 'rupee', 16)}</span><div class="sf-pm"><b>${esc(x.mode)}${x.ref ? '<em> · ' + esc(x.ref) + '</em>' : ''}</b><small>${esc(x.id)} · ${RV.fmtDate(x.date)}${x.notes ? ' · ' + esc(x.notes) : ''}</small></div><strong>${money(x.amount)}</strong><button class="btn ghost sm" data-r="${ai}.${pi}">${ic('file', 14)}Receipt</button></li>`).join('')}</ul>` : `<div class="sf-none">${ic('clock', 16)} No payment received yet</div>`}
            ${RV.can('accounts', 'payout') && pendOf(a) > 0 ? `<footer><button class="btn primary sm" data-pay="${ai}">${ic('rupee', 14)}Receive payment</button></footer>` : ''}</section>`; }).join('')}`;
      p.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) { const [i, j] = b.dataset.r.split('.').map(Number); return SF.receipt(accts[i], accts[i].payments[j]); } const q = e.target.closest('[data-pay]'); if (q) receive(accts[+q.dataset.pay], { refresh: draw }); };
    };
    draw();
  };

  /* ---------- the tab ---------- */
  SF.tab = (panel, api) => {
    tabsApi = api || tabsApi; SF.ensure();
    const ids = new Set(RV.vis.institutes().map((i) => i.id));
    const rows = () => list().filter((a) => ids.has(a.instituteId));
    UI.dataView(panel, { mod: 'accounts', noun: 'student fee', exportName: 'student-fees', searchPlaceholder: 'Search student, course, institute…', sort: 'studentName', deletable: false,
      rows, search: (a) => [a.id, RV.name('students', a.studentId), RV.name('courses', a.courseId), RV.name('institutes', a.instituteId)].join(' '),
      stats: (rs) => [{ label: 'Total fees', value: money(rs.reduce((s, a) => s + a.total, 0)), icon: 'rupee', tone: 'blue', sub: rs.length + ' student course(s)' }, { label: 'Received', value: money(rs.reduce((s, a) => s + paidOf(a), 0)), icon: 'check', tone: 'green', sub: rs.filter((a) => statusOf(a) === 'Paid').length + ' fully paid' }, { label: 'Pending', value: money(rs.reduce((s, a) => s + pendOf(a), 0)), icon: 'clock', tone: 'amber', sub: rs.filter((a) => statusOf(a) !== 'Paid').length + ' with balance' }, { label: 'Not paid', value: rs.filter((a) => statusOf(a) === 'Not paid').length, icon: 'alert', tone: 'red', sub: 'Nothing received yet' }],
      filters: [{ key: 'st', label: 'Payment status', all: 'Any status', options: () => RV.opt.list(['Paid', 'Partially paid', 'Not paid']), match: (a, v) => statusOf(a) === v }, { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.allInstitutes, match: (a, v) => a.instituteId === v }, { key: 'crs', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (a, v) => a.courseId === v }],
      columns: [{ key: 'studentName', label: 'Student', sort: (a) => RV.name('students', a.studentId), render: (a) => UI.person(RV.name('students', a.studentId), a.studentId, 30), text: (a) => RV.name('students', a.studentId) },
        { key: 'crs', label: 'Course', render: (a) => esc(RV.name('courses', a.courseId)), text: (a) => RV.name('courses', a.courseId) },
        { key: 'inst', label: 'Institute', render: (a) => esc(RV.name('institutes', a.instituteId)), text: (a) => RV.name('institutes', a.instituteId) },
        { key: 'total', label: 'Total amount', cls: 'num', sort: (a) => a.total, render: (a) => money(a.total), text: (a) => a.total },
        { key: 'paid', label: 'Paid amount', cls: 'num', sort: paidOf, render: (a) => `<span class="txt-ok">${money(paidOf(a))}</span>`, text: paidOf },
        { key: 'pend', label: 'Pending amount', cls: 'num', sort: pendOf, render: (a) => `<span class="${pendOf(a) ? 'txt-bad' : ''}">${money(pendOf(a))}</span>`, text: pendOf },
        { key: 'status', label: 'Payment status', sort: statusOf, render: sBadge, text: statusOf }],
      onOpen: (a, dv) => detail(a, dv),
      actions: [{ id: 'recv', label: 'Receive payment', icon: 'rupee', tone: 'primary', perm: 'payout', when: (a) => pendOf(a) > 0, run: (a, dv) => receive(a, dv) },
        { id: 'rc', label: 'Receipts', icon: 'file', perm: 'view', when: (a) => a.payments.length > 0, run: (a) => SF.receiptList(a) }] });
  };
})();
