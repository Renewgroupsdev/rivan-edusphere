/* Module 1 — Role-Based Dashboard */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const st = { year: '2026', inst: '', course: '', batch: '' };
  const FEED_IC = { certificate: 'award', enrollment: 'clipboard', attendance: 'checksq', payout: 'wallet', voucher: 'wallet', enquiry: 'userplus', logo: 'building', appointment: 'calendar' };

  function scoped() {
    let studs = RV.vis.students();
    if (st.inst) studs = studs.filter((s) => s.instituteId === st.inst);
    if (st.batch) studs = studs.filter((s) => s.batchId === st.batch);
    const ids = new Set(studs.map((s) => s.id));
    let enr = RV.vis.enrollments().filter((e) => ids.has(e.studentId));
    if (st.course) enr = enr.filter((e) => e.courseId === st.course);
    return { studs, ids, enr };
  }
  function attRate(ids, courseId) {
    const v = [...ids].map((id) => RV.attStats(id, courseId).pct).filter((x) => x != null); /* average of students' check-in attendance */
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
  }
  function pendingCerts() {
    const r = RV.role(); const list = RV.vis.certs();
    if (r === 'admin') return list.filter((c) => c.status === 'Pending Admin Approval');
    if (r === 'institute') return list.filter((c) => c.status === 'Pending Institute Approval');
    return list.filter((c) => ['Pending Admin Approval', 'Pending Institute Approval'].includes(c.status));
  }
  function feedHtml() {
    const f = RV.myFeed().slice(0, 9);
    return f.length ? `<div class="feed">${f.map((x) => `<div class="feed-i"><div class="feed-ic">${ic(FEED_IC[x.type] || 'info', 16)}</div><div><p>${esc(x.text)}</p><small>${RV.ago(x.at)}</small></div></div>`).join('')}</div>` : UI.empty('bell', 'No recent activity', 'Events from your scope will stream here.');
  }
  const todo = (n, text, href) => `<a class="todo" href="${href}"><b>${n}</b><span>${text}</span>${ic('chevr', 16)}</a>`;

  function queue() {
    const r = RV.role(); const u = RV.me(); const out = [];
    if (r === 'admin') {
      const a = RV.vis.certs().filter((c) => c.status === 'Pending Admin Approval').length, b = RV.vis.certs().filter((c) => c.status === 'Approved for Issue').length;
      const lg = RV.db.institutes.filter((i) => i.logos.some((l) => l.status === 'Pending')).length;
      out.push(todo(a, 'certificate requests awaiting your approval', '#/certificates'), todo(b, 'approved certificates ready to issue', '#/certificates'), todo(lg, 'institute logos pending approval', '#/institutes'));
    }
    if (r === 'institute') { out.push(todo(pendingCerts().length, 'certificate requests need your approval', '#/certificates'), todo(RV.vis.institutes().filter((i) => i.logos.some((l) => l.status === 'Pending')).length, 'logo(s) pending Admin approval', '#/institutes')); }
    if (r === 'mentor') {
      const subs = RV.vis.submissions().filter((s) => /Review/.test(s.status)).length; const cor = RV.db.corrections.filter((c) => c.status === 'Pending' && RV.vis.studentIds().has(c.studentId)).length;
      out.push(todo(subs, 'submissions awaiting evaluation / proctoring review', '#/courses'), todo(cor, 'attendance correction requests to review', '#/attendance'));
    }
    if (RV.isFront(r)) {
      out.push(todo(RV.db.enquiries.filter((e) => e.nextFollowUp && e.nextFollowUp <= RV.today() && !['Enrolled', 'Not Converted'].includes(e.stage)).length, 'enquiry follow-ups due today or overdue', '#/enquiries'), todo(RV.db.calls.filter((c) => c.direction === 'Missed' && !c.recovered).length, 'missed calls to recover', '#/telecaller'), todo(RV.db.appointments.filter((a) => a.date === RV.today() && a.status === 'Scheduled').length, 'appointments scheduled today', '#/appointments'));
    }
    if (r === 'finance') {
      out.push(todo(RV.db.vouchers.filter((v) => v.status === 'Pending Finance Approval').length, 'payable vouchers awaiting approval', '#/accounts'), todo(RV.db.vouchers.filter((v) => v.status === 'Approved').length, 'approved payables ready for payout', '#/accounts'));
    }
    if (r === 'student') {
      const s = RV.myStudent(); const open = RV.vis.activities().filter((a) => a.status === 'Published' && !RV.db.submissions.some((x) => x.activityId === a.id && x.studentId === s.id)).length;
      out.push(todo(open, 'tasks & assessments open for you', '#/courses'), todo(RV.vis.certs().filter((c) => c.status === 'Issued').length, 'certificate(s) ready to download', '#/certificates'));
    }
    return out.join('');
  }

  /* ---------- staff dashboard (admin / institute / mentor) ---------- */
  function staff(host) {
    const { studs, ids, enr } = scoped(); const r = RV.role();
    const completed = enr.filter((e) => e.state === 'Completed').length; const pend = pendingCerts().length;
    const stats = [
      UI.stat({ label: 'Active students', value: studs.filter((s) => s.status === 'Active').length, sub: studs.length + ' on record', icon: 'users', href: '#/students' }),
      UI.stat({ label: 'Partner institutes', value: RV.vis.institutes().length, icon: 'building', tone: 'gold', href: RV.can('institutes', 'view') ? '#/institutes' : null }),
      UI.stat({ label: 'Courses running · batches', value: `${RV.vis.courses().filter((c) => c.status === 'Published').length} · ${RV.vis.batches().length}`, icon: 'book', tone: 'blue', href: '#/courses' }),
      UI.stat({ label: 'Enrollments', value: enr.length, sub: enr.filter((e) => e.state === 'In Progress').length + ' in progress', icon: 'clipboard', href: '#/enrollment' }),
      UI.stat({ label: 'Attendance rate', value: attRate(ids, st.course) + '%', sub: 'Threshold ' + RV.db.settings.minAttendance + '%', icon: 'checksq', tone: 'green', href: '#/attendance' }),
      UI.stat({ label: 'Completion rate', value: RV.pct(completed, enr.length) + '%', sub: completed + ' completed', icon: 'award', tone: 'violet' }),
      UI.stat({ label: r === 'institute' ? 'Awaiting your approval' : 'Certificates pending review', value: pend, sub: 'Pending approval queue', icon: 'clock', tone: 'red', href: '#/certificates' })
    ].join('');
    const months = RV.MON.map((m, i) => ({ label: m, value: enr.filter((e) => e.enrolledOn.slice(0, 4) === st.year && +e.enrolledOn.slice(5, 7) === i + 1).length, month: i + 1 }));
    const flt = (id, label, opts, val) => `<label class="dv-filter"><span>${label}</span><select data-f="${id}"><option value="">All</option>${opts.map((o) => `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`;
    const yrs = RV.uniq(RV.vis.enrollments().map((e) => e.enrolledOn.slice(0, 4))).sort();
    const states = ['Not Started', 'In Progress', 'Completed'].map((s) => ({ label: s, value: enr.filter((e) => e.state === s).length, color: { 'Not Started': '#c9c2b0', 'In Progress': '#c9a45c', Completed: '#1768c4' }[s] }));
    const byInst = RV.vis.institutes().map((i) => { const set = new Set(studs.filter((s) => s.instituteId === i.id).map((s) => s.id)); return { label: i.code, value: attRate(set, st.course), display: attRate(set, st.course) + '%' }; });
    const byBatch = RV.vis.batches().filter((b) => !st.inst || b.instituteId === st.inst).map((b) => { const set = new Set(studs.filter((s) => s.batchId === b.id).map((s) => s.id)); return { label: b.name, value: attRate(set, st.course), display: attRate(set, st.course) + '%' }; });
    host.innerHTML = `${UI.head({ num: 1, group: 'Academic Core', title: 'Dashboard', sub: `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${esc(RV.me().name.split(' ')[0])}. Here is how the academy is performing today.`, actions: UI.scopeNote() })}
      <div class="stats">${stats}</div>
      <div class="grid g-main">
        <div class="card"><div class="card-h"><div><h3>Enrollment trend</h3><small>Click any bar to drill into the matching student roster</small></div>
          <div class="row" id="dash-f">${flt('year', 'Academic year', yrs.map((y) => ({ v: y, l: y + '-' + String(+y + 1).slice(2) })), st.year).replace('<option value="">All</option>', '')}${r === 'admin' ? flt('inst', 'Institute', RV.opt.institutes(), st.inst) : ''}${flt('course', 'Course', RV.opt.courses(), st.course)}${flt('batch', 'Batch', RV.opt.batches(st.inst), st.batch)}</div></div>
          ${UI.barChart(months, { clickable: true, height: 250 })}</div>
        <div class="stack"><div class="card"><div class="card-h"><h3>Action queue</h3></div>${queue() || UI.empty('check', 'Nothing pending', 'You are all caught up.')}</div></div>
      </div>
      <div class="grid g3 sp">
        <div class="card"><div class="card-h"><h3>Student progress</h3></div>${UI.donut(states, enr.length, 'enrollments')}</div>
        <div class="card"><div class="card-h"><h3>${r === 'admin' ? 'Attendance by institute' : 'Attendance by batch'}</h3></div>${UI.hbars(r === 'admin' ? byInst : byBatch)}</div>
        <div class="card"><div class="card-h"><h3>Live activity</h3><span class="pill brass">${ic('clock', 12)} live</span></div>${feedHtml()}</div>
      </div>`;
    RV.$('#dash-f', host).addEventListener('change', (e) => { const k = e.target.dataset.f; if (!k) return; st[k] = e.target.value; if (k === 'inst') st.batch = ''; staff(host); });
    RV.$('.chart', host).addEventListener('click', (e) => {
      const g = e.target.closest('.bar'); if (!g) return; const m = months[+g.dataset.i]; const list = enr.filter((x) => x.enrolledOn.slice(0, 4) === st.year && +x.enrolledOn.slice(5, 7) === m.month);
      UI.modal({ title: `${RV.MON[m.month - 1]} ${st.year} — ${list.length} enrollment${list.length === 1 ? '' : 's'}`, subtitle: 'Matching student roster (respects your role scope)', size: 'lg',
        body: list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Student</th><th>Institute</th><th>Batch</th><th>Course</th><th>Enrolled</th><th>State</th></tr></thead><tbody>${list.map((x) => { const s = RV.get('students', x.studentId); return `<tr><td>${UI.person(s.name, s.id, 30)}</td><td>${esc(RV.name('institutes', s.instituteId, 'code'))}</td><td>${esc(RV.name('batches', s.batchId))}</td><td>${esc(RV.name('courses', x.courseId))}</td><td class="nowrap">${RV.fmtDate(x.enrolledOn)}</td><td>${UI.badge(x.state)}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('search', 'No enrollments in this month', 'Try another bar or clear the filters.'),
        footer: [{ label: 'Open Student Management', cls: 'ghost', onClick: () => { location.hash = '#/students'; } }, { label: 'Close', cls: 'primary' }] });
    });
  }

  /* ---------- student ---------- */
  function student(host) {
    const s = RV.myStudent(); const enr = RV.vis.enrollments(); const att = RV.attStats(s.id).pct; const scores = enr.filter((e) => e.score != null).map((e) => e.score);
    const certs = RV.vis.certs();
    const tasks = RV.vis.activities().filter((a) => a.status === 'Published').map((a) => ({ a, sub: RV.db.submissions.find((x) => x.activityId === a.id && x.studentId === s.id) })).filter((x) => !x.sub).sort((a, b) => (a.a.due > b.a.due ? 1 : -1)).slice(0, 5);
    host.innerHTML = `${UI.head({ num: 1, group: 'Academic Core', title: 'My learning dashboard', sub: `Welcome back, ${esc(s.name.split(' ')[0])} — ${esc(RV.name('institutes', s.instituteId))} · ${esc(RV.name('batches', s.batchId))}`, actions: UI.scopeNote() })}
      <div class="stats">${[UI.stat({ label: 'Enrolled courses', value: enr.length, icon: 'book', href: '#/enrollment' }), UI.stat({ label: 'In progress', value: enr.filter((e) => e.state === 'In Progress').length, icon: 'clock', tone: 'gold' }), UI.stat({ label: 'Attendance', value: att == null ? '—' : att + '%', sub: att != null && att < RV.db.settings.minAttendance ? 'Below ' + RV.db.settings.minAttendance + '% — certificate at risk' : 'Meets threshold', icon: 'checksq', tone: att != null && att < RV.db.settings.minAttendance ? 'red' : 'green', href: '#/attendance' }), UI.stat({ label: 'Average score', value: scores.length ? RV.avgOf(scores) + '%' : '—', icon: 'star', tone: 'violet' }), UI.stat({ label: 'Certificates', value: certs.filter((c) => c.status === 'Issued').length, sub: certs.filter((c) => c.status !== 'Issued').length + ' in approval', icon: 'award', tone: 'blue', href: '#/certificates' })].join('')}</div>
      <div class="grid g-main"><div class="card"><div class="card-h"><h3>My courses</h3></div>${enr.map((e) => { const c = RV.get('courses', e.courseId); const cert = certs.find((x) => x.enrollmentId === e.id); const a = RV.attStats(s.id, e.courseId).pct;
        return `<div class="my-course"><div class="mc-top"><div><b>${esc(c.name)}</b><small>${esc(c.mode)} · ${c.hours} hrs</small></div>${UI.badge(e.state)}</div><div class="meter-row">${UI.bar(e.progress)}<b>${e.progress}%</b></div><div class="mc-meta"><span>${ic('checksq', 13)} Attendance ${a == null ? '—' : a + '%'}</span><span>${ic('star', 13)} Score ${e.score == null ? '—' : e.score + '%'}</span><span>${ic('award', 13)} ${cert ? esc(cert.status) : e.state === 'Completed' ? 'Not eligible' : 'Certificate after completion'}</span></div></div>`; }).join('') || UI.empty('book', 'No enrollments yet')}</div>
        <div class="stack"><div class="card"><div class="card-h"><h3>Up next</h3></div>${tasks.length ? tasks.map((t) => `<a class="todo" href="#/courses"><b>${ic(t.a.type === 'Quiz' ? 'hash' : t.a.type === 'Assessment' ? 'shield' : 'file', 20)}</b><span>${esc(t.a.title)}<br><small class="muted">${esc(t.a.type)} · due ${RV.fmtDate(t.a.due)}</small></span>${t.a.proctoring !== 'Off' ? UI.badge(t.a.proctoring, t.a.proctoring === 'Strict' ? 'violet' : 'blue') : ''}</a>`).join('') : UI.empty('check', 'All caught up', 'No pending tasks.')}</div>
        <div class="card"><div class="card-h"><h3>My activity</h3></div>${feedHtml()}</div></div></div>`;
  }

  /* ---------- telecaller ---------- */
  function telecaller(host) {
    const en = RV.db.enquiries; const stages = ['New', 'Contacted', 'Counselling', 'Application', 'Enrolled', 'Not Converted']; const today = RV.today();
    const open = en.filter((e) => !['Enrolled', 'Not Converted'].includes(e.stage)); const conv = RV.pct(en.filter((e) => e.stage === 'Enrolled').length, en.length);
    const src = RV.uniq(en.map((e) => e.source)).map((s) => ({ label: s, value: en.filter((e) => e.source === s).length }));
    host.innerHTML = `${UI.head({ num: 1, group: 'Academic Core', title: 'Admissions dashboard', sub: 'Enquiry pipeline, call queues and counselling calendar at a glance.', actions: UI.scopeNote() })}
      <div class="stats">${[UI.stat({ label: 'Open enquiries', value: open.length, icon: 'userplus', href: '#/enquiries' }), UI.stat({ label: 'Follow-ups due', value: open.filter((e) => e.nextFollowUp && e.nextFollowUp <= today).length, sub: 'today or overdue', icon: 'clock', tone: 'red', href: '#/enquiries' }), UI.stat({ label: 'Missed calls to recover', value: RV.db.calls.filter((c) => c.direction === 'Missed' && !c.recovered).length, icon: 'phoneoff', tone: 'gold', href: '#/telecaller' }), UI.stat({ label: 'Appointments today', value: RV.db.appointments.filter((a) => a.date === today && a.status === 'Scheduled').length, icon: 'calendar', tone: 'blue', href: '#/appointments' }), UI.stat({ label: 'Conversion rate', value: conv + '%', sub: 'Enquiry → Enrolled', icon: 'award', tone: 'green' })].join('')}</div>
      <div class="grid g-main"><div class="stack"><div class="card"><div class="card-h"><h3>Lead funnel</h3></div>${UI.hbars(stages.map((s, i) => ({ label: s, value: en.filter((e) => e.stage === s).length, color: ['#2f7fd0', '#1768c4', '#c9a45c', '#6b5aa6', '#2d8a57', '#b5473c'][i] })))}</div>
        <div class="card"><div class="card-h"><h3>Enquiries by source</h3></div>${UI.donut(src, en.length, 'enquiries')}</div></div>
        <div class="stack"><div class="card"><div class="card-h"><h3>Action queue</h3></div>${queue()}</div><div class="card"><div class="card-h"><h3>Live activity</h3></div>${feedHtml()}</div></div></div>`;
  }

  /* ---------- finance ---------- */
  function finance(host) {
    const v = RV.vis.vouchers().filter((x) => x.type === 'Certificate Payable'); const sum = (f) => v.filter(f).reduce((a, b) => a + b.amount, 0);
    const mo = RV.today().slice(0, 7); const paidMo = RV.db.vouchers.filter((x) => x.type === 'Settlement' && x.date.slice(0, 7) === mo).reduce((a, b) => a + b.net, 0);
    const byInst = RV.db.institutes.map((i) => { const bal = RV.acct.ledger(i.id); return { label: i.code, value: bal.length ? Math.max(0, bal[bal.length - 1].balance) : 0 }; });
    host.innerHTML = `${UI.head({ num: 1, group: 'Academic Core', title: 'Finance dashboard', sub: 'Institute payables, approvals and settlements.', actions: UI.scopeNote() })}
      <div class="stats">${[UI.stat({ label: 'Awaiting approval', value: RV.money(sum((x) => x.status === 'Pending Finance Approval')), sub: v.filter((x) => x.status === 'Pending Finance Approval').length + ' vouchers', icon: 'clock', tone: 'red', href: '#/accounts' }), UI.stat({ label: 'Approved · ready to pay', value: RV.money(sum((x) => x.status === 'Approved')), icon: 'check', tone: 'gold', href: '#/accounts' }), UI.stat({ label: 'Paid this month (net)', value: RV.money(paidMo), icon: 'wallet', tone: 'green' }), UI.stat({ label: 'Total outstanding', value: RV.money(byInst.reduce((a, b) => a + b.value, 0)), icon: 'rupee', tone: 'blue' })].join('')}</div>
      <div class="grid g-main"><div class="stack"><div class="card"><div class="card-h"><h3>Outstanding payable by institute</h3></div>${UI.barChart(byInst.map((x) => ({ label: x.label, value: x.value })), { height: 230 })}</div>
        <div class="card"><div class="card-h"><h3>Payable status</h3></div>${UI.donut(['Pending Finance Approval', 'Approved', 'Paid', 'Reversed'].map((s, i) => ({ label: s, value: v.filter((x) => x.status === s).length, color: ['#c27d1a', '#2f7fd0', '#2d8a57', '#b5473c'][i] })), v.length, 'payables')}</div></div>
        <div class="stack"><div class="card"><div class="card-h"><h3>Action queue</h3></div>${queue()}</div><div class="card"><div class="card-h"><h3>Live activity</h3></div>${feedHtml()}</div></div></div>`;
  }

  RV.modules.dashboard = { render(host) { const r = RV.role(); (r === 'student' ? student : RV.isFront(r) ? telecaller : r === 'finance' ? finance : staff)(host); } };
})();
