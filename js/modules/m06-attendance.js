/* Module 6 — Attendance Management. One source of truth: daily check-ins (see m17-punch.js).
   Tabs: My day · Daily register · Monthly summary · Corrections · Eligibility report. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  let tabsApi = null;

  /* ---------- corrections ---------- */
  /* the date a correction is about (older records stored a class session id instead) */
  const dateOf = (c) => c.date || ((RV.get('sessions', c.sessionId) || {}).date) || '';
  function recalc(c) {
    RV.attCorrect(c.studentId, dateOf(c), c.note);
    const st = RV.get('students', c.studentId); const open = RV.db.enrollments.filter((e) => e.studentId === c.studentId && e.state === 'Completed' && !RV.db.certificates.some((k) => k.enrollmentId === e.id && !['Cancelled', 'Revoked'].includes(k.status)));
    let made = null; open.forEach((e) => { const r = RV.certs.onCompletion(e); if (r && r.ok) made = r; }); return made;
  }
  function raise(dv) {
    const sid = RV.me().studentId; const taken = (d) => RV.db.corrections.some((c) => dateOf(c) === d && c.studentId === sid && c.status !== 'Returned');
    const days = RV.attAbsentDates(sid).filter((d) => !taken(d));
    if (!days.length) return UI.toast('You have no absent days eligible for a correction request.', 'warn');
    UI.formModal({ title: 'Raise attendance correction', subtitle: 'Pick a day you were marked absent. Your mentor reviews it; approval marks the day present.', size: 'sm', submit: 'Submit request',
      fields: [{ key: 'date', label: 'Absent day', type: 'select', required: true, options: days.map((d) => ({ v: d, l: RV.fmtDate(d) })) }, { key: 'reason', label: 'Reason (e.g. medical absence)', type: 'textarea', required: true }],
      onSubmit: (v) => { const st = RV.myStudent(); RV.db.corrections.push({ id: RV.uid('COR', 3), date: v.date, studentId: sid, reason: v.reason, at: RV.stamp(), status: 'Pending', note: '' });
        RV.notify('correction_request', { roles: ['mentor', 'admin'], batchId: st.batchId, title: 'Attendance correction requested', text: `${st.name} · ${RV.fmtDate(v.date)}: ${v.reason}`, link: '#/attendance' }); RV.audit('attendance', 'Correction raised', `${st.name} · ${RV.fmtDate(v.date)} · ${v.reason}`); RV.save(); UI.toast('Correction request sent to your mentor.'); dv.refresh(); tabsApi.counts(); } });
  }
  function correctionsTab(panel) {
    const canDecide = RV.can('attendance', 'approve');
    UI.dataView(panel, { mod: 'attendance', noun: 'correction', exportName: 'attendance-corrections', searchPlaceholder: 'Search learner or reason…', sort: 'at', sortDir: -1, deletable: false,
      stats: RV.role() === 'student' ? (rows) => [{ label: 'Requests', value: rows.length, icon: 'undo', tone: 'blue' }, { label: 'Pending', value: rows.filter((c) => c.status === 'Pending').length, icon: 'clock', tone: 'amber', sub: 'With your mentor' }, { label: 'Approved', value: rows.filter((c) => c.status === 'Approved').length, icon: 'check', tone: 'green' }, { label: 'Returned', value: rows.filter((c) => c.status === 'Returned').length, icon: 'undo', tone: 'red' }] : undefined,
      rows: () => RV.db.corrections.filter((c) => RV.vis.studentIds().has(c.studentId)), search: (c) => RV.name('students', c.studentId) + ' ' + c.reason,
      filters: [{ key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(['Pending', 'Approved', 'Returned']), match: (c, v) => c.status === v }],
      banner: `${ic('info', 16)} Students raise a request for a day they were marked absent (e.g. medical). Mentors approve or return it with a note — approval marks that day present and re-checks certificate eligibility.`,
      columns: [{ key: 'st', label: 'Learner', render: (c) => UI.person(RV.name('students', c.studentId), c.studentId, 30), text: (c) => RV.name('students', c.studentId) }, { key: 'day', label: 'Absent day', sort: (c) => dateOf(c), render: (c) => RV.fmtDate(dateOf(c)), text: (c) => dateOf(c) },
        { key: 'reason', label: 'Reason' }, { key: 'at', label: 'Raised', sort: (c) => c.at, render: (c) => RV.fmtDT(c.at) }, { key: 'status', label: 'Status', render: (c) => UI.badge(c.status), text: (c) => c.status }, { key: 'note', label: 'Mentor note' }],
      toolbar: [{ label: 'Raise correction', icon: 'plus', cls: 'primary', perm: () => RV.role() === 'student' && RV.can('attendance', 'create'), run: raise }],
      actions: [{ id: 'ok', label: 'Approve', icon: 'check', tone: 'success', perm: () => canDecide, when: (c) => c.status === 'Pending', run: async (c, dv) => { const n = await UI.note({ title: 'Approve correction', text: 'Attendance will be recalculated.', label: 'Note to learner', required: false, confirm: 'Approve', tone: 'success' }); if (n === null) return; c.status = 'Approved'; c.note = n || 'Approved'; const r = recalc(c); RV.audit('attendance', 'Correction approved', `${RV.name('students', c.studentId)} · ${RV.fmtDate(dateOf(c))} marked present · ${c.note}`); RV.save(); dv.refresh(); tabsApi.counts(); UI.toast('Approved — attendance recalculated.' + (r && r.ok ? ' Certificate request created.' : '')); } },
        { id: 'ret', label: 'Return', icon: 'undo', perm: () => canDecide, when: (c) => c.status === 'Pending', run: async (c, dv) => { const n = await UI.note({ title: 'Return correction', label: 'Reason for returning', confirm: 'Return', tone: 'danger' }); if (!n) return; c.status = 'Returned'; c.note = n; RV.audit('attendance', 'Correction returned', `${RV.name('students', c.studentId)} · ${RV.fmtDate(dateOf(c))} · ${n}`); RV.save(); dv.refresh(); tabsApi.counts(); UI.toast('Returned to learner with your note.', 'warn'); } }] });
  }

  /* ---------- eligibility report ---------- */
  /* one row per learner + course; percentage is out of ALL scheduled course days (batch start–end, Sundays off) */
  function reportsTab(panel) {
    const min = RV.db.settings.minAttendance; const student = RV.role() === 'student';
    UI.dataView(panel, { mod: 'attendance', noun: 'record', exportName: 'attendance-eligibility', searchPlaceholder: 'Search learner or course…', sort: 'pct', deletable: false,
      rows: () => RV.vis.enrollments().map((e) => { const a = RV.attStats(e.studentId, e.courseId); return { id: e.id, e, studentId: e.studentId, courseId: e.courseId, a, pct: a.coursePct == null ? -1 : a.coursePct, v: RV.attVerdict(a) }; }),
      search: (r) => RV.name('students', r.studentId) + ' ' + RV.name('courses', r.courseId),
      stats: (rows) => { const n = (l) => rows.filter((r) => r.v.label.startsWith(l)).length; return [{ label: 'Eligible', value: n('Eligible'), icon: 'award', tone: 'green', sub: 'Already at ' + min + '%+' }, { label: 'On track', value: n('On track'), icon: 'clock', tone: 'blue', sub: 'Can still reach ' + min + '%' }, { label: 'At risk', value: n('Cannot') + n('Below'), icon: 'alert', tone: 'red', sub: 'Cannot reach ' + min + '%' }, { label: 'Total', value: rows.length, icon: 'users', tone: '', sub: student ? 'Your courses' : 'Learner · course pairs' }]; },
      filters: [{ key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.institutes, match: (r, v) => RV.get('students', r.studentId).instituteId === v }, { key: 'batch', label: 'Batch', all: 'All batches', options: () => RV.opt.batches(), match: (r, v) => r.e.batchId === v }, { key: 'course', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (r, v) => r.courseId === v },
        { key: 'el', label: 'Eligibility', all: 'All', options: () => [{ v: 'ok', l: 'Eligible' }, { v: 'track', l: 'On track' }, { v: 'risk', l: 'At risk / below' }], match: (r, v) => (v === 'ok' ? r.v.label === 'Eligible' : v === 'track' ? r.v.label === 'On track' : r.v.tone === 'red') }],
      columns: [{ key: 'st', label: 'Learner', sort: (r) => RV.name('students', r.studentId), render: (r) => UI.person(RV.name('students', r.studentId), RV.name('batches', r.e.batchId), 30), text: (r) => RV.name('students', r.studentId) }, { key: 'course', label: 'Course', render: (r) => esc(RV.name('courses', r.courseId)), text: (r) => RV.name('courses', r.courseId) },
        { key: 'period', label: 'Course period', render: (r) => (r.a.start ? RV.fmtDate(r.a.start) + ' – ' + RV.fmtDate(r.a.end) : '—'), text: (r) => (r.a.start || '') },
        { key: 'att', label: 'Days attended', cls: 'num', sort: (r) => r.a.present, render: (r) => `<b>${r.a.present}</b> / ${r.a.total}<small class="sub">${r.a.scheduled} scheduled</small>`, text: (r) => r.a.present + '/' + r.a.total },
        { key: 'pct', label: 'Course attendance', sort: (r) => r.pct, render: (r) => (r.pct < 0 ? '—' : `<div class="meter-row">${UI.bar(r.pct, r.v.tone === 'red' ? 'bad' : '')}<b>${r.pct}%</b></div><small class="sub">min ${min}% of ${r.a.scheduled} days</small>`), text: (r) => (r.pct < 0 ? '' : r.pct) },
        { key: 'el', label: 'Certificate eligibility', render: (r) => UI.badge(r.v.label, r.v.tone) + (r.v.hint ? `<small class="sub">${r.v.hint}</small>` : ''), text: (r) => r.v.label }] });
  }

  RV.modules.attendance = {
    render(host) {
      const r = RV.role(); const canMark = RV.can('attendance', 'create') || RV.can('attendance', 'edit');
      host.innerHTML = UI.head({ num: 6, group: 'Academic Core', title: 'Attendance Management', sub: 'One attendance record per person per day from check in / out. Daily register, monthly summary, absence corrections, and certificate eligibility measured against the whole course period.', actions: UI.scopeNote() }) +
        UI.flow(['Check in / out', 'Manual entry if missed', 'Student raises correction', 'Mentor approves / returns', 'Eligibility recalculated'], -1, 'Workflow') + '<div id="tabs"></div>';
      const dailyOk = ['admin', 'mentor', 'institute'].includes(r); const tabs = [{ id: 'myday', label: 'My day', icon: 'clock', show: RV.punch.canPunch(), render: RV.punch.myDay }, { id: 'daily', label: 'Daily register', icon: 'users', show: dailyOk, render: RV.punch.dailyRegister }, { id: 'monthly', label: 'Monthly summary', icon: 'chart', show: dailyOk, render: RV.punch.monthly },  { id: 'corr', label: 'Corrections', icon: 'undo', render: correctionsTab, count: () => RV.db.corrections.filter((c) => c.status === 'Pending' && RV.vis.studentIds().has(c.studentId)).length }, { id: 'reports', label: r === 'student' ? 'My attendance' : 'Eligibility report', icon: 'chart', render: reportsTab }];
      tabsApi = UI.tabs(RV.$('#tabs', host), tabs, { key: 'att-' + r });
    }
  };
})();
