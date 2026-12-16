/* Rivan EduSphere POC — Batches (sub-menu of Institute Management): schedule, seats, mentor, participating institutes, courses */
(function () {
  'use strict';
  const RV = window.RV, UI = RV.ui, esc = RV.esc, ic = RV.icon;
  const STATUSES = ['Upcoming', 'In progress', 'Closed'];
  const me = () => RV.me();
  const stuOf = (b) => RV.db.students.filter((s) => s.batchId === b.id);
  const seatsOf = (b) => b.seats || Math.max(60, stuOf(b).length);
  const statusOf = (b) => { if (b.status) return b.status; const t = RV.today(); return t < b.start ? 'Upcoming' : t > b.end ? 'Closed' : 'In progress'; };
  const tone = (s) => (s === 'In progress' ? 'green' : s === 'Upcoming' ? 'blue' : 'gray');
  const orgIdsOf = (b) => (b.orgIds && b.orgIds.length ? b.orgIds : [b.instituteId]);
  const orgsText = (b, f) => orgIdsOf(b).map((i) => RV.name('institutes', i, f)).join(', ');
  const courseNames = (b) => (b.courseIds || []).map((c) => RV.name('courses', c, 'code')).join(', ') || '—';
  const nextId = () => 'B' + String(RV.db.batches.reduce((m, b) => Math.max(m, parseInt(b.id.slice(1), 10) || 0), 0) + 1).padStart(2, '0');
  const own = (b) => me().role !== 'institute' || RV.batchIn(b, me().instituteId);
  const mentorsOf = (b) => (b.mentors != null ? b.mentors : b.mentorId ? 1 : 0);
  const timing = (b) => (b.startTime && b.endTime ? b.startTime + ' – ' + b.endTime : '—');
  const dur = (b) => `${RV.fmtDate(b.start)} – ${RV.fmtDate(b.end)}`;

  /* every student in the batch is enrolled in each mapped course automatically */
  function autoEnrol(b) {
    let n = 0; stuOf(b).forEach((s) => (b.courseIds || []).forEach((cid) => { const r = RV.enroll(s.id, cid, true); if (r.enrollment) n++; }));
    return n;
  }

  /* batch details: duration, seats, students, mentor, courses, institutes */
  function detail(b, dv) {
    const st = stuOf(b); const s = statusOf(b);
    const canE = RV.can('batches', 'edit') && own(b); const canD = RV.can('batches', 'delete') && own(b);
    UI.modal({ title: 'Batch details', subtitle: esc(b.id), size: 'lg',
      body: `<div class="inst-head"><h3 style="margin:0">${esc(b.name)}</h3>${UI.badge(s, tone(s))}</div>
      ${UI.kv([['Duration', dur(b)], ['Batch timing', timing(b)], ['Seats', seatsOf(b)], ['Students assigned', st.length], ['Mentors', mentorsOf(b) + (b.mentorId ? ' · lead: ' + esc(RV.name('users', b.mentorId)) : '')]])}
      <div class="sec-t">Courses</div>
      ${(b.courseIds || []).length ? `<div class="logo-list">${b.courseIds.map((c) => `<div class="logo-row"><div class="lr-m"><b>${esc(RV.name('courses', c))}</b><small>All ${st.length} student(s) enrolled</small></div></div>`).join('')}</div>` : '<p class="muted">No course is mapped to this batch yet.</p>'}
      <div class="sec-t">Institutes</div>
      ${b.orgIds && b.orgIds.length ? '' : ''}
      <div class="logo-list">${orgIdsOf(b).map((i) => { const o = RV.get('institutes', i); return o ? `<div class="logo-row">${RV.logoHtml(RV.activeLogo(o), 38)}<div class="lr-m"><b>${esc(o.name)}</b><small>${esc(o.city)}</small></div></div>` : ''; }).join('')}</div>`,
      footer: [{ label: 'Close', cls: 'ghost' }]
        .concat(canD ? [{ label: 'Delete', cls: 'soft-danger', icon: 'trash', close: true, onClick: () => { setTimeout(() => dv.del(b), 80); } }] : [])
        .concat(canE ? [{ label: 'Edit', cls: 'brass', icon: 'edit', close: true, onClick: () => { setTimeout(() => dv.openForm(b), 80); } }] : []) });
  }

  function changeStatus(b, dv) {
    const cur = statusOf(b);
    const m = UI.modal({ title: 'Change status', subtitle: esc(b.name), size: 'sm',
      body: '<div class="field"><label>Status</label><select id="bs-v">' + STATUSES.map((x) => '<option ' + (x === cur ? 'selected' : '') + '>' + x + '</option>').join('') + '</select></div>',
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Update status', cls: 'primary', close: false, onClick: () => { const v = RV.$('#bs-v', m.el).value; b.status = v; RV.audit('batches', 'Status changed', b.id + ' → ' + v); RV.save(); UI.toast(b.name + ' is now ' + v + '.'); m.close(); RV.rerender(); } }] });
  }

  RV.modules.batches = {
    render(host) {
      const u = me(); const isInst = u.role === 'institute';
      const list = RV.vis.batches();
      host.innerHTML = UI.head({ num: 3, group: 'Academic Core', title: 'Batches', sub: 'Batch details — schedule, timing, seats, mentors and participating institutes.', actions: UI.scopeNote() }) +
        `<div class="stats" id="b-stats">${[
          UI.stat({ label: 'Batches', value: list.length, icon: 'calendar', tone: 'blue' }),
          `<button class="stat-btn" data-st="In progress">${UI.stat({ label: 'In progress', value: list.filter((b) => statusOf(b) === 'In progress').length, icon: 'clipboard', tone: 'amber' })}</button>`,
          `<button class="stat-btn" data-st="Upcoming">${UI.stat({ label: 'Upcoming', value: list.filter((b) => statusOf(b) === 'Upcoming').length, icon: 'clock', tone: 'green' })}</button>`,
          UI.stat({ label: 'Total seats', value: list.reduce((n, b) => n + seatsOf(b), 0), icon: 'users', tone: 'violet' })].join('')}</div>` +
        '<div id="dv"></div>';
      RV.$('#b-stats', host).addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (!b) return; const sel = RV.$('[data-f="status"]', host); if (sel) { sel.value = sel.value === b.dataset.st ? '' : b.dataset.st; sel.dispatchEvent(new Event('change', { bubbles: true })); } });
      UI.dataView(RV.$('#dv', host), {
        mod: 'batches', entity: 'batches', noun: 'batch', addLabel: 'Add batch', exportName: 'batches', searchPlaceholder: 'Filter by batch name, ID, institute or course…', sort: 'name',
        rows: () => RV.vis.batches(), search: (b) => [b.name, b.id, orgsText(b, 'name'), courseNames(b), RV.name('users', b.mentorId)].join(' '),
        filters: [{ key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(STATUSES), match: (b, v) => statusOf(b) === v },
          { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.institutes, match: (b, v) => RV.batchIn(b, v) },
          { key: 'course', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (b, v) => (b.courseIds || []).includes(v) }],
        columns: [
          { key: 'name', label: 'Batch', sort: (b) => b.name, render: (b) => `<div class="person"><div class="avatar" style="width:38px;height:38px;display:grid;place-items:center;border-radius:12px;background:linear-gradient(135deg,#0b2a66,#1768c4);color:#fff">${ic('calendar', 18)}</div><div><b>${esc(b.name)}</b><small>${esc(b.id)}</small></div></div>`, text: (b) => b.name },
          { key: 'dur', label: 'Duration', sort: (b) => b.start, render: (b) => esc(dur(b)) + '<small class="sub">' + esc(timing(b)) + '</small>', text: (b) => dur(b) + ' ' + timing(b) },
          { key: 'seats', label: 'Seats', cls: 'num', sort: (b) => seatsOf(b), render: (b) => seatsOf(b), text: (b) => seatsOf(b) },
          { key: 'students', label: 'Students', cls: 'num', sort: (b) => stuOf(b).length, render: (b) => { const f = stuOf(b).length, t = seatsOf(b), p = Math.round(f / t * 100); return `<div class="meter-row">${UI.bar(p, p >= 100 ? 'bad' : '')}<b>${f}</b></div>`; }, text: (b) => stuOf(b).length },
          { key: 'mentor', label: 'Mentors', cls: 'num', sort: (b) => mentorsOf(b), render: (b) => mentorsOf(b) + (b.mentorId ? '<small class="sub">' + esc(RV.name('users', b.mentorId)) + '</small>' : ''), text: (b) => mentorsOf(b) },
          { key: 'orgs', label: 'Institutes', render: (b) => esc(orgsText(b, 'code')) + `<small class="sub">${orgIdsOf(b).length} institute(s)</small>`, text: (b) => orgsText(b, 'name') },
          { key: 'courses', label: 'Courses', render: (b) => esc(courseNames(b)) + `<small class="sub">${(b.courseIds || []).length} course(s)</small>`, text: (b) => courseNames(b) },
          { key: 'status', label: 'Status', sort: (b) => statusOf(b), render: (b) => UI.badge(statusOf(b), tone(statusOf(b))), text: (b) => statusOf(b) }],
        actions: [{ id: 'status', label: 'Change status', icon: 'sliders', perm: ['batches', 'edit'], when: own, run: (b, d) => changeStatus(b, d) }],
        onOpen: (b, d) => detail(b, d), canEditRow: own, canDeleteRow: own,
        beforeDelete: (b) => (stuOf(b).length ? `${stuOf(b).length} student(s) are in ${b.name} — move them first.` : RV.db.sessions.some((s) => s.batchId === b.id) ? 'Batch has attendance sessions — set it to Closed instead of deleting.' : ''),
        form: { size: 'lg', subtitle: 'Schedule, timing, seats, mentors and participating institutes',
          defaults: () => ({ status: 'Upcoming', seats: 60, mentors: 1, startTime: '09:00', endTime: '13:00', orgIds: isInst ? [u.instituteId] : [] }),
          toForm: (v, rec) => { if (rec && v.mentors == null) v.mentors = mentorsOf(rec); if (rec && !v.startTime) { v.startTime = '09:00'; v.endTime = '13:00'; } if (rec && !(v.orgIds && v.orgIds.length)) v.orgIds = [rec.instituteId]; },
          fields: (rec) => [{ type: 'section', label: 'Schedule' }, { key: 'name', label: 'Batch name', required: true, span: 2 },
            { key: 'start', label: 'Start date', type: 'date', required: true }, { key: 'end', label: 'End date', type: 'date', required: true },
            { key: 'startTime', label: 'Batch start time', type: 'time', required: true }, { key: 'endTime', label: 'Batch end time', type: 'time', required: true },
            { type: 'section', label: 'Capacity' }, { key: 'seats', label: 'Seats', type: 'number', required: true, min: 1, max: 1000, hint: rec && stuOf(rec).length ? `Not below ${stuOf(rec).length} placed student(s)` : '' },
            { key: 'mentors', label: 'Mentors count', type: 'number', required: true, min: 0, max: 100 },
            { key: 'status', label: 'Status', type: 'select', noBlank: true, options: () => RV.opt.list(STATUSES) },
            { type: 'section', label: 'Participating institutes' }, { key: 'orgIds', label: 'Institutes taking part', type: 'multi', span: 2, selectAll: !isInst, options: () => (isInst ? RV.opt.institutes() : RV.opt.allInstitutes()), required: true },
            { type: 'section', label: 'Courses' }, { key: 'courseIds', label: 'Mapped courses', type: 'multi', span: 2, selectAll: true, options: () => RV.opt.allCourses(), hint: 'Every student in this batch is enrolled in the ticked courses automatically.' }],
          validate: (v, rec) => {
            if (RV.db.batches.some((b) => b.name.trim().toLowerCase() === v.name.trim().toLowerCase() && (!rec || b.id !== rec.id))) return `A batch named "${v.name.trim()}" already exists.`;
            if (v.endTime <= v.startTime) return 'Batch end time must be after the start time.';
            if (v.end <= v.start) return 'End date must be after the start date.';
            if (rec && v.seats < stuOf(rec).length) return `Seats cannot be below the ${stuOf(rec).length} students already placed.`;
            if (!(v.orgIds && v.orgIds.length) && !isInst) return 'Tick at least one participating institute.';
            return '';
          },
          save: (v, rec) => {
            v.name = v.name.trim(); v.courseIds = v.courseIds || []; v.orgIds = isInst ? [u.instituteId] : v.orgIds;
            v.instituteId = rec && v.orgIds.includes(rec.instituteId) ? rec.instituteId : v.orgIds[0];
            const r = rec || { id: nextId() }; Object.assign(r, v); if (!rec) RV.db.batches.push(r);
            if (r.mentorId) v.courseIds.forEach((cid) => { const c = RV.get('courses', cid); if (c && !c.mentorIds.includes(r.mentorId)) c.mentorIds.push(r.mentorId); });
            const n = autoEnrol(r);
            RV.feed('enrollment', `Batch ${r.name} ${rec ? 'updated' : 'created'}${n ? ' · ' + n + ' enrolment(s) added' : ''}`, { roles: ['admin'], instituteId: r.instituteId, batchId: r.id });
            return r;
          } },
        afterSave: () => RV.rerender()
      });
    }
  };
})();
