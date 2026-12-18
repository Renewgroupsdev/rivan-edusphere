/* Module 6b — Daily attendance (check in / out, breaks, register, monthly summary) for students, mentors, admins and super admin */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const LATE_AFTER = 9 * 60 + 45;   /* shift 9:30 + 15 min grace */
  const HALF_BELOW = 4;             /* worked hours under this = half day */
  const BREAKS = ['Morning Break', 'Lunch', 'Evening Break'];
  const TONE = { Present: 'green', Late: 'amber', 'Half Day': 'amber', 'On Leave': 'blue', Holiday: 'gray', Absent: 'red', 'Not Marked': 'gray' };
  const p2 = (n) => String(n).padStart(2, '0');
  const P = () => (RV.db.punches = RV.db.punches || []);
  const nowS = () => { const d = new Date(); return RV.iso(d) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); };
  const tm = (s) => (s ? new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—');
  const hrs = (h) => { if (!h) return '—'; const m = Math.round(h * 60); return Math.floor(m / 60) + 'h ' + p2(m % 60) + 'm'; };
  const mins = (m) => (m ? (m >= 60 ? Math.floor(m / 60) + 'h ' + p2(m % 60) + 'm' : m + ' min') : '—');
  const worked = (r, now) => (r && r.checkIn ? Math.max(0, ((r.checkOut ? new Date(r.checkOut) : now ? new Date(now) : null) - new Date(r.checkIn)) / 3600000) || 0 : 0);
  const brMin = (b, now) => Math.max(0, Math.round(((b.end ? new Date(b.end) : new Date(now || Date.now())) - new Date(b.start)) / 60000));
  const netHrs = (r) => Math.max(0, worked(r) - (r.breaks || []).reduce((s, b) => s + brMin(b) / 60, 0));
  const rec = (key, date) => P().find((x) => x.key === key && x.date === date);
  const isSunday = (d) => new Date(d + 'T00:00').getDay() === 0;
  const dayLabel = (d) => new Date(d + 'T00:00').toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

  function statusOf(r, date) {
    if (r && r.leave) return r.leave;
    if (r && r.checkIn) { const d = new Date(r.checkIn); if (r.checkOut && worked(r) < HALF_BELOW) return 'Half Day'; return d.getHours() * 60 + d.getMinutes() > LATE_AFTER ? 'Late' : 'Present'; }
    if (isSunday(date)) return 'Holiday';
    return date === RV.today() ? 'Not Marked' : 'Absent';
  }

  /* ---------- who is on the register ---------- */
  const everyone = () => RV.db.users.filter((u) => ['admin', 'mentor', 'telecaller', 'counsellor'].includes(u.role) && u.status !== 'Suspended').map((u) => ({ key: 'U:' + u.id, name: u.name, sub: RV.roleLabel(u), kind: 'Staff' }))
    .concat(RV.db.students.map((s) => ({ key: 'S:' + s.id, name: s.name, sub: RV.name('batches', s.batchId), kind: 'Student', batchId: s.batchId })));
  const myKey = () => { const s = RV.myStudent(); return s ? 'S:' + s.id : 'U:' + RV.me().id; };
  /* super admin, admin and institute do not punch — they only see registers and reports */
  const canPunch = () => ['mentor', 'student', 'telecaller', 'counsellor'].includes(RV.role());
  function people() {
    const r = RV.role(); const ids = RV.vis.studentIds(); const mk = myKey();
    return everyone().filter((p) => (p.kind === 'Student' ? ids.has(p.key.slice(2)) : r === 'admin' || p.key === mk));
  }
  const person = (key) => everyone().find((p) => p.key === key) || { key, name: key, sub: '', kind: '' };

  /* ---------- demo history, created once ---------- */
  function seed() {
    if (RV.db.punchSeeded) return; RV.db.punchSeeded = true; const today = RV.today();
    everyone().forEach((p) => {
      for (let i = 1; i <= 24; i++) {
        const date = RV.addDays(today, -i); if (isSunday(date)) continue; const h = RV.hash(p.key + date) % 100;
        if (h < 7) continue;
        if (h < 12) { P().push({ id: 'AT' + P().length, key: p.key, date, leave: 'On Leave', breaks: [] }); continue; }
        const half = h < 17; const inM = 9 * 60 + 12 + (RV.hash(date + p.key) % 50); const outM = half ? 13 * 60 + 30 : 17 * 60 + 30 + (RV.hash(p.key + 'o' + date) % 60);
        const at = (m) => date + 'T' + p2(Math.floor(m / 60)) + ':' + p2(m % 60) + ':00';
        P().push({ id: 'AT' + P().length, key: p.key, date, checkIn: at(inM), checkOut: at(outM), source: 'Web', breaks: half ? [] : [{ type: 'Morning Break', start: at(11 * 60), end: at(11 * 60 + 10) }, { type: 'Lunch', start: at(13 * 60), end: at(13 * 60 + 30 + (h % 15)) }, { type: 'Evening Break', start: at(16 * 60), end: at(16 * 60 + 10) }] });
      }
    });
    RV.save();
  }

  /* ---------- month numbers for one person ---------- */
  function tally(key, from, to) {
    const t = { Present: 0, Late: 0, 'Half Day': 0, Absent: 0, 'On Leave': 0, hours: 0, days: 0 }; const today = RV.today(); const end = to > today ? today : to;
    for (let d = from; d <= end; d = RV.addDays(d, 1)) {
      const r = rec(key, d); if (!r && (isSunday(d) || d === today)) continue; const s = statusOf(r, d); if (t[s] != null) t[s]++; if (r && r.checkIn) { t.hours += worked(r); t.days++; }
    }
    return t;
  }

  /* ---------- My day ---------- */
  function myDay(panel) {
    seed(); const key = myKey(); const me = person(key); let timer;
    const today = RV.today(); const month = today.slice(0, 7);
    const draw = () => {
      const r = rec(key, today); const open = r && (r.breaks || []).find((b) => !b.end); const st = statusOf(r, today);
      const t = tally(key, month + '-01', today);
      const brBtns = BREAKS.map((b) => { const done = r && (r.breaks || []).find((x) => x.type === b && x.end); const run = open && open.type === b;
        if (run) return `<button class="btn warn" data-brk-end>${ic('check', 15)} End ${esc(b)} <small data-live-br>${brMin(open) + ' min'}</small></button>`;
        if (done) return `<span class="pn-done">${esc(b)} · ${mins(brMin(done))}</span>`;
        return `<button class="btn ghost" data-brk="${esc(b)}" ${!r || !r.checkIn || r.checkOut || open ? 'disabled' : ''}>${ic('clock', 15)} Start ${esc(b)}</button>`; }).join('');
      panel.innerHTML = `<div class="pn-card"><div class="pn-top"><div class="pn-clock"><b data-clock>—</b><small>${esc(dayLabel(today))} · Shift 9:30 AM · 15 min grace</small></div><div class="pn-who">${UI.person(me.name, me.sub, 40)}</div></div>
        <div class="pn-state">${UI.badge(st, TONE[st] || 'gray')}<span>${r && r.checkIn ? 'Checked in at <b>' + tm(r.checkIn) + '</b>' : 'You have not checked in today.'}${r && r.checkOut ? ' · out at <b>' + tm(r.checkOut) + '</b>' : ''}</span></div>
        <div class="pn-kpi"><div><small>Worked</small><b data-worked>${r && r.checkIn ? hrs(worked(r, Date.now())) : '—'}</b></div><div><small>Break time</small><b>${mins((r && r.breaks || []).reduce((s, b) => s + brMin(b), 0))}</b></div><div><small>Net</small><b>${r && r.checkIn ? hrs(Math.max(0, worked(r, Date.now()) - ((r.breaks || []).reduce((s, b) => s + brMin(b), 0) / 60))) : '—'}</b></div></div>
        <div class="pn-actions">${!r || !r.checkIn ? `<button class="btn primary lg" data-in>${ic('arrow', 17)} Check in</button>` : r.checkOut ? `<span class="pn-done">${ic('check', 15)} Day complete — checked out at ${tm(r.checkOut)}</span>` : `<button class="btn danger lg" data-out>${ic('x', 17)} Check out</button>`}<button class="btn ghost" data-absent>${ic('calendar', 15)} Report absence</button></div>
        ${r && r.checkIn && !r.checkOut ? `<div class="pn-breaks"><small>Breaks — one each per day</small><div class="pn-brow">${brBtns}</div></div>` : ''}</div>
        <div class="stats pn-stats"><div class="stat green"><div class="stat-v">${t.Present}</div><div class="stat-l">Present</div><div class="stat-s">This month</div></div><div class="stat amber"><div class="stat-v">${t.Late}</div><div class="stat-l">Late</div><div class="stat-s">After 9:45 AM</div></div><div class="stat blue"><div class="stat-v">${t['Half Day']}</div><div class="stat-l">Half day</div><div class="stat-s">Under ${HALF_BELOW}h worked</div></div><div class="stat red"><div class="stat-v">${t.Absent}</div><div class="stat-l">Absent</div><div class="stat-s">${t['On Leave']} on leave</div></div></div>
        <div class="card"><div class="card-h"><h3>My attendance — ${esc(RV.fmtDate(month + '-01').slice(3))}</h3></div><div id="pn-hist"></div></div>`;
      const mine = []; for (let d = today; d >= month + '-01'; d = RV.addDays(d, -1)) mine.push(d);
      RV.$('#pn-hist', panel).innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Worked</th><th>Status</th></tr></thead><tbody>${mine.map((d) => { const x = rec(key, d); const s = statusOf(x, d); return `<tr><td data-label="Date">${esc(dayLabel(d))}</td><td data-label="Check in">${tm(x && x.checkIn)}</td><td data-label="Check out">${x && x.checkIn && !x.checkOut && d === today ? 'Working…' : tm(x && x.checkOut)}</td><td data-label="Worked">${hrs(worked(x))}</td><td data-label="Status">${UI.badge(s, TONE[s] || 'gray')}</td></tr>`; }).join('')}</tbody></table></div>`;
      tick();
    };
    const tick = () => { if (!document.body.contains(panel)) { clearInterval(timer); return; } const c = RV.$('[data-clock]', panel); if (c) c.textContent = new Date().toLocaleTimeString(); const r = rec(key, today); const w = RV.$('[data-worked]', panel); if (w && r && r.checkIn && !r.checkOut) w.textContent = hrs(worked(r, Date.now())); const o = r && (r.breaks || []).find((b) => !b.end); const l = RV.$('[data-live-br]', panel); if (l && o) l.textContent = brMin(o) + ' min'; };
    panel.onclick = (e) => {
      let r = rec(key, today); const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-absent')) return reportAbsence(key, me, draw);
      if (b.hasAttribute('data-in')) { if (r && r.checkIn) return; if (r) { r.checkIn = nowS(); } else { r = { id: 'AT' + P().length + Date.now() % 1000, key, date: today, checkIn: nowS(), source: 'Web', breaks: [] }; P().push(r); } const s = statusOf(r, today); RV.audit('attendance', 'Check in', me.name + ' ' + tm(r.checkIn)); RV.save(); UI.toast(s === 'Late' ? 'Checked in (late) at ' + tm(r.checkIn) : 'Checked in at ' + tm(r.checkIn), s === 'Late' ? 'warn' : 'ok'); draw(); }
      else if (b.hasAttribute('data-out')) { if ((r.breaks || []).some((x) => !x.end)) return UI.toast('End your running break before checking out.', 'err'); r.checkOut = nowS(); RV.audit('attendance', 'Check out', me.name + ' ' + tm(r.checkOut)); RV.save(); UI.toast('Checked out — worked ' + hrs(worked(r)) + '.'); draw(); }
      else if (b.dataset.brk) { if ((r.breaks || []).some((x) => x.type === b.dataset.brk)) return UI.toast(b.dataset.brk + ' was already taken today.', 'err'); r.breaks = r.breaks || []; r.breaks.push({ type: b.dataset.brk, start: nowS(), end: null }); RV.save(); draw(); }
      else if (b.hasAttribute('data-brk-end')) { const o = (r.breaks || []).find((x) => !x.end); if (o) { o.end = nowS(); RV.save(); UI.toast(o.type + ' ended · ' + mins(brMin(o))); draw(); } }
    };
    draw(); timer = setInterval(tick, 1000);
  }

  /* ---------- one person's month (modal) ---------- */
  function viewModal(key, date) {
    const p = person(key); const month = date.slice(0, 7); let sel = date; const today = RV.today();
    const m = UI.modal({ title: esc(p.name), subtitle: esc(p.sub) + ' · ' + esc(RV.fmtDate(month + '-01').slice(3)), size: 'md', body: '<div id="av"></div>', footer: [{ label: 'Close', cls: 'ghost' }] });
    const host = RV.$('#av', m.el); const end = month === today.slice(0, 7) ? today : month + '-31';
    const draw = () => {
      const t = tally(key, month + '-01', end); const r = rec(key, sel); const s = statusOf(r, sel);
      const list = []; for (let d = end > today ? today : end; d >= month + '-01'; d = RV.addDays(d, -1)) list.push(d);
      host.innerHTML = `<div class="stats pn-stats"><div class="stat green"><div class="stat-v">${t.Present}</div><div class="stat-l">Present</div></div><div class="stat amber"><div class="stat-v">${t.Late}</div><div class="stat-l">Late</div></div><div class="stat blue"><div class="stat-v">${t['Half Day']}</div><div class="stat-l">Half day</div></div><div class="stat red"><div class="stat-v">${t.Absent}</div><div class="stat-l">Absent</div><div class="stat-s">${t['On Leave']} leave · ${hrs(t.hours)}</div></div></div>
        <div class="sec-t">${esc(dayLabel(sel))} ${UI.badge(s, TONE[s] || 'gray')}</div>
        ${UI.kv([['Check in', tm(r && r.checkIn)], ['Check out', r && r.checkIn && !r.checkOut && sel === today ? 'Working…' : tm(r && r.checkOut)], ['Worked', hrs(worked(r))], ['Net of breaks', r && r.checkIn ? hrs(netHrs(r)) : '—'], ['Source', r ? esc(r.source || 'Web') + (r.remarks ? ' · ' + esc(r.remarks) : '') : '—']])}
        <div class="table-wrap" style="margin:10px 0 16px"><table class="tbl"><thead><tr><th>Break</th><th>Start</th><th>End</th><th>Duration</th></tr></thead><tbody>${BREAKS.map((b) => { const x = r && (r.breaks || []).find((y) => y.type === b); return `<tr><td data-label="Break">${esc(b)}</td><td data-label="Start">${x ? tm(x.start) : '—'}</td><td data-label="End">${x ? (x.end ? tm(x.end) : 'Running') : 'Not taken'}</td><td data-label="Duration">${x ? mins(brMin(x)) : '—'}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="sec-t">This month</div><div class="pn-days">${list.map((d) => { const x = statusOf(rec(key, d), d); return `<button class="pn-day ${d === sel ? 'on' : ''}" data-d="${d}"><b>${esc(new Date(d + 'T00:00').toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short' }))}</b>${UI.badge(x, TONE[x] || 'gray')}</button>`; }).join('')}</div>`;
    };
    host.onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { sel = b.dataset.d; draw(); } };
    draw();
  }

  /* ---------- manual entry: single + bulk (forgot to punch, corrections, leave) ---------- */
  const STATUSES = ['Present', 'On Leave', 'Absent'];
  const instOpts = () => RV.opt.institutes();
  const batchOpts = (inst) => RV.vis.batches().filter((b) => !inst || b.instituteId === inst).map((b) => ({ v: b.id, l: b.name }));
  /* people matching the institute / batch / course / type / name filters */
  function pool(f) {
    f = f || {}; const q = String(f.q || '').toLowerCase();
    return people().filter((p) => {
      if (f.kind && p.kind !== f.kind) return false;
      if (q && !(p.name + ' ' + p.sub).toLowerCase().includes(q)) return false;
      const id = p.key.slice(2);
      if (p.kind === 'Student') { const s = RV.get('students', id); if (!s) return false; if (f.inst && s.instituteId !== f.inst) return false; if (f.batch && s.batchId !== f.batch) return false; if (f.course && !RV.db.enrollments.some((e) => e.studentId === id && e.courseId === f.course)) return false; return true; }
      if (f.batch && !RV.db.batches.some((b) => b.id === f.batch && b.mentorId === id)) return false;
      if (f.course) { const c = RV.get('courses', f.course); if (!c || !(c.mentorIds || []).includes(id)) return false; }
      if (f.inst && !RV.db.batches.some((b) => b.instituteId === f.inst && b.mentorId === id)) return false;
      return true;
    });
  }
  function applyEntry(key, date, status, cin, cout, remarks) {
    let r = rec(key, date);
    if (status === 'Absent') { if (r) P().splice(P().indexOf(r), 1); return; }
    if (!r) { r = { id: 'AT' + P().length + Date.now() % 1000, key, date, breaks: [] }; P().push(r); }
    if (status === 'On Leave') { r.leave = 'On Leave'; r.checkIn = r.checkOut = null; } else { delete r.leave; r.checkIn = date + 'T' + cin + ':00'; r.checkOut = cout ? date + 'T' + cout + ':00' : null; }
    r.source = 'Manual'; r.remarks = remarks; r.by = RV.me().id;
  }
  /* the person reports a planned absence for a coming day (as in the LMS "Report absence" form) */
  function reportAbsence(key, me, after) {
    const today = RV.today();
    UI.formModal({ title: 'Report absence', subtitle: 'Tell your mentor in advance — the day is recorded as On Leave.', size: 'sm', submit: 'Submit',
      values: { date: today, reason: '' },
      fields: [{ key: 'date', label: 'Date', type: 'date', required: true, span: 2 }, { key: 'reason', label: 'Reason', type: 'textarea', required: true, span: 2 }],
      validate: (v) => { if (v.date < today) return 'Choose today or a coming date. Past absences go through a correction request.'; if (v.date > RV.addDays(today, 60)) return 'Choose a date within the next 60 days.'; const r = rec(key, v.date); if (r && r.checkIn) return 'You have already checked in on that day.'; return ''; },
      onSubmit: (v) => { applyEntry(key, v.date, 'On Leave', '', '', v.reason); const r = rec(key, v.date); if (r) r.source = 'Reported'; RV.audit('attendance', 'Absence reported', me.name + ' · ' + v.date); RV.notify('absence_reported', { roles: ['mentor', 'admin'], title: 'Absence reported', text: me.name + ' will be absent on ' + RV.fmtDate(v.date) + ': ' + v.reason, link: '#/attendance' }); RV.save(); UI.toast('Absence recorded for ' + RV.fmtDate(v.date) + '.'); after(); } });
  }
  const timeErr = (v) => { const today = RV.today(); if (v.date > today) return 'Attendance cannot be entered for a future date.'; if (v.status === 'Present') { if (!v.cin) return 'Enter the check-in time.'; if (v.cout && v.cout <= v.cin) return 'Check-out must be after check-in.'; } return ''; };

  function manualEntry(date, after) {
    if (!people().length) return UI.toast('Nobody on your register.', 'warn');
    const F = (v) => ({ inst: v.inst, batch: v.batch, course: v.course, kind: v.kind, q: v.q });
    UI.formModal({ title: 'Manual attendance entry', subtitle: 'Filter to find the person, then record or correct the day. Saved with source “Manual”.', size: 'md', submit: 'Save entry',
      values: { date: date || RV.today(), status: 'Present', cin: '09:30', cout: '17:30' },
      fields: [{ type: 'section', label: 'Find the person' }, { key: 'inst', label: 'Institute', type: 'select', blank: 'All institutes', options: instOpts }, { key: 'batch', label: 'Batch', type: 'select', blank: 'All batches', dependsOn: ['inst'], options: (v) => batchOpts(v.inst) },
        { key: 'course', label: 'Course', type: 'select', blank: 'All courses', options: () => RV.opt.courses() }, { key: 'kind', label: 'Type', type: 'select', blank: 'Staff & students', options: ['Staff', 'Student'] },
        { key: 'q', label: 'Name', placeholder: 'Type to narrow the list', span: 2 }, { key: 'key', label: 'Person', type: 'select', required: true, noBlank: true, span: 2, dependsOn: ['inst', 'batch', 'course', 'kind', 'q'], options: (v) => pool(F(v)).map((p) => ({ v: p.key, l: p.name + ' · ' + p.sub })), hint: 'Name filter applies when you leave the box.' },
        { type: 'section', label: 'Attendance' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'status', label: 'Mark as', type: 'select', noBlank: true, options: STATUSES },
        { key: 'cin', label: 'Check in', type: 'time' }, { key: 'cout', label: 'Check out (optional)', type: 'time' }, { key: 'remarks', label: 'Reason / remarks', type: 'textarea', span: 2, required: true }],
      validate: (v) => (v.key ? timeErr(v) : 'No one matches the filters.'),
      onSubmit: (v) => { applyEntry(v.key, v.date, v.status, v.cin, v.cout, v.remarks); const p = person(v.key); RV.audit('attendance', 'Manual entry', p.name + ' · ' + v.date + ' · ' + v.status); RV.save(); UI.toast('Attendance saved for ' + p.name + '.'); if (after) after(v.date); } });
  }

  function bulkEntry(date, after) {
    if (!people().length) return UI.toast('Nobody on your register.', 'warn');
    const S = { inst: '', batch: '', course: '', kind: '', q: '', date: date || RV.today(), status: 'Present', cin: '09:30', cout: '17:30', remarks: '' }; const pick = {}; /* key -> status; present = ticked */
    const sel = (id, opts, val, blank) => `<select id="${id}">${blank ? `<option value="">${esc(blank)}</option>` : ''}${opts.map((o) => { o = typeof o === 'object' ? o : { v: o, l: o }; return `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.l)}</option>`; }).join('')}</select>`;
    const m = UI.modal({ title: 'Bulk manual attendance', subtitle: 'Filter a group, tick the people, set one date and status — each row can still differ.', size: 'lg', persistent: true,
      body: `<div class="bk-filters"><div class="field"><label>Institute</label>${sel('bk-inst', instOpts(), '', 'All institutes')}</div><div class="field"><label>Batch</label><select id="bk-batch"></select></div><div class="field"><label>Course</label>${sel('bk-course', RV.opt.courses(), '', 'All courses')}</div><div class="field"><label>Type</label>${sel('bk-kind', ['Staff', 'Student'], '', 'Staff & students')}</div><div class="field span2"><label>Name</label><input id="bk-q" type="search" placeholder="Search name or batch…"></div></div>
        <div class="bk-filters bk-set"><div class="field"><label>Date</label><input type="date" id="bk-date" max="${RV.today()}" value="${S.date}"></div><div class="field"><label>Mark all as</label>${sel('bk-status', STATUSES, 'Present')}</div><div class="field"><label>Check in</label><input type="time" id="bk-cin" value="${S.cin}"></div><div class="field"><label>Check out</label><input type="time" id="bk-cout" value="${S.cout}"></div><div class="field span2"><label>Reason / remarks <i>*</i></label><input id="bk-rem" placeholder="e.g. Biometric device down"></div></div>
        <div class="bk-bar"><label class="check"><input type="checkbox" id="bk-all"><span><b>Select all shown</b></span></label><span class="muted" id="bk-n"></span></div><div id="bk-list" class="bk-list"></div><div class="form-error" data-err></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save attendance', cls: 'primary', icon: 'check', close: false, onClick: (api) => {
        const eb = RV.$('[data-err]', api.el); const bad = (t) => { eb.textContent = t; eb.classList.add('on'); return false; }; const keys = Object.keys(pick);
        if (!keys.length) return bad('Tick at least one person.'); if (!S.remarks.trim()) return bad('Enter a reason / remarks.');
        if (S.date > RV.today()) return bad('Attendance cannot be entered for a future date.'); if (keys.some((k) => pick[k] === 'Present') && !S.cin) return bad('Enter the check-in time.'); if (S.cout && S.cin && S.cout <= S.cin) return bad('Check-out must be after check-in.');
        keys.forEach((k) => applyEntry(k, S.date, pick[k], S.cin, S.cout, S.remarks.trim())); RV.audit('attendance', 'Bulk manual entry', keys.length + ' people · ' + S.date); RV.save(); api.close(); UI.toast('Attendance saved for ' + keys.length + ' people.'); if (after) after(S.date); return false; } }],
      onMount: (api) => {
        const el = api.el; const $ = (s) => RV.$(s, el);
        const batches = () => { const o = batchOpts(S.inst); if (!o.some((b) => b.v === S.batch)) S.batch = ''; $('#bk-batch').innerHTML = '<option value="">All batches</option>' + o.map((b) => `<option value="${esc(b.v)}" ${b.v === S.batch ? 'selected' : ''}>${esc(b.l)}</option>`).join(''); };
        const list = () => { const rows = pool(S); const on = rows.filter((p) => pick[p.key]).length; $('#bk-n').textContent = on + ' of ' + rows.length + ' selected'; $('#bk-all').checked = !!rows.length && on === rows.length;
          $('#bk-list').innerHTML = rows.length ? rows.map((p) => { const cur = statusOf(rec(p.key, S.date), S.date); return `<div class="bk-row ${pick[p.key] ? 'on' : ''}"><label class="check"><input type="checkbox" data-k="${esc(p.key)}" ${pick[p.key] ? 'checked' : ''}><span></span></label><div class="bk-who">${UI.person(p.name, p.sub, 30)}</div><div class="bk-now">${UI.badge(cur, TONE[cur] || 'gray')}</div><select data-s="${esc(p.key)}" ${pick[p.key] ? '' : 'disabled'}>${STATUSES.map((x) => `<option ${x === (pick[p.key] || S.status) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`; }).join('') : UI.empty('users', 'No one matches', 'Loosen the filters.'); };
        const sync = () => { const on = S.status === 'Present'; $('#bk-cin').disabled = $('#bk-cout').disabled = !on && !Object.values(pick).includes('Present'); };
        el.addEventListener('change', (e) => { const t = e.target; const id = t.id;
          if (id === 'bk-inst') { S.inst = t.value; batches(); list(); } else if (id === 'bk-batch') { S.batch = t.value; list(); } else if (id === 'bk-course') { S.course = t.value; list(); } else if (id === 'bk-kind') { S.kind = t.value; list(); }
          else if (id === 'bk-date') { S.date = t.value; list(); } else if (id === 'bk-status') { S.status = t.value; Object.keys(pick).forEach((k) => (pick[k] = S.status)); list(); sync(); } else if (id === 'bk-cin') S.cin = t.value; else if (id === 'bk-cout') S.cout = t.value;
          else if (id === 'bk-all') { pool(S).forEach((p) => { if (t.checked) pick[p.key] = pick[p.key] || S.status; else delete pick[p.key]; }); list(); sync(); }
          else if (t.dataset.k) { if (t.checked) pick[t.dataset.k] = S.status; else delete pick[t.dataset.k]; list(); sync(); } else if (t.dataset.s) { pick[t.dataset.s] = t.value; sync(); } });
        el.addEventListener('input', (e) => { if (e.target.id === 'bk-q') { S.q = e.target.value; list(); } else if (e.target.id === 'bk-rem') S.remarks = e.target.value; });
        batches(); list(); sync(); } });
  }

  /* ---------- Daily register ---------- */
  function dailyRegister(panel) {
    seed(); let date = RV.today(); const today = RV.today(); const canExport = RV.can('attendance', 'export');
    panel.innerHTML = `<div class="dv-bar"><label class="dv-filter"><span>Date</span><input type="date" id="dr-d" max="${today}" value="${date}"></label></div><div id="dr-s"></div><div id="dr-t"></div>`;
    const rows = () => people().map((p) => { const r = rec(p.key, date); const s = statusOf(r, date); return { id: p.key, p, r, s, w: worked(r) }; });
    const stats = () => { const a = rows().filter((x) => x.s !== 'Holiday'); const c = (n) => a.filter((x) => x.s === n).length; RV.$('#dr-s', panel).innerHTML = `<div class="stats pn-stats"><div class="stat green"><div class="stat-v">${c('Present') + c('Late') + c('Half Day')} / ${a.length}</div><div class="stat-l">Present</div><div class="stat-s">${esc(RV.fmtDate(date))}</div></div><div class="stat amber"><div class="stat-v">${c('Late')}</div><div class="stat-l">Late check-ins</div></div><div class="stat blue"><div class="stat-v">${c('On Leave')}</div><div class="stat-l">On leave</div></div><div class="stat red"><div class="stat-v">${c('Absent') + c('Not Marked')}</div><div class="stat-l">Absent / not marked</div></div></div>`; };
    const after = (d) => { date = d; RV.$('#dr-d', panel).value = d; table(); };
    const table = () => { stats();
      UI.dataView(RV.$('#dr-t', panel), { mod: 'attendance', noun: 'record', exportName: 'attendance-' + date, searchPlaceholder: 'Search name…', deletable: false, rows, search: (x) => x.p.name + ' ' + x.p.sub,
        filters: [{ key: 'kind', label: 'Type', all: 'Staff & students', options: () => RV.opt.list(['Staff', 'Student']), match: (x, v) => x.p.kind === v }, { key: 'st', label: 'Status', all: 'Any status', options: () => RV.opt.list(['Present', 'Late', 'Half Day', 'On Leave', 'Absent', 'Not Marked', 'Holiday']), match: (x, v) => x.s === v }],
        columns: [{ key: 'n', label: 'Name', sort: (x) => x.p.name, render: (x) => UI.person(x.p.name, x.p.sub, 30), text: (x) => x.p.name }, { key: 'k', label: 'Type', render: (x) => `<span class="pill ${x.p.kind === 'Staff' ? 'brass' : ''}">${x.p.kind}</span>`, text: (x) => x.p.kind },
          { key: 'in', label: 'Check in', sort: (x) => (x.r && x.r.checkIn) || '', render: (x) => tm(x.r && x.r.checkIn), text: (x) => tm(x.r && x.r.checkIn) }, { key: 'out', label: 'Check out', render: (x) => (x.r && x.r.checkIn && !x.r.checkOut && date === today ? 'Working…' : tm(x.r && x.r.checkOut)), text: (x) => tm(x.r && x.r.checkOut) },
          { key: 'w', label: 'Worked', sort: (x) => x.w, render: (x) => hrs(x.w), text: (x) => hrs(x.w) }, { key: 's', label: 'Status', sort: (x) => x.s, render: (x) => UI.badge(x.s, TONE[x.s] || 'gray'), text: (x) => x.s }, { key: 'src', label: 'Source', render: (x) => (x.r ? (x.r.source === 'Manual' ? UI.badge('Manual', 'violet') : esc(x.r.source || 'Web')) + (x.r.remarks ? '<small class="sub">' + esc(x.r.remarks) + '</small>' : '') : '—'), text: (x) => (x.r ? x.r.source || 'Web' : '') }],
        toolbar: [{ label: 'Bulk entry', icon: 'users', perm: () => ['admin', 'mentor'].includes(RV.role()), run: () => bulkEntry(date, after) }, { label: 'Manual entry', icon: 'plus', cls: 'primary', perm: () => ['admin', 'mentor'].includes(RV.role()), run: () => manualEntry(date, after) }], onOpen: (x) => viewModal(x.p.key, date), actions: [] });
    };
    panel.onchange = (e) => { if (e.target.id === 'dr-d' && e.target.value) { date = e.target.value > today ? today : e.target.value; table(); } };
    table();
  }

  /* ---------- Monthly summary ---------- */
  function monthly(panel) {
    seed(); const today = RV.today(); let from = today.slice(0, 7) + '-01', to = today;
    panel.innerHTML = `<div class="dv-bar"><label class="dv-filter"><span>From</span><input type="date" id="ms-f" max="${today}" value="${from}"></label><label class="dv-filter"><span>To</span><input type="date" id="ms-t" max="${today}" value="${to}"></label></div><div id="ms-b"></div>`;
    const draw = () => {
      UI.dataView(RV.$('#ms-b', panel), { mod: 'attendance', noun: 'person', exportName: 'attendance-summary-' + from + '_' + to, searchPlaceholder: 'Search name…', deletable: false,
        rows: () => people().map((p) => Object.assign({ id: p.key, p }, tally(p.key, from, to))), search: (x) => x.p.name + ' ' + x.p.sub,
        filters: [{ key: 'kind', label: 'Type', all: 'Staff & students', options: () => RV.opt.list(['Staff', 'Student']), match: (x, v) => x.p.kind === v }],
        columns: [{ key: 'n', label: 'Name', sort: (x) => x.p.name, render: (x) => UI.person(x.p.name, x.p.sub, 30), text: (x) => x.p.name }, { key: 'pr', label: 'Present', cls: 'num', sort: (x) => x.Present, render: (x) => x.Present, text: (x) => x.Present }, { key: 'la', label: 'Late', cls: 'num', sort: (x) => x.Late, render: (x) => x.Late, text: (x) => x.Late },
          { key: 'ha', label: 'Half day', cls: 'num', sort: (x) => x['Half Day'], render: (x) => x['Half Day'], text: (x) => x['Half Day'] }, { key: 'ab', label: 'Absent', cls: 'num', sort: (x) => x.Absent, render: (x) => x.Absent, text: (x) => x.Absent }, { key: 'lv', label: 'Leave', cls: 'num', sort: (x) => x['On Leave'], render: (x) => x['On Leave'], text: (x) => x['On Leave'] },
          { key: 'hr', label: 'Total hours', sort: (x) => x.hours, render: (x) => hrs(x.hours), text: (x) => hrs(x.hours) }, { key: 'av', label: 'Avg / day', sort: (x) => (x.days ? x.hours / x.days : 0), render: (x) => hrs(x.days ? x.hours / x.days : 0), text: (x) => hrs(x.days ? x.hours / x.days : 0) }],
        onOpen: (x) => viewModal(x.p.key, to), actions: [] });
    };
    panel.onchange = (e) => {
      if (e.target.id === 'ms-f' && e.target.value) { from = e.target.value > today ? today : e.target.value; if (to < from) { to = from; RV.$('#ms-t', panel).value = to; } draw(); }
      if (e.target.id === 'ms-t' && e.target.value) { to = e.target.value > today ? today : e.target.value; if (from > to) { from = to; RV.$('#ms-f', panel).value = from; } draw(); }
    };
    draw();
  }

  /* ---------- attendance stats for the Eligibility report, certificates and student screens ----------
     Single source of truth: daily check-ins. The course period is the student's batch start–end
     (Sundays are holidays). Present / Late = 1 day, Half Day = 0.5, everything else = 0. */
  RV.attStats = (sid, courseId) => {
    seed(); const st = RV.get('students', sid); if (!st) return { total: 0, present: 0, pct: null, scheduled: 0, remaining: 0, coursePct: null, needed: 0, ended: false };
    const enr = courseId ? RV.db.enrollments.find((e) => e.studentId === sid && e.courseId === courseId) : null;
    const batch = RV.get('batches', (enr && enr.batchId) || st.batchId); const start = (batch && batch.start) || RV.today(); const end = (batch && batch.end) || start;
    const byDate = {}; P().forEach((r) => { if (r.key === 'S:' + sid) byDate[r.date] = r; });
    const today = RV.today(); let scheduled = 0, elapsed = 0, attended = 0;
    for (let d = start; d <= end; d = RV.addDays(d, 1)) {
      if (isSunday(d)) continue; scheduled++;
      if (d > today) continue; elapsed++;
      const s = statusOf(byDate[d], d); attended += s === 'Present' || s === 'Late' ? 1 : s === 'Half Day' ? 0.5 : 0;
    }
    const min = RV.db.settings.minAttendance; const remaining = scheduled - elapsed; const needed = Math.max(0, Math.ceil(min / 100 * scheduled - attended));
    return { total: elapsed, present: attended, pct: elapsed ? Math.round(attended / elapsed * 100) : null, scheduled, remaining, coursePct: scheduled ? Math.round(attended / scheduled * 100) : null, needed, ended: today > end, start, end };
  };
  /* eligibility verdict for one student + course: Eligible / On track / Cannot reach / Below minimum */
  RV.attVerdict = (a) => {
    if (!a.scheduled) return { label: 'No schedule', tone: 'gray' };
    if (a.needed <= 0) return { label: 'Eligible', tone: 'green' };
    if (a.ended) return { label: 'Below ' + RV.db.settings.minAttendance + '%', tone: 'red' };
    if (a.needed > a.remaining) return { label: 'Cannot reach ' + RV.db.settings.minAttendance + '%', tone: 'red' };
    return { label: 'On track', tone: 'blue', hint: 'Needs ' + a.needed + ' more day' + (a.needed === 1 ? '' : 's') };
  };
  /* a corrected absence becomes a normal full-day check-in record */
  RV.attCorrect = (sid, date, note) => { const k = 'S:' + sid; const old = P().find((r) => r.key === k && r.date === date); const rec2 = { key: k, date, checkIn: date + 'T09:30:00', checkOut: date + 'T17:30:00', source: 'Correction', note: note || '', breaks: [] }; if (old) { Object.assign(old, rec2, { leave: undefined }); } else P().push(Object.assign({ id: 'AT' + P().length }, rec2)); };
  RV.attAbsentDates = (sid) => { const st = RV.get('students', sid); const b = st && RV.get('batches', st.batchId); const out = []; const today = RV.today(); const k = 'S:' + sid; seed(); for (let d = (b && b.start) || today; d < today; d = RV.addDays(d, 1)) { if (isSunday(d)) continue; if (statusOf(P().find((r) => r.key === k && r.date === d), d) === 'Absent') out.push(d); } return out.reverse(); };

  RV.punch = { myDay, dailyRegister, monthly, canPunch };
})();
