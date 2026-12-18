/* Module 4 — Course Management & Learning Activities (assignments, assessments, quizzes, proctoring) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const QTYPES = [['single', 'Single choice'], ['multiple', 'Multiple choice'], ['truefalse', 'True / False'], ['fill', 'Fill in the blank'], ['short', 'Short answer'], ['descriptive', 'Descriptive'], ['file', 'File upload']];
  const QLABEL = Object.fromEntries(QTYPES); const MANUAL = ['short', 'descriptive', 'file'];
  const STEPS = ['Publish', 'Start', 'Submit', 'Auto-check', 'Evaluate', 'Return / Accept', 'Publish result', 'Update progress'];
  const STAGE = { 'Pending Mentor Review': 4, 'Flagged – Mentor Review': 4, 'Returned for Resubmission': 5, Accepted: 5, 'Result Published': 7, Superseded: 5, Void: 5 };
  const isStaff = () => ['admin', 'mentor'].includes(RV.role());
  const myCode = (cid) => RV.name('courses', cid, 'code');
  const actMaxRaw = (a) => (a.questionIds || []).reduce((t, id) => t + ((RV.get('questions', id) || {}).marks || 0), 0);
  /* ERP-style stat cards for the student screens */
  const myEnr = () => RV.db.enrollments.filter((e) => e.studentId === (RV.me() || {}).studentId);
  const S_ = (label, value, icon, tone, sub) => ({ label, value, icon, tone, sub });
  const stuStats = {
    courses: (rows) => { const en = myEnr(); return [S_('Available courses', rows.length, 'book', 'blue', 'Open for enrollment'), S_('Enrolled', en.length, 'users', '', 'Your courses'), S_('In progress', en.filter((e) => e.state === 'In Progress').length, 'clock', 'amber'), S_('Completed', en.filter((e) => e.state === 'Completed').length, 'check', 'green')]; },
    tasks: (rows) => { const sid = (RV.me() || {}).studentId; const my = (a) => RV.db.submissions.filter((x) => x.activityId === a.id && x.studentId === sid && x.status !== 'Superseded').sort((p, q) => q.attempt - p.attempt)[0]; const todo = rows.filter((a) => a.status === 'Published' && (!my(a) || my(a).status === 'Returned for Resubmission')).length;
      return [S_('Total tasks', rows.length, 'file', 'blue', 'Assignments, quizzes, exams'), S_('To do', todo, 'clock', 'amber', 'Not started or returned'), S_('Submitted', rows.filter((a) => my(a)).length, 'check', ''), S_('Results out', rows.filter((a) => my(a) && my(a).status === 'Result Published').length, 'award', 'green')]; },
    results: (rows) => { const sc = rows.filter((x) => x.score != null); const avg = sc.length ? Math.round(sc.reduce((p, q) => p + q.score, 0) / sc.length) : null;
      return [S_('Submissions', rows.length, 'file', 'blue'), S_('In review', rows.filter((x) => /Review/.test(x.status)).length, 'clock', 'amber'), S_('Returned', rows.filter((x) => x.status === 'Returned for Resubmission').length, 'undo', 'red'), S_('Average score', avg == null ? '—' : avg, 'award', 'green', sc.length + ' graded')]; }
  };
  const mySub = (a, sid) => RV.db.submissions.filter((x) => x.activityId === a.id && x.studentId === sid && x.status !== 'Superseded').sort((p, q) => q.attempt - p.attempt)[0];

  /* ---------- course lifecycle ---------- */
  function lifecycle(c) { return UI.flow(['Draft (hidden)', 'Published (open for enrollment)', 'Archived (read-only)'], ['Draft', 'Published', 'Archived'].indexOf(c.status)); }
  function setStatus(c, to, dv) {
    c.status = to; RV.audit('courses', 'Lifecycle', `${c.code} → ${to}`); RV.feed('enrollment', `Course ${c.name} is now ${to}`, { roles: ['admin', 'mentor'] }); RV.save(); UI.toast(`${c.name} is now ${to}.`); dv.refresh();
  }
  function detailBody(c) {
    const enr = RV.db.enrollments.filter((e) => e.courseId === c.id); const acts = RV.db.activities.filter((a) => a.courseId === c.id);
    return `${lifecycle(c)}${UI.kv([['Duration', c.hours + ' hours'], ['Delivery mode', esc(c.mode)], ['Course level', esc(c.level || '—')], ['Prerequisites', esc(c.prereq)], ['Assigned mentors', c.mentorIds.map((m) => esc(RV.name('users', m))).join(', ')], ['Enrollments', enr.length + ' (' + enr.filter((e) => e.state === 'Completed').length + ' completed)'], ['Batches', RV.db.batches.filter((b) => b.courseIds.includes(c.id)).map((b) => esc(b.name)).join(', ') || '—']])}<div class="sec-t">Learning outcomes</div><p>${esc(c.outcomes)}</p><div class="sec-t">Learning activities</div>${acts.length ? `<div class="table-wrap"><table class="tbl"><tbody>${acts.map((a) => `<tr><td>${UI.badge(a.type)}</td><td><b>${esc(a.title)}</b></td><td>Due ${RV.fmtDate(a.due)}</td><td>${a.proctoring !== 'Off' ? UI.badge(a.proctoring, a.proctoring === 'Strict' ? 'violet' : 'blue') : ''}</td><td>${UI.badge(a.status)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No activities defined.</p>'}`;
  }
  const extraTabs = (c, ro) => [['Assignment', 'Assignments', 'file'], ['Assessment', 'Assessments', 'shield'], ['Quiz', 'Quizzes', 'hash']].map(([t, label, icon]) => ({ id: t.toLowerCase(), label, icon, render: (p) => actCourseTab(p, t, c, ro), count: () => countOf(c, t) })).concat([{ id: 'fees', label: 'Fees', icon: 'wallet', render: (p) => RV.fees && RV.fees.panel(p, c, ro) }]);
  /* view: read-only tabs (Course details | Modules & lessons | Assignments | Assessments | Quizzes) */
  function courseDetail(c) { RV.lessons.open(c, 'details', { mode: 'view', extraTabs: extraTabs(c, true), details: (p) => { p.innerHTML = detailBody(c); } }); }
  /* edit: the same tabs, with the details tab as the edit form */
  function courseEdit(c, dv, tab) {
    const F = dv.cfg.form;
    RV.lessons.open(c, tab || 'details', { mode: 'edit', extraTabs: extraTabs(c, false), details: (p) => {
      const vals = JSON.parse(JSON.stringify(c)); if (F.toForm) F.toForm(vals, c);
      p.innerHTML = (F.intro || '') + UI.formHtml(F.fields, vals) + '<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn primary" data-savec>' + ic('check', 16) + 'Save changes</button></div>';
      UI.wireForm(p, F.fields, vals);
      RV.$('[data-savec]', p).addEventListener('click', () => {
        const v = UI.readForm(p, F.fields); const err = RV.$('[data-err]', p); const e = UI.validate(p, F.fields, v) || F.validate(v, c);
        if (e) { err.textContent = e; err.classList.add('on'); return; }
        err.classList.remove('on'); F.save(v, c); RV.audit('courses', 'Updated', 'Course ' + c.id); RV.save(); UI.toast('Course updated successfully.'); dv.refresh();
      });
    } });
  }
  /* ---------- course row-action dialogs (same set as the LMS course list) ---------- */
  /* ---------- course enrollment from the course list ---------- */
  /* hover card for [data-tip] elements (names list, positioned over the table so it is never clipped) */
  (function tipInit() {
    if (window.__rvTip) return; window.__rvTip = true; let tip = null;
    const hide = () => { if (tip) { tip.remove(); tip = null; } };
    document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (!t) return hide(); hide();
      const names = t.dataset.tip.split(', ').filter(Boolean); const none = !names.length || t.dataset.tip === 'No mentors assigned';
      tip = document.createElement('div'); tip.className = 'rv-tip';
      tip.innerHTML = (t.dataset.tipH ? '<div class="rv-tip-h">' + esc(t.dataset.tipH) + '</div>' : '') + (none ? '<div class="rv-tip-n muted">' + esc(t.dataset.tip) + '</div>' : names.map((n) => '<div class="rv-tip-n">' + UI.avatar(n, 20) + '<span>' + esc(n) + '</span></div>').join(''));
      document.body.appendChild(tip); const b = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + 'px'; tip.style.top = (b.top - h - 8 < 8 ? b.bottom + 8 : b.top - h - 8) + 'px'; });
    window.addEventListener('scroll', hide, true); document.addEventListener('mousedown', hide);
  })();
  function enrolModal(c, after) {
    if (c.status !== 'Published') return UI.toast('Only Published courses are open for enrollment.', 'warn');
    const left = () => RV.vis.students().filter((s) => s.status === 'Active' && !RV.db.enrollments.some((e) => e.studentId === s.id && e.courseId === c.id));
    if (!left().length) return UI.toast('Every active student in your scope is already enrolled in this course.', 'warn');
    const S = { q: '', batch: '', pick: new Set() };
    const groupsOf = () => { const q = S.q.toLowerCase(); const by = {}; left().forEach((s) => { (by[s.batchId] = by[s.batchId] || []).push(s); });
      return Object.keys(by).filter((b) => !S.batch || b === S.batch).map((b) => ({ id: b, name: RV.name('batches', b), all: by[b], shown: by[b].filter((s) => !q || (s.name + ' ' + s.id).toLowerCase().includes(q)) })).filter((g) => g.shown.length); };
    const m = UI.modal({ title: 'Enrol new student', subtitle: esc(c.name) + ' · only students not yet enrolled are listed', size: 'lg', persistent: true,
      body: `<div class="bk-filters"><div class="field"><label>Batch</label><select id="en-b"><option value="">All batches</option>${RV.opt.batches().filter((b) => left().some((s) => s.batchId === b.v)).map((b) => `<option value="${esc(b.v)}">${esc(b.l)}</option>`).join('')}</select></div><div class="field span2"><label>Search student</label><input id="en-q" type="search" placeholder="Name or ID…"></div></div><div class="bk-bar"><span class="muted">Tick a batch to enrol everyone in it, or pick individual students from any batch.</span><b id="en-n"></b></div><div id="en-l" class="en-list"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Enrol selected', cls: 'primary', icon: 'check', close: false, onClick: (api) => {
        if (!S.pick.size) { UI.toast('Tick a batch or at least one student.', 'err'); return false; }
        const byBatch = {}; left().forEach((s) => (byBatch[s.batchId] = byBatch[s.batchId] || []).push(s)); let ok = 0, whole = 0;
        Object.keys(byBatch).forEach((b) => { const all = byBatch[b]; const chosen = all.filter((s) => S.pick.has(s.id)); if (!chosen.length) return; const full = chosen.length === all.length; if (full) whole++; chosen.forEach((s) => { const r = RV.enroll(s.id, c.id, true, full ? 'Batch' : 'Individual'); if (r.enrollment) ok++; }); });
        RV.feed('enrollment', `${ok} student(s) enrolled in ${c.name}`, { roles: ['admin', 'institute', 'mentor'] }); RV.audit('enrollment', 'Enrol from course list', `${c.code}: ${ok} students`); RV.save(); api.close(); UI.toast(`${ok} student(s) enrolled in ${c.name}.`); if (after) after(); return false; } }],
      onMount: (api) => {
        const el = api.el; const $ = (s) => RV.$(s, el);
        const draw = () => { const gs = groupsOf(); $('#en-n').textContent = S.pick.size + ' selected';
          $('#en-l').innerHTML = gs.length ? gs.map((g) => { const n = g.all.filter((s) => S.pick.has(s.id)).length; return `<div class="en-grp"><label class="en-gh"><input type="checkbox" data-b="${esc(g.id)}" ${n === g.all.length ? 'checked' : ''}><span><b>${esc(g.name)}</b> <small class="muted">${g.all.length} not enrolled${n ? ' · ' + n + ' ticked' : ''}</small></span></label>${g.shown.map((s) => `<label class="en-row"><input type="checkbox" data-s="${esc(s.id)}" ${S.pick.has(s.id) ? 'checked' : ''}>${UI.person(s.name, s.id, 28)}</label>`).join('')}</div>`; }).join('') : UI.empty('users', 'No one matches', 'Loosen the batch or search filter.');
          RV.$$('[data-b]', el).forEach((x) => { const g = gs.find((y) => y.id === x.dataset.b); const n = g.all.filter((s) => S.pick.has(s.id)).length; x.indeterminate = n > 0 && n < g.all.length; }); };
        el.addEventListener('change', (e) => { const t = e.target;
          if (t.id === 'en-b') { S.batch = t.value; draw(); } else if (t.dataset.b) { const all = left().filter((s) => s.batchId === t.dataset.b); all.forEach((s) => (t.checked ? S.pick.add(s.id) : S.pick.delete(s.id))); draw(); } else if (t.dataset.s) { if (t.checked) S.pick.add(t.dataset.s); else S.pick.delete(t.dataset.s); draw(); } });
        el.addEventListener('input', (e) => { if (e.target.id === 'en-q') { S.q = e.target.value; draw(); } }); draw(); } });
  }

  /* ---------- enrolled students of one course (as in Course Enrollment) ---------- */
  function studentsModal(c, dv) {
    const canEdit = RV.can('enrollment', 'edit'); const canAdd = RV.can('enrollment', 'create') && c.status === 'Published'; const S = { q: '', batch: '', st: '' };
    const m = UI.modal({ title: 'Enrolled students', subtitle: esc(c.name) + ' · ' + esc(c.code), size: 'xl', body: '<div id="es"></div>', footer: [{ label: 'Close', cls: 'ghost' }].concat(canAdd ? [{ label: 'Enrol new student', cls: 'primary', icon: 'plus', close: false, onClick: () => { enrolModal(c, () => { draw(); if (dv) dv.refresh(); }); return false; } }] : []) });
    const host = RV.$('#es', m.el);
    const all = () => RV.db.enrollments.filter((e) => e.courseId === c.id && RV.vis.studentIds().has(e.studentId));
    const draw = () => {
      const en = all(); const q = S.q.toLowerCase(); const rows = en.filter((e) => (!S.batch || e.batchId === S.batch) && (!S.st || e.state === S.st) && (!q || (RV.name('students', e.studentId) + ' ' + e.studentId).toLowerCase().includes(q)));
      const done = en.filter((e) => e.state === 'Completed').length; const avg = en.length ? Math.round(en.reduce((s, e) => s + (e.progress || 0), 0) / en.length) : 0; const batches = RV.uniq(en.map((e) => e.batchId));
      host.innerHTML = `<div class="stats pn-stats"><div class="stat blue"><div class="stat-v">${en.length}</div><div class="stat-l">Enrolled</div><div class="stat-s">${batches.length} batch(es)</div></div><div class="stat green"><div class="stat-v">${done}</div><div class="stat-l">Completed</div></div><div class="stat amber"><div class="stat-v">${en.filter((e) => e.state === 'In Progress').length}</div><div class="stat-l">In progress</div></div><div class="stat"><div class="stat-v">${avg}%</div><div class="stat-l">Avg progress</div></div></div>
        <div class="bk-filters"><div class="field"><label>Batch</label><select id="es-b"><option value="">All batches</option>${batches.map((b) => `<option value="${esc(b)}" ${b === S.batch ? 'selected' : ''}>${esc(RV.name('batches', b))}</option>`).join('')}</select></div><div class="field"><label>State</label><select id="es-s"><option value="">Any state</option>${['Not Started', 'In Progress', 'Completed'].map((x) => `<option ${x === S.st ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="field span2"><label>Search</label><input id="es-q" type="search" placeholder="Student name or ID…" value="${esc(S.q)}"></div></div>
        ${rows.length ? `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr><th>Student</th><th>Batch</th><th>Enrolled</th><th>Via</th><th>Progress</th><th>Attendance</th><th>Score</th><th>State</th><th></th></tr></thead><tbody>${rows.map((e) => { const st = RV.get('students', e.studentId) || {}; const a = RV.attStats(e.studentId, c.id).pct; return `<tr><td data-label="Student"><b>${esc(st.name || e.studentId)}</b><small class="sub">${esc(e.studentId)}</small></td><td data-label="Batch">${esc(RV.name('batches', e.batchId))}</td><td data-label="Enrolled">${RV.fmtDate(e.enrolledOn)}</td><td data-label="Via">${UI.badge(e.via === 'Individual' ? 'Individual' : 'Batch', e.via === 'Individual' ? 'violet' : 'blue')}</td><td data-label="Progress"><div class="meter-row">${UI.bar(e.progress || 0)}<b>${e.progress || 0}%</b></div></td><td data-label="Attendance">${a == null ? '—' : a + '%'}</td><td data-label="Score">${e.score == null ? '—' : e.score + '%'}</td><td data-label="State">${UI.badge(e.state)}</td><td data-label="Actions" class="es-act">${canEdit && RV.enrolUi ? `<button class="btn ghost sm" data-prog="${e.id}">Progress</button>` : ''}${canEdit ? `<button class="btn ghost sm" data-un="${e.id}">Unenrol</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('users', en.length ? 'No match' : 'No students enrolled', en.length ? 'Change the filters.' : 'Use “Enrol new student” to add a batch or individual students.')}`;
    };
    host.addEventListener('change', (e) => { if (e.target.id === 'es-b') { S.batch = e.target.value; draw(); } else if (e.target.id === 'es-s') { S.st = e.target.value; draw(); } });
    host.addEventListener('input', (e) => { if (e.target.id === 'es-q') { S.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = RV.$('#es-q', host); i.focus(); i.setSelectionRange(pos, pos); } });
    host.addEventListener('click', async (e) => {
      const p = e.target.closest('[data-prog]'); if (p) { RV.enrolUi.progress(RV.get('enrollments', p.dataset.prog), () => { draw(); if (dv) dv.refresh(); }); return; }
      const u = e.target.closest('[data-un]'); if (!u) return; const en = RV.get('enrollments', u.dataset.un); if (!en) return;
      if (RV.db.certificates.some((x) => x.enrollmentId === en.id)) return UI.toast('A certificate record exists for this enrollment — it cannot be removed.', 'err');
      if (await UI.confirm({ title: 'Unenrol student', text: `Unenrol <b>${esc(RV.name('students', en.studentId))}</b> from <b>${esc(c.name)}</b>? Attendance history is preserved.`, confirm: 'Unenrol', tone: 'danger' })) { RV.db.enrollments.splice(RV.db.enrollments.indexOf(en), 1); RV.audit('enrollment', 'Unenrol', en.studentId + ' ← ' + c.code); RV.save(); draw(); if (dv) dv.refresh(); }
    });
    draw();
  }
  function mentorsModal(c, dv) {
    const canEdit = RV.can('courses', 'edit') && c.status !== 'Archived'; const S = { q: '' };
    const m = UI.modal({ title: 'Assigned mentors', subtitle: esc(c.name), size: 'md', body: '<div id="mn"></div>', footer: [{ label: 'Close', cls: 'ghost' }] });
    const host = RV.$('#mn', m.el);
    const row = (u, btn) => `<div class="mn-row">${UI.person(u.name, [u.email, u.phone].filter(Boolean).join(' · ') || u.id, 32)}${btn}</div>`;
    const draw = () => {
      const mine = c.mentorIds.map((id) => RV.get('users', id)).filter(Boolean); const q = S.q.toLowerCase();
      const others = RV.db.users.filter((u) => u.role === 'mentor' && u.status === 'Active' && !c.mentorIds.includes(u.id) && (!q || (u.name + ' ' + (u.email || '')).toLowerCase().includes(q)));
      host.innerHTML = `<div class="mn-h">Assigned <span class="muted">(${mine.length})</span></div><div class="mn-list">${mine.length ? mine.map((u) => row(u, canEdit ? `<button class="btn ghost sm" data-rm="${esc(u.id)}">Remove</button>` : '')).join('') : '<p class="muted mn-none">No mentors assigned yet.</p>'}</div>
        ${canEdit ? `<div class="mn-h">Add mentors <span class="muted">(not yet assigned)</span></div><div class="field"><input id="mn-q" type="search" placeholder="Search mentors…" value="${esc(S.q)}"></div><div class="mn-list">${others.length ? others.map((u) => row(u, `<button class="btn primary sm" data-add="${esc(u.id)}">Add</button>`)).join('') : '<p class="muted mn-none">No other mentors available.</p>'}</div>` : ''}`;
    };
    const save = (msg) => { RV.audit('courses', 'Mentors', c.code + ' · ' + c.mentorIds.length + ' assigned'); RV.save(); UI.toast(msg); draw(); if (dv) dv.refresh(); };
    host.addEventListener('input', (e) => { if (e.target.id === 'mn-q') { S.q = e.target.value; const p = e.target.selectionStart; draw(); const i = RV.$('#mn-q', host); i.focus(); i.setSelectionRange(p, p); } });
    host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-add]'); if (a) { if (!c.mentorIds.includes(a.dataset.add)) c.mentorIds.push(a.dataset.add); save('Mentor added.'); return; }
      const r = e.target.closest('[data-rm]'); if (r) { c.mentorIds = c.mentorIds.filter((x) => x !== r.dataset.rm); save('Mentor removed.'); }
    });
    draw();
  }
  function inviteModal(c) {
    const nM = c.mentorIds.length; const nS = RV.db.enrollments.filter((e) => e.courseId === c.id).length;
    UI.formModal({ title: 'Invite students & mentors', subtitle: esc(c.name), size: 'md', submit: 'Send invitation',
      values: { toMentors: true, toStudents: true, msg: `You are invited to "${c.name}" (${c.mode}, ${c.hours} hours). Open Rivan EduSphere to view the course.` },
      fields: [{ key: 'toMentors', type: 'checkbox', label: 'Mentors', text: `Mentors (${nM})` }, { key: 'toStudents', type: 'checkbox', label: 'Students', text: `Enrolled students (${nS})` }, { key: 'msg', label: 'Message', type: 'textarea', required: true, span: 2 }],
      validate: (v) => ((v.toMentors && nM) || (v.toStudents && nS) ? '' : 'Choose at least one recipient group that has people in it.'),
      onSubmit: (v) => { const m = v.toMentors ? nM : 0; const st = v.toStudents ? nS : 0; RV.audit('courses', 'Invitation', `${c.code} · ${m} mentor(s), ${st} student(s)`); RV.feed('enrollment', `Invitation for ${c.name} sent to ${m} mentor(s) and ${st} student(s)`, { roles: ['admin', 'mentor'] }); RV.save(); UI.toast(`Invitation sent to ${m} mentor(s) and ${st} student(s).`); } });
  }
  function addActivity(c, type, dv) {
    UI.formModal({ title: 'Add ' + type.toLowerCase(), subtitle: esc(c.name), size: 'lg', submit: 'Add ' + type.toLowerCase(),
      values: { courseId: c.id, status: 'Draft', totalMarks: 100, passPct: 50, lateWindowDays: RV.db.settings.lateWindowDays, latePenaltyPct: RV.db.settings.latePenaltyPct, maxResubmits: 1, durationMin: 30, proctoring: type === 'Quiz' ? 'Off' : RV.db.settings.proctorDefault, shuffle: true, negMarking: 0, questionIds: [], subtype: ['Written'], due: RV.addDays(RV.today(), 14), gate: type === 'Quiz' },
      fields: actFields(type),
      /* questionIds is not a form field, so default it here — the view modal and Qs count read it */
      onSubmit: (v) => { v.type = type; if (type !== 'Assignment') withGroups(v); RV.db.activities.push(Object.assign({ id: RV.uid('A', 3), questionIds: [] }, v)); RV.audit('courses', 'Added ' + type, v.title); RV.save(); UI.toast(type + ' added to ' + c.name + '.'); dv.refresh(); } });
  }
  const nextCourseId = () => 'C' + String(RV.db.courses.reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ''), 10) || 0), 0) + 1).padStart(2, '0');
  const codeFor = (name) => {
    const taken = RV.db.courses.map((c) => String(c.code).toUpperCase());
    const base = String(name).split(/\s+/).filter((w) => w && !/^(of|the|and|&|for|in)$/i.test(w)).map((w) => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'CRS';
    let c = base, k = 2; while (taken.includes(c)) c = base + k++; return c;
  };
  /* student: enrolled courses only, as learning cards */
  function myCourses(panel) {
    const S = { q: '', f: 'all' };
    const items = () => myEnr().map((e) => ({ e, c: RV.get('courses', e.courseId) })).filter((x) => x.c);
    const lessonsOf = (c) => (c.chapters || []).reduce((n, ch) => n + (ch.lessons || []).length, 0);
    const doneOf = (e) => Object.values((RV.db.lessonDone || {})[e.id] || {}).filter(Boolean).length;
    const draw = () => {
      const all = items(); const q = S.q.toLowerCase();
      const rows = all.filter((x) => (S.f === 'all' || (S.f === 'done' ? x.e.state === 'Completed' || (x.e.progress || 0) >= 100 : (x.e.progress || 0) < 100)) && (!q || (x.c.name + ' ' + x.c.code + ' ' + x.c.category).toLowerCase().includes(q)));
      const comp = all.filter((x) => (x.e.progress || 0) >= 100).length; const avg = all.length ? Math.round(all.reduce((a, x) => a + (x.e.progress || 0), 0) / all.length) : 0;
      const cnt = { all: all.length, act: all.length - comp, done: comp };
      panel.innerHTML = `<div class="ml">
        <div class="dv-stats"><div class="stats">${[S_('My courses', all.length, 'book', 'blue', 'Enrolled'), S_('In progress', cnt.act, 'clock', 'amber', 'Keep going'), S_('Completed', comp, 'check', 'green', 'Finished'), S_('Average progress', avg + '%', 'chart', 'violet', 'Across courses')].map(UI.stat).join('')}</div></div>
        <div class="ml-bar"><div class="dv-search">${ic('search', 16)}<input type="search" placeholder="Search my courses…" value="${esc(S.q)}" data-q></div>
          <div class="ml-chips">${[['all', 'All'], ['act', 'In progress'], ['done', 'Completed']].map(([k, l]) => `<button type="button" class="chip${S.f === k ? ' on' : ''}" data-f="${k}">${l} <b>${cnt[k]}</b></button>`).join('')}</div></div>
        ${rows.length ? `<div class="ml-grid">${rows.map(({ e, c }) => { const p = e.progress || 0; const n = lessonsOf(c); const d = doneOf(e); const ment = c.mentorIds.map((m) => RV.name('users', m)).join(', ');
          return `<article class="ml-card" data-c="${esc(c.id)}"><div class="ml-cover" style="--h:${c.hue}"><span class="ml-code">${esc(c.code)}</span><span class="ml-st">${p >= 100 ? 'Completed' : p > 0 ? 'In progress' : 'Not started'}</span></div>
            <div class="ml-body"><h3>${esc(c.name)}</h3><div class="ml-sub">${esc(c.category || '')} · ${esc(c.mode || '')}${c.level ? ' · ' + esc(c.level) : ''}</div>
            <div class="ml-meta"><span>${ic('clock', 14)} ${c.hours || 0} hrs</span><span>${ic('layers', 14)} ${n ? d + '/' + n + ' lessons' : 'Content soon'}</span>${ment ? `<span title="Mentors">${ic('users', 14)} ${esc(ment)}</span>` : ''}</div>
            <div class="meter-row">${UI.bar(p, p >= 100 ? 'green' : '')}<b>${p}%</b></div>
            <div class="ml-foot"><button type="button" class="btn primary sm" data-go><span>${p >= 100 ? 'Review course' : p > 0 ? 'Continue learning' : 'Start learning'}</span></button><button type="button" class="btn ghost sm" data-info>Details</button></div></div></article>`; }).join('')}</div>` : UI.empty(all.length ? 'No matching courses' : 'You are not enrolled in any course yet', all.length ? 'Try another search or filter.' : 'Ask your institute to enrol you.')}</div>`;
    };
    draw();
    panel.oninput = (ev) => { if (ev.target.matches('[data-q]')) { S.q = ev.target.value; const pos = ev.target.selectionStart; draw(); const i = RV.$('[data-q]', panel); i.focus(); i.setSelectionRange(pos, pos); } };
    panel.onclick = (ev) => { const ch = ev.target.closest('[data-f]'); if (ch) { S.f = ch.dataset.f; draw(); return; } const card = ev.target.closest('.ml-card'); if (!card) return; const c = RV.get('courses', card.dataset.c);
      if (ev.target.closest('[data-go]')) { if (RV.player) RV.player.open(c, draw); else UI.toast('Player unavailable.', 'warn'); } else if (ev.target.closest('[data-info]')) courseDetail(c); };
  }
  /* student: tasks & exams as cards grouped by type */
  function myTasks(panel) {
    const S = { q: '', f: 'all' }; const sid = RV.me().studentId;
    const GR = [['Assessment', 'Assessments', 'shield', 'violet'], ['Assignment', 'Assignments', 'file', 'amber'], ['Quiz', 'Quizzes', 'hash', 'blue']];
    const mine = () => RV.vis.activities().filter((a) => myEnr().some((e) => e.courseId === a.courseId) && a.status !== 'Draft');
    /* last day a student can still submit: the due date, plus the late window for assignments */
    const closeDate = (a) => (a.type === 'Assignment' ? RV.addDays(a.due, a.lateWindowDays || 0) : a.due);
    const stOf = (a) => { const sub = mySub(a, sid); if (!sub) return a.status === 'Closed' || RV.today() > closeDate(a) ? 'closed' : 'todo'; if (sub.status === 'Result Published') return 'graded'; if (sub.status === 'Returned for Resubmission') return 'todo'; return 'sub'; };
    const draw = () => {
      const all = mine(); const q = S.q.toLowerCase();
      const cnt = { all: all.length, todo: all.filter((a) => stOf(a) === 'todo').length, sub: all.filter((a) => stOf(a) === 'sub').length, graded: all.filter((a) => stOf(a) === 'graded').length };
      const rows = all.filter((a) => (S.f === 'all' || stOf(a) === S.f) && (!q || (a.title + ' ' + myCode(a.courseId) + ' ' + a.type).toLowerCase().includes(q))).sort((x, y) => String(x.due).localeCompare(String(y.due)));
      const card = (a, tone) => { const sub = mySub(a, sid); const st = stOf(a); const over = st === 'todo' && a.due < RV.today();
        const badge = st === 'graded' ? UI.badge('Result ' + sub.score + '/' + a.totalMarks, 'green') : st === 'sub' ? UI.badge(sub.status, UI.tone(sub.status)) : st === 'closed' ? UI.badge('Closed', 'gray') : sub ? UI.badge('Returned', 'amber') : UI.badge(over ? 'Overdue' : 'To do', over ? 'red' : 'blue');
        const btn = st === 'todo' ? `<button type="button" class="btn primary sm" data-do="start"><span>${sub ? 'Resubmit' : a.type === 'Assignment' ? 'Start assignment' : 'Start ' + a.type.toLowerCase()}</span></button>` : st === 'graded' ? '<button type="button" class="btn primary sm" data-do="result"><span>View result</span></button>' : st === 'sub' && a.type === 'Assignment' ? '<button type="button" class="btn primary sm" data-do="view"><span>View submission</span></button>' : st === 'closed' ? `<span class="tk-closed">${ic('lock', 14)} Submission closed on ${RV.fmtDate(closeDate(a))}${a.type === 'Assignment' ? ' (late window ended)' : ''}</span>` : '';
        return `<article class="ml-card tk ${tone}" data-a="${esc(a.id)}"><div class="tk-top"><span class="tk-ty">${esc(subtypeText(a) && a.type === 'Assignment' ? subtypeText(a) : a.type)}</span>${badge}</div>
          <div class="ml-body"><h3>${esc(a.title)}</h3><div class="ml-sub">${esc(myCode(a.courseId))} · ${esc(RV.name('courses', a.courseId))}</div>${(st === 'graded' || (st === 'todo' && sub)) && a.type === 'Assignment' && sub.remarks ? `<p class="tk-fb">${ic('chat', 13)} ${esc(sub.remarks.length > 90 ? sub.remarks.slice(0, 90) + '…' : sub.remarks)}</p>` : ''}
          <div class="ml-meta"><span class="${over ? 'tk-over' : ''}">${ic('clock', 14)} Due ${RV.fmtDate(a.due)}</span><span>${ic('award', 14)} ${a.totalMarks} marks · pass ${a.passPct}%</span>${a.durationMin && a.type !== 'Assignment' ? `<span>${ic('clock', 14)} ${a.durationMin} min</span>` : ''}${a.type !== 'Assignment' && a.proctoring && a.proctoring !== 'Off' ? `<span>${ic('shield', 14)} ${esc(a.proctoring)} integrity</span>` : ''}</div>
          <div class="ml-foot">${btn}<button type="button" class="btn ghost sm" data-do="info">Details</button></div></div></article>`; };
      panel.innerHTML = `<div class="ml">
        <div class="dv-stats"><div class="stats">${[S_('Total tasks', cnt.all, 'file', 'blue', 'Assessments, assignments, quizzes'), S_('To do', cnt.todo, 'clock', 'amber', 'Not started or returned'), S_('Submitted', cnt.sub, 'check', 'violet', 'Awaiting result'), S_('Graded', cnt.graded, 'award', 'green', 'Result published')].map(UI.stat).join('')}</div></div>
        <div class="ml-bar"><div class="dv-search">${ic('search', 16)}<input type="search" placeholder="Search tasks and exams…" value="${esc(S.q)}" data-q></div>
          <div class="ml-chips">${[['all', 'All'], ['todo', 'To do'], ['sub', 'Submitted'], ['graded', 'Graded']].map(([k, l]) => `<button type="button" class="chip${S.f === k ? ' on' : ''}" data-f="${k}">${l} <b>${cnt[k]}</b></button>`).join('')}</div></div>
        ${GR.map(([t, l, i, tone]) => { const g = rows.filter((a) => a.type === t); return g.length ? `<section class="tk-group"><h2 class="tk-gh ${tone}"><span>${ic(i, 18)}</span>${l}<em>${g.length}</em></h2><div class="ml-grid">${g.map((a) => card(a, tone)).join('')}</div></section>` : ''; }).join('') || UI.empty(all.length ? 'No matching tasks' : 'No tasks yet', all.length ? 'Try another search or filter.' : 'Tasks for your enrolled courses appear here.')}</div>`;
    };
    draw();
    panel.oninput = (ev) => { if (ev.target.matches('[data-q]')) { S.q = ev.target.value; const pos = ev.target.selectionStart; draw(); const i = RV.$('[data-q]', panel); i.focus(); i.setSelectionRange(pos, pos); } };
    panel.onclick = (ev) => { const ch = ev.target.closest('[data-f]'); if (ch) { S.f = ch.dataset.f; draw(); return; } const d = ev.target.closest('[data-do]'); const card = ev.target.closest('.ml-card'); if (!d || !card) return; const a = RV.get('activities', card.dataset.a);
      if (d.dataset.do === 'start') attempt(a, { refresh: draw }); else if (d.dataset.do === 'result') (a.type === 'Assignment' ? assignmentView(a) : feedback(a, mySub(a, sid))); else if (d.dataset.do === 'view') assignmentView(a); else actDetail(a); };
  }
  /* student: my results as cards */
  function myResults(panel) {
    const S = { q: '', f: 'all' }; const sid = RV.me().studentId;
    const subs = () => RV.vis.submissions().filter((x) => x.status !== 'Superseded' && x.studentId === sid && RV.get('activities', x.activityId));
    const isG = (x) => x.status === 'Result Published';
    const isR = (x) => x.status === 'Returned for Resubmission';   /* sent back by the mentor: the student must submit again */
    const isW = (x) => !isG(x) && !isR(x) && x.status !== 'Void';   /* waiting for the mentor's result */
    const pctOf = (x, a) => Math.round(((x.score || 0) / (a.totalMarks || 1)) * 100);
    const ring = (p, ok) => `<div class="rs-ring ${ok ? 'ok' : 'bad'}" style="--p:${Math.max(0, Math.min(100, p))}"><b>${p}%</b></div>`;
    const draw = () => {
      const all = subs(); const q = S.q.toLowerCase();
      const g = all.filter(isG); const pass = g.filter((x) => pctOf(x, RV.get('activities', x.activityId)) >= RV.get('activities', x.activityId).passPct).length;
      const avg = g.length ? Math.round(g.reduce((t, x) => t + pctOf(x, RV.get('activities', x.activityId)), 0) / g.length) : 0;
      const cnt = { all: all.length, pend: all.filter(isW).length, resub: all.filter(isR).length, graded: g.length };
      const rows = all.filter((x) => { const a = RV.get('activities', x.activityId); return (S.f === 'all' || (S.f === 'graded' ? isG(x) : S.f === 'resub' ? isR(x) : isW(x))) && (!q || (a.title + ' ' + myCode(a.courseId) + ' ' + a.type).toLowerCase().includes(q)); }).sort((x, y) => String(y.at).localeCompare(String(x.at)));
      panel.innerHTML = `<div class="ml">
        <div class="dv-stats"><div class="stats">${[S_('Submissions', all.length, 'file', 'blue', 'All attempts'), S_('Awaiting result', cnt.pend, 'clock', 'amber', 'With the mentor'), S_('Resubmissions', cnt.resub, 'undo', 'red', 'Returned to you'), S_('Passed', pass, 'check', 'green', 'Of ' + g.length + ' graded'), S_('Average score', g.length ? avg + '%' : '—', 'chart', 'violet', 'Published results')].map(UI.stat).join('')}</div></div>
        <div class="ml-bar"><div class="dv-search">${ic('search', 16)}<input type="search" placeholder="Search results…" value="${esc(S.q)}" data-q></div>
          <div class="ml-chips">${[['all', 'All'], ['graded', 'Graded'], ['pend', 'Awaiting'], ['resub', 'Resubmissions']].map(([k, l]) => `<button type="button" class="chip${S.f === k ? ' on' : ''}" data-f="${k}">${l} <b>${cnt[k]}</b></button>`).join('')}</div></div>
        ${rows.length ? `<div class="ml-grid">${rows.map((x) => { const a = RV.get('activities', x.activityId); const gr = isG(x); const p = gr ? pctOf(x, a) : 0; const ok = p >= a.passPct; const tone = a.type === 'Assessment' ? 'violet' : a.type === 'Assignment' ? 'amber' : '';
          return `<article class="ml-card tk rs ${tone}" data-s="${esc(x.id)}"><div class="tk-top"><span class="tk-ty">${esc(a.type)}</span>${gr ? UI.badge(ok ? 'Passed' : 'Below pass mark', ok ? 'green' : 'red') : isR(x) ? UI.badge('Returned', 'amber') : UI.badge(x.status, UI.tone(x.status))}</div>
            <div class="ml-body rs-row">${gr ? ring(p, ok) : isR(x) ? `<div class="rs-ring bad">${ic('undo', 22)}</div>` : `<div class="rs-ring wait">${ic('clock', 22)}</div>`}<div class="rs-info"><h3>${esc(a.title)}</h3><div class="ml-sub">${esc(myCode(a.courseId))} · ${esc(RV.name('courses', a.courseId))}</div>
            <div class="ml-meta"><span>${ic('award', 14)} ${gr ? x.score + ' / ' + a.totalMarks + ' marks' : a.totalMarks + ' marks'} · pass ${a.passPct}%</span><span>${ic('clock', 14)} ${RV.fmtDate(String(x.at).slice(0, 10))} · attempt ${x.attempt || 1}</span></div></div></div>
            <div class="ml-foot rs-foot">${gr ? '<button type="button" class="btn primary sm" data-do="fb"><span>View feedback</span></button>' : isR(x) ? `<span class="rs-note">${x.remarks ? esc(x.remarks.length > 60 ? x.remarks.slice(0, 60) + '…' : x.remarks) : 'Returned — please resubmit'}</span><button type="button" class="btn primary sm" data-do="resub"><span>Resubmit</span></button>` : '<span class="muted rs-note">Result not yet published</span>'}</div></article>`; }).join('')}</div>` : UI.empty(all.length ? 'No matching results' : 'No submissions yet', all.length ? 'Try another search or filter.' : 'Submit a task or exam to see results here.')}</div>`;
    };
    draw();
    panel.oninput = (ev) => { if (ev.target.matches('[data-q]')) { S.q = ev.target.value; const pos = ev.target.selectionStart; draw(); const i = RV.$('[data-q]', panel); i.focus(); i.setSelectionRange(pos, pos); } };
    panel.onclick = (ev) => { const ch = ev.target.closest('[data-f]'); if (ch) { S.f = ch.dataset.f; draw(); return; } const d = ev.target.closest('[data-do]'); const card = ev.target.closest('.ml-card'); if (!d || !card) return; const x = RV.get('submissions', card.dataset.s); const a = RV.get('activities', x.activityId); if (d.dataset.do === 'resub') return attempt(a, { refresh: draw }); feedback(a, x); };
  }
  function coursesTab(panel) {
    UI.dataView(panel, { mod: 'courses', entity: 'courses', noun: 'course', idPrefix: 'C', idPad: 2, addLabel: 'New course', exportName: 'courses', searchPlaceholder: 'Search course, code, category…',
      stats: RV.role() === 'student' ? stuStats.courses : undefined,
      rows: () => (RV.role() === 'student' ? RV.vis.courses().filter((c) => c.status === 'Published') : RV.role() === 'mentor' ? RV.vis.courses() : RV.db.courses), search: (c) => [c.id, c.name, c.code, c.category, c.mode].join(' '),
      filters: [{ key: 'status', label: 'Lifecycle', all: 'Any status', options: () => RV.opt.list(['Draft', 'Published', 'Archived']), match: (c, v) => c.status === v }, { key: 'mode', label: 'Delivery', all: 'Any mode', options: () => RV.opt.list(['Classroom', 'Online', 'Blended']), match: (c, v) => c.mode === v }, { key: 'level', label: 'Level', all: 'Any level', options: () => RV.opt.list(['Beginner', 'Intermediate', 'Expert']), match: (c, v) => c.level === v }, { key: 'cat', label: 'Category', all: 'All categories', options: () => RV.opt.list(RV.uniq(RV.db.courses.map((c) => c.category))), match: (c, v) => c.category === v }],
      columns: [{ key: 'name', label: 'Course', sort: (c) => c.name, render: (c) => `<div class="person"><span class="thumb" style="--h:${c.hue}">${esc(c.code)}</span><div><b>${esc(c.name)}</b><small>${esc(c.id)} · ${esc(c.category)}</small></div></div>`, text: (c) => c.name }, { key: 'hours', label: 'Hours', cls: 'num', sort: (c) => c.hours }, { key: 'mode', label: 'Mode', render: (c) => UI.badge(c.mode) }, { key: 'level', label: 'Level', render: (c) => (c.level ? UI.badge(c.level, c.level === 'Expert' ? 'violet' : c.level === 'Intermediate' ? 'blue' : 'green') : '—'), text: (c) => c.level || '' },
        ...(RV.role() === 'student' ? [] : [{ key: 'fee', label: 'Fee', cls: 'num', render: (c) => (RV.fees ? '₹' + Math.round(RV.fees.net(c)).toLocaleString('en-IN') : '—'), text: (c) => (RV.fees ? RV.fees.net(c) : '') }]),
        { key: 'mentors', label: 'Mentors', render: (c) => { const n = c.mentorIds.length; const nm = c.mentorIds.map((m) => RV.name('users', m)).join(', '); return `<button type="button" class="cnt-link" data-ra="men" data-tip="${esc(nm || 'No mentors assigned')}" data-tip-h="Mentors">${n}</button>`; }, text: (c) => c.mentorIds.map((m) => RV.name('users', m)).join('; ') },
        { key: 'enr', label: 'Enrolled', cls: 'num', render: (c) => { const n = RV.db.enrollments.filter((e) => e.courseId === c.id).length; return RV.role() === 'student' ? n : `<button type="button" class="cnt-link" data-ra="stu" title="View enrolled students">${n}</button>`; }, text: (c) => RV.db.enrollments.filter((e) => e.courseId === c.id).length },
        ...(RV.role() === 'student' ? [{ key: 'myp', label: 'My progress', render: (c) => { const e = myEnr().find((x) => x.courseId === c.id); return e ? `<div class="meter-row">${UI.bar(e.progress || 0)}<b>${e.progress || 0}%</b></div>` : '<span class="muted">Not enrolled</span>'; }, text: (c) => { const e = myEnr().find((x) => x.courseId === c.id); return e ? e.progress : ''; } }] : []),
        { key: 'status', label: 'Lifecycle', render: (c) => UI.badge(c.status), text: (c) => c.status }],
      rowTitle: (c) => c.name, actionMenu: { groups: [['Learning', ['learn']], ['Students & mentors', ['view', 'enr', 'stu', 'men', 'inv']], ['Course content', ['mod', 'les', 'asg', 'ase', 'qz']], ['Lifecycle', ['pub', 'arc', 'unarc']], ['Manage', ['fee', 'edit', 'delete']]] }, afterSave: (c, isNew, dv) => { if (isNew && RV.can('courses', 'edit') && RV.lessons) { UI.toast('Course created — now add modules and lessons.'); courseEdit(c, dv, 'mods'); } }, openEdit: (c, dv) => courseEdit(c, dv), onOpen: (c) => courseDetail(c), canEditRow: (c) => c.status !== 'Archived',
      actions: [{ id: 'learn', label: 'Continue learning', icon: 'arrow', tone: 'primary', perm: () => RV.role() === 'student', when: (c) => c.status === 'Published' && !!RV.player && myEnr().some((e) => e.courseId === c.id), run: (c, dv) => RV.player.open(c, () => dv.refresh()) },
        { id: 'enr', label: 'Enrol new student', icon: 'userplus', tone: 'primary', perm: ['enrollment', 'create'], when: (c) => c.status === 'Published', run: (c, dv) => enrolModal(c, () => dv.refresh()) },
        { id: 'stu', label: 'Enrolled students', icon: 'users', perm: () => RV.role() !== 'student', run: (c, dv) => studentsModal(c, dv) },
        { id: 'men', label: 'Assigned mentors', icon: 'userplus', perm: 'view', when: () => RV.role() !== 'student', run: (c, dv) => mentorsModal(c, dv) },
        { id: 'inv', label: 'Invite students & mentors', icon: 'mail', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c) => inviteModal(c) },
        { id: 'mod', label: 'Add module', icon: 'layers', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c, dv) => RV.lessons.addModule(c, () => courseEdit(c, dv, 'mods')) },
        { id: 'les', label: 'Add lesson', icon: 'plus', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c, dv) => RV.lessons.addLesson(c, () => courseEdit(c, dv, 'mods')) },
        { id: 'asg', label: 'Add assignment', icon: 'file', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c, dv) => addActivity(c, 'Assignment', dv) },
        { id: 'ase', label: 'Add assessment', icon: 'shield', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c, dv) => addActivity(c, 'Assessment', dv) },
        { id: 'qz', label: 'Add quiz', icon: 'hash', perm: 'edit', when: (c) => c.status !== 'Archived', run: (c, dv) => addActivity(c, 'Quiz', dv) },
        { id: 'fee', label: 'Manage fees', icon: 'wallet', perm: 'edit', when: (c) => c.status !== 'Archived' && !!RV.fees, run: (c, dv) => RV.fees.editModal(c, () => dv.refresh()) },
        { id: 'pub', label: 'Publish', icon: 'check', tone: 'success', perm: 'approve', when: (c) => c.status === 'Draft', run: (c, dv) => setStatus(c, 'Published', dv) },
        { id: 'arc', label: 'Archive', icon: 'layers', perm: 'approve', when: (c) => c.status === 'Published', run: async (c, dv) => { if (await UI.confirm({ title: 'Archive course', text: `<b>${esc(c.name)}</b> becomes a read-only historical record and closes to new joiners.`, confirm: 'Archive' })) setStatus(c, 'Archived', dv); } },
        { id: 'unarc', label: 'Reopen as Draft', icon: 'undo', perm: 'approve', when: (c) => c.status === 'Archived' && RV.role() === 'admin', run: (c, dv) => setStatus(c, 'Draft', dv) }],
      beforeDelete: (c) => (c.status !== 'Draft' || RV.db.enrollments.some((e) => e.courseId === c.id) ? 'Only Draft courses with no enrollments can be deleted. Archive instead.' : ''),
      form: { size: 'lg', defaults: () => ({ status: 'Draft', mode: 'Classroom', level: 'Beginner', hours: 40, mentorIds: [], batchIds: [], hue: 200 }), toForm: (v, rec) => { if (rec) v.batchIds = RV.db.batches.filter((b) => (b.courseIds || []).includes(rec.id)).map((b) => b.id); if (RV.fees) RV.fees.toForm(v, rec); }, intro: '<div class="muted id-note">' + ic('lock', 14) + '<span style="flex:1;min-width:0">A unique <b>Course ID</b> and <b>code</b> are generated automatically when you save, and cannot be changed afterwards.</span></div>', fields: [{ key: 'name', label: 'Course name', required: true }, { key: 'category', label: 'Category', required: true }, { key: 'hours', label: 'Duration (hours)', type: 'number', min: 1, required: true }, { key: 'mode', label: 'Delivery mode', type: 'select', options: ['Classroom', 'Online', 'Blended'], noBlank: true }, { key: 'level', label: 'Course level', type: 'select', options: ['Beginner', 'Intermediate', 'Expert'], noBlank: true }, { key: 'status', label: 'Lifecycle', type: 'select', options: ['Draft', 'Published', 'Archived'], noBlank: true }, { key: 'prereq', label: 'Prerequisites', span: 2 }, { key: 'outcomes', label: 'Learning outcomes', type: 'textarea', span: 2 }, { key: 'mentorIds', label: 'Assigned mentors', type: 'multi', span: 2, options: () => RV.opt.users('mentor') }, { key: 'batchIds', label: 'Batches running this course', type: 'multi', span: 2, selectAll: true, options: () => RV.opt.allBatches(), hint: 'Students of the selected batches are enrolled in this course automatically.' }].concat(RV.fees ? RV.fees.fields() : []),
        validate: (v, rec) => (RV.fees && RV.fees.check(RV.fees.take(Object.assign({}, v)))) || (RV.db.courses.some((c) => c.name.trim().toLowerCase() === v.name.trim().toLowerCase() && (!rec || c.id !== rec.id)) ? 'A course with this name already exists.' : ''),
        save: (v, rec) => { v.name = v.name.trim(); const fv = RV.fees ? RV.fees.take(v) : null; const bids = v.batchIds || []; delete v.batchIds; const sync = (cr) => { RV.db.batches.forEach((b) => { b.courseIds = b.courseIds || []; const has = b.courseIds.includes(cr.id); if (bids.includes(b.id) && !has) b.courseIds.push(cr.id); else if (!bids.includes(b.id) && has) b.courseIds = b.courseIds.filter((x) => x !== cr.id); }); if (cr.status === 'Published') RV.db.students.filter((st) => bids.includes(st.batchId)).forEach((st) => RV.enroll(st.id, cr.id, true)); }; if (rec) { Object.assign(rec, v); sync(rec); if (fv) RV.fees.set(rec, fv, 'Course edited'); return rec; } const code = codeFor(v.name); const r = Object.assign({ id: nextCourseId(), code, createdOn: RV.today(), hue: RV.hash(code) % 360 }, v); RV.db.courses.push(r); sync(r); if (fv) RV.fees.set(r, fv, 'Course created'); return r; } } });
  }

  /* ---------- question groups, module/topic and settings (as in the LMS assessment library) ---------- */
  const nextGid = () => 'G' + String((RV.db.qgroups || []).reduce((m, g) => Math.max(m, parseInt(String(g.id).replace(/\D/g, ''), 10) || 0), 0) + 1).padStart(3, '0');
  function seedGroups() {
    RV.db.qgSeeded = true; RV.db.qgroups = RV.db.qgroups || [];
    RV.uniq(RV.db.questions.map((q) => q.category)).forEach((cat) => { const c = RV.db.courses.find((x) => x.code === cat); RV.db.qgroups.push({ id: nextGid(), title: (c ? c.name : cat) + ' question set', course: cat }); });
    RV.db.questions.forEach((q) => { if (!q.groupId) { const g = RV.db.qgroups.find((x) => x.course === q.category); if (g) q.groupId = g.id; } });
    RV.db.activities.forEach((a) => { if (!(a.groupIds || []).length && (a.questionIds || []).length) a.groupIds = RV.uniq((a.questionIds || []).map((id) => (RV.get('questions', id) || {}).groupId).filter(Boolean)); });
    RV.save();
  }
  const groups = () => { if (!RV.db.qgSeeded) seedGroups(); if (!RV.db.qgMulti) { RV.db.qgMulti = true; RV.db.questions.forEach((q) => { if (!q.groupIds) q.groupIds = q.groupId ? [q.groupId] : []; delete q.groupId; }); RV.save(); }
    if (!RV.db.qgKind) { /* groups & questions are for Quiz, Assessment or Both — infer from what already uses them */
      RV.db.qgKind = true; const one = (ts) => (ts.length === 1 ? ts[0] : 'Both');
      RV.db.qgroups.forEach((g) => { if (!g.kind) g.kind = one(RV.uniq(RV.db.activities.filter((a) => (a.groupIds || []).includes(g.id)).map((a) => a.type))); });
      RV.db.questions.forEach((q) => { if (!q.kind) q.kind = one(RV.uniq((q.groupIds || []).map((id) => (RV.db.qgroups.find((g) => g.id === id) || {}).kind).filter((k) => k && k !== 'Both'))); });
      RV.save();
    }
    return RV.db.qgroups; };
  const courseName = (code) => { const c = RV.db.courses.find((x) => x.code === code); return c ? c.name : code || ''; };
  /* does a group/question belong in the Quiz or Assessment area? (no type = everywhere) */
  const kindOk = (x, type) => !type || type === 'Both' || !x.kind || x.kind === 'Both' || x.kind === type;
  const KINDS = ['Quiz', 'Assessment', 'Both'];
  const groupOpts = (type) => groups().filter((g) => kindOk(g, type)).map((g) => ({ v: g.id, l: g.title + (!type && g.kind && g.kind !== 'Both' ? ' · ' + g.kind : '') }));
  const qCount = (g) => RV.db.questions.filter((q) => (q.groupIds || []).includes(g.id)).length;
  /* an activity's questions are exactly the questions of its chosen groups */
  function syncQuestions() { RV.db.activities.forEach((a) => { if ((a.groupIds || []).length) a.questionIds = RV.db.questions.filter((q) => (q.groupIds || []).some((x) => a.groupIds.includes(x))).map((q) => q.id); }); RV.save(); }
  const withGroups = (v) => { if ((v.groupIds || []).length) v.questionIds = RV.db.questions.filter((q) => (q.groupIds || []).some((x) => v.groupIds.includes(x))).map((q) => q.id); else if (!v.questionIds) v.questionIds = []; return v; };
  const moduleOpts = (cid) => { const c = RV.get('courses', cid); const m = ((c && c.chapters) || []).map((ch) => ch.name); return m.length ? m : ['General']; };
  const topicOpts = (cid, mod) => { const c = RV.get('courses', cid); const chs = (c && c.chapters) || []; const ch = chs.find((x) => x.name === mod) || chs[0]; return ['All topics'].concat(ch ? ch.lessons.map((l) => l.name) : []); };

  function groupsTab(panel, type) {
    UI.dataView(panel, { mod: 'courses', entity: 'qgroups', noun: 'question group', idPrefix: 'G', idPad: 3, addLabel: 'Add question group', exportName: 'question-groups', searchPlaceholder: 'Search question group…',
      rows: () => groups().filter((g) => kindOk(g, type) && (RV.role() === 'admin' || !g.course || RV.vis.courses().some((c) => c.code === g.course))), search: (g) => g.title + ' ' + (g.course || ''),
      columns: [{ key: 'title', label: 'Question group', sort: (g) => g.title, render: (g) => `<b>${esc(g.title)}</b><small class="sub">${esc(g.id)}</small>`, text: (g) => g.title },
        ...(type ? [] : [{ key: 'kind', label: 'For', render: (g) => UI.badge(g.kind || 'Both', g.kind === 'Quiz' ? 'blue' : g.kind === 'Assessment' ? 'violet' : 'gray'), text: (g) => g.kind || 'Both' }]),
        { key: 'course', label: 'Course', render: (g) => (g.course ? `<span class="pill brass">${esc(courseName(g.course))}</span>` : '—'), text: (g) => courseName(g.course) },
        { key: 'qs', label: 'Questions', cls: 'num', sort: qCount, render: qCount, text: qCount },
        { key: 'used', label: 'Used by', render: (g) => { const n = RV.db.activities.filter((a) => (a.groupIds || []).includes(g.id)).length; return n + ' item' + (n === 1 ? '' : 's'); }, text: (g) => RV.db.activities.filter((a) => (a.groupIds || []).includes(g.id)).length }],
      beforeDelete: (g) => (RV.db.activities.some((a) => (a.groupIds || []).includes(g.id)) ? 'Used by a quiz or assessment — remove it there first.' : ''),
      onDelete: (g) => { RV.db.questions.forEach((q) => { q.groupIds = (q.groupIds || []).filter((x) => x !== g.id); }); groups().splice(groups().indexOf(g), 1); },
      form: { size: 'sm', defaults: () => ({ kind: type || 'Quiz' }), fields: [{ key: 'title', label: 'Group title', required: true, span: 2 }, { key: 'course', label: 'Course', type: 'select', options: () => RV.db.courses.map((c) => ({ v: c.code, l: c.name })), span: 2 }].concat(type ? [] : [{ key: 'kind', label: 'Used for', type: 'select', noBlank: true, options: KINDS.map((k) => ({ v: k, l: k === 'Both' ? 'Quiz & Assessment' : k })), span: 2 }]),
        validate: (v, rec) => (groups().some((g) => g.title.toLowerCase() === v.title.toLowerCase() && (!rec || g.id !== rec.id)) ? 'A group with this title already exists.' : ''),
        save: (v, rec) => { const kind = rec && type ? rec.kind || type : type || v.kind || 'Both'; if (rec) { Object.assign(rec, { title: v.title, course: v.course || '', kind }); return rec; } const r = { id: nextGid(), title: v.title, course: v.course || '', kind }; groups().push(r); return r; } } });
  }

  const FLAGS = [['review', 'Question review'], ['random', 'Random questions'], ['multi', 'Multiple attempts'], ['samePage', 'Show all questions on the same page'], ['expl', 'Show question & explanation'], ['sheets', 'See answer sheets'], ['score', 'See score report'], ['total', 'Show total correct answers']];
  function settingsTab(panel, type) {
    const q = type !== 'Assignment'; const items = () => RV.vis.activities().filter((a) => a.type === type); const canSave = RV.can('courses', 'edit');
    if (!items().length) { panel.innerHTML = UI.empty('book', 'No ' + type.toLowerCase() + 's yet', 'Create one first, then set it up here.'); return; }
    let sel = items()[0].id;
    const fields = (q ? [{ key: 'perQ', label: 'Time per question (minutes)', type: 'number', min: 0, step: '0.5' }] : []).concat([{ key: 'minp', label: 'Pass percentage', type: 'number', min: 0, max: 100 }])
      .concat(q ? [{ key: 'count', label: 'Questions per student (0 = all)', type: 'number', min: 0 }].concat(FLAGS.map(([k, l]) => ({ key: k, type: 'checkbox', label: l, text: l }))).concat([{ key: 'sheetMode', label: 'Answer sheet shows', type: 'select', noBlank: true, span: 2, options: [{ v: 'correct', l: 'Show correct answers' }, { v: 'wrong', l: 'Show only wrong answers' }, { v: 'none', l: 'Don’t reveal answers' }] }]) : []);
    const draw = () => {
      const a = RV.get('activities', sel); const su = Object.assign({ perQ: 0, count: 0, sheetMode: 'correct', review: true, random: false, multi: false, samePage: false, expl: true, sheets: true, score: true, total: true }, a.setup || {}); su.minp = a.setup && a.setup.minp != null ? a.setup.minp : a.passPct;
      panel.innerHTML = `<div class="dv-bar"><label class="dv-filter"><span>Configure</span><select data-pick>${items().map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.title)} — ${esc(myCode(x.courseId))}</option>`).join('')}</select></label></div><div class="set-card">${UI.formHtml(fields, su)}${canSave ? `<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn primary" data-save>${ic('check', 16)}Save settings</button></div>` : ''}</div>`;
      const root = RV.$('.set-card', panel); UI.wireForm(root, fields, su); if (!canSave) RV.$$('input,select,textarea', root).forEach((e) => { e.disabled = true; });
    };
    panel.onchange = (e) => { if (e.target.matches('[data-pick]')) { sel = e.target.value; draw(); } };
    panel.onclick = (e) => {
      if (!e.target.closest('[data-save]')) return; const a = RV.get('activities', sel); const root = RV.$('.set-card', panel); const v = UI.readForm(root, fields); const err = UI.validate(root, fields, v); const eb = RV.$('[data-err]', root);
      if (err) { eb.textContent = err; eb.classList.add('on'); return; } eb.classList.remove('on');
      a.setup = v; a.passPct = v.minp; if (q && v.perQ > 0) a.durationMin = Math.max(1, Math.round(v.perQ * (v.count || (a.questionIds || []).length || 1)));
      RV.audit('courses', 'Settings', a.title); RV.save(); UI.toast('Settings saved.');
    };
    draw();
  }

  /* ---------- activities ---------- */
  /* Assignment types are multi-select: stored as an array; older records hold a single string */
  const ASSIGN_TYPES = ['Written', 'File upload', 'Project', 'Practical record'];
  const subtypeList = (a) => (Array.isArray(a.subtype) ? a.subtype : a.subtype ? [a.subtype] : []);
  const subtypeText = (a) => subtypeList(a).join(', ');
  function actFields(type) {
    const common = [{ type: 'section', label: type + ' details' }, { key: 'title', label: 'Title', required: true, span: 2 }, { key: 'courseId', label: 'Course', type: 'select', required: true, options: () => RV.opt.courses() }, { key: 'module', label: 'Module', type: 'select', noBlank: true, dependsOn: ['courseId'], options: (v) => moduleOpts(v.courseId) }, { key: 'topic', label: 'Topic / lesson', type: 'select', noBlank: true, dependsOn: ['courseId', 'module'], options: (v) => topicOpts(v.courseId, v.module) }, { key: 'due', label: 'Due / closes on', type: 'date', required: true },
      { key: 'totalMarks', label: 'Total marks', type: 'number', min: 1, required: true }, { key: 'passPct', label: 'Pass percentage', type: 'number', min: 0, max: 100, required: true }, { key: 'desc', label: 'Instructions', type: 'textarea', span: 2 }];
    const qsel = { key: 'groupIds', label: 'Question groups', type: 'multi', span: 2, options: (v) => groups().filter((g) => kindOk(g, type) && (!v.courseId || !g.course || g.course === myCode(v.courseId))).map((g) => ({ v: g.id, l: `${g.title} (${qCount(g)} questions)` })), hint: 'Marks come from the questions in the chosen groups. Add groups under Question groups.' };
    if (type === 'Assignment') return common.concat([{ type: 'section', label: 'Submission rules' }, { key: 'attachName', label: 'Assignment document (file name)', span: 2, hint: 'The document students can view — the upload is simulated in this POC.' }, { key: 'subtype', label: 'Assignment type', type: 'multi', span: 2, options: () => ASSIGN_TYPES.map((t) => ({ v: t, l: t })), hint: 'Select one or more types.' }, { key: 'lateWindowDays', label: 'Late submission window (days)', type: 'number', min: 0 }, { key: 'latePenaltyPct', label: 'Lateness mark deduction (%)', type: 'number', min: 0, max: 100 }, { key: 'maxResubmits', label: 'Allowed resubmissions', type: 'number', min: 0, max: 5 }, { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Published', 'Closed'], noBlank: true }]);
    if (type === 'Assessment') return common.concat([{ type: 'section', label: 'Exam configuration' }, { key: 'durationMin', label: 'Duration (minutes)', type: 'number', min: 5 }, { key: 'proctoring', label: 'Exam integrity tier', type: 'select', options: ['Off', 'Standard', 'Strict'], noBlank: true, hint: 'Off = practice · Standard = full-screen lock, tab-switch log, copy/paste block · Strict = + screen share, webcam, ID check, face-count' }, { key: 'negMarking', label: 'Negative marking (fraction of marks)', type: 'number', min: 0, max: 1, step: '0.05' }, { key: 'shuffle', type: 'checkbox', label: 'Shuffle', text: 'Shuffle questions & options' }, { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Published', 'Closed'], noBlank: true }, qsel]);
    return common.concat([{ type: 'section', label: 'Quiz configuration' }, { key: 'durationMin', label: 'Duration (minutes)', type: 'number', min: 1 }, { key: 'proctoring', label: 'Exam integrity tier', type: 'select', options: ['Off', 'Standard', 'Strict'], noBlank: true, hint: 'Off = practice · Standard = full-screen lock, tab-switch log, copy/paste block · Strict = + screen share, webcam, ID check, face-count' }, { key: 'shuffle', type: 'checkbox', label: 'Shuffle', text: 'Shuffle questions' }, { key: 'gate', type: 'checkbox', label: 'Gate', text: 'Progression gate — unlocks next module on pass' }, { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Published', 'Closed'], noBlank: true }, qsel]);
  }
  function actTab(panel, type) {
    const T = type || 'Task'; const student = RV.role() === 'student'; const sid = RV.me().studentId;
    UI.dataView(panel, { mod: 'courses', entity: 'activities', noun: T.toLowerCase(), idPrefix: 'A', idPad: 3, addLabel: 'New ' + T.toLowerCase(), exportName: T.toLowerCase() + 's', searchPlaceholder: 'Search title, course…',
      stats: student ? stuStats.tasks : undefined,
      rows: () => RV.vis.activities().filter((a) => (!type || a.type === type) && (!student || myEnr().some((e) => e.courseId === a.courseId))), search: (a) => [a.title, myCode(a.courseId), subtypeText(a)].join(' '), sort: 'due',
      filters: [{ key: 'course', label: 'Course', all: 'All courses', options: RV.opt.courses, match: (a, v) => a.courseId === v }, { key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(['Draft', 'Published', 'Closed']), match: (a, v) => a.status === v }].concat(type === 'Assessment' || type === 'Quiz' ? [{ key: 'pr', label: 'Integrity tier', all: 'Any tier', options: () => RV.opt.list(['Off', 'Standard', 'Strict']), match: (a, v) => a.proctoring === v }] : []),
      columns: [{ key: 'title', label: T, sort: (a) => a.title, render: (a) => `<b>${esc(a.title)}</b><small class="sub">${esc(subtypeText(a) || a.type)}${a.gate ? ' · progression gate' : ''}</small>`, text: (a) => a.title }, { key: 'course', label: 'Course', render: (a) => esc(myCode(a.courseId)) }, { key: 'due', label: 'Due', sort: (a) => a.due, render: (a) => RV.fmtDate(a.due) },
        { key: 'marks', label: 'Marks / pass', render: (a) => `${a.totalMarks} · ${a.passPct}%` }]
        .concat(type === 'Assessment' || type === 'Quiz' ? [{ key: 'pr', label: 'Integrity', render: (a) => UI.badge(a.proctoring, a.proctoring === 'Strict' ? 'violet' : a.proctoring === 'Standard' ? 'blue' : 'gray') }] : [])
        .concat(type !== 'Assignment' ? [{ key: 'q', label: 'Qs', cls: 'num', render: (a) => (a.questionIds || []).length }] : [])
        .concat(student ? [{ key: 'my', label: 'My status', render: (a) => { const s = mySub(a, sid); return s ? UI.badge(s.status === 'Result Published' ? `Result ${s.score}/${a.totalMarks}` : s.status, UI.tone(s.status)) : UI.badge(a.status === 'Published' ? 'Not started' : a.status); } }] : [{ key: 'subs', label: 'Submissions', cls: 'num', render: (a) => RV.vis.submissions().filter((s) => s.activityId === a.id).length }])
        .concat([{ key: 'status', label: 'Status', render: (a) => UI.badge(a.status), text: (a) => a.status }]),
      onOpen: (a) => actDetail(a),
      actions: [{ id: 'start', label: 'Start', icon: 'arrow', tone: 'primary', perm: () => student, when: (a) => { const s = mySub(a, sid); return (s && s.status === 'Returned for Resubmission' && a.status !== 'Draft') || (a.status === 'Published' && !s); }, run: (a, dv) => attempt(a, dv) },
        { id: 'pub', label: 'Publish', icon: 'check', tone: 'success', perm: 'approve', when: (a) => a.status === 'Draft', run: (a, dv) => { if (a.type !== 'Assignment' && !(a.questionIds || []).length) return UI.toast('Add at least one question before publishing.', 'err'); a.status = 'Published'; RV.audit('courses', 'Published', a.title); RV.save(); UI.toast('Published to enrolled students.'); dv.refresh(); } },
        { id: 'close', label: 'Close', icon: 'lock', perm: 'approve', when: (a) => a.status === 'Published', run: (a, dv) => { a.status = 'Closed'; RV.save(); UI.toast('Closed — no new submissions.', 'warn'); dv.refresh(); } },
        { id: 'reopen', label: 'Reopen', icon: 'undo', perm: 'approve', when: (a) => a.status === 'Closed', run: (a, dv) => { a.status = 'Published'; RV.save(); dv.refresh(); } }],
      canEditRow: (a) => a.status !== 'Closed' && isStaff(), beforeDelete: (a) => (RV.db.submissions.some((s) => s.activityId === a.id) ? 'Has submissions — close it instead of deleting.' : ''),
      form: { size: 'lg', defaults: () => ({ status: 'Draft', totalMarks: 100, passPct: 50, lateWindowDays: RV.db.settings.lateWindowDays, latePenaltyPct: RV.db.settings.latePenaltyPct, maxResubmits: 1, durationMin: 30, proctoring: type === 'Quiz' ? 'Off' : RV.db.settings.proctorDefault, shuffle: true, negMarking: 0, questionIds: [], subtype: ['Written'], due: RV.addDays(RV.today(), 14), gate: type === 'Quiz' }),
        fields: () => actFields(type), save: (v, rec) => { v.type = type; if (type !== 'Assignment') withGroups(v); if (rec) { Object.assign(rec, v); return rec; } const r = Object.assign({ id: RV.uid('A', 3), questionIds: [] }, v); RV.db.activities.push(r); return r; } } });
  }
  /* question list for the view modal: accordion, one collapsed row per question; expand to see options + correct answer */
  function questionCards(qs) {
    const correct = (q) => (Array.isArray(q.answer) ? q.answer : [q.answer]).map(String);
    const body = (q) => {
      if ((q.options || []).length) return `<ul class="q-opts">${q.options.map((o) => `<li class="${correct(q).includes(String(o)) ? 'ok' : ''}">${esc(o)}</li>`).join('')}</ul>`;
      const ans = correct(q).filter((x) => x && x !== 'undefined').join(', ');
      return `<p class="q-ans">${ans ? '<b>Answer:</b> ' + esc(ans) : 'Manually graded — no fixed answer.'}</p>`;
    };
    return `<div class="q-acc">${qs.map((q, i) => `<details class="q-item"><summary><span class="q-no">${i + 1}</span><span class="q-text">${esc(q.text)}</span><span class="pill">${esc(QLABEL[q.type] || q.type)}</span><span class="pill brass">${q.marks} mk</span><span class="q-chev">${ic('chevd', 16)}</span></summary><div class="q-body">${body(q)}</div></details>`).join('')}</div>`;
  }
  function actDetail(a) {
    const qs = (a.questionIds || []).map((id) => RV.get('questions', id)).filter(Boolean); const isS = RV.role() === 'student';
    const dm = UI.modal({ title: esc(a.title), subtitle: `${esc(a.type)} · ${esc(RV.name('courses', a.courseId))}`, size: 'md',
      body: `${UI.kv([['Module / topic', esc((a.module || 'General') + ' · ' + (a.topic || 'All topics'))], ['Document', a.attachName ? esc(a.attachName) : '—'], ['Due', RV.fmtDate(a.due)], ['Total marks / pass', `${a.totalMarks} / ${a.passPct}%`], ['Duration', a.durationMin ? a.durationMin + ' min' : '—'], ['Integrity tier', a.type !== 'Assignment' ? esc(a.proctoring || 'Off') : 'n/a'], ['Late rule', a.type === 'Assignment' ? `${a.lateWindowDays} day window · −${a.latePenaltyPct}% marks` : '—'], ['Status', UI.badge(a.status)]])}<div class="sec-t">Instructions</div><p>${esc(a.desc)}</p>
      ${a.type !== 'Assignment' ? `<div class="sec-t">Integrity tiers</div><ul class="tier-list"><li class="${a.proctoring === 'Off' ? 'on' : ''}"><b>Off</b> practice mode</li><li class="${a.proctoring === 'Standard' ? 'on' : ''}"><b>Standard</b> full-screen lock · tab-switch logging · copy/paste/right-click/shortcut block · single session</li><li class="${a.proctoring === 'Strict' ? 'on' : ''}"><b>Strict</b> + whole-screen share · webcam recording · ID photo check · face-count detection</li></ul>` : ''}
      ${!isS && qs.length ? `<div class="sec-t">Questions (${qs.length})</div>${questionCards(qs)}` : ''}` });
    wrapTabs(dm.body, a, 'Details');
  }

  /* ---------- question bank ---------- */
  function qbTab(panel, type) {
    groups();
    UI.dataView(panel, { mod: 'courses', entity: 'questions', noun: 'question', idPrefix: 'Q', idPad: 3, addLabel: 'Add question', exportName: 'question-bank', onDelete: (r) => { RV.db.questions.splice(RV.db.questions.indexOf(r), 1); syncQuestions(); }, afterSave: () => syncQuestions(), searchPlaceholder: 'Search question text…', toolbar: [{ label: 'Bulk upload', icon: 'upload', perm: ['courses', 'create'], run: (dv) => bulkQuestions(dv, type) }],
      rows: () => RV.db.questions.filter((q) => kindOk(q, type) && (RV.role() === 'admin' || RV.vis.courses().some((c) => c.code === q.category))), search: (q) => q.text + ' ' + q.category,
      filters: [{ key: 'cat', label: 'Category', all: 'All categories', options: () => RV.opt.list(RV.uniq(RV.db.courses.map((c) => c.code))), match: (q, v) => q.category === v }, { key: 'type', label: 'Type', all: 'All types', options: () => QTYPES.map((t) => ({ v: t[0], l: t[1] })), match: (q, v) => q.type === v }],
      columns: [{ key: 'category', label: 'Category', render: (q) => `<span class="pill brass">${esc(q.category)}</span>` }, { key: 'text', label: 'Question', render: (q) => `<b style="font-weight:500">${esc(q.text)}</b>`, text: (q) => q.text }, { key: 'type', label: 'Type', render: (q) => UI.badge(QLABEL[q.type], MANUAL.includes(q.type) ? 'amber' : 'blue'), text: (q) => QLABEL[q.type] }, { key: 'grp', label: 'Groups', render: (q) => ((q.groupIds || []).length ? (q.groupIds || []).map((id) => `<span class="pill">${esc((groups().find((g) => g.id === id) || {}).title || id)}</span>`).join(' ') : '—'), text: (q) => (q.groupIds || []).map((id) => (groups().find((g) => g.id === id) || {}).title || '').join('; ') }, { key: 'marks', label: 'Marks', cls: 'num' },
        ...(type ? [] : [{ key: 'kind', label: 'For', render: (q) => UI.badge(q.kind || 'Both', q.kind === 'Quiz' ? 'blue' : q.kind === 'Assessment' ? 'violet' : 'gray'), text: (q) => q.kind || 'Both' }]),
        { key: 'ans', label: 'Grading', render: (q) => (MANUAL.includes(q.type) ? 'Mentor graded' : 'Auto-graded'), text: (q) => (MANUAL.includes(q.type) ? 'Manual' : 'Auto') }],
      form: { size: 'md', defaults: () => ({ kind: type || 'Both', type: 'single', marks: 2, category: RV.vis.courses()[0] ? RV.vis.courses()[0].code : '' }),
        toForm: (v, rec) => { if (rec) { v.optionsText = (rec.options || []).join('\n'); v.answerText = Array.isArray(rec.answer) ? rec.answer.join('\n') : rec.answer; } },
        fields: (type ? [] : [{ key: 'kind', label: 'Used for', type: 'select', noBlank: true, options: KINDS.map((k) => ({ v: k, l: k === 'Both' ? 'Quiz & Assessment' : k })) }]).concat([{ key: 'category', label: 'Category (course)', type: 'select', required: true, options: () => RV.opt.list(RV.vis.courses().map((c) => c.code)) }, { key: 'groupIds', label: 'Question groups', type: 'multi', span: 2, options: () => groupOpts(type), hint: 'A question can belong to several groups. Quizzes and assessments pick whole groups.' }, { key: 'type', label: 'Question type', type: 'select', required: true, options: () => QTYPES.map((t) => ({ v: t[0], l: t[1] })), noBlank: true }, { key: 'text', label: 'Question text', type: 'textarea', required: true, span: 2 }, { key: 'optionsText', label: 'Options (one per line — choice types)', type: 'textarea', span: 2 }, { key: 'answerText', label: 'Correct answer(s) — one per line (auto-graded types)', type: 'textarea', span: 2, hint: 'Leave empty for short / descriptive / file-upload questions graded by the mentor.' }, { key: 'marks', label: 'Marks', type: 'number', min: 1, required: true }]),
        validate: (v) => { const bad = (v.groupIds || []).map((id) => groups().find((g) => g.id === id)).find((g) => g && !kindOk(g, type || v.kind)); if (bad) return 'Group “' + bad.title + '” is for ' + bad.kind + ' only.'; const o = v.optionsText.split('\n').filter(Boolean); if (['single', 'multiple'].includes(v.type) && o.length < 2) return 'Provide at least two options.'; if (!MANUAL.includes(v.type) && !v.answerText) return 'A correct answer is required for auto-graded questions.'; return ''; },
        save: (v, rec) => { const opts = v.type === 'truefalse' ? ['True', 'False'] : v.optionsText.split('\n').map((x) => x.trim()).filter(Boolean); const ans = v.type === 'multiple' ? v.answerText.split('\n').map((x) => x.trim()).filter(Boolean) : v.answerText.trim(); const o = { category: v.category, type: v.type, text: v.text, options: ['single', 'multiple', 'truefalse'].includes(v.type) ? opts : [], answer: MANUAL.includes(v.type) ? '' : ans, marks: v.marks, groupIds: v.groupIds || [], kind: rec && type ? rec.kind || type : type || v.kind || 'Both' }; if (rec) { Object.assign(rec, o); return rec; } const r = Object.assign({ id: RV.uid('Q', 3) }, o); RV.db.questions.push(r); return r; } } });
  }

  /* ---------- bulk upload of questions (CSV) ---------- */
  function bulkQuestions(dv, type) {
    const cols = ['course_code', 'question_type', 'question', 'options', 'correct_answer', 'marks', 'question_groups'].concat(type ? [] : ['used_for']);
    const cc = (RV.vis.courses()[0] || {}).code || 'COURSE';
    const sample = [cols, [cc, 'single', 'Compression rate for adult CPR?', '60/min|80/min|100-120/min|140/min', '100-120/min', '2', 'CPR basics'].concat(type ? [] : [type || 'Quiz']), [cc, 'multiple', 'Select the signs of cardiac arrest', 'No pulse|Unresponsive|Fever|Not breathing', 'No pulse|Unresponsive|Not breathing', '3', 'CPR basics; Emergency care'].concat(type ? [] : ['Both']), [cc, 'truefalse', 'Check for danger before approaching a casualty.', '', 'True', '1', 'CPR basics'].concat(type ? [] : ['Assessment']), [cc, 'fill', 'The adult compression depth is ___ cm.', '', '5-6', '1', ''].concat(type ? [] : ['Quiz']), [cc, 'descriptive', 'Explain the chain of survival.', '', '', '5', 'Emergency care'].concat(type ? [] : ['Assessment']), ['# question_type: ' + QTYPES.map((t) => t[0]).join(' | ') + ' · separate options and multiple answers with | · separate groups with ; (new groups are created) · leave correct_answer empty for short / descriptive / file']];
    let rows = [];
    UI.modal({ title: 'Bulk upload questions', subtitle: type ? 'Add many ' + type.toLowerCase() + ' questions from one CSV file' : 'Add many questions from one CSV file', size: 'lg', persistent: true,
      body: `<p class="muted mb">Columns: <code>${cols.join(', ')}</code>. Excel? Save as CSV first.</p><div class="row" style="margin-bottom:12px"><button class="btn ghost sm" id="bq-s">${ic('download', 14)} Download sample CSV</button><input type="file" id="bq-f" accept=".csv,text/csv"></div><div class="field"><label>…or paste CSV rows</label><textarea id="bq-t" rows="4" placeholder="${cols.join(',')}"></textarea></div><button class="btn ghost sm" id="bq-v" style="margin-top:10px">${ic('search', 14)} Validate</button><div id="bq-p" style="margin-top:14px"></div>`,
      footer: [{ label: 'Close', cls: 'ghost' }, { label: 'Import valid rows', cls: 'primary', icon: 'check', close: false, onClick: (api) => {
        const good = rows.filter((r) => !r.errs.length); if (!good.length) { UI.toast('Validate first — no valid rows to import.', 'err'); return false; }
        let made = 0; const maxQ = () => RV.db.questions.reduce((m, q) => Math.max(m, parseInt(String(q.id).replace(/\D/g, ''), 10) || 0), 0);
        good.forEach((r) => {
          const ids = r.groups.map((t) => { let g = groups().find((x) => x.title.toLowerCase() === t.toLowerCase() && kindOk(x, r.kind)); if (!g) { g = { id: nextGid(), title: t, course: r.course.code, kind: r.kind }; groups().push(g); } return g.id; });
          RV.db.questions.push({ id: 'Q' + String(maxQ() + 1).padStart(3, '0'), category: r.course.code, type: r.qt, text: r.text, options: r.opts, answer: r.ans, marks: r.marks, groupIds: ids, kind: r.kind }); made++;
        });
        syncQuestions(); RV.audit('courses', 'Bulk upload', made + ' questions'); RV.save(); api.close(); dv.refresh(); UI.toast(made + ' question(s) imported · ' + (rows.length - made) + ' skipped.'); return false; } }],
      onMount: (api) => {
        const run = () => {
          const data = RV.parseCSV(RV.$('#bq-t', api.el).value).filter((r) => (r[0] || '').trim() && !(r[0] || '').trim().startsWith('#')); const prev = RV.$('#bq-p', api.el);
          if (data.length < 2) { rows = []; prev.innerHTML = '<p class="muted">No data rows found. Include the header row.</p>'; return; }
          const h = data[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, '_')); const ix = (k) => h.indexOf(k); const miss = ['course_code', 'question_type', 'question', 'marks'].filter((k) => ix(k) < 0);
          if (miss.length) { rows = []; prev.innerHTML = '<div class="form-error on">Missing required columns: ' + miss.join(', ') + '.</div>'; return; }
          const mine = RV.vis.courses();
          rows = data.slice(1).map((r, n) => {
            const g = (k) => (ix(k) >= 0 ? (r[ix(k)] || '').trim() : ''); const errs = [];
            const course = mine.find((c) => c.code.toLowerCase() === g('course_code').toLowerCase() || c.name.toLowerCase() === g('course_code').toLowerCase()); if (!course) errs.push('course not found');
            const qt = (QTYPES.find((t) => t[0] === g('question_type').toLowerCase().replace(/[\s\/-]+/g, '') || t[1].toLowerCase() === g('question_type').toLowerCase()) || [])[0]; if (!qt) errs.push('unknown question_type');
            const text = g('question'); if (!text) errs.push('question required');
            const marks = Number(g('marks')); if (!(marks > 0)) errs.push('marks must be above 0');
            let kind = type; if (!kind) { const u = g('used_for').toLowerCase(); kind = u === 'quiz' ? 'Quiz' : u === 'assessment' ? 'Assessment' : !u || u === 'both' ? 'Both' : ''; if (!kind) errs.push('used_for must be Quiz, Assessment or Both'); }
            let opts = g('options').split('|').map((x) => x.trim()).filter(Boolean), ans = g('correct_answer'); const choice = ['single', 'multiple', 'truefalse'].includes(qt);
            if (qt === 'truefalse') { opts = ['True', 'False']; const t = ans.toLowerCase(); ans = t === 'true' ? 'True' : t === 'false' ? 'False' : ''; if (!ans) errs.push('correct_answer must be True or False'); }
            else if (qt && !MANUAL.includes(qt)) {
              if (choice && opts.length < 2) errs.push('at least two options');
              if (qt === 'multiple') { ans = ans.split('|').map((x) => x.trim()).filter(Boolean); if (!ans.length) errs.push('correct_answer required'); else if (ans.some((a) => !opts.includes(a))) errs.push('answer not in options'); }
              else if (!ans) errs.push('correct_answer required'); else if (choice && !opts.includes(ans)) errs.push('answer not in options');
            } else if (qt) { opts = []; ans = ''; }
            if (qt && qt !== 'single' && qt !== 'multiple' && qt !== 'truefalse') opts = [];
            const gr = g('question_groups').split(/[;]/).map((x) => x.trim()).filter(Boolean);
            const clash = gr.map((t) => groups().find((x) => x.title.toLowerCase() === t.toLowerCase())).find((x) => x && kind && !kindOk(x, kind)); if (clash) errs.push('group “' + clash.title + '” is for ' + clash.kind + ' only');
            return { line: n + 2, course, qt, text, marks, kind, opts, ans, groups: gr, errs };
          });
          const ok = rows.filter((x) => !x.errs.length);
          prev.innerHTML = `<div class="dv-banner">${ic('info', 16)} <b>${ok.length}</b> row(s) ready to import${rows.length - ok.length ? ` · <b>${rows.length - ok.length}</b> with problems (skipped)` : ''}</div><div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Question</th><th>Type</th><th>Groups</th><th>Result</th></tr></thead><tbody>${rows.map((x) => `<tr><td data-label="#">${x.line}</td><td data-label="Question" style="text-align:left">${esc(x.text)}</td><td data-label="Type">${esc(QLABEL[x.qt] || '—')}</td><td data-label="Groups">${esc(x.groups.join(', ') || '—')}</td><td data-label="Result">${x.errs.length ? UI.badge(x.errs.join(', '), 'red') : UI.badge('Valid', 'green')}</td></tr>`).join('')}</tbody></table></div>`;
        };
        RV.$('#bq-v', api.el).onclick = run; RV.$('#bq-s', api.el).onclick = () => RV.download('questions-sample.csv', RV.csv(sample));
        RV.$('#bq-f', api.el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { RV.$('#bq-t', api.el).value = rd.result; run(); }; rd.readAsText(f); };
      } });
  }

  /* ---------- attempt player ---------- */
  function grade(a, ans) {
    let auto = 0, max = 0; const manual = [];
    (a.questionIds || []).map((id) => RV.get('questions', id)).filter(Boolean).forEach((q) => {
      max += q.marks; const v = ans[q.id]; if (MANUAL.includes(q.type)) { manual.push(q.id); return; }
      let ok = false;
      if (q.type === 'multiple') ok = (v || []).length > 0 && (v || []).slice().sort().join('|') === q.answer.slice().sort().join('|');
      else ok = v != null && v !== '' && String(v).trim().toLowerCase() === String(q.answer).trim().toLowerCase();
      if (ok) auto += q.marks; else if (a.negMarking > 0 && v != null && v !== '' && ['single', 'truefalse'].includes(q.type)) auto -= q.marks * a.negMarking;
    });
    return { auto: Math.max(0, auto), max, manual };
  }
  const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  /* ---------- assignment page (student) ----------
     Instructions + submission form on the left; status timeline, details and attempt history on the right.
     Files are simulated in this POC: only the name and size are kept. */
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const asgStage = (sub) => (!sub || sub.status === 'Returned for Resubmission' ? 0 : sub.status === 'Result Published' ? 3 : sub.status === 'Void' ? -1 : 2);
  function asgTimeline(sub) {
    const stage = asgStage(sub); const steps = [sub && sub.status === 'Returned for Resubmission' ? 'Revise & resubmit' : 'Submit work', 'Mentor review', 'Result'];
    /* stage 0 = not submitted / returned, 2 = with the mentor, 3 = result published */
    const cls = (i) => (stage === 3 ? 'done' : stage === 2 ? (i === 0 ? 'done' : i === 1 ? 'on' : '') : i === 0 ? 'on' : '');
    return `<ol class="asg-tl">${steps.map((t, i) => `<li class="${cls(i)}"><i>${i + 1}</i><span>${t}</span></li>`).join('')}</ol>${sub && sub.status === 'Void' ? '<p class="asg-void">This attempt was voided.</p>' : ''}`;
  }
  function asgSide(a, s, history, attemptNo, late) {
    const daysLeft = Math.round((new Date(a.due) - new Date(RV.today())) / 864e5);
    const dueTxt = daysLeft > 0 ? daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' left' : daysLeft === 0 ? 'Due today' : Math.abs(daysLeft) + ' day' + (Math.abs(daysLeft) === 1 ? '' : 's') + ' overdue';
    const cur = history.find((x) => x.status !== 'Superseded');
    return `<div class="card"><div class="card-h"><h3>Status</h3></div>${asgTimeline(cur)}</div>
      <div class="card sp"><div class="card-h"><h3>Details</h3></div><ul class="asg-det">${[['Due', `${RV.fmtDate(a.due)} <small class="${daysLeft < 0 ? 'txt-bad' : 'muted'}">${dueTxt}</small>`], ['Marks', `${a.totalMarks} · pass ${a.passPct}%`], ['Attempt', attemptNo + ' of ' + ((+a.maxResubmits || 0) + 1)], ['Late policy', `${a.lateWindowDays} day(s) allowed, −${a.latePenaltyPct}% marks`]].map((r) => `<li><span>${r[0]}</span><b>${r[1]}</b></li>`).join('')}</ul>${late ? `<div class="late-note">${ic('alert', 15)} Past due — late submission: <b>−${a.latePenaltyPct}%</b> will be applied.</div>` : ''}</div>`;
  }
  /* a file chip: name, size, Preview (when the content was kept) and, in the form, a remove button */
  /* Adds a second tab, "Attempt history", to a student's popup for this task / exam. The popup's existing content becomes the first tab. */
  function wrapTabs(root, a, label) {
    const sid = (RV.me() || {}).studentId; if (RV.role() !== 'student' || !sid || !root || root.querySelector('.mt-bar')) return;
    const hist = RV.db.submissions.filter((x) => x.activityId === a.id && x.studentId === sid).sort((p, q) => q.attempt - p.attempt);
    const st = (x) => (x.status === 'Superseded' ? UI.badge('Replaced', 'gray') : x.status === 'Returned for Resubmission' ? UI.badge('Returned', 'amber') : UI.badge(x.status));
    const main = document.createElement('div'); main.className = 'mt-p'; while (root.firstChild) main.appendChild(root.firstChild);
    const hp = document.createElement('div'); hp.className = 'mt-p'; hp.hidden = true;
    hp.innerHTML = hist.length ? `<ul class="asg-hist mt-hist">${hist.map((x) => `<li><b>Attempt ${x.attempt}</b><span>${RV.fmtDT(x.at)}</span>${st(x)}${x.late ? ' <span class="badge amber"><i></i>Late</span>' : ''}${x.status === 'Result Published' ? `<em>${x.score}/${a.totalMarks}</em>` : ''}${x.remarks ? `<p class="asg-hist-fb">${esc(x.remarks)}${x.reviewedBy ? ' <small class="muted">— ' + esc(x.reviewedBy) + '</small>' : ''}</p>` : ''}<button type="button" class="btn ghost sm" data-hist="${esc(x.id)}">${ic('eye', 14)} View details</button></li>`).join('')}</ul>` : '<p class="muted">No attempts yet — your attempts will be listed here.</p>';
    const bar = document.createElement('div'); bar.className = 'tabs mt-bar'; bar.innerHTML = `<button type="button" class="tab on" data-mt="0">${label}</button><button type="button" class="tab" data-mt="1">Attempt history<span class="tab-count${hist.length ? ' on' : ''}">${hist.length || ''}</span></button>`;
    root.append(bar, main, hp);
    root.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-mt]'); if (tb && bar.contains(tb)) { bar.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === tb)); main.hidden = tb.dataset.mt !== '0'; hp.hidden = tb.dataset.mt !== '1'; return; }
      const hb = e.target.closest('[data-hist]'); if (!hb) return; const x = RV.db.submissions.find((y) => y.id === hb.dataset.hist); if (!x) return;
      if (a.type === 'Assignment') assignmentView(a, x); else if (x.status === 'Result Published') feedback(a, x); else UI.toast(x.status === 'Superseded' ? 'This attempt was replaced by a later one.' : 'Result not yet published — ' + x.status + '.');
    });
  }
  const fileChip = (f, i, removable) => `<span class="asg-chip">${ic('file', 14)} ${esc(f.name)}${f.size ? ' <small>' + fmtSize(f.size) + '</small>' : ''}${f.dataUrl ? `<button type="button" class="asg-pv" data-pv="${i}">Preview</button>` : ''}${removable ? `<button type="button" data-rmf="${i}" aria-label="Remove">×</button>` : ''}</span>`;
  /* open the preview for the chip clicked inside `root`; getFiles() returns the list the chip indexes point to */
  const bindPreview = (root, getFiles) => root.addEventListener('click', (e) => { const b = e.target.closest('[data-pv]'); if (b) previewFile(getFiles()[+b.dataset.pv]); });
  /* image → picture, PDF → embedded viewer, text → text, anything else → download only */
  async function previewFile(f) {
    if (!f || !f.dataUrl) return UI.toast('No preview available for this file.', 'warn');
    const kind = /^data:image\//.test(f.dataUrl) ? 'img' : /^data:application\/pdf/.test(f.dataUrl) ? 'pdf' : /^data:text\//.test(f.dataUrl) || /\.(txt|md|csv|json)$/i.test(f.name) ? 'txt' : 'none';
    let inner = '';
    if (kind === 'img') inner = `<div class="asg-pv-img"><img src="${f.dataUrl}" alt="${esc(f.name)}"></div>`;
    else if (kind === 'pdf') { const url = URL.createObjectURL(await (await fetch(f.dataUrl)).blob()); inner = `<iframe class="asg-pv-frame" src="${url}" title="${esc(f.name)}"></iframe>`; }
    else if (kind === 'txt') { const txt = await (await fetch(f.dataUrl)).text(); inner = `<pre class="asg-pv-txt">${esc(txt.slice(0, 20000))}${txt.length > 20000 ? '\n… (first 20,000 characters)' : ''}</pre>`; }
    else inner = `<div class="asg-pv-none">${ic('file', 40)}<p>This file type can't be previewed in the browser.</p><p class="muted">Download it to open it.</p></div>`;
    UI.modal({ title: esc(f.name), subtitle: f.size ? fmtSize(f.size) : '', size: 'lg', body: inner, footer: [{ label: 'Close', cls: 'ghost' }, { label: 'Download', cls: 'primary', icon: 'download', close: false, onClick: () => { const a = document.createElement('a'); a.href = f.dataUrl; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); return false; } }] });
  }
  const asgContent = (a, sub) => { const an = sub.answers || {}; const files = an.files || (an.file ? [{ name: an.file }] : []);
    return `${an.text ? `<div class="asg-box">${esc(an.text).replace(/\n/g, '<br>')}</div>` : '<p class="muted">No written response.</p>'}
      ${files.length ? `<div class="asg-chips">${files.map((f, i) => fileChip(f, i, false)).join('')}</div>` : ''}
      ${(an.links || []).length ? `<div class="asg-chips">${an.links.map((l) => `<a class="asg-chip" href="${esc(l)}" target="_blank" rel="noopener">${ic('link', 14)} ${esc(l)}</a>`).join('')}</div>` : ''}
      ${an.note ? `<p class="muted" style="margin-top:8px"><b>Note to mentor:</b> ${esc(an.note)}</p>` : ''}`; };

  /* published result: score, pass / below pass mark, late deduction, mentor feedback */
  function asgResult(a, sub) {
    if (sub.status !== 'Result Published') return '';
    const pct = sub.pct != null ? sub.pct : Math.round((sub.score / a.totalMarks) * 100); const pass = pct >= a.passPct;
    return `<div class="asg-res ${pass ? 'pass' : 'fail'}"><div class="asg-res-score"><b>${sub.score}<small> / ${a.totalMarks}</small></b><span>${pct}%</span></div>
      <div class="asg-res-body"><div class="asg-res-h">${UI.badge(pass ? 'Passed' : 'Below pass mark', pass ? 'green' : 'red')}<small class="muted">Result published${sub.publishedOn ? ' on ' + RV.fmtDT(sub.publishedOn) : ''}${sub.reviewedBy ? ' by ' + esc(sub.reviewedBy) : ''} · pass mark ${a.passPct}%</small></div>
        ${sub.manualMarks != null && sub.late ? `<small class="muted">Marks awarded ${sub.manualMarks} / ${a.totalMarks}, then −${a.latePenaltyPct}% for late submission.</small>` : ''}
        ${sub.remarks ? `<div class="asg-res-fb"><b>Mentor feedback</b><p>${esc(sub.remarks)}</p></div>` : '<small class="muted">No written feedback.</small>'}</div></div>`;
  }
  /* read-only view of a submitted assignment: what was sent, where it stands, mentor feedback */
  function assignmentView(a, forSub) {
    const s = RV.myStudent(); if (!s) return;
    const history = RV.db.submissions.filter((x) => x.activityId === a.id && x.studentId === s.id).sort((p, q) => q.attempt - p.attempt); const sub = forSub || history.find((x) => x.status !== 'Superseded'); if (!sub) return UI.toast('Nothing submitted yet.', 'warn');
    const mv = UI.modal({ title: esc(a.title), subtitle: `Assignment · ${esc(RV.name('courses', a.courseId))} · attempt ${sub.attempt} · submitted ${RV.fmtDT(sub.at)}`, size: 'xl',
      body: `${asgResult(a, sub)}<div class="asg"><div class="asg-main"><div class="card"><div class="card-h"><h3>Your submission</h3>${UI.badge(sub.status === 'Superseded' ? 'Replaced by a later attempt' : sub.status, sub.status === 'Superseded' ? 'gray' : undefined)}</div>${asgContent(a, sub)}${sub.late ? `<div class="late-note">${ic('alert', 15)} Submitted late — ${a.latePenaltyPct}% deduction applies.</div>` : ''}</div>
        ${sub.remarks && sub.status !== 'Result Published' ? `<div class="card sp"><div class="card-h"><h3>Mentor feedback</h3></div><p>${esc(sub.remarks)}</p>${sub.reviewedBy ? `<small class="muted">— ${esc(sub.reviewedBy)}</small>` : ''}</div>` : ''}</div>
        <aside class="asg-side">${asgSide(a, s, history, sub.attempt, false)}</aside></div>`, footer: [{ label: 'Close', cls: 'ghost' }] });
    bindPreview(mv.el, () => (sub.answers || {}).files || []); wrapTabs(mv.body, a, 'Submission');
  }

  const assignmentViewOf = (a, s, sub) => assignmentView(a, sub);
  /* the submission page: write / attach / link, save a draft, submit */
  function assignmentPage(a, s, prev, dv, late) {
    const dkey = a.id + ':' + s.id; RV.db.drafts = RV.db.drafts || {}; const d = RV.db.drafts[dkey] || {};
    const pa = (prev && prev.status === 'Returned for Resubmission' && !d.savedAt && prev.answers) || {};   /* a returned attempt starts from the previous answer */
    const st = { text: d.text || pa.text || '', files: (d.files || pa.files || []).slice(), links: (d.links || pa.links || []).slice(), note: d.note || pa.note || '' };
    const history = RV.db.submissions.filter((x) => x.activityId === a.id && x.studentId === s.id).sort((p, q) => q.attempt - p.attempt); const attemptNo = prev ? prev.attempt + 1 : 1;
    const returned = prev && prev.status === 'Returned for Resubmission';
    const m = UI.modal({ title: esc(a.title), subtitle: `Assignment${subtypeText(a) ? ' · ' + esc(subtypeText(a)) : ''} · ${esc(RV.name('courses', a.courseId))} · attempt ${attemptNo}`, size: 'xl', persistent: true,
      body: `<div class="asg"><div class="asg-main">
        <div class="card"><div class="card-h"><h3>Instructions</h3></div><p>${esc(a.desc || 'Complete as per the instructions shared in class.')}</p>${a.attachName ? `<div class="asg-chips"><span class="asg-chip">${ic('file', 14)} ${esc(a.attachName)} <small>assignment document</small></span></div>` : ''}</div>
        ${returned ? `<div class="card asg-ret"><div class="card-h"><h3>${ic('undo', 16)} Returned for resubmission</h3>${UI.badge('Attempt ' + prev.attempt, 'amber')}</div><p class="asg-ret-fb">${esc(prev.remarks || 'Please revise and resubmit.')}</p><small class="muted">${prev.reviewedBy ? 'Returned by ' + esc(prev.reviewedBy) : 'Returned by your mentor'}${prev.returnedAt ? ' on ' + RV.fmtDT(prev.returnedAt) : ''}. Your previous answer is loaded below — update it, then resubmit.</small><div style="margin-top:10px"><button type="button" class="btn ghost sm" data-prevsub>${ic('eye', 14)} View previous submission</button></div></div>` : ''}
        <div class="card sp"><div class="card-h"><h3>Your submission</h3><small id="as-draft" class="muted">${d.savedAt ? 'Draft saved ' + RV.fmtDT(d.savedAt) : ''}</small></div>
          <div class="field"><label>Response <small class="muted">(write your answer or notes)</small></label><textarea id="as-text" rows="8" maxlength="5000" placeholder="Write your response here…">${esc(st.text)}</textarea><small class="muted" id="as-count"></small></div>
          <div class="field"><label>Attach files <small class="muted">(simulated upload — name and size are recorded)</small></label><input type="file" id="as-file" multiple><div class="asg-chips" id="as-files"></div></div>
          <div class="field"><label>Links <small class="muted">(Drive, GitHub, video…)</small></label><div class="asg-addlink"><input type="url" id="as-link" placeholder="https://…"><button type="button" class="btn ghost sm" data-addlink>${ic('plus', 14)} Add</button></div><div class="asg-chips" id="as-links"></div></div>
          <div class="field"><label>Note to mentor <small class="muted">(optional)</small></label><input type="text" id="as-note" maxlength="200" value="${esc(st.note)}"></div>
          <label class="check"><input type="checkbox" id="as-ok"><span>I confirm this is my own work.</span></label><div class="form-error" id="as-err"></div></div>
      </div><aside class="asg-side">${asgSide(a, s, history, attemptNo, late)}</aside></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save draft & exit', cls: 'ghost', close: false, onClick: () => { saveDraft(); return false; } }, { label: late ? 'Submit (late)' : returned ? 'Resubmit' : 'Submit assignment', cls: 'primary', icon: 'send', close: false, onClick: () => { submit(); return false; } }] });
    const q = (sel) => RV.$(sel, m.body);
    const drawLists = () => {
      q('#as-files').innerHTML = st.files.map((f, i) => fileChip(f, i, true)).join('');
      q('#as-links').innerHTML = st.links.map((l, i) => `<span class="asg-chip">${ic('link', 14)} ${esc(l)}<button type="button" data-rml="${i}" aria-label="Remove">×</button></span>`).join('');
      q('#as-count').textContent = q('#as-text').value.length + ' / 5000';
    };
    const read = () => { st.text = q('#as-text').value; st.note = q('#as-note').value; };
    const err = (msg) => { const e = q('#as-err'); e.textContent = msg; e.classList.add('on'); UI.toast(msg, 'err'); };
    function saveDraft() { read(); RV.db.drafts[dkey] = { text: st.text, files: st.files, links: st.links, note: st.note, savedAt: RV.stamp() }; RV.audit('courses', 'Draft saved', `${s.name} (${s.id}) · ${a.title}`); RV.save(); m.close(); UI.toast('Draft saved — open the assignment again to continue.'); }
    function submit() {
      read(); if (!st.text.trim() && !st.files.length && !st.links.length) return err('Add a written response, a file or a link before submitting.');
      if (!q('#as-ok').checked) return err('Please confirm this is your own work.');
      if (prev) prev.status = 'Superseded';
      const sub = { id: RV.uid('SUB', 3), activityId: a.id, studentId: s.id, at: RV.stamp(), attempt: attemptNo, autoRaw: 0, maxRaw: 0, manualPending: ['text'], manual: {}, flags: [], remarks: '', late: !!late, autoSubmitted: false, score: null, pct: null, status: 'Pending Mentor Review',
        answers: { text: st.text.trim(), files: st.files, file: (st.files[0] || {}).name || '', links: st.links, note: st.note.trim() } };
      RV.db.submissions.push(sub); delete RV.db.drafts[dkey];
      RV.notify('task_submitted', { roles: ['mentor', 'admin'], batchId: s.batchId, title: 'Assignment submitted', text: `${s.name} submitted ${a.title}${late ? ' (late)' : ''}`, link: '#/submissions' });
      RV.feed('enrollment', `${s.name} submitted ${a.title}`, { roles: ['admin', 'mentor', 'student', 'institute'], studentId: s.id, batchId: s.batchId, instituteId: s.instituteId });
      RV.audit('courses', 'Assignment submitted', `${s.name} (${s.id}) · ${a.title} · attempt ${attemptNo}${late ? ' · late' : ''} · ${st.files.length} file(s), ${st.links.length} link(s)`); RV.save();
      m.close(); UI.toast('Assignment submitted — your mentor will review it.'); if (dv && dv.refresh) dv.refresh();
    }
    m.body.addEventListener('input', (e) => { if (e.target.id === 'as-text') q('#as-count').textContent = e.target.value.length + ' / 5000'; });
    /* the file's content is kept (so it can be previewed) when it is 1 MB or less; bigger files keep only the name and size */
    m.body.addEventListener('change', (e) => { if (e.target.id === 'as-file') { [...e.target.files].forEach((f) => { if (f.size > 10485760) return UI.toast(f.name + ' is over 10 MB.', 'err'); const item = { name: f.name, size: f.size }; st.files.push(item); if (f.size > 1048576) { UI.toast(f.name + ' is over 1 MB — it will be sent without a preview.', 'warn'); drawLists(); return; } const rd = new FileReader(); rd.onload = () => { item.dataUrl = rd.result; drawLists(); }; rd.readAsDataURL(f); }); e.target.value = ''; drawLists(); } });
    bindPreview(m.body, () => st.files); wrapTabs(m.body, a, 'Submission');
    m.body.addEventListener('click', (e) => {
      const rf = e.target.closest('[data-rmf]'); if (rf) { st.files.splice(+rf.dataset.rmf, 1); drawLists(); return; }
      const rl = e.target.closest('[data-rml]'); if (rl) { st.links.splice(+rl.dataset.rml, 1); drawLists(); return; }
      if (e.target.closest('[data-prevsub]')) { assignmentViewOf(a, s, prev); return; }
      if (e.target.closest('[data-addlink]')) { const i = q('#as-link'); const v = i.value.trim(); if (!/^https?:\/\/\S+\.\S+/i.test(v)) return UI.toast('Enter a full link starting with http:// or https://', 'err'); st.links.push(v); i.value = ''; drawLists(); }
    });
    drawLists(); if (d.savedAt) UI.toast('Draft restored.');
  }

  function attempt(a, dv) {
    const s = RV.myStudent(); if (!s) return;
    const prev = mySub(a, s.id);
    /* A mentor-returned attempt is a fresh chance: the deadline and the resubmit limit no longer block it, and no late penalty applies. */
    const returned = !!prev && prev.status === 'Returned for Resubmission';
    const late = !returned && RV.today() > a.due;
    if (late && a.type !== 'Assignment') return UI.toast('This ' + a.type.toLowerCase() + ' closed on ' + RV.fmtDate(a.due) + '.', 'err');
    if (late && a.type === 'Assignment' && RV.today() > RV.addDays(a.due, a.lateWindowDays)) return UI.toast('The late-submission window for this assignment has closed.', 'err');
    if (prev && !returned && prev.attempt > a.maxResubmits) return UI.toast('No resubmissions left.', 'err');
    if (a.type === 'Assignment') return assignmentPage(a, s, prev, dv, late);
    const tier = a.type !== 'Assignment' ? a.proctoring || 'Off' : 'Off';
    if (tier === 'Off') return player(a, s, prev, dv, late, tier);
    UI.modal({ title: 'Pre-flight check — ' + esc(a.title), subtitle: `${tier} integrity tier`, size: 'md', persistent: true,
      body: `<div class="preflight"><div class="pf-row"><label class="check"><input type="checkbox" class="pf"><span>I understand the exam runs in a locked full-screen session; tab switches, copy/paste and shortcuts are logged and blocked.</span></label></div>
        ${tier === 'Strict' ? `<div class="pf-row"><label class="check"><input type="checkbox" class="pf"><span>${ic('monitor', 15)} Whole-screen sharing started <em class="muted">(simulated in POC)</em></span></label></div><div class="pf-row"><label class="check"><input type="checkbox" class="pf"><span>${ic('camera', 15)} Webcam recording active <em class="muted">(simulated)</em></span></label></div>
        <div class="pf-id">${s.photo ? `<img src="${s.photo}" alt="">` : UI.avatar(s.name, 64)}<div><b>Startup ID photo check</b><small>Your profile photo is matched against the live webcam frame. Face-count detection runs throughout.</small></div></div><div class="pf-row"><label class="check"><input type="checkbox" class="pf"><span>${ic('check', 15)} Face matches profile photo <em class="muted">(simulated)</em></span></label></div>` : ''}
        <p class="muted" style="font-size:12.5px;margin-top:10px">Violations allowed before auto-submission: <b>${RV.db.settings.maxViolations}</b>. Every flag is reviewed by your mentor before a result is published.</p></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Begin exam', cls: 'primary', icon: 'arrow', close: false, onClick: (api) => { if (RV.$$('.pf', api.el).some((c) => !c.checked)) { UI.toast('Complete every pre-flight check first.', 'err'); return false; } api.close(); player(a, s, prev, dv, late, tier); return false; } }] });
  }
  function player(a, s, prev, dv, late, tier) {
    const qs = (a.questionIds || []).map((id) => RV.get('questions', id)).filter(Boolean); const su = a.setup || {}; const picked = su.count > 0 && su.count < qs.length ? shuffle(qs).slice(0, su.count) : qs; const list = a.shuffle || su.random ? shuffle(picked) : picked; const flags = []; let secs = (su.perQ > 0 ? Math.round(su.perQ * list.length * 60) : (a.durationMin || 0) * 60); let timer, submitted = false;
    const maxV = RV.db.settings.maxViolations; const guard = tier !== 'Off';
    /* Drafts: answers typed so far are kept per student + activity. Proctored exams must be finished in one sitting, so they have no draft. */
    const dkey = a.id + ':' + s.id; RV.db.drafts = RV.db.drafts || {}; const draft = guard ? null : RV.db.drafts[dkey];
    if (draft && draft.secs > 0) secs = draft.secs;
    const qHtml = list.map((q, i) => {
      const opts = a.shuffle ? shuffle(q.options) : q.options; let inp = '';
      if (q.type === 'single' || q.type === 'truefalse') inp = opts.map((o) => `<label class="opt"><input type="radio" name="q_${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('');
      else if (q.type === 'multiple') inp = opts.map((o) => `<label class="opt"><input type="checkbox" name="q_${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('');
      else if (q.type === 'fill') inp = `<input class="ans" type="text" name="q_${q.id}" placeholder="Your answer">`;
      else if (q.type === 'file') inp = `<input type="file" name="q_${q.id}">`;
      else inp = `<textarea class="ans" name="q_${q.id}" rows="${q.type === 'descriptive' ? 6 : 3}" placeholder="Type your answer…"></textarea>`;
      return `<div class="q-card"><div class="q-h"><span>Q${i + 1}</span><em>${QLABEL[q.type]} · ${q.marks} mk</em></div><p>${esc(q.text)}</p><div class="q-in">${inp}</div></div>`;
    }).join('');
    const assignBody = `<div class="q-card"><div class="q-h"><span>${esc(a.subtype)}</span><em>${a.totalMarks} marks</em></div><p>${esc(a.desc)}</p>${a.attachName ? `<p class="muted">${ic('file', 14)} Document: <b>${esc(a.attachName)}</b></p>` : ''}${late ? `<div class="late-note">${ic('alert', 15)} Past due — late submission: <b>−${a.latePenaltyPct}%</b> marks will be applied.</div>` : ''}<div class="q-in"><textarea class="ans" name="a_text" rows="6" placeholder="Write your response / notes…"></textarea><div style="margin-top:10px"><label class="muted" style="font-size:12px">Attach file (simulated upload)</label><br><input type="file" name="a_file"></div></div></div>`;
    const m = UI.modal({ title: esc(a.title), subtitle: `${esc(a.type)} · ${a.totalMarks} marks · pass ${a.passPct}%${prev ? ' · attempt ' + (prev.attempt + 1) : ''}`, size: 'xl', persistent: true,
      body: `<div class="player"><div class="p-main">${a.type === 'Assignment' ? assignBody : qHtml}</div><aside class="p-side"><div class="p-timer ${secs ? '' : 'hide'}"><small>Time left</small><b id="p-t">--:--</b></div><div class="p-tier">${UI.badge(tier === 'Off' ? 'No proctoring' : tier + ' integrity', tier === 'Strict' ? 'violet' : tier === 'Standard' ? 'blue' : 'gray')}</div>
        ${guard ? `<div class="p-viol"><small>Integrity flags</small><b id="p-vc">0 / ${maxV}</b><ul id="p-vl"></ul></div><div class="p-sim"><small>Demo: simulate a violation</small><button class="btn ghost sm" data-sim="Tab switch|Left the exam tab">${ic('monitor', 13)} Tab switch</button>${tier === 'Strict' ? `<button class="btn ghost sm" data-sim="Face not detected|No face in webcam frame">${ic('camera', 13)} No face</button><button class="btn ghost sm" data-sim="Multiple faces|2 faces detected in frame">${ic('users', 13)} 2 faces</button>` : ''}</div>` : '<p class="muted" style="font-size:12.5px">Practice / take-home mode — no proctoring.</p>'}</aside></div>`,
      footer: (guard ? [] : [{ label: 'Save draft & exit', cls: 'ghost', close: false, onClick: () => { saveDraft(); return false; } }]).concat([ { label: late && a.type === 'Assignment' ? 'Submit (late)' : 'Submit', cls: 'primary', icon: 'send', close: false, onClick: () => { finish(false); return false; } }]),
      onClose: () => teardown() });
    /* read every answer on screen: { text, file } for an assignment, { questionId: answer } otherwise */
    const collect = () => {
      const body = m.body; const ans = {};
      if (a.type === 'Assignment') { ans.text = (RV.$('[name=a_text]', body) || {}).value || ''; const f = RV.$('[name=a_file]', body); ans.file = f && f.files[0] ? f.files[0].name : ''; return ans; }
      list.forEach((q) => { const els = RV.$$(`[name="q_${q.id}"]`, body); if (q.type === 'multiple') ans[q.id] = els.filter((e) => e.checked).map((e) => e.value); else if (q.type === 'single' || q.type === 'truefalse') { const c = els.find((e) => e.checked); ans[q.id] = c ? c.value : ''; } else if (q.type === 'file') ans[q.id] = els[0] && els[0].files[0] ? els[0].files[0].name : ''; else ans[q.id] = els[0] ? els[0].value : ''; });
      return ans;
    };
    function saveDraft() {
      const ans = collect(); RV.db.drafts[dkey] = { answers: ans, secs, savedAt: RV.stamp() };
      RV.audit('courses', 'Draft saved', `${s.name} (${s.id}) · ${a.title}`); RV.save(); teardown(); submitted = true; m.close(); UI.toast('Draft saved — open the activity again to continue.');
    }
    if (draft) {
      list.forEach((q) => { const v = draft.answers[q.id]; if (v == null || v === '') return; RV.$$(`[name="q_${q.id}"]`, m.body).forEach((e) => { if (e.type === 'radio') e.checked = e.value === v; else if (e.type === 'checkbox') e.checked = (v || []).includes(e.value); else if (e.type !== 'file') e.value = v; }); });
      const at = RV.$('[name=a_text]', m.body); if (at && draft.answers.text) at.value = draft.answers.text;
      UI.toast('Draft restored from ' + RV.fmtDT(draft.savedAt) + '.');
    }
    const flag = (type, detail) => {
      if (submitted) return; flags.push({ at: RV.stamp(), type, detail }); const vl = RV.$('#p-vl', m.el); if (vl) { vl.innerHTML += `<li>${esc(type)}<small>${new Date().toLocaleTimeString()}</small></li>`; RV.$('#p-vc', m.el).textContent = `${flags.length} / ${maxV}`; RV.$('.p-viol', m.el).classList.add('hot'); }
      UI.toast(`Integrity flag: ${type}. ${Math.max(0, maxV - flags.length)} left before auto-submit.`, 'warn'); if (flags.length >= maxV) { UI.toast('Violation limit reached — auto-submitting.', 'err'); finish(true); }
    };
    const onVis = () => { if (document.hidden) flag('Tab switch', 'Page hidden / tab changed'); };
    const block = (e) => { if (e.type === 'keydown' && !(e.ctrlKey || e.metaKey || e.key === 'F12' || e.key === 'PrintScreen')) return; e.preventDefault(); flag('Shortcut blocked', e.type === 'keydown' ? 'Key combo ' + (e.ctrlKey ? 'Ctrl+' : '') + e.key : e.type + ' blocked'); };
    const evs = ['copy', 'cut', 'paste', 'contextmenu', 'keydown'];
    wrapTabs(m.body, a, a.type === 'Quiz' ? 'Quiz' : 'Assessment');   /* second tab: this student's earlier attempts */
    if (guard) { document.addEventListener('visibilitychange', onVis); evs.forEach((x) => m.el.addEventListener(x, block, true)); }
    m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-sim]'); if (b) { const [t, d] = b.dataset.sim.split('|'); flag(t, d); } });
    function teardown() { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); }
    const tick = () => { const t = RV.$('#p-t', m.el); if (!t) return; t.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0'); t.parentElement.classList.toggle('low', secs < 60); if (secs-- <= 0) { UI.toast('Time is up — auto-submitting.', 'warn'); finish(true); } };
    if (secs) { tick(); timer = setInterval(tick, 1000); }
    function finish(auto) {
      if (submitted) return; submitted = true; teardown(); const ans = collect();
      if (a.type === 'Assignment') { if (!ans.text && !ans.file) { submitted = false; if (secs) timer = setInterval(tick, 1000); return UI.toast('Add a response or attach a file before submitting.', 'err'); } }
      const g = a.type === 'Assignment' ? { auto: 0, max: 0, manual: ['text'] } : grade(a, ans);
      if (prev) prev.status = 'Superseded';
      const sub = { id: RV.uid('SUB', 3), activityId: a.id, studentId: s.id, at: RV.stamp(), attempt: prev ? prev.attempt + 1 : 1, autoRaw: g.auto, maxRaw: g.max, manualPending: g.manual, manual: {}, flags, answers: ans, remarks: '', late: late && a.type === 'Assignment', autoSubmitted: !!auto && flags.length >= maxV, score: null, pct: null };
      if (flags.length) sub.status = 'Flagged – Mentor Review'; else if (g.manual.length) sub.status = 'Pending Mentor Review';
      else { publish(a, sub); }
      if (!sub.status) sub.status = 'Result Published';
      RV.db.submissions.push(sub); delete RV.db.drafts[dkey];
      if (flags.length) RV.notify('exam_flag', { roles: ['mentor', 'admin'], batchId: s.batchId, title: 'Exam integrity flags raised', text: `${s.name}: ${flags.length} flag(s) on ${a.title}`, link: '#/courses' });
      RV.feed('enrollment', `${s.name} submitted ${a.title}${flags.length ? ' (' + flags.length + ' integrity flag' + (flags.length > 1 ? 's' : '') + ')' : ''}`, { roles: ['admin', 'mentor', 'student', 'institute'], studentId: s.id, batchId: s.batchId, instituteId: s.instituteId });
      RV.audit('courses', 'Submission', `${s.id} → ${a.title} (${sub.status})`); RV.save(); m.close(); dv && dv.refresh();
      if (sub.status === 'Result Published') feedback(a, sub); else UI.modal({ title: 'Submitted', size: 'sm', body: `<div class="confirm-body">${ic('check', 26)}<div><p><b>${esc(a.title)}</b> was submitted.</p><p class="muted" style="margin-top:6px">${flags.length ? 'Integrity flags were raised — your mentor will review the proctoring timeline before the result is published.' : 'Auto-check complete. A mentor will grade the descriptive parts and publish your result.'}</p></div></div>`, footer: [{ label: 'OK', cls: 'primary' }] });
    }
  }
  function publish(a, sub) {
    const raw = (sub.autoRaw || 0) + Object.values(sub.manual || {}).reduce((x, y) => x + (+y || 0), 0);
    let pct = sub.maxRaw ? Math.round((raw / sub.maxRaw) * 100) : sub.pct == null ? 0 : sub.pct;
    if (sub.late) pct = Math.max(0, pct - a.latePenaltyPct);
    sub.pct = pct; sub.score = Math.round((pct / 100) * a.totalMarks); sub.status = 'Result Published'; sub.publishedOn = RV.stamp();
    const enr = RV.db.enrollments.find((e) => e.studentId === sub.studentId && e.courseId === a.courseId);
    if (enr) {
      const pubs = RV.db.submissions.filter((x) => x.studentId === sub.studentId && x.status === 'Result Published' && RV.get('activities', x.activityId) && RV.get('activities', x.activityId).courseId === a.courseId && x !== sub).map((x) => x.pct != null ? x.pct : Math.round((x.score / RV.get('activities', x.activityId).totalMarks) * 100)).concat([pct]);
      enr.score = RV.avgOf(pubs);
      if (pct >= a.passPct && a.gate && enr.state !== 'Completed') { RV.setProgress(enr, enr.progress + 15); sub.progressUpdated = true; }
    }
    RV.notify('task_due', { roles: ['student'], studentId: sub.studentId, title: 'Result published', text: `${a.title}: ${sub.score}/${a.totalMarks} (${pct >= a.passPct ? 'passed' : 'below pass mark'})`, link: '#/courses' });
  }
  function feedback(a, sub) {
    const qs = (a.questionIds || []).map((id) => RV.get('questions', id)).filter(Boolean);
    const fm = UI.modal({ title: 'Result — ' + esc(a.title), size: 'md', body: `<div class="result-hero ${sub.pct >= a.passPct ? 'pass' : 'fail'}"><div class="rh-score">${sub.score}<small>/ ${a.totalMarks}</small></div><div><b>${sub.pct >= a.passPct ? 'Passed' : 'Below pass mark'}</b><span>${sub.pct}% · pass at ${a.passPct}%${sub.late ? ' · late penalty applied' : ''}${sub.progressUpdated ? ' · next module unlocked, progress updated' : ''}</span></div></div>
      ${qs.length && sub.answers ? `<div class="sec-t">Answer feedback</div>${qs.map((q) => { const v = sub.answers[q.id]; const mine = Array.isArray(v) ? v.join(', ') : v; const corr = Array.isArray(q.answer) ? q.answer.join(', ') : q.answer; const man = MANUAL.includes(q.type); const ok = !man && String(mine).toLowerCase() === String(corr).toLowerCase(); return `<div class="fb ${man ? '' : ok ? 'ok' : 'bad'}"><p>${esc(q.text)}</p><small>Your answer: <b>${esc(mine || '—')}</b>${man ? ' · graded by mentor' : ok ? '' : ` · Correct: <b>${esc(corr)}</b>`}</small></div>`; }).join('')}` : ''}${sub.remarks ? `<div class="sec-t">Mentor remarks</div><p>${esc(sub.remarks)}</p>` : ''}` });
    wrapTabs(fm.body, a, 'Result');
  }

  /* ---------- evaluation / proctoring review ---------- */
  /* the red number on the 'Evaluation & proctoring' tab is drawn once, so redraw it after a decision */
  function refreshEvalCount() {
    const el = document.querySelector('[data-tc="eval"]'); if (!el) return;
    const n = RV.vis.submissions().filter((x) => /Review/.test(x.status)).length; el.textContent = n || ''; el.classList.toggle('on', !!n);
  }
  function review(sub, dv) {
    const a = RV.get('activities', sub.activityId); const s = RV.get('students', sub.studentId); const qs = (a.questionIds || []).map((id) => RV.get('questions', id)).filter(Boolean);
    const manualQs = qs.filter((q) => MANUAL.includes(q.type)); const canAct = RV.can('courses', 'approve') && /Review/.test(sub.status); const canReopen = RV.can('courses', 'approve') && sub.status === 'Void'; const isAsg = a.type === 'Assignment'; const hasAns = sub.answers && Object.keys(sub.answers).length && qs.length;
    const m = UI.modal({ title: `Review — ${esc(s.name)}`, subtitle: `${esc(a.title)} · attempt ${sub.attempt} · ${RV.fmtDT(sub.at)}`, size: 'xl', persistent: true,
      body: `${UI.flow(STEPS, STAGE[sub.status] != null ? STAGE[sub.status] : 4, 'Unified evaluation pipeline')}
      <div class="grid g-main"><div>
        ${sub.flags.length ? `<div class="card flagcard"><div class="card-h"><h3>${ic('flag', 18)} Proctoring timeline <span class="badge red"><i></i>${sub.flags.length} flag(s)</span></h3></div><small class="muted">Mandatory human review — flags never auto-fail a student.</small><ul class="timeline" style="margin-top:12px">${sub.flags.map((f) => `<li class="bad"><b>${esc(f.type)}</b><span>${esc(f.detail)}</span><small>${RV.fmtDT(f.at)}</small></li>`).join('')}</ul>${sub.autoSubmitted ? `<div class="late-note">${ic('alert', 15)} Session was auto-submitted after reaching the violation limit.</div>` : ''}</div>` : isAsg ? '' : `<div class="card"><p class="muted">${ic('check', 16)} No integrity flags raised in this attempt.</p></div>`}
        ${hasAns ? `<div class="card sp"><div class="card-h"><h3>Answers</h3><small>Auto: ${(sub.autoRaw || 0).toFixed(1)} / ${sub.maxRaw || 0}</small></div>${qs.map((q) => { const v = sub.answers[q.id]; const mine = Array.isArray(v) ? v.join(', ') : v; const corr = Array.isArray(q.answer) ? q.answer.join(', ') : q.answer; const man = MANUAL.includes(q.type); const ok = !man && String(mine || '').toLowerCase() === String(corr).toLowerCase();
          return `<div class="fb ${man ? '' : ok ? 'ok' : 'bad'}"><p>${esc(q.text)} <span class="pill">${q.marks} mk</span></p><small>Answer: <b>${esc(mine || '—')}</b>${man ? '' : ok ? ' ✓' : ` · expected <b>${esc(corr)}</b>`}</small>${man && canAct ? `<div class="mark-in">Marks <input type="number" min="0" max="${q.marks}" step="0.5" data-mq="${q.id}" value="${(sub.manual && sub.manual[q.id]) != null ? sub.manual[q.id] : ''}"> / ${q.marks}</div>` : ''}</div>`; }).join('')}</div>`
          : isAsg ? `<div class="card sp"><div class="card-h"><h3>Submission</h3>${UI.badge(sub.status)}</div>${asgContent(a, sub)}${sub.late ? `<div class="late-note">${ic('alert', 15)} Submitted late — ${a.latePenaltyPct}% deduction applies.</div>` : ''}</div>
            ${canAct ? `<div class="card sp"><div class="card-h"><h3>Grading</h3></div><div class="mark-in">Marks <input type="number" min="0" max="${a.totalMarks}" step="0.5" id="rv-final" value="${sub.manualMarks != null ? sub.manualMarks : ''}"> / ${a.totalMarks}</div><div class="asg-prev" id="rv-prev"></div></div>` : ''}`
          : `<div class="card sp"><div class="card-h"><h3>Submission</h3></div>${sub.answers && sub.answers.text ? `<p>${esc(sub.answers.text)}</p>` : '<p class="muted">Student response on file.</p>'}${sub.answers && sub.answers.files && sub.answers.files.length ? `<p>${sub.answers.files.map((f) => ic('file', 14) + ' ' + esc(f.name) + (f.size ? ' <small class="muted">' + fmtSize(f.size) + '</small>' : '')).join('<br>')}</p>` : sub.answers && sub.answers.file ? `<p>${ic('file', 14)} ${esc(sub.answers.file)}</p>` : ''}${sub.answers && (sub.answers.links || []).length ? `<p>${sub.answers.links.map((l) => ic('link', 14) + ' <a href="' + esc(l) + '" target="_blank" rel="noopener">' + esc(l) + '</a>').join('<br>')}</p>` : ''}${sub.answers && sub.answers.note ? `<p class="muted"><b>Note:</b> ${esc(sub.answers.note)}</p>` : ''}${sub.late ? `<div class="late-note">${ic('alert', 15)} Submitted late — ${a.latePenaltyPct}% deduction applies.</div>` : ''}${canAct ? `<div class="mark-in" style="margin-top:12px">Final marks <input type="number" min="0" max="${a.totalMarks}" id="rv-final" value="${sub.autoScore || ''}"> / ${a.totalMarks}</div>` : ''}</div>`}
      </div><div><div class="card"><div class="card-h"><h3>Student</h3></div>${UI.person(s.name, s.id + ' · ' + RV.name('batches', s.batchId), 44)}${UI.kv([isAsg ? ['Attempt', sub.attempt + (sub.late ? ' · late' : '')] : ['Integrity tier', esc(a.proctoring)], ['Status', UI.badge(sub.status)], ['Score', sub.score != null ? `${sub.score}/${a.totalMarks} (${sub.pct != null ? sub.pct : Math.round((sub.score / a.totalMarks) * 100)}%)` : 'Pending']])}</div>
        ${canAct || canReopen ? `<div class="card sp"><div class="card-h"><h3>${canReopen ? 'Allow retake' : 'Decision'}</h3></div><div class="field"><label>${isAsg ? 'Feedback to student' : 'Remarks to student'}</label><textarea id="rv-rem" rows="3" placeholder="Feedback, or the reason for returning…">${esc(sub.remarks)}</textarea></div><div class="form-error" id="rv-err"></div></div>` : sub.remarks ? `<div class="card sp"><b>Mentor remarks</b><p>${esc(sub.remarks)}</p></div>` : ''}</div></div>`,
      footer: canAct ? [{ label: 'Close', cls: 'ghost' }, { label: 'Void attempt', cls: 'soft-danger', close: false, onClick: () => { decide('Void'); return false; } }, { label: 'Return for resubmission', cls: 'ghost', icon: 'undo', close: false, onClick: () => { decide('Return'); return false; } }, { label: isAsg ? 'Publish result' : 'Accept & publish result', cls: 'success', icon: 'check', close: false, onClick: () => { decide('Accept'); return false; } }] : canReopen ? [{ label: 'Close', cls: 'ghost' }, { label: 'Allow retake', cls: 'primary', icon: 'undo', close: false, onClick: () => { decide('Reopen'); return false; } }] : [{ label: 'Close', cls: 'ghost' }] });
    bindPreview(m.el, () => (sub.answers || {}).files || []);
    /* live preview of the final score: marks, then the late deduction, then pass / below pass mark */
    const prevBox = RV.$('#rv-prev', m.el);
    if (prevBox) {
      const upd = () => { const v = RV.$('#rv-final', m.el).value; if (v === '') { prevBox.innerHTML = '<small class="muted">Enter the marks to see the final score.</small>'; return; }
        const marks = Math.min(a.totalMarks, Math.max(0, +v || 0)); let pct = Math.round((marks / a.totalMarks) * 100); const raw = pct; if (sub.late) pct = Math.max(0, pct - a.latePenaltyPct); const score = Math.round((pct / 100) * a.totalMarks);
        prevBox.innerHTML = `<div class="asg-prev-r"><span>Marks awarded</span><b>${marks} / ${a.totalMarks}</b></div>${sub.late ? `<div class="asg-prev-r"><span>Late deduction (−${a.latePenaltyPct}%)</span><b>${raw}% → ${pct}%</b></div>` : ''}<div class="asg-prev-r tot"><span>Final score</span><b>${score} / ${a.totalMarks} · ${pct}%</b></div>${UI.badge(pct >= a.passPct ? 'Pass' : 'Below pass mark', pct >= a.passPct ? 'green' : 'red')}`; };
      m.el.addEventListener('input', (e) => { if (e.target.id === 'rv-final') upd(); }); upd();
    }
    function decide(kind) {
      const rem = RV.$('#rv-rem', m.el).value.trim(); const err = RV.$('#rv-err', m.el); err.classList.add('on');
      /* Show the problem where the reviewer is looking (toast) and next to the Remarks box, which can be scrolled out of view. */
      const fail = (msg) => { err.textContent = msg; UI.toast(msg, 'err'); RV.$('#rv-rem', m.el).focus(); };
      if (kind !== 'Accept' && !rem) return fail('Remarks are required to return or void an attempt.');
      if (kind === 'Accept' && sub.flags.length && !rem) return fail('This attempt has integrity flags — write your review remarks in the Remarks box before accepting.');
      /* Another open tab can replace RV.db while this window is open; always change the live record, not the copy held since opening. */
      sub = RV.db.submissions.find((x) => x.id === sub.id) || sub;
      sub.remarks = rem; sub.reviewedBy = RV.me().name;
      if (kind === 'Reopen') { sub.status = 'Returned for Resubmission'; sub.score = null; sub.pct = null; RV.notify('task_due', { roles: ['student'], studentId: sub.studentId, title: 'You may retake the assessment', text: `${a.title}: ${rem}`, link: '#/courses' }); UI.toast('Retake allowed — the student can attend again.', 'warn'); }
      else if (kind === 'Return') { sub.status = 'Returned for Resubmission'; sub.returnedAt = RV.stamp(); RV.notify('task_due', { roles: ['student'], studentId: sub.studentId, title: 'Returned for resubmission', text: `${a.title}: ${rem}`, link: '#/courses' }); UI.toast('Returned to student for resubmission.', 'warn'); }
      else if (kind === 'Void') { sub.status = 'Void'; sub.score = 0; sub.pct = 0; UI.toast('Attempt voided.', 'warn'); }
      else {
        if (hasAns) { sub.manual = {}; RV.$$('[data-mq]', m.el).forEach((i) => (sub.manual[i.dataset.mq] = Math.min(+i.max, Math.max(0, +i.value || 0)))); }
        else { const f = RV.$('#rv-final', m.el); if (isAsg && f && f.value === '') return fail('Enter the marks before publishing the result.'); const marks = f ? Math.min(a.totalMarks, Math.max(0, +f.value || 0)) : sub.autoScore || 0; sub.manualMarks = marks; sub.pct = Math.round((marks / a.totalMarks) * 100); sub.maxRaw = 0; sub.autoRaw = 0; }
        publish(a, sub); UI.toast(`Result published: ${sub.score}/${a.totalMarks}${sub.progressUpdated ? ' · student progress updated' : ''}.`);
      }
      RV.audit('courses', 'Evaluation: ' + kind, `${sub.id} · ${s.name} (${s.id}) · ${a.title} — ${rem || 'no remarks'}`); RV.save(); m.close(); const redraw = () => { try { dv.refresh(); } catch (e) { /* list gone */ } UI.refreshTables(); refreshEvalCount(); }; redraw(); setTimeout(() => { redraw(); if (RV.rerender) RV.rerender(); }, 250);   /* after the modal closes, redraw the lists and re-render the page so nothing stays stale */
    }
  }
  /* Stage cell of the submissions list: status badge, plus a violet "Resubmitted" tag on attempt 2+ and the return date/feedback on returned rows */
  const stageCell = (x) => { const ret = x.status === 'Returned for Resubmission';
    return UI.badge(ret ? 'Returned' : x.status, ret ? 'amber' : undefined) + (x.attempt > 1 && !ret && x.status !== 'Result Published' ? ' ' + UI.badge('Resubmitted', 'violet') : '') + (ret ? `<small class="sub">${x.returnedAt ? RV.fmtDT(x.returnedAt) + ' · ' : ''}${esc((x.remarks || '').slice(0, 50))}</small>` : ''); };
  function evalTab(panel) {
    const staff = isStaff(); const student = RV.role() === 'student';
    UI.dataView(panel, { mod: 'courses', noun: 'submission', exportName: 'submissions', searchPlaceholder: 'Search student, activity…', stats: stuStats.results, rows: () => RV.vis.submissions().filter((x) => x.status !== 'Superseded'), search: (x) => RV.name('students', x.studentId) + ' ' + RV.name('activities', x.activityId, 'title'), sort: 'at', sortDir: -1, deletable: false,
      filters: [{ key: 'type', label: 'Type', all: 'All types', options: () => RV.opt.list(['Assignment', 'Assessment', 'Quiz']), match: (x, v) => RV.get('activities', x.activityId).type === v }, { key: 'course', label: 'Course', all: 'All courses', options: RV.opt.courses, match: (x, v) => RV.get('activities', x.activityId).courseId === v },
        { key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(['Pending Mentor Review', 'Flagged – Mentor Review', 'Returned for Resubmission', 'Result Published', 'Void']), match: (x, v) => x.status === v }, { key: 'flag', label: 'Integrity', all: 'All', options: () => [{ v: 'f', l: 'Flagged only' }, { v: 'c', l: 'Clean only' }], match: (x, v) => (v === 'f' ? x.flags.length > 0 : x.flags.length === 0) }],
      banner: `${ic('info', 16)} Every submission follows the 8-stage pipeline: ${STEPS.join(' → ')}. Flagged attempts <b>always</b> require human mentor review.`,
      columns: [{ key: 'st', label: 'Student', sort: (x) => RV.name('students', x.studentId), render: (x) => UI.person(RV.name('students', x.studentId), x.studentId, 30), text: (x) => RV.name('students', x.studentId) }, { key: 'act', label: 'Activity', render: (x) => { const a = RV.get('activities', x.activityId); return `<b>${esc(a.title)}</b><small class="sub">${esc(a.type)} · ${esc(myCode(a.courseId))}</small>`; }, text: (x) => RV.name('activities', x.activityId, 'title') },
        { key: 'at', label: 'Submitted', sort: (x) => x.at, render: (x) => RV.fmtDT(x.at) + (x.late ? ' <span class="badge amber"><i></i>Late</span>' : '') }, { key: 'attempt', label: 'Att.', cls: 'num' },
        { key: 'flags', label: 'Flags', cls: 'num', sort: (x) => x.flags.length, render: (x) => (x.flags.length ? `<span class="badge red"><i></i>${x.flags.length}</span>` : '<span class="muted">—</span>'), text: (x) => x.flags.length },
        { key: 'score', label: 'Score', render: (x) => (x.score == null ? '—' : `${x.score}/${RV.get('activities', x.activityId).totalMarks}`), text: (x) => x.score }, { key: 'status', label: 'Stage', render: (x) => stageCell(x), text: (x) => x.status }],
      onOpen: (x, dv) => (student ? (x.status === 'Result Published' ? feedback(RV.get('activities', x.activityId), x) : UI.toast('Result not yet published — ' + x.status + '.')) : review(x, dv)),
      actions: [{ id: 'rev', label: 'Review', icon: 'eye', tone: 'primary', perm: () => staff, when: (x) => /Review|Void/.test(x.status), run: (x, dv) => review(x, dv) }] });
  }

  /* ---------- course-wise view for Assignments / Assessments / Quiz ---------- */
  /* one activity row + its click handling, shared by the course-wise pages and the course view/edit tabs */
  function actRow(a, type, ro) {
    const canEdit = !ro && RV.can('courses', 'edit'), canDel = !ro && RV.can('courses', 'delete'), canApp = !ro && RV.can('courses', 'approve');
    const subs = RV.vis.submissions().filter((x) => x.activityId === a.id).length;
    const btn = (id, label, icon, tone) => `<button class="ra ${tone || ''}" data-ra="${id}" data-id="${esc(a.id)}" title="${label}">${ic(icon, 16)}<span>${label}</span></button>`;
    const acts = [btn('view', 'View', 'eye')];
    if (canApp && a.status === 'Draft') acts.push(btn('pub', 'Publish', 'check', 'success'));
    if (canApp && a.status === 'Published') acts.push(btn('close', 'Close', 'lock'));
    if (canApp && a.status === 'Closed') acts.push(btn('reopen', 'Reopen', 'undo'));
    if (canEdit && a.status !== 'Closed') acts.push(btn('edit', 'Edit', 'edit'));
    if (canDel) acts.push(btn('del', 'Delete', 'trash', 'danger'));
    return `<div class="ai-row"><div class="ai-main"><b>${esc(a.title)}</b><small>${esc(subtypeText(a) || a.type)}${a.module ? ' · ' + esc(a.module) + (a.topic && a.topic !== 'All topics' ? ' › ' + esc(a.topic) : '') : ''}${a.gate ? ' · progression gate' : ''}</small></div><div class="ai-meta"><span>Due ${RV.fmtDate(a.due)}</span><span>${a.totalMarks} marks · pass ${a.passPct}%</span>${type === 'Assessment' ? UI.badge(a.proctoring, a.proctoring === 'Strict' ? 'violet' : a.proctoring === 'Standard' ? 'blue' : 'gray') : ''}${type !== 'Assignment' ? `<span>${(a.questionIds || []).length} Qs</span>` : ''}<span>${subs} submission${subs === 1 ? '' : 's'}</span></div><div class="ai-status">${UI.badge(a.status)}</div><div class="row-acts">${acts.join('')}</div></div>`;
  }
  async function actClick(e, type, refresh) {
    const T = type.toLowerCase(); const b = e.target.closest('[data-ra]'); if (!b) return; const a = RV.get('activities', b.dataset.id); if (!a) return;
    switch (b.dataset.ra) {
      case 'view': return actDetail(a);
      case 'edit': return UI.formModal({ title: 'Edit ' + T, subtitle: esc(RV.name('courses', a.courseId)), size: 'lg', fields: actFields(type), values: JSON.parse(JSON.stringify(a)), onSubmit: (v) => { v.type = type; if (type !== 'Assignment') withGroups(v); Object.assign(a, v); RV.audit('courses', 'Updated', a.title); RV.save(); UI.toast(type + ' updated.'); refresh(); } });
      case 'pub': if (type !== 'Assignment' && !(a.questionIds || []).length) return UI.toast('Add at least one question before publishing.', 'err'); a.status = 'Published'; RV.audit('courses', 'Published', a.title); RV.save(); UI.toast('Published to enrolled students.'); return refresh();
      case 'close': a.status = 'Closed'; RV.save(); UI.toast('Closed — no new submissions.', 'warn'); return refresh();
      case 'reopen': a.status = 'Published'; RV.save(); return refresh();
      case 'del': { if (RV.db.submissions.some((x) => x.activityId === a.id)) return UI.toast('Has submissions — close it instead of deleting.', 'err'); if (!(await UI.confirm({ title: 'Delete ' + T, tone: 'danger', confirm: 'Delete', text: `<b>${esc(a.title)}</b> will be permanently removed.` }))) return; RV.db.activities.splice(RV.db.activities.indexOf(a), 1); RV.audit('courses', 'Deleted', a.title); RV.save(); UI.toast(type + ' deleted.'); return refresh(); }
    }
  }
  /* tab content for one course (view / edit modal) */
  function actCourseTab(panel, type, c, ro) {
    const T = type.toLowerCase(); const canAdd = !ro && RV.can('courses', 'edit') && c.status !== 'Archived';
    const draw = () => {
      const items = RV.vis.activities().filter((a) => a.type === type && a.courseId === c.id).sort((p, q) => (p.due > q.due ? 1 : -1));
      panel.innerHTML = (canAdd ? `<div class="dv-bar" style="margin-bottom:10px"><span class="grow"></span><button class="btn primary" data-add>${ic('plus', 16)}Add ${T}</button></div>` : '') + `<div class="ai-list">${items.length ? items.map((a) => actRow(a, type, ro)).join('') : `<div class="muted" style="padding:14px 2px">No ${T}s for this course yet.</div>`}</div>`;
    };
    panel.onclick = (e) => { if (e.target.closest('[data-add]')) return addActivity(c, type, { refresh: draw }); actClick(e, type, draw); };
    draw();
  }
  const countOf = (c, type) => RV.vis.activities().filter((a) => a.type === type && a.courseId === c.id).length;
  const openMem = {};
  function actByCourse(panel, type) {
    const T = type.toLowerCase(); const mem = openMem[type] = openMem[type] || new Set();
    const courses = () => (RV.role() === 'admin' ? RV.db.courses : RV.vis.courses());
    const itemsOf = (c) => RV.vis.activities().filter((a) => a.type === type && a.courseId === c.id).sort((p, q) => (p.due > q.due ? 1 : -1));
    const canEdit = RV.can('courses', 'edit');
    panel.innerHTML = `<div id="ac-stats"></div><div class="dv-bar"><div class="dv-search">${ic('search', 16)}<input type="search" placeholder="Search course or ${T} title…" data-q></div><label class="dv-filter"><span>Status</span><select data-st><option value="">Any status</option><option>Draft</option><option>Published</option><option>Closed</option></select></label></div><div class="cc-list" id="ac-list"></div>`;
    const list = RV.$('#ac-list', panel), q = RV.$('[data-q]', panel), st = RV.$('[data-st]', panel), statBox = RV.$('#ac-stats', panel);
    const refresh = () => draw();
    const mine = () => courses().flatMap(itemsOf);
    const row = (a) => actRow(a, type, false);
    function draw() {
      const term = q.value.trim().toLowerCase(); const all = mine();
      statBox.innerHTML = `<div class="stats"><div class="stat"><div class="stat-v">${all.length}</div><div class="stat-l">${type}s</div></div><div class="stat"><div class="stat-v">${all.filter((a) => a.status === 'Published').length}</div><div class="stat-l">Published</div></div><div class="stat"><div class="stat-v">${all.filter((a) => a.status === 'Draft').length}</div><div class="stat-l">Draft</div></div><div class="stat"><div class="stat-v">${all.filter((a) => a.status === 'Closed').length}</div><div class="stat-l">Closed</div></div></div>`;
      const cs = courses().map((c) => ({ c, items: itemsOf(c).filter((a) => !st.value || a.status === st.value) })).filter(({ c, items }) => (!term && !st.value) ? true : (st.value ? items.length : true) && (!term || [c.name, c.code, c.category].join(' ').toLowerCase().includes(term) || items.some((a) => a.title.toLowerCase().includes(term))));
      if (!cs.length) { list.innerHTML = UI.empty('book', 'Nothing found', 'Try changing the search or status filter.'); return; }
      list.innerHTML = cs.map(({ c, items }) => { const shown = term && !([c.name, c.code, c.category].join(' ').toLowerCase().includes(term)) ? items.filter((a) => a.title.toLowerCase().includes(term)) : items; const on = mem.has(c.id); return `<section class="cc-card ${on ? 'open' : ''}" data-cid="${esc(c.id)}"><button type="button" class="cc-head" aria-expanded="${on}"><span class="cc-code">${esc(c.code)}</span><span class="cc-main"><b>${esc(c.name)}</b><small>${esc(c.category)} · ${items.length} ${T}${items.length === 1 ? '' : 's'}</small></span>${UI.badge(c.status)}<span class="cc-chev">${ic('chevd', 16)}</span></button><div class="cc-body" ${on ? '' : 'hidden'}>${canEdit && c.status !== 'Archived' ? `<div class="dv-bar" style="padding-top:12px"><span class="grow"></span><button class="btn primary" data-add="${esc(c.id)}">${ic('plus', 16)}Add ${T}</button></div>` : ''}<div class="ai-list">${shown.length ? shown.map(row).join('') : `<div class="muted" style="padding:14px 2px">No ${T}s for this course yet.</div>`}</div></div></section>`; }).join('');
    }
    list.addEventListener('click', async (e) => {
      const h = e.target.closest('.cc-head');
      if (h) { const card = h.closest('.cc-card'); const on = !card.classList.contains('open'); card.classList.toggle('open', on); RV.$('.cc-body', card).hidden = !on; h.setAttribute('aria-expanded', on); if (on) mem.add(card.dataset.cid); else mem.delete(card.dataset.cid); return; }
      const add = e.target.closest('[data-add]'); if (add) { addActivity(RV.get('courses', add.dataset.add), type, { refresh }); return; }
      return actClick(e, type, refresh);
    });
    q.addEventListener('input', draw); st.addEventListener('change', draw);
    if (!mem.size && courses()[0]) mem.add((courses().find((c) => itemsOf(c).length) || courses()[0]).id);
    draw();
  }

  /* sub-menu pages under Course & Learning (same layout as the LMS course menu) */
  const child = (key, title, sub, fn, flow) => { RV.modules[key] = { render(host) { host.innerHTML = UI.head({ num: 4, group: 'Academic Core', title, sub, actions: UI.scopeNote() }) + (flow ? UI.flow(STEPS, -1, 'Evaluation pipeline') : '') + '<div id="pnl"></div>'; fn(RV.$('#pnl', host)); } }; };
  const tabbed = (key, title, sub, type, tabs) => { RV.modules[key] = { render(host) { host.innerHTML = UI.head({ num: 4, group: 'Academic Core', title, sub, actions: UI.scopeNote() }) + '<div id="pnl"></div>'; UI.tabs(RV.$('#pnl', host), tabs, { key: 'assess-' + type }); } }; };
  const qTabs = (type, label) => [{ id: 'list', label, icon: 'file', render: (p) => actByCourse(p, type) }, { id: 'groups', label: 'Question groups', icon: 'layers', render: (p) => groupsTab(p, type) }, { id: 'bank', label: 'Question bank', icon: 'hash', render: (p) => qbTab(p, type) }, { id: 'setup', label: 'Settings', icon: 'layout', render: (p) => settingsTab(p, type) }];
  tabbed('assignments', 'Assignments', 'Work students submit by a date, with marks and an optional document.', 'Assignment', [{ id: 'list', label: 'Assignments', icon: 'file', render: (p) => actByCourse(p, 'Assignment') }, { id: 'setup', label: 'Settings', icon: 'layout', render: (p) => settingsTab(p, 'Assignment') }]);
  tabbed('assessments', 'Assessments', 'Question-based assessments built from question groups, with integrity rules and settings.', 'Assessment', qTabs('Assessment', 'Assessments'));
  tabbed('quiz', 'Quiz', 'Quizzes built from question groups, with a question bank and settings.', 'Quiz', qTabs('Quiz', 'Quizzes'));
  child('qbank', 'Question Bank', 'Reusable questions grouped by course for assessments and quizzes.', qbTab);
  child('submissions', 'Submissions', 'Student submissions, mentor review, integrity flags and result publishing.', evalTab, true);

  RV.modules.courses = {
    render(host) {
      const r = RV.role();
      host.innerHTML = UI.head({ num: 4, group: 'Academic Core', title: RV.role() === 'student' ? 'My Learning' : 'Courses', sub: RV.role() === 'student' ? 'Your enrolled courses, tasks, exams and results.' : 'Course catalogue, lifecycle, mentors and student enrolment.', actions: UI.scopeNote() }) +
        '<div id="tabs"></div>';
      if (r !== 'student') { coursesTab(RV.$('#tabs', host)); return; }
      const tabs = [{ id: 'courses', label: r === 'student' ? 'My courses' : 'Courses', icon: 'book', render: r === 'student' ? myCourses : coursesTab }];
      if (r === 'student') tabs.push({ id: 'tasks', label: 'Tasks & exams', icon: 'file', render: myTasks }, { id: 'results', label: 'My results', icon: 'award', render: myResults });
      else if (['admin', 'mentor'].includes(r)) tabs.push({ id: 'asg', label: 'Assignments', icon: 'file', render: (p) => actTab(p, 'Assignment') }, { id: 'ass', label: 'Assessments', icon: 'shield', render: (p) => actTab(p, 'Assessment') }, { id: 'quiz', label: 'Quizzes', icon: 'hash', render: (p) => actTab(p, 'Quiz') }, { id: 'qb', label: 'Question bank', icon: 'layers', render: qbTab },
        { id: 'eval', label: 'Evaluation & proctoring', icon: 'flag', render: evalTab, count: () => RV.vis.submissions().filter((x) => /Review/.test(x.status)).length });
      else if (r === 'institute') tabs.push({ id: 'eval', label: 'Student results', icon: 'flag', render: evalTab });
      UI.tabs(RV.$('#tabs', host), tabs, { key: 'courses-' + r });
    }
  };
})();
