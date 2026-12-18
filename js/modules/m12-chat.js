/* Module 12 — Community Chat (auto-provisioned channels, DMs, announcements, moderation) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const S = { ch: null, q: '', all: false }; let host = null;
  const U = (id) => RV.get('users', id); const me = () => RV.me();
  const dmId = (a, b) => 'dm:' + [a, b].sort().join('|');

  /* Channels are DERIVED from live enrollment/status — nothing is stored, so revocation is instant */
  function channels() {
    const u = me(); const db = RV.db; const out = []; const st = RV.myStudent();
    out.push({ id: 'announce', group: 'Announcements', name: 'Platform announcements', icon: 'mega', ro: u.role !== 'admin', desc: 'Read-only broadcast from Platform Admin' });
    if (u.role === 'student' && st && st.status !== 'Active') return out.slice(0, 0);
    const addCourse = (c) => out.push({ id: 'course:' + c.id, group: 'Course channels', name: c.code + ' · ' + c.name, icon: 'book', ro: false, desc: 'Auto-provisioned from course enrollment' });
    const addBatch = (b) => out.push({ id: 'batch:' + b.id, group: 'Batch channels', name: b.name, icon: 'users', ro: false, desc: 'Auto-provisioned from batch membership' });
    const addInst = (i) => out.push({ id: 'inst:' + i.id, group: 'Institute channels', name: i.name, icon: 'building', ro: false, desc: 'Institute-wide channel' });
    if (u.role === 'admin') { db.courses.filter((c) => c.status !== 'Draft').forEach(addCourse); db.batches.forEach(addBatch); db.institutes.forEach(addInst); }
    else if (u.role === 'mentor') { db.courses.filter((c) => c.mentorIds.includes(u.id)).forEach(addCourse); RV.vis.batches().forEach(addBatch); RV.uniq(RV.vis.batches().map((b) => b.instituteId)).forEach((i) => addInst(RV.get('institutes', i))); }
    else if (u.role === 'institute') { RV.vis.batches().forEach(addBatch); addInst(RV.get('institutes', u.instituteId)); }
    else if (u.role === 'student' && st) { RV.vis.enrollments().forEach((e) => addCourse(RV.get('courses', e.courseId))); addBatch(RV.get('batches', st.batchId)); addInst(RV.get('institutes', st.instituteId)); }
    db.messages.filter((m) => m.ch.startsWith('dm:') && m.ch.slice(3).split('|').includes(u.id)).forEach((m) => { if (!out.some((c) => c.id === m.ch)) { const other = m.ch.slice(3).split('|').find((x) => x !== u.id); out.push({ id: m.ch, group: 'Direct messages', name: U(other).name, icon: 'user', ro: false, desc: 'Private conversation', other }); } });
    (S.dms || []).forEach((id) => { if (!out.some((c) => c.id === id) && id.slice(3).split('|').includes(u.id)) { const other = id.slice(3).split('|').find((x) => x !== u.id); out.push({ id, group: 'Direct messages', name: U(other).name, icon: 'user', ro: false, desc: 'Private conversation', other }); } });
    return out;
  }
  const canAccess = (id) => channels().some((c) => c.id === id);
  function members(ch) {
    const db = RV.db; const [t, id] = ch.id.split(':'); let ids = [];
    if (ch.id === 'announce') ids = db.users.filter((x) => x.status === 'Active').map((x) => x.id);
    else if (t === 'course') ids = db.enrollments.filter((e) => e.courseId === id && RV.get('students', e.studentId).status === 'Active').map((e) => 'U-' + e.studentId).concat(RV.get('courses', id).mentorIds).concat(db.users.filter((x) => x.role === 'admin').map((x) => x.id));
    else if (t === 'batch') { const b = RV.get('batches', id); ids = db.students.filter((s) => s.batchId === id && s.status === 'Active').map((s) => 'U-' + s.id).concat([b.mentorId]).concat(db.users.filter((x) => x.role === 'admin' || (x.role === 'institute' && x.instituteId === b.instituteId)).map((x) => x.id)); }
    else if (t === 'inst') ids = db.students.filter((s) => s.instituteId === id && s.status === 'Active').map((s) => 'U-' + s.id).concat(db.users.filter((x) => x.role === 'admin' || (x.role === 'institute' && x.instituteId === id)).map((x) => x.id)).concat(RV.uniq(db.batches.filter((b) => b.instituteId === id).map((b) => b.mentorId)));
    else if (t === 'dm') ids = ch.id.slice(3).split('|');
    return RV.uniq(ids.map((x) => (x === 'U-RVN-2026-0001' ? 'U004' : x))).map(U).filter(Boolean);
  }
  const muted = (uid) => { const m = RV.db.mutes.find((x) => x.userId === uid && x.until > RV.stamp()); return m || null; };
  const mlog = (action, target, detail, msgId) => { RV.db.modlog.unshift({ id: RV.uid('ML', 4), at: RV.stamp(), by: me().name, action, target, detail, msgId: msgId || '' }); };

  function msgsHtml(ch) {
    const u = me(); const isAdmin = u.role === 'admin'; const q = S.q.trim().toLowerCase();
    let list = RV.db.messages.filter((m) => (S.all && q ? canAccess(m.ch) : m.ch === ch.id)).slice().sort((a, b) => (a.at + a.id > b.at + b.id ? 1 : -1));
    if (q) list = list.filter((m) => !m.deleted && (!m.hidden || isAdmin) && m.text.toLowerCase().includes(q));
    if (!list.length) return `<div class="chat-empty">${ic('chat', 34)}<p>${q ? 'No messages match “' + esc(S.q) + '”.' : 'No messages yet — say hello!'}</p></div>`;
    let day = ''; let prev = null;
    return list.map((m) => {
      const a = U(m.userId) || { name: 'Unknown', role: 'student' }; const d = m.at.slice(0, 10); const sep = d !== day ? `<div class="day-sep"><span>${RV.fmtDate(d)}</span></div>` : ''; day = d;
      /* consecutive messages from the same person within 5 minutes are grouped: one avatar and name, then plain bubbles */
      const grp = !sep && prev && prev.userId === m.userId && prev.ch === m.ch && (new Date(m.at) - new Date(prev.at)) < 300000; prev = m;
      let body;
      if (m.deleted) body = `<div class="msg-b gone">${ic('ban', 13)} This message was deleted by a moderator.</div>`;
      else if (m.hidden && !isAdmin) body = `<div class="msg-b gone">${ic('eye', 13)} Hidden by a moderator after a report.</div>`;
      else { let t = esc(m.text).replace(/@([A-Z][\w.]*(?: [A-Z][\w.]*)?)/g, '<span class="mention">@$1</span>'); if (q) t = t.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); body = `<div class="msg-b ${m.hidden ? 'hid' : ''}">${t}${m.file ? `<div class="attach">${ic('file', 14)} <b>${esc(m.file.name)}</b> <small>${m.file.size}</small></div>` : ''}${m.hidden ? '<em class="hid-tag">hidden</em>' : ''}</div>`; }
      const own = m.userId === u.id;
      const head = !grp || (m.reports.length && isAdmin) || (S.all && q);
      const hdr = head ? `<div class="msg-h">${grp ? '' : `<b>${own ? 'You' : esc(a.name)}</b><span class="rl ${a.super ? 'super' : a.role}">${esc(RV.ROLES[a.role] ? RV.roleShort(a) : a.role)}</span>`}${S.all && q ? `<small class="muted">${esc((channels().find((c) => c.id === m.ch) || {}).name || '')}</small>` : ''}${m.reports.length && isAdmin ? `<span class="badge red"><i></i>${m.reports.length} report${m.reports.length > 1 ? 's' : ''}</span>` : ''}</div>` : '';
      return `${sep}<div class="msg ${own ? 'own' : ''}${grp ? ' grp' : ''}" data-m="${m.id}">${grp ? '<span class="msg-sp"></span>' : UI.avatar(a.name, 36)}<div class="msg-c">${hdr}<div class="msg-bub">${body}<span class="msg-t">${RV.fmtTime(m.at)}</span></div></div>
        <div class="msg-a">${!own && !m.deleted ? `<button data-act="report" title="Report message">${ic('flag', 14)}</button>` : ''}${isAdmin && !m.deleted ? `<button data-act="${m.hidden ? 'unhide' : 'hide'}" title="${m.hidden ? 'Unhide' : 'Hide'}">${ic('eye', 14)}</button><button data-act="delete" title="Delete">${ic('trash', 14)}</button>${!own ? `<button data-act="mute" title="Mute user">${ic('ban', 14)}</button>` : ''}` : ''}</div></div>`;
    }).join('');
  }

  function draw() {
    const chs = channels(); const u = me();
    if (!chs.some((c) => c.id === S.ch)) S.ch = (chs[0] || {}).id;
    const cur = chs.find((c) => c.id === S.ch);
    if (!cur) { RV.$('#chat-root', host).innerHTML = `<div class="card" style="grid-column:1/-1">${UI.empty('lock', 'No chat access', 'Chat channels are provisioned only for Active enrolled students and staff. Access is revoked immediately when a student becomes Inactive.')}</div>`; return; }
    const groups = {}; chs.forEach((c) => (groups[c.group] = groups[c.group] || []).push(c)); const mem = members(cur); const mu = muted(u.id); const canPost = !cur.ro && !mu && RV.can('chat', 'create');
    const reported = RV.db.messages.filter((m) => m.reports.length && !m.deleted && !m.hidden).length;
    RV.$('#chat-root', host).innerHTML = `<aside class="ch-list"><div class="ch-search"><div class="dv-search">${ic('search', 15)}<input id="ch-q" placeholder="Search messages…" value="${esc(S.q)}"></div><label class="check sm"><input type="checkbox" id="ch-all" ${S.all ? 'checked' : ''}><span>All my channels</span></label></div>${Object.keys(groups).map((g) => `<div class="ch-g"><div class="ch-gl">${esc(g)}${g === 'Direct messages' && !['telecaller', 'finance'].includes(u.role) ? `<button id="new-dm" title="New message">${ic('plus', 13)}</button>` : ''}</div>${groups[g].map((c) => `<button class="ch-i ${c.id === S.ch ? 'on' : ''}" data-ch="${esc(c.id)}">${ic(c.icon, 15)}<span>${esc(c.name)}</span></button>`).join('')}</div>`).join('')}</aside>
      <section class="ch-main"><header class="ch-h"><div><h3>${cur.id === 'announce' ? '' : cur.group === 'Direct messages' ? '' : '# '}${esc(cur.name)}</h3><small>${esc(cur.desc)} · ${mem.length} member${mem.length === 1 ? '' : 's'}</small></div><div class="row">${cur.ro ? UI.badge('Read-only', 'gray') : ''}${u.role === 'admin' ? `<button class="btn ghost sm" id="mod-open">${ic('shield', 14)} Moderation${reported ? ` <span class="tab-count on" style="display:inline-block">${reported}</span>` : ''}</button>` : ''}</div></header>
        <div class="ch-msgs" id="ch-msgs">${msgsHtml(cur)}</div>
        <footer class="ch-f">${mu ? `<div class="mutebar">${ic('ban', 15)} You are muted until ${RV.fmtDT(mu.until)} — ${esc(mu.reason)}</div>` : cur.ro ? `<div class="mutebar soft">${ic('lock', 15)} This is a read-only broadcast channel. Only Platform Admin can post.</div>` : `<div class="composer"><label class="attach-btn" title="Attach file (${RV.db.settings.allowedFileTypes.join(', ')} · max ${RV.db.settings.maxFileMB} MB)">${ic('upload', 18)}<input type="file" id="c-file" hidden></label><textarea id="c-text" rows="1" placeholder="Message ${esc(cur.name)} — use @Name to mention" ${canPost ? '' : 'disabled'}></textarea><button class="btn primary" id="c-send">${ic('send', 15)} Send</button></div><div class="c-file" id="c-fname"></div>`}</footer></section>
      <aside class="ch-info"><h4>Members <span>${mem.length}</span></h4><div class="mem-l">${cur.id === 'announce' ? '<p class="muted" style="font-size:12.5px">Broadcast to every active user of the platform.</p>' : mem.slice(0, 40).map((m) => `<div class="mem">${UI.avatar(m.name, 28)}<div><b>${esc(m.name)}</b><small>${esc(RV.roleShort(m))}${muted(m.id) ? ' · muted' : ''}</small></div></div>`).join('')}</div><div class="policy"><b>${ic('shield', 13)} Server-side checks</b><small>Access is re-validated on every post. Membership is derived live from enrollment & status, so deactivating a student revokes chat access instantly.</small></div></aside>`;
    const box = RV.$('#ch-msgs', host); box.scrollTop = box.scrollHeight;
  }

  let pendingFile = null;
  function send() {
    const ta = RV.$('#c-text', host); const text = ta.value.trim(); const u = me();
    if (!canAccess(S.ch)) return UI.toast('403 — you are not a member of this channel.', 'err');
    const ch = channels().find((c) => c.id === S.ch); if (ch.ro) return UI.toast('This channel is read-only.', 'err');
    const mu = muted(u.id); if (mu) return UI.toast('You are muted until ' + RV.fmtDT(mu.until) + '.', 'err');
    if (!text && !pendingFile) return;
    const bad = RV.db.settings.blockedWords.find((w) => w && text.toLowerCase().includes(w.toLowerCase()));
    if (bad) { mlog('Auto-blocked', u.name, `Blocked word “${bad}” in ${ch.name}`); RV.save(); return UI.toast(`Message blocked — contains a restricted word (“${bad}”). The attempt is logged.`, 'err'); }
    const m = { id: RV.uid('M', 4), ch: S.ch, userId: u.id, text, at: RV.stamp(), hidden: false, deleted: false, reports: [], file: pendingFile };
    RV.db.messages.push(m);
    RV.db.users.forEach((x) => { if (x.id !== u.id && text.includes('@' + x.name)) RV.notify('chat_mention', { userId: x.id, title: 'You were mentioned', text: `${u.name} in ${ch.name}: ${text.slice(0, 60)}`, link: '#/chat' }); });
    pendingFile = null; RV.save(); draw();
  }
  function report(m) {
    UI.formModal({ title: 'Report message', subtitle: 'Moderators review reports; the log is immutable.', size: 'sm', submit: 'Submit report', fields: [{ key: 'reason', label: 'Reason', type: 'select', required: true, options: ['Spam', 'Harassment', 'Inappropriate content', 'Off-topic', 'Other'] }],
      onSubmit: (v) => { if (m.reports.some((r) => r.by === me().id)) return 'You already reported this message.'; m.reports.push({ by: me().id, reason: v.reason, at: RV.stamp() }); mlog('Report filed', RV.name('users', m.userId), v.reason, m.id); RV.save(); UI.toast('Reported — thank you.'); draw(); } });
  }
  function muteUser(m) {
    const target = U(m.userId); UI.formModal({ title: 'Mute ' + esc(target.name), size: 'sm', submit: 'Mute user', values: { hrs: '24' }, fields: [{ key: 'hrs', label: 'Duration', type: 'select', noBlank: true, options: [{ v: '1', l: '1 hour' }, { v: '24', l: '24 hours' }, { v: '168', l: '7 days' }] }, { key: 'reason', label: 'Reason', required: true }],
      onSubmit: (v) => { const d = new Date(Date.now() + v.hrs * 3600000); const until = RV.iso(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); RV.db.mutes.push({ id: RV.uid('MU', 3), userId: target.id, until, by: me().name, reason: v.reason }); mlog('User muted', target.name, `${v.hrs}h — ${v.reason}`, m.id); RV.save(); UI.toast(target.name + ' muted.', 'warn'); draw(); } });
  }
  function newDm() {
    const u = me(); let ids = [];
    if (u.role === 'admin') ids = RV.db.users.filter((x) => x.id !== u.id && x.status === 'Active').map((x) => x.id);
    else if (u.role === 'mentor') ids = RV.vis.students().filter((s) => s.status === 'Active').map((s) => 'U-' + s.id).map((x) => (x === 'U-RVN-2026-0001' ? 'U004' : x)).concat(RV.db.users.filter((x) => x.role === 'admin').map((x) => x.id));
    else if (u.role === 'student') { const st = RV.myStudent(); ids = [RV.get('batches', st.batchId).mentorId]; if (RV.db.settings.allowStudentDM) ids = ids.concat(RV.db.students.filter((s) => s.batchId === st.batchId && s.id !== st.id && s.status === 'Active').map((s) => (s.id === 'RVN-2026-0001' ? 'U004' : 'U-' + s.id))); }
    else if (u.role === 'institute') ids = RV.db.users.filter((x) => x.role === 'admin').map((x) => x.id);
    ids = RV.uniq(ids).filter((id) => U(id) && id !== u.id);
    UI.formModal({ title: 'New direct message', subtitle: u.role === 'student' ? 'Allowed: your mentor' + (RV.db.settings.allowStudentDM ? ' and classmates (Admin policy: ON)' : ' (classmate DMs are switched off by Admin policy)') : 'Choose a person', size: 'sm', submit: 'Open chat', fields: [{ key: 'to', label: 'Recipient', type: 'select', required: true, options: ids.map((id) => ({ v: id, l: U(id).name + ' · ' + RV.ROLES[U(id).role].short })) }],
      onSubmit: (v) => { const id = dmId(u.id, v.to); (S.dms = S.dms || []).push(id); S.ch = id; draw(); } });
  }
  function modPanel() {
    const m = UI.modal({ title: 'Moderation console', subtitle: 'Reports, mutes and the immutable moderation log', size: 'lg', body: '', footer: [{ label: 'Close', cls: 'ghost' }] });
    const paint = () => { const rep = RV.db.messages.filter((x) => x.reports.length && !x.deleted); const mutes = RV.db.mutes.filter((x) => x.until > RV.stamp());
      m.body.innerHTML = `<div class="sec-t" style="margin-top:0">Reported messages (${rep.length})</div>${rep.length ? rep.map((x) => `<div class="rep"><div><b>${esc(RV.name('users', x.userId))}</b> in <i>${esc(x.ch)}</i><p>“${esc(x.text)}”</p><small>${x.reports.map((r) => esc(RV.name('users', r.by)) + ': ' + esc(r.reason)).join(' · ')}${x.hidden ? ' · <b>hidden</b>' : ''}</small></div><div class="row">${x.hidden ? '' : `<button class="btn ghost sm" data-a="hide" data-id="${x.id}">Hide</button>`}<button class="btn soft-danger sm" data-a="delete" data-id="${x.id}">Delete</button><button class="btn ghost sm" data-a="dismiss" data-id="${x.id}">Dismiss</button></div></div>`).join('') : '<p class="muted">No open reports.</p>'}
        <div class="sec-t">Active mutes (${mutes.length})</div>${mutes.length ? mutes.map((x) => `<div class="rep"><div><b>${esc(RV.name('users', x.userId))}</b> until ${RV.fmtDT(x.until)}<small> — ${esc(x.reason)} (by ${esc(x.by)})</small></div><button class="btn ghost sm" data-a="unmute" data-id="${x.id}">Unmute</button></div>`).join('') : '<p class="muted">No active mutes.</p>'}
        <div class="sec-t">Moderation log <span class="pill brass">immutable · append-only</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>Moderator</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead><tbody>${RV.db.modlog.slice(0, 25).map((l) => `<tr><td class="nowrap">${RV.fmtDT(l.at)}</td><td>${esc(l.by)}</td><td>${UI.badge(l.action, /block|delete|mute/i.test(l.action) ? 'red' : 'amber')}</td><td>${esc(l.target)}</td><td>${esc(l.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Empty</td></tr>'}</tbody></table></div>`; };
    paint(); m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; const x = RV.get('messages', b.dataset.id) || RV.get('mutes', b.dataset.id);
      if (a === 'hide') { x.hidden = true; mlog('Message hidden', RV.name('users', x.userId), x.text.slice(0, 50), x.id); } else if (a === 'delete') { x.deleted = true; mlog('Message deleted', RV.name('users', x.userId), x.text.slice(0, 50), x.id); } else if (a === 'dismiss') { x.reports = []; mlog('Reports dismissed', RV.name('users', x.userId), 'No violation found', x.id); } else if (a === 'unmute') { x.until = '0000'; mlog('User unmuted', RV.name('users', x.userId), '', ''); }
      RV.save(); paint(); draw(); });
  }

  RV.modules.chat = {
    onExternal() { if (host && RV.current === 'chat' && RV.$('#chat-root', host)) { const ta = RV.$('#c-text', host); const keep = ta ? ta.value : ''; draw(); const t2 = RV.$('#c-text', host); if (t2) t2.value = keep; } },
    render(h) {
      host = h; S.dms = S.dms || [];
      host.innerHTML = UI.head({ num: 12, group: 'Engagement', title: 'Community Chat', sub: 'Channels are auto-provisioned from enrollment; access is revoked the moment a student becomes Inactive. Open this page in a second tab to see messages sync live.', actions: UI.scopeNote() }) +
        UI.flow(['Enrolment / status change', 'Channels provisioned or revoked', 'Role-scoped messaging', 'Report → moderate → immutable log'], -1, 'Workflow') + '<div class="chat" id="chat-root"></div>';
      draw();
      const root = RV.$('#chat-root', host);
      root.addEventListener('click', (e) => {
        const c = e.target.closest('[data-ch]'); if (c) { S.ch = c.dataset.ch; S.q = ''; return draw(); }
        if (e.target.closest('#new-dm')) return newDm(); if (e.target.closest('#c-send')) return send(); if (e.target.closest('#mod-open')) return modPanel();
        const a = e.target.closest('[data-act]'); if (a) { const m = RV.get('messages', a.closest('.msg').dataset.m); const k = a.dataset.act;
          if (k === 'report') report(m); else if (k === 'mute') muteUser(m); else if (k === 'hide' || k === 'unhide') { m.hidden = k === 'hide'; mlog(k === 'hide' ? 'Message hidden' : 'Message unhidden', RV.name('users', m.userId), m.text.slice(0, 50), m.id); RV.save(); draw(); } else if (k === 'delete') UI.confirm({ title: 'Delete message', tone: 'danger', confirm: 'Delete', text: 'The message is removed for everyone. The action is recorded in the moderation log.' }).then((ok) => { if (ok) { m.deleted = true; mlog('Message deleted', RV.name('users', m.userId), m.text.slice(0, 50), m.id); RV.save(); draw(); } }); }
      });
      root.addEventListener('input', RV.debounce((e) => { if (e.target.id === 'ch-q') { S.q = e.target.value; const cur = channels().find((c) => c.id === S.ch); RV.$('#ch-msgs', host).innerHTML = msgsHtml(cur); } }, 150));
      root.addEventListener('change', (e) => {
        if (e.target.id === 'ch-all') { S.all = e.target.checked; draw(); return; }
        if (e.target.id === 'c-file') { const f = e.target.files[0]; if (!f) return; const ext = f.name.split('.').pop().toLowerCase(); const set = RV.db.settings;
          if (!set.allowedFileTypes.includes(ext)) { e.target.value = ''; return UI.toast(`File type .${ext} is not allowed. Allowed: ${set.allowedFileTypes.join(', ')}.`, 'err'); }
          if (f.size > set.maxFileMB * 1048576) { e.target.value = ''; return UI.toast(`File exceeds the ${set.maxFileMB} MB limit.`, 'err'); }
          pendingFile = { name: f.name, size: (f.size / 1024).toFixed(0) + ' KB' }; RV.$('#c-fname', host).innerHTML = `${ic('file', 13)} ${esc(f.name)} attached`; }
      });
      root.addEventListener('keydown', (e) => { if (e.target.id === 'c-text' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    }
  };
})();
