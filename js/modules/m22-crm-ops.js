/* CRM operations layer (ERP parity): masters + settings, action-level permissions, global call dock (outbound / incoming / transfer),
   follow-up reminder popup, call alerts, presence heartbeat, absent-telecaller alerts, reassign dialog, lead viewer. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc; const crm = RV.crm;
  const CLOSED = ['Enrolled', 'Not Converted'];
  const p2 = (n) => String(n).padStart(2, '0');
  const mmss = (s) => p2(Math.floor(s / 60)) + ':' + p2(s % 60);

  /* ---------- action-level permissions (ERP "action slugs") ---------- */
  crm.ACT_LIST = [
    ['Leads', [['add-lead', 'Add lead'], ['edit-lead', 'Edit lead'], ['delete-lead', 'Delete lead'], ['call-lead', 'Call a lead'], ['validate-lead', 'Validate lead (Valid / Invalid)'], ['assign-lead-caller', 'Assign / reassign caller'], ['export-leads', 'Export leads']]],
    ['Follow-ups', [['lead-follow-up', 'Open lead profile / follow-up'], ['call-follow-up-lead', 'Call from follow-up queue + reminder'], ['edit-follow-up-lead', 'Edit lead from queue'], ['book-follow-up-appointment', 'Book appointment from queue'], ['reassign-follow-up-caller', 'Reassign caller from queue'], ['export-follow-ups', 'Export follow-ups']]],
    ['Call centre', [['log-call-outcome', 'Log call outcome'], ['mark-call-alert-read', 'Acknowledge / mark alert read'], ['resolve-call-alert', 'Resolve call alert'], ['call-back-missed-call', 'Call back a missed call'], ['export-missed-calls', 'Export missed calls'], ['view-audit-calls', 'View call audit'], ['manage-crm-masters', 'Manage dispositions, statuses & CRM settings'], ['view-crm-reports', 'View CRM reports']]],
    ['Appointments', [['consultation-form', 'Run counselling wizard'], ['cancel-appointment', 'Cancel appointment'], ['request-discount', 'Request a discount'], ['approve-discount', 'Approve / reject discounts']]]
  ];
  const DEF_ACT = {
    institute: ['export-leads', 'assign-lead-caller', 'reassign-follow-up-caller', 'mark-call-alert-read', 'resolve-call-alert', 'view-audit-calls', 'view-crm-reports', 'approve-discount', 'export-follow-ups', 'export-missed-calls'],
    telecaller: ['add-lead', 'edit-lead', 'call-lead', 'validate-lead', 'lead-follow-up', 'call-follow-up-lead', 'edit-follow-up-lead', 'book-follow-up-appointment', 'export-follow-ups', 'log-call-outcome', 'call-back-missed-call', 'mark-call-alert-read', 'request-discount'],
    counsellor: ['add-lead', 'edit-lead', 'call-lead', 'lead-follow-up', 'call-follow-up-lead', 'edit-follow-up-lead', 'book-follow-up-appointment', 'log-call-outcome', 'call-back-missed-call', 'request-discount', 'consultation-form', 'cancel-appointment'],
    finance: [], mentor: [], student: []
  };
  const ALL_SLUGS = () => [].concat(...crm.ACT_LIST.map((g) => g[1].map((x) => x[0])));
  crm.defaultAct = () => { const o = { admin: ALL_SLUGS() }; Object.keys(RV.ROLES).forEach((r) => { if (r !== 'admin') o[r] = (DEF_ACT[r] || []).slice(); }); return o; };
  /* admin always holds every slug (lock-out protection); others follow the matrix in Administration > Permissions */
  RV.act = (slug, role) => { const r = role || RV.role(); if (r === 'admin') return true; const m = RV.db && RV.db.perms && RV.db.perms.crmact; return !!(m && (m[r] || []).includes(slug)); };

  /* ---------- masters / settings defaults (idempotent) ---------- */
  crm.DEF_SET = { minAdvance: 1000, maxDiscount: 50, emiTenures: [3, 6, 9, 12], partners: ['Bajaj Finserv', 'HDFC Credit', 'Zest Money'], reminderLead: 5, overdueCut: 30, snoozeSec: 45, cutoff: '10:30', consultFee: 500 };
  crm.ensure = () => {
    const D = RV.db; if (!D) return null;
    D.crm = D.crm || {}; const C = D.crm;
    C.dispositions = C.dispositions || JSON.parse(JSON.stringify(crm.DEFAULT_DISP)); C.statuses = C.statuses || {}; C.alerts = C.alerts || []; C.absentSeen = C.absentSeen || {}; C.meta = C.meta || { mappings: [], events: [] }; C.discounts = C.discounts || [];
    C.settings = Object.assign({}, crm.DEF_SET, C.settings || {});
    D.perms = D.perms || {}; if (!D.perms.crmact) D.perms.crmact = crm.defaultAct();
    return C;
  };
  crm.cfg = () => crm.ensure().settings;
  const _mig = crm.migrate; crm.migrate = () => { crm.ensure(); _mig(); RV.save(); };

  /* ---------- call alerts (missed / rejected / busy / disconnected / failed) ---------- */
  crm.REASONS = { no_answer: 'No answer', rejected: 'Rejected', busy: 'Busy', disconnected: 'Disconnected', failed: 'Failed' };
  crm.alert = (type, rec) => {
    const C = crm.ensure(); const a = { id: RV.uid('CA', 3), type, reason: rec.reason || rec.status || 'no_answer', callId: rec.id, agentId: rec.agentId, name: rec.name, number: rec.mobile, at: RV.stamp(), status: 'unread' }; C.alerts.unshift(a);
    RV.notify('crm_call_alert', { roles: ['admin', 'institute'], title: 'Call alert — ' + (crm.REASONS[a.reason] || a.reason), text: `${rec.name || rec.mobile} · ${RV.name('users', rec.agentId)}`, link: '#/telecaller' }); return a;
  };
  crm.logMissed = (o) => {
    const rec = { id: RV.uid('CL', 3), at: RV.stamp(), direction: 'Missed', name: o.name, mobile: o.mobile, enquiryId: o.leadId || '', agentId: o.agentId || (RV.me() || {}).id, duration: 0, outcome: 'Missed', notes: '', recording: '', recovered: false, answered: false, acknowledged: false, disposed: true, status: o.reason, reason: o.reason, ringSecs: o.ring || 0, ringList: o.ringList || [], startedAt: RV.stamp() };
    RV.db.calls.unshift(rec); crm.alert('missed', rec); RV.audit('telecaller', 'Missed call', `${rec.id} · ${rec.name || rec.mobile} · ${rec.reason || 'missed'}`); RV.save(); return rec;
  };

  /* ---------- global call dock ---------- */
  const D = (crm.dock = { call: null, t: null, ringT: null, menu: false, xfer: false, subs: [], el: null, cards: [] });
  crm.onCall = (fn) => { D.subs.push(fn); return () => { D.subs = D.subs.filter((x) => x !== fn); }; };
  const emit = (e) => D.subs.forEach((f) => { try { f(e); } catch (x) { /* subscriber gone */ } });
  const me = () => RV.me();
  const isAgent = () => me() && ['telecaller', 'counsellor'].includes(me().role);
  crm.onCallNow = () => !!D.call;
  crm.pending = () => (me() ? RV.db.calls.filter((c) => c.agentId === me().id && c.disposed === false && c.answered && c.direction !== 'Missed') : []);
  const leadOf = (c) => c.ctx.leadId && RV.get('enquiries', c.ctx.leadId);

  crm.dial = (ctx) => {
    if (!me()) return false;
    if (D.call) { UI.toast('You are already on a call.', 'warn'); return false; }
    const lead = ctx.leadId && RV.get('enquiries', ctx.leadId);
    if (lead && crm.lockOf(lead)) { UI.toast(crm.lockText(lead) + '.', 'warn'); return false; }
    if (['offline', 'away', 'break', 'busy'].includes(me().agentStatus) && isAgent()) { UI.toast('Set your status to Available to place calls.', 'warn'); return false; }
    const num = String(ctx.mobile || '').replace(/\D/g, '');
    if (!num) { UI.toast('This lead has no phone number on file.', 'warn'); return false; }
    if (num.length < 10) { const rec = crm.logMissed({ name: ctx.name, mobile: ctx.mobile, leadId: ctx.leadId, reason: 'failed', agentId: me().id }); rec.direction = 'Outbound'; rec.outcome = 'Failed'; rec.recovered = true; RV.save(); UI.toast('Call failed — the number is not a valid phone number.', 'err'); return false; }
    D.call = { state: 'ringing', dir: 'Outbound', ctx, secs: 0, ring: 0, hold: 0, holdOn: false, muted: false, startedAt: RV.stamp(), ringList: [{ userId: me().id, result: 'dialling', at: RV.stamp() }] };
    if (lead) crm.lock(lead, 'on_call'); crm.setAgent('ringing'); startTimer();
    D.ringT = setTimeout(() => { if (D.call && D.call.state === 'ringing') answered(); }, 1800); render(); emit({ t: 'state' }); return true;
  };
  function answered() { const c = D.call; const L0 = leadOf(c); if (L0 && L0.validation === 'Pending') { L0.validation = 'Valid'; RV.logLead(L0, 'Call answered — lead marked Valid'); } c.state = 'live'; c.answeredAt = Date.now(); c.answeredStamp = RV.stamp(); c.ringList = (c.ringList || []).map((r) => (r.userId === me().id ? Object.assign(r, { result: 'answered' }) : r)); crm.setAgent('on_call'); render(); emit({ t: 'state' }); }
  function startTimer() { clearInterval(D.t); D.t = setInterval(() => { const c = D.call; if (!c) return clearInterval(D.t); if (c.state === 'live') { if (c.holdOn) c.hold++; else c.secs++; } else c.ring++; const t = RV.$('#dk-t'); if (t) t.textContent = c.state === 'live' ? mmss(c.secs) : c.state === 'incoming' ? 'Ringing ' + c.ring + 's' : 'Ringing…'; emit({ t: 'tick', call: c }); }, 1000); }
  function finish(status) {
    const c = D.call; if (!c) return; clearInterval(D.t); clearTimeout(D.ringT); D.call = null; D.xfer = false;
    const ans = !!c.answeredAt; const lead = leadOf(c);
    const rec = { id: RV.uid('CL', 3), at: c.startedAt, direction: c.dir, name: c.ctx.name, mobile: c.ctx.mobile, enquiryId: lead ? lead.id : (c.ctx.leadId || ''), agentId: me().id, duration: c.secs, outcome: '', disposition: '', answered: ans, status: status || (ans ? 'completed' : 'no_answer'), ringSecs: c.ring, holdSecs: c.hold, answeredAt: c.answeredStamp || '', endedAt: RV.stamp(), ringList: c.ringList || [], notes: '', recording: ans ? 'REC-' + (10000 + Math.floor(Math.random() * 89999)) + '.mp3' : '', recovered: true, disposed: false, acknowledged: true,
      refs: { stored: c.ctx.stored ? c.ctx.stored.id : '', key: c.ctx.key || '', src: c.ctx.src || '', reason: c.ctx.reason || '', studentId: c.ctx.studentId || '', missedId: c.ctx.missedId || '', onFollowUps: !!c.ctx.onFollowUps } };
    RV.db.calls.unshift(rec); RV.audit('telecaller', 'Call ended', `${rec.id} · ${rec.name || rec.mobile} · ${rec.answered ? 'answered' : 'not answered'} · ${rec.duration || 0}s`); if (status === 'disconnected') crm.alert('disconnected', rec);
    if (lead) crm.lock(lead, 'wrap_up'); crm.setAgent('wrap_up'); RV.save(); render(); emit({ t: 'end', rec });
    crm.openOutcome(rec);
  }
  /* (re)open the outcome form for a call record — also used for calls that still have no outcome */
  crm.openOutcome = (rec, optional) => {
    const lead = rec.enquiryId && RV.get('enquiries', rec.enquiryId); const R = rec.refs || {};
    const ctx = { lead, name: rec.name, mobile: rec.mobile, secs: rec.duration, answered: rec.answered, callId: rec.id, optional: !!optional, stored: R.stored ? RV.get('followups', R.stored) : null, key: R.key, src: R.src, reason: R.reason, studentId: R.studentId, missedId: R.missedId, onFollowUps: !!R.onFollowUps };
    if (lead && !crm.lockOf(lead)) crm.lock(lead, 'wrap_up'); if (isAgent() && !D.call) crm.setAgent('wrap_up');
    crm.outcomeDialog(ctx, (r) => { if (!D.call && isAgent() && !(crm.pending().length)) crm.setAgent('available'); render(); emit({ t: 'outcome', r }); });
  };
  crm.endCall = () => { if (!D.call) return; const c = D.call; if (c.state === 'incoming') return; finish(c.answeredAt ? 'completed' : 'no_answer'); };
  crm.dropLine = () => { if (D.call && D.call.state === 'live') finish('disconnected'); };
  crm.toggleHold = () => { if (D.call && D.call.state === 'live') { D.call.holdOn = !D.call.holdOn; render(); emit({ t: 'state' }); } };
  crm.toggleMute = () => { if (D.call) { D.call.muted = !D.call.muted; render(); } };

  /* incoming call: rings for 20 s, can be answered, rejected, or missed */
  crm.simulateIncoming = (o) => {
    o = o || {}; const open = RV.db.enquiries.filter((l) => !CLOSED.includes(l.stage) && l.mobile && l.validation !== 'Invalid');
    let who = o.leadId ? RV.get('enquiries', o.leadId) : open[Math.floor(Math.random() * open.length)];
    const ctx = who && Math.random() > 0.25 || o.leadId ? { name: who.name, mobile: who.mobile, leadId: who.id } : { name: 'Unknown caller', mobile: '9' + String(Math.floor(100000000 + Math.random() * 899999999)), leadId: '' };
    const agents = RV.db.users.filter((u) => ['telecaller', 'counsellor'].includes(u.role) && crm.effStatus(u) === 'available');
    const ringList = agents.map((u) => ({ userId: u.id, result: 'ringing', at: RV.stamp() }));
    if (D.call) { crm.logMissed({ name: ctx.name, mobile: ctx.mobile, leadId: ctx.leadId, reason: 'busy', ringList: [{ userId: me().id, result: 'busy', at: RV.stamp() }] }); UI.toast(`Incoming call from ${ctx.name} while you were on a call — logged as missed (busy).`, 'warn'); emit({ t: 'state' }); return; }
    if (!isAgent() || me().agentStatus !== 'available') { crm.logMissed({ name: ctx.name, mobile: ctx.mobile, leadId: ctx.leadId, reason: 'no_answer', ringList: ringList.map((r) => Object.assign(r, { result: 'no_answer' })) }); UI.toast(`Incoming call from ${ctx.name} — no available agent, logged as missed.`, 'warn'); emit({ t: 'state' }); return; }
    D.call = { state: 'incoming', dir: 'Inbound', ctx, secs: 0, ring: 0, hold: 0, holdOn: false, muted: false, startedAt: RV.stamp(), ringList: ringList.length ? ringList : [{ userId: me().id, result: 'ringing', at: RV.stamp() }] };
    crm.setAgent('ringing'); startTimer(); D.ringT = setTimeout(() => miss('no_answer'), 20000); render(); emit({ t: 'state' }); attention('Incoming call — ' + ctx.name);
  };
  function miss(reason) {
    const c = D.call; if (!c || c.state !== 'incoming') return; clearInterval(D.t); clearTimeout(D.ringT); D.call = null;
    crm.logMissed({ name: c.ctx.name, mobile: c.ctx.mobile, leadId: c.ctx.leadId, reason, ring: c.ring, ringList: (c.ringList || []).map((r) => Object.assign(r, { result: r.userId === me().id ? reason : 'no_answer' })) });
    crm.setAgent('available'); UI.toast(`Missed call from ${c.ctx.name} (${crm.REASONS[reason]}).`, 'warn'); render(); emit({ t: 'state' });
  }
  function answerIncoming() { const c = D.call; if (!c || c.state !== 'incoming') return; clearTimeout(D.ringT); const lead = leadOf(c); if (lead) crm.lock(lead, 'on_call'); answered(); }

  /* transfer the live call to another available agent: they inherit the lead and a pending outcome */
  crm.transferTargets = () => RV.db.users.filter((u) => ['telecaller', 'counsellor'].includes(u.role) && u.id !== me().id && crm.effStatus(u) === 'available');
  function transferTo(uid) {
    const c = D.call; if (!c || c.state !== 'live') return; const to = RV.get('users', uid); const lead = leadOf(c); clearInterval(D.t); clearTimeout(D.ringT); D.call = null; D.xfer = false;
    const base = { at: c.startedAt, direction: c.dir, name: c.ctx.name, mobile: c.ctx.mobile, enquiryId: lead ? lead.id : '', answered: true, status: 'transferred', recording: '', recovered: true, acknowledged: true };
    RV.db.calls.unshift(Object.assign({ id: RV.uid('CL', 3), agentId: me().id, duration: c.secs, outcome: 'Transferred to ' + to.name, disposition: 'transferred', notes: '', disposed: true, ringSecs: c.ring, holdSecs: c.hold, answeredAt: c.answeredStamp, endedAt: RV.stamp(), ringList: c.ringList || [] }, base));
    RV.db.calls.unshift(Object.assign({ id: RV.uid('CL', 3), agentId: uid, duration: 0, outcome: '', disposition: '', notes: 'Transferred from ' + me().name, disposed: false, transferredFrom: me().id, ringSecs: 0, holdSecs: 0, ringList: [{ userId: uid, result: 'answered', at: RV.stamp() }], refs: {} }, base));
    if (lead) { lead.counsellorId = to.role === 'telecaller' ? uid : lead.counsellorId; lead.onCall = { userId: uid, name: to.name, status: 'wrap_up', since: new Date().toISOString() }; RV.logLead(lead, `Call transferred ${me().name} → ${to.name}`); }
    to.agentStatus = 'wrap_up'; to.agentSince = RV.stamp(); crm.setAgent('available');
    RV.notify('crm_transfer', { userId: uid, title: 'Call transferred to you', text: `${c.ctx.name} · from ${me().name} — log the outcome`, link: '#/telecaller' }); RV.audit('telecaller', 'Call transferred', `${c.ctx.name} → ${to.name}`); RV.save();
    UI.toast(`Call transferred to ${to.name}.`); render(); emit({ t: 'end' });
  }

  /* ---------- dock rendering ---------- */
  const DOT = { available: 'ok', ringing: 'warn', on_call: 'warn', wrap_up: 'warn', busy: 'bad', break: 'bad', away: 'bad', offline: 'off' };
  function callCard() {
    const c = D.call; const lead = leadOf(c); const st = c.state;
    const label = st === 'incoming' ? 'Incoming call' : st === 'ringing' ? 'Calling…' : c.holdOn ? 'On hold' : 'On call';
    const btn = (id, ico, t, cls) => `<button class="round ${cls || ''}" data-dk="${id}" title="${t}">${ic(ico, 20)}</button>`;
    let ctl = '';
    if (st === 'incoming') ctl = btn('ans', 'phone', 'Answer', 'go') + btn('rej', 'phoneoff', 'Reject', 'end');
    else if (st === 'ringing') ctl = btn('end', 'phoneoff', 'Cancel — no answer', 'end');
    else ctl = btn('mute', 'mic', c.muted ? 'Unmute' : 'Mute', c.muted ? 'on' : '') + btn('hold', 'pause', c.holdOn ? 'Resume' : 'Hold', c.holdOn ? 'on' : '') + btn('xfer', 'users', 'Transfer to another agent', D.xfer ? 'on' : '') + btn('drop', 'alert', 'Simulate a dropped line (demo)') + btn('end', 'phoneoff', 'End call', 'end');
    const xf = D.xfer && st === 'live' ? `<div class="dk-xf"><b>Transfer to</b>${crm.transferTargets().map((u) => `<button class="dk-xi" data-dk="xto:${u.id}">${esc(u.name)}<small>${esc(RV.roleShort ? RV.roleShort(u) : u.role)}</small></button>`).join('') || '<small class="muted">No agent is available right now.</small>'}</div>` : '';
    return `<div class="dk-card ${st}"><div class="dk-who">${UI.avatar(c.ctx.name || '?', 40)}<div><b>${esc(c.ctx.name || 'Unknown')}</b><small>${esc(c.ctx.mobile || '')} · ${c.dir}</small>${lead ? `<span class="dk-st">${crm.sBadge(crm.statusOf(lead))}</span>` : ''}</div></div><div class="dk-line"><span>${label}</span><b id="dk-t">${st === 'live' ? mmss(c.secs) : st === 'incoming' ? 'Ringing ' + c.ring + 's' : 'Ringing…'}</b></div><div class="dk-ctl">${ctl}</div>${xf}</div>`;
  }
  function render() {
    const u = me(); let el = D.el; if (!el) { el = D.el = document.createElement('div'); el.id = 'crm-dock'; document.body.appendChild(el); bind(el); }
    const show = !!u && (isAgent() || D.call || crm.pending().length); el.hidden = !show; if (!show) { el.innerHTML = ''; return; }
    const st = u.agentStatus || 'available'; const pend = crm.pending();
    el.innerHTML = `${D.call ? callCard() : ''}${D.cards.map((c) => `<div class="dk-note"><b>${esc(c.title)}</b><span>${esc(c.text)}</span><div>${c.act ? `<button class="btn primary sm" data-dk="card:${c.id}">${esc(c.act)}</button>` : ''}<button class="btn ghost sm" data-dk="x:${c.id}">Dismiss</button></div></div>`).join('')}
      <div class="dk-bar">${isAgent() ? `<button class="dk-pill" data-dk="pill" ${D.call ? 'disabled' : ''}><i class="dot ${DOT[st] || 'off'}"></i>${esc(crm.AGENT[st] || st)}${ic('chevd', 12)}</button>` : ''}${pend.length ? `<button class="dk-pend" data-dk="pend">${ic('alert', 14)} ${pend.length} outcome${pend.length > 1 ? 's' : ''} pending</button>` : ''}</div>
      ${D.menu && !D.call && isAgent() ? `<div class="dk-menu">${crm.SELECTABLE.map((s) => `<button data-dk="st:${s}" class="${st === s ? 'on' : ''}"><i class="dot ${DOT[s]}"></i>${esc(crm.AGENT[s])}</button>`).join('')}</div>` : ''}`;
  }
  crm.dockRender = render;
  function bind(el) {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dk]'); if (!b) return; const k = b.dataset.dk;
      if (k === 'pill') { D.menu = !D.menu; return render(); }
      if (k.startsWith('st:')) { D.menu = false; crm.setAgent(k.slice(3)); UI.toast('Status: ' + crm.AGENT[k.slice(3)] + '.'); render(); return emit({ t: 'state' }); }
      if (k === 'ans') return answerIncoming(); if (k === 'rej') return miss('rejected');
      if (k === 'end') return crm.endCall(); if (k === 'mute') return crm.toggleMute(); if (k === 'hold') return crm.toggleHold(); if (k === 'drop') return crm.dropLine();
      if (k === 'xfer') { D.xfer = !D.xfer; return render(); } if (k.startsWith('xto:')) return transferTo(k.slice(4));
      if (k === 'pend') { const p = crm.pending()[0]; if (p) crm.openOutcome(p, true); return; }
      if (k.startsWith('x:')) { D.cards = D.cards.filter((c) => c.id !== k.slice(2)); return render(); }
      if (k.startsWith('card:')) { const c = D.cards.find((x) => x.id === k.slice(5)); D.cards = D.cards.filter((x) => x !== c); render(); if (c && c.run) c.run(); }
    });
    document.addEventListener('click', (e) => { if (D.menu && !e.composedPath().includes(el)) { D.menu = false; render(); } });
  }
  crm.dockCard = (c) => { c.id = c.id || 'dc' + Date.now() + Math.floor(Math.random() * 99); if (c.key && D.cards.some((x) => x.key === c.key)) return; D.cards.push(c); render(); if (c.auto) setTimeout(() => { D.cards = D.cards.filter((x) => x !== c); render(); }, c.auto); };

  /* ---------- attention: tab title flash + desktop notification (ERP TabAttentionService) ---------- */
  let flashT = null; const baseTitle = document.title;
  function attention(text) { try { if ('Notification' in window && Notification.permission === 'granted') new Notification(text); } catch (x) { /* ignore */ } clearInterval(flashT); let on = false; flashT = setInterval(() => { on = !on; document.title = on ? '🔔 ' + text : baseTitle; if (!document.hidden && !D.call && !RV.$('.modal-wrap.in')) { clearInterval(flashT); document.title = baseTitle; } }, 900); setTimeout(() => { clearInterval(flashT); document.title = baseTitle; }, 25000); }
  crm.attention = attention;

  /* ---------- follow-up reminder: 5 min before due, dropped 30 min after, only "Call back" ---------- */
  const handled = new Set(); const snooze = {};
  function remindCheck() {
    const u = me(); if (!u || !isAgent() || !RV.act('call-follow-up-lead') || D.call || document.hidden || RV.$('.modal-wrap')) return;
    const S = crm.cfg(); const now = Date.now();
    const items = RV.db.enquiries.filter((l) => l.counsellorId === u.id && l.nextFollowUp && !CLOSED.includes(l.stage) && l.validation === 'Valid' && l.mobile && !l.onCall).map((l) => { const tm = (l.fu && l.fu.time) || '10:00'; return { l, due: new Date(l.nextFollowUp + 'T' + tm + ':00').getTime(), key: l.id + '|' + l.nextFollowUp + '|' + tm, tm }; })
      .filter((x) => { const m = (x.due - now) / 60000; return m <= S.reminderLead && m >= -S.overdueCut && !handled.has(x.key) && !((snooze[x.key] || 0) > now); }).sort((a, b) => a.due - b.due);
    if (!items.length) return; const it = items[0]; const mins = Math.round((it.due - now) / 60000);
    const when = mins > 1 ? `due in ${mins} minutes` : mins === 1 ? 'due in 1 minute' : mins >= 0 ? 'due now' : `was due ${-mins} minute${mins === -1 ? '' : 's'} ago`;
    let acted = false;
    const m = UI.modal({ title: 'Follow-up call due', subtitle: when, size: 'sm', persistent: true, onClose: () => { if (!acted) snooze[it.key] = Date.now() + S.snoozeSec * 1000; },
      body: `<div class="co-card">${UI.badge(crm.sLabel(crm.statusOf(it.l)), crm.sTone(crm.statusOf(it.l)))}<b>${esc(it.l.name)}</b><span class="muted">${esc(it.l.id)} · ${esc(it.l.mobile)}</span></div><p>${esc(RV.name('courses', it.l.courseId))} · ${crm.t12(it.tm)}</p>${items.length > 1 ? `<p class="muted">+ ${items.length - 1} more call-back${items.length > 2 ? 's' : ''} due soon</p>` : ''}`,
      footer: [{ label: 'Call back', cls: 'success', icon: 'phone', close: false, onClick: () => { acted = true; handled.add(it.key); m.close(); if (!crm.dial({ name: it.l.name, mobile: it.l.mobile, leadId: it.l.id, src: 'Enquiry follow-up' })) handled.delete(it.key); return false; } }] });
    const x = RV.$('[data-close]', m.el); if (x) x.remove(); attention('Follow-up call due — ' + it.l.name);
  }
  crm.remindCheck = remindCheck;

  /* ---------- attendance (from the punch register) + absent telecaller alerts ---------- */
  crm.attState = (uid, date) => {
    date = date || RV.today(); if (!(RV.db.punches || []).some((x) => x.key === 'U:' + uid)) return 'no_attendance'; const r = (RV.db.punches || []).find((x) => x.key === 'U:' + uid && x.date === date); if (r && r.leave) return 'on_leave'; if (r && r.checkIn) return r.checkOut ? 'checked_out' : 'on_duty';
    if (new Date(date + 'T00:00').getDay() === 0) return 'holiday'; if (date < RV.today()) return 'absent';
    const [h, mi] = crm.cfg().cutoff.split(':').map(Number); const n = new Date(); return n.getHours() * 60 + n.getMinutes() >= h * 60 + mi ? 'absent' : 'not_checked_in';
  };
  crm.ATT_LABEL = { on_duty: 'Present', checked_out: 'Checked out', on_leave: 'On leave', absent: 'Absent', not_checked_in: 'Not checked in', holiday: 'Holiday', no_attendance: 'No attendance' };
  crm.isAbsent = (uid) => ['absent', 'on_leave'].includes(crm.attState(uid));
  const openLeads = (uid) => RV.db.enquiries.filter((l) => l.counsellorId === uid && !CLOSED.includes(l.stage) && l.validation !== 'Invalid');
  function absentCheck() {
    const u = me(); if (!u || !RV.act('assign-lead-caller') || document.hidden) return; const C = crm.ensure(); const today = RV.today(); let ch = false;
    crm.telecallers().forEach((t) => {
      const ls = openLeads(t.id); if (!ls.length || !crm.isAbsent(t.id)) return; const key = 'ABS-' + t.id + '-' + today; if (C.absentSeen[key]) return; C.absentSeen[key] = 1; ch = true;
      const lv = crm.attState(t.id) === 'on_leave'; const due = ls.filter((l) => l.nextFollowUp && l.nextFollowUp <= today).length;
      RV.notify('crm_absent', { roles: ['admin', 'institute'], title: `${t.name} is ${lv ? 'on leave' : 'absent'} today`, text: `${ls.length} lead${ls.length > 1 ? 's' : ''} (${due} due today) need another telecaller.`, link: '#/telecaller' });
      crm.dockCard({ title: `${t.name} is ${lv ? 'on leave' : 'absent'} today`, text: `Their leads need another telecaller — reassign them now. ${ls.length} lead${ls.length > 1 ? 's' : ''} · ${due} due today.`, act: 'Reassign', run: () => crm.assignCaller(ls.map((l) => l.id), () => RV.rerender && RV.rerender()), auto: 9000 });
    });
    if (ch) RV.save();
  }
  crm.absentCheck = absentCheck;
  crm.absentList = () => crm.telecallers().map((t) => ({ t, n: openLeads(t.id).length, st: crm.attState(t.id) })).filter((x) => x.n && ['absent', 'on_leave'].includes(x.st));

  /* reassign dialog: present agents first, absent ones and the current owner disabled */
  crm.assignCaller = (ids, after) => {
    const leads = ids.map((i) => RV.get('enquiries', i)).filter(Boolean); if (!leads.length) return;
    const locked = leads.find((l) => crm.lockOf(l)); if (locked) return UI.toast(crm.lockText(locked) + ' — try again after the call.', 'warn');
    const owners = new Set(leads.map((l) => l.counsellorId)); const cur = owners.size === 1 ? [...owners][0] : '';
    const rank = (u) => (crm.isAbsent(u.id) ? 2 : 0) + (u.status === 'Active' ? 0 : 3);
    const list = RV.db.users.filter((u) => u.role === 'telecaller' && u.status === 'Active').sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    let pick = ''; const m = UI.modal({ title: 'Reassign caller', subtitle: leads.length === 1 ? esc(leads[0].name) : `${leads.length} leads`, size: 'sm', persistent: true,
      body: `<div class="rg-list">${list.map((u) => { const st = crm.attState(u.id); const off = crm.isAbsent(u.id) || u.id === cur; return `<label class="rg ${off ? 'dis' : ''}"><input type="radio" name="rg" value="${u.id}" ${off ? 'disabled' : ''}><div><b>${esc(u.name)}</b><small>${crm.openCount(u.id)} open · ${esc(crm.AGENT[crm.effStatus(u)] || '')}${u.id === cur ? ' · current caller' : ''}</small></div>${UI.badge(crm.ATT_LABEL[st] || st, ['on_duty', 'checked_out'].includes(st) ? 'green' : st === 'not_checked_in' ? 'amber' : 'red')}</label>`; }).join('') || UI.empty('users', 'No telecallers')}</div><div id="rg-e" class="late-note" hidden></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Reassign', cls: 'primary', icon: 'check', close: false, onClick: () => { if (!pick) { const e = RV.$('#rg-e', m.el); e.hidden = false; e.textContent = 'Choose an available telecaller.'; return false; } leads.forEach((l) => { RV.logLead(l, 'Caller changed: ' + (l.counsellorId ? RV.name('users', l.counsellorId) : 'Unassigned') + ' → ' + RV.name('users', pick)); l.counsellorId = pick; }); RV.notify('enquiry_new', { userId: pick, title: leads.length > 1 ? leads.length + ' leads assigned to you' : 'Lead assigned to you', text: leads.map((l) => l.name).slice(0, 3).join(', '), link: '#/telecaller' }); RV.audit('telecaller', 'Reassigned', `${leads.length} lead(s) → ${RV.name('users', pick)}`); RV.save(); m.close(); UI.toast(`Reassigned to ${RV.name('users', pick)}.`); if (after) after(); return false; } }] });
    m.el.addEventListener('change', (e) => { if (e.target.name === 'rg') pick = e.target.value; });
  };

  crm.editLead = (l, after) => RV.modules.enquiries.editLead(l, after);
  /* reschedule follow-up (ERP follow-up-form: new date + notes) */
  crm.reschedule = (l, after) => {
    const m = UI.modal({ title: 'Reschedule follow-up', subtitle: esc(l.name) + ' · ' + esc(l.mobile || ''), size: 'sm', persistent: true,
      body: `<p class="muted">Currently due: <b>${l.nextFollowUp ? RV.fmtDate(l.nextFollowUp) : 'not scheduled'}</b></p><div class="field"><label>New follow-up date <i>*</i></label><input type="date" id="rf-d" min="${RV.today()}" value="${l.nextFollowUp && l.nextFollowUp >= RV.today() ? l.nextFollowUp : RV.addDays(RV.today(), 1)}"></div><div class="field"><label>Time</label><input type="time" id="rf-t" value="${(l.fu && l.fu.time) || '10:00'}"></div><div class="field"><label>Notes</label><textarea id="rf-n" rows="2"></textarea></div><div id="rf-e" class="late-note" hidden></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Reschedule', cls: 'primary', icon: 'check', close: false, onClick: () => {
        const d = RV.$('#rf-d', m.el).value; const e = RV.$('#rf-e', m.el); if (!d || d < RV.today()) { e.hidden = false; e.textContent = 'Choose today or a later date.'; return false; }
        l.fu = l.fu || { type: 0, time: '10:00', count: 0 }; l.fu.time = RV.$('#rf-t', m.el).value || '10:00'; const n = RV.$('#rf-n', m.el).value.trim();
        const was = l.nextFollowUp; l.nextFollowUp = d; RV.logLead(l, 'Follow-up rescheduled ' + (was ? RV.fmtDate(was) + ' → ' : '→ ') + RV.fmtDate(d) + ' ' + l.fu.time + (n ? ' · ' + n : '')); RV.audit('telecaller', 'Follow-up rescheduled', l.id);
        RV.save(); m.close(); UI.toast('Follow-up rescheduled.'); if (after) after(); return false; } }] });
  };
  /* audit trail for a lead: history + calls + appointments, newest first (ERP lead-audit-dialog) */
  crm.auditDialog = (l) => {
    const ev = [];
    (l.history || []).forEach((h) => ev.push({ at: h.at, by: h.by, kind: 'Activity', text: h.text }));
    RV.db.calls.filter((c) => c.enquiryId === l.id).forEach((c) => ev.push({ at: c.at, by: RV.name('users', c.agentId), kind: 'Call', text: (c.direction || 'Call') + (c.duration ? ' · ' + c.duration + 's' : '') + (c.outcome ? ' · ' + c.outcome : '') + (c.notes ? ' — ' + c.notes : '') }));
    RV.db.appointments.filter((a) => a.enquiryId === l.id).forEach((a) => ev.push({ at: a.date + 'T' + a.time, by: RV.name('users', a.hostId), kind: 'Appointment', text: a.id + ' · ' + a.status + ' · ' + RV.fmtDate(a.date) + ' ' + crm.t12(a.time) }));
    ev.sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1)); const tone = { Activity: 'blue', Call: 'green', Appointment: 'amber' };
    UI.modal({ title: 'Audit log', subtitle: esc(l.name) + ' · ' + esc(l.id), size: 'md', body: ev.length ? '<ul class="timeline">' + ev.map((e) => '<li>' + UI.badge(e.kind, tone[e.kind]) + ' <b>' + esc(e.text || '') + '</b><small>' + esc(e.by || '—') + ' · ' + RV.fmtDT(e.at) + '</small></li>').join('') + '</ul>' : UI.empty('file', 'No activity yet'), footer: [{ label: 'Close', cls: 'ghost' }] });
  };


  /* read-only lead profile (also usable while the lead is locked) */
  crm.viewLead = (l) => {
    const calls = RV.db.calls.filter((c) => c.enquiryId === l.id); const ap = RV.db.appointments.filter((a) => a.enquiryId === l.id); const st = crm.statusOf(l);
    UI.modal({ title: esc(l.name), subtitle: `${esc(l.id)} · ${esc(RV.name('courses', l.courseId))} · via ${esc(l.source)}`, size: 'md',
      body: `<div class="co-card">${crm.sBadge(st)}<span>${l.fu && l.fu.count ? l.fu.count + ' follow-up' + (l.fu.count > 1 ? 's' : '') : 'No follow-ups yet'}</span>${l.nextFollowUp ? `<span>Next call-back <b>${RV.fmtDate(l.nextFollowUp)} ${crm.t12((l.fu && l.fu.time) || '10:00')}</b></span>` : ''}${l.fu && l.fu.count ? `<span>Type <b>${crm.FU_TYPES[l.fu.type || 0]}</b></span>` : ''}</div>
        ${UI.kv([['Mobile', esc(l.mobile)], ['Email', esc(l.email || '—')], ['Caller', esc(l.counsellorId ? RV.name('users', l.counsellorId) : 'Unassigned')], ['Institute', esc(RV.name('institutes', l.instituteId))], ['Validation', esc(l.validation || '—')], ['Source', esc(l.source)]].concat(l.attr ? [['Campaign', esc((l.attr.campaign || '') + ' · ' + (l.attr.platform || ''))], ['Page / form', esc((l.attr.page || '') + ' ' + (l.attr.form || ''))]] : []))}
        ${ap.length ? `<div class="sec-t">Appointments</div>${ap.map((a) => `<div class="co-card"><b>${RV.fmtDate(a.date)} ${crm.t12(a.time)}</b>${UI.badge(a.status)}<span class="muted">${esc(RV.name('users', a.hostId))}</span></div>`).join('')}` : ''}
        <div class="sec-t">Call log</div>${calls.length ? calls.slice(0, 6).map((c) => `<div class="co-card"><b>${RV.fmtDT(c.at)}</b><span>${esc(c.direction)}</span><span>${c.duration ? mmss(c.duration) : '—'}</span>${UI.badge(c.outcome || (c.disposed === false ? 'Outcome pending' : '—'))}</div>`).join('') : '<p class="muted">No calls yet.</p>'}
        <div class="sec-t">History</div><ul class="timeline">${l.history.slice(-6).reverse().map((h) => `<li><b>${esc(h.text)}</b><small>${esc(h.by)} · ${RV.fmtDT(h.at)}</small></li>`).join('')}</ul>` });
  };

  /* ---------- start-up ---------- */
  let started = false;
  crm.start = () => {
    if (started || !me()) return; started = true; crm.ensure();
    const u = me(); u.seen = Date.now();
    /* anything left from a closed tab: release locks, keep wrap-up only when an outcome is really pending */
    RV.db.enquiries.forEach((l) => { if (l.onCall && l.onCall.userId === u.id && !crm.pending().some((c) => c.enquiryId === l.id)) l.onCall = null; });
    if (isAgent() && ['ringing', 'on_call', 'wrap_up'].includes(u.agentStatus)) u.agentStatus = crm.pending().length ? 'wrap_up' : 'available';
    RV.save(); render();
    setInterval(() => { const m = me(); if (m) { m.seen = Date.now(); RV.save(); } }, 30000);
    setInterval(remindCheck, 30000); setInterval(absentCheck, 300000); setTimeout(remindCheck, 3000); setTimeout(absentCheck, 4000);
    window.addEventListener('beforeunload', () => { if (D.call) { const l = leadOf(D.call); if (l) l.onCall = null; RV.save(); } });
    const _ext = RV.onExternalChange; RV.onExternalChange = () => { if (_ext) _ext(); render(); };
    if (crm.pending().length && isAgent()) UI.toast(`You have ${crm.pending().length} call outcome(s) pending.`, 'warn');
  };
})();
