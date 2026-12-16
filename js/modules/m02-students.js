/* Module 2 — Student Management */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  /* prior-qualification choices — shared by the student form and the counselling forms */
  RV.QUALIFICATIONS = ['B.Sc. Nursing', 'GNM Diploma', '10+2 Science', '10+2 Arts', 'B.Sc. Life Sciences', 'DMLT', 'ANM Certificate', 'B.Pharm', 'Other'];
  const STATUS = ['Active', 'Suspended', 'Inactive'];
  const tempPass = () => RV.DEFAULT_TEMP;
  const newId = () => { const S = RV.db.settings; RV.db.seq.studentNo = (RV.db.seq.studentNo || 0) + 1; return S.idFormat.replace('{YYYY}', new Date().getFullYear()).replace(/\{(#+)\}/, (m, h) => String(RV.db.seq.studentNo).padStart(h.length, '0')); };
  const photo = (s, size) => (s.photo ? `<img class="logo-img" style="width:${size}px;height:${size}px;border-radius:50%" src="${s.photo}" alt="">` : UI.avatar(s.name, size));

  RV.createStudent = (v) => {
    const rec = Object.assign({ id: newId(), status: 'Active', createdOn: RV.today(), photo: null }, v);
    const pw = tempPass(); RV.db.students.push(rec);
    RV.db.users.push({ id: 'U-' + rec.id, name: rec.name, email: rec.email, role: 'student', studentId: rec.id, instituteId: rec.instituteId, status: 'Active', createdOn: RV.today(), tempPass: pw, mustChange: true });
    RV.feed('enrollment', `New student ${rec.name} added to ${RV.name('batches', rec.batchId)}`, { roles: ['admin', 'institute', 'mentor'], instituteId: rec.instituteId, batchId: rec.batchId });
    return { rec, pw };
  };
  RV.showCredentials = (rec, pw) => UI.modal({ title: 'Login credentials generated', subtitle: 'Shown once — share securely with the learner.', size: 'sm',
    body: `<div class="cred">${UI.kv([['Student ID', `<b>${esc(rec.id)}</b>`], ['Username', esc(rec.email)], ['Temporary password', `<code class="pw">${esc(pw)}</code>`]])}</div><p class="muted" style="margin-top:12px;font-size:12.5px">The learner will be asked to change the password on first sign-in. (POC: password is informational only.)</p>`, footer: [{ label: 'Done', cls: 'primary' }] });

  function setStatus(s, dv) {
    const m = UI.modal({ title: 'Lifecycle status — ' + esc(s.name), size: 'sm', persistent: true,
      body: `<div class="radio-cards">${STATUS.map((x) => `<label class="radio-card ${x === s.status ? 'on' : ''}"><input type="radio" name="stt" value="${x}" ${x === s.status ? 'checked' : ''}><div><b>${x}</b><small>${{ Active: 'Can sign in, attend sessions, join chat channels.', Suspended: 'Login & chat blocked temporarily. Records preserved.', Inactive: 'Login blocked and chat access revoked immediately. Academic & attendance history preserved.' }[x]}</small></div></label>`).join('')}</div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Apply status', cls: 'primary', close: false, onClick: (api) => {
        const v = RV.$('input[name=stt]:checked', api.el).value; if (v === s.status) { api.close(); return false; }
        s.status = v; RV.audit('students', 'Status changed', `${s.id} → ${v}`); RV.feed('enrollment', `${s.name} marked ${v}`, { roles: ['admin', 'institute'], instituteId: s.instituteId });
        RV.save(); UI.toast(v === 'Active' ? 'Student re-activated.' : `Student ${v.toLowerCase()} — login blocked & chat access revoked; records preserved.`, v === 'Active' ? 'ok' : 'warn'); dv && dv.refresh(); api.close(); UI.closeAll(); if (dv) dv.refresh(); } }],
      onMount: (api) => api.body.addEventListener('change', () => RV.$$('.radio-card', api.body).forEach((c) => c.classList.toggle('on', RV.$('input', c).checked))) });
  }

  /* donut gauge: pct 0-100 (null = empty ring), centre text, caption, colour key */
  const donut = (pct, centre, caption, tone) => { const r = 30, c = 2 * Math.PI * r, v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    return `<div class="dn t-${tone}"><svg viewBox="0 0 80 80" role="img" aria-label="${esc(caption)} ${esc(centre)}"><circle class="dn-bg" cx="40" cy="40" r="${r}"/><circle class="dn-fg" cx="40" cy="40" r="${r}" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 40 40)"/></svg><b>${esc(centre)}</b><small>${esc(caption)}</small></div>`; };

  /* a student edits only their own contact details (identity, institute and batch stay under admin control) */
  function editSelf(s, after) {
    UI.formModal({ title: 'Edit my profile', subtitle: 'Name, institute and batch are managed by your institute.', size: 'md', submit: 'Save changes',
      values: { mobile: s.mobile, address: s.address || '', about: s.about || '', photo: s.photo || null },
      fields: [{ key: 'mobile', label: 'Mobile', type: 'tel', required: true }, { key: 'address', label: 'Address' }, { key: 'about', label: 'About me', type: 'textarea', span: 2 }, { key: 'photo', label: 'Profile photo', type: 'file', span: 2, current: s.photo, hint: 'PNG/JPG, max 400 KB.' }],
      validate: (v) => (/^[+\d][\d\s-]{6,}$/.test(String(v.mobile).trim()) ? '' : 'Enter a valid mobile number.'),
      onSubmit: (v) => { s.mobile = v.mobile.trim(); s.address = v.address; s.about = v.about; if (v.photo !== undefined) s.photo = v.photo; RV.audit('students', 'Profile updated by student', s.id); RV.save(); UI.toast('Profile updated.'); after(); } });
  }

  function profile(s, dv, pageHost) {
    const enr = RV.db.enrollments.filter((e) => e.studentId === s.id); const certs = RV.db.certificates.filter((c) => c.studentId === s.id); const att = RV.attStats(s.id);
    const inst = RV.get('institutes', s.instituteId) || {}; const canEdit = RV.can('students', 'edit');
    const subs = RV.db.submissions.filter((x) => x.studentId === s.id && x.status !== 'Superseded').sort((p, q) => (q.at || '').localeCompare(p.at || ''));
    const scores = enr.filter((e) => e.score != null).map((e) => e.score); const avg = scores.length ? Math.round(scores.reduce((p, q) => p + q, 0) / scores.length) : null;
    const ok = s.status === 'Active';
    const sessions = RV.db.sessions.filter((x) => x.records && x.records[s.id]).sort((p, q) => q.date.localeCompare(p.date));
    const SL = { P: ['Present', 'green'], A: ['Absent', 'red'], L: ['Late', 'amber'], E: ['Excused', 'blue'] };
    let tabsApi = null;
    const tabsDef = [
      { id: 'ov', label: 'Overview', icon: 'user', render: (p) => { p.innerHTML = `<div class="sec-t">Personal & contact</div>${UI.kv([['About me', esc(s.about || '—')], ['Gender', esc(s.gender)], ['Date of birth', RV.fmtDate(s.dob)], ['Mobile', esc(s.mobile)], ['Email / username', esc(s.email)], ['Prior qualification', esc(s.qualification)], ['Address', esc(s.address)]])}
        <div class="sec-t">Placement</div>${UI.kv([['Institute', esc(inst.name || '—')], ['Batch', esc(RV.name('batches', s.batchId))], ['Joined', RV.fmtDate(s.createdOn)]])}
        <div class="sec-t">Access</div><div class="access-box"><div>${ic('lock', 15)} Login <b class="${ok ? 'ok' : 'bad'}">${ok ? 'Allowed' : 'Blocked'}</b></div><div>${ic('chat', 15)} Chat access <b class="${ok ? 'ok' : 'bad'}">${ok ? 'Granted' : 'Revoked'}</b></div><div>${ic('file', 15)} Records <b class="ok">Preserved</b></div></div>`; } },
      { id: 'crs', label: 'Courses (' + enr.length + ')', icon: 'book', render: (p) => { p.innerHTML = enr.length ? `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr><th>Course</th><th>Via</th><th>Progress</th><th>Attendance</th><th>Score</th><th>State</th></tr></thead><tbody>${enr.map((e) => { const a = RV.attStats(s.id, e.courseId).pct; return `<tr><td data-label="Course"><b>${esc(RV.name('courses', e.courseId))}</b><small class="sub">Enrolled ${RV.fmtDate(e.enrolledOn)}</small></td><td data-label="Via">${UI.badge(e.via === 'Individual' ? 'Individual' : 'Batch', e.via === 'Individual' ? 'violet' : 'blue')}</td><td data-label="Progress" style="min-width:130px"><div class="meter-row">${UI.bar(e.progress || 0)}<b>${e.progress || 0}%</b></div></td><td data-label="Attendance">${a == null ? '—' : a + '%'}</td><td data-label="Score">${e.score == null ? '—' : e.score + '%'}</td><td data-label="State">${UI.badge(e.state)}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('book', 'Not enrolled yet', 'Enrol this student from the Courses page.'); } },
      ...(RV.studentFees && (RV.can('accounts', 'view') || (RV.role() === 'student' && RV.me().studentId === s.id)) ? [{ id: 'fee', label: 'Fees & receipts', icon: 'wallet', render: (p) => RV.studentFees.profilePanel(p, s) }] : []),
      { id: 'att', label: 'Attendance', icon: 'check', render: (p) => { const low = att.pct != null && att.pct < RV.db.settings.minAttendance;
        p.innerHTML = `<div class="stats pn-stats"><div class="stat ${low ? 'red' : 'green'}"><div class="stat-v">${att.pct == null ? '—' : att.pct + '%'}</div><div class="stat-l">Overall</div><div class="stat-s">min ${RV.db.settings.minAttendance}%</div></div><div class="stat blue"><div class="stat-v">${att.present}</div><div class="stat-l">Present</div></div><div class="stat amber"><div class="stat-v">${att.total - att.present}</div><div class="stat-l">Missed</div></div><div class="stat"><div class="stat-v">${att.total}</div><div class="stat-l">Sessions</div></div></div>
        <div class="sec-t">By course</div>${enr.length ? enr.map((e) => { const a = RV.attStats(s.id, e.courseId); return `<div class="stu-bar"><span>${esc(RV.name('courses', e.courseId))}</span><div class="meter-row">${UI.bar(a.pct || 0, a.pct != null && a.pct < RV.db.settings.minAttendance ? 'bad' : '')}<b>${a.pct == null ? '—' : a.pct + '%'}</b></div></div>`; }).join('') : '<p class="muted">No enrollments.</p>'}
        <div class="sec-t">Recent sessions</div>${sessions.length ? `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr><th>Date</th><th>Course</th><th>Topic</th><th>Status</th></tr></thead><tbody>${sessions.slice(0, 8).map((x) => { const r = x.records[s.id]; const l = SL[r.s] || [r.s, '']; return `<tr><td data-label="Date">${RV.fmtDate(x.date)}</td><td data-label="Course">${esc(RV.name('courses', x.courseId))}</td><td data-label="Topic">${esc(x.topic || '—')}</td><td data-label="Status">${UI.badge(l[0], l[1])}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">No sessions recorded.</p>'}`; } },
      { id: 'asm', label: 'Assessments (' + subs.length + ')', icon: 'shield', render: (p) => { p.innerHTML = subs.length ? `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr><th>Activity</th><th>Type</th><th>Course</th><th>Attempt</th><th>Submitted</th><th>Score</th><th>Status</th></tr></thead><tbody>${subs.map((x) => { const a = RV.get('activities', x.activityId) || {}; return `<tr><td data-label="Activity"><b>${esc(a.title || x.activityId)}</b></td><td data-label="Type">${esc(a.type || '—')}</td><td data-label="Course">${esc(RV.name('courses', a.courseId))}</td><td data-label="Attempt">${x.attempt || 1}</td><td data-label="Submitted">${RV.fmtDate((x.at || '').slice(0, 10))}</td><td data-label="Score">${x.score == null ? '—' : x.score + (a.totalMarks ? '/' + a.totalMarks : '')}</td><td data-label="Status">${UI.badge(x.status, UI.tone(x.status))}</td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('file', 'No submissions', 'Assignments, quizzes and assessments the student submits appear here.'); } },
      { id: 'cert', label: 'Certificates (' + enr.length + ')', icon: 'award', render: (p) => {
        if (!enr.length) { p.innerHTML = UI.empty('award', 'No enrolled courses', 'A certificate QR appears for every course the student is enrolled in.'); return; }
        const CS = RV.certScan; const canSet = RV.can('courses', 'edit'); const local = /^(file:|https?:\/\/(localhost|127\.))/i.test(CS.url(enr[0]));
        p.innerHTML = `${local ? `<div class="qr-warn">${ic('alert', 16)}<span>QR links point at <b>${esc(CS.url(enr[0]).split('verify.html')[0])}</b> — a phone cannot open a local file. ${canSet ? 'Enter this app\'s public address:' : 'Ask an admin to set the public app address.'}</span></div>${canSet ? '<div class="qr-url cq-set"><input id="cq-base" placeholder="https://your-domain/app.html"><button class="btn ghost sm" id="cq-apply" type="button">Update</button></div>' : ''}` : ''}
          <p class="muted cq-hint">Scan a QR (or tap it) to see the live certificate status for that course.</p>
          <div class="cq-grid">${enr.map((e) => { const st = CS.state(e), lb = CS.label(st); return `<article class="cq-card"><div class="cq-top"><b title="${esc(RV.name('courses', e.courseId))}">${esc(RV.name('courses', e.courseId))}</b>${UI.badge(lb[0], lb[1])}</div>
            <button type="button" class="cq-qr" data-e="${esc(e.id)}" title="Tap to see the certificate status">${RV.qr.svg(CS.url(e), { margin: 1 })}</button>
            <small class="muted">${st.kind === 'issued' ? esc(st.cert.certNo) : st.kind === 'incomplete' ? 'Progress ' + (e.progress || 0) + '%' : st.kind === 'pending' ? 'Completed — awaiting issue' : esc(st.cert.status)}</small></article>`; }).join('')}</div>`;
        p.onclick = (ev) => { const b = ev.target.closest('[data-e]'); if (b) { CS.open(RV.get('enrollments', b.dataset.e)); return; }
          if (ev.target.closest('#cq-apply')) { const v = RV.$('#cq-base', p).value.trim(); if (!v) return UI.toast('Enter a URL.', 'warn'); RV.db.settings.publicUrl = v; RV.save(); tabsApi.show('cert'); } }; } },
      { id: 'act', label: 'Activity', icon: 'clock', render: (p) => { const lg = RV.db.audit.filter((x) => (x.text || '').includes(s.id) || (x.text || '').includes(s.name)).slice(0, 15); p.innerHTML = lg.length ? `<ul class="stu-log">${lg.map((x) => `<li><b>${esc(x.action)}</b><span>${esc(x.text)}</span><small>${esc(x.user)} · ${esc(String(x.at).replace('T', ' ').slice(0, 16))}</small></li>`).join('')}</ul>` : UI.empty('clock', 'No activity logged', 'Status changes, enrollments and password resets appear here.'); } }
    ];
    if (pageHost) {
      const done = enr.filter((e) => e.state === 'Completed').length; const issued = certs.filter((c) => c.status === 'Issued').length;
      let cur = pageHost._mpTab || 'ov';
      pageHost.innerHTML = `<div class="mp"><section class="mp-hero"><div class="mp-cover"></div><div class="mp-id"><div class="mp-av">${photo(s, 104)}</div><div class="mp-name"><h2>${esc(s.name)}</h2><div class="mp-chips"><span class="pill brass">${esc(s.id)}</span>${UI.badge(s.status)}<span>${ic('book', 14)} ${esc(RV.name('batches', s.batchId))}</span><span>${ic('users', 14)} ${esc(inst.name || '')}</span></div><div class="mp-chips"><span>${ic('phone', 14)} ${esc(s.mobile || '—')}</span><span>${ic('mail', 14)} ${esc(s.email || '—')}</span></div></div>
        <div class="mp-acts"><button type="button" class="btn primary" data-mp="edit">${ic('edit', 15)} Edit my profile</button><button type="button" class="btn ghost" data-mp="pw">${ic('lock', 15)} Change password</button></div></div></section>
        <section class="mp-stats">${[['Courses', enr.length, 'book'], ['Completed', done, 'check'], ['Attendance', att.pct == null ? '—' : att.pct + '%', 'clock'], ['Avg score', avg == null ? '—' : avg + '%', 'award'], ['Certificates', issued, 'shield']].map((x) => `<div class="mp-stat"><span>${ic(x[2], 18)}</span><b>${x[1]}</b><small>${x[0]}</small></div>`).join('')}</section>
        <div class="mp-body"><nav class="mp-nav" role="tablist">${tabsDef.map((t) => `<button type="button" data-t="${t.id}" role="tab">${ic(t.icon, 17)}<span>${esc(t.label)}</span></button>`).join('')}</nav><section class="mp-pane" id="mp-pane"></section></div></div>`;
      const show = (id) => { const t = tabsDef.find((x) => x.id === id) || tabsDef[0]; cur = t.id; pageHost._mpTab = cur; RV.$$('.mp-nav button', pageHost).forEach((b) => b.classList.toggle('on', b.dataset.t === cur)); const p = RV.$('#mp-pane', pageHost); p.innerHTML = ''; p.onclick = null; p.className = 'mp-pane fade'; t.render(p); };
      tabsApi = { show };
      pageHost.onclick = (ev) => { const b = ev.target.closest('[data-t]'); if (b && b.closest('.mp-nav')) { show(b.dataset.t); return; } const a = ev.target.closest('[data-mp]'); if (!a) return; if (a.dataset.mp === 'pw') RV.changePassword(); else editSelf(s, () => profile(s, dv, pageHost)); };
      show(cur); return;
    }
    UI.modal({ title: 'Student profile', subtitle: esc(s.name) + ' · ' + esc(s.id), size: 'xl',
      body: `<div class="stu-prof"><div class="profile-top">${photo(s, 84)}<div class="pt-main"><h2>${esc(s.name)}</h2><div class="row"><span class="pill brass">${esc(s.id)}</span>${UI.badge(s.status)}<span class="muted">${esc(inst.name || '')} · ${esc(RV.name('batches', s.batchId))}</span></div><div class="row stu-chips"><span>${ic('phone', 14)} ${esc(s.mobile || '—')}</span><span>${ic('mail', 14)} ${esc(s.email || '—')}</span></div></div><div class="stu-mini">${donut(enr.length ? Math.round(enr.filter((e) => e.state === 'Completed').length / enr.length * 100) : 0, enr.filter((e) => e.state === 'Completed').length + '/' + enr.length, 'Courses done', 'blue')}${donut(att.pct, att.pct == null ? '—' : att.pct + '%', 'Attendance', att.pct != null && att.pct < RV.db.settings.minAttendance ? 'red' : 'green')}${donut(avg, avg == null ? '—' : avg + '%', 'Avg score', 'violet')}${donut(enr.length ? Math.round(certs.filter((c) => c.status === 'Issued').length / enr.length * 100) : 0, certs.filter((c) => c.status === 'Issued').length + '/' + enr.length, 'Certificates', 'amber')}</div></div>
        <div id="sp-tabs"></div></div>`,
      onMount: (api) => { tabsApi = UI.tabs(RV.$('#sp-tabs', api.el), tabsDef, { key: 'stuprof' }); },
      footer: [{ label: 'Close', cls: 'ghost' }].concat(RV.role() === 'student' && RV.me().studentId === s.id ? [{ label: 'Change password', cls: 'ghost', icon: 'lock', close: false, onClick: () => { RV.changePassword(); return false; } }, { label: 'Edit my profile', cls: 'primary', icon: 'edit', close: false, onClick: () => { editSelf(s, () => { UI.closeAll(); profile(s, dv); if (dv) dv.refresh(); }); return false; } }] : []).concat(canEdit ? [{ label: 'Reset password', cls: 'ghost', icon: 'lock', close: false, onClick: () => { const u = RV.db.users.find((x) => x.studentId === s.id); const pw = tempPass(); if (u) u.tempPass = pw; RV.audit('students', 'Password reset', s.id); RV.save(); RV.showCredentials(s, pw); return false; } }, { label: 'Change status', cls: 'brass', icon: 'shield', close: false, onClick: () => { setStatus(s, dv); return false; } }, { label: 'Edit profile', cls: 'primary', icon: 'edit', onClick: () => setTimeout(() => dv && dv.openForm(s), 200) }] : []) });
  }

  /* card shown in the grid view (as in the ERP customer cards) */
  const card = (s) => { const a = RV.attStats(s.id).pct; const n = RV.db.enrollments.filter((e) => e.studentId === s.id); const sc = n.filter((e) => e.score != null).map((e) => e.score); const avg = sc.length ? Math.round(sc.reduce((p, q) => p + q, 0) / sc.length) : null; const hue = (RV.hash(s.name) % 360 + 360) % 360;
    const low = a != null && a < RV.db.settings.minAttendance;
    return `<div class="sc-banner" style="--h:${hue}"><span class="sc-st ${s.status === 'Active' ? 'on' : ''}">${esc(s.status)}</span></div>
      <div class="sc-av2">${photo(s, 64)}</div>
      <div class="sc-body"><b class="sc-name" title="${esc(s.name)}">${esc(s.name)}</b><span class="sc-sid">${esc(s.id)}</span>
        <div class="sc-lines"><span>${ic('building', 14)}<em>${esc(RV.name('institutes', s.instituteId))}</em></span><span>${ic('layers', 14)}<em>${esc(RV.name('batches', s.batchId))}</em></span><span>${ic('phone', 14)}<em>${esc(s.mobile || '—')}</em></span></div></div>
      <div class="sc-strip"><div><b>${n.length}</b><small>Courses</small></div><div><b class="${low ? 'bad' : ''}">${a == null ? '—' : a + '%'}</b><small>Attendance</small></div><div><b>${avg == null ? '—' : avg + '%'}</b><small>Avg score</small></div></div>`; };

  const fields = (rec) => [
    { type: 'section', label: 'Identity' },
    { key: 'name', label: 'Full name', required: true, span: 2 },
    { key: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Other'] },
    { key: 'dob', label: 'Date of birth', type: 'date' },
    { type: 'section', label: 'Contact' },
    { key: 'mobile', label: 'Mobile', type: 'tel', required: true }, { key: 'email', label: 'Email (login username)', type: 'email', required: true },
    { key: 'address', label: 'Address', span: 2 },
    { type: 'section', label: 'Academic placement' },
    { key: 'instituteId', label: 'Partner institute', type: 'select', required: true, options: () => RV.opt.institutes() },
    { key: 'batchId', label: 'Batch', type: 'select', required: true, dependsOn: ['instituteId'], options: (v) => RV.opt.allBatches(v.instituteId) },
    { key: 'qualification', label: 'Prior qualification', type: 'select', options: RV.QUALIFICATIONS },
    { key: 'status', label: 'Status', type: 'select', options: STATUS, noBlank: true },
    { key: 'photo', label: 'Profile photo (used for exam ID verification)', type: 'file', span: 2, current: rec ? rec.photo : null, hint: 'PNG/JPG, max 400 KB.' }
  ];

  RV.modules.students = {
    render(host) {
      host.classList.add("stu-page");
      const u = RV.me(); const own = u.role === 'student';
      if (own && u.studentId && RV.get('students', u.studentId)) { host.innerHTML = UI.head({ num: 2, group: 'Academic Core', title: 'My Profile', sub: 'Your learner record, courses, attendance, assessments and certificates.' }) + '<div id="mp-host"></div>'; profile(RV.get('students', u.studentId), null, RV.$('#mp-host', host)); return; }
      host.innerHTML = UI.head({ num: 2, group: 'Academic Core', title: 'Student Management', sub: 'Master learner records linked to institute, batch, enrollment, attendance and certificates.', actions: UI.scopeNote() }) +
        UI.flow(['Admission / Add', 'Auto-generated ID & login', 'Batch assignment', 'Active ⇄ Suspended / Inactive'], -1, 'Workflow') + '<div id="dv"></div>';
      UI.dataView(RV.$('#dv', host), {
        mod: 'students', entity: 'students', noun: 'student', idPrefix: 'RVN-', addLabel: 'Add student', exportName: 'students', searchPlaceholder: 'Search name, ID, mobile, email, institute, batch…',
        rows: () => RV.vis.students(), getId: (r) => r.id, sort: 'name', card: own ? undefined : card, pageSize: own ? 10 : 12,
        stats: own ? () => { const me = RV.me().studentId; const en = RV.db.enrollments.filter((e) => e.studentId === me); const at = RV.attStats(me).pct; const sc = en.filter((e) => e.score != null).map((e) => e.score); return [{ label: 'Courses', value: en.length, icon: 'book', tone: 'blue', sub: en.filter((e) => e.state === 'Completed').length + ' completed' }, { label: 'Attendance', value: at == null ? '—' : at + '%', icon: 'check', tone: 'green', sub: 'Minimum ' + RV.db.settings.minAttendance + '%' }, { label: 'Average score', value: sc.length ? Math.round(sc.reduce((p, q) => p + q, 0) / sc.length) + '%' : '—', icon: 'award', tone: 'amber' }, { label: 'Certificates', value: RV.db.certificates.filter((c) => c.studentId === me && c.status === 'Issued').length, icon: 'award', tone: '', sub: 'Issued' }]; } : undefined,
        search: (s) => [s.name, s.id, s.mobile, s.email, RV.name('institutes', s.instituteId), RV.name('batches', s.batchId), s.qualification].join(' '),
        filters: [
          { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.institutes, match: (s, v) => s.instituteId === v },
          { key: 'batch', label: 'Batch', all: 'All batches', options: () => RV.opt.batches(), match: (s, v) => s.batchId === v },
          { key: 'course', label: 'Course', all: 'All courses', options: RV.opt.courses, match: (s, v) => RV.db.enrollments.some((e) => e.studentId === s.id && e.courseId === v) },
          { key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(STATUS), match: (s, v) => s.status === v }],
        columns: [
          { key: 'name', label: 'Student', sort: (s) => s.name, render: (s) => `<div class="person">${photo(s, 36)}<div><b>${esc(s.name)}</b><small>${esc(s.id)}</small></div></div>`, text: (s) => s.name },
          { key: 'inst', label: 'Institute', render: (s) => esc(RV.name('institutes', s.instituteId, 'code')) + `<small class="sub">${esc(RV.name('institutes', s.instituteId))}</small>`, text: (s) => RV.name('institutes', s.instituteId) },
          { key: 'batch', label: 'Batch', render: (s) => esc(RV.name('batches', s.batchId)), text: (s) => RV.name('batches', s.batchId) },
          { key: 'qualification', label: 'Qualification' },
          { key: 'mobile', label: 'Contact', render: (s) => `${esc(s.mobile)}<small class="sub">${esc(s.email)}</small>`, text: (s) => s.mobile + ' / ' + s.email },
          { key: 'att', label: 'Attendance', sort: (s) => RV.attStats(s.id).pct || 0, render: (s) => { const a = RV.attStats(s.id).pct; return a == null ? '—' : `<div class="meter-row">${UI.bar(a, a < RV.db.settings.minAttendance ? 'bad' : '')}<b>${a}%</b></div>`; }, text: (s) => RV.attStats(s.id).pct },
          { key: 'status', label: 'Status', sort: (s) => s.status, render: (s) => UI.badge(s.status), text: (s) => s.status }],
        onOpen: (s, dv) => profile(s, dv),
        actions: [{ id: 'status', label: 'Change status', icon: 'shield', perm: 'edit', run: (s, dv) => setStatus(s, dv) }],
        canEditRow: () => !own, deletable: !own,
        beforeDelete: (s) => (RV.db.enrollments.some((e) => e.studentId === s.id) ? 'Cannot delete a student with academic history. Set status to Inactive instead — records are preserved.' : ''),
        onDelete: (s) => { RV.db.students.splice(RV.db.students.indexOf(s), 1); RV.db.users = RV.db.users.filter((x) => x.studentId !== s.id); },
        form: { fields, size: 'lg',
          defaults: () => ({ status: 'Active', gender: 'Female', instituteId: u.role === 'institute' ? u.instituteId : '' }),
          validate: (v, rec) => (RV.db.students.some((x) => x.email.toLowerCase() === v.email.toLowerCase() && (!rec || x.id !== rec.id)) ? 'A student with this email already exists.' : ''),
          save: (v, rec) => {
            if (rec) { Object.assign(rec, v); const us = RV.db.users.find((x) => x.studentId === rec.id); if (us) Object.assign(us, { name: v.name, email: v.email, instituteId: v.instituteId }); return rec; }
            const r = RV.createStudent(v); r.rec._pw = r.pw; return r.rec;
          } },
        afterSave: (rec, isNew) => { if (isNew && rec._pw) { const pw = rec._pw; delete rec._pw; RV.save(); setTimeout(() => RV.showCredentials(rec, pw), 250); } }
      });
    }
  };
})();
