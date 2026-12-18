/* m26 — Accounts: payout requests. An institute sends a pro-forma invoice (students, courses, duration, batch, amount);
   the admin / finance pays it in full or in parts; every payment produces a receipt. Shown as the "Payout requests" tab of Accounts. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const esc = RV.esc; const ic = RV.icon;
  const MODES = ['NEFT', 'IMPS', 'RTGS', 'UPI', 'Cheque', 'Cash'];
  const P = (RV.payouts = RV.payouts || {});
  let tabsApi = null;

  const list = () => (RV.db.payoutReqs = RV.db.payoutReqs || []);
  const paidOf = (r) => (r.payments || []).reduce((a, b) => a + (+b.amount || 0), 0);
  const pendOf = (r) => Math.max(0, (+r.total || 0) - paidOf(r));
  const statusOf = (r) => { const p = paidOf(r); return p <= 0 ? 'Not paid' : p >= r.total ? 'Paid' : 'Partially paid'; };
  const TONE = { Paid: 'green', 'Partially paid': 'amber', 'Not paid': 'red' };
  /* approval: a new pro-forma waits for admin / finance. Older ones (no field) count as approved. */
  const apprOf = (r) => r.approval || 'Approved';
  const APPR_TONE = { Pending: 'blue', Returned: 'red' };
  const apprLabel = (r) => (apprOf(r) === 'Pending' ? 'Awaiting approval' : apprOf(r));
  const sBadge = (r) => (apprOf(r) === 'Approved' ? UI.badge(statusOf(r), TONE[statusOf(r)]) : UI.badge(apprLabel(r), APPR_TONE[apprOf(r)]));
  const money = (n) => RV.money(n);
  P.paid = paidOf; P.pending = pendOf; P.status = statusOf;

  /* students already on a request are not offered again */
  const invoiced = () => { const s = new Set(); list().filter((r) => apprOf(r) !== 'Returned').forEach((r) => r.lines.forEach((l) => s.add(l.studentId + '|' + l.courseId))); return s; };
  /* only students whose certificate is approved (ready to issue, or issued) can be put on a pro-forma */
  const APPROVED = ['Approved for Issue', 'Issued'];
  const hasPayable = (c) => !!c.payableId && RV.db.vouchers.some((v) => v.id === c.payableId && v.status !== 'Reversed');
  const certOf = (e) => RV.db.certificates.find((c) => c.enrollmentId === e.id && APPROVED.includes(c.status) && !hasPayable(c));
  const eligible = (instId) => { const used = invoiced(); const sids = new Set(RV.db.students.filter((s) => s.instituteId === instId).map((s) => s.id));
    return RV.db.enrollments.filter((e) => sids.has(e.studentId) && certOf(e) && !used.has(e.studentId + '|' + e.courseId)).map((e) => lineOf(e)); };
  /* what an invoice line has been paid: the request's payments are spread over its lines in order */
  P.lineInfo = (studentId, courseId) => {
    const r = list().find((x) => apprOf(x) !== 'Returned' && x.lines.some((l) => l.studentId === studentId && l.courseId === courseId)); if (!r) return null;
    let left = paidOf(r); let out = null;
    r.lines.forEach((l) => { const paid = Math.min(+l.amount || 0, left); left -= paid; if (l.studentId === studentId && l.courseId === courseId) out = { invoiceNo: r.invoiceNo, amount: +l.amount || 0, paid, payments: r.payments || [], state: apprOf(r) }; });
    return out;
  };
  /* can this certificate be raised on a pro-forma right now? */
  P.canRaise = (c) => RV.payoutMode() === 'proforma' && APPROVED.includes(c.status) && !hasPayable(c) && !P.lineInfo(c.studentId, c.courseId);
  /* the tab shows in pro-forma mode, and in voucher mode only while older pro-formas exist (so they can still be paid) */
  P.visible = () => RV.payoutMode() === 'proforma' || list().length > 0;
  const lineOf = (e) => { const c = RV.get('courses', e.courseId) || {}; const st = RV.get('students', e.studentId) || {}; return { studentId: e.studentId, courseId: e.courseId, batchId: e.batchId || st.batchId, hours: c.hours || 0, amount: RV.rateFor(st.instituteId, e.courseId) }; };

  const mkRequest = (instId, lines, by, notes, on) => {
    const seq = list().length + 1; const r = { id: RV.uid('PR-', 3), invoiceNo: 'PI-' + (on || RV.today()).slice(0, 4) + '-' + String(seq).padStart(3, '0'), instituteId: instId, raisedBy: by, raisedOn: on || RV.today(), lines, total: lines.reduce((a, b) => a + (+b.amount || 0), 0), notes: notes || '', payments: [], approval: 'Pending' };
    list().push(r); return r;
  };
  /* the pro-forma is the amount owed to the institute: a credit in its ledger, cleared by the payments (debits) */
  function postPayable(r) {
    const v = RV.acct.post({ type: 'Pro-forma Payable', instituteId: r.instituteId, reqId: r.id, amount: r.total, net: r.total, dir: 'Cr', date: r.approvedOn || r.raisedOn, status: pendOf(r) <= 0 ? 'Paid' : 'Posted', due: RV.addDays(r.approvedOn || r.raisedOn, RV.db.settings.dueDays),
      narration: `Pro-forma ${r.invoiceNo} · ${r.lines.length} student(s)${r.notes ? ' · ' + r.notes : ''}` });
    r.voucherId = v.id; return v;
  }

  /* demo data on first use */
  P.ensure = () => {
    return; /* demo data is no longer created: pro-formas now post real vouchers, so they are raised only by users */
    if (RV.db.payoutSeed1) return; RV.db.payoutSeed1 = true; list();
    const insts = RV.db.institutes.slice(0, 4); const t = RV.today();
    insts.forEach((inst, i) => { const el = eligible(inst.id).slice(0, 3 + i); if (!el.length) return; const r = mkRequest(inst.id, el, 'U-' + inst.id, i === 0 ? 'Term fees for the current batch' : '', RV.addDays(t, -(12 - i * 3)));
      if (i === 1) addPayment(r, { amount: Math.round(r.total / 2), mode: 'NEFT', ref: 'UTR' + (8800 + i), notes: 'First instalment', date: RV.addDays(t, -4) });
      if (i === 2) addPayment(r, { amount: r.total, mode: 'RTGS', ref: 'UTR' + (8800 + i), notes: 'Settled in full', date: RV.addDays(t, -2) }); });
    RV.save();
  };

  const nextReceiptNo = () => { const n = list().reduce((a, r) => a + (r.payments || []).length, 0) + 1; return 'RC-' + RV.today().slice(0, 4) + '-' + String(n).padStart(4, '0'); };
  function addPayment(r, o) {
    const pay = { id: nextReceiptNo(), date: o.date || RV.today(), at: RV.stamp(), by: RV.me() ? RV.me().id : '', amount: +o.amount, mode: o.mode, ref: o.ref || '', notes: o.notes || '' };
    /* TDS is withheld from the amount settled: the pro-forma balance drops by the gross, the institute receives the net */
    pay.tdsPct = +o.tdsPct || 0; pay.tds = Math.round((pay.amount * pay.tdsPct) / 100); pay.net = pay.amount - pay.tds;
    r.payments = r.payments || []; r.payments.push(pay); postVoucher(r, pay); return pay;
  }
  /* every payment to an institute is also a Settlement voucher, so it shows in Vouchers & payables, the institute ledger, the day book and the payout report */
  function postVoucher(r, pay) {
    const tds = pay.tds || 0;
    const v = RV.acct.post({ type: 'Settlement', instituteId: r.instituteId, reqId: r.id, receiptNo: pay.id, amount: pay.amount, tax: tds, net: pay.amount - tds, dir: 'Dr', date: pay.date, mode: pay.mode, bankRef: pay.ref || '—', status: 'Paid',
      narration: `Payout against pro-forma ${r.invoiceNo} · receipt ${pay.id}${pay.notes ? ' · ' + pay.notes : ''}` });
    if (tds) RV.acct.post({ type: 'Tax Deduction', instituteId: r.instituteId, reqId: r.id, refVoucherId: v.id, amount: tds, net: tds, dir: '—', date: pay.date, narration: `TDS ${pay.tdsPct}% on ${pay.id} against ${r.invoiceNo} (memo — not part of ledger balance)` });
    pay.voucherId = v.id;
    const pv = RV.db.vouchers.find((x) => x.id === r.voucherId); if (pv && pendOf(r) <= 0) pv.status = 'Paid';
    return v;
  }
  /* payments recorded before this link existed get their voucher the first time Accounts opens */
  P.sync = () => { let n = 0; list().forEach((r) => { if (!r.voucherId && apprOf(r) === 'Approved') { postPayable(r); n++; } }); list().forEach((r) => (r.payments || []).forEach((p) => { if (!p.voucherId) { postVoucher(r, p); n++; } })); if (n) RV.save(); return n; };

  /* ---------- receipt ---------- */
  const payTotals = (r, pay) => { const i = (r.payments || []).indexOf(pay); const upto = (r.payments || []).slice(0, i + 1).reduce((a, b) => a + b.amount, 0); return { i, upto, bal: Math.max(0, r.total - upto) }; };
  const histRows = (list, cur) => list.map((p) => [esc(p.id) + (p === cur ? ' (this receipt)' : ''), RV.fmtDate(p.date), esc(p.mode + (p.ref ? ' — ' + p.ref : '')) + (p.notes ? '<small class="sub">' + esc(p.notes) + '</small>' : ''), money(p.amount) + (p.tds ? `<small class="sub">TDS ${p.tdsPct}% −${money(p.tds)} · net ${money(p.net)}</small>` : '')]);
  const itemsOf = (r) => r.lines.map((l) => ({ desc: RV.name('students', l.studentId), sub: RV.name('courses', l.courseId), detail: (l.hours ? l.hours + ' hrs · ' : '') + (l.batchId ? RV.name('batches', l.batchId) : ''), amount: l.amount }));
  const receiptSpec = (r, pay) => { const t = payTotals(r, pay); const inst = RV.name('institutes', r.instituteId);
    return { kind: 'receipt', title: 'PAYMENT RECEIPT', number: pay.id, date: pay.date, status: [t.bal <= 0 ? 'Paid in full' : 'Part payment', t.bal <= 0 ? 'green' : 'amber'],
      party: { label: 'Paid to', name: inst, lines: ['Institute'] }, meta: [['Against pro-forma', esc(r.invoiceNo)], ['Payment mode', esc(pay.mode)], ['Reference', esc(pay.ref || '—')]],
      cols: ['Student · course', 'Duration · batch', 'Amount'], items: itemsOf(r),
      totals: [['Invoice total', r.total], ['Paid earlier', t.upto - pay.amount], ['This payment (gross)', pay.amount, 'st']].concat(pay.tds ? [['TDS withheld (' + pay.tdsPct + '%)', pay.tds], ['Net paid to institute', pay.net, 'st']] : []).concat([['Total settled to date', t.upto], ['Pending', t.bal, t.bal ? 'due' : 'ok']]), words: pay.net != null ? pay.net : pay.amount,
      history: { title: 'Payment history', head: ['Receipt', 'Date', 'Mode', 'Amount'], rows: histRows(r.payments, pay), hl: t.i }, note: pay.notes ? 'Note: ' + pay.notes : '' }; };
  P.receipt = (r, pay) => RV.bill.show(receiptSpec(r, pay), { title: 'Receipt ' + pay.id, subtitle: r.invoiceNo + ' · ' + RV.name('institutes', r.instituteId) });
  P.receiptList = (r) => {
    const pays = r.payments || [];
    const m = UI.modal({ title: 'Receipts — ' + r.invoiceNo, subtitle: RV.name('institutes', r.instituteId), size: 'md',
      body: pays.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Mode</th><th class="num">Amount</th><th></th></tr></thead><tbody>${pays.map((p, i) => `<tr><td><b>${esc(p.id)}</b></td><td>${RV.fmtDate(p.date)}</td><td>${esc(p.mode)}${p.ref ? '<small class="sub">' + esc(p.ref) + '</small>' : ''}</td><td class="num">${money(p.amount)}${p.tds ? `<small class="sub">TDS −${money(p.tds)} · net ${money(p.net)}</small>` : ''}</td><td><button class="btn ghost sm" data-rc="${i}">${ic('eye', 14)}View</button></td></tr>`).join('')}</tbody></table></div>` : UI.empty('file', 'No payments yet'),
      footer: [{ label: 'Close', cls: 'ghost' }] });
    m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-rc]'); if (b) P.receipt(r, pays[+b.dataset.rc]); });
  };

  /* ---------- invoice detail ---------- */
  function linesTable(r) {
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Student</th><th>Course</th><th>Duration</th><th>Batch</th><th class="num">Amount</th></tr></thead><tbody>${r.lines.map((l) => `<tr><td>${esc(RV.name('students', l.studentId))}</td><td>${esc(RV.name('courses', l.courseId))}</td><td>${l.hours ? l.hours + ' hrs' : '—'}</td><td>${esc(l.batchId ? RV.name('batches', l.batchId) : '—')}</td><td class="num">${money(l.amount)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const invoiceSpec = (r) => { const paid = paidOf(r), pend = pendOf(r); const inst = RV.name('institutes', r.instituteId);
    return { kind: 'invoice', title: 'PRO-FORMA INVOICE', number: r.invoiceNo, date: r.raisedOn, status: apprOf(r) === 'Approved' ? [statusOf(r), TONE[statusOf(r)]] : [apprLabel(r), APPR_TONE[apprOf(r)]],
      party: { label: 'Billed by (institute)', name: inst, lines: ['Payout request to Rivan'] }, meta: [['Raised by', esc(RV.name('users', r.raisedBy) || '—')], ['Students', r.lines.length], ['Payment status', esc(statusOf(r))]],
      cols: ['Student · course', 'Duration · batch', 'Amount'], items: itemsOf(r), totals: [['Total payable', r.total, 'st'], ['Paid', paid], ['Pending', pend, pend ? 'due' : 'ok']], words: r.total,
      history: { title: 'Payments made', head: ['Receipt', 'Date', 'Mode', 'Amount'], rows: histRows(r.payments || [], null), hl: -1 }, note: [r.notes ? 'Institute note: ' + r.notes : '', apprOf(r) === 'Approved' && r.approvedBy ? 'Approved by ' + r.approvedBy + ' on ' + RV.fmtDate(r.approvedOn) : '', apprOf(r) === 'Returned' ? 'Returned by ' + (r.returnedBy || '—') + ': ' + (r.returnReason || '') : ''].filter(Boolean).join(' · ') }; };
  function detail(r, dv) {
    const pays = r.payments || [];
    RV.bill.show(invoiceSpec(r), { title: 'Pro-forma invoice ' + r.invoiceNo, subtitle: RV.name('institutes', r.instituteId) + ' · raised ' + RV.fmtDate(r.raisedOn),
      footer: (apprOf(r) === 'Pending' && canDecide() ? [{ label: 'Return', cls: 'soft-danger', icon: 'undo', onClick: () => returnBack(r, dv) }, { label: 'Approve', cls: 'success', icon: 'check', onClick: () => approve(r, dv) }] : []).concat(pays.length ? [{ label: 'Receipts', cls: 'ghost', icon: 'file', close: false, onClick: () => P.receiptList(r) }] : []).concat(RV.can('accounts', 'payout') && apprOf(r) === 'Approved' && pendOf(r) > 0 ? [{ label: 'Pay to institute', cls: 'primary', icon: 'rupee', onClick: () => payModal(r, dv) }] : []) });
  }

  /* ---------- approval (admin / finance) ---------- */
  const canDecide = () => RV.can('accounts', 'payout');
  function approve(r, dv, quiet) {
    if (apprOf(r) !== 'Pending') return;
    r.approval = 'Approved'; r.approvedBy = RV.me().name; r.approvedOn = RV.today(); postPayable(r);
    RV.audit('accounts', 'Pro-forma approved', `${r.invoiceNo} · ${RV.name('institutes', r.instituteId)} · ${money(r.total)} · ${r.lines.length} student(s)`);
    RV.notify('payout_approved', { roles: ['institute'], instituteId: r.instituteId, title: 'Pro-forma approved', text: `${r.invoiceNo} · ${money(r.total)} approved — payment will follow.`, link: '#/accounts' });
    if (quiet) return; RV.save(); UI.toast(`Pro-forma ${r.invoiceNo} approved — it can now be paid.`); if (dv) dv.refresh(); UI.refreshTables(); if (tabsApi) tabsApi.counts();
  }
  async function returnBack(r, dv) {
    if (apprOf(r) !== 'Pending') return;
    const reason = await UI.note({ title: 'Return pro-forma ' + r.invoiceNo, text: 'The institute is told why. The students become free to be put on a new pro-forma.', label: 'Reason', confirm: 'Return to institute', tone: 'danger', required: true }); if (!reason) return;
    r.approval = 'Returned'; r.returnReason = reason; r.returnedBy = RV.me().name; r.returnedOn = RV.today();
    RV.audit('accounts', 'Pro-forma returned', `${r.invoiceNo} · ${RV.name('institutes', r.instituteId)} · ${money(r.total)} — ${reason}`);
    RV.notify('payout_returned', { roles: ['institute'], instituteId: r.instituteId, title: 'Pro-forma returned', text: `${r.invoiceNo}: ${reason}`, link: '#/accounts' });
    RV.save(); UI.toast(`Pro-forma ${r.invoiceNo} returned to the institute.`, 'warn'); if (dv) dv.refresh(); UI.refreshTables(); if (tabsApi) tabsApi.counts();
  }

  /* ---------- pay to institute ---------- */
  function payModal(r, dv) {
    if (apprOf(r) !== 'Approved') return UI.toast('Approve the pro-forma before paying it.', 'err');
    const pend = pendOf(r);
    UI.formModal({ title: 'Pay to institute', subtitle: r.invoiceNo + ' · ' + RV.name('institutes', r.instituteId), size: 'md', submit: 'Record payment',
      values: { amount: pend, tds: RV.db.settings.taxPct || 0, mode: 'NEFT', date: RV.today(), ref: '', notes: '' },
      onMount: (m) => { const net = () => { const a = +(RV.$('[name=amount]', m.body) || {}).value || 0; const p = +(RV.$('[name=tds]', m.body) || {}).value || 0; const tds = Math.round((a * p) / 100); const el = RV.$('#pp-net', m.body); if (el) el.innerHTML = `<span>Net paid to institute <small class="muted">(${money(a)} − TDS ${money(tds)})</small></span><b>${money(a - tds)}</b>`; }; m.body.addEventListener('input', net); net(); },
      intro: `${UI.kv([['Pro-forma', esc(r.invoiceNo)], ['Institute', esc(RV.name('institutes', r.instituteId))], ['Total payable', `<b>${money(r.total)}</b>`], ['Already paid', money(paidOf(r))], ['Balance', `<b>${money(pend)}</b>`]])}<div class="payhead" id="pp-net"></div><div class="sec-t">Requested by the institute</div>${linesTable(r)}`,
      fields: [{ key: 'amount', label: 'Amount to settle (₹, gross)', type: 'number', min: 1, required: true, hint: 'The full balance or part of it. TDS is deducted from this.' }, { key: 'tds', label: 'TDS %', type: 'number', min: 0, max: 30, hint: 'Default from Global settings. Use 0 for none.' }, { key: 'mode', label: 'Mode of payment', type: 'select', noBlank: true, required: true, options: MODES }, { key: 'date', label: 'Payment date', type: 'date', required: true }, { key: 'ref', label: 'Bank reference / UTR / cheque no.' }, { key: 'notes', label: 'Payment / credit notes', type: 'textarea', span: 2 }],
      validate: (v) => { const a = +v.amount; if (!(a > 0)) return 'Enter the amount to pay.'; if (a > pend) return `The amount cannot be more than the balance of ${money(pend)}.`; return ''; },
      onSubmit: (v) => { const pay = addPayment(r, { amount: +v.amount, tdsPct: v.tds, mode: v.mode, ref: v.ref, notes: v.notes, date: v.date });
        RV.audit('accounts', 'Payout paid', `${r.invoiceNo} · ${money(pay.amount)} settled${pay.tds ? ' (TDS ' + pay.tdsPct + '% ' + money(pay.tds) + ', net ' + money(pay.net) + ')' : ''} via ${pay.mode} · ${pay.id}`);
        RV.notify('payout_paid', { roles: ['institute'], instituteId: r.instituteId, title: 'Payment received', text: `${money(pay.net)} paid${pay.tds ? ' after TDS ' + money(pay.tds) : ''} against ${r.invoiceNo} (${pay.id})`, link: '#/accounts' });
        RV.feed('voucher', `${money(pay.amount)} paid to ${RV.name('institutes', r.instituteId)} against ${r.invoiceNo}`, { roles: ['admin', 'finance', 'institute'], instituteId: r.instituteId });
        RV.save(); UI.toast(`Payment recorded — ${statusOf(r)}. Receipt ${pay.id} generated.`); if (dv) dv.refresh(); UI.refreshTables(); if (tabsApi) tabsApi.counts(); setTimeout(() => P.receipt(r, pay), 50); } });
  }

  /* ---------- raise a pro-forma invoice ---------- */
  /* pre (optional) = { inst, keys: ['studentId|courseId'] } opens the form with those students already ticked */
  function raise(dv, pre) {
    const me = RV.me(); const fixed = me.role === 'institute' ? me.instituteId : '';
    const insts = RV.vis.institutes(); let inst = fixed || (pre && pre.inst) || (insts[0] || {}).id; let sel = new Set(pre ? pre.keys : []);
    const m = UI.modal({ title: 'Raise pro-forma invoice', subtitle: 'Send the admin the total payable amount for your students', size: 'md', persistent: true, body: '<div id="pr-b"></div>', footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Send to admin', cls: 'primary', icon: 'send', close: false, onClick: () => send() }] });
    const body = () => RV.$('#pr-b', m.el);
    const draw = () => { const el = eligible(inst); sel = new Set([...sel].filter((k) => el.some((l) => l.studentId + '|' + l.courseId === k)));
      const tot = el.filter((l) => sel.has(l.studentId + '|' + l.courseId)).reduce((a, b) => a + b.amount, 0);
      body().innerHTML = `${fixed ? '' : `<div class="field"><label>Institute</label><select id="pr-i">${insts.map((i) => `<option value="${i.id}" ${i.id === inst ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>`}
        ${el.length ? `<div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead><tr><th><input type="checkbox" id="pr-all" ${sel.size === el.length ? 'checked' : ''}></th><th>Student</th><th>Course</th><th>Duration</th><th>Batch</th><th class="num">Amount</th></tr></thead><tbody>${el.map((l) => { const k = l.studentId + '|' + l.courseId; return `<tr><td><input type="checkbox" data-k="${esc(k)}" ${sel.has(k) ? 'checked' : ''}></td><td>${esc(RV.name('students', l.studentId))}</td><td>${esc(RV.name('courses', l.courseId))}</td><td>${l.hours ? l.hours + ' hrs' : '—'}</td><td>${esc(l.batchId ? RV.name('batches', l.batchId) : '—')}</td><td class="num">${money(l.amount)}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('check', 'No approved certificates to invoice', 'Only students whose certificate is approved, and not yet on a pro-forma, appear here.')}
        <div class="field" style="margin-top:12px"><label>Note to admin <small>(optional)</small></label><textarea id="pr-n" rows="2"></textarea></div><div class="payhead" style="margin-top:10px"><span>Total payable (${sel.size} selected)</span><b>${money(tot)}</b></div><div class="late-note" id="pr-e" hidden></div>`; };
    const send = () => { const el = eligible(inst).filter((l) => sel.has(l.studentId + '|' + l.courseId)); const e = RV.$('#pr-e', m.el);
      if (!el.length) { e.textContent = 'Select at least one student.'; e.hidden = false; return; }
      const r = mkRequest(inst, el, me.id, (RV.$('#pr-n', m.el) || {}).value);
      RV.audit('accounts', 'Pro-forma raised', `${r.invoiceNo} · ${money(r.total)} · ${el.length} student(s)`);
      RV.notify('payout_request', { roles: ['admin', 'finance'], title: 'Pro-forma awaiting approval', text: `${RV.name('institutes', inst)} · ${r.invoiceNo} · ${money(r.total)}`, link: '#/accounts' });
      RV.save(); m.close(); UI.toast(`Pro-forma ${r.invoiceNo} sent to admin for approval.`); if (dv) dv.refresh(); if (tabsApi) tabsApi.counts(); };
    m.el.addEventListener('change', (e) => { if (e.target.id === 'pr-i') { inst = e.target.value; sel = new Set(); draw(); } else if (e.target.id === 'pr-all') { const el = eligible(inst); sel = e.target.checked ? new Set(el.map((l) => l.studentId + '|' + l.courseId)) : new Set(); draw(); } else if (e.target.dataset.k) { e.target.checked ? sel.add(e.target.dataset.k) : sel.delete(e.target.dataset.k); draw(); } });
    draw();
  }

  /* ---------- the tab ---------- */
  P.tab = (panel, api) => {
    tabsApi = api || tabsApi; P.ensure();
    const ids = new Set(RV.vis.institutes().map((i) => i.id));
    const rows = () => list().filter((r) => ids.has(r.instituteId));
    UI.dataView(panel, { mod: 'accounts', noun: 'payout request', exportName: 'payout-requests', searchPlaceholder: 'Search invoice, institute, student, course…', sort: 'raisedOn', sortDir: -1, deletable: false,
      rows, search: (r) => [r.invoiceNo, r.id, RV.name('institutes', r.instituteId), r.lines.map((l) => RV.name('students', l.studentId) + ' ' + RV.name('courses', l.courseId)).join(' ')].join(' '),
      stats: (rs) => [{ label: 'Total requested', value: money(rs.filter((r) => apprOf(r) !== 'Returned').reduce((a, b) => a + b.total, 0)), icon: 'rupee', tone: 'blue', sub: rs.filter((r) => apprOf(r) !== 'Returned').length + ' pro-forma invoice(s)' }, { label: 'Paid', value: money(rs.reduce((a, b) => a + paidOf(b), 0)), icon: 'check', tone: 'green', sub: rs.filter((r) => statusOf(r) === 'Paid').length + ' fully paid' }, { label: 'Pending', value: money(rs.filter((r) => apprOf(r) === 'Approved').reduce((a, b) => a + pendOf(b), 0)), icon: 'clock', tone: 'amber', sub: rs.filter((r) => apprOf(r) === 'Approved' && statusOf(r) !== 'Paid').length + ' to pay' }, { label: 'Awaiting approval', value: rs.filter((r) => apprOf(r) === 'Pending').length, icon: 'alert', tone: 'red', sub: money(rs.filter((r) => apprOf(r) === 'Pending').reduce((a, b) => a + b.total, 0)) }],
      filters: [{ key: 'appr', label: 'Approval', all: 'Any approval', options: () => [{ v: 'Pending', l: 'Awaiting approval' }, { v: 'Approved', l: 'Approved' }, { v: 'Returned', l: 'Returned' }], match: (r, v) => apprOf(r) === v }, { key: 'st', label: 'Payment status', all: 'Any status', options: () => RV.opt.list(['Paid', 'Partially paid', 'Not paid']), match: (r, v) => apprOf(r) === 'Approved' && statusOf(r) === v }, { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.allInstitutes, match: (r, v) => r.instituteId === v }, { key: 'from', label: 'Raised from', type: 'date', match: (r, v) => r.raisedOn >= v }, { key: 'to', label: 'Raised to', type: 'date', match: (r, v) => r.raisedOn <= v }],
      columns: [{ key: 'inv', label: 'Pro-forma', sort: (r) => r.invoiceNo, render: (r) => `<b>${esc(r.invoiceNo)}</b><small class="sub">${RV.fmtDate(r.raisedOn)}</small>`, text: (r) => r.invoiceNo },
        { key: 'inst', label: 'Institute', render: (r) => esc(RV.name('institutes', r.instituteId)), text: (r) => RV.name('institutes', r.instituteId) },
        { key: 'stu', label: 'Students', render: (r) => `<b>${r.lines.length}</b><small class="sub">${esc(r.lines.slice(0, 2).map((l) => RV.name('students', l.studentId)).join(', '))}${r.lines.length > 2 ? '…' : ''}</small>`, text: (r) => r.lines.map((l) => RV.name('students', l.studentId)).join('; ') },
        { key: 'crs', label: 'Courses', render: (r) => { const c = [...new Set(r.lines.map((l) => RV.name('courses', l.courseId)))]; return esc(c[0]) + (c.length > 1 ? `<small class="sub">+${c.length - 1} more</small>` : ''); }, text: (r) => [...new Set(r.lines.map((l) => RV.name('courses', l.courseId)))].join('; ') },
        { key: 'total', label: 'Total amount', cls: 'num', sort: (r) => r.total, render: (r) => money(r.total), text: (r) => r.total },
        { key: 'paid', label: 'Paid amount', cls: 'num', sort: paidOf, render: (r) => `<span class="txt-ok">${money(paidOf(r))}</span>`, text: paidOf },
        { key: 'pend', label: 'Pending amount', cls: 'num', sort: pendOf, render: (r) => `<span class="${pendOf(r) ? 'txt-bad' : ''}">${money(pendOf(r))}</span>`, text: pendOf },
        { key: 'last', label: 'Last payment', render: (r) => { const p = (r.payments || []).slice(-1)[0]; return p ? `${RV.fmtDate(p.date)}<small class="sub">${esc(p.mode + (p.ref ? ' — ' + p.ref : ''))}</small>` : '<span class="muted">—</span>'; }, text: (r) => { const p = (r.payments || []).slice(-1)[0]; return p ? p.date + ' ' + p.mode + ' ' + p.ref : ''; } },
        { key: 'status', label: 'Status', sort: (r) => (apprOf(r) === 'Approved' ? statusOf(r) : apprLabel(r)), render: sBadge, text: (r) => (apprOf(r) === 'Approved' ? statusOf(r) : apprLabel(r)) }],
      onOpen: (r, dv) => detail(r, dv),
      actions: [{ id: 'ok', label: 'Approve', icon: 'check', tone: 'success', perm: 'payout', when: (r) => apprOf(r) === 'Pending', run: (r, dv) => approve(r, dv) },
        { id: 'ret', label: 'Return', icon: 'undo', tone: 'danger', perm: 'payout', when: (r) => apprOf(r) === 'Pending', run: (r, dv) => returnBack(r, dv) },
        { id: 'pay', label: 'Pay to institute', icon: 'rupee', tone: 'primary', perm: 'payout', when: (r) => apprOf(r) === 'Approved' && pendOf(r) > 0, run: (r, dv) => payModal(r, dv) },
        { id: 'rc', label: 'Receipts', icon: 'file', perm: 'view', when: (r) => (r.payments || []).length > 0, run: (r) => P.receiptList(r) }],
      toolbar: [{ label: 'Raise pro-forma', icon: 'plus', cls: 'primary', perm: () => RV.can('accounts', 'create') && RV.payoutMode() === 'proforma', run: (dv) => raise(dv) }] });
  };
  P.raise = raise;
  /* ---------- 'Pending approvals' tab: only pro-formas waiting for an admin / finance decision ---------- */
  const pendingList = () => { const ids = new Set(RV.vis.institutes().map((i) => i.id)); return list().filter((r) => ids.has(r.instituteId) && apprOf(r) === 'Pending'); };
  P.pendingCount = () => (RV.payoutMode() === 'proforma' && canDecide() ? pendingList().length : 0);
  P.approvalsVisible = () => RV.payoutMode() === 'proforma' && canDecide();
  P.approvalsTab = (panel, api) => {
    tabsApi = api || tabsApi;
    UI.dataView(panel, { mod: 'accounts', noun: 'pro-forma', exportName: 'pending-proformas', searchPlaceholder: 'Search invoice, institute, student, course…', sort: 'raisedOn', sortDir: 1, deletable: false, canAdd: false,
      rows: pendingList, search: (r) => [r.invoiceNo, RV.name('institutes', r.instituteId), r.lines.map((l) => RV.name('students', l.studentId) + ' ' + RV.name('courses', l.courseId)).join(' ')].join(' '),
      banner: `${ic('info', 16)} Pro-formas raised by institutes wait here. <b>Approve</b> to post the amount to the institute's ledger and allow payment (under <b>Payout requests</b>), or <b>Return</b> with a reason.`,
      stats: (rs) => [{ label: 'Awaiting approval', value: rs.length, icon: 'clock', tone: 'amber', sub: 'pro-forma invoice(s)' }, { label: 'Total amount', value: money(rs.reduce((a, b) => a + b.total, 0)), icon: 'rupee', tone: 'blue', sub: 'if all approved' }, { label: 'Students', value: rs.reduce((a, b) => a + b.lines.length, 0), icon: 'users', tone: 'green', sub: 'on these pro-formas' }, { label: 'Oldest waiting', value: rs.length ? Math.max(...rs.map((r) => Math.round((new Date(RV.today()) - new Date(r.raisedOn)) / 864e5))) + ' d' : '—', icon: 'alert', tone: 'red', sub: 'since it was raised' }],
      filters: [{ key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.allInstitutes, match: (r, v) => r.instituteId === v }, { key: 'from', label: 'Raised from', type: 'date', match: (r, v) => r.raisedOn >= v }, { key: 'to', label: 'Raised to', type: 'date', match: (r, v) => r.raisedOn <= v }],
      columns: [{ key: 'inv', label: 'Pro-forma', sort: (r) => r.invoiceNo, render: (r) => `<b>${esc(r.invoiceNo)}</b><small class="sub">${RV.fmtDate(r.raisedOn)}</small>`, text: (r) => r.invoiceNo },
        { key: 'inst', label: 'Institute', render: (r) => esc(RV.name('institutes', r.instituteId)), text: (r) => RV.name('institutes', r.instituteId) },
        { key: 'by', label: 'Raised by', render: (r) => esc(RV.name('users', r.raisedBy) || '—'), text: (r) => RV.name('users', r.raisedBy) },
        { key: 'stu', label: 'Students', render: (r) => `<b>${r.lines.length}</b><small class="sub">${esc(r.lines.slice(0, 2).map((l) => RV.name('students', l.studentId)).join(', '))}${r.lines.length > 2 ? '…' : ''}</small>`, text: (r) => r.lines.map((l) => RV.name('students', l.studentId)).join('; ') },
        { key: 'crs', label: 'Courses', render: (r) => { const c = [...new Set(r.lines.map((l) => RV.name('courses', l.courseId)))]; return esc(c[0]) + (c.length > 1 ? `<small class="sub">+${c.length - 1} more</small>` : ''); }, text: (r) => [...new Set(r.lines.map((l) => RV.name('courses', l.courseId)))].join('; ') },
        { key: 'total', label: 'Amount', cls: 'num', sort: (r) => r.total, render: (r) => money(r.total), text: (r) => r.total },
        { key: 'age', label: 'Waiting', cls: 'num', sort: (r) => r.raisedOn, render: (r) => { const d = Math.round((new Date(RV.today()) - new Date(r.raisedOn)) / 864e5); return d <= 0 ? 'Today' : d + ' day' + (d === 1 ? '' : 's'); }, text: (r) => r.raisedOn }],
      onOpen: (r, dv) => detail(r, dv),
      actions: [{ id: 'ok', label: 'Approve', icon: 'check', tone: 'success', perm: 'payout', run: (r, dv) => approve(r, dv) }, { id: 'ret', label: 'Return', icon: 'undo', tone: 'danger', perm: 'payout', run: (r, dv) => returnBack(r, dv) }],
      toolbar: [{ label: 'Approve all', icon: 'check', cls: 'primary', perm: 'payout', run: async (dv) => { const p = pendingList(); if (!p.length) return UI.toast('Nothing is waiting for approval.', 'warn'); if (!(await UI.confirm({ title: 'Approve all pending pro-formas', text: `Approve <b>${p.length}</b> pro-forma(s) totalling <b>${money(p.reduce((a, b) => a + b.total, 0))}</b>? They can then be paid.`, confirm: 'Approve all' }))) return; p.forEach((r) => approve(r, null, true)); RV.audit('accounts', 'Pro-formas approved (bulk)', p.map((r) => r.invoiceNo).join(', ')); RV.save(); UI.toast(`${p.length} pro-forma(s) approved.`); dv.refresh(); UI.refreshTables(); if (tabsApi) tabsApi.counts(); } }] });
  };
  P.count = () => { const ids = new Set(RV.vis.institutes().map((i) => i.id)); return RV.can('accounts', 'payout') ? list().filter((r) => ids.has(r.instituteId) && (apprOf(r) === 'Pending' || (apprOf(r) === 'Approved' && pendOf(r) > 0))).length : 0; };
})();
