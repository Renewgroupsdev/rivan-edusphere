/* Counselling wizard v2 (ERP appointment wizard adapted to admissions):
   1 Profile & documents · 2 Counselling assessment · 3 Course & fees (+ discount request) · 4 Payment · 5 Terms & invoice -> student.
   Also: discount approvals, consultation-only path, invoice / receipt print. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc; const crm = RV.crm;
  const p2 = (n) => String(n).padStart(2, '0');
  const inr = (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN');
  crm.LIVE_APPT.push('Invoiced');
  crm.WIZ = [['Profile & documents', 'user'], ['Counselling assessment', 'file'], ['Course & fees', 'book'], ['Payment mode', 'wallet'], ['Review & save', 'check']];
  const HEARD = ['Hoarding / Pamphlet', 'YouTube', 'Internet', 'Referred by a student', 'Our alumni', 'Walk-in', 'Other'];
  const MODES = ['UPI', 'Cash', 'Card', 'EMI', 'Online'];
  const DOC_EXT = /\.(pdf|jpe?g|png)$/i;

  /* ---------- printable invoice / receipt ---------- */
  crm.printDoc = (title, html, win) => {
    const w = win || window.open('', '_blank'); if (!w) { UI.toast('Allow pop-ups to open the document.', 'warn'); return; }
    w.document.open(); w.document.write(`<html><head><title>${esc(title)}</title><style>body{font:13px Arial;margin:32px;color:#16233b}h2{margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:14px 0}th,td{border:1px solid #bbb;padding:6px 8px;text-align:left}th{background:#eef2f8}.r{text-align:right}.m{color:#667}.tot td{font-weight:700}</style></head><body>${html}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`); w.document.close();
  };
  const invoiceHtml = (a, receipt) => {
    const w = a.wiz || {}; const L = RV.get('enquiries', a.enquiryId) || {}; const P = a.payment || {}; const inst = RV.get('institutes', (w.c || {}).instituteId) || {}; const course = RV.get('courses', (w.c || {}).courseId) || {};
    const fee = +(w.c || {}).fee || 0; const disc = discAmt(a); const net = Math.max(0, fee - disc); const paid = +P.paid || 0;
    return `<h2>${receipt ? 'Payment receipt' : 'Tax invoice'}</h2><div class="m">${esc(inst.name || 'Rivan Institute')} · ${esc((a.invoice || {}).no || '')} · ${RV.fmtDate((a.invoice || {}).at || RV.today())}</div>
      <p><b>${esc(L.name || a.title)}</b><br>${esc(L.mobile || '')} ${esc(L.email || '')}${a.studentId ? '<br>Student ID ' + esc(a.studentId) : ''}</p>
      <table><tr><th>Description</th><th class="r">Amount</th></tr><tr><td>${esc(course.name || 'Course fee')}</td><td class="r">${inr(fee)}</td></tr>${disc ? `<tr><td>Discount (approved)</td><td class="r">- ${inr(disc)}</td></tr>` : ''}<tr class="tot"><td>Net payable</td><td class="r">${inr(net)}</td></tr><tr><td>Paid (${esc(P.method || '—')}${P.ref ? ' · ' + esc(P.ref) : ''})</td><td class="r">${inr(paid)}</td></tr><tr class="tot"><td>Balance due</td><td class="r">${inr(Math.max(0, net - paid))}</td></tr></table>
      ${P.method === 'EMI' ? `<p class="m">EMI: ${esc(P.partner)} · ${P.tenure} months · instalment ${inr(P.emi)} · loan/approval ${esc(P.loanNo || '—')}</p>` : ''}<p class="m">Terms accepted ${RV.fmtDT((a.terms || {}).acceptedAt)} (${esc(((a.terms || {}).via || '').replace('_', ' '))}).</p>`;
  };
  const discAmt = (a) => { const d = a.discount; if (!d || d.status !== 'Approved') return 0; const fee = +((a.wiz || {}).c || {}).fee || 0; return Math.min(fee, d.type === 'percent' ? Math.round(fee * d.value / 100) : +d.value); };
  crm.discAmt = discAmt;

  /* ---------- discount approvals (also used by the Appointments tab) ---------- */
  crm.pendingDiscounts = () => RV.db.appointments.filter((x) => x.discount && x.discount.status === 'Pending');
  crm.decideDiscount = (a, approve, note) => {
    const d = a.discount; if (!d || d.status !== 'Pending') return; d.status = approve ? 'Approved' : 'Rejected'; d.decidedBy = RV.me().id; d.decidedAt = RV.stamp(); d.note = note || '';
    const L = RV.get('enquiries', a.enquiryId); if (L) RV.logLead(L, `Discount ${d.status.toLowerCase()} by ${RV.me().name}${note ? ' — ' + note : ''}`);
    RV.notify('crm_discount', { userId: d.by, title: 'Discount ' + d.status.toLowerCase(), text: `${a.title} · ${d.type === 'percent' ? d.value + '%' : inr(d.value)}${note ? ' — ' + note : ''}`, link: '#/appointments' }); RV.audit('appointments', 'Discount ' + d.status, `${a.id} · ${a.title} · ${d.type === 'percent' ? d.value + '%' : inr(d.value)}${note ? ' · ' + note : ''}`); RV.save();
  };

  /* ---------- the wizard ---------- */
  crm.counselWizard = (a0, after) => {
    const id = a0.id; const A = () => RV.get('appointments', id); const lead0 = RV.get('enquiries', a0.enquiryId);
    if (!lead0) return UI.toast('This appointment is not linked to an enquiry.', 'warn');
    if (!RV.act('consultation-form')) return UI.toast('You do not have permission to run the counselling wizard.', 'warn');
    if (!crm.LIVE_APPT.includes(a0.status) && !(['Completed', 'Consultation Only'].includes(a0.status) && a0.counsel)) return UI.toast('This appointment is ' + a0.status.toLowerCase() + '.', 'warn');
    const S = crm.cfg(); const L = () => RV.get('enquiries', A().enquiryId);
    const mk = () => ({ step: 0, max: 0, p: { qualification: '', dob: '', gender: 'Female', address: '', goals: lead0.notes || '', heard: lead0.source === 'Referral' ? 'Referred by a student' : 'Internet' }, docs: [], photo: null, ex: { interest: '', experience: 'None', goal: '', mode: 'Classroom', budget: 'Medium', remarks: '' }, c: { instituteId: lead0.instituteId, batchId: '', courseId: lead0.courseId, fee: 0 }, pay: { type: 'treatment', free: false, mode: 'UPI', amount: 0, cardType: 'Credit', cardLast4: '', gateway: 'Razorpay', receivedBy: RV.me().name, ref: '', partner: S.partners[0], tenure: S.emiTenures[1] || S.emiTenures[0], loanNo: '', fee: S.consultFee }, dsc: { type: 'percent', value: '', reason: '' } });
    const W = () => { const a = A(); if (a.wiz && a.wiz._n) return a.wiz; const d = mk(); const o = Object.assign(d, a.wiz || {}); ['p', 'c', 'pay', 'ex', 'dsc'].forEach((k) => { o[k] = Object.assign(mk()[k], (a.wiz || {})[k] || {}); }); o.docs = o.docs || []; o._n = 1; return (a.wiz = o); };
    const course = () => RV.get('courses', W().c.courseId) || {}; if (!W().c.fee) { const f0 = RV.fees ? RV.fees.net(course()) : Math.round((course().hours || 40) * 100); W().c.fee = f0; RV.save(); }
    const locked = () => { const a = A(); return !!(a.terms && a.terms.acceptedAt) || ['Converted', 'Consultation Only', 'Cancelled', 'Completed'].includes(a.status); };
    const net = () => Math.max(0, (+W().c.fee || 0) - discAmt(A()));
    /* limits come from the course's fee structure (Course Fees): lowest fee after the max discount, and the most instalments */
    const lim = () => { const c = course(); const f = RV.fees ? RV.fees.get(c) : { disc: S.maxDiscount, inst: 12 }; const list = RV.fees ? RV.fees.net(c) : 0; const disc = +f.disc || 0; const inst = Math.max(1, +f.inst || 1); return { list, disc, inst, min: Math.ceil(list * (1 - disc / 100)), tenures: (S.emiTenures.filter((t) => t <= inst).length ? S.emiTenures.filter((t) => t <= inst) : [inst]) }; };
    const state = (paid) => (paid >= net() && net() > 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Pending');
    let err = ''; let polls = [];
    const m = UI.modal({ title: 'Counselling — ' + esc(a0.title), subtitle: `${esc(a0.id)} · ${RV.fmtDate(a0.date)} ${crm.t12(a0.time)} · ${esc(RV.name('users', a0.hostId))}`, size: 'xl', persistent: true, body: '<div id="cw"></div>', footer: [], onClose: () => { polls.forEach(clearInterval); polls = []; RV.save(); if (after) after(); } });
    const host = RV.$('#cw', m.el);
    const val = (o) => esc(o == null ? '' : o);
    const opts = (arr, cur) => arr.map((o) => { const v = typeof o === 'object' ? o.v : o; const l = typeof o === 'object' ? o.l : o; return `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
    const dis = () => (locked() ? 'disabled' : '');

    /* ----- step bodies ----- */
    const s0 = () => { const w = W(); return `<div class="co-grid"><div class="field"><label>Prior qualification</label><select data-p="qualification" ${dis()}><option value="">— Select —</option>${RV.QUALIFICATIONS.map((q) => `<option ${q === w.p.qualification ? 'selected' : ''}>${esc(q)}</option>`).join('')}</select></div><div class="field"><label>Date of birth</label><input type="date" data-p="dob" value="${val(w.p.dob)}" ${dis()}></div><div class="field"><label>Gender</label><select data-p="gender" ${dis()}>${opts(['Female', 'Male', 'Other'], w.p.gender)}</select></div><div class="field"><label>Heard about us from</label><select data-p="heard" ${dis()}>${opts(HEARD, w.p.heard)}</select></div></div><div class="field"><label>Address</label><input data-p="address" value="${val(w.p.address)}" ${dis()}></div><div class="field"><label>Enquiry notes</label><textarea data-p="goals" rows="2" ${dis()}>${esc(w.p.goals)}</textarea></div>
      <div class="sec-t">Photo & documents</div><div class="co-grid"><div class="field"><label>Student photo <small>(image, up to 2 MB)</small></label><input type="file" id="w-photo" accept="image/*" ${dis()}>${w.photo ? `<div class="doc-i">${w.photo.data ? `<img src="${w.photo.data}" alt="">` : ''}<span>${esc(w.photo.name)} · ${Math.round(w.photo.size / 1024)} KB</span></div>` : ''}</div><div class="field"><label>Add document <small>(PDF / JPG / PNG, up to 5 MB)</small></label><input id="w-dt" placeholder="Title, e.g. 10th marksheet" ${dis()}><input type="file" id="w-df" accept=".pdf,.jpg,.jpeg,.png" ${dis()}><button type="button" class="btn ghost sm" id="w-dadd" ${dis()}>${ic('plus', 14)} Add document</button></div></div>
      ${w.docs.length ? `<ul class="doc-l">${w.docs.map((d, i) => `<li>${ic('file', 14)} <b>${esc(d.title)}</b> <small>${esc(d.name)} · ${Math.round(d.size / 1024)} KB${d.data ? '' : ' · preview not stored (demo limit)'}</small>${locked() ? '' : `<button class="link-btn" data-rd="${i}">remove</button>`}</li>`).join('')}</ul>` : '<p class="muted">No documents added yet.</p>'}`; };
    const s1 = () => { const w = W(); return `<div class="dv-banner">${ic('info', 16)} Capture the student's background so the course recommendation and counselling record are complete.</div><div class="co-grid"><div class="field"><label>Area of interest</label><input data-ex="interest" value="${val(w.ex.interest)}" placeholder="e.g. Skin care, Nursing" ${dis()}></div><div class="field"><label>Prior experience</label><select data-ex="experience" ${dis()}>${opts(['None', 'Some exposure', 'Working professional'], w.ex.experience)}</select></div><div class="field"><label>Preferred mode</label><select data-ex="mode" ${dis()}>${opts(['Classroom', 'Hybrid', 'Online'], w.ex.mode)}</select></div><div class="field"><label>Budget comfort</label><select data-ex="budget" ${dis()}>${opts(['Low', 'Medium', 'High'], w.ex.budget)}</select></div></div><div class="field"><label>Career goal</label><input data-ex="goal" value="${val(w.ex.goal)}" ${dis()}></div><div class="field"><label>Counsellor remarks</label><textarea data-ex="remarks" rows="3" ${dis()}>${esc(w.ex.remarks)}</textarea></div>`; };
    const s2 = () => { const w = W(); return `<div class="co-grid"><div class="field"><label>Institute</label><select data-c="instituteId" ${dis()}>${opts(RV.opt.allInstitutes(), w.c.instituteId)}</select></div><div class="field"><label>Batch <i>*</i></label><select data-c="batchId" ${dis()}><option value="">Select batch…</option>${opts(RV.opt.allBatches(w.c.instituteId), w.c.batchId)}</select></div><div class="field"><label>Course</label><select data-c="courseId" ${dis()}>${opts(RV.opt.allCourses(true), w.c.courseId)}</select></div><div class="field"><label>Course fee (₹) <i>*</i></label><input type="number" min="0" data-c="fee" value="${w.c.fee}" ${dis()}><small class="muted">${lim().list ? `Course fee ${inr(lim().list)} · up to ${lim().disc}% discount allowed → minimum ${inr(lim().min)}` : ''}</small></div></div><div class="co-sum">Course fee <b>${inr(w.c.fee)}</b></div>`; };
    const needsRef = (m) => ['UPI', 'Card'].includes(m);
    const payRef = (P) => { const m = P.mode; if (m === 'UPI') return P.ref || ''; if (m === 'Cash') return ['Received by ' + (P.receivedBy || RV.me().name), P.ref ? 'book ' + P.ref : ''].filter(Boolean).join(' · '); if (m === 'Card') return (P.cardType || 'Credit') + ' card ••' + (P.cardLast4 || '') + (P.ref ? ' · auth ' + P.ref : ''); if (m === 'Online') return [P.gateway || 'Online', P.ref].filter(Boolean).join(' · '); if (m === 'EMI') return [P.partner, P.loanNo ? 'loan ' + P.loanNo : '', P.tenure + ' months'].filter(Boolean).join(' · '); return P.ref || ''; };
    const payViz = () => { const w = W(); const P = w.pay; const fee = +w.c.fee || 0; const amt = Math.min(fee, Math.max(0, +P.amount || 0)); const bal = Math.max(0, fee - amt); const pct = fee ? Math.round(amt / fee * 100) : 0; const emi = P.mode === 'EMI'; const ten = Math.max(1, +P.tenure || 1);
      const tile = (l, v, cls) => `<div class="pay-tile ${cls || ''}"><small>${l}</small><b>${v}</b></div>`;
      return `<div class="pay-bar" title="${pct}% of the course fee"><i style="width:${pct}%"></i></div>
        <div class="pay-tiles">${tile('Course fee', inr(fee))}${tile(emi ? 'Down payment' : 'Paying now', inr(amt), 'now')}${emi ? tile('Financed', inr(bal), 'bal') + tile('Per month × ' + ten, inr(Math.ceil(bal / ten)), 'bal') : tile('Balance', inr(bal), 'bal')}</div>`; };
    const s3 = () => {
      const w = W(); const P = w.pay; const lm = lim(); if (P.mode === 'EMI' && lm.inst < 2) P.mode = 'UPI'; if (!lm.tenures.includes(+P.tenure)) P.tenure = lm.tenures[lm.tenures.length - 1]; const emi = P.mode === 'EMI'; const modes = MODES.filter((x) => x !== 'EMI' || lm.inst >= 2);
      P.cardType = P.cardType || 'Credit'; P.gateway = P.gateway || 'Razorpay'; if (P.receivedBy == null) P.receivedBy = RV.me().name; if (P.cardLast4 == null) P.cardLast4 = '';
      const pos = +P.amount > 0; const rq = pos ? ' <i>*</i>' : ''; const D = dis(); const fee = +w.c.fee || 0;
      const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
      const inp = (k, ph, extra) => `<input data-pay="${k}" value="${val(P[k])}" placeholder="${ph || ''}" ${extra || ''} ${D}>`;
      const sel = (k, list) => `<select data-pay="${k}" ${D}>${opts(list, P[k])}</select>`;
      let fields = '';
      if (P.mode === 'UPI') fields = field('UPI transaction ID <small>(optional)</small>', inp('ref', 'e.g. 4012…'));
      else if (P.mode === 'Cash') fields = field('Received by', inp('receivedBy')) + field('Cash receipt / book no. <small>(optional)</small>', inp('ref'));
      else if (P.mode === 'Card') fields = field('Card type', sel('cardType', ['Debit', 'Credit'])) + field('Last 4 digits' + rq, inp('cardLast4', '1234', 'maxlength="4" inputmode="numeric"')) + field('Approval / auth code <small>(optional)</small>', inp('ref'));
      else if (P.mode === 'Online') fields = field('Payment gateway', sel('gateway', ['Razorpay', 'PayU', 'Cashfree', 'Paytm', 'Other'])) + field('Transaction / order ID' + rq, inp('ref'));
      else if (emi) fields = field('Finance partner <i>*</i>', sel('partner', S.partners)) + field('Tenure (months)', sel('tenure', lm.tenures)) + field('Loan / approval no. <small>(if known)</small>', inp('loanNo'));
      const chips = (emi ? [0, 10, 20, 30, 50] : [0, 25, 50, 75, 100]).map((pc) => { const v = Math.round(fee * pc / 100); const on = (+P.amount || 0) === v; return `<button type="button" class="pay-chip ${on ? 'on' : ''}" data-payp="${pc}" ${D}>${pc === 0 ? 'None' : pc === 100 ? 'Full fee' : pc + '%'}</button>`; }).join('');
      return `<div class="dv-banner">${ic('info', 16)}<span>How will the student pay the course fee of <b>${inr(w.c.fee)}</b>? Enter what is paid at counselling — it is added to the student's Student fees account with a receipt. This course allows up to <b>${lm.inst}</b> instalment${lm.inst > 1 ? 's' : ''}.</span></div>
        <div class="field"><label>Mode of payment <i>*</i></label><div class="co-seg">${modes.map((x) => `<button type="button" class="${P.mode === x ? 'on' : ''}" data-pm="${x}" ${D}>${x}</button>`).join('')}</div></div>
        <div class="pay-card"><div class="pay-head"><b>${emi ? 'Down payment now' : 'Amount paid now'}</b><small>Leave at ₹0 if nothing is collected now</small></div>
          <div class="pay-amt"><span class="rs">₹</span><input type="number" min="0" max="${fee || ''}" data-pay="amount" value="${P.amount == null ? 0 : P.amount}" ${D}></div>
          ${D ? '' : `<div class="pay-chips">${chips}</div>`}<div id="pay-viz">${payViz()}</div></div>
        ${fields ? `<div class="pay-det"><div class="pay-dh">${esc(P.mode)} details</div><div class="co-grid">${fields}</div></div>` : ''}`;
    };
    const payRows = (P, c) => { const amt = Math.max(0, +P.amount || 0); const bal = Math.max(0, (+c.fee || 0) - amt); const rows = [['Mode of payment', esc(P.mode)], [P.mode === 'EMI' ? 'Down payment now' : 'Amount paid now', inr(amt)], ['Balance to pay', inr(bal)]];
      if (P.mode === 'UPI') rows.push(['UPI transaction ID', esc(P.ref || '—')]); else if (P.mode === 'Cash') rows.push(['Received by', esc(P.receivedBy || '—')], ['Cash receipt / book no.', esc(P.ref || '—')]); else if (P.mode === 'Card') rows.push(['Card', esc((P.cardType || 'Credit') + ' ••' + (P.cardLast4 || '—'))], ['Approval / auth code', esc(P.ref || '—')]); else if (P.mode === 'Online') rows.push(['Gateway', esc(P.gateway || '—')], ['Transaction / order ID', esc(P.ref || '—')]); else if (P.mode === 'EMI') rows.push(['Finance partner', esc(P.partner)], ['Tenure', P.tenure + ' months'], ['Monthly instalment', inr(Math.ceil(bal / Math.max(1, +P.tenure || 1)))], ['Loan / approval no.', esc(P.loanNo || '—')]);
      return rows; };
    const s4 = () => {
      const w = W(); const l = L(); const P = w.pay; const c = w.c; const out = w.out || 'enrol'; const open = (w.rvOpen = w.rvOpen || []);
      /* one collapsible row per section; the tick shows whether the required details are filled in */
      const sec = (key, title, step, done, pairs) => { const on = open.includes(key);
        return `<div class="rv-row ${on ? 'open' : ''}"><div class="rv-rh"><button type="button" class="rv-tg" data-rvt="${key}" aria-expanded="${on}"><span class="rv-tick ${done ? 'ok' : 'warn'}">${ic(done ? 'check' : 'alert', 14)}</span><b>${title}</b><span class="rv-st">${done ? 'Complete' : 'Needs attention'}</span><span class="rv-chev">${ic('chevd', 16)}</span></button>${locked() ? '' : `<button type="button" class="link-btn" data-go="${step}">Edit</button>`}</div>${on ? `<div class="rv-rb">${UI.kv(pairs)}</div>` : ''}</div>`; };
      const choice = (id, title, text) => `<label class="rv-ch ${out === id ? 'on' : ''}"><input type="radio" name="rv-out" data-out="${id}" ${out === id ? 'checked' : ''} ${dis()}><span><b>${title}</b><small>${text}</small></span></label>`;
      return `<div class="rv-sum">${UI.avatar(l.name, 38)}<div><b>${esc(l.name)}</b><small>${esc(l.mobile)} · ${esc(RV.name('courses', c.courseId))} · fee ${inr(c.fee)} · paying now ${inr(Math.max(0, +P.amount || 0))}</small></div></div>
        <div class="rv-list">
        ${sec('p', 'Profile & documents', 0, !!(w.p.qualification && w.p.qualification.trim()), [['Qualification', esc(w.p.qualification || '—')], ['Date of birth', w.p.dob ? RV.fmtDate(w.p.dob) : '—'], ['Gender', esc(w.p.gender)], ['Address', esc(w.p.address || '—')], ['Heard from', esc(w.p.heard)], ['Documents', (w.photo ? 'Photo + ' : '') + w.docs.length + ' file(s)'], ['Enquiry notes', esc(w.p.goals || '—')]])}
        ${sec('a', 'Counselling assessment', 1, true, [['Area of interest', esc(w.ex.interest || '—')], ['Experience', esc(w.ex.experience)], ['Preferred mode', esc(w.ex.mode)], ['Budget', esc(w.ex.budget)], ['Career goal', esc(w.ex.goal || '—')], ['Remarks', esc(w.ex.remarks || '—')]])}
        ${sec('c', 'Course & fees', 2, !!(c.instituteId && c.courseId && +c.fee > 0), [['Institute', esc(RV.name('institutes', c.instituteId))], ['Batch', esc(c.batchId ? RV.name('batches', c.batchId) : '—')], ['Course', esc(RV.name('courses', c.courseId))], ['Course fee', inr(c.fee)]])}
        ${sec('y', 'Payment', 3, true, payRows(P, c))}</div>
        <div class="rv-t">Counselling outcome <i>*</i></div>
        <div class="rv-chs">${choice('enrol', 'Will enrol', 'Appointment is completed and the lead stays in the pipeline, ready to convert.')}${choice('consult', 'Consultation only', 'Not enrolling now. A re-contact follow-up is set for 7 days.')}</div>
        ${out === 'consult' ? `<div class="field"><label>Reason <small>(why not enrolling)</small></label><input data-outnote="1" value="${val(w.outNote)}" placeholder="e.g. wants to think, budget, will join next intake" ${dis()}></div>` : ''}`;
    };
    const BODY = [s0, s1, s2, s3, s4];

    /* ----- render ----- */
    /* left panel: who is being counselled — the row that was clicked */
    const side = () => {
      const a = A(); const l = L(); const w = W(); const hist = ((l && l.history) || []).slice(-3).reverse(); const calls = RV.db.calls.filter((c) => l && c.enquiryId === l.id).length;
      const paid = a.payment ? a.payment.paid : a.consult ? a.consult.fee : 0;
      return `<div class="cw-id">${UI.avatar(l ? l.name : a.title, 54)}<div><b>${esc(l ? l.name : a.title)}</b><small>${esc(l ? l.mobile : '')}</small>${l && l.email ? `<small>${esc(l.email)}</small>` : ''}</div></div>
        <div class="cw-badges">${badgeOf(a.status)}${l ? crm.sBadge(crm.statusOf(l)) : ''}</div>
        <div class="cw-t">Appointment</div>${UI.kv([['Booking', esc(a.id)], ['Date', RV.fmtDate(a.date)], ['Time', crm.t12(a.time) + ' · ' + (a.duration || 45) + ' min'], ['Counsellor', esc(RV.name('users', a.hostId))], ['Mode', esc(a.mode || '—')], ['Location', esc(a.location || '—')]])}
        <div class="cw-t">Enquiry</div>${UI.kv([['Interested in', esc(RV.name('courses', l ? l.courseId : ''))], ['Source', esc(l ? l.source : '—')], ['Institute', esc(l && l.instituteId ? RV.name('institutes', l.instituteId) : '—')], ['Telecaller', esc(l && l.counsellorId ? RV.name('users', l.counsellorId) : '—')], ['Enquired on', l ? RV.fmtDate(l.createdOn) : '—'], ['Calls so far', calls], ['Follow-ups', (l && l.fu && l.fu.count) || 0]])}
        ${l && l.notes ? `<div class="cw-t">Enquiry notes</div><p class="cw-n">${esc(l.notes)}</p>` : ''}
        ${a.notes ? `<div class="cw-t">Booking notes</div><p class="cw-n">${esc(a.notes)}</p>` : ''}
        ${hist.length ? `<div class="cw-t">Recent activity</div><ul class="timeline">${hist.map((h) => `<li><b>${esc(h.text)}</b><small>${esc(h.by)} · ${RV.fmtDT(h.at)}</small></li>`).join('')}</ul>` : ''}
        ${a.payment || a.consult || a.discount ? `<div class="cw-t">Money</div>${UI.kv([['Net fee', a.payment ? inr(a.payment.net) : '—'], ['Paid', paid ? inr(paid) : '—'], ['Discount', a.discount ? (a.discount.type === 'percent' ? a.discount.value + '%' : inr(a.discount.value)) + ' · ' + a.discount.status : '—'], ['Invoice', a.invoice ? esc(a.invoice.no) : '—']])}` : ''}`;
    };
    const badgeOf = (st) => UI.badge(st, { Scheduled: 'blue', Rescheduled: 'amber', 'In Counselling': 'amber', 'Awaiting Terms': 'amber', Invoiced: 'violet', Converted: 'green', 'Consultation Only': 'gray' }[st]);
    const draw = () => {
      const w = W(); const a = A(); const lk = locked();
      host.innerHTML = `<div class="cw-wrap"><aside class="cw-side">${side()}</aside><div class="cw-main"><ol class="flow co-steps">${crm.WIZ.map((s, i) => `<li class="${i < w.step ? 'done' : i === w.step ? 'on' : ''} ${i > w.max ? 'off' : ''}" data-go="${i}"><span>${i + 1}</span>${s[0]}</li>`).join('')}</ol>${lk ? `<div class="dv-banner">${ic('shield', 15)} Read-only — ${['Completed', 'Consultation Only'].includes(a.status) ? 'the counselling details were saved' + (a.counsel ? ' on ' + RV.fmtDT(a.counsel.at) : '') + '.' : 'this record is closed.'}</div>` : ''}${err ? `<div class="late-note">${ic('alert', 15)} ${esc(err)}</div>` : ''}<div class="co-step">${BODY[w.step]()}</div></div></div>`;
      const last = w.step === 4; const label = last ? 'Save counselling details' : 'Save & next';
      const btns = [{ label: 'Close', cls: 'ghost' }];
      if (w.step > 0) btns.push({ label: 'Back', cls: 'ghost', icon: 'chevl', close: false, onClick: () => { w.step--; err = ''; draw(); return false; } });
      if (!(last && lk)) btns.push({ label: lk && !last ? 'Next' : label, cls: 'primary', icon: last ? 'check' : 'chevr', close: false, onClick: () => { next(); return false; } });
      m.setFooter(btns);
    };
    const setPollers = () => { polls.forEach(clearInterval); polls = []; const w = W(); if (w.step === 4 && A().terms && A().terms.sentAt && !A().terms.acceptedAt) polls.push(setInterval(() => { if (A().terms && A().terms.acceptedAt) { UI.toast('The student accepted the terms.'); setPollers(); draw(); } }, 5000)); if (w.step === 2 && A().discount && A().discount.status === 'Pending') polls.push(setInterval(() => { const d = A().discount; if (d && d.status !== 'Pending') { UI.toast('Discount ' + d.status.toLowerCase() + '.'); setPollers(); draw(); } }, 4000)); };

    /* ----- input wiring ----- */
    host.oninput = (e) => { const el = e.target; const w = W(); if (el.dataset.outnote !== undefined) { w.outNote = el.value; return; } const g = ['p', 'ex', 'c', 'pay', 'dsc'].find((k) => el.dataset[k] !== undefined); if (g) { w[g][el.dataset[g]] = el.type === 'number' ? el.value : el.value; if (g === 'pay' && el.dataset.pay === 'amount') { const n = RV.$('#pay-viz', host); if (n) n.innerHTML = payViz(); } if (g === 'c' && el.dataset.c === 'fee') { const n = RV.$('.co-sum', host); if (n) n.innerHTML = `Fee ${inr(w.c.fee)}${discAmt(A()) ? ` · discount −${inr(discAmt(A()))}` : ''} · <b>Net ${inr(net())}</b>`; } } };
    host.onchange = (e) => {
      const el = e.target; const w = W(); err = '';
      if (el.id === 'w-photo') return addFile(el, true); if (el.dataset.payf === 'free') { w.pay.free = el.checked; return draw(); }
      if (el.dataset.c === 'instituteId') { w.c.instituteId = el.value; w.c.batchId = ''; return draw(); } if (el.dataset.c === 'courseId') { w.c.courseId = el.value; const f1 = RV.fees ? RV.fees.net(course()) : Math.round((course().hours || 40) * 100); W().c.fee = f1; return draw(); }
      if (el.dataset.pay === 'mode') { w.pay.mode = el.value; w.pay.gw = null; return draw(); } if (el.dataset.pay === 'tenure' || el.dataset.pay === 'partner') { w.pay[el.dataset.pay] = el.value; return draw(); } if (el.dataset.dsc === 'type') { w.dsc.type = el.value; }
    };
    const addFile = (inp, isPhoto) => {
      const f = inp.files && inp.files[0]; if (!f) return; const w = W();
      if (isPhoto) { if (!/^image\//.test(f.type)) { err = 'The photo must be an image.'; inp.value = ''; return draw(); } if (f.size > 2 * 1048576) { err = 'The photo must be 2 MB or smaller.'; inp.value = ''; return draw(); } }
      else { if (!DOC_EXT.test(f.name)) { err = 'Documents must be PDF, JPG or PNG.'; inp.value = ''; return draw(); } if (f.size > 5 * 1048576) { err = 'A document must be 5 MB or smaller.'; inp.value = ''; return draw(); } }
      const rd = new FileReader(); rd.onload = () => { const rec = { name: f.name, size: f.size, type: f.type, data: f.size <= 150 * 1024 ? rd.result : null }; if (isPhoto) w.photo = rec; else { rec.title = (RV.$('#w-dt', host).value || '').trim() || f.name; w.docs.push(rec); } RV.save(); err = ''; draw(); }; rd.readAsDataURL(f);
    };
    host.onclick = (e) => {
      { const ch = e.target.closest('[data-payp]'); if (ch && !ch.disabled) { W().pay.amount = Math.round((+W().c.fee || 0) * (+ch.dataset.payp) / 100); return draw(); } }
      const q = (s) => e.target.closest(s); const w = W(); err = '';
      const tg = q('[data-rvt]'); if (tg) { const k = tg.dataset.rvt; const i = (w.rvOpen = w.rvOpen || []).indexOf(k); if (i >= 0) w.rvOpen.splice(i, 1); else w.rvOpen.push(k); return draw(); }
      const go = q('[data-go]'); if (go) { const i = +go.dataset.go; if (i <= w.max) { w.step = i; setPollers(); draw(); } return; }
      if (q('#w-dadd')) { const inp = RV.$('#w-df', host); if (!inp.files[0]) { err = 'Choose a document file first.'; return draw(); } return addFile(inp, false); }
      const rd = q('[data-rd]'); if (rd) { w.docs.splice(+rd.dataset.rd, 1); RV.save(); return draw(); }
      const ou = q('[data-out]'); if (ou) { w.out = ou.dataset.out; return draw(); }
      const pm = q('[data-pm]'); if (pm) { w.pay.mode = pm.dataset.pm; return draw(); }
      const pt = q('[data-pt]'); if (pt) { w.pay.type = pt.dataset.pt; return draw(); }
      if (q('#w-dreq')) return requestDiscount(); if (q('#w-dwd')) { const a = A(); a.discount.status = 'Cancelled'; RV.save(); setPollers(); return draw(); } if (q('#w-dnew')) { A().discount = null; RV.save(); return draw(); } if (q('#w-dref')) return draw();
      if (q('#w-gw')) return gateway();
      if (q('#w-chk')) { if (A().terms.acceptedAt) { UI.toast('The student accepted the terms.'); return draw(); } return UI.toast('Still waiting for the student to accept.', 'warn'); }
      if (q('#w-rsend')) { UI.toast('Terms SMS re-sent to ' + L().mobile + '.'); A().terms.sentAt = RV.stamp(); RV.save(); return draw(); }
      if (q('#w-link')) return accept('sms_link'); if (q('#w-person')) { if (!A().terms.sentAt) return UI.toast('Send the terms first.', 'warn'); return accept('in_person'); }
      if (q('#w-inv')) return crm.printDoc('Invoice', invoiceHtml(A())); if (q('#w-dl')) return crm.printDoc('Invoice', invoiceHtml(A()));
    };
    const accept = (via) => { const a = A(); a.terms.acceptedAt = RV.stamp(); a.terms.via = via; const C = crm.ensure(); C.invSeq = (C.invSeq || 0) + 1; a.invoice = { no: `INV-${new Date().getFullYear()}-${String(C.invSeq).padStart(4, '0')}`, at: RV.stamp() }; a.status = 'Invoiced'; RV.logLead(L(), `Terms accepted (${via === 'in_person' ? 'in person' : 'SMS link'}) · invoice ${a.invoice.no}`); RV.audit('appointments', 'Terms accepted', a.id); RV.save(); setPollers(); UI.toast('Terms accepted — invoice ' + a.invoice.no + ' generated.'); draw(); };
    const requestDiscount = () => {
      const w = W(); const fee = +w.c.fee || 0; const v = +w.dsc.value; const cap = S.maxDiscount;
      if (!v || v <= 0) { err = 'Enter the discount value.'; return draw(); } if (String(w.dsc.reason).trim().length < 3) { err = 'Give a reason of at least 3 characters.'; return draw(); }
      const pc = w.dsc.type === 'percent' ? v : (v / Math.max(1, fee)) * 100; if (pc > cap + 1e-9) { err = `A discount above ${cap}% of the fee needs the Administrator.`; return draw(); }
      A().discount = { type: w.dsc.type, value: v, reason: String(w.dsc.reason).trim(), status: 'Pending', by: RV.me().id, at: RV.stamp() };
      RV.notify('crm_discount_req', { roles: ['admin', 'institute'], title: 'Discount approval needed', text: `${A().title} · ${w.dsc.type === 'percent' ? v + '%' : inr(v)} — ${A().discount.reason}`, link: '#/appointments' }); RV.logLead(L(), `Discount requested: ${w.dsc.type === 'percent' ? v + '%' : inr(v)} — ${A().discount.reason}`); RV.save(); UI.toast('Discount sent for approval.'); setPollers(); draw();
    };
    const gateway = () => {
      const w = W(); const amt = w.pay.type === 'consultation' ? +w.pay.fee : +w.pay.amount;
      if (!amt || amt < 1) { err = 'Enter an amount of at least ₹1 first.'; return draw(); }
      const g = UI.modal({ title: 'Demo payment gateway', subtitle: inr(amt), size: 'sm', persistent: true, body: `<p class="muted">Stand-in for the online checkout. No money moves.</p><div class="co-net">Pay ${inr(amt)} for ${esc(A().title)}</div>`, footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Pay now', cls: 'primary', icon: 'wallet', onClick: () => { const rnd = () => Math.random().toString(36).slice(2, 12); w.pay.gw = { order: 'order_' + rnd(), payment: 'pay_' + rnd(), sig: 'demo' }; w.pay.ref = w.pay.gw.payment; RV.save(); draw(); } }] });
    };

    /* ----- save & advance ----- */
    const next = () => {
      const w = W(); const a = A(); err = ''; const lk = locked();
      if (!lk) {
        if (w.step === 0 && !w.p.qualification.trim()) { err = 'Select the prior qualification.'; return draw(); }
        if (w.step === 2) { if (!w.c.batchId) { err = 'Choose a batch.'; return draw(); } if (!(+w.c.fee > 0)) { err = 'Enter the course fee.'; return draw(); } const lm = lim(); if (lm.list && +w.c.fee < lm.min) { err = `The fee is below the allowed discount — this course allows up to ${lm.disc}% off (minimum ${inr(lm.min)}).`; return draw(); } }
        if (w.step === 3) { const P = w.pay; const amt = +P.amount || 0; const fee = +w.c.fee || 0; if (amt < 0 || amt > fee) err = `The amount paid now must be between ₹0 and the course fee of ${inr(fee)}.`; else if (P.mode === 'EMI' && amt >= fee) err = 'For EMI the down payment must be less than the course fee.'; else if (amt > 0 && P.mode === 'Card' && !/^\d{4}$/.test(String(P.cardLast4 || ''))) err = 'Enter the last 4 digits of the card.'; else if (amt > 0 && P.mode === 'Online' && !String(P.ref || '').trim()) err = 'Enter the transaction / order ID.'; if (err) return draw(); }
        if (w.step === 3 && w.pay.mode === 'EMI' && !w.pay.partner) { err = 'Choose the finance partner.'; return draw(); }
        if (w.step === 3 && w.pay.mode === 'EMI' && +w.pay.tenure > lim().inst) { err = `This course allows up to ${lim().inst} instalments.`; return draw(); }
        if (w.step === 0 && a.status !== 'In Counselling' && ['Scheduled', 'Rescheduled'].includes(a.status)) { a.status = 'In Counselling'; RV.logLead(L(), 'Counselling started'); }
      }
      if (w.step === 4) return save();
      w.step++; w.max = Math.max(w.max, w.step); RV.save(); draw();
    };
    const save = () => {
      const a = A(); const w = W(); const l = L(); if (locked()) return m.close();
      { const cr = course(); if (w.out !== 'consult' && cr.status && cr.status !== 'Published') { err = `${cr.name} is ${cr.status} — only Published courses can be enrolled. Publish it first or choose another course.`; w.step = 2; return draw(); } }
      { const lm = lim(); if (lm.list && +w.c.fee < lm.min) { err = `The fee is below the allowed discount — this course allows up to ${lm.disc}% off (minimum ${inr(lm.min)}).`; w.step = 2; return draw(); } if (w.pay.mode === 'EMI' && (lm.inst < 2 || +w.pay.tenure > lm.inst)) { err = `This course allows up to ${lm.inst} instalments.`; w.step = 3; return draw(); } }
      a.counsel = { at: RV.stamp(), by: RV.me().id, instituteId: w.c.instituteId, batchId: w.c.batchId, courseId: w.c.courseId, fee: +w.c.fee, mode: w.pay.mode, amount: Math.max(0, +w.pay.amount || 0), payRef: payRef(w.pay), cardType: w.pay.mode === 'Card' ? w.pay.cardType : '', cardLast4: w.pay.mode === 'Card' ? w.pay.cardLast4 : '', gateway: w.pay.mode === 'Online' ? w.pay.gateway : '', receivedBy: w.pay.mode === 'Cash' ? w.pay.receivedBy : '', ref: w.pay.ref || '', partner: w.pay.mode === 'EMI' ? w.pay.partner : '', tenure: w.pay.mode === 'EMI' ? +w.pay.tenure : 0, loanNo: w.pay.mode === 'EMI' ? w.pay.loanNo : '', qualification: w.p.qualification, goal: w.ex.goal };
      const consult = w.out === 'consult'; a.counsel.outcome = consult ? 'consult' : 'enrol'; a.counsel.reason = consult ? String(w.outNote || '').trim() : '';
      if (consult) { a.consult = { free: true, fee: 0, mode: '', ref: '', reason: a.counsel.reason, at: RV.stamp() }; l.nextFollowUp = RV.addDays(RV.today(), 7); } else { l.nextFollowUp = ''; (RV.db.followups || []).forEach((f) => { if (f.status === 'Open' && f.refId === l.id) f.status = 'Done'; }); }
      a.status = consult ? 'Consultation Only' : 'Completed'; a.notes = (a.notes ? a.notes + '\n' : '') + (consult ? 'Consultation only — not enrolling now' + (a.counsel.reason ? ': ' + a.counsel.reason : '') : 'Counselling completed — ' + RV.name('courses', w.c.courseId) + ', ' + inr(w.c.fee) + ' (' + w.pay.mode + ')');
      l.courseId = w.c.courseId || l.courseId; l.instituteId = w.c.instituteId || l.instituteId; if (['New', 'Contacted'].includes(l.stage)) RV.moveLead(l, 'Counselling');
      let conv = null;
      if (!consult) { const cv = { address: w.p.address, instituteId: w.c.instituteId, batchId: w.c.batchId, gender: w.p.gender, dob: w.p.dob, qualification: w.p.qualification, courseId: w.c.courseId };
        if (l.convertedStudentId && RV.get('students', l.convertedStudentId)) { const r0 = RV.enroll(l.convertedStudentId, w.c.courseId, false, 'Individual'); conv = { rec: RV.get('students', l.convertedStudentId), r: r0 }; if (!r0.error) { l.stage = 'Enrolled'; l.nextFollowUp = ''; RV.logLead(l, 'Enrolled in ' + RV.name('courses', w.c.courseId)); } }
        else conv = crm.convertLead(l, cv);
        if (conv && conv.rec) { a.studentId = conv.rec.id; a.counsel.studentId = conv.rec.id; if (RV.studentFees && !(conv.r && conv.r.error)) { const acct = RV.studentFees.ensureFor(conv.rec.id, w.c.courseId, { total: +w.c.fee, mode: w.pay.mode }); acct.planMode = w.pay.mode; if (w.pay.mode === 'EMI') acct.emi = { partner: w.pay.partner, tenure: +w.pay.tenure, loanNo: w.pay.loanNo || '', financed: Math.max(0, +w.c.fee - (+w.pay.amount || 0)) }; if ((+w.pay.amount || 0) > 0 && !acct.payments.length) RV.studentFees.addPayment(acct, { amount: +w.pay.amount, mode: w.pay.mode, ref: payRef(w.pay), notes: w.pay.mode === 'EMI' ? 'Down payment at counselling' : 'Paid at counselling', date: RV.today() }); } } }
      RV.logLead(l, consult ? 'Consultation only — not enrolling now' + (a.counsel.reason ? ' (' + a.counsel.reason + ')' : '') + '; re-contact in 7 days' : 'Counselling completed — ' + RV.name('courses', w.c.courseId) + ' · ' + inr(w.c.fee) + ' · pay by ' + w.pay.mode); RV.audit('appointments', 'Counselling saved', a.id); RV.save();
      m.close(); UI.toast(consult ? 'Saved as consultation only.' : conv && conv.rec && !(conv.r && conv.r.error) ? `Counselling saved — ${conv.rec.name} enrolled in ${RV.name('courses', w.c.courseId)} (${conv.rec.id}).` : 'Counselling details saved.' + (conv && conv.r && conv.r.error ? ' ' + conv.r.error : ''));
      if (conv && conv.pw && RV.showCredentials) RV.showCredentials(conv.rec, conv.pw);
    };
    if (['Completed', 'Consultation Only'].includes(a0.status) && a0.counsel) { const w0 = W(); w0.step = 4; w0.max = 4; } draw();
  };
})();
