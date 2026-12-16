/* CRM flow shared by Admission Enquiries, Appointments and Telecaller.
   Mirrors the ERP lead flow: New Lead -> validate (Valid / Invalid + note) -> call (lead locked while on a call) ->
   outcome (follow-up / callback / appointment slot / invalid) -> follow-up queue (General / Cool / Hot, priority) ->
   appointment (Scheduled -> In Counselling -> Awaiting Terms -> Converted | Cancelled) -> student. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const crm = (RV.crm = RV.crm || {});

  crm.FU_TYPES = ['General', 'Cool', 'Hot'];
  crm.AGENT = { available: 'Available', ringing: 'Ringing', on_call: 'On call', wrap_up: 'Wrap-up', busy: 'Busy', break: 'On break', away: 'Away', offline: 'Offline' };
  crm.SELECTABLE = ['available', 'busy', 'break', 'away', 'offline'];
  /* disposition master (admin-editable in Telecaller > Masters). requiresNote mirrors the ERP's requires_note flag */
  crm.DEFAULT_DISP = [
    { code: 'interested', label: 'Interested', action: 'follow_up', tone: 'green', requiresNote: true, active: true },
    { code: 'callback', label: 'Callback requested', action: 'callback', tone: 'blue', requiresNote: true, active: true },
    { code: 'appointment', label: 'Appointment booking', action: 'appointment', tone: 'violet', requiresNote: true, active: true },
    { code: 'no_answer', label: 'No answer', action: 'none', tone: 'gray', unansweredOnly: true, requiresNote: false, active: true },
    { code: 'complaint', label: 'Complaint', action: 'none', tone: 'amber', requiresNote: true, hideOnFollowups: true, active: true },
    { code: 'not_interested', label: 'Not interested', action: 'invalid', tone: 'red', requiresNote: true, active: true },
    { code: 'wrong_number', label: 'Wrong number', action: 'invalid', tone: 'red', requiresNote: true, hideOnFollowups: true, active: true }
  ];
  crm.allDisp = () => (RV.db && RV.db.crm && RV.db.crm.dispositions) || crm.DEFAULT_DISP;
  Object.defineProperty(crm, 'DISPOSITIONS', { get: () => crm.allDisp().filter((d) => d.active !== false) });
  const LIVE_APPT = ['Scheduled', 'Rescheduled', 'In Counselling', 'Awaiting Terms'];
  crm.LIVE_APPT = LIVE_APPT;
  const CLOSED = ['Enrolled', 'Not Converted'];
  const p2 = (n) => String(n).padStart(2, '0');
  const t12 = (t) => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + p2(m) + ' ' + (h >= 12 ? 'PM' : 'AM'); };
  crm.t12 = t12;
  const addMin = (t, n) => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m + n; return p2(Math.floor(x / 60)) + ':' + p2(x % 60); };
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

  /* ---------- data migration (idempotent) ---------- */
  crm.migrate = () => {
    let ch = false;
    RV.db.enquiries.forEach((l) => {
      if (!l.validation) { l.validation = l.stage === 'New' ? 'Pending' : 'Valid'; ch = true; }
      if (!l.fu) { l.fu = { type: 0, time: '10:00', count: l.stage === 'New' ? 0 : 1 }; ch = true; }
    });
    RV.db.users.forEach((u) => { if (['telecaller', 'counsellor'].includes(u.role) && !u.agentStatus) { u.agentStatus = u.status === 'Active' ? 'available' : 'offline'; ch = true; } });
    RV.db.calls.forEach((c) => { if (c.disposed === undefined) { c.disposed = true; ch = true; } });
    RV.db.calls.forEach((c) => { if (c.answered === undefined) { c.answered = c.direction !== 'Missed' && c.duration > 0; if (c.direction === 'Missed') c.acknowledged = !!c.recovered; ch = true; } });
    if (ch) RV.save();
  };

  /* ---------- lead status as the ERP names it ---------- */
  crm.hasLiveAppt = (l) => RV.db.appointments.some((a) => a.enquiryId === l.id && LIVE_APPT.includes(a.status));
  /* counselling finished with "Enrol" — lead is joining; not a follow-up any more */
  crm.enrolPending = (l) => RV.db.appointments.some((a) => a.enquiryId === l.id && a.status === 'Completed' && a.counsel && a.counsel.outcome === 'enrol');
  crm.statusOf = (l) => {
    if (l.validation === 'Invalid') return 'Invalid';
    if (l.stage === 'Enrolled') return 'Customer';
    if (l.stage === 'Not Converted') return 'Not Converted';
    if (crm.hasLiveAppt(l)) return 'Schedule';
    if (crm.enrolPending(l)) return 'Customer';
    if (l.validation === 'Pending') return 'New Lead';
    if (l.fu && l.fu.count && l.nextFollowUp) return ['Follow-Ups', 'Cool-Follow-Ups', 'Hot-Leads'][l.fu.type || 0];
    return 'Lead';
  };
  crm.STATUS_TONE = { 'New Lead': 'blue', Lead: 'gray', 'Follow-Ups': 'amber', 'Cool-Follow-Ups': 'blue', 'Hot-Leads': 'red', Schedule: 'violet', Customer: 'green', Invalid: 'red', 'Not Converted': 'gray' };
  crm.STATUSES = Object.keys(crm.STATUS_TONE);
  /* lead-status master: admin may rename / recolour a status (the key stays) or hide it from filters */
  crm.sLabel = (k) => { const m = RV.db && RV.db.crm && RV.db.crm.statuses && RV.db.crm.statuses[k]; return (m && m.label) || k; };
  crm.sTone = (k) => { const m = RV.db && RV.db.crm && RV.db.crm.statuses && RV.db.crm.statuses[k]; return (m && m.tone) || crm.STATUS_TONE[k]; };
  crm.sBadge = (k) => UI.badge(crm.sLabel(k), crm.sTone(k));
  crm.sOptions = () => crm.STATUSES.filter((k) => { const m = RV.db && RV.db.crm && RV.db.crm.statuses && RV.db.crm.statuses[k]; return !m || m.active !== false; }).map((k) => ({ v: k, l: crm.sLabel(k) }));
  crm.createLead = (o) => { const r = Object.assign({ id: RV.uid('L', 3), createdOn: RV.today(), history: [], convertedStudentId: null, reason: '', stage: 'New', validation: 'Pending', fu: { type: 0, time: '10:00', count: 0 }, notes: '', email: '', source: 'Call', instituteId: (RV.db.institutes[0] || {}).id || '', courseId: (RV.db.courses.find((c) => c.status === 'Published') || RV.db.courses[0] || {}).id || '', nextFollowUp: RV.addDays(RV.today(), 1) }, o); RV.db.enquiries.push(r); r.history.push({ at: RV.stamp(), by: RV.me() ? RV.me().name : 'System', text: 'Enquiry captured from ' + r.source + (r.counsellorId ? ' · assigned to ' + RV.name('users', r.counsellorId) : '') }); return r; };

  /* ---------- people ---------- */
  crm.telecallers = () => RV.db.users.filter((u) => u.role === 'telecaller' && u.status === 'Active');
  crm.hosts = () => { const c = RV.db.users.filter((u) => u.role === 'counsellor' && u.status === 'Active'); return c.length ? c : crm.telecallers(); };
  crm.openCount = (uid) => RV.db.enquiries.filter((l) => l.counsellorId === uid && !CLOSED.includes(l.stage) && l.validation !== 'Invalid').length;
  /* a new lead goes to the least-loaded telecaller who is not offline */
  crm.autoAssign = () => { const list = crm.telecallers().filter((u) => crm.effStatus(u) !== 'offline'); const pool = list.length ? list : crm.telecallers(); pool.sort((a, b) => crm.openCount(a.id) - crm.openCount(b.id)); return pool[0] ? pool[0].id : ''; };
  /* presence expires 90 s after the last heartbeat (the dock sends one every 30 s) */
  crm.effStatus = (u) => { if (!u || u.status !== 'Active') return 'offline'; if (u.seen && Date.now() - u.seen > 90000 && (RV.me() || {}).id !== u.id) return 'offline'; return u.agentStatus || 'available'; };
  crm.setAgent = (status, uid) => { const u = RV.get('users', uid || RV.me().id); if (!u) return; u.agentStatus = status; u.agentSince = RV.stamp(); RV.save(); };

  /* ---------- call lock: nobody else may act on a lead while it is being called ---------- */
  crm.lockOf = (l) => { const k = l && l.onCall; if (!k) return null; if (k.userId === (RV.me() || {}).id) return null; if (Date.now() - new Date(k.since).getTime() > 30 * 60000) return null; return k; };
  crm.lock = (l, status) => { if (!l) return; l.onCall = { userId: RV.me().id, name: RV.me().name, status: status || 'on_call', since: new Date().toISOString() }; RV.save(); };
  crm.unlock = (l) => { if (l && l.onCall && l.onCall.userId === RV.me().id) { l.onCall = null; RV.save(); } };
  crm.lockText = (l) => { const k = crm.lockOf(l); return k ? (k.status === 'wrap_up' ? k.name + ' is saving the call outcome' : k.name + ' is on a call with this lead') : ''; };

  /* ---------- validation of an assigned lead ---------- */
  crm.validate = (l, valid, reason) => {
    if (valid) { l.validation = 'Valid'; RV.logLead(l, 'Lead validated — marked Valid'); RV.audit('enquiries', 'Validated', l.id); RV.save(); return; }
    l.validation = 'Invalid'; l.counsellorId = ''; l.nextFollowUp = '';
    RV.moveLead(l, 'Not Converted', 'Invalid: ' + reason); RV.logLead(l, 'Marked Invalid — ' + reason + ' (returned to the unassigned pool)'); RV.audit('enquiries', 'Invalid', `${l.id} · ${reason}`); RV.save();
  };

  /* ---------- appointment slots: 45 min, 09:00-18:00, free while a host is free ---------- */
  crm.SLOT_MIN = 45;
  const overlap = (a, date, time, dur) => a.date === date && LIVE_APPT.includes(a.status) && mins(a.time) < mins(time) + dur && mins(time) < mins(a.time) + (a.duration || crm.SLOT_MIN);
  crm.hostFree = (hid, date, time, ignoreId) => !RV.db.appointments.some((a) => a.id !== ignoreId && a.hostId === hid && overlap(a, date, time, crm.SLOT_MIN));
  crm.slots = (date, ignoreId) => {
    const out = []; const now = new Date(); const today = RV.today(); const nowM = now.getHours() * 60 + now.getMinutes(); const hosts = crm.hosts();
    for (let m = 9 * 60; m + crm.SLOT_MIN <= 18 * 60; m += crm.SLOT_MIN) {
      const t = p2(Math.floor(m / 60)) + ':' + p2(m % 60); const free = hosts.filter((h) => crm.hostFree(h.id, date, t, ignoreId));
      let reason = null; if (date < today || (date === today && m <= nowM)) reason = 'Past'; else if (!free.length) reason = 'Booked';
      out.push({ time: t, available: !reason, reason, hosts: free.map((h) => h.id) });
    }
    return out;
  };
  crm.slotPicker = (host, state, onChange) => {
    const draw = () => {
      const sl = crm.slots(state.date, state.ignoreId); const groups = [['Morning', 0, 12], ['Afternoon', 12, 15], ['Evening', 15, 24]];
      host.innerHTML = groups.map(([n, a, b]) => { const g = sl.filter((s) => { const h = +s.time.slice(0, 2); return h >= a && h < b; }); return g.length ? `<div class="sl-g"><b>${n} <small>${g.filter((s) => s.available).length} free</small></b><div class="sl-row">${g.map((s) => `<button type="button" class="sl ${state.time === s.time ? 'on' : ''}" data-sl="${s.time}" ${s.available ? '' : 'disabled'} title="${s.reason || 'Free'}">${t12(s.time)}</button>`).join('')}</div></div>` : ''; }).join('') + (state.time ? `<p class="sl-pick">${ic('clock', 14)} ${t12(state.time)} – ${t12(addMin(state.time, crm.SLOT_MIN))}</p>` : '');
    };
    host.onclick = (e) => { const b = e.target.closest('[data-sl]'); if (!b || b.disabled) return; state.time = state.time === b.dataset.sl ? '' : b.dataset.sl; draw(); onChange && onChange(); };
    draw(); return { redraw: draw };
  };

  /* ---------- booking ---------- */
  crm.bookAppointment = (l, o) => {
    const free = crm.slots(o.date).find((s) => s.time === o.time); if (!free || !free.available) return { error: 'That slot is no longer free.' };
    const hostId = o.hostId && free.hosts.includes(o.hostId) ? o.hostId : free.hosts[0];
    const rec = { id: RV.uid('AP', 3), type: 'Counselling', title: l.name, enquiryId: l.id, studentId: '', hostId, date: o.date, time: o.time, duration: crm.SLOT_MIN, mode: o.mode || 'In person', location: o.mode === 'Online' ? 'Online (Google Meet)' : 'Counselling Room 1', meetLink: o.mode === 'Online' ? o.meetLink || '' : '', status: 'Scheduled', notes: o.notes || '', rescheduled: 0 };
    RV.db.appointments.push(rec); RV.logLead(l, `Counselling appointment booked for ${RV.fmtDate(o.date)} ${t12(o.time)} with ${RV.name('users', hostId)} (${rec.mode}${rec.meetLink ? ' · ' + rec.meetLink : ''})`);
    if (['New', 'Contacted'].includes(l.stage)) RV.moveLead(l, 'Counselling'); l.validation = 'Valid'; l.nextFollowUp = o.date;
    RV.feed('appointment', `Counselling booked — ${l.name}, ${RV.fmtDate(o.date)} ${t12(o.time)}`, { roles: ['admin', 'telecaller', 'counsellor'] }); RV.audit('appointments', 'Booked', `${rec.id} · ${l.name} · ${RV.fmtDate(o.date)} ${t12(o.time)} · counsellor ${RV.name('users', hostId)}`); RV.save();
    return { rec };
  };

  /* ---------- convert lead -> student (also used by the counselling wizard) ---------- */
  crm.convertLead = (l, v) => {
    const { rec, pw } = RV.createStudent({ name: l.name, mobile: l.mobile, email: l.email, address: v.address || '', instituteId: v.instituteId, batchId: v.batchId, gender: v.gender || 'Female', dob: v.dob || '2000-01-01', qualification: v.qualification || '10+2 Science' });
    const r = RV.enroll(rec.id, v.courseId, false, 'Individual'); l.convertedStudentId = rec.id; l.stage = 'Enrolled'; l.nextFollowUp = ''; l.validation = 'Valid';
    RV.logLead(l, `Converted → ${rec.id}${r.error ? '' : ' · enrolled in ' + RV.name('courses', v.courseId)} (source: ${l.source}, counsellor: ${RV.name('users', l.counsellorId)})`);
    RV.feed('enquiry', `${l.name} converted to student ${rec.id} (source ${l.source})`, { roles: ['admin', 'telecaller', 'counsellor'] }); RV.audit('enquiries', 'Converted', `${l.id} → ${rec.id}`); RV.save();
    return { rec, pw, r };
  };

  /* ---------- call outcome (ERP call-outcome dialog) ---------- */
  /* ctx: { lead, name, mobile, secs, answered, missedId, stored, key, studentId, src, reason } */
  crm.outcomeDialog = (ctx, done) => {
    const lead = ctx.lead; const answered = ctx.answered !== false;
    const list = crm.DISPOSITIONS.filter((d) => (answered ? !d.unansweredOnly : true) && !(ctx.onFollowUps && d.hideOnFollowups));
    const S = { code: answered ? '' : (list.some((d) => d.code === 'no_answer') ? 'no_answer' : ''), cName: /^unknown/i.test(ctx.name || '') ? '' : (ctx.name || ''), cCourse: (RV.db.courses.find((c) => c.status === 'Published') || RV.db.courses[0] || {}).id || '', notes: '', date: RV.addDays(RV.today(), 1), time: '10:00', type: 0, aDate: RV.addDays(RV.today(), 1), aTime: '', host: '', err: '' };
    const slotState = { date: S.aDate, time: '' };
    const dur = ctx.secs != null ? String(Math.floor(ctx.secs / 60)).padStart(2, '0') + ':' + String(ctx.secs % 60).padStart(2, '0') : '';
    const required = answered && !ctx.optional; let saved = false;
    const m = UI.modal({ title: 'Call outcome', subtitle: `${esc(ctx.name)} · ${esc(ctx.mobile || '')}${dur ? ' · talk time ' + dur : ''}`, size: 'lg', persistent: true, body: '<div id="co"></div>',
      onClose: () => { if (!saved && !required) { if (ctx.callId && !answered) { const rc = RV.get('calls', ctx.callId); if (rc && !rc.disposed) { rc.disposed = true; rc.outcome = 'No answer'; rc.disposition = 'no_answer'; } } crm.unlock(lead); if (RV.me() && ['wrap_up', 'on_call', 'ringing'].includes(RV.me().agentStatus)) crm.setAgent('available'); RV.save(); if (done) done(null); } },
      footer: [{ label: ctx.optional || !answered ? 'Close' : 'Skip', cls: 'ghost', onClick: () => { if (required) { UI.toast('An answered call needs an outcome.', 'warn'); return false; } } }, { label: 'Save outcome', cls: 'primary', icon: 'check', close: false, onClick: () => { save(); return false; } }] });
    const host = RV.$('#co', m.el); let picker = null; if (required) { const x = RV.$('[data-close]', m.el); if (x) x.remove(); }
    const sel = () => crm.DISPOSITIONS.find((d) => d.code === S.code);
    const draw = () => {
      const d = sel(); const act = d ? d.action : '';
      const notes = lead ? lead.history.slice(-2).reverse().map((h) => `<li><b>${esc(h.text)}</b><small>${esc(h.by)} · ${RV.fmtDT(h.at)}</small></li>`).join('') : '';
      host.innerHTML = `${lead ? `<div class="co-card">${UI.badge(crm.statusOf(lead), crm.STATUS_TONE[crm.statusOf(lead)])}<span>${esc(RV.name('courses', lead.courseId))}</span><span class="muted">${esc(lead.source)}</span>${lead.fu && lead.fu.count ? `<span class="muted">${lead.fu.count} earlier follow-up${lead.fu.count > 1 ? 's' : ''}</span>` : ''}</div>${notes ? `<ul class="timeline co-tl">${notes}</ul>` : ''}` : ''}
        <div class="sec-t">Outcome</div><div class="co-disp">${list.map((x) => `<button type="button" class="co-d ${S.code === x.code ? 'on' : ''}" data-d="${x.code}">${esc(x.label)}</button>`).join('')}</div>
        ${d ? `${!lead && ['follow_up', 'callback', 'appointment'].includes(act) ? `<div class="sec-t">Create the lead for this caller</div><div class="co-grid"><div class="field"><label>Name <i>*</i></label><input id="co-cn" value="${esc(S.cName)}"></div><div class="field"><label>Course of interest</label><select id="co-cc">${RV.opt.allCourses(true).map((o) => `<option value="${o.v}" ${o.v === S.cCourse ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></div></div>` : ''}<div class="field"><label>Notes${d.requiresNote ? ' <i>*</i>' : ''}</label><textarea id="co-n" rows="3" placeholder="${act === 'invalid' ? 'Why is this lead invalid?' : 'What was discussed?'}">${esc(S.notes)}</textarea></div>` : ''}
        ${act === 'follow_up' || act === 'callback' ? `<div class="sec-t">Next follow-up</div><div class="co-grid"><div class="field"><label>Date</label><input type="date" id="co-fd" min="${RV.today()}" value="${S.date}"></div><div class="field"><label>Time</label><input type="time" id="co-ft" value="${S.time}"></div><div class="field"><label>Type</label><div class="co-seg">${crm.FU_TYPES.map((t, i) => `<button type="button" class="${S.type === i ? 'on' : ''}" data-t="${i}">${t}</button>`).join('')}</div></div></div>` : ''}
        ${act === 'appointment' ? `<div class="sec-t">Counselling appointment</div><div class="co-grid"><div class="field"><label>Date</label><input type="date" id="co-ad" min="${RV.today()}" value="${S.aDate}"></div><div class="field"><label>Counsellor <small>(optional)</small></label><select id="co-h"><option value="">Any free counsellor</option>${crm.hosts().map((h) => `<option value="${h.id}" ${S.host === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></div></div><div id="co-sl"></div>` : ''}
        ${S.err ? `<div class="late-note">${ic('alert', 15)} ${esc(S.err)}</div>` : ''}`;
      if (act === 'appointment') { slotState.date = S.aDate; slotState.time = S.aTime; picker = crm.slotPicker(RV.$('#co-sl', host), slotState, () => { S.aTime = slotState.time; }); }
    };
    host.onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { S.code = b.dataset.d; S.err = ''; draw(); return; } const t = e.target.closest('[data-t]'); if (t) { S.type = +t.dataset.t; draw(); } };
    host.oninput = (e) => { const el = e.target; if (el.id === 'co-n') S.notes = el.value; else if (el.id === 'co-fd') S.date = el.value; else if (el.id === 'co-ft') S.time = el.value; else if (el.id === 'co-cn') S.cName = el.value; };
    host.onchange = (e) => { const el = e.target; if (el.id === 'co-ad') { S.aDate = el.value; S.aTime = ''; draw(); } else if (el.id === 'co-h') S.host = el.value; else if (el.id === 'co-cc') S.cCourse = el.value; };
    const save = () => {
      const d = sel(); if (!d) { S.err = 'Choose an outcome.'; return draw(); }
      if (d.requiresNote && !S.notes.trim()) { S.err = d.action === 'invalid' ? 'Add a note explaining why this lead is invalid.' : 'Notes are required for this outcome.'; return draw(); }
      if (!lead && ['follow_up', 'callback', 'appointment'].includes(d.action)) { if (!S.cName.trim()) { S.err = 'Enter the caller’s name to create the lead.'; return draw(); } ctx.name = S.cName.trim(); ctx.lead = crm.createLead({ name: ctx.name, mobile: ctx.mobile || '', courseId: S.cCourse, counsellorId: RV.me().id, source: 'Call', validation: 'Valid' }); }
      if ((d.action === 'follow_up' || d.action === 'callback') && (!S.date || S.date < RV.today())) { S.err = 'Pick a follow-up date that is not in the past.'; return draw(); }
      if (d.action === 'appointment' && !S.aTime) { S.err = 'Pick a free appointment slot.'; return draw(); }
      const r = crm.saveOutcome(ctx, { d, notes: S.notes.trim(), date: S.date, time: S.time, type: S.type, aDate: S.aDate, aTime: S.aTime, host: S.host });
      if (r.error) { S.err = r.error; S.aTime = ''; return draw(); }
      saved = true; m.close(); UI.toast(r.msg); if (done) done(r);
    };
    draw();
  };

  crm.saveOutcome = (ctx, v) => {
    const lead = ctx.lead; const d = v.d; let msg = 'Outcome saved.'; let appt = null;
    if (lead) {
      if (d.action === 'follow_up' || d.action === 'callback') {
        lead.fu = { type: v.type, time: v.time, count: ((lead.fu && lead.fu.count) || 0) + 1 }; lead.nextFollowUp = v.date; lead.validation = 'Valid'; if (lead.stage === 'New') RV.moveLead(lead, 'Contacted');
        msg = `${crm.FU_TYPES[v.type]} follow-up set for ${RV.fmtDate(v.date)} ${t12(v.time)}.`;
      } else if (d.action === 'appointment') {
        const b = crm.bookAppointment(lead, { date: v.aDate, time: v.aTime, hostId: v.host, notes: v.notes }); if (b.error) return b; appt = b.rec; msg = `Appointment booked — ${RV.fmtDate(v.aDate)} ${t12(v.aTime)}.`;
      } else if (d.action === 'invalid') { crm.validate(lead, false, v.notes); msg = 'Lead marked invalid and returned to the unassigned pool.'; }
      else if (lead.stage === 'New' && ctx.answered !== false) RV.moveLead(lead, 'Contacted');
      RV.logLead(lead, `Call${ctx.secs != null ? ' (' + String(Math.floor(ctx.secs / 60)).padStart(2, '0') + ':' + String(ctx.secs % 60).padStart(2, '0') + ')' : ''}: ${d.label}${v.notes ? ' — ' + v.notes : ''}`);
    }
    let call = ctx.callId && RV.get('calls', ctx.callId);
    if (call) Object.assign(call, { name: ctx.name || call.name, enquiryId: lead ? lead.id : call.enquiryId, outcome: d.label, disposition: d.code, notes: v.notes, disposed: true, disposedAt: RV.stamp() });
    else { call = { id: RV.uid('CL', 3), at: RV.stamp(), direction: 'Outbound', name: ctx.name, mobile: ctx.mobile, enquiryId: lead ? lead.id : '', agentId: RV.me().id, duration: ctx.secs || 0, outcome: d.label, disposition: d.code, answered: ctx.answered !== false, notes: v.notes, recording: 'REC-' + (10000 + Math.floor(Math.random() * 89999)) + '.mp3', recovered: true, disposed: true }; RV.db.calls.unshift(call); }
    if (ctx.missedId) { const mc = RV.get('calls', ctx.missedId); if (mc) { mc.recovered = true; mc.acknowledged = true; } }
    if (ctx.stored) ctx.stored.status = 'Done'; else if (ctx.key) RV.db.followups.push({ id: RV.uid('FU', 3), key: ctx.key, status: 'Done', kind: ctx.studentId ? 'Student' : 'Enquiry', refId: ctx.studentId || (lead && lead.id), name: ctx.name, mobile: ctx.mobile, reason: ctx.reason || '', source: ctx.src || 'Auto', due: RV.today(), agentId: RV.me().id });
    crm.unlock(lead); crm.setAgent('available');
    RV.feed('enquiry', `${RV.me().name} called ${ctx.name}: ${d.label}`, { roles: ['admin', 'telecaller', 'counsellor'] }); RV.audit('telecaller', 'Call logged', `${call.id} · ${ctx.name} (${ctx.mobile}) · ${d.label}${v.notes ? ' · ' + v.notes : ''}`); RV.save();
    return { call, appt, msg };
  };

  /* ---------- counselling wizard: Profile -> Course & fees -> Payment -> Terms & convert ---------- */
  crm.WIZ = [['Profile & goals', 'user'], ['Course & fees', 'book'], ['Payment', 'wallet'], ['Terms & convert', 'check']];
  crm.counselWizard = (a, after) => {
    const lead = RV.get('enquiries', a.enquiryId); if (!lead) return UI.toast('This appointment is not linked to an enquiry.', 'warn');
    if (!['Scheduled', 'Rescheduled', 'In Counselling', 'Awaiting Terms'].includes(a.status)) return UI.toast('This appointment is ' + a.status.toLowerCase() + '.', 'warn');
    const w = (a.wiz = a.wiz || { step: 0, p: { qualification: '', dob: '', gender: 'Female', address: '', goals: lead.notes || '' }, c: { instituteId: lead.instituteId, batchId: '', courseId: lead.courseId, fee: 0, discount: 0, why: '' }, pay: { amount: 0, method: 'UPI', ref: '' } });
    const course = () => RV.get('courses', w.c.courseId) || {}; if (!w.c.fee) w.c.fee = Math.round((course().hours || 40) * 100);
    const net = () => Math.max(0, +w.c.fee - Math.round(+w.c.fee * (+w.c.discount || 0) / 100));
    const paid = () => (+w.pay.amount || 0); const payState = () => (paid() >= net() && net() > 0 ? 'Paid' : paid() > 0 ? 'Partial' : 'Pending');
    let err = '';
    const m = UI.modal({ title: 'Counselling — ' + esc(a.title), subtitle: `${esc(a.id)} · ${RV.fmtDate(a.date)} ${t12(a.time)} · ${esc(RV.name('users', a.hostId))}`, size: 'lg', persistent: true, body: '<div id="cw"></div>', footer: [] });
    const host = RV.$('#cw', m.el);
    const opts = (arr, cur) => arr.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(cur) ? 'selected' : ''}>${esc(o.l)}</option>`).join('');
    const stepBody = () => {
      if (w.step === 0) return `<div class="co-grid"><div class="field"><label>Prior qualification</label><select data-p="qualification"><option value="">— Select —</option>${RV.QUALIFICATIONS.map((q) => `<option ${q === w.p.qualification ? 'selected' : ''}>${esc(q)}</option>`).join('')}</select></div><div class="field"><label>Date of birth</label><input type="date" data-p="dob" value="${esc(w.p.dob)}"></div><div class="field"><label>Gender</label><select data-p="gender">${['Female', 'Male', 'Other'].map((g) => `<option ${w.p.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div></div><div class="field"><label>Address</label><input data-p="address" value="${esc(w.p.address)}"></div><div class="field"><label>Enquiry notes</label><textarea data-p="goals" rows="3">${esc(w.p.goals)}</textarea></div>`;
      if (w.step === 1) return `<div class="co-grid"><div class="field"><label>Institute</label><select data-c="instituteId">${opts(RV.opt.allInstitutes(), w.c.instituteId)}</select></div><div class="field"><label>Batch</label><select data-c="batchId"><option value="">Select batch…</option>${opts(RV.opt.allBatches(w.c.instituteId), w.c.batchId)}</select></div><div class="field"><label>Course</label><select data-c="courseId">${opts(RV.opt.allCourses(true), w.c.courseId)}</select></div><div class="field"><label>Course fee (₹)</label><input type="number" min="0" data-c="fee" value="${w.c.fee}"></div><div class="field"><label>Discount %</label><input type="number" min="0" max="100" data-c="discount" value="${w.c.discount}"></div><div class="field"><label>Net fee</label><div class="co-net">₹ ${net().toLocaleString()}</div></div></div>${+w.c.discount ? `<div class="field"><label>Discount reason <i>*</i></label><input data-c="why" value="${esc(w.c.why)}" placeholder="Decided by the branch head"></div>` : ''}`;
      if (w.step === 2) return `<div class="co-sum">Net fee <b>₹ ${net().toLocaleString()}</b> · ${UI.badge(payState(), payState() === 'Paid' ? 'green' : payState() === 'Partial' ? 'amber' : 'gray')}</div><div class="co-grid"><div class="field"><label>Amount paid now (₹)</label><input type="number" min="0" data-pay="amount" value="${w.pay.amount}"></div><div class="field"><label>Method</label><select data-pay="method">${['UPI', 'Cash', 'Card', 'Bank transfer'].map((x) => `<option ${w.pay.method === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="field"><label>Reference</label><input data-pay="ref" value="${esc(w.pay.ref)}" placeholder="Txn / receipt no."></div></div>`;
      return `${UI.kv([['Learner', esc(lead.name)], ['Course', esc(course().name || '—')], ['Batch', esc(RV.name('batches', w.c.batchId))], ['Institute', esc(RV.name('institutes', w.c.instituteId))], ['Net fee', '₹ ' + net().toLocaleString()], ['Paid', '₹ ' + paid().toLocaleString() + ' · ' + payState()]])}<label class="co-terms"><input type="checkbox" data-terms ${w.terms ? 'checked' : ''}> The learner accepted the admission terms, fee schedule and refund policy.</label>`;
    };
    const draw = () => {
      host.innerHTML = `<ol class="flow co-steps">${crm.WIZ.map((s, i) => `<li class="${i < w.step ? 'done' : i === w.step ? 'on' : ''}"><span>${i + 1}</span>${s[0]}</li>`).join('')}</ol>${err ? `<div class="late-note">${ic('alert', 15)} ${esc(err)}</div>` : ''}<div class="co-step">${stepBody()}</div>`;
      m.setFooter([{ label: 'Close', cls: 'ghost' }].concat(w.step > 0 ? [{ label: 'Back', cls: 'ghost', icon: 'chevl', close: false, onClick: () => { w.step--; err = ''; RV.save(); draw(); return false; } }] : []).concat([{ label: w.step === 3 ? 'Accept & convert to student' : 'Save & next', cls: 'primary', icon: w.step === 3 ? 'userplus' : 'chevr', close: false, onClick: () => { next(); return false; } }]));
    };
    host.oninput = (e) => { const el = e.target; const k = ['p', 'c', 'pay'].find((x) => el.dataset[x]); if (k) { w[k][el.dataset[k]] = el.type === 'number' ? +el.value : el.value; if (k === 'c' && ['fee', 'discount'].includes(el.dataset.c)) RV.$('.co-net', host) && (RV.$('.co-net', host).textContent = '₹ ' + net().toLocaleString()); } if (el.dataset.terms !== undefined) w.terms = el.checked; };
    host.onchange = (e) => { const el = e.target; if (el.dataset.c === 'instituteId') { w.c.batchId = ''; w.c.instituteId = el.value; draw(); } else if (el.dataset.c === 'courseId') { w.c.courseId = el.value; w.c.fee = 0; w.c.fee = Math.round((course().hours || 40) * 100); draw(); } else if (el.dataset.c === 'discount') draw(); else if (el.dataset.terms !== undefined) w.terms = el.checked; };
    const next = () => {
      err = '';
      if (w.step === 1) { if (!w.c.batchId) err = 'Choose a batch.'; else if (+w.c.discount > 0 && !String(w.c.why).trim()) err = 'Add the reason for the discount.'; }
      if (w.step === 2 && paid() > net()) err = 'Amount paid is more than the net fee.';
      if (w.step === 3 && !w.terms) err = 'The learner must accept the terms before converting.';
      if (err) return draw();
      if (w.step === 0 && a.status !== 'In Counselling') { a.status = 'In Counselling'; RV.logLead(lead, 'Counselling started'); }
      if (w.step === 2) { a.status = 'Awaiting Terms'; a.payment = { net: net(), paid: paid(), state: payState(), method: w.pay.method, ref: w.pay.ref }; RV.logLead(lead, `Counselling payment ${payState()} — ₹${paid()} of ₹${net()}`); }
      if (w.step < 3) { w.step++; RV.save(); return draw(); }
      const res = crm.convertLead(lead, { instituteId: w.c.instituteId, batchId: w.c.batchId, courseId: w.c.courseId, gender: w.p.gender, dob: w.p.dob, qualification: w.p.qualification, address: w.p.address });
      a.status = 'Converted'; a.studentId = res.rec.id; a.notes = (a.notes ? a.notes + '\n' : '') + 'Converted to student ' + res.rec.id; RV.audit('appointments', 'Converted', a.id); RV.save(); m.close(); UI.toast(`Converted — ${res.rec.id} created.`); if (after) after(); setTimeout(() => RV.showCredentials(res.rec, res.pw), 250);
    };
    draw();
  };
})();
