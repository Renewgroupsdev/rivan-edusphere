/* Module 5 — Course Enrollment (single, bulk, CSV import, batch cloning, progress state machine) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;

  /* via: 'Batch' (whole-batch: also maps the course to the learner's batch) or 'Individual' (one learner, any batch — the batch is left alone) */
  RV.enroll = (sid, cid, quiet, via) => {
    const st = RV.get('students', sid); const c = RV.get('courses', cid);
    if (!st || !c) return { error: 'Unknown student or course.' };
    if (st.status !== 'Active') return { error: `${st.name} is ${st.status} and cannot be enrolled.` };
    if (c.status !== 'Published') return { error: `${c.name} is ${c.status} — only Published courses are open for enrollment.` };
    if (RV.db.enrollments.some((e) => e.studentId === sid && e.courseId === cid)) return { error: `${st.name} is already enrolled in ${c.name}.` };
    const e = { id: RV.uid('E', 4), studentId: sid, courseId: cid, batchId: st.batchId, enrolledOn: RV.today(), progress: 0, state: 'Not Started', score: null, via: via || 'Batch' };
    RV.db.enrollments.push(e); const b = RV.get('batches', st.batchId); if (e.via !== 'Individual' && b && !b.courseIds.includes(cid)) b.courseIds.push(cid);
    if (!quiet) RV.feed('enrollment', `${st.name} enrolled in ${c.name}`, { roles: ['admin', 'institute', 'mentor', 'student'], instituteId: st.instituteId, studentId: st.id, batchId: st.batchId });
    return { enrollment: e };
  };

  const certText = (e) => { const c = RV.db.certificates.find((x) => x.enrollmentId === e.id && !['Cancelled', 'Revoked'].includes(x.status)); return c ? c.status : e.state === 'Completed' ? (e.certNote || 'Not eligible') : '—'; };
  const certBadge = (e) => { const t = certText(e); return t === '—' ? '<span class="muted">—</span>' : UI.badge(t.startsWith('Not eligible') || t.startsWith('Eligible') ? 'Not eligible' : t); };

  function progressModal(e, dv) {
    const st = RV.get('students', e.studentId), c = RV.get('courses', e.courseId); const th = RV.db.settings.completionThreshold;
    const m = UI.modal({ title: 'Update learner progress', subtitle: `${esc(st.name)} · ${esc(c.name)}`, size: 'sm', persistent: true,
      body: `<div class="slider-box"><div class="sl-v"><b id="pv">${e.progress}</b>%</div><input type="range" id="prog" min="0" max="100" value="${e.progress}"><div id="pstate" class="sl-s"></div></div><p class="muted" style="font-size:12.5px;margin-top:10px">State machine: <b>Not Started</b> (0%) → <b>In Progress</b> → <b>Completed</b> (≥ ${th}%). Reaching Completed triggers the certificate eligibility check (attendance ≥ ${RV.db.settings.minAttendance}% and score ≥ ${RV.db.settings.minScore}%).</p>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save progress', cls: 'primary', close: false, onClick: (api) => {
        const v = +RV.$('#prog', api.el).value; const was = e.state; const res = RV.setProgress(e, v); RV.audit('enrollment', 'Progress', `${e.id} → ${v}% (${e.state})`); RV.save(); api.close(); dv.refresh();
        if (e.state === 'Completed' && was !== 'Completed') { if (res && res.ok) UI.toast('Completed — eligibility passed. Certificate request created for Admin approval.'); else if (res && res.existing) UI.toast('Completed. A certificate request already exists.'); else UI.toast('Completed — but NOT eligible: ' + ((res && res.reasons) || []).join('; '), 'warn'); } else UI.toast('Progress saved — ' + e.state + '.'); } }],
      onMount: (api) => { const upd = () => { const v = +RV.$('#prog', api.el).value; RV.$('#pv', api.el).textContent = v; const s = v >= th ? 'Completed' : v > 0 ? 'In Progress' : 'Not Started'; RV.$('#pstate', api.el).innerHTML = UI.badge(s); }; RV.$('#prog', api.el).addEventListener('input', upd); upd(); } });
  }

  function detail(e) {
    const st = RV.get('students', e.studentId), c = RV.get('courses', e.courseId); const el = RV.eligibility(e);
    const subs = RV.db.submissions.filter((s) => s.studentId === e.studentId && RV.get('activities', s.activityId).courseId === e.courseId);
    UI.modal({ title: 'Enrollment detail', subtitle: `${esc(st.name)} → ${esc(c.name)}`, size: 'md',
      body: `${UI.kv([['Learner', esc(st.name) + ' · ' + esc(st.id)], ['Batch', esc(RV.name('batches', e.batchId))], ['Institute', esc(RV.name('institutes', st.instituteId))], ['Enrolled on', RV.fmtDate(e.enrolledOn)], ['State', UI.badge(e.state)], ['Completed on', RV.fmtDate(e.completedOn)]])}
      <div class="sec-t">Progress</div><div class="meter-row">${UI.bar(e.progress)}<b>${e.progress}%</b></div>
      <div class="sec-t">Certificate eligibility</div><div class="elig"><div class="${el.att != null && el.att >= RV.db.settings.minAttendance ? 'ok' : 'bad'}">${ic(el.att != null && el.att >= RV.db.settings.minAttendance ? 'check' : 'x', 15)} Attendance <b>${el.att == null ? '—' : el.att + '%'}</b> <small>min ${RV.db.settings.minAttendance}%</small></div><div class="${el.score != null && el.score >= RV.db.settings.minScore ? 'ok' : 'bad'}">${ic(el.score != null && el.score >= RV.db.settings.minScore ? 'check' : 'x', 15)} Score <b>${el.score == null ? '—' : el.score + '%'}</b> <small>min ${RV.db.settings.minScore}%</small></div><div class="${e.state === 'Completed' ? 'ok' : 'bad'}">${ic(e.state === 'Completed' ? 'check' : 'x', 15)} Completion <b>${e.progress}%</b></div></div><p class="muted" style="margin-top:8px">${esc(certText(e))}</p>
      <div class="sec-t">Assessments</div>${subs.length ? `<div class="table-wrap"><table class="tbl"><tbody>${subs.map((s) => { const a = RV.get('activities', s.activityId); return `<tr><td>${esc(a.title)}</td><td>${UI.badge(a.type)}</td><td>${UI.badge(s.status)}</td><td class="num">${s.score == null ? '—' : s.score + '/' + a.totalMarks}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">No submissions yet.</p>'}` });
  }

  function bulkModal(dv) {
    const m = UI.modal({ title: 'Bulk enrollment', subtitle: 'Select a course and batch, then tick the learners to enrol.', size: 'lg', persistent: true,
      body: `<div class="form-grid"><div class="field"><label>Course <i>*</i></label><select id="b-c"><option value="">Select…</option>${RV.opt.allCourses(true).map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div><div class="field"><label>Batch <i>*</i></label><select id="b-b"><option value="">Select…</option>${RV.opt.batches().map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div></div><div id="b-list" style="margin-top:14px"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Enrol selected', cls: 'primary', id: 'b-go', close: false, onClick: (api) => {
        const c = RV.$('#b-c', api.el).value; const ids = RV.$$('.b-chk:checked', api.el).map((x) => x.value); if (!c || !ids.length) { UI.toast('Choose a course and at least one learner.', 'err'); return false; }
        let ok = 0; const errs = []; ids.forEach((id) => { const r = RV.enroll(id, c, false, 'Individual'); if (r.error) errs.push(r.error); else ok++; }); RV.audit('enrollment', 'Bulk enroll', `${ok} learners → ${RV.name('courses', c)}`); RV.save(); api.close(); dv.refresh(); UI.toast(`${ok} learner(s) enrolled${errs.length ? ' · ' + errs.length + ' skipped' : ''}.`, errs.length ? 'warn' : 'ok'); } }],
      onMount: (api) => {
        const draw = () => { const c = RV.$('#b-c', api.el).value, b = RV.$('#b-b', api.el).value; const box = RV.$('#b-list', api.el); if (!c || !b) { box.innerHTML = '<p class="muted">Pick a course and batch to list learners.</p>'; return; }
          const studs = RV.vis.students().filter((s) => s.batchId === b); box.innerHTML = studs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th style="width:36px"><input type="checkbox" id="b-all"></th><th>Learner</th><th>Status</th><th>Eligibility</th></tr></thead><tbody>${studs.map((s) => { const dup = RV.db.enrollments.some((e) => e.studentId === s.id && e.courseId === c); const bad = dup || s.status !== 'Active'; return `<tr><td><input type="checkbox" class="b-chk" value="${s.id}" ${bad ? 'disabled' : 'checked'}></td><td>${UI.person(s.name, s.id, 28)}</td><td>${UI.badge(s.status)}</td><td>${dup ? UI.badge('Already enrolled', 'gray') : s.status !== 'Active' ? UI.badge('Blocked', 'red') : UI.badge('Ready', 'green')}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('users', 'No learners in this batch'); };
        api.el.addEventListener('change', (e) => { if (e.target.id === 'b-c' || e.target.id === 'b-b') draw(); if (e.target.id === 'b-all') RV.$$('.b-chk:not(:disabled)', api.el).forEach((x) => (x.checked = e.target.checked)); }); draw(); } });
  }

  /* whole batch -> course in one step */
  function batchModal(dv) {
    const m = UI.modal({ title: 'Enrol a whole batch', subtitle: 'Every active learner of the batch joins the course, and the course is mapped to the batch.', size: 'md', persistent: true,
      body: `<div class="form-grid"><div class="field"><label>Batch <i>*</i></label><select id="eb-b"><option value="">Select…</option>${RV.opt.batches().map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div><div class="field"><label>Course (Published) <i>*</i></label><select id="eb-c"><option value="">Select…</option>${RV.opt.allCourses(true).map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div></div><div id="eb-s" class="dv-banner" style="margin-top:14px">Pick a batch and a course.</div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Enrol batch', cls: 'primary', icon: 'check', close: false, onClick: (api) => {
        const b = RV.$('#eb-b', api.el).value, c = RV.$('#eb-c', api.el).value; if (!b || !c) { UI.toast('Choose a batch and a course.', 'err'); return false; }
        const studs = RV.vis.students().filter((s) => s.batchId === b && s.status === 'Active'); let ok = 0, skip = 0; studs.forEach((s) => { const r = RV.enroll(s.id, c, true, 'Batch'); if (r.error) skip++; else ok++; });
        if (!ok && !RV.get('batches', b).courseIds.includes(c)) { const bt = RV.get('batches', b); bt.courseIds.push(c); }
        RV.feed('enrollment', `${RV.name('batches', b)} enrolled in ${RV.name('courses', c)} (${ok} learners)`, { roles: ['admin', 'institute', 'mentor'], batchId: b }); RV.audit('enrollment', 'Batch enroll', `${RV.name('batches', b)} → ${RV.name('courses', c)}: ${ok} new`); RV.save(); api.close(); dv.refresh(); UI.toast(`${ok} learner(s) enrolled${skip ? ' · ' + skip + ' already enrolled / skipped' : ''}.`, ok ? 'ok' : 'warn'); return false; } }],
      onMount: (api) => { const draw = () => { const b = RV.$('#eb-b', api.el).value, c = RV.$('#eb-c', api.el).value; const box = RV.$('#eb-s', api.el); if (!b || !c) { box.textContent = 'Pick a batch and a course.'; return; }
        const studs = RV.vis.students().filter((s) => s.batchId === b); const act = studs.filter((s) => s.status === 'Active'); const done = act.filter((s) => RV.db.enrollments.some((e) => e.studentId === s.id && e.courseId === c)).length;
        box.innerHTML = `${ic('info', 16)} <b>${act.length - done}</b> learner(s) will be enrolled · ${done} already enrolled${studs.length - act.length ? ' · ' + (studs.length - act.length) + ' inactive skipped' : ''}`; }; api.el.addEventListener('change', draw); draw(); } });
  }

  RV.enrolUi = { progress: (e, after) => progressModal(e, { refresh: after }) };

  const SAMPLE = 'studentId,courseCode\nRVN-2026-0002,BLS\nRVN-2026-0003,ICS\n';
  function importModal(dv) {
    let parsed = [];
    const m = UI.modal({ title: 'Import enrollments from CSV / spreadsheet', subtitle: 'Columns: studentId (or email), courseCode. Excel? Save as CSV first.', size: 'lg', persistent: true,
      body: `<div class="row" style="margin-bottom:12px"><input type="file" id="i-f" accept=".csv,text/csv"><button class="link-btn" id="i-s">${ic('download', 14)} Download sample CSV</button></div><div class="field"><label>…or paste CSV rows</label><textarea id="i-t" rows="5" placeholder="studentId,courseCode">${esc(SAMPLE)}</textarea></div><button class="btn ghost sm" id="i-v" style="margin-top:10px">${ic('search', 14)} Validate</button><div id="i-prev" style="margin-top:14px"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Import valid rows', cls: 'primary', close: false, onClick: (api) => { const good = parsed.filter((p) => !p.err); if (!good.length) { UI.toast('Validate first — no valid rows to import.', 'err'); return false; } good.forEach((p) => RV.enroll(p.sid, p.cid, false, 'Individual')); RV.audit('enrollment', 'CSV import', `${good.length} rows`); RV.save(); api.close(); dv.refresh(); UI.toast(`${good.length} enrollment(s) imported · ${parsed.length - good.length} rejected.`); } }],
      onMount: (api) => {
        const validate = () => { const rows = RV.parseCSV(RV.$('#i-t', api.el).value); const body = rows[0] && /student/i.test(rows[0][0]) ? rows.slice(1) : rows; const seen = new Set();
          parsed = body.map((r) => { const key = (r[0] || '').trim(), code = (r[1] || '').trim().toUpperCase(); const st = RV.vis.students().find((s) => s.id.toLowerCase() === key.toLowerCase() || s.email.toLowerCase() === key.toLowerCase()); const c = RV.db.courses.find((x) => x.code === code); let err = '';
            if (!st) err = 'Student not found in your scope'; else if (!c) err = 'Unknown course code'; else { const r2 = st.status !== 'Active' ? st.name + ' is ' + st.status : c.status !== 'Published' ? 'Course not Published' : RV.db.enrollments.some((e) => e.studentId === st.id && e.courseId === c.id) || seen.has(st.id + c.id) ? 'Duplicate enrollment' : ''; err = r2; seen.add(st && c ? st.id + c.id : ''); }
            return { raw: r.join(' · '), sid: st && st.id, cid: c && c.id, name: st ? st.name : key, course: c ? c.name : code, err }; });
          RV.$('#i-prev', api.el).innerHTML = parsed.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Learner</th><th>Course</th><th>Result</th></tr></thead><tbody>${parsed.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.course)}</td><td>${p.err ? UI.badge(p.err, 'red') : UI.badge('Valid', 'green')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No rows detected.</p>'; };
        RV.$('#i-v', api.el).onclick = validate; RV.$('#i-s', api.el).onclick = () => RV.download('enrollment-sample.csv', SAMPLE);
        RV.$('#i-f', api.el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { RV.$('#i-t', api.el).value = rd.result; validate(); }; rd.readAsText(f); };
        validate(); } });
  }

  function cloneModal(dv) {
    UI.modal({ title: 'Clone course configuration to another batch', subtitle: 'Enrol every active learner of the target batch in the selected courses of the source batch.', size: 'md', persistent: true,
      body: `<div class="form-grid"><div class="field"><label>Source batch</label><select id="c-s"><option value="">Select…</option>${RV.opt.batches().map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div><div class="field"><label>Target batch</label><select id="c-t"><option value="">Select…</option>${RV.opt.batches().map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div></div><div id="c-c" style="margin-top:14px"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Clone & enrol', cls: 'primary', close: false, onClick: (api) => {
        const t = RV.$('#c-t', api.el).value; const cs = RV.$$('.c-chk:checked', api.el).map((x) => x.value); if (!t || !cs.length) { UI.toast('Pick a target batch and at least one course.', 'err'); return false; }
        let ok = 0, skip = 0; RV.db.students.filter((s) => s.batchId === t && s.status === 'Active' && RV.vis.studentIds().has(s.id)).forEach((s) => cs.forEach((c) => { const r = RV.enroll(s.id, c, true); if (r.error) skip++; else ok++; }));
        RV.audit('enrollment', 'Clone batch config', `${RV.name('batches', t)}: ${ok} enrollments`); RV.save(); api.close(); dv.refresh(); UI.toast(`${ok} enrollment(s) created · ${skip} skipped (duplicates / unpublished).`); } }],
      onMount: (api) => api.el.addEventListener('change', (e) => { if (e.target.id !== 'c-s') return; const b = RV.get('batches', e.target.value); RV.$('#c-c', api.el).innerHTML = b ? `<div class="multi">${b.courseIds.map((c) => `<label class="chip-check"><input type="checkbox" class="c-chk" value="${c}" checked><span>${esc(RV.name('courses', c))}</span></label>`).join('')}</div>` : ''; }) });
  }

  RV.modules.enrollment = {
    render(host) {
      const student = RV.role() === 'student';
      host.innerHTML = UI.head({ num: 5, group: 'Academic Core', title: 'Course Enrollment', sub: 'Enrol a whole batch in a course, or one learner from any batch. Bulk, spreadsheet and batch-clone options, with an automatic progress state machine.', actions: UI.scopeNote() }) +
        UI.flow(['Enrol (whole batch · single learner · bulk / CSV / clone)', 'Not Started', 'In Progress', 'Completed', 'Eligibility check → Certificate request'], -1, 'Workflow') + '<div id="dv"></div>';
      UI.dataView(RV.$('#dv', host), { mod: 'enrollment', entity: 'enrollments', noun: 'enrollment', idPrefix: 'E', idPad: 4, addLabel: 'Enrol new student', exportName: 'enrollments', searchPlaceholder: 'Search learner, course, batch…', sort: 'enrolledOn', sortDir: -1,
        rows: () => RV.vis.enrollments(), search: (e) => [RV.name('students', e.studentId), e.studentId, RV.name('courses', e.courseId), RV.name('batches', e.batchId)].join(' '),
        filters: [{ key: 'via', label: 'Enrolled via', all: 'Any route', options: () => RV.opt.list(['Batch', 'Individual']), match: (e, v) => (e.via || 'Batch') === v }, { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.institutes, match: (e, v) => RV.get('students', e.studentId).instituteId === v }, { key: 'batch', label: 'Batch', all: 'All batches', options: () => RV.opt.batches(), match: (e, v) => e.batchId === v }, { key: 'course', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (e, v) => e.courseId === v }, { key: 'state', label: 'Progress state', all: 'Any state', options: () => RV.opt.list(['Not Started', 'In Progress', 'Completed']), match: (e, v) => e.state === v }],
        columns: [{ key: 'st', label: 'Learner', sort: (e) => RV.name('students', e.studentId), render: (e) => UI.person(RV.name('students', e.studentId), RV.name('institutes', RV.get('students', e.studentId).instituteId, 'code') + ' · ' + RV.name('batches', e.batchId), 32), text: (e) => RV.name('students', e.studentId) },
          { key: 'course', label: 'Course', sort: (e) => RV.name('courses', e.courseId), render: (e) => `<b>${esc(RV.name('courses', e.courseId, 'code'))}</b><small class="sub">${esc(RV.name('courses', e.courseId))}</small>`, text: (e) => RV.name('courses', e.courseId) },
          { key: 'enrolledOn', label: 'Enrolled', sort: (e) => e.enrolledOn, render: (e) => RV.fmtDate(e.enrolledOn) }, { key: 'progress', label: 'Progress', sort: (e) => e.progress, render: (e) => `<div class="meter-row">${UI.bar(e.progress, e.state === 'Completed' ? 'brass' : '')}<b>${e.progress}%</b></div>`, text: (e) => e.progress },
          { key: 'att', label: 'Attendance', cls: 'num', render: (e) => { const a = RV.attStats(e.studentId, e.courseId).pct; return a == null ? '—' : `<span class="${a < RV.db.settings.minAttendance ? 'txt-bad' : ''}">${a}%</span>`; }, text: (e) => RV.attStats(e.studentId, e.courseId).pct },
          { key: 'score', label: 'Score', cls: 'num', render: (e) => (e.score == null ? '—' : e.score + '%'), text: (e) => e.score }, { key: 'via', label: 'Enrolled via', render: (e) => (e.via === 'Individual' ? UI.badge('Individual', 'violet') : UI.badge('Batch', 'blue')), text: (e) => e.via || 'Batch' }, { key: 'state', label: 'State', render: (e) => UI.badge(e.state), text: (e) => e.state }, { key: 'cert', label: 'Certificate', render: certBadge, text: certText }],
        onOpen: detail, canEditRow: () => false,
        actions: [{ id: 'prog', label: 'Update progress', icon: 'sliders', perm: 'edit', when: (e) => !student, run: (e, dv) => progressModal(e, dv) },
          { id: 'recheck', label: 'Re-check eligibility', icon: 'refresh', perm: 'edit', when: (e) => e.state === 'Completed' && !RV.db.certificates.some((c) => c.enrollmentId === e.id && !['Cancelled', 'Revoked'].includes(c.status)), run: (e, dv) => { const r = RV.certs.onCompletion(e); RV.save(); dv.refresh(); r.ok ? UI.toast('Eligible — certificate request created.') : UI.toast('Still not eligible: ' + (r.reasons || []).join('; '), 'warn'); } }],
        beforeDelete: (e) => (RV.db.certificates.some((c) => c.enrollmentId === e.id) ? 'A certificate record exists for this enrollment — it cannot be removed.' : ''), deleteText: (e) => `Unenrol <b>${esc(RV.name('students', e.studentId))}</b> from <b>${esc(RV.name('courses', e.courseId))}</b>? Attendance history is preserved.`,
        toolbar: [{ label: 'Enrol batch', icon: 'layers', cls: 'primary', perm: ['enrollment', 'create'], run: batchModal }, { label: 'Bulk enrol', icon: 'users', perm: ['enrollment', 'create'], run: bulkModal }, { label: 'Import CSV', icon: 'upload', perm: ['enrollment', 'create'], run: importModal }, { label: 'Clone to batch', icon: 'copy', perm: ['enrollment', 'create'], run: cloneModal }],
        form: { size: 'md', intro: '<p class="muted mb">Enrol <b>one learner</b> in a course — from <b>any batch</b>. Their own batch is not changed. To enrol everyone in a batch, use <b>Enrol batch</b>.</p>', fields: [{ type: 'section', label: 'Find the learner' }, { key: 'inst', label: 'Institute', type: 'select', blank: 'All institutes', options: RV.opt.institutes }, { key: 'batch', label: 'Batch', type: 'select', blank: 'Any batch', dependsOn: ['inst'], options: (v) => RV.vis.batches().filter((b) => !v.inst || b.instituteId === v.inst).map((b) => ({ v: b.id, l: b.name })) }, { key: 'studentId', label: 'Learner', type: 'select', required: true, span: 2, dependsOn: ['inst', 'batch'], options: (v) => RV.vis.students().filter((s) => s.status === 'Active' && (!v.inst || s.instituteId === v.inst) && (!v.batch || s.batchId === v.batch)).map((s) => ({ v: s.id, l: s.name + ' · ' + RV.name('batches', s.batchId) })) }, { type: 'section', label: 'Course' }, { key: 'courseId', label: 'Course (Published only)', type: 'select', required: true, span: 2, options: () => RV.opt.allCourses(true) }],
          save: (v) => { const r = RV.enroll(v.studentId, v.courseId, false, 'Individual'); return r.error ? r.error : r.enrollment; } } });
    }
  };
})();
