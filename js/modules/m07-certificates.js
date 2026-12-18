/* Module 7 — Certificate Management (dual-stage approval, frozen design, QR verification, payable trigger) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const role = () => RV.role(); const me = () => RV.me();
  const FLOW = ['Completion & eligibility', 'Admin approval', 'Institute approval', 'Approved for issue', 'Issued + payable'];
  const ST = ['Pending Admin Approval', 'Pending Institute Approval', 'Approved for Issue', 'Issued', 'Returned for Correction'];
  let tabsApi = null;

  const P = {
    adminApprove: (c) => role() === 'admin' && c.status === 'Pending Admin Approval',
    instApprove: (c) => role() === 'institute' && c.instituteId === me().instituteId && c.status === 'Pending Institute Approval',
    ret: (c) => (role() === 'admin' && ['Pending Admin Approval', 'Pending Institute Approval', 'Approved for Issue'].includes(c.status)) || (role() === 'institute' && c.instituteId === me().instituteId && c.status === 'Pending Institute Approval'),
    issue: (c) => role() === 'admin' && c.status === 'Approved for Issue',
    resubmit: (c) => role() === 'admin' && c.status === 'Returned for Correction',
    cancel: (c) => role() === 'admin' && c.status === 'Issued',
    download: (c) => c.status === 'Issued'
  };
  const verifyUrl = (no) => location.href.replace(/app\.html.*$/, '') + 'verify.html?no=' + encodeURIComponent(no);
  const idx = (c) => ({ 'Pending Admin Approval': 1, 'Pending Institute Approval': 2, 'Approved for Issue': 3, Issued: 5, Cancelled: 5, Revoked: 5, 'Returned for Correction': 0 }[c.status]);
  const dots = (c) => `<div class="dots" title="${esc(c.status)}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= idx(c) ? 'on' : ''} ${i === idx(c) + 1 && c.status !== 'Returned for Correction' && idx(c) < 5 ? 'next' : ''}"></i>`).join('')}</div>`;

  /* Attendance / score shown in lists: issued certificates keep the values frozen at issue; open requests show the current values.
     A missing value (no attendance or score recorded yet) shows a dash, never 'null%'. */
  const payoutLine = (c) => (RV.payouts && RV.payouts.lineInfo ? RV.payouts.lineInfo(c.studentId, c.courseId) : null);
  const payableOf = (c) => { const v = c.payableId ? RV.get('vouchers', c.payableId) : null; return v && v.status !== 'Reversed' ? v : null; };
  /* payment status of an approved pro-forma line: Not paid / Partially paid / Paid */
  const proformaStatus = (l) => (l.paid <= 0 ? 'Not paid' : l.paid >= l.amount ? 'Paid' : 'Partially paid');
  const proformaBadge = (l) => UI.badge(proformaStatus(l), { Paid: 'green', 'Partially paid': 'amber', 'Not paid': 'red' }[proformaStatus(l)]);
  const pctText = (v) => (v == null ? '—' : v + '%');
  const ruleVals = (c) => { if (c.frozen) return { att: c.frozen.att, score: c.frozen.score }; const en = RV.get('enrollments', c.enrollmentId); return en ? RV.eligibility(en) : { att: c.att, score: c.score }; };

  /* ---------- certificate artwork ---------- */
  function certHtml(c, dsg) {
    const f = c.frozen; const d = dsg || (f && f.design) || RV.certCfg(); const st = RV.get('students', c.studentId), course = RV.get('courses', c.courseId), inst = RV.get('institutes', c.instituteId);
    const name = f ? f.studentName : st.name, cname = f ? f.courseName : course.name, hrs = f ? f.courseHours : course.hours, iname = f ? f.instituteName : inst.name; const logo = f ? f.logo : c.logoSnapshot || RV.activeLogo(inst);
    const no = c.certNo || 'AWAITING-ISSUE'; const date = f ? f.issuedOn : RV.today(); const liveEn = !f && RV.get('enrollments', c.enrollmentId); const live = liveEn ? RV.eligibility(liveEn) : null; const att = f ? f.att : live ? live.att : c.att, sc = f ? f.score : live ? live.score : c.score;
    const body = esc(d.body || '').replace(/\{student\}/g, '<b>' + esc(name) + '</b>').replace(/\{course\}/g, '<b>' + esc(cname) + '</b>').replace(/\{score\}/g, esc(sc == null ? '—' : sc)).replace(/\{date\}/g, esc(RV.fmtDate(date))).replace(/\{no\}/g, esc(no));
    const img = (src, h) => '<img class="cert-img" style="height:' + h + 'px" src="' + src + '" alt="">';
    const slots = { left: '', center: '', right: '' };
    if (d.showLogo !== false) slots[d.logoPos || 'left'] += d.logoImage ? img(d.logoImage, 54) : RV.logoHtml(logo, 54);
    (d.logos || []).forEach((l) => { slots[l.position || 'right'] += img(l.image, 46); });
    const ph = st.photo ? '<img class="cert-ph ' + (d.profileShape === 'square' ? 'sq' : '') + '" src="' + st.photo + '" alt="">' : '<span class="cert-ph ini ' + (d.profileShape === 'square' ? 'sq' : '') + '">' + esc(name.split(' ').map((w) => w[0]).slice(0, 2).join('')) + '</span>';
    const pp = d.profilePos || 'center'; const top = pp.startsWith('top-'); const side = top ? pp.slice(4) : pp;
    if (d.showProfile && top) slots[side] += ph;
    const photoRow = d.showProfile && !top ? '<div class="cert-phrow ' + side + '">' + ph + '</div>' : '';
    return '<div class="cert ct-' + String(d.template || 'Classic').toLowerCase() + ' ' + (c.certNo ? '' : 'preview') + '" style="--ca:' + esc(d.accent || '#B8892B') + '"><div class="cert-in"><div class="cert-top"><div class="cert-slot l">' + slots.left + '</div><div class="cert-slot c">' + (slots.center || '<div class="cert-org"><b>' + esc(iname) + '</b><small>Authorised partner institute of Rivan EduSphere</small></div>') + '</div><div class="cert-slot r">' + slots.right + '</div></div>' + photoRow +
      '<div class="cert-kind">' + esc(d.type || 'Completion') + '</div><div class="cert-title">' + esc(d.title || 'Certificate of Completion') + '</div><div class="cert-p cert-body">' + body + '</div>' +
      '<p class="cert-p small">' + hrs + ' learning hours · Attendance ' + (att == null ? '—' : att + '%') + '</p>' +
      '<div class="cert-foot"><div class="sigb"><div class="sig"></div><small>' + esc(iname.split(' ').slice(0, 3).join(' ')) + ' — Director</small></div>' + (d.showQr !== false ? '<div class="cert-qr">' + UI.qr(no, 78) + '<small>' + esc(no) + '</small><small>Issued ' + RV.fmtDate(date) + '</small></div>' : '<div class="cert-qr"><small>' + esc(no) + '</small><small>Issued ' + RV.fmtDate(date) + '</small></div>') +
      '<div class="sigb">' + (d.sigImage ? '<img class="sig-img" src="' + d.sigImage + '" alt="">' : '<div class="sig"></div>') + '<small><b>' + esc(d.sigName || 'Platform Admin') + '</b>' + (d.sigRole ? ' · ' + esc(d.sigRole) : '') + '</small></div></div>' +
      (c.certNo ? '' : '<div class="wm">PREVIEW</div>') + (c.status === 'Cancelled' || c.status === 'Revoked' ? '<div class="wm bad">' + c.status.toUpperCase() + '</div>' : '') + '</div></div>';
  }
  function printCert(html) {
    let pr = RV.$('#print-root'); if (!pr) { pr = document.createElement('div'); pr.id = 'print-root'; document.body.appendChild(pr); }
    pr.innerHTML = html; document.body.classList.add('printing'); window.print(); setTimeout(() => { document.body.classList.remove('printing'); pr.innerHTML = ''; }, 700);
  }
  function showCert(c) {
    UI.modal({ title: 'Certificate ' + esc(c.certNo || '(preview)'), subtitle: c.certNo ? 'Immutable design — logo & template frozen at issue.' : 'Preview using the institute’s approved logo.', size: 'lg', body: certHtml(c) + (c.certNo ? `<p class="muted" style="margin-top:12px;font-size:12.5px">${ic('qr', 14)} QR links to <code>${esc(verifyUrl(c.certNo))}</code> (POC pattern is illustrative, not scannable).</p>` : ''),
      footer: [{ label: 'Close', cls: 'ghost' }].concat(c.certNo ? [{ label: 'Open public verification', cls: 'ghost', icon: 'link', close: false, onClick: () => { window.open('verify.html?no=' + encodeURIComponent(c.certNo), '_blank'); return false; } }, { label: 'Print / Save as PDF', cls: 'primary', icon: 'printer', close: false, onClick: () => { printCert(certHtml(c)); return false; } }] : []) });
  }

  /* ---------- actions ---------- */
  const RUN = {
    adminApprove: async (c, done) => {
      const el = RV.eligibility(RV.get('enrollments', c.enrollmentId)); const st = RV.get('students', c.studentId);
      if (!el.ok && !(await UI.confirm({ title: 'Below the minimum — override', confirm: 'Approve anyway', tone: 'danger', text: `<b>${esc(st.name)}</b> did not meet the rules: ${esc(el.reasons.join('; '))}. Approve this certificate as an override?` }))) return;
      if (!(await UI.confirm({ title: 'First-stage (Admin) approval', confirm: 'Approve & forward', text: `Confirm identity, completion and eligibility for <b>${esc(st.name)}</b> (attendance ${el.att}%, score ${el.score}%). The request moves to <b>${esc(RV.name('institutes', c.instituteId))}</b> for second-stage approval.` }))) return;
      const r = RV.certs.adminApprove(c); r.ok ? UI.toast('Approved. ' + RV.name('institutes', c.instituteId) + ' has been notified.') : UI.toast(r.error, 'err'); done();
    },
    instApprove: async (c, done) => {
      const inst = RV.get('institutes', c.instituteId); const logo = RV.activeLogo(inst);
      if (!(await UI.confirm({ title: 'Second-stage (Institute) approval', confirm: 'Approve for issue', text: `Approving captures your institute’s active logo <b>“${esc(logo ? logo.label : 'none')}”</b> and locks the payable rate at <b>${RV.money(RV.rateFor(c.instituteId, c.courseId))}</b>. This cannot be edited afterwards.` }))) return;
      const r = RV.certs.instApprove(c); r.ok ? UI.toast('Approved for issue — Admin can now issue the certificate.') : UI.toast(r.error, 'err'); done();
    },
    ret: async (c, done) => { const n = await UI.note({ title: 'Return for data correction', text: 'Both approvals will be reset and the request returns to Admin for correction.', label: 'What needs correcting?', confirm: 'Return request', tone: 'danger' }); if (!n) return; const r = RV.certs.returnFor(c, n); r.ok ? UI.toast('Returned for correction — approvals reset.', 'warn') : UI.toast(r.error, 'err'); done(); },
    resubmit: async (c, done) => { const r = RV.certs.resubmit(c); r.ok ? UI.toast('Resubmitted — back in the Admin approval queue.') : UI.toast(r.error, 'err'); done(); },
    issue: async (c, done) => {
      const rate = c.lockedRate != null ? c.lockedRate : RV.rateFor(c.instituteId, c.courseId);
      if (!(await UI.confirm({ title: 'Issue certificate', confirm: 'Issue now', text: `This generates a unique certificate number, <b>freezes the logo & template</b>, enables QR verification and creates <b>one payable of ${RV.money(rate)}</b> for ${esc(RV.name('institutes', c.instituteId))}. Duplicate issuance is blocked.` }))) return;
      const r = RV.certs.issue(c); if (!r.ok) UI.toast(r.error, 'err'); else UI.toast(`Issued ${c.certNo}. Payable ${r.voucher.id} (${RV.money(r.voucher.amount)}) created in Accounts.`); done();
    },
    cancel: (c, done) => UI.formModal({ title: 'Cancel or revoke certificate', subtitle: c.certNo, size: 'sm', submit: 'Confirm', fields: [{ key: 'kind', label: 'Action', type: 'select', noBlank: true, options: [{ v: 'cancel', l: 'Cancel (administrative error)' }, { v: 'revoke', l: 'Revoke (misconduct / invalid)' }] }, { key: 'reason', label: 'Reason', type: 'textarea', required: true, hint: 'A reversal voucher is posted in Accounts — the original payable is never deleted.' }], values: { kind: 'cancel' },
      onSubmit: (v) => { const r = RV.certs.cancel(c, v.reason, v.kind === 'revoke'); if (!r.ok) return r.error; UI.toast(`${v.kind === 'revoke' ? 'Revoked' : 'Cancelled'}. Reversal ${r.reversal ? r.reversal.id : ''} posted.`, 'warn'); done(); } }),
    download: (c) => showCert(c)
  };
  const ACTS = [['adminApprove', 'Approve (Admin)', 'check', 'success'], ['instApprove', 'Approve (Institute)', 'check', 'success'], ['issue', 'Issue', 'award', 'primary'], ['ret', 'Return', 'undo', ''], ['resubmit', 'Resubmit', 'refresh', 'primary'], ['cancel', 'Cancel / revoke', 'ban', 'danger'], ['download', 'Certificate', 'download', 'primary']];

  /* ---------- detail ---------- */
  function detail(c, dv) {
    const en = RV.get('enrollments', c.enrollmentId); const el = RV.eligibility(en); const S = RV.db.settings; const st = RV.get('students', c.studentId); const inst = RV.get('institutes', c.instituteId);
    const done = () => { m.close(); dv.refresh(); tabsApi && tabsApi.counts(); setTimeout(() => detail(RV.get('certificates', c.id), dv), 180); };
    const ap = c.approvals; const ret = c.status === 'Returned for Correction';
    const steps = [['Request created', 'System', c.createdAt, true], ['Admin approval', ap.admin && ap.admin.name, ap.admin && ap.admin.at, !!ap.admin], ['Institute approval', ap.institute && ap.institute.name, ap.institute && ap.institute.at, !!ap.institute], ['Issued', c.issuedBy, c.issuedOn, !!c.certNo]];
    const cur = steps.findIndex((s) => !s[3]);
    const m = UI.modal({ title: `Certificate request ${c.id}`, subtitle: `${esc(st.name)} · ${esc(RV.name('courses', c.courseId))} · ${esc(inst.name)}`, size: 'xl',
      body: `<div class="grid g2"><div>
        <div class="card"><div class="card-h"><h3>Status</h3>${UI.badge(c.status)}</div><ol class="stepper">${steps.map((s, i) => `<li class="${s[3] ? 'done' : i === cur && !ret ? 'cur' : ''}"><span>${s[3] ? ic('check', 14) : i + 1}</span><div><b>${s[0]}</b><small>${s[3] ? esc(s[1] || '') + ' · ' + RV.fmtDT(s[2]) : i === cur && !ret ? (i === 1 ? 'Awaiting Platform Admin' : i === 2 ? 'Awaiting ' + esc(inst.name) : 'Awaiting Admin') : 'Not started'}</small></div></li>`).join('')}</ol>${ret ? `<div class="late-note">${ic('alert', 15)} Returned by ${esc(c.returnedBy)}: ${esc(c.returnNote)}</div>` : ''}${c.cancelReason ? `<div class="late-note">${ic('ban', 15)} ${esc(c.status)}: ${esc(c.cancelReason)}</div>` : ''}</div>
        <div class="card sp"><div class="card-h"><h3>Eligibility rules</h3></div><div class="elig"><div class="${el.att != null && el.att >= S.minAttendance ? 'ok' : 'bad'}">${ic(el.att >= S.minAttendance ? 'check' : 'x', 15)} Attendance <b>${el.att == null ? '—' : el.att + '%'}</b> <small>min ${S.minAttendance}%</small></div><div class="${el.score != null && el.score >= S.minScore ? 'ok' : 'bad'}">${ic(el.score >= S.minScore ? 'check' : 'x', 15)} Score <b>${el.score == null ? '—' : el.score + '%'}</b> <small>min ${S.minScore}%</small></div><div class="ok">${ic('check', 15)} Course completed <b>${RV.fmtDate(en.completedOn)}</b></div></div>
          ${UI.kv([['Payable rate', c.lockedRate != null ? RV.money(c.lockedRate) + ' <small class="muted">(locked at approval)</small>' : 'Locked on Institute approval'], ['Frozen logo', c.logoSnapshot ? esc(c.logoSnapshot.label) : 'Captured on Institute approval'], ['Certificate no.', c.certNo ? `<b>${esc(c.certNo)}</b>` : 'Generated on issue'], ['Pro-forma payout', (() => { const l = payoutLine(c); return !l && RV.payoutMode() === 'voucher' ? 'Not used — voucher based payouts' : l && l.state && l.state !== 'Approved' ? `${esc(l.invoiceNo)} ${UI.badge('Awaiting approval', 'blue')}` : l ? `${proformaBadge(l)} <b>${RV.money(l.paid)}</b> paid of ${RV.money(l.amount)} · ${esc(l.invoiceNo)}` : 'Not invoiced'; })()], ['Payments received', (() => { const l = payoutLine(c); const ps = l ? l.payments : []; return ps.length ? ps.map((p) => `<div>${esc(p.id)} · ${RV.fmtDate(p.date)} · ${esc(p.mode)}${p.ref ? ' — ' + esc(p.ref) : ''} · <b>${RV.money(p.amount)}</b>${p.notes ? ' <small class="muted">(' + esc(p.notes) + ')</small>' : ''}</div>`).join('') + '<small class="muted">Payments are made against the whole pro-forma.</small>' : '—'; })()], ['Payable voucher', c.payableId ? `<b>${esc(c.payableId)}</b> · ${esc(RV.name('vouchers', c.payableId, 'status'))}` : '—']])}</div>
        <div class="card sp"><div class="card-h"><h3>Audit trail</h3><small>Who · when · what · why — immutable</small></div><ul class="timeline">${c.log.slice().reverse().map((l) => `<li class="${/Returned|Cancel|Revok/.test(l.action) ? 'bad' : /Issued/.test(l.action) ? 'gold' : ''}"><b>${esc(l.action)}</b><span>${esc(l.note)}</span><small>${esc(l.by)} · ${RV.fmtDT(l.at)}</small></li>`).join('')}</ul></div></div>
        <div><div class="card"><div class="card-h"><h3>Certificate design</h3><small>${c.certNo ? 'Frozen' : 'Preview'}</small></div><div class="cert-scale">${certHtml(c)}</div></div></div></div>`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(ACTS.filter((a) => P[a[0]] && P[a[0]](c) && a[0] !== 'download').map((a) => ({ label: a[1], cls: a[3] || 'ghost', icon: a[2], close: false, onClick: () => { RUN[a[0]](RV.get('certificates', c.id), done); return false; } }))).concat(c.certNo ? [{ label: 'Print / PDF', cls: 'primary', icon: 'printer', close: false, onClick: () => { printCert(certHtml(c)); return false; } }] : []) });
  }

  /* ---------- tabs ---------- */
  function queueTab(panel, issuedOnly) {
    const certs = () => RV.vis.certs().filter((c) => (issuedOnly ? ['Issued', 'Cancelled', 'Revoked'].includes(c.status) : !['Issued', 'Cancelled', 'Revoked'].includes(c.status)));
    const dvc = UI.dataView(panel, { mod: 'certificates', noun: 'certificate', exportName: issuedOnly ? 'certificate-registry' : 'certificate-requests', searchPlaceholder: 'Search student, course, certificate no…', sort: issuedOnly ? 'issuedOn' : 'createdAt', sortDir: -1, deletable: false,
      rows: certs, search: (c) => [RV.name('students', c.studentId), RV.name('courses', c.courseId), c.certNo, c.id, RV.name('institutes', c.instituteId)].join(' '),
      filters: [{ key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(issuedOnly ? ['Issued', 'Cancelled', 'Revoked'] : ST.filter((s) => s !== 'Issued')), match: (c, v) => c.status === v }, { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.institutes, match: (c, v) => c.instituteId === v }, { key: 'course', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (c, v) => c.courseId === v }],
      stats: role() === 'student' ? () => { const l = RV.vis.certs(); return [{ label: 'Requests', value: l.length, icon: 'file', tone: 'blue' }, { label: 'In process', value: l.filter((x) => !['Issued', 'Cancelled', 'Revoked'].includes(x.status)).length, icon: 'clock', tone: 'amber', sub: 'Awaiting approval / issue' }, { label: 'Issued', value: l.filter((x) => x.status === 'Issued').length, icon: 'award', tone: 'green' }, { label: 'Withdrawn', value: l.filter((x) => ['Cancelled', 'Revoked'].includes(x.status)).length, icon: 'ban', tone: 'red' }]; } : undefined,
      summary: () => { if (issuedOnly || role() === 'student') return ''; const l = RV.vis.certs(); return `<div class="pipe">${[['Pending Admin Approval', 'Admin'], ['Pending Institute Approval', 'Institute'], ['Approved for Issue', 'Ready to issue'], ['Returned for Correction', 'Returned']].map((s) => `<div class="pipe-i ${(role() === 'admin' && (s[0] === 'Pending Admin Approval' || s[0] === 'Approved for Issue')) || (role() === 'institute' && s[0] === 'Pending Institute Approval') ? 'mine' : ''}"><b>${l.filter((c) => c.status === s[0]).length}</b><span>${s[0].replace('Pending ', '').replace(' Approval', '')}</span><small>${s[1]}</small></div>`).join('<em>›</em>')}</div>`; },
      columns: [{ key: 'id', label: issuedOnly ? 'Certificate no.' : 'Request', sort: (c) => c.certNo || c.id, render: (c) => `<b>${esc(c.certNo || c.id)}</b><small class="sub">${esc(c.certNo ? c.id : RV.fmtDate(c.createdAt))}</small>`, text: (c) => c.certNo || c.id },
        { key: 'st', label: 'Student', sort: (c) => RV.name('students', c.studentId), render: (c) => UI.person(RV.name('students', c.studentId), RV.name('institutes', c.instituteId, 'code'), 30), text: (c) => RV.name('students', c.studentId) }, { key: 'course', label: 'Course', render: (c) => esc(RV.name('courses', c.courseId)), text: (c) => RV.name('courses', c.courseId) },
        { key: 'rule', label: 'Attend. / Score', render: (c) => { const v = ruleVals(c); return `${pctText(v.att)} · ${pctText(v.score)}`; }, text: (c) => { const v = ruleVals(c); return pctText(v.att) + '/' + pctText(v.score); } }, { key: 'el', label: 'Eligibility', render: (c) => { const en = RV.get('enrollments', c.enrollmentId); const el = en ? RV.eligibility(en) : null; return !el ? '—' : el.ok ? UI.badge('Eligible', 'green') : `<span title="${esc(el.reasons.join('; '))}">${UI.badge('Override needed', 'red')}</span>`; }, text: (c) => { const en = RV.get('enrollments', c.enrollmentId); return en && RV.eligibility(en).ok ? 'Eligible' : 'Override needed'; } }, { key: 'dots', label: 'Pipeline', render: dots, text: () => '' }, { key: 'status', label: 'Status', render: (c) => UI.badge(c.status), text: (c) => c.status }]
        .concat([{ key: 'payout', label: 'Institute payout', render: (c) => { if (payableOf(c)) { const v = payableOf(c); return `<b>${esc(v.id)}</b> ${UI.badge(v.status)}<small class="sub">Payable ${RV.money(v.amount)}</small>`; } const l = payoutLine(c); if (l && l.state && l.state !== 'Approved') return `<b>${esc(l.invoiceNo)}</b> ${UI.badge('Awaiting approval', 'blue')}<small class="sub">Pro-forma ${RV.money(l.amount)}</small>`; return l ? `${proformaBadge(l)} <b class="${l.paid >= l.amount ? 'txt-ok' : ''}">${RV.money(l.paid)}</b> <small class="muted">of ${RV.money(l.amount)} paid</small><small class="sub">${esc(l.invoiceNo)} · approved</small>` : '<span class="muted">Not invoiced</span>'; }, text: (c) => { const v = payableOf(c); if (v) return v.status; const l = payoutLine(c); return l ? (l.state !== 'Approved' ? 'Awaiting approval' : proformaStatus(l)) + ' ' + l.paid : ''; } }])
        .concat(issuedOnly ? [{ key: 'issuedOn', label: 'Issued', sort: (c) => c.issuedOn || '', render: (c) => RV.fmtDate(c.issuedOn) }, { key: 'pay', label: 'Payable', render: (c) => { const v = RV.get('vouchers', c.payableId); return v ? `${esc(v.id)} ${UI.badge(v.status)}` : '—'; }, text: (c) => c.payableId }] : []),
      onOpen: (c, dv) => detail(c, dv),
      actions: ACTS.concat([['proforma', 'Raise pro-forma', 'rupee', 'primary']]).map((a) => ({ id: a[0], label: a[1], icon: a[2], tone: a[3] === 'success' ? 'success' : a[3] === 'primary' ? 'primary' : a[3] === 'danger' ? 'danger' : '', when: a[0] === 'proforma' ? (c) => RV.can('accounts', 'create') && !!RV.payouts && RV.payouts.canRaise(c) : P[a[0]], run: (c, dv) => (a[0] === 'proforma' ? RV.payouts.raise(dv, { inst: c.instituteId, keys: [c.studentId + '|' + c.courseId] }) : RUN[a[0]](c, () => { dv.refresh(); tabsApi && tabsApi.counts(); })) })) });
  }
  function eligTab(panel) {
    UI.dataView(panel, { mod: 'certificates', noun: 'completion', exportName: 'below-minimum', searchPlaceholder: 'Search student or course…', deletable: false,
      rows: () => RV.vis.enrollments().filter((e) => e.state === 'Completed' && !RV.eligibility(e).ok),
      banner: `${ic('info', 16)} Completed courses <b>below the minimum</b> (attendance ≥ ${RV.db.settings.minAttendance}% and score ≥ ${RV.db.settings.minScore}%). They are still sent to the approval pipeline, flagged <b>Override needed</b>, so approvers decide. Change the minimums under Certificate settings → Numbering.`,
      search: (e) => RV.name('students', e.studentId) + ' ' + RV.name('courses', e.courseId),
      columns: [{ key: 'st', label: 'Student', render: (e) => UI.person(RV.name('students', e.studentId), RV.name('batches', e.batchId), 30), text: (e) => RV.name('students', e.studentId) }, { key: 'c', label: 'Course', render: (e) => esc(RV.name('courses', e.courseId)), text: (e) => RV.name('courses', e.courseId) }, { key: 'att', label: 'Attendance', render: (e) => (RV.eligibility(e).att == null ? '—' : RV.eligibility(e).att + '%'), text: (e) => RV.eligibility(e).att }, { key: 'sc', label: 'Score', render: (e) => (e.score == null ? '—' : e.score + '%'), text: (e) => e.score },
        { key: 'why', label: 'Reason', render: (e) => RV.eligibility(e).reasons.map((r) => `<span class="badge red"><i></i>${esc(r)}</span>`).join(' '), text: (e) => RV.eligibility(e).reasons.join('; ') },
        { key: 'req', label: 'Request', render: (e) => { const c = RV.db.certificates.find((x) => x.enrollmentId === e.id); return c ? UI.badge(c.status) : '—'; }, text: () => '' }] });
  }
  RV.certArt = certHtml;
  RV.verifyCert = (no) => { const c = RV.db.certificates.find((x) => x.certNo && x.certNo.toLowerCase() === String(no).trim().toLowerCase()); return c || null; };
  function verifyTab(panel) {
    panel.innerHTML = `<div class="card" style="max-width:720px"><div class="card-h"><div><h3>Verify a certificate</h3><small>Anyone can authenticate a certificate through its QR code — no login required.</small></div></div><div class="row"><div class="dv-search" style="max-width:none;flex:1">${ic('search', 16)}<input id="v-no" placeholder="Enter certificate number e.g. BLS-2026-000187"></div><button class="btn primary" id="v-go">Verify</button></div><div id="v-out" style="margin-top:18px"></div><p class="muted" style="margin-top:14px;font-size:12.5px">Public page: <a href="verify.html" target="_blank">verify.html</a> — works without signing in.</p></div>`;
    const go = () => { const no = RV.$('#v-no', panel).value; const c = RV.verifyCert(no); RV.$('#v-out', panel).innerHTML = !no.trim() ? '' : c ? `<div class="verify ${c.status === 'Issued' ? 'ok' : 'bad'}">${ic(c.status === 'Issued' ? 'check' : 'ban', 26)}<div><b>${c.status === 'Issued' ? 'Authentic — valid certificate' : 'Certificate ' + esc(c.status)}</b><p>${esc(c.frozen.studentName)} · ${esc(c.frozen.courseName)}</p><small>${esc(c.frozen.instituteName)} · issued ${RV.fmtDate(c.issuedOn)}</small></div></div>` : `<div class="verify bad">${ic('x', 26)}<div><b>No certificate found</b><p>Check the number and try again.</p></div></div>`; };
    RV.$('#v-go', panel).onclick = go; RV.$('#v-no', panel).addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }

  RV.modules.certificates = {
    render(host) {
      const r = role();
      host.innerHTML = UI.head({ num: 7, group: 'Certification', title: 'Certificate Management', sub: 'Eligibility check → Admin approval → Institute approval → issue with frozen logo & QR → automatic institute payable.', actions: UI.scopeNote() }) + UI.flow(FLOW, -1, 'Dual-stage workflow') + '<div id="tabs"></div>';
      const tabs = [{ id: 'q', label: r === 'student' ? 'My requests' : 'Approval pipeline', icon: 'clock', render: (p) => queueTab(p, false), count: () => RV.vis.certs().filter((c) => (r === 'admin' && ['Pending Admin Approval', 'Approved for Issue'].includes(c.status)) || (r === 'institute' && c.status === 'Pending Institute Approval')).length },
        { id: 'i', label: r === 'student' ? 'My certificates' : 'Issued registry', icon: 'award', render: (p) => queueTab(p, true) }, { id: 'e', label: 'Eligibility checks', icon: 'shield', show: ['admin', 'mentor', 'institute'].includes(r), render: eligTab }, { id: 'v', label: 'Verify', icon: 'qr', render: verifyTab }, { id: 's', label: 'Certificate settings', icon: 'sliders', show: r === 'admin', render: (p) => RV.certSettings.render(p) }];
      tabsApi = UI.tabs(RV.$('#tabs', host), tabs, { key: 'cert-' + r });
    }
  };
})();
