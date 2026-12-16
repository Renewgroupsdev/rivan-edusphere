/* Module 9 — Admission Enquiries (6-stage lead pipeline, kanban, one-click conversion) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const STAGES = ['New', 'Contacted', 'Counselling', 'Application', 'Enrolled', 'Not Converted'];
  const SOURCES = ['Website', 'Walk-in', 'Referral', 'Social Media', 'Campaign', 'Call', 'Meta Lead Ads', 'WhatsApp'];
  const SC = { New: '#2f7fd0', Contacted: '#1768c4', Counselling: '#c9a45c', Application: '#6b5aa6', Enrolled: '#2d8a57', 'Not Converted': '#b5473c' };
  const crm = () => RV.crm; const locked = (l) => { if (crm().lockOf(l)) { UI.toast(crm().lockText(l) + ' — try again after the call.', 'warn'); return true; } return false; };
  let view = 'board'; let hostRef = null; let dvRef = null;

  /* every lead activity goes to the lead's history AND the audit log, with the details of what was done */
  RV.logLead = (l, text) => { l.history.push({ at: RV.stamp(), by: RV.me() ? RV.me().name : 'System', text }); RV.audit('enquiries', 'Lead activity', `${l.name} (${l.id}) — ${text}`); };
  RV.moveLead = (l, stage, reason) => {
    if (stage === 'Enrolled' && !l.convertedStudentId) return 'Use “Convert to student” to enrol a qualified applicant.';
    if (stage === l.stage) return '';
    const from = l.stage; l.stage = stage; if (['Enrolled', 'Not Converted'].includes(stage)) l.nextFollowUp = ''; else if (!l.nextFollowUp) l.nextFollowUp = RV.addDays(RV.today(), 2);
    if (stage === 'Not Converted') l.reason = reason || '';
    RV.logLead(l, `Stage ${from} → ${stage}${reason ? ' (' + reason + ')' : ''}`); RV.save(); return '';
  };

  function convert(l, after) {
    if (l.convertedStudentId) return UI.toast('Already converted to ' + l.convertedStudentId + '.', 'warn');
    UI.formModal({ title: 'Convert to student', subtitle: `One-click conversion — creates the master student record, login and batch enrollment for ${esc(l.name)}.`, size: 'md', submit: 'Convert & enrol', values: { instituteId: l.instituteId, courseId: l.courseId, qualification: 'B.Sc. Nursing', gender: 'Female' },
      fields: [{ key: 'instituteId', label: 'Partner institute', type: 'select', required: true, options: RV.opt.allInstitutes }, { key: 'batchId', label: 'Batch', type: 'select', required: true, dependsOn: ['instituteId'], options: (v) => RV.opt.allBatches(v.instituteId) }, { key: 'courseId', label: 'Course', type: 'select', required: true, options: () => RV.opt.allCourses(true) }, { key: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Other'] }, { key: 'dob', label: 'Date of birth', type: 'date', required: true }, { key: 'qualification', label: 'Prior qualification', type: 'select', options: ['B.Sc. Nursing', 'GNM Diploma', '10+2 Science', '10+2 Arts', 'B.Sc. Life Sciences', 'DMLT', 'ANM Certificate', 'B.Pharm', 'Other'] }],
      validate: () => (RV.db.students.some((s) => s.email.toLowerCase() === l.email.toLowerCase()) ? 'A student with this email already exists.' : ''),
      onSubmit: (v) => { const res = crm().convertLead(l, v); UI.toast(`Converted! ${res.rec.id} created and ${res.r.error ? 'enrolment skipped' : 'enrolled'}.`); after(); setTimeout(() => RV.showCredentials(res.rec, res.pw), 250); } });
  }
  async function notConverted(l, after) { const n = await UI.note({ title: 'Mark as Not Converted', label: 'Reason', confirm: 'Mark not converted', tone: 'danger' }); if (!n) return; RV.moveLead(l, 'Not Converted', n); UI.toast('Marked Not Converted.', 'warn'); after(); }
  function logNote(l, after) { UI.note({ title: 'Add note — ' + l.name, label: 'Note', confirm: 'Add note', required: true }).then((n) => { if (!n) return; RV.logLead(l, n); RV.save(); UI.toast('Note added.'); after(); }); }
  function detail(l, after) {
    const m = UI.modal({ title: esc(l.name), subtitle: `${esc(l.id)} · ${esc(RV.name('courses', l.courseId))} · via ${esc(l.source)}`, size: 'md',
      body: `${UI.flow(STAGES.slice(0, 5), STAGES.indexOf(l.stage) > 4 ? -1 : STAGES.indexOf(l.stage), '')}${l.stage === 'Not Converted' ? `<div class="late-note">${ic('ban', 15)} Not converted — ${esc(l.reason)}</div>` : ''}${UI.kv([['Mobile', esc(l.mobile)], ...(l.attr ? [['Campaign', esc((l.attr.campaign || '') + ' · ' + (l.attr.platform || ''))]] : []), ['Email', esc(l.email)], ['Preferred institute', esc(RV.name('institutes', l.instituteId))], ['Counsellor', esc(RV.name('users', l.counsellorId))], ['Next follow-up', l.nextFollowUp ? RV.fmtDate(l.nextFollowUp) : '—'], ['Created', RV.fmtDate(l.createdOn)]])}<div class="sec-t">Notes</div><p>${esc(l.notes)}</p><div class="sec-t">Activity</div><ul class="timeline">${l.history.slice().reverse().map((h) => `<li><b>${esc(h.text)}</b><small>${esc(h.by)} · ${RV.fmtDT(h.at)}</small></li>`).join('')}</ul>`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(RV.can('enquiries', 'edit') ? [{ label: 'Add note', cls: 'ghost', close: false, onClick: () => { logNote(l, () => { m.close(); after(); detail(l, after); }); return false; } }, { label: 'Log call', cls: 'ghost', icon: 'phone', onClick: () => { sessionStorage.setItem('rv_dial', l.id); location.hash = '#/telecaller'; } }, { label: 'Book appointment', cls: 'ghost', icon: 'calendar', onClick: () => { sessionStorage.setItem('rv_book', l.id); location.hash = '#/appointments'; } }] : []).concat(RV.can('enquiries', 'edit') && !['Enrolled', 'Not Converted'].includes(l.stage) ? [{ label: 'Convert to student', cls: 'success', icon: 'userplus', close: false, onClick: () => { m.close(); convert(l, after); return false; } }] : []) });
  }

  /* pipeline board: one column per real step across enquiry → telecaller → appointment → enrolment */
  const PHASES = [['New', 'New lead', '#2f7fd0', 'Not called yet'], ['Followup', 'Telecaller follow-up', '#1768c4', 'Called / follow-up set'], ['Booked', 'Appointment booked', '#c9a45c', 'Counselling scheduled'], ['Counselling', 'In counselling', '#6b5aa6', 'Counselling started'], ['Consult', 'Consultation only', '#7d8aa0', 'Not enrolling now'], ['Enrolled', 'Enrolled', '#2d8a57', 'Joined a course'], ['Closed', 'Not converted / invalid', '#b5473c', 'Closed']];
  const apptsOf = (l) => RV.db.appointments.filter((a) => a.enquiryId === l.id).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time));
  const callsOf = (l) => RV.db.calls.filter((c) => c.enquiryId === l.id);
  const phaseOf = (l) => {
    if (l.stage === 'Enrolled') return 'Enrolled'; if (l.stage === 'Not Converted' || l.validation === 'Invalid') return 'Closed';
    const ap = apptsOf(l); const live = ap.find((x) => crm().LIVE_APPT.includes(x.status)); if (live) return live.status === 'In Counselling' ? 'Counselling' : 'Booked';
    if (ap[0] && ap[0].status === 'Consultation Only') return 'Consult';
    return callsOf(l).length || (l.fu && l.fu.count) ? 'Followup' : 'New';
  };
  function board(panel, rows, after) {
    const today = RV.today(); const cards = {}; PHASES.forEach((p) => { cards[p[0]] = []; }); rows.forEach((l) => cards[phaseOf(l)].push(l));
    const card = (l, ph) => { const ap = apptsOf(l)[0]; const calls = callsOf(l); const due = l.nextFollowUp && l.nextFollowUp <= today && !['Enrolled', 'Closed'].includes(ph);
      return `<div class="kcard" data-id="${l.id}"><div class="kc-t"><b>${esc(l.name)}</b>${due ? '<span class="badge red"><i></i>Due</span>' : ''}</div><small>${esc(RV.name('courses', l.courseId, 'code'))} · ${esc(l.source)}</small>
        <div class="kc-row">${crm().sBadge(crm().statusOf(l))}</div>
        <div class="kc-row">${ic('phone', 12)} <span>${l.counsellorId ? esc(RV.name('users', l.counsellorId)) : 'Unassigned'} · ${calls.length ? calls.length + ' call' + (calls.length > 1 ? 's' : '') + ', last ' + RV.ago(calls[0].at) : 'no calls yet'}</span></div>
        ${ap ? `<div class="kc-row">${ic('calendar', 12)} <span>${RV.fmtDate(ap.date)} ${crm().t12(ap.time)} · ${esc(ap.status)}</span></div>` : ''}
        <div class="kc-f">${UI.avatar(RV.name('users', l.counsellorId), 22)}<span>${l.nextFollowUp && !['Enrolled', 'Closed'].includes(ph) ? ic('clock', 12) + ' ' + RV.fmtDate(l.nextFollowUp) : '—'}</span></div></div>`; };
    panel.innerHTML = `<div class="kroot"><div class="kanban" style="grid-template-columns:repeat(${PHASES.length}, minmax(210px, 1fr))">${PHASES.map((p) => `<div class="kcol" data-stage="${p[0]}"><div class="kcol-h" style="--c:${p[2]}"><b>${p[1]}</b><span>${cards[p[0]].length}</span></div><small class="kcol-s muted">${p[3]}</small><div class="kcol-b">${cards[p[0]].map((l) => card(l, p[0])).join('') || '<div class="kempty">None</div>'}</div></div>`).join('')}</div><p class="muted" style="margin-top:10px;font-size:12.5px">Each lead sits in the column that matches its real progress — enquiry, telecaller calls and counselling appointment. Cards move automatically as calls are logged and appointments change. Click a card for details.</p></div>`;
    panel.firstElementChild.addEventListener('click', (e) => { const c = e.target.closest('.kcard'); if (c) detail(RV.get('enquiries', c.dataset.id), after); });
  }

  function metrics(panel) {
    const en = RV.vis.enquiries(); const conv = en.filter((l) => l.stage === 'Enrolled');
    const by = (key, vals, label) => vals.map((v) => ({ label: label(v), value: en.filter((l) => l[key] === v).length, display: `${conv.filter((l) => l[key] === v).length}/${en.filter((l) => l[key] === v).length} · ${RV.pct(conv.filter((l) => l[key] === v).length, en.filter((l) => l[key] === v).length)}%` }));
    panel.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Conversion by marketing source</h3><small>enrolled / enquiries · rate</small></div></div>${UI.hbars(by('source', SOURCES, (x) => x))}</div><div class="card"><div class="card-h"><div><h3>Conversion by counsellor</h3><small>attributed on conversion</small></div></div>${UI.hbars(by('counsellorId', RV.uniq(en.map((l) => l.counsellorId)), (x) => RV.name('users', x)))}</div><div class="card"><div class="card-h"><h3>Funnel</h3></div>${UI.hbars(STAGES.map((s) => ({ label: s, value: en.filter((l) => l.stage === s).length, color: SC[s] })))}</div><div class="card"><div class="card-h"><h3>Why leads were lost</h3></div>${UI.hbars(RV.uniq(en.filter((l) => l.stage === 'Not Converted').map((l) => l.reason)).map((r) => ({ label: r || 'Unspecified', value: en.filter((l) => l.stage === 'Not Converted' && l.reason === r).length })).concat([]) .concat(en.filter((l) => l.stage === 'Not Converted').length ? [] : [{ label: 'No lost leads', value: 0 }]))}</div></div>`;
  }

  /* telecaller verdict on an assigned lead: Valid, or Invalid with a required note */
  function validateLead(l, after) {
    UI.formModal({ title: 'Validate lead', subtitle: `${esc(l.name)} · ${esc(l.mobile)}`, size: 'sm', submit: 'Save verdict', values: { verdict: 'Valid' },
      fields: [{ key: 'verdict', label: 'Is this a genuine enquiry?', type: 'select', options: ['Valid', 'Invalid'], noBlank: true, required: true }, { key: 'note', label: 'Note (required when invalid)', type: 'textarea', span: 2, hint: 'e.g. wrong number, not interested' }],
      validate: (v) => (v.verdict === 'Invalid' && !String(v.note || '').trim() ? 'Add a note explaining why this lead is invalid.' : ''),
      onSubmit: (v) => { if (v.verdict === 'Valid') { crm().validate(l, true); UI.toast('Lead marked valid.'); } else { crm().validate(l, false, v.note.trim()); UI.toast('Lead marked invalid and returned to the unassigned pool.', 'warn'); } after(); } });
  }
  function assignCaller(l, after) {
    UI.formModal({ title: 'Assign caller', subtitle: esc(l.name), size: 'sm', submit: 'Assign', values: { counsellorId: l.counsellorId },
      fields: [{ key: 'counsellorId', label: 'Telecaller', type: 'select', required: true, options: () => crm().telecallers().map((u) => ({ v: u.id, l: u.name + ' · ' + crm().openCount(u.id) + ' open' })) }],
      onSubmit: (v) => { const was = l.counsellorId; l.counsellorId = v.counsellorId; RV.logLead(l, 'Caller changed: ' + (was ? RV.name('users', was) : 'Unassigned') + ' → ' + RV.name('users', v.counsellorId)); RV.notify('enquiry_new', { roles: ['telecaller'], title: 'Lead assigned to you', text: l.name, link: '#/enquiries' }); RV.audit('enquiries', 'Assigned', l.id + ' → ' + v.counsellorId); RV.save(); UI.toast('Assigned to ' + RV.name('users', v.counsellorId) + '.'); after(); } });
  }
  /* public enquiry form: a visitor who fills it becomes a New Lead (source Website / WhatsApp) */
  function shareForm() {
    const base = location.href.replace(/[^/]*(#.*)?$/, '') + 'enquiry.html'; const link = base + '?src=whatsapp';
    UI.modal({ title: 'Enquiry form link', subtitle: 'Anyone who fills it appears here as a New Lead.', size: 'sm',
      body: `<div class="qr-url cq-set"><input id="eq-link" readonly value="${esc(link)}"><button class="btn ghost sm" id="eq-copy" type="button">Copy</button></div><p class="muted" style="margin-top:10px;font-size:12.5px">Save it as a WhatsApp Business quick reply or greeting. The lead is auto-assigned to the least-loaded telecaller and needs validation. (POC: the form writes to this browser's data only.)</p>`,
      onMount: (api) => { RV.$('#eq-copy', api.el).onclick = () => { const i = RV.$('#eq-link', api.el); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => UI.toast('Link copied.'), () => { document.execCommand('copy'); UI.toast('Link copied.'); }); }; },
      footer: [{ label: 'Open form', cls: 'ghost', icon: 'link', close: false, onClick: () => { window.open(link, '_blank'); return false; } }, { label: 'Close', cls: 'primary' }] });
  }

  const LEAD_FORM = { size: 'md', defaults: () => ({ source: 'Website', counsellorId: RV.me().role === 'telecaller' ? RV.me().id : '', instituteId: (RV.db.institutes[0] || {}).id || '', courseId: (RV.db.courses.find((c) => c.status === 'Published') || {}).id || '' }),
              validate: (v, rec) => { if (!/^[0-9]{10}$/.test(String(v.mobile || '').trim())) return 'Mobile must be a 10-digit number.'; const dup = RV.db.enquiries.find((x) => x.mobile === String(v.mobile).trim() && (!rec || x.id !== rec.id) && !['Enrolled', 'Not Converted'].includes(x.stage)); return dup ? `An open enquiry for this number already exists (${dup.id} · ${dup.name}).` : ''; },
              fields: [{ key: 'name', label: 'Prospect name', required: true }, { key: 'mobile', label: 'Mobile', type: 'tel', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'source', label: 'Marketing source', type: 'select', options: SOURCES, noBlank: true }, { key: 'courseId', label: 'Course of interest', type: 'select', options: () => RV.opt.allCourses(true), required: true }, { key: 'instituteId', label: 'Preferred institute', type: 'select', options: RV.opt.allInstitutes }, { key: 'counsellorId', label: 'Assigned caller', type: 'select', options: () => RV.opt.users('telecaller'), hint: 'Leave blank to auto-assign the least-loaded telecaller.' }, { key: 'notes', label: 'Notes', type: 'textarea', span: 2 }],
              save: (v, rec) => { if (rec) { delete v.stage; Object.assign(rec, v); return rec; } v.mobile = String(v.mobile).trim(); const r = Object.assign({ id: RV.uid('L', 3), createdOn: RV.today(), history: [], convertedStudentId: null, reason: '', stage: 'New', validation: 'Pending', nextFollowUp: RV.today(), fu: { type: 0, time: '10:00', count: 0 } }, v); if (!r.counsellorId) r.counsellorId = RV.crm.autoAssign(); RV.db.enquiries.push(r); r.history.push({ at: RV.stamp(), by: RV.me().name, text: 'Enquiry captured from ' + v.source + (r.counsellorId ? ' · assigned to ' + RV.name('users', r.counsellorId) : '') }); RV.notify('enquiry_new', { roles: ['telecaller', 'admin'], title: 'New admission enquiry', text: `${v.name} — ${RV.name('courses', v.courseId)}`, link: '#/enquiries' }); RV.feed('enquiry', `New enquiry: ${v.name} — ${RV.name('courses', v.courseId)}`, { roles: ['admin', 'telecaller', 'counsellor'] }); return r; } };
  /* "Add new enquiry" for the page header — works from every tab, same form + validation as the list */
  const addLead = (after) => UI.formModal({ title: 'Add enquiry', size: LEAD_FORM.size, submit: 'New enquiry', values: LEAD_FORM.defaults(), fields: LEAD_FORM.fields, validate: (v) => LEAD_FORM.validate(v, null),
    onSubmit: (v) => { const r = LEAD_FORM.save(v, null); RV.audit('enquiries', 'Created', 'enquiry ' + r.id); RV.save(); UI.toast('Enquiry created successfully.'); if (after) after(); } });
  /* edit from anywhere (follow-up queue) with the same form + validation as the enquiries list */
  const editLead = (l, after) => UI.formModal({ title: 'Edit lead — ' + esc(l.name), size: 'md', values: JSON.parse(JSON.stringify(l)), fields: LEAD_FORM.fields, validate: (v) => LEAD_FORM.validate(v, l), onSubmit: (v) => { LEAD_FORM.save(v, l); RV.logLead(l, 'Lead details edited'); RV.audit('enquiries', 'Edited', l.id); RV.save(); UI.toast('Lead updated.'); if (after) after(); } });

  RV.modules.enquiries = {
    editLead,
    onExternal() { if (!RV.$('.modal-wrap') && !UI.refreshTables()) RV.rerender(); },
    render(host) {
      host.innerHTML = UI.head({ num: 9, group: 'Business Operations', title: 'Admission Enquiries', sub: 'Six-stage lead funnel with counsellor assignment and one-click conversion into a student record and batch enrolment.', actions: UI.scopeNote() + (RV.can('enquiries', 'create') ? `<button class="btn primary" data-new-enquiry>${ic('plus', 16)}Add new enquiry</button>` : '') }) +
        UI.flow(STAGES.slice(0, 5).concat(['(or) Not Converted']), -1, 'Lead pipeline') + '<div id="tabs"></div>';
      const tabs = UI.tabs(RV.$('#tabs', host), [
        { id: 'board', label: 'Pipeline board', icon: 'layers', render: (p) => { const draw = () => board(p, RV.vis.enquiries(), draw); draw(); } },
        { id: 'table', label: 'All enquiries', icon: 'file', count: () => RV.vis.enquiries().filter((l) => l.nextFollowUp && l.nextFollowUp <= RV.today() && !['Enrolled', 'Not Converted'].includes(l.stage)).length, render: (p) => {
          const dv = UI.dataView(p, { mod: 'enquiries', entity: 'enquiries', noun: 'enquiry', idPrefix: 'L', idPad: 3, addLabel: 'New enquiry', canAdd: false, exportName: '', searchPlaceholder: 'Search name, mobile, email, course…', sort: 'createdOn', sortDir: -1,
            rows: () => RV.vis.enquiries(), search: (l) => [l.name, l.mobile, l.email, RV.name('courses', l.courseId), l.source].join(' '),
            stats: (rs) => { const t = RV.today(); const open = rs.filter((l) => !['Enrolled', 'Not Converted'].includes(l.stage)); const never = open.filter((l) => !RV.db.calls.some((c) => c.enquiryId === l.id && c.direction !== 'Missed')); const conv = rs.filter((l) => l.stage === 'Enrolled').length; return [{ label: 'Total leads', value: rs.length, icon: 'users', tone: 'blue', sub: 'Visible to you' }, { label: 'Follow-ups today', value: open.filter((l) => l.nextFollowUp === t).length, icon: 'clock', tone: 'amber', sub: 'Due today' }, { label: 'Overdue', value: open.filter((l) => l.nextFollowUp && l.nextFollowUp < t).length, icon: 'alert', tone: 'red', sub: 'Missed follow-ups' }, { label: 'Not contacted', value: never.length, icon: 'phoneoff', tone: 'violet', sub: 'Never called' }, { label: 'Conversion rate', value: RV.pct(conv, rs.length) + '%', icon: 'chart', tone: 'green', sub: conv + ' enrolled' }]; },
            filters: [{ key: 'st', label: 'Status', all: 'All statuses', options: () => RV.crm.sOptions(), match: (l, v) => RV.crm.statusOf(l) === v }, { key: 'from', label: 'Created from', type: 'date', match: (l, v) => (l.createdOn || '') >= v }, { key: 'to', label: 'Created to', type: 'date', match: (l, v) => (l.createdOn || '') <= v }, { key: 'stage', label: 'Stage', all: 'All stages', options: () => RV.opt.list(STAGES), match: (l, v) => l.stage === v }, { key: 'src', label: 'Source', all: 'All sources', options: () => RV.opt.list(SOURCES), match: (l, v) => l.source === v }, { key: 'cn', label: 'Counsellor', all: 'All counsellors', options: () => RV.opt.users(['telecaller', 'counsellor']), match: (l, v) => l.counsellorId === v }, { key: 'course', label: 'Course', all: 'All courses', options: () => RV.opt.allCourses(), match: (l, v) => l.courseId === v }, { key: 'fu', label: 'Follow-up', all: 'Any', options: () => [{ v: 'due', l: 'Due / overdue' }, { v: 'none', l: 'None scheduled' }], match: (l, v) => (v === 'due' ? l.nextFollowUp && l.nextFollowUp <= RV.today() && !['Enrolled', 'Not Converted'].includes(l.stage) : !l.nextFollowUp) }],
            columns: [{ key: 'name', label: 'Prospect', sort: (l) => l.name, render: (l) => UI.person(l.name, l.mobile, 32) + (RV.crm.lockOf(l) ? `<small class="lead-lock">${ic('phone', 12)} ${esc(RV.crm.lockText(l))}</small>` : ''), text: (l) => l.name }, { key: 'course', label: 'Interested in', render: (l) => esc(RV.name('courses', l.courseId)), text: (l) => RV.name('courses', l.courseId) }, { key: 'source', label: 'Source', render: (l) => UI.pill(l.source) }, { key: 'cn', label: 'Caller', render: (l) => (l.counsellorId ? esc(RV.name('users', l.counsellorId)) : '<span class="muted">Unassigned</span>'), text: (l) => RV.name('users', l.counsellorId) },
              { key: 'nextFollowUp', label: 'Follow-up', sort: (l) => l.nextFollowUp || '9', render: (l) => (l.nextFollowUp ? `<span class="${l.nextFollowUp <= RV.today() ? 'txt-bad' : ''}">${RV.fmtDate(l.nextFollowUp)}</span>` : '—'), text: (l) => l.nextFollowUp }, { key: 'stage', label: 'Status', sort: (l) => STAGES.indexOf(l.stage), render: (l) => { const s = RV.crm.statusOf(l); return RV.crm.sBadge(s) + (l.fu && l.fu.count && !['Customer', 'Invalid', 'Not Converted'].includes(s) ? `<small class="sub">${l.fu.count} follow-up${l.fu.count > 1 ? 's' : ''}</small>` : ''); }, text: (l) => RV.crm.sLabel(RV.crm.statusOf(l)) }],
            onOpen: (l, d) => detail(l, d.refresh), canEditRow: (l) => !l.convertedStudentId, canDeleteRow: (l) => !l.convertedStudentId,
            actions: [{ id: 'val', label: 'Validate lead', icon: 'shield', tone: 'primary', perm: 'edit', when: (l) => RV.act('validate-lead') && l.validation === 'Pending' && !['Enrolled', 'Not Converted'].includes(l.stage), run: (l, d) => { if (!locked(l)) validateLead(l, d.refresh); } },
              { id: 'call', label: 'Call lead', icon: 'phone', tone: 'success', perm: 'edit', when: (l) => RV.act('call-lead') && l.mobile && l.validation !== 'Invalid' && !['Enrolled', 'Not Converted'].includes(l.stage) && RV.can('telecaller', 'view'), run: (l) => { if (locked(l)) return; sessionStorage.setItem('rv_dial', l.id); location.hash = '#/telecaller'; } },
              { id: 'aud', label: 'Audit logs', icon: 'file', run: (l) => RV.crm.auditDialog(l) },
              { id: 'asg', label: 'Assign caller', icon: 'userplus', perm: 'edit', when: (l) => !['Enrolled', 'Not Converted'].includes(l.stage) && RV.act('assign-lead-caller'), run: (l, d) => { RV.crm.assignCaller([l.id], d.refresh); } },
              { id: 'adv', label: 'Next stage', icon: 'arrow', tone: 'primary', perm: 'edit', when: (l) => STAGES.indexOf(l.stage) < 3 && l.validation !== 'Invalid', run: (l, d) => { if (locked(l)) return; RV.moveLead(l, STAGES[STAGES.indexOf(l.stage) + 1]); UI.toast(`${l.name} → ${l.stage}.`); d.refresh(); } },
              { id: 'conv', label: 'Convert', icon: 'userplus', tone: 'success', perm: 'edit', when: (l) => !['Enrolled', 'Not Converted'].includes(l.stage) && l.validation !== 'Invalid', run: (l, d) => { if (!locked(l)) convert(l, d.refresh); } }, { id: 'nc', label: 'Not converted', icon: 'ban', perm: 'edit', when: (l) => !['Enrolled', 'Not Converted'].includes(l.stage), run: (l, d) => { if (!locked(l)) notConverted(l, d.refresh); } }],
            toolbar: [{ label: 'Export', icon: 'download', perm: () => RV.act('export-leads'), run: () => RV.crm.exportDialog('leads', ['Lead ID', 'Name', 'Mobile', 'Email', 'Course', 'Source', 'Status', 'Stage', 'Caller', 'Next follow-up', 'Created'], RV.vis.enquiries(), (l) => [l.id, l.name, l.mobile, l.email, RV.name('courses', l.courseId), l.source, RV.crm.sLabel(RV.crm.statusOf(l)), l.stage, l.counsellorId ? RV.name('users', l.counsellorId) : '', l.nextFollowUp, l.createdOn]) }, { label: 'Share enquiry form', icon: 'link', perm: () => RV.can('enquiries', 'create'), run: () => shareForm() }],
            form: LEAD_FORM });
          return dv; } },
        { id: 'metrics', label: 'Conversion metrics', icon: 'chart', render: metrics }, { id: 'reports', label: 'Reports', icon: 'file', show: RV.act('view-crm-reports'), render: (p) => RV.crm.reportsTab(p) }], { key: 'enq' });
      const newBtn = RV.$('[data-new-enquiry]', host); if (newBtn) newBtn.onclick = () => addLead(() => RV.rerender());
      const open = sessionStorage.getItem('rv_open_lead'); if (open) sessionStorage.removeItem('rv_open_lead');
    }
  };
})();
