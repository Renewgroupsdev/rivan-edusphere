/* Module 11 — Telecaller (ERP call-center flow). Call control lives in the global call dock (m22); this module is the work area:
   dialer, follow-up queue, missed-call recovery, call log + details, and (via m24) overview, alerts, audit, status board, masters. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const dur = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  const crm = () => RV.crm;
  let tabsApi = null; let active = null; let unsub = null;
  const sup = () => ['admin', 'institute'].includes(RV.role());
  const OPEN = (l) => !['Enrolled', 'Not Converted'].includes(l.stage) && l.validation !== 'Invalid' && !(RV.crm && RV.crm.enrolPending && RV.crm.enrolPending(l));
  /* a telecaller works only the leads assigned to them; admin / others see all */
  const mine = (l) => !(RV.role() === 'telecaller') || l.counsellorId === RV.me().id;
  const t12 = (t) => crm().t12(t || '10:00');
  const dueAt = (x) => new Date((x.due || RV.today()) + 'T' + (x.time || '09:00') + ':00').getTime();
  const rank = (x) => { const m = (dueAt(x) - Date.now()) / 60000; return m <= 5 ? 0 : m <= 30 ? 1 : 2; };
  const sBadge = (k) => (k && k !== '—' ? crm().sBadge(k) : '—');

  /* ---------- queue: enquiry follow-ups (General / Cool / Hot), stored reminders and automated ones ---------- */
  function queueItems() {
    const out = []; const today = RV.today(); const S = RV.db.settings; const done = new Set(RV.db.followups.filter((f) => f.status === 'Done' && f.key).map((f) => f.key));
    RV.db.followups.filter((f) => f.status === 'Open' && (RV.role() !== 'telecaller' || !f.agentId || f.agentId === RV.me().id)).forEach((f) => { const l = f.kind === 'Enquiry' ? RV.get('enquiries', f.refId) : null; if (l && !OPEN(l)) return; out.push({ id: f.id, src: f.source, name: f.name, mobile: f.mobile, reason: f.reason, due: f.due, time: '10:00', leadId: l ? l.id : '', lead: l || null, stored: f, status: l ? crm().statusOf(l) : '—', type: null, count: 0, caller: f.agentId }); });
    RV.db.enquiries.filter((l) => l.nextFollowUp && OPEN(l) && mine(l)).forEach((l) => out.push({ id: 'lead-' + l.id, src: 'Enquiry follow-up', name: l.name, mobile: l.mobile, reason: `${l.stage} — ${RV.name('courses', l.courseId, 'code')}${l.notes ? ' · ' + l.notes : ''}`, due: l.nextFollowUp, time: (l.fu && l.fu.time) || '10:00', leadId: l.id, lead: l, status: crm().statusOf(l), type: (l.fu && l.fu.type) || 0, count: (l.fu && l.fu.count) || 0, caller: l.counsellorId }));
    RV.db.enquiries.filter((l) => l.stage === 'Application' && mine(l) && !done.has('app:' + l.id) && l.history.length && (l.history[l.history.length - 1].at.slice(0, 10) < RV.addDays(today, -4))).forEach((l) => out.push({ id: 'auto-app-' + l.id, src: 'Incomplete enrollment', name: l.name, mobile: l.mobile, reason: 'Application documents pending for 5+ days', due: today, time: '09:00', leadId: l.id, lead: l, key: 'app:' + l.id, status: crm().statusOf(l), type: null, count: 0, caller: l.counsellorId }));
    RV.db.students.filter((s) => s.status === 'Active').forEach((s) => { const a = RV.attStats(s.id).pct; if (a != null && a < S.minAttendance && !done.has('att:' + s.id)) out.push({ id: 'auto-att-' + s.id, src: 'Low attendance', name: s.name, mobile: s.mobile, reason: `Attendance ${a}% — below ${S.minAttendance}% threshold`, due: today, time: '09:00', studentId: s.id, key: 'att:' + s.id, status: '—', type: null, count: 0, caller: '' }); });
    return out.sort((a, b) => rank(a) - rank(b) || dueAt(a) - dueAt(b));
  }
  const missed = () => RV.db.calls.filter((c) => c.direction === 'Missed' && !c.recovered);

  const ctxOf = (c, extra) => Object.assign({ name: c.name, mobile: c.mobile, leadId: c.leadId, stored: c.stored, key: c.key, src: c.src, reason: c.reason, studentId: c.studentId }, extra || {});
  function startFor(c, o) {
    if (c.leadId) { const l = RV.get('enquiries', c.leadId); if (l && crm().lockOf(l)) return UI.toast(crm().lockText(l) + '.', 'warn'); }
    if (crm().onCallNow()) return UI.toast('You are already on a call.', 'warn');
    active = c; if (!(o && o.stay) && tabsApi) tabsApi.show('dialer');
  }
  const dial = (c, extra) => { if (!RV.act('call-follow-up-lead') && !RV.act('call-lead') && !RV.can('telecaller', 'create')) return UI.toast('You do not have permission to place calls.', 'warn'); return crm().dial(ctxOf(c, extra)); };
  function bookModal(lead, after) {
    const st = { date: RV.addDays(RV.today(), 1), time: '' }; let picker = null;
    const m = UI.modal({ title: 'Book counselling appointment', subtitle: esc(lead.name), size: 'md', body: `<div class="field"><label>Date</label><input type="date" id="bk-d" min="${RV.today()}" value="${st.date}"></div><div id="bk-s"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Book', cls: 'primary', icon: 'check', close: false, onClick: () => { if (!st.time) { UI.toast('Pick a free slot.', 'err'); return false; } const r = crm().bookAppointment(lead, { date: st.date, time: st.time }); if (r.error) { UI.toast(r.error, 'err'); picker.redraw(); return false; } m.close(); UI.toast('Appointment booked.'); if (after) after(); return false; } }] });
    picker = crm().slotPicker(RV.$('#bk-s', m.el), st); RV.$('#bk-d', m.el).onchange = (e) => { st.date = e.target.value; st.time = ''; picker.redraw(); };
  }
  /* ERP "next step": add one or more follow-up notes (note + date + time) in one go */
  function nextStep(lead, after) {
    const entries = []; const S = { date: RV.addDays(RV.today(), 1), time: '10:00', note: '', type: (lead.fu && lead.fu.type) || 0, err: '' };
    const m = UI.modal({ title: 'Add follow-up', subtitle: esc(lead.name) + ' · ' + esc(lead.mobile), size: 'md', persistent: true, body: '<div id="ns"></div>', footer: [] });
    const host = RV.$('#ns', m.el);
    const draw = () => {
      host.innerHTML = `${entries.length ? `<ul class="timeline">${entries.map((e, i) => `<li><b>${esc(e.note)}</b><small>${RV.fmtDate(e.date)} ${t12(e.time)} <button class="link-btn" data-rm="${i}">remove</button></small></li>`).join('')}</ul>` : ''}
        <div class="field"><label>Follow-up note <i>*</i></label><textarea id="ns-n" rows="2">${esc(S.note)}</textarea></div>
        <div class="co-grid"><div class="field"><label>Next follow-up date <i>*</i></label><input type="date" id="ns-d" min="${RV.today()}" value="${S.date}"></div><div class="field"><label>Time</label><input type="time" id="ns-t" value="${S.time}"></div><div class="field"><label>Lead temperature</label><div class="co-seg">${crm().FU_TYPES.map((t, i) => `<button type="button" class="${S.type === i ? 'on' : ''}" data-ty="${i}">${t}</button>`).join('')}</div></div></div>
        ${S.err ? `<div class="late-note">${ic('alert', 15)} ${esc(S.err)}</div>` : ''}<button class="btn ghost sm" id="ns-add" type="button">${ic('plus', 14)} Add follow-up note</button>`;
      m.setFooter([{ label: 'Cancel', cls: 'ghost' }, { label: 'Save follow-up', cls: 'primary', icon: 'check', close: false, onClick: () => { if (S.note.trim()) add(); if (!entries.length) { S.err = 'Add a follow-up note and the next follow-up date.'; draw(); return false; } if (S.err) return false; save(); return false; } }]);
    };
    const add = () => { S.err = ''; if (!S.note.trim() || !S.date) { S.err = 'Add a follow-up note and the next follow-up date.'; return draw(); } if (S.date < RV.today()) { S.err = 'The follow-up date cannot be in the past.'; return draw(); } entries.push({ note: S.note.trim(), date: S.date, time: S.time || '10:00' }); S.note = ''; draw(); };
    const save = () => {
      const first = entries.slice().sort((a, b) => (a.date + a.time > b.date + b.time ? 1 : -1))[0];
      lead.fu = { type: S.type, time: first.time, count: ((lead.fu && lead.fu.count) || 0) + entries.length }; lead.nextFollowUp = first.date; lead.validation = lead.validation === 'Invalid' ? 'Invalid' : 'Valid'; if (lead.stage === 'New') RV.moveLead(lead, 'Contacted');
      entries.forEach((e) => RV.logLead(lead, `Follow-up note (${RV.fmtDate(e.date)} ${t12(e.time)}): ${e.note}`)); RV.audit('telecaller', 'Follow-up added', lead.id); RV.save(); m.close(); UI.toast(`${entries.length} follow-up note${entries.length > 1 ? 's' : ''} saved — next call-back ${RV.fmtDate(first.date)} ${t12(first.time)}.`); if (after) after();
    };
    host.onclick = (e) => { const r = e.target.closest('[data-rm]'); if (r) { entries.splice(+r.dataset.rm, 1); return draw(); } const t = e.target.closest('[data-ty]'); if (t) { S.type = +t.dataset.ty; return draw(); } if (e.target.closest('#ns-add')) add(); };
    host.oninput = (e) => { const id = e.target.id; if (id === 'ns-n') S.note = e.target.value; else if (id === 'ns-d') S.date = e.target.value; else if (id === 'ns-t') S.time = e.target.value; };
    draw();
  }

  /* ---------- dialer ---------- */
  function dialerTab(panel) {
    const q = queueItems(); const miss = missed();
    panel.innerHTML = `<div class="dialer"><aside class="d-queue"><div class="card"><div class="card-h"><h3>Up next</h3><span class="pill brass">${queueItems().length} queued</span></div><div class="dq-list">${miss.map((c) => `<button class="dq" data-miss="${c.id}"><span class="dq-i bad">${ic('phoneoff', 15)}</span><div><b>${esc(c.name)}</b><small>Missed ${RV.ago(c.at)} · ${esc(crm().REASONS[c.reason] || 'Missed')}</small></div></button>`).join('')}${q.map((x) => { const r = rank(x); return `<button class="dq" data-q="${esc(x.id)}"><span class="dq-i ${r === 0 ? 'bad' : ''}">${ic(x.src === 'Low attendance' ? 'alert' : 'clock', 15)}</span><div><b>${esc(x.name)}</b><small>${esc(x.src)} · ${x.due <= RV.today() ? '<span class="txt-bad">due ' + t12(x.time) + '</span>' : RV.fmtDate(x.due)}</small></div></button>`; }).join('') || (miss.length ? '' : UI.empty('check', 'Queue is clear'))}</div></div></aside>
      <section class="d-main card"><div id="d-card"></div></section></div>`;
    const draw = () => {
      const box = RV.$('#d-card', panel); if (!box) return; const live = crm().dock.call;
      if (!active) { box.innerHTML = `<div class="d-idle">${ic('phone', 40)}<h3>Ready to dial</h3><p class="muted">Pick someone from the queue, search a prospect, or enter a number. Calls run in the call dock (bottom-right) so you can keep working on any page.</p><div class="d-find"><select id="d-sel"><option value="">Search enquiry…</option>${RV.db.enquiries.filter((l) => OPEN(l) && mine(l)).map((l) => `<option value="${l.id}">${esc(l.name)} · ${esc(l.mobile)}${crm().lockOf(l) ? ' (on a call)' : ''}</option>`).join('')}</select><input id="d-num" placeholder="…or type a number"><button class="btn primary" id="d-use">Use</button></div><button class="link-btn" id="d-sim" style="margin-top:14px">${ic('phone', 13)} Simulate an incoming call</button></div>`; return; }
      const lead = active.leadId && RV.get('enquiries', active.leadId); const pend = lead && lead.validation === 'Pending'; const me = RV.me();
      box.innerHTML = `<div class="d-head">${UI.avatar(active.name, 62)}<div><h3>${esc(active.name)}</h3><div class="muted">${esc(active.mobile || 'No number')}</div>${lead ? `<div class="row" style="margin-top:6px">${crm().sBadge(crm().statusOf(lead))}<span class="pill">${esc(RV.name('courses', lead.courseId))}</span><span class="pill">${esc(lead.source)}</span></div>` : ''}</div><button class="icon-btn" id="d-clear" title="Change contact">${ic('x', 16)}</button></div>
        ${active.reason ? `<div class="dv-banner" style="margin:14px 0 0">${ic('info', 16)} ${esc(active.reason)}</div>` : ''}${lead ? `<div class="sec-t">Last activity</div><ul class="timeline">${lead.history.slice(-3).reverse().map((h) => `<li><b>${esc(h.text)}</b><small>${esc(h.by)} · ${RV.fmtDT(h.at)}</small></li>`).join('')}</ul>` : ''}
        <div class="d-call ${live ? live.state : ''}"><div class="d-timer" id="d-timer">${live ? (live.state === 'live' ? dur(live.secs) : 'Ringing…') : 'Idle'}</div><div class="d-ctl">${live ? `<span class="muted">Use the call dock (bottom-right) to hold, transfer or end the call.</span>` : `<button class="round go" id="d-go" ${!pend && me.agentStatus !== 'offline' ? '' : 'disabled'} title="${pend ? 'Validate the lead first' : me.agentStatus === 'offline' ? 'Set your status to Available' : 'Call'}">${ic('phone', 22)}</button>`}</div></div>`;
    };
    draw();
    if (unsub) unsub(); unsub = crm().onCall((e) => { if (!RV.$('#d-card')) return; if (e.t === 'tick') { const t = RV.$('#d-timer'); if (t && e.call) t.textContent = e.call.state === 'live' ? dur(e.call.secs) : 'Ringing…'; return; } if (e.t === 'end' || e.t === 'outcome') { active = null; } draw(); if (e.t === 'outcome' && tabsApi) tabsApi.counts(); });
    panel.addEventListener('click', (e) => {
      const m = e.target.closest('[data-miss]'); if (m) { const c = RV.get('calls', m.dataset.miss); startFor({ name: c.name, mobile: c.mobile, leadId: c.enquiryId, reason: 'Missed call recovery', missedId: c.id }, { stay: true }); if (active) active.missedId = c.id; return draw(); }
      const qq = e.target.closest('[data-q]'); if (qq) { const it = queueItems().find((x) => x.id === qq.dataset.q); if (it) { startFor(it, { stay: true }); draw(); } return; }
      if (e.target.closest('#d-use')) { const sel = RV.$('#d-sel', panel).value; const num = RV.$('#d-num', panel).value.trim(); if (sel) { const l = RV.get('enquiries', sel); startFor({ name: l.name, mobile: l.mobile, leadId: l.id }, { stay: true }); } else if (num) active = { name: 'Unknown caller', mobile: num }; else return UI.toast('Choose a prospect or type a number.', 'err'); return draw(); }
      if (e.target.closest('#d-clear')) { if (crm().onCallNow()) return UI.toast('End the current call first.', 'err'); active = null; return draw(); }
      if (e.target.closest('#d-sim')) { crm().simulateIncoming(); return; }
      if (e.target.closest('#d-go')) { if (dial(active, { missedId: active.missedId })) draw(); }
    });
    const pre = sessionStorage.getItem('rv_dial'); if (pre) { sessionStorage.removeItem('rv_dial'); const l = RV.get('enquiries', pre); if (l) { startFor({ name: l.name, mobile: l.mobile, leadId: l.id }, { stay: true }); draw(); } }
  }

  /* ---------- tabs ---------- */
  function missedTab(panel) {
    UI.dataView(panel, { mod: 'telecaller', noun: 'missed call', exportName: RV.act('export-missed-calls') ? 'missed-calls' : '', searchPlaceholder: 'Search caller…', deletable: false, sort: 'at', sortDir: -1,
      rows: () => RV.db.calls.filter((c) => c.direction === 'Missed'), search: (c) => c.name + ' ' + c.mobile + ' ' + RV.name('users', c.agentId),
      stats: (rs) => { const t = RV.today(); return [{ label: 'Total missed calls', value: rs.length, icon: 'phoneoff', tone: 'blue' }, { label: 'Unacknowledged', value: rs.filter((c) => !c.acknowledged && !c.recovered).length, icon: 'bell', tone: 'red' }, { label: 'Missed today', value: rs.filter((c) => c.at.slice(0, 10) === t).length, icon: 'clock', tone: 'violet' }, { label: 'Disconnected mid-call', value: rs.filter((c) => c.reason === 'disconnected').length, icon: 'alert', tone: 'amber' }]; },
      filters: [{ key: 'rsn', label: 'Status', all: 'All statuses', options: () => Object.keys(crm().REASONS).map((k) => ({ v: k, l: crm().REASONS[k] })), match: (c, v) => (c.reason || 'no_answer') === v }, { key: 'rec', label: 'Recovery', all: 'All missed calls', options: () => [{ v: 'open', l: 'Awaiting call-back' }, { v: 'done', l: 'Recovered' }], match: (c, v) => (v === 'open' ? !c.recovered : c.recovered) }],
      banner: `${ic('phoneoff', 16)} Missed inbound calls enter this queue automatically (no answer, rejected, busy, disconnected, failed). Acknowledge to take ownership, then call back — the outcome is logged and the lead updated.`,
      columns: [{ key: 'at', label: 'Missed at', sort: (c) => c.at, render: (c) => RV.fmtDT(c.at) }, { key: 'name', label: 'Customer', render: (c) => UI.person(c.name, c.mobile, 30), text: (c) => c.name }, { key: 'ag', label: 'Telecaller', render: (c) => esc(RV.name('users', c.agentId)), text: (c) => RV.name('users', c.agentId) }, { key: 'lead', label: 'Lead status', render: (c) => { const l = c.enquiryId && RV.get('enquiries', c.enquiryId); return l ? crm().sBadge(crm().statusOf(l)) : '—'; }, text: () => '' }, { key: 'reason', label: 'Status', render: (c) => UI.badge(crm().REASONS[c.reason] || 'No answer', c.reason === 'disconnected' ? 'red' : 'amber'), text: (c) => crm().REASONS[c.reason] || 'No answer' }, { key: 'ack', label: 'Acknowledged', render: (c) => (c.acknowledged ? UI.badge('Yes', 'green') : UI.badge('No', 'amber')), text: (c) => (c.acknowledged ? 'Yes' : 'No') }, { key: 'rec', label: 'Recovery', render: (c) => UI.badge(c.recovered ? 'Recovered' : 'Awaiting call-back', c.recovered ? 'green' : 'amber'), text: (c) => (c.recovered ? 'Recovered' : 'Awaiting') }],
      actions: [{ id: 'cb', label: 'Call back', icon: 'phone', tone: 'success', perm: () => RV.act('call-back-missed-call'), when: (c) => !c.recovered, run: (c) => { dial({ name: c.name, mobile: c.mobile, leadId: c.enquiryId, reason: 'Missed call recovery', missedId: c.id }, { missedId: c.id }); } }, { id: 'ack', label: 'Acknowledge', icon: 'check', perm: () => RV.act('mark-call-alert-read'), when: (c) => !c.recovered && !c.acknowledged, run: (c, dv) => { c.acknowledged = true; RV.save(); UI.toast('Acknowledged.'); dv.refresh(); tabsApi.counts(); } }, { id: 'ok', label: 'Mark recovered', icon: 'check', perm: () => RV.act('mark-call-alert-read'), when: (c) => !c.recovered, run: (c, dv) => { c.recovered = true; c.acknowledged = true; RV.save(); dv.refresh(); tabsApi.counts(); UI.toast('Marked recovered.'); } }] });
  }
  function queueTab(panel) {
    const lk = (x) => !!(x.lead && crm().lockOf(x.lead));
    const dueTxt = (x) => `<span class="${rank(x) === 0 && x.due <= RV.today() ? 'txt-bad' : ''}"><b>${RV.fmtDate(x.due)}</b><small class="sub">${t12(x.time)}${x.due < RV.today() ? ' · overdue' : x.due === RV.today() ? ' · today' : ''}</small></span>`;
    let dvq = null;
    dvq = UI.dataView(panel, { mod: 'telecaller', noun: 'follow-up', exportName: '', searchPlaceholder: 'Search name, phone, caller or reason…', deletable: false, sort: 'due',
      onOpen: (x) => { if (x.lead) crm().viewLead(x.lead); else UI.toast('No lead is linked to this reminder.', 'warn'); }, rows: queueItems, search: (x) => [x.name, x.mobile, x.reason, x.caller ? RV.name('users', x.caller) : ''].join(' '),
      banner: `${ic('bell', 16)} ${RV.role() === 'telecaller' ? 'Your assigned leads only. ' : ''}Sorted by priority: <b>due within 5 minutes or overdue</b> first, then within 30 minutes, then by time. A reminder pops up ${crm().cfg().reminderLead} minutes before a call-back is due. Includes enquiry follow-ups, appointment reminders and automated reminders for incomplete enrolments and low attendance.`,
      stats: (rs) => { const t = RV.today(); const L = rs.filter((x) => x.lead); const all = RV.vis.enquiries(); return [{ label: 'Total leads', value: L.length, icon: 'users', tone: 'blue', sub: 'In your follow-up queue' }, { label: 'Total follow-ups', value: L.reduce((s, x) => s + (x.count || 0), 0), icon: 'refresh', tone: 'violet', sub: 'Logged across these leads' }, { label: 'Due today', value: rs.filter((x) => x.due === t).length, icon: 'clock', tone: 'amber', sub: 'Needs attention' }, { label: 'Completed', value: all.filter((l) => l.stage === 'Enrolled' && l.fu && l.fu.count).length, icon: 'check', tone: 'green', sub: 'Converted to students' }, { label: 'Appointments', value: L.filter((x) => x.status === 'Schedule').length, icon: 'calendar', tone: 'green', sub: 'Booked' }]; },
      filters: [{ key: 'st', label: 'Status', all: 'All statuses', options: () => crm().sOptions().filter((o) => ['Follow-Ups', 'Cool-Follow-Ups', 'Hot-Leads', 'Schedule', 'Lead'].includes(o.v)), match: (x, v) => x.status === v }, { key: 'src', label: 'Source', all: 'All sources', options: () => RV.opt.list(['Enquiry follow-up', 'Appointment', 'Incomplete enrollment', 'Low attendance', 'Manual']), match: (x, v) => x.src === v }, { key: 'ls', label: 'Lead source', all: 'Any lead source', options: () => RV.opt.list(['Website', 'Walk-in', 'Referral', 'Social Media', 'Campaign', 'Call', 'Meta Lead Ads', 'WhatsApp']), match: (x, v) => x.lead && x.lead.source === v }, { key: 'cl', label: 'Telecaller', all: 'All telecallers', options: () => RV.opt.users(['telecaller', 'counsellor']), match: (x, v) => x.caller === v }, { key: 'from', label: 'Due from', type: 'date', match: (x, v) => x.due >= v }, { key: 'to', label: 'Due to', type: 'date', match: (x, v) => x.due <= v }, { key: 'due', label: 'Due', all: 'Any time', options: () => [{ v: 'od', l: 'Overdue' }, { v: 'td', l: 'Today' }, { v: 'up', l: 'Upcoming' }], match: (x, v) => (v === 'od' ? x.due < RV.today() : v === 'td' ? x.due === RV.today() : x.due > RV.today()) }],
      columns: [{ key: 'due', label: 'Due', cls: 'fu-due', sort: (x) => rank(x) * 1e14 + dueAt(x), render: dueTxt, text: (x) => x.due + ' ' + x.time }, { key: 'name', label: 'Contact', render: (x) => UI.person(x.name, x.mobile || '—', 30) + (lk(x) ? `<small class="lead-lock">${ic('phone', 12)} ${esc(crm().lockText(x.lead))}</small>` : ''), text: (x) => x.name },
        { key: 'status', label: 'Status', render: (x) => sBadge(x.status), text: (x) => crm().sLabel(x.status) }, { key: 'course', label: 'Course', render: (x) => (x.lead ? esc(RV.name('courses', x.lead.courseId)) : '—'), text: (x) => (x.lead ? RV.name('courses', x.lead.courseId) : '') }, { key: 'inst', label: 'Institute', render: (x) => (x.lead && x.lead.instituteId ? esc(RV.name('institutes', x.lead.instituteId)) : '—'), text: (x) => (x.lead && x.lead.instituteId ? RV.name('institutes', x.lead.instituteId) : '') }, { key: 'count', label: 'Follow-ups', cls: 'ctr', render: (x) => x.count || '—', text: (x) => x.count }, { key: 'src', label: 'Source', render: (x) => UI.badge(x.src, x.src === 'Low attendance' ? 'red' : x.src === 'Incomplete enrollment' ? 'amber' : 'blue'), text: (x) => x.src }, { key: 'caller', label: 'Telecaller', cls: 'fu-tc', render: (x) => (x.caller ? esc(RV.name('users', x.caller)) : '—'), text: (x) => (x.caller ? RV.name('users', x.caller) : '') }, { key: 'reason', label: 'Reason' }],
      toolbar: [{ label: 'Add follow-up', icon: 'plus', cls: 'primary', perm: () => RV.act('lead-follow-up') || RV.can('telecaller', 'create'), run: (dv) => UI.formModal({ title: 'Add manual follow-up', size: 'sm', values: { due: RV.addDays(RV.today(), 1) }, fields: [{ key: 'name', label: 'Contact name', required: true }, { key: 'mobile', label: 'Mobile', type: 'tel' }, { key: 'reason', label: 'Reason', required: true }, { key: 'due', label: 'Due date', type: 'date', required: true, min: RV.today() }], onSubmit: (v) => { RV.db.followups.push({ id: RV.uid('FU', 3), kind: 'Enquiry', refId: '', status: 'Open', source: 'Manual', agentId: RV.me().id, name: v.name, mobile: v.mobile, reason: v.reason, due: v.due }); RV.save(); UI.toast('Follow-up added.'); dv.refresh(); } }) },
        { label: 'Export', icon: 'download', perm: () => RV.act('export-follow-ups'), run: () => crm().exportDialog('follow-ups', ['Due', 'Contact', 'Mobile', 'Status', 'Follow-ups', 'Source', 'Caller', 'Reason'], queueItems(), (x) => [x.due + ' ' + x.time, x.name, x.mobile, crm().sLabel(x.status), x.count, x.src, x.caller ? RV.name('users', x.caller) : '', x.reason]) }],
      actions: [{ id: 'dial', label: 'Call lead', icon: 'phone', tone: 'success', perm: () => RV.act('call-follow-up-lead'), when: (x) => !lk(x) && x.mobile, run: (x) => dial(x, { onFollowUps: true }) },
        { id: 'vl', label: 'View lead', icon: 'eye', when: (x) => !!x.lead, run: (x) => crm().viewLead(x.lead) },
        { id: 'fu', label: 'Add follow-up', icon: 'refresh', perm: () => RV.act('lead-follow-up'), when: (x) => x.lead && !lk(x), run: (x, dv) => nextStep(x.lead, () => { dv.refresh(); tabsApi.counts(); }) },
        { id: 'el', label: 'Edit lead', icon: 'edit', perm: () => RV.act('edit-follow-up-lead'), when: (x) => !!x.lead, run: (x, dv) => { if (lk(x)) return UI.toast(crm().lockText(x.lead) + '.', 'warn'); crm().editLead(x.lead, dv.refresh); } },
        { id: 'appt', label: 'Book appointment', icon: 'calendar', perm: () => RV.act('book-follow-up-appointment'), when: (x) => x.lead && !crm().hasLiveAppt(x.lead), run: (x, dv) => { if (lk(x)) return crm().viewLead(x.lead); bookModal(x.lead, () => { dv.refresh(); tabsApi.counts(); }); } },
        { id: 'asg', label: 'Reassign telecaller', icon: 'userplus', perm: () => RV.act('reassign-follow-up-caller'), when: (x) => !!x.lead, run: (x, dv) => crm().assignCaller([x.lead.id], dv.refresh) },
        { id: 'rsch', label: 'Reschedule', icon: 'clock', perm: () => RV.act('lead-follow-up'), when: (x) => !!x.lead && !lk(x), run: (x, dv) => crm().reschedule(x.lead, () => { dv.refresh(); tabsApi.counts(); }) },
        { id: 'aud', label: 'Audit logs', icon: 'file', when: (x) => !!x.lead, run: (x) => crm().auditDialog(x.lead) },
        { id: 'done', label: 'Done', icon: 'check', perm: () => RV.act('call-follow-up-lead'), when: (x) => !lk(x), run: (x, dv) => { if (x.stored) x.stored.status = 'Done'; else if (x.lead && x.src === 'Enquiry follow-up') x.lead.nextFollowUp = RV.addDays(RV.today(), 7); else RV.db.followups.push({ id: RV.uid('FU', 3), key: x.key, status: 'Done', kind: x.studentId ? 'Student' : 'Enquiry', refId: x.studentId || x.leadId, name: x.name, mobile: x.mobile, reason: x.reason, source: x.src, due: RV.today() }); RV.save(); dv.refresh(); tabsApi.counts(); UI.toast('Follow-up cleared.'); } }] });
    return dvq;
  }
  function callDetails(c) {
    const lead = c.enquiryId && RV.get('enquiries', c.enquiryId);
    const m = UI.modal({ title: esc(c.name || 'Call'), subtitle: `${esc(c.id)} · ${RV.fmtDT(c.at)}`, size: 'sm',
      body: `${UI.kv([['Number', esc(c.mobile || '—')], ['Lead', esc(lead ? lead.name : '—')], ['Direction', UI.badge(c.direction)], ['Status', UI.badge(crm().REASONS[c.status] || (c.status ? String(c.status).replace(/_/g, ' ') : 'completed'))], ['Telecaller', esc(RV.name('users', c.agentId))], ['Talk time', c.duration ? dur(c.duration) : '—'], ['Outcome', c.outcome ? esc(c.outcome) : (c.answered && c.disposed === false ? UI.badge('Not logged', 'amber') : '—')]])}${c.notes ? `<div class="sec-t">Notes</div><p style="white-space:pre-line">${esc(c.notes)}</p>` : ''}${c.recording ? `<div class="sec-t">Recording</div><div class="rec">${ic('video', 12)} ${esc(c.recording)} (demo — no audio is stored)</div>` : '<p class="muted">Recording not available.</p>'}`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(c.answered && c.disposed === false && c.agentId === RV.me().id && RV.act('log-call-outcome') ? [{ label: 'Log call outcome', cls: 'primary', icon: 'check', close: false, onClick: () => { m.close(); crm().openOutcome(c, true); return false; } }] : []) });
  }
  (RV.crm = RV.crm || {}).callDetails = callDetails;
  function logTab(panel) {
    let dv = null;
    dv = UI.dataView(panel, { mod: 'telecaller', noun: 'call', exportName: '', searchPlaceholder: 'Search name, number, notes…', deletable: false, sort: 'at', sortDir: -1, rows: () => RV.db.calls, search: (c) => [c.name, c.mobile, c.notes, c.recording, c.id].join(' '),
      onOpen: (c) => callDetails(c),
      filters: [{ key: 'agent', label: 'Telecaller', all: 'All telecallers', options: () => RV.opt.users(['telecaller', 'counsellor', 'admin']), match: (c, v) => c.agentId === v }, { key: 'dir', label: 'Direction', all: 'All', options: () => RV.opt.list(['Outbound', 'Inbound', 'Missed']), match: (c, v) => c.direction === v }, { key: 'out', label: 'Outcome', all: 'All outcomes', options: () => RV.opt.list(crm().allDisp().map((d) => d.label).concat(['Missed', 'Transferred'])), match: (c, v) => c.outcome === v || (c.outcome || '').startsWith(v) }, { key: 'pend', label: 'Outcome logged', all: 'Any', options: () => [{ v: 'no', l: 'Not logged' }, { v: 'yes', l: 'Logged' }], match: (c, v) => (v === 'no' ? c.disposed === false : c.disposed !== false) }],
      toolbar: [{ label: 'Export', icon: 'download', perm: () => RV.act('export-missed-calls') || RV.act('view-audit-calls'), run: () => crm().exportDialog('call-log', ['Call ID', 'When', 'Direction', 'Contact', 'Mobile', 'Agent', 'Duration (s)', 'Status', 'Outcome', 'Notes'], RV.db.calls, (c) => [c.id, c.at, c.direction, c.name, c.mobile, RV.name('users', c.agentId), c.duration, c.status || '', c.outcome, c.notes]) }],
      summary: (rows) => { const con = rows.filter((c) => c.direction !== 'Missed'); return `<div class="pipe"><div class="pipe-i"><b>${rows.length}</b><span>Calls</span></div><em>›</em><div class="pipe-i"><b>${RV.pct(con.length, rows.length)}%</b><span>Connected</span></div><em>›</em><div class="pipe-i"><b>${dur(RV.avgOf(con.map((c) => c.duration)))}</b><span>Avg duration</span></div><em>›</em><div class="pipe-i"><b>${rows.filter((c) => /appointment/i.test(c.outcome)).length}</b><span>Appointments booked</span></div></div>`; },
      columns: [{ key: 'id', label: 'Call', render: (c) => `<small>${esc(c.id)}</small>`, text: (c) => c.id }, { key: 'at', label: 'When', sort: (c) => c.at, render: (c) => RV.fmtDT(c.at), text: (c) => c.at }, { key: 'dir', label: 'Direction', render: (c) => UI.badge(c.direction), text: (c) => c.direction }, { key: 'name', label: 'Contact', render: (c) => UI.person(c.name, c.mobile, 28), text: (c) => c.name }, { key: 'ag', label: 'Agent', render: (c) => esc(RV.name('users', c.agentId)), text: (c) => RV.name('users', c.agentId) }, { key: 'duration', label: 'Duration', cls: 'num', render: (c) => (c.duration ? dur(c.duration) : '—'), text: (c) => c.duration }, { key: 'outcome', label: 'Outcome', render: (c) => (c.outcome ? UI.badge(c.outcome) : c.answered && c.disposed === false ? UI.badge('Not logged', 'amber') : '—'), text: (c) => c.outcome }, { key: 'rec', label: 'Recording', render: (c) => (c.recording ? `<span class="rec">${ic('video', 12)} ${esc(c.recording)}</span>` : '—'), text: (c) => c.recording }] });
  }

  RV.modules.telecaller = {
    onExternal() { if (!tabsApi || RV.$('.modal-wrap')) return; const on = RV.$('.tab.on'); if (on && on.dataset.tab === 'dialer') { tabsApi.counts(); RV.rerender(); return; } if (!UI.refreshTables()) RV.rerender(); },
    render(host) {
      if (unsub) { unsub(); unsub = null; } active = null;
      const me = RV.me(); const T = RV.crmTabs || {};
      const presence = ['telecaller', 'counsellor'].includes(me.role) ? `<span class="agent-st">${ic('phone', 14)} Status <b>${esc(crm().AGENT[me.agentStatus || 'available'])}</b> <small class="muted">change it in the call dock</small></span>` : '';
      host.innerHTML = UI.head({ num: 11, group: 'Business Operations', title: 'Telecaller', sub: 'Validate → dial (lead locked) → outcome, a priority follow-up queue (General / Cool / Hot) with call-back reminders, missed-call recovery, alerts, audit and masters.', actions: presence + UI.scopeNote() }) +
        UI.flow(['New lead assigned', 'Dial — lead locked (answered = Valid)', 'Outcome: follow-up · callback · appointment · invalid', 'Follow-up queue / appointment'], -1, 'Workflow') + '<div id="tabs"></div>';
      const can = RV.can('telecaller', 'create') || RV.act('call-lead') || RV.act('call-follow-up-lead');
      tabsApi = UI.tabs(RV.$('#tabs', host), [
        { id: 'dialer', label: 'Agent dialer', icon: 'phone', show: can, render: dialerTab },
        { id: 'queue', label: 'Follow-up queue', icon: 'clock', render: queueTab, count: () => queueItems().filter((x) => x.due <= RV.today()).length },
        { id: 'missed', label: 'Missed-call recovery', icon: 'phoneoff', render: missedTab, count: () => missed().length },
        { id: 'alerts', label: 'Branch alerts', icon: 'bell', show: sup() && !!T.alerts, render: (p) => T.alerts(p, () => tabsApi.counts()), count: () => (T.alertCount ? T.alertCount() : 0) },
        { id: 'log', label: 'Call log', icon: 'file', render: logTab },
        { id: 'overview', label: 'Overview', icon: 'chart', show: sup() && !!T.overview, render: (p) => T.overview(p) },
        { id: 'board', label: 'Telecaller status', icon: 'users', show: sup() && !!T.board, render: (p) => T.board(p) },
        { id: 'audit', label: 'Call audit', icon: 'shield', show: RV.act('view-audit-calls') && !!T.audit, render: (p) => T.audit(p) },
        { id: 'masters', label: 'Masters & settings', icon: 'settings', show: RV.act('manage-crm-masters') && !!T.masters, render: (p) => T.masters(p) }
      ], { key: 'tele-' + RV.role() });
    }
  };
})();
