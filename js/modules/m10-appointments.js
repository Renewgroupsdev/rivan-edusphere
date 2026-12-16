/* Module 10 — Appointments (ERP appointment page flow): counselling on a 45-min slot grid with host availability, month / week / day
   calendar with a slide-over panel, counselling wizard (Scheduled -> In Counselling -> Awaiting Terms -> Invoiced -> Converted),
   consultation-only list. Counselling appointments only. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const TYPES = ['Counselling']; const TC = { Counselling: '#1768c4' };
  const STAT = ['Scheduled', 'Rescheduled', 'In Counselling', 'Awaiting Terms', 'Invoiced', 'Converted', 'Consultation Only', 'Completed', 'Cancelled', 'No-show']; const LIVE = ['Scheduled', 'Rescheduled'];
  const HIDDEN_CAL = ['Converted', 'Consultation Only', 'Invoiced'];
  const crm = () => RV.crm; const ACTIVE = () => crm().LIVE_APPT;
  const isC = (a) => a.type === 'Counselling'; const paid = (a) => (a.payment && a.payment.paid > 0) || (a.consult && a.consult.fee > 0);
  const tone = { Scheduled: 'blue', Rescheduled: 'amber', 'In Counselling': 'amber', 'Awaiting Terms': 'amber', Invoiced: 'violet', Converted: 'green', 'Consultation Only': 'gray', Completed: 'green', Cancelled: 'red', 'No-show': 'red' };
  const badge = (s) => UI.badge(s, tone[s]); const inr = (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN');
  const cal = { mode: 'week', date: RV.today(), type: '' };
  const mm = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5); const p2 = (n) => String(n).padStart(2, '0');
  const canBook = () => RV.can('appointments', 'create');

  const rows = () => (['admin', 'telecaller', 'counsellor'].includes(RV.me().role) ? RV.db.appointments.filter(isC) : []);
  const canManage = () => RV.can('appointments', 'edit');
  const followup = (o) => { RV.db.followups.push(Object.assign({ id: RV.uid('FU', 3), status: 'Open', agentId: (RV.db.users.find((u) => u.role === 'telecaller' && u.status === 'Active') || RV.me()).id, due: RV.addDays(RV.today(), 1) }, o)); };
  const clashOf = (hid, date, time, dur, ign) => RV.db.appointments.find((x) => x.id !== ign && x.hostId === hid && x.date === date && ACTIVE().includes(x.status) && mm(x.time) < mm(time) + dur && mm(time) < mm(x.time) + (x.duration || 30));
  const leadOf = (a) => a.enquiryId && RV.get('enquiries', a.enquiryId);

  /* WhatsApp confirmation (ERP offers a wa.me link after booking) */
  (RV.crm = RV.crm || {}).waLink = (a) => { const l = leadOf(a); const num = String((l && l.mobile) || '').replace(/\D/g, ''); const msg = `Hi ${a.title}, your counselling appointment at Rivan is confirmed for ${RV.fmtDate(a.date)} at ${crm().t12(a.time)} with ${RV.name('users', a.hostId)}. ${a.meetLink ? 'Join online: ' + a.meetLink : 'Please carry your ID and certificates.'} Reply here to reschedule.`; return 'https://wa.me/' + (num.length === 10 ? '91' + num : num) + '?text=' + encodeURIComponent(msg); };
  RV.crm.afterBook = (a, after) => { const m = UI.modal({ title: 'Appointment booked', subtitle: `${esc(a.title)} · ${RV.fmtDate(a.date)} ${crm().t12(a.time)}`, size: 'sm', body: `<p>${esc(RV.name('users', a.hostId))} will see this slot as busy. Send the learner a confirmation?</p>`, footer: [{ label: 'Done', cls: 'ghost', onClick: () => { if (after) after(); } }, { label: 'Send WhatsApp confirmation', cls: 'primary', icon: 'send', close: false, onClick: () => { window.open(crm().waLink(a), '_blank'); m.close(); if (after) after(); return false; } }] }); };

  /* ---------- counselling booking: look the person up by mobile, then pick a free slot ---------- */
  const HEARD = { 'Hoarding / Pamphlet': 'Campaign', YouTube: 'Social Media', Internet: 'Website', 'Referred by a student': 'Referral', 'Our alumni': 'Referral', 'Walk-in': 'Walk-in', Other: 'Call' };
  function counsellingForm(pre, after) {
    pre = pre || {}; const st = { date: pre.date || RV.addDays(RV.today(), 1), time: pre.time || '', host: pre.hostId || '' }; let lead = pre.enquiryId ? RV.get('enquiries', pre.enquiryId) : null; let picker = null; let isNew = false;
    const courses = RV.opt.allCourses(true);
    const m = UI.modal({ title: 'Book counselling appointment', subtitle: 'Look the learner up by mobile number, then pick a free 45-minute slot.', size: 'md', persistent: true,
      body: `<div class="field"><label>Mobile <i>*</i></label><input id="cb-m" inputmode="numeric" maxlength="10" placeholder="10-digit mobile" value="${esc(lead ? lead.mobile : '')}" ${lead ? 'readonly' : ''}></div><div id="cb-info"></div><div id="cb-new" hidden><div class="co-grid"><div class="field"><label>Name <i>*</i></label><input id="cb-n"></div><div class="field"><label>Course of interest</label><select id="cb-c">${courses.map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></div><div class="field"><label>Heard about us from</label><select id="cb-hf">${Object.keys(HEARD).map((h) => `<option>${h}</option>`).join('')}</select></div></div></div>
        <div class="co-grid"><div class="field"><label>Date</label><input type="date" id="cb-d" min="${RV.today()}" value="${st.date}"></div><div class="field"><label>Counsellor <small>(optional)</small></label><select id="cb-h"><option value="">Any free counsellor</option>${crm().hosts().map((h) => `<option value="${h.id}" ${st.host === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></div><div class="field"><label>Mode of appointment</label><select id="cb-mode"><option>In person</option><option>Online</option></select></div><div class="field" id="cb-ml" hidden><label>Google Meet link <i>*</i></label><input id="cb-link" type="url" placeholder="https://meet.google.com/abc-defg-hij"></div></div><div id="cb-s"></div><div class="field"><label>Notes</label><textarea id="cb-n2" rows="2"></textarea></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Book', cls: 'primary', icon: 'check', close: false, onClick: () => { save(); return false; } }] });
    const $ = (s) => RV.$(s, m.el);
    const info = (h) => { $('#cb-info').innerHTML = h; };
    const lookup = () => {
      const v = $('#cb-m').value.replace(/\D/g, ''); lead = null; isNew = false; $('#cb-new').hidden = true; info('');
      if (v.length !== 10) return; const l = RV.db.enquiries.filter((x) => x.mobile === v).sort((a, b) => (a.createdOn < b.createdOn ? 1 : -1))[0]; const stu = RV.db.students.find((s) => s.mobile === v);
      if (l && !['Enrolled', 'Not Converted'].includes(l.stage) && l.validation !== 'Invalid') {
        lead = l; const open = RV.db.appointments.find((a) => a.enquiryId === l.id && ACTIVE().includes(a.status));
        info(`<div class="co-card">${crm().sBadge(crm().statusOf(l))}<b>${esc(l.name)}</b><span class="muted">${esc(RV.name('courses', l.courseId))} · ${esc(l.source)}</span></div>${open ? `<div class="late-note">${ic('alert', 15)} This number already has an open appointment (${esc(open.id)} · ${RV.fmtDate(open.date)} ${crm().t12(open.time)}). <button class="link-btn" id="cb-open">Open it</button></div>` : ''}`);
        const ob = $('#cb-open'); if (ob) ob.onclick = () => { m.close(); openPanel(RV.get('appointments', open.id), after); };
      } else if (stu) info(`<div class="co-card">${UI.badge('Existing student', 'green')}<b>${esc(stu.name)}</b><span class="muted">${esc(stu.id)} — to add a course use Enrolment.</span></div>`);
      else { isNew = true; $('#cb-new').hidden = false; info(`<div class="muted">${l && l.validation === 'Invalid' ? 'This number was marked invalid earlier. ' : ''}New learner — enter the details.</div>`); }
    };
    $('#cb-m').addEventListener('input', lookup); if (lead) lookup();
    picker = crm().slotPicker($('#cb-s'), st); $('#cb-d').onchange = (e) => { st.date = e.target.value; st.time = ''; picker.redraw(); }; $('#cb-h').onchange = (e) => { st.host = e.target.value; };
    $('#cb-mode').onchange = (e) => { $('#cb-ml').hidden = e.target.value !== 'Online'; };
    const save = () => {
      let L = lead; if (!L && !isNew) return UI.toast('Enter the learner’s 10-digit mobile number.', 'err');
      if (isNew) { const name = $('#cb-n').value.trim(); if (!name) return UI.toast('Enter the learner’s name.', 'err'); L = crm().createLead({ name, mobile: $('#cb-m').value.trim(), courseId: $('#cb-c').value, source: HEARD[$('#cb-hf').value], counsellorId: RV.me().role === 'telecaller' ? RV.me().id : crm().autoAssign(), validation: 'Valid' }); }
      const mode = $('#cb-mode').value; const meetLink = $('#cb-link').value.trim();
      if (mode === 'Online' && !/^https:\/\/meet\.google\.com\/[a-z0-9-]+/i.test(meetLink)) return UI.toast('Enter a valid Google Meet link (https://meet.google.com/…).', 'err');
      if (!st.time) return UI.toast('Pick a free slot.', 'err'); if (crm().hasLiveAppt(L)) return UI.toast('This lead already has a live appointment.', 'err');
      const r = crm().bookAppointment(L, { date: st.date, time: st.time, hostId: st.host, mode, meetLink, notes: $('#cb-n2').value.trim() }); if (r.error) { UI.toast(r.error, 'err'); return picker.redraw(); }
      m.close(); UI.toast('Appointment booked.'); crm().afterBook(r.rec, after);
    };
  }
  function form(dv, pre, after) { return counsellingForm(pre || {}, after); }
  /* change the counsellor of a live appointment — only counsellors free at that date/time are offered */
  function changeCounsellor(a, after) {
    const free = crm().hosts().filter((h) => h.id !== a.hostId && crm().hostFree(h.id, a.date, a.time, a.id));
    if (!free.length) return UI.toast('No other counsellor is free at ' + RV.fmtDate(a.date) + ' ' + crm().t12(a.time) + '.', 'warn');
    UI.formModal({ title: 'Change counsellor', subtitle: `${esc(a.title)} · ${RV.fmtDate(a.date)} ${crm().t12(a.time)} · now with ${esc(RV.name('users', a.hostId))}`, size: 'sm', submit: 'Change counsellor', values: { hostId: free[0].id },
      fields: [{ key: 'hostId', label: 'New counsellor', type: 'select', required: true, noBlank: true, options: () => free.map((h) => ({ v: h.id, l: h.name })) }],
      onSubmit: (v) => {
        const old = a.hostId; a.hostId = v.hostId; a.notes = (a.notes ? a.notes + '\n' : '') + `Counsellor changed: ${RV.name('users', old)} → ${RV.name('users', v.hostId)}`;
        const l = leadOf(a); if (l) RV.logLead(l, 'Counsellor changed to ' + RV.name('users', v.hostId));
        RV.notify('appointment_booked', { userId: v.hostId, title: 'Appointment assigned to you', text: `${a.title} · ${RV.fmtDate(a.date)} ${crm().t12(a.time)}`, link: '#/appointments' });
        RV.audit('appointments', 'Counsellor changed', `${a.id} · ${a.title} · ${RV.name('users', old)} → ${RV.name('users', v.hostId)}`); RV.save(); UI.toast('Counsellor changed.'); after();
      } });
  }
  function reschedule(a, after) {
    if (isC(a)) {
      const st = { date: a.date, time: '', ignoreId: a.id }; let pk = null;
      const m = UI.modal({ title: 'Reschedule', subtitle: `${esc(a.title)} · currently ${RV.fmtDate(a.date)} ${crm().t12(a.time)}`, size: 'md', persistent: true, body: `<div class="field"><label>New date</label><input type="date" id="rs-d" min="${RV.today()}" value="${st.date}"></div><div id="rs-s"></div><div class="field"><label>Reason <i>*</i></label><input id="rs-r"></div>`,
        footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Reschedule', cls: 'primary', close: false, onClick: () => {
          const why = RV.$('#rs-r', m.el).value.trim(); if (!st.time) { UI.toast('Pick a free slot.', 'err'); return false; } if (!why) { UI.toast('Give a reason.', 'err'); return false; }
          const sl = crm().slots(st.date, a.id).find((s) => s.time === st.time); if (!sl || !sl.available) { UI.toast('That slot is no longer free.', 'err'); pk.redraw(); return false; }
          if (!sl.hosts.includes(a.hostId)) a.hostId = sl.hosts[0]; a.date = st.date; a.time = st.time; a.duration = crm().SLOT_MIN; a.status = 'Rescheduled'; a.rescheduled++; a.notes = (a.notes ? a.notes + '\n' : '') + `Rescheduled: ${why}`;
          const l = leadOf(a); if (l) { l.nextFollowUp = a.date; RV.logLead(l, `Appointment rescheduled to ${RV.fmtDate(a.date)} ${crm().t12(a.time)}`); } RV.notify('appointment_booked', { userId: a.hostId, title: 'Appointment rescheduled', text: `${a.title} → ${RV.fmtDate(a.date)} ${crm().t12(a.time)}`, link: '#/appointments' }); RV.audit('appointments', 'Rescheduled', `${a.id} · ${a.title} → ${RV.fmtDate(a.date)} ${crm().t12(a.time)} · ${why}`); RV.save(); m.close(); UI.toast('Rescheduled.'); after(); return false; } }] });
      pk = crm().slotPicker(RV.$('#rs-s', m.el), st); RV.$('#rs-d', m.el).onchange = (e) => { st.date = e.target.value; st.time = ''; pk.redraw(); }; return;
    }
    UI.formModal({ title: 'Reschedule', subtitle: `${esc(a.title)} · currently ${RV.fmtDate(a.date)} ${a.time}`, size: 'sm', submit: 'Reschedule', values: { date: a.date, time: a.time },
      fields: [{ key: 'date', label: 'New date', type: 'date', required: true, min: RV.today() }, { key: 'time', label: 'New time', type: 'time', required: true }, { key: 'reason', label: 'Reason', required: true }],
      validate: (v) => { const clash = clashOf(a.hostId, v.date, v.time, a.duration || 30, a.id); return clash ? 'Host already booked at that time.' : ''; },
      onSubmit: (v) => { a.date = v.date; a.time = v.time; a.status = 'Rescheduled'; a.rescheduled++; a.notes = (a.notes ? a.notes + '\n' : '') + `Rescheduled: ${v.reason}`; RV.audit('appointments', 'Rescheduled', `${a.id} · ${a.title} → ${RV.fmtDate(a.date)} ${a.time} · ${v.reason}`); RV.save(); UI.toast('Rescheduled — participant notified.'); after(); } });
  }
  /* cancel (ERP CancelAppointmentDialog): counselling only while Scheduled and nothing is collected; reason mandatory, max 255 */
  function cancel(a, after, noShow) {
    if (!LIVE.includes(a.status)) return UI.toast('Only a Scheduled appointment can be cancelled.', 'warn');
    if (isC(a) && paid(a)) return UI.toast('A payment is recorded — this appointment can no longer be cancelled.', 'warn');
    if (isC(a) && !noShow && !RV.act('cancel-appointment')) return UI.toast('You do not have permission to cancel appointments.', 'warn');
    const m = UI.modal({ title: noShow ? 'Mark no-show' : 'Cancel appointment', subtitle: `${esc(a.title)} · ${RV.fmtDate(a.date)} ${crm().t12 ? crm().t12(a.time) : a.time}`, size: 'sm', persistent: true,
      body: `<div class="field"><label>Reason <i>*</i></label><textarea id="cx-r" rows="3" maxlength="255" placeholder="${noShow ? 'What happened?' : 'Write why the appointment is being cancelled.'}"></textarea><small class="muted"><span id="cx-n">0</span>/255</small></div><div id="cx-e" class="late-note" hidden></div>`,
      footer: [{ label: 'Keep it', cls: 'ghost' }, { label: noShow ? 'Mark no-show' : 'Cancel appointment', cls: 'danger', close: false, onClick: () => {
        const n = RV.$('#cx-r', m.el).value.trim(); if (!n) { const e = RV.$('#cx-e', m.el); e.hidden = false; e.textContent = noShow ? 'Add a note.' : 'Write why the appointment is being cancelled.'; return false; }
        a.status = noShow ? 'No-show' : 'Cancelled'; a.notes = (a.notes ? a.notes + '\n' : '') + (noShow ? 'No-show: ' : 'Cancelled: ') + n;
        const L = leadOf(a); if (L) { RV.logLead(L, (noShow ? 'No-show: ' : 'Appointment cancelled: ') + n); L.nextFollowUp = RV.addDays(RV.today(), 1); }
        if (isC(a)) followup({ kind: a.enquiryId ? 'Enquiry' : 'Student', refId: a.enquiryId || a.studentId, name: a.title, mobile: L ? L.mobile : '', reason: 'Re-book ' + (noShow ? 'missed' : 'cancelled') + ' counselling', source: 'Appointment' });
        RV.audit('appointments', a.status, `${a.id} · ${a.title} · ${RV.fmtDate(a.date)} ${a.time} · ${n}`); RV.save(); m.close(); UI.toast(`Marked ${a.status}. The slot is free again.${isC(a) ? ' Re-booking follow-up created.' : ''}`, 'warn'); after(); return false; } }] });
    RV.$('#cx-r', m.el).addEventListener('input', (e) => { RV.$('#cx-n', m.el).textContent = e.target.value.length; });
  }

  /* ---------- slide-over panel (ERP calendar panel) ---------- */
  let panelEl = null;
  function closePanel() { if (panelEl) { panelEl.remove(); panelEl = null; } }
  function openPanel(a, after) {
    closePanel(); if (!a) return; const L = leadOf(a); const P = a.payment; const pay = a.consult ? (a.consult.free ? 'Free consultation' : 'Consultation ' + inr(a.consult.fee)) : P ? P.state : isC(a) ? 'Pending' : '—';
    const done = () => { closePanel(); after(); };
    panelEl = document.createElement('div'); panelEl.className = 'ap-ov'; panelEl.innerHTML = `<aside class="ap-pn" role="dialog" aria-label="Appointment"><div class="ap-h"><div class="ap-av">${UI.avatar(a.title, 46)}</div><div><b>${esc(a.title)}</b><small>${esc(a.id)}${a.studentId ? ' · ' + esc(a.studentId) : ''}</small></div><button class="icon-btn" data-x aria-label="Close">${ic('x', 18)}</button></div>
      <div class="ap-b">${badge(a.status)}<span class="tdot" style="--c:${TC[a.type]}"></span>${esc(a.type)}${UI.kv([['When', `${RV.fmtDate(a.date)} · ${isC(a) ? crm().t12(a.time) : esc(a.time)} (${a.duration || 30} min)`], ['Mobile', esc(L ? L.mobile : '—')], ['Host', esc(RV.name('users', a.hostId))], ['Mode', esc(a.mode || '—')], ['Location', esc(a.location || '—')], ['Meeting link', a.meetLink ? `<a href="${esc(a.meetLink)}" target="_blank" rel="noopener">Join Google Meet</a>` : '—'], ['Course fee', a.counsel ? inr(a.counsel.fee) : P ? inr(P.net) : '—'], ['Payment mode', esc(a.counsel ? a.counsel.mode : pay)], ['Rescheduled', a.rescheduled + ' time(s)']].concat(a.discount ? [['Discount', `${a.discount.type === 'percent' ? a.discount.value + '%' : inr(a.discount.value)} · ${a.discount.status}`]] : []).concat(a.invoice ? [['Invoice', esc(a.invoice.no)]] : []))}${a.notes ? `<div class="sec-t">Notes</div><p style="white-space:pre-line">${esc(a.notes)}</p>` : ''}</div>
      <div class="ap-f"></div></aside>`;
    document.body.appendChild(panelEl);
    const btn = (id, label, cls, ico) => `<button class="btn ${cls}" data-pa="${id}">${ico ? ic(ico, 15) : ''}${label}</button>`; let h = '';
    if (L) h += `<button class="btn ghost" data-pa="view">${ic('eye', 15)}Details</button>`;
    if (canManage() && isC(a) && a.enquiryId && (ACTIVE().includes(a.status) || (['Completed', 'Consultation Only'].includes(a.status) && a.counsel)) && RV.act('consultation-form')) h += btn('wiz', a.counsel ? 'View counselling' : ['Scheduled', 'Rescheduled'].includes(a.status) ? 'Start counselling' : 'Continue counselling', 'primary', 'user');
    if (canManage() && LIVE.includes(a.status)) h += btn('rs', 'Reschedule', 'ghost', 'clock');
    if (canManage() && isC(a) && LIVE.includes(a.status)) h += btn('cc', 'Change counsellor', 'ghost', 'userplus');
   
    if (canManage() && LIVE.includes(a.status)) h += btn('ns', 'No-show', 'ghost', 'ban');
    if (canManage() && LIVE.includes(a.status) && !(isC(a) && (paid(a) || !RV.act('cancel-appointment')))) h += btn('cx', 'Cancel', 'danger', 'x');
    if (L && a.status === 'Scheduled' && isC(a)) h += `<a class="btn ghost" href="${crm().waLink(a)}" target="_blank" rel="noopener">${ic('send', 15)}WhatsApp</a>`;
    RV.$('.ap-f', panelEl).innerHTML = h;
    panelEl.addEventListener('click', (e) => {
      if (e.target === panelEl || e.target.closest('[data-x]')) return closePanel(); const b = e.target.closest('[data-pa]'); if (!b) return; const k = b.dataset.pa;
      if (k === 'view') return crm().viewLead(L); if (k === 'wiz') { closePanel(); return crm().counselWizard(a, after); }
      if (k === 'cc') { closePanel(); return changeCounsellor(a, after); } if (k === 'rs') { closePanel(); return reschedule(a, after); } if (k === 'ns') { closePanel(); return cancel(a, after, true); } if (k === 'cx') { closePanel(); return cancel(a, after); }
    });
    requestAnimationFrame(() => panelEl && panelEl.classList.add('in'));
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panelEl && !RV.$('.modal-wrap')) closePanel(); });
  const detail = (a, after) => openPanel(a, after);

  /* ---------- calendar: month / week / day ---------- */
  const HOURS = (list) => { let s = 9, e = 20; list.forEach((a) => { s = Math.min(s, Math.floor(mm(a.time) / 60)); e = Math.max(e, Math.ceil((mm(a.time) + (a.duration || 30)) / 60)); }); return [s, Math.min(24, e)]; };
  const startOfWeek = (iso) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() - d.getDay()); return RV.iso(d); };
  function calendar(panel, after) {
    const list = rows().filter((a) => (!cal.type || a.type === cal.type) && !HIDDEN_CAL.includes(a.status)); const today = RV.today(); const mode = cal.mode;
    const d0 = new Date(cal.date + 'T00:00'); const title = mode === 'month' ? `${RV.MON[d0.getMonth()]} ${d0.getFullYear()}` : mode === 'week' ? `${RV.fmtDate(startOfWeek(cal.date))} – ${RV.fmtDate(RV.addDays(startOfWeek(cal.date), 6))}` : RV.fmtDate(cal.date);
    const chip = (a) => `<button class="chipc ${a.status === 'Cancelled' || a.status === 'No-show' ? 'dead' : a.status === 'Completed' ? 'done' : ''}" data-id="${a.id}" style="--c:${TC[a.type]}"><b>${isC(a) ? crm().t12(a.time) : a.time}</b> ${esc(a.title)}</button>`;
    let body = '';
    if (mode === 'month') {
      const first = new Date(d0.getFullYear(), d0.getMonth(), 1); const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay()); const cells = [];
      for (let i = 0; i < 42; i++) cells.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
      body = `<div class="cal"><div class="cal-h">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div>${d}</div>`).join('')}</div><div class="cal-g">${cells.map((d) => { const iso = RV.iso(d); const ev = list.filter((a) => a.date === iso).sort((a, b) => (a.time > b.time ? 1 : -1)); return `<div class="cal-c ${d.getMonth() !== d0.getMonth() ? 'out' : ''} ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}" data-date="${iso}"><div class="cal-d"><span data-day="${iso}">${d.getDate()}</span>${canBook() && iso >= today ? `<button class="cal-add" data-add="${iso}" title="Book">${ic('plus', 12)}</button>` : ''}</div>${ev.slice(0, 3).map(chip).join('')}${ev.length > 3 ? `<button class="more" data-day="${iso}">+${ev.length - 3} more</button>` : ''}</div>`; }).join('')}</div></div>`;
    } else {
      const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => RV.addDays(startOfWeek(cal.date), i)) : [cal.date]; const vis = list.filter((a) => days.includes(a.date)); const [hs, he] = HOURS(vis); const now = new Date(); const nowM = now.getHours() * 60 + now.getMinutes();
      let rowsH = ''; for (let m = hs * 60; m < he * 60; m += 30) {
        rowsH += `<div class="wk-r ${mode === 'day' ? 'day' : ''}"><div class="wk-t">${m % 60 === 0 ? crm().t12(p2(Math.floor(m / 60)) + ':00') : ''}</div>${days.map((d) => { const ev = vis.filter((a) => a.date === d && mm(a.time) >= m && mm(a.time) < m + 30); const past = d < today || (d === today && m + 30 <= nowM); const free = canBook() && !past && d >= today; const nowLine = d === today && nowM >= m && nowM < m + 30 ? `<i class="nowl" style="top:${Math.round((nowM - m) / 30 * 100)}%"></i>` : '';
          return `<div class="wk-c ${past ? 'past' : ''} ${d === today ? 'today' : ''} ${free && !ev.length ? 'free' : ''}" ${free ? `data-slot="${d}|${p2(Math.floor(m / 60))}:${p2(m % 60)}"` : ''}>${nowLine}${ev.map(chip).join('')}</div>`; }).join('')}</div>`; }
      body = `<div class="wk ${mode}"><div class="wk-h"><div></div>${days.map((d) => `<button class="wk-d ${d === today ? 'today' : ''}" data-day="${d}"><span>${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00').getDay()]}</span><b>${d.slice(8)}</b><small>${list.filter((a) => a.date === d).length} visits</small></button>`).join('')}</div><div class="wk-b">${rowsH}</div></div>`;
    }
    panel.innerHTML = `<div class="cal-bar"><div class="row"><button class="icon-btn" data-nav="-1">${ic('chevl', 18)}</button><h3 class="cal-t">${esc(title)}</h3><button class="icon-btn" data-nav="1">${ic('chevr', 18)}</button><button class="btn ghost sm" data-nav="0">Today</button><div class="co-seg" style="margin-left:10px">${['month', 'week', 'day'].map((v) => `<button class="${mode === v ? 'on' : ''}" data-mode="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div>
      </div>${canBook() ? '<p class="muted" style="margin:0 0 8px">Click a free slot to book.</p>' : ''}${body}`;
    clearInterval(panel._nt); if (mode !== 'month') panel._nt = setInterval(() => { if (!panel.isConnected) return clearInterval(panel._nt); if (!panelEl && !RV.$('.modal-wrap')) calendar(panel, after); }, 60000);
    panel.onclick = (e) => {
      const n = e.target.closest('[data-nav]'); if (n) { const v = +n.dataset.nav; if (!v) cal.date = today; else { const d = new Date(cal.date + 'T00:00'); if (mode === 'month') d.setMonth(d.getMonth() + v); else d.setDate(d.getDate() + v * (mode === 'week' ? 7 : 1)); cal.date = RV.iso(d); } return calendar(panel, after); }
      const md = e.target.closest('[data-mode]'); if (md) { cal.mode = md.dataset.mode; return calendar(panel, after); }
      const t = e.target.closest('[data-type]'); if (t) { cal.type = cal.type === t.dataset.type ? '' : t.dataset.type; return calendar(panel, after); }
      const ad = e.target.closest('[data-add]'); if (ad) return form(null, { date: ad.dataset.add }, after);
      const sl = e.target.closest('[data-slot]'); if (sl && !e.target.closest('.chipc')) { const [d, t2] = sl.dataset.slot.split('|'); return form(null, { date: d, time: t2 }, after); }
      const c = e.target.closest('.chipc'); if (c) return openPanel(RV.get('appointments', c.dataset.id), after);
      const dy = e.target.closest('[data-day]'); if (dy) { cal.date = dy.dataset.day; cal.mode = 'day'; return calendar(panel, after); }
    };
  }

  /* ---------- lists ---------- */
  const amount = (a) => (a.counsel ? inr(a.counsel.fee) : a.payment ? inr(a.payment.net) : a.consult ? inr(a.consult.fee) : '—');
  const payState = (a) => (a.counsel ? a.counsel.mode : a.consult ? (a.consult.free ? 'Free' : 'Paid') : a.payment ? a.payment.state : isC(a) && a.enquiryId ? 'Pending' : '—');
  function mainList(p, redraw) {
    const student = RV.role() === 'student';
    return UI.dataView(p, { mod: 'appointments', entity: 'appointments', noun: 'appointment', idPrefix: 'AP', idPad: 3, addLabel: 'Book appointment', exportName: '', searchPlaceholder: 'Search participant, host, invoice…', sort: 'date', sortDir: -1, canAdd: false,
      stats: student ? (rs) => { const t = RV.today(); return [{ label: 'Appointments', value: rs.length, icon: 'calendar', tone: 'blue' }, { label: 'Upcoming', value: rs.filter((a) => a.date >= t && !['Completed', 'Cancelled', 'No-show'].includes(a.status)).length, icon: 'clock', tone: 'amber' }, { label: 'Completed', value: rs.filter((a) => a.status === 'Completed').length, icon: 'check', tone: 'green' }, { label: 'Cancelled / missed', value: rs.filter((a) => ['Cancelled', 'No-show'].includes(a.status)).length, icon: 'ban', tone: 'red' }]; }
        : (rs) => { const t = RV.today(); const c = rs.filter(isC); const conv = c.filter((a) => a.status === 'Completed' || a.status === 'Converted').length; return [{ label: 'Today’s appointments', value: rs.filter((a) => a.date === t && !['Cancelled'].includes(a.status)).length, icon: 'calendar', tone: 'blue' }, { label: 'Scheduled', value: rs.filter((a) => LIVE.includes(a.status)).length, icon: 'clock', tone: 'amber', sub: 'Waiting for counselling' }, { label: 'In progress', value: rs.filter((a) => ['In Counselling', 'Awaiting Terms', 'Invoiced'].includes(a.status)).length, icon: 'user', tone: 'violet', sub: 'Counselling / terms / invoice' }, { label: 'Counselled', value: RV.pct(conv, c.length) + '%', icon: 'check', tone: 'green', sub: conv + ' of ' + c.length }]; },
      rows: () => rows().filter((a) => !student && isC(a) ? !['Consultation Only'].includes(a.status) : true), search: (a) => a.title + ' ' + a.type + ' ' + RV.name('users', a.hostId) + ' ' + ((a.invoice || {}).no || ''),
      filters: [{ key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(STAT), match: (a, v) => a.status === v }, { key: 'host', label: 'Host', all: 'All hosts', options: () => RV.opt.users(['admin', 'telecaller', 'counsellor', 'mentor']), match: (a, v) => a.hostId === v }, { key: 'from', label: 'From date', type: 'date', match: (a, v) => a.date >= v }, { key: 'to', label: 'To date', type: 'date', match: (a, v) => a.date <= v }],
      columns: [{ key: 'date', label: 'When', sort: (a) => a.date + a.time, render: (a) => `<b>${RV.fmtDate(a.date)}</b><small class="sub">${isC(a) ? crm().t12(a.time) : a.time} · ${a.duration} min</small>`, text: (a) => a.date + ' ' + a.time }, { key: 'title', label: 'Participant', render: (a) => `<b>${esc(a.title)}</b>${a.rescheduled ? `<small class="sub">rescheduled ×${a.rescheduled}</small>` : ''}`, text: (a) => a.title }, { key: 'host', label: 'Host', render: (a) => esc(RV.name('users', a.hostId)), text: (a) => RV.name('users', a.hostId) }, { key: 'status', label: 'Status', render: (a) => badge(a.status), text: (a) => a.status },
        ...(student ? [] : [{ key: 'amt', label: 'Amount', cls: 'num', render: amount, text: amount, sort: (a) => (a.payment ? a.payment.net : 0) }, { key: 'pay', label: 'Payment', render: (a) => (payState(a) === '—' ? '—' : UI.badge(payState(a), payState(a) === 'Paid' || payState(a) === 'Free' ? 'green' : payState(a) === 'Partial' ? 'amber' : 'gray')), text: payState }])],
      onOpen: (a, dv) => openPanel(a, () => dv.refresh()), deletable: RV.can('appointments', 'delete'), canEditRow: () => false,
      toolbar: [{ label: 'Export', icon: 'download', perm: () => RV.act('export-follow-ups') || RV.act('export-leads'), run: () => crm().exportDialog('appointments', ['ID', 'Participant', 'Date', 'Time', 'Host', 'Status', 'Amount', 'Payment'], rows(), (a) => [a.id, a.title, a.date, a.time, RV.name('users', a.hostId), a.status, a.payment ? a.payment.net : '', payState(a)]) }, { label: 'Book counselling', icon: 'plus', cls: 'primary', perm: () => RV.can('appointments', 'create'), run: (dv) => form(dv, null, () => dv.refresh()) }],
      actions: [{ id: 'cn', label: 'Counselling form', icon: 'user', tone: 'success', perm: 'edit', when: (a) => isC(a) && a.enquiryId && (ACTIVE().includes(a.status) || (['Completed', 'Consultation Only'].includes(a.status) && a.counsel)) && RV.act('consultation-form'), run: (a, dv) => crm().counselWizard(a, dv.refresh) }, { id: 'rs', label: 'Reschedule', icon: 'clock', perm: 'edit', when: (a) => LIVE.includes(a.status), run: (a, dv) => reschedule(a, dv.refresh) }, { id: 'ns', label: 'No-show', icon: 'ban', perm: 'edit', when: (a) => LIVE.includes(a.status), run: (a, dv) => cancel(a, dv.refresh, true) }, { id: 'cx', label: 'Cancel', icon: 'x', tone: 'danger', perm: 'edit', when: (a) => LIVE.includes(a.status) && !(isC(a) && (paid(a) || !RV.act('cancel-appointment'))), run: (a, dv) => cancel(a, dv.refresh) }] });
  }
  function consultTab(p) {
    UI.dataView(p, { mod: 'appointments', noun: 'consultation', exportName: '', searchPlaceholder: 'Search learner…', deletable: false, sort: 'date', sortDir: -1, canAdd: false, rows: () => rows().filter((a) => a.status === 'Consultation Only'), search: (a) => a.title + ' ' + (leadOf(a) || {}).mobile,
      banner: `${ic('info', 16)} Learners who took counselling but are not enrolling now. Call them again or book a fresh counselling slot.`,
      columns: [{ key: 'date', label: 'Visit', sort: (a) => a.date, render: (a) => RV.fmtDate(a.date) }, { key: 'title', label: 'Learner', render: (a) => UI.person(a.title, (leadOf(a) || {}).mobile || '', 28), text: (a) => a.title }, { key: 'course', label: 'Course discussed', render: (a) => (a.counsel ? esc(RV.name('courses', a.counsel.courseId)) + `<small class="sub">${inr(a.counsel.fee)} · ${esc(a.counsel.mode)}</small>` : '—'), text: (a) => (a.counsel ? RV.name('courses', a.counsel.courseId) : '') }, { key: 'why', label: 'Reason', render: (a) => esc((a.counsel && a.counsel.reason) || (a.consult && a.consult.reason) || '—') }, { key: 'host', label: 'Counsellor', render: (a) => esc(RV.name('users', a.hostId)) }, { key: 'st', label: 'Lead status', render: (a) => { const l = leadOf(a); return l ? crm().sBadge(crm().statusOf(l)) : '—'; }, text: () => '' }],
      actions: [{ id: 'vl', label: 'View', icon: 'eye', when: (a) => !!leadOf(a), run: (a) => crm().viewLead(leadOf(a)) }, { id: 'call', label: 'Call', icon: 'phone', tone: 'success', perm: () => RV.act('call-lead'), when: (a) => !!leadOf(a), run: (a) => { const l = leadOf(a); crm().dial({ name: l.name, mobile: l.mobile, leadId: l.id }); } }, { id: 'book', label: 'Book again', icon: 'calendar', perm: () => canBook(), when: (a) => leadOf(a) && !crm().hasLiveAppt(leadOf(a)), run: (a, dv) => counsellingForm({ enquiryId: a.enquiryId }, dv.refresh) }] });
  }
  RV.modules.appointments = {
    onExternal() { if (!RV.$('.modal-wrap') && !panelEl && !UI.refreshTables()) RV.rerender(); },
    render(host) {
      closePanel(); const staff = RV.role() !== 'student';
      host.innerHTML = UI.head({ num: 10, group: 'Business Operations', title: 'Appointments', sub: 'Counselling appointments booked on a 45-minute slot grid and completed through the counselling form.', actions: UI.scopeNote() }) +
        UI.flow(['Book free slot', 'Scheduled', 'In Counselling', 'Awaiting Terms (paid)', 'Invoiced', 'Converted to student'], -1, 'Workflow') + '<div id="tabs"></div>';
      const redraw = () => RV.rerender();
      UI.tabs(RV.$('#tabs', host), [{ id: 'cal', label: 'Calendar', icon: 'calendar', show: staff, render: (p) => calendar(p, redraw) }, { id: 'list', label: 'All appointments', icon: 'file', render: (p) => mainList(p, redraw) },
        { id: 'consult', label: 'Consultation only', icon: 'users', show: staff && RV.can('appointments', 'view') && RV.role() !== 'mentor', render: consultTab }], { key: 'appt' });
      const book = sessionStorage.getItem('rv_book'); if (book) { sessionStorage.removeItem('rv_book'); const l = RV.get('enquiries', book); if (l && canBook()) setTimeout(() => form(null, { type: 'Counselling', enquiryId: l.id }, redraw), 300); }
    }
  };
})();
