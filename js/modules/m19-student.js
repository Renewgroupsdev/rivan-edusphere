/* Student flows taken from the LMS: course player (lesson-by-lesson completion), change password, notifications page */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;

  /* ---------- demo course content (modules + lessons) so every published course can be played ---------- */
  const nid = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  function ensureContent() {
    if (RV.db.lessonsSeeded) return; RV.db.lessonsSeeded = true;
    RV.db.courses.forEach((c) => {
      if (c.status !== 'Published' || (c.chapters && c.chapters.length)) return;
      const out = (c.outcomes || '').split(/[.;]\s*/).filter(Boolean);
      const L = (name, host, extra, dur) => Object.assign({ id: nid('L'), name, host, dur, privacy: 'Enrolled students only', desc: '', url: '', content: '', fileName: '' }, extra);
      c.chapters = [
        { id: nid('M'), name: 'Module 1 · Foundations', status: 'Published', desc: 'Orientation and key concepts', lessons: [
          L('Welcome & course overview', 'Editor', { content: `Welcome to ${c.name}.\n\nBy the end of this course you will be able to:\n${out.map((o) => '• ' + o).join('\n') || '• Apply the core skills taught in this programme'}\n\nWork through each lesson in order and tick "Mark complete" when you have finished it.` }, 8),
          L('Core concepts — reading', 'Document upload', { fileName: c.code + '-core-concepts.pdf' }, 15),
          L('Introduction video', 'YouTube', { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }, 10)] },
        { id: nid('M'), name: 'Module 2 · Practice', status: 'Published', desc: 'Hands-on techniques', lessons: [
          L('Technique walkthrough', 'Video upload', { fileName: c.code + '-technique.mp4' }, 20),
          L('Safety checklist', 'Editor', { content: '1. Check the environment is safe.\n2. Use the correct protective equipment.\n3. Follow the standard protocol step by step.\n4. Document what you did.\n5. Report anything unusual to your mentor.' }, 6),
          L('Practice reference sheet', 'Image upload', { fileName: c.code + '-reference.png' }, 5)] },
        { id: nid('M'), name: 'Module 3 · Assessment prep', status: 'Published', desc: 'Revise and get ready', lessons: [
          L('Revision notes', 'Editor', { content: 'Revise the key points from Modules 1 and 2.\nThen open the Tasks & exams tab to attempt the quiz or assessment for this course.' }, 10),
          L('Further reading', 'Google Drive', { url: 'https://drive.google.com/' }, 12)] }
      ];
    });
    RV.save();
  }

  /* ---------- learning progress ---------- */
  const store = () => (RV.db.lessonDone = RV.db.lessonDone || {});
  const chapters = (c) => (c.chapters || []).filter((ch) => (ch.status || 'Published') === 'Published' && ch.lessons && ch.lessons.length);
  const flat = (c) => chapters(c).reduce((a, ch) => a.concat(ch.lessons.map((l) => ({ ch, l }))), []);
  const doneOf = (e) => (store()[e.id] = store()[e.id] || {});
  const pctOf = (e, c) => { const all = flat(c); return all.length ? Math.round(all.filter((x) => doneOf(e)[x.l.id]).length / all.length * 100) : e.progress || 0; };
  const myEnrollment = (c) => RV.db.enrollments.find((e) => e.courseId === c.id && e.studentId === (RV.me() || {}).studentId);
  const ytId = (u) => { const m = String(u || '').match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/); return m ? m[1] : ''; };

  function viewer(l) {
    const meta = `<div class="pl-meta">${UI.badge(l.host, 'blue')}<span>${l.dur || 0} min</span></div>`;
    if (l.host === 'Editor') return `${meta}<div class="pl-text">${esc(l.content).replace(/\n/g, '<br>')}</div>`;
    if (l.host === 'YouTube') { const id = ytId(l.url); return `${meta}${id ? `<div class="pl-video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}" title="${esc(l.name)}" allowfullscreen loading="lazy"></iframe></div>` : ''}<a class="btn ghost" href="${esc(l.url)}" target="_blank" rel="noopener">${ic('link', 15)} Open on YouTube</a>`; }
    if (l.host === 'Google Drive') return `${meta}<div class="pl-file">${ic('link', 34)}<b>Google Drive material</b><a class="btn primary" href="${esc(l.url)}" target="_blank" rel="noopener">Open file</a></div>`;
    const kind = { 'Video upload': ['camera', 'Video lesson'], 'Document upload': ['file', 'Document'], 'Image upload': ['camera', 'Image'] }[l.host] || ['file', 'File'];
    return `${meta}<div class="pl-file">${ic(kind[0], 34)}<b>${esc(kind[1])}</b><span class="muted">${esc(l.fileName || '')}</span><small class="muted">Uploaded file preview is simulated in this prototype.</small></div>`;
  }

  function open(c, after) {
    ensureContent(); const e = myEnrollment(c);
    if (!e) return UI.toast('Enrol in this course first — ask your institute.', 'warn');
    const all = flat(c); if (!all.length) return UI.toast('This course has no lessons yet.', 'warn');
    let cur = (all.find((x) => !doneOf(e)[x.l.id]) || all[0]).l.id;
    const m = UI.modal({ title: esc(c.name), subtitle: esc(c.code) + ' · learning player', size: 'xl', body: '<div id="pl"></div>', footer: [{ label: 'Close', cls: 'ghost' }] });
    const host = RV.$('#pl', m.el);
    const draw = () => {
      const pct = pctOf(e, c); const idx = all.findIndex((x) => x.l.id === cur); const it = all[idx]; const done = !!doneOf(e)[cur];
      host.innerHTML = `<div class="pl-top"><div class="meter-row">${UI.bar(pct)}<b>${pct}%</b></div><small class="muted">${all.filter((x) => doneOf(e)[x.l.id]).length} of ${all.length} lessons completed${e.state === 'Completed' ? ' · course completed' : ''}</small></div>
        <div class="pl-wrap"><aside class="pl-side">${chapters(c).map((ch) => `<div class="pl-mod"><div class="pl-mh">${esc(ch.name)}</div>${ch.lessons.map((l) => `<button type="button" class="pl-les ${l.id === cur ? 'on' : ''} ${doneOf(e)[l.id] ? 'done' : ''}" data-l="${esc(l.id)}"><i>${doneOf(e)[l.id] ? ic('check', 14) : ''}</i><span>${esc(l.name)}<small>${esc(l.host)} · ${l.dur || 0} min</small></span></button>`).join('')}</div>`).join('')}</aside>
        <section class="pl-main"><div class="pl-head"><small class="muted">${esc(it.ch.name)} · Lesson ${idx + 1} of ${all.length}</small><h3>${esc(it.l.name)}</h3></div>${viewer(it.l)}
          <div class="pl-nav"><button class="btn ghost" data-prev ${idx === 0 ? 'disabled' : ''}>${ic('chevl', 15)} Previous</button><button class="btn ${done ? 'ghost' : 'primary'}" data-done>${done ? ic('check', 15) + ' Completed — undo' : ic('check', 15) + ' Mark complete'}</button><button class="btn ghost" data-next ${idx === all.length - 1 ? 'disabled' : ''}>Next ${ic('chevr', 15)}</button></div></section></div>`;
    };
    const sync = () => {
      const pct = pctOf(e, c); const was = e.state; const res = RV.setProgress(e, pct); RV.audit('enrollment', 'Learning progress', `${e.id} → ${pct}% (${e.state})`); RV.save();
      if (e.state === 'Completed' && was !== 'Completed') { if (res && res.ok) UI.toast('Course completed — certificate request sent for approval.'); else if (res && res.existing) UI.toast('Course completed.'); else UI.toast('Course completed — but not yet eligible: ' + ((res && res.reasons) || []).join('; '), 'warn'); }
      if (after) after();
    };
    host.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return; const idx = all.findIndex((x) => x.l.id === cur);
      if (b.dataset.l) { cur = b.dataset.l; draw(); }
      else if (b.hasAttribute('data-prev') && idx > 0) { cur = all[idx - 1].l.id; draw(); }
      else if (b.hasAttribute('data-next') && idx < all.length - 1) { cur = all[idx + 1].l.id; draw(); }
      else if (b.hasAttribute('data-done')) { const d = doneOf(e); if (d[cur]) delete d[cur]; else { d[cur] = RV.today(); if (idx < all.length - 1) { sync(); cur = all[idx + 1].l.id; draw(); return; } } sync(); draw(); }
    });
    draw();
  }
  RV.player = { open, ensureContent, pct: (c) => { const e = myEnrollment(c); return e ? pctOf(e, c) : null; } };

  /* ---------- change password ---------- */
  RV.changePassword = () => {
    const u = RV.me(); const stored = u.pw || u.tempPass || '';
    UI.formModal({ title: 'Change password', subtitle: u.mustChange ? 'You are using a temporary password — set your own.' : 'Choose a strong password you do not use elsewhere.', size: 'sm', submit: 'Update password',
      fields: [{ key: 'cur', label: 'Current password', type: 'password', required: true, span: 2, hint: stored ? '' : 'Demo account: any current password is accepted.' }, { key: 'nw', label: 'New password', type: 'password', required: true, span: 2, hint: 'At least 8 characters with upper, lower case and a number.' }, { key: 'cf', label: 'Confirm new password', type: 'password', required: true, span: 2 }],
      validate: (v) => { if (stored && v.cur !== stored && String(RV.hash(v.cur)) !== stored) return 'Current password is incorrect.'; if (v.nw.length < 8 || !/[a-z]/.test(v.nw) || !/[A-Z]/.test(v.nw) || !/\d/.test(v.nw)) return 'New password needs 8+ characters with upper case, lower case and a number.'; if (v.nw === v.cur) return 'New password must differ from the current one.'; if (v.nw !== v.cf) return 'The confirmation does not match.'; return ''; },
      onSubmit: (v) => { u.pw = String(RV.hash(v.nw)); delete u.tempPass; u.mustChange = false; RV.audit('users', 'Password changed', u.id); RV.save(); UI.toast('Password updated.'); } });
  };

  /* ---------- notifications page (#/notifications) ---------- */
  RV.modules.notifications = {
    render(host) {
      const u = RV.me(); const S = { f: 'all', q: '' };
      const draw = () => {
        const all = RV.myNotifs(); const unread = all.filter((n) => !n.read.includes(u.id)); const q = S.q.toLowerCase();
        const list = (S.f === 'unread' ? unread : all).filter((n) => !q || (n.title + ' ' + n.text).toLowerCase().includes(q));
        host.innerHTML = UI.head({ group: 'Account', title: 'Notifications', sub: 'Alerts about your courses, attendance, results and certificates.', actions: '' }) +
          `<div class="dv-stats"><div class="stats">${[{ label: 'Total', value: all.length, icon: 'bell', tone: 'blue' }, { label: 'Unread', value: unread.length, icon: 'clock', tone: 'amber' }, { label: 'Read', value: all.length - unread.length, icon: 'check', tone: 'green' }, { label: 'This week', value: all.filter((n) => (n.at || '').slice(0, 10) >= RV.addDays(RV.today(), -7)).length, icon: 'calendar', tone: '' }].map(UI.stat).join('')}</div></div>
          <div class="dv-bar"><div class="dv-search">${ic('search', 16)}<input type="search" id="nf-q" placeholder="Search notifications…" value="${esc(S.q)}"></div><label class="dv-filter"><span>Show</span><select id="nf-f"><option value="all" ${S.f === 'all' ? 'selected' : ''}>All</option><option value="unread" ${S.f === 'unread' ? 'selected' : ''}>Unread only</option></select></label><span class="grow"></span><button class="btn ghost" id="nf-all" ${unread.length ? '' : 'disabled'}>${ic('check', 15)} Mark all read</button></div>
          ${list.length ? `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr><th>Notification</th><th>Received</th><th>Status</th><th class="act-col"></th></tr></thead><tbody>${list.map((n) => { const un = !n.read.includes(u.id); return `<tr data-id="${esc(n.id)}"><td data-label="Notification"><b>${esc(n.title)}</b><small class="sub">${esc(n.text)}</small></td><td data-label="Received">${esc(RV.ago(n.at))}</td><td data-label="Status">${UI.badge(un ? 'Unread' : 'Read', un ? 'amber' : 'gray')}</td><td class="act-col" data-label=""><div class="row-acts">${n.link ? `<a class="btn ghost sm" href="${esc(n.link)}" data-open="${esc(n.id)}">Open</a>` : ''}<button class="btn ghost sm" data-tog="${esc(n.id)}">${un ? 'Mark read' : 'Mark unread'}</button></div></td></tr>`; }).join('')}</tbody></table></div>` : UI.empty('bell', 'You are all caught up', 'New alerts will appear here.')}`;
      };
      host.oninput = (e) => { if (e.target.id === 'nf-q') { S.q = e.target.value; const p = e.target.selectionStart; draw(); const i = RV.$('#nf-q', host); i.focus(); i.setSelectionRange(p, p); } };
      host.onchange = (e) => { if (e.target.id === 'nf-f') { S.f = e.target.value; draw(); } };
      host.onclick = (e) => {
        const set = (n, on) => { const i = n.read.indexOf(u.id); if (on && i < 0) n.read.push(u.id); if (!on && i >= 0) n.read.splice(i, 1); };
        if (e.target.closest('#nf-all')) { RV.myNotifs().forEach((n) => set(n, true)); RV.save(); draw(); RV.refreshChrome && RV.refreshChrome(); return; }
        const t = e.target.closest('[data-tog]'); if (t) { const n = RV.get('notifications', t.dataset.tog); set(n, !n.read.includes(u.id)); RV.save(); draw(); return; }
        const o = e.target.closest('[data-open]'); if (o) { const n = RV.get('notifications', o.dataset.open); set(n, true); RV.save(); }
      };
      draw();
    }
  };
})();
