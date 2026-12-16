/* Module 14 — User Management (role-based accounts: add / edit / invite / reset / suspend / delete / bulk upload) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;

  const ORDER = ['superadmin', 'admin', 'institute', 'mentor', 'telecaller', 'finance', 'counsellor']; /* students are managed in Student Management */
  const LABEL = { superadmin: 'Super Admin', admin: 'Platform Admin', institute: 'Institute User', mentor: 'Mentor', student: 'Student', telecaller: 'Admission / Telecaller', finance: 'Accounts / Finance', counsellor: 'Counsellor' };
  const BLURB = { superadmin: 'Unrestricted platform control', admin: 'All institutes · 1st-stage certificate approval', institute: 'Own institute · 2nd-stage approval (SPOC)', mentor: 'Assigned batches · attendance & grading', student: 'Own learning record', telecaller: 'Enquiries · call queues', finance: 'Vouchers · payouts', counsellor: 'Counselling · prospect guidance' };
  const PREFIX = { superadmin: 'SA', admin: 'AD', institute: 'IN', mentor: 'MN', telecaller: 'TC', finance: 'FN', counsellor: 'CN' };
  const STATUSES = ['Active', 'Invited', 'Suspended'];
  const INST_ROLES = ['institute']; const BATCH_ROLES = ['mentor']; const PROFILE_ROLES = ['mentor', 'institute', 'counsellor'];
  const SPECIALISTS = ['Clinical skills', 'Emergency care', 'Pharmacology', 'Diagnostics', 'Patient care', 'Counselling', 'Leadership', 'Infection control'];
  const CSV_COLS = ['role', 'institute_code', 'batch', 'full_name', 'username', 'temp_password', 'mobile', 'email', 'specialist', 'short_description', 'biography', 'status'];
  const kind = (u) => (u.super ? 'superadmin' : u.role); RV.userKind = kind;
  const myKind = () => kind(RV.me());
  const tempPw = () => RV.DEFAULT_TEMP;
  const toneOf = (s) => (s === 'Active' ? 'green' : s === 'Invited' ? 'blue' : 'red');
  const idOf = (u) => u.studentId || u.id;
  const stu = (u) => (u.studentId ? RV.get('students', u.studentId) : null);

  /* ---------- who can do what ---------- */
  const creatable = () => { const k = myKind(); if (k === 'superadmin') return ORDER.slice(); if (k === 'admin') return ORDER.filter((r) => r !== 'superadmin'); if (k === 'institute') return []; return []; };
  const canManage = (u) => creatable().includes(kind(u)) && (myKind() !== 'institute' || u.instituteId === RV.me().instituteId);
  const visibleUsers = () => {
    const me = RV.me(), k = myKind(), all = RV.db.users.filter((u) => u.role !== 'student');
    if (k === 'superadmin' || k === 'admin') return all;
    if (k === 'institute') return all.filter((u) => u.instituteId === me.instituteId && u.role === 'institute');
    return all.filter((u) => u.id === me.id);
  };

  /* ---------- helpers ---------- */
  const batchNames = (u) => { const s = stu(u); if (s) return RV.name('batches', s.batchId); const bs = RV.db.batches.filter((b) => b.mentorId === u.id); return bs.length ? bs.map((b) => b.name).join(', ') : '—'; };
  const orgOf = (u) => (u.instituteId ? RV.name('institutes', u.instituteId) : u.org || '—');
  const mobileOf = (u) => u.mobile || (stu(u) ? stu(u).mobile : '') || '';
  const photoOf = (u) => u.pic || (stu(u) && stu(u).photo) || null;
  const userAvatar = (u, size) => (photoOf(u) ? `<img class="logo-img" style="width:${size}px;height:${size}px;border-radius:50%" src="${photoOf(u)}" alt="">` : UI.avatar(u.name, size));
  const genId = (role) => { const p = PREFIX[role] || 'US'; let n = RV.db.users.filter((u) => String(u.id).startsWith(p + '-')).length + 1, id; do { id = p + '-' + String(n++).padStart(3, '0'); } while (RV.db.users.some((u) => u.id === id)); return id; };
  const validate = (v, id, role) => {
    const un = (v.username || '').trim().toLowerCase(), em = (v.email || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,}$/.test(un)) return 'Username: at least 3 letters, numbers, dot, dash or underscore.';
    if (RV.db.users.some((x) => x.id !== id && String(x.username || '').toLowerCase() === un)) return 'That username is already taken.';
    if (!/^\d{10}$/.test(String(v.mobile || '').trim())) return 'Mobile number must be 10 digits.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return 'Enter a valid email address.';
    if (RV.db.users.some((x) => x.id !== id && x.email && x.email.toLowerCase() === em)) return 'That email is already used by another user.';
    if (!id && String(v.pw || '').trim().length < 6) return 'Temporary password needs at least 6 characters.';
    if (INST_ROLES.includes(role) && !v.instituteId) return 'Select the college / institute.';
    if (role === 'student' && !v.batchId) return 'Select a batch for the student.';
    return '';
  };
  const copy = (txt) => { try { navigator.clipboard.writeText(txt); UI.toast('Copied to clipboard.'); } catch (e) { UI.toast('Copy failed — select and copy manually.', 'warn'); } };

  /* ---------- create ---------- */
  function createOne(role, v) {
    const base = { name: v.name.trim(), email: v.email.trim(), username: v.username.trim().toLowerCase(), mobile: v.mobile.trim(), status: 'Invited', createdOn: RV.today(), last: '', tempPass: v.pw.trim(), mustChange: true, pic: v.pic || null };
    let user;
    if (role === 'student') {
      const made = RV.createStudent({ name: base.name, mobile: base.mobile, email: base.email, address: '', instituteId: v.instituteId, batchId: v.batchId, gender: v.gender || 'Female', dob: v.dob || '2000-01-01', qualification: v.qualification || '10+2 Science' });
      if (base.pic) made.rec.photo = base.pic; user = RV.db.users.find((x) => x.studentId === made.rec.id); Object.assign(user, base);
    } else {
      user = Object.assign({ id: genId(role), role: role === 'superadmin' ? 'admin' : role, org: INST_ROLES.includes(role) ? '' : (v.org || '').trim() }, base);
      if (role === 'superadmin') user.super = true;
      if (role === 'institute') user.instituteId = v.instituteId;
      if (PROFILE_ROLES.includes(role)) { user.spec = (v.spec || []).join(', '); user.shortDesc = (v.sd || '').trim(); user.bio = (v.bio || '').trim(); }
      RV.db.users.push(user);
      if (role === 'mentor' && v.batchId) { const b = RV.get('batches', v.batchId); if (b) { b.mentorId = user.id; b.courseIds.forEach((cid) => { const c = RV.get('courses', cid); if (c && !c.mentorIds.includes(user.id)) c.mentorIds.push(user.id); }); } }
    }
    RV.audit('users', 'User created', `${user.id} ${user.name} (${LABEL[role]})`); RV.feed('enrollment', `New ${LABEL[role].toLowerCase()} account: ${user.name}`, { roles: ['admin'], instituteId: user.instituteId });
    return user;
  }
  function showCreds(list, title) {
    UI.modal({ title: title || 'Login credentials generated', subtitle: 'Shown once — share securely. Users must change the password at first sign-in.', size: 'md',
      body: `<div class="table-wrap"><table class="tbl"><thead><tr><th>User</th><th>Role</th><th>Username</th><th>Temporary password</th><th></th></tr></thead><tbody>${list.map((c) => `<tr><td><b>${esc(c.name)}</b><small class="sub">${esc(c.id)}</small></td><td>${esc(LABEL[c.kind])}</td><td>@${esc(c.username)}</td><td><code class="pw">${esc(c.pw)}</code></td><td><button class="ra primary" data-cp="${esc(c.username)} / ${esc(c.pw)}">${ic('copy', 14)}<span>Copy</span></button></td></tr>`).join('')}</tbody></table></div>`,
      footer: [{ label: 'Download CSV', cls: 'ghost', icon: 'download', close: false, onClick: () => { RV.download('credentials-' + RV.today() + '.csv', RV.csv([['user_id', 'name', 'role', 'username', 'temp_password']].concat(list.map((c) => [c.id, c.name, LABEL[c.kind], c.username, c.pw])))); return false; } }, { label: 'Done', cls: 'primary' }],
      onMount: (m) => m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-cp]'); if (b) copy(b.dataset.cp); }) });
  }

  /* ---------- add / edit form ---------- */
  function openForm(existing, after) {
    const isEdit = !!existing; const me = RV.me(); const meInst = myKind() === 'institute';
    const exKind = existing ? kind(existing) : null; const exS = existing ? stu(existing) : null;
    const vals = isEdit
      ? { role: exKind, instituteId: existing.instituteId || '', org: existing.org || '', batchId: exS ? exS.batchId : (RV.db.batches.find((b) => b.mentorId === existing.id) || {}).id || '', status: existing.status, name: existing.name, username: existing.username, mobile: mobileOf(existing), email: existing.email, pic: photoOf(existing), spec: (existing.spec || '').split(',').map((x) => x.trim()).filter(Boolean), sd: existing.shortDesc || '', bio: existing.bio || '' }
      : { role: creatable().includes('student') ? 'student' : creatable()[0], instituteId: meInst ? me.instituteId : '', org: '', batchId: '', name: '', username: '', pw: tempPw(), mobile: '', email: '', pic: null, spec: [], sd: '', bio: '' };
    const roleOpts = isEdit ? ORDER.map((r) => ({ v: r, l: LABEL[r] })) : creatable().map((r) => ({ v: r, l: LABEL[r] }));
    const fields = [
      { type: 'section', label: 'Role & placement' },
      { key: 'role', label: 'Role', type: 'select', required: true, noBlank: true, disabled: isEdit, options: () => roleOpts, onChange: (v, root) => vis(root) },
      { key: 'instituteId', label: 'College / institute', type: 'select', blank: 'Select institute…', disabled: meInst, options: () => RV.opt.allInstitutes() },
      { key: 'org', label: 'Department / organization', placeholder: 'e.g. Admissions desk' },
      { key: 'batchId', label: 'Batch', type: 'select', blank: 'No batch', dependsOn: ['instituteId'], options: (v) => RV.opt.allBatches(v.instituteId), hint: 'Mentor: becomes the batch mentor (replaces the current one).' }]
      .concat(isEdit ? [{ key: 'status', label: 'Status', type: 'select', noBlank: true, options: STATUSES }] : [])
      .concat([{ type: 'section', label: 'Account details' }, { key: 'name', label: 'Full name', required: true }, { key: 'username', label: 'Username', required: true, placeholder: 'letters, numbers, dot' }])
      .concat(isEdit ? [] : [{ key: 'pw', label: 'Temporary password', required: true, hint: '<a href="javascript:void(0)" class="link-btn" id="gen-pw">Use default</a> · every new user starts with <b>rivan2026</b> and must change it at first login' }])
      .concat([{ key: 'mobile', label: 'Mobile number', type: 'tel', required: true, placeholder: '10 digits' }, { key: 'email', label: 'Email address', type: 'email', required: true },
        { key: 'pic', label: 'Profile picture (optional)', type: 'file', current: vals.pic, span: 2, hint: 'PNG/JPG, max 400 KB.' },
        { type: 'section', label: 'Profile' }, { key: 'spec', label: 'Specialist', type: 'multi', span: 2, options: () => SPECIALISTS }, { key: 'sd', label: 'Short description' }, { key: 'bio', label: 'Biography', type: 'textarea', span: 2 }]);
    let spocs = []; let seq = 0;
    const curRole = (root) => { const el = RV.$('[name=role]', root); return el ? el.value : vals.role; };
    const show = (root, key, on) => { const el = RV.$(`[data-field="${key}"]`, root); if (el) el.style.display = on ? '' : 'none'; };
    const sec = (root, label, on) => { RV.$$('.form-sec', root).forEach((s) => { if (s.textContent.trim().toLowerCase() === label) s.style.display = on ? '' : 'none'; }); };
    const drawSpoc = (root) => {
      const r = curRole(root); const box = RV.$('#spoc-box', root);
      if (r !== 'institute' || isEdit) { box.innerHTML = ''; return; }
      box.innerHTML = `<h5 class="form-sec" style="margin-top:18px">Additional SPOC contacts</h5>${spocs.map((s, i) => `<div class="spoc"><div class="spoc-h"><b>SPOC ${i + 2}</b><button type="button" class="ra danger show" data-rmspoc="${s.id}">${ic('x', 14)}<span>Remove</span></button></div><div class="form-grid"><div class="field"><label>Full name <i>*</i></label><input data-sp="${s.id}" data-k="name" value="${esc(s.name || '')}"></div><div class="field"><label>Username <i>*</i></label><input data-sp="${s.id}" data-k="username" value="${esc(s.username || '')}"></div><div class="field"><label>Mobile <i>*</i></label><input data-sp="${s.id}" data-k="mobile" value="${esc(s.mobile || '')}" maxlength="10"></div><div class="field"><label>Email <i>*</i></label><input data-sp="${s.id}" data-k="email" value="${esc(s.email || '')}"></div></div></div>`).join('')}<button type="button" class="link-btn" id="add-spoc">${ic('plus', 14)} Add another SPOC contact</button>`;
      box.oninput = (e) => { const t = e.target; if (t.dataset.sp) spocs.find((s) => s.id === +t.dataset.sp)[t.dataset.k] = t.value; };
    };
    const vis = (root) => {
      const r = curRole(root); show(root, 'instituteId', INST_ROLES.includes(r)); show(root, 'org', !INST_ROLES.includes(r)); show(root, 'batchId', BATCH_ROLES.includes(r)); ['spec', 'sd', 'bio'].forEach((k) => show(root, k, PROFILE_ROLES.includes(r))); sec(root, 'profile', PROFILE_ROLES.includes(r));
      const note = RV.$('#id-note', root);
      note.innerHTML = isEdit ? `${ic('info', 14)} <span class="muted">${esc(BLURB[r])} · role cannot be changed.</span>` : `${ic('info', 14)} ${r === 'student' ? 'Student ID is generated from the ID format in Settings (' + esc(RV.db.settings.idFormat) + ').' : 'User ID <b>' + genId(r) + '</b> will be issued.'} <span class="muted">${esc(BLURB[r])}</span>`;
      drawSpoc(root);
    };
    const submit = (api) => {
      const root = api.body; const err = RV.$('[data-err]', root); const fail = (t) => { err.textContent = t; err.classList.add('on'); };
      const v = UI.readForm(root, fields); const role = isEdit ? exKind : v.role; if (meInst) v.instituteId = me.instituteId;
      if (!v.name) return fail('Full name is required.');
      const msg = validate(v, existing && existing.id, role); if (msg) return fail(msg);
      if (!isEdit && !creatable().includes(role)) return fail('You are not allowed to create this role.');
      if (isEdit && !canManage(existing)) return fail('You are not allowed to edit this user.');
      const seenU = new Set([v.username.trim().toLowerCase()]), seenE = new Set([v.email.trim().toLowerCase()]);
      for (const [i, s] of spocs.entries()) { const t = `SPOC ${i + 2}: `; const m2 = validate({ username: s.username || '', mobile: s.mobile || '', email: s.email || '', pw: 'x12345', instituteId: v.instituteId }, null, role); if (!s.name || m2) return fail(t + (m2 || 'full name is required.')); const u2 = s.username.trim().toLowerCase(), e2 = s.email.trim().toLowerCase(); if (seenU.has(u2) || seenE.has(e2)) return fail(t + 'username or email repeated in this form.'); seenU.add(u2); seenE.add(e2); }
      if (isEdit) {
        const u = existing; u.name = v.name.trim(); u.username = v.username.trim().toLowerCase(); u.email = v.email.trim(); u.mobile = v.mobile.trim(); u.pic = v.pic || null;
        if (!INST_ROLES.includes(role)) u.org = (v.org || '').trim();
        if (PROFILE_ROLES.includes(role)) { u.spec = (v.spec || []).join(', '); u.shortDesc = (v.sd || '').trim(); u.bio = (v.bio || '').trim(); }
        if (role === 'institute') u.instituteId = v.instituteId;
        if (v.status && v.status !== u.status) { if (u.id === me.id && v.status === 'Suspended') return fail('You cannot suspend your own account.'); u.status = v.status; if (exS) exS.status = v.status === 'Suspended' ? 'Suspended' : 'Active'; }
        if (exS) { exS.name = u.name; exS.email = u.email; exS.mobile = u.mobile; exS.photo = u.pic; if (v.batchId) exS.batchId = v.batchId; if (v.instituteId && v.instituteId !== exS.instituteId) { exS.instituteId = v.instituteId; u.instituteId = v.instituteId; } }
        if (role === 'mentor' && v.batchId) { const b = RV.get('batches', v.batchId); if (b && b.mentorId !== u.id) { b.mentorId = u.id; b.courseIds.forEach((cid) => { const c = RV.get('courses', cid); if (c && !c.mentorIds.includes(u.id)) c.mentorIds.push(u.id); }); } }
        RV.audit('users', 'User updated', `${u.id} ${u.name}`); RV.save(); api.close(); UI.toast('User updated.'); after(); return;
      }
      const creds = []; const u1 = createOne(role, v); creds.push({ id: u1.id, name: u1.name, kind: role, username: u1.username, pw: u1.tempPass });
      spocs.forEach((s) => { const u2 = createOne('institute', { name: s.name, username: s.username, mobile: s.mobile, email: s.email, pw: tempPw(), instituteId: v.instituteId, spec: v.spec, sd: v.sd, bio: v.bio }); creds.push({ id: u2.id, name: u2.name, kind: 'institute', username: u2.username, pw: u2.tempPass }); });
      RV.save(); api.close(); UI.toast(`${creds.length} user${creds.length > 1 ? 's' : ''} created.`); after(); setTimeout(() => showCreds(creds), 250);
    };
    UI.modal({ title: isEdit ? 'Edit user' : 'Add user', subtitle: isEdit ? `${esc(existing.id)} · ${esc(existing.name)}` : 'Create an account with a role and access', size: 'lg', persistent: true,
      body: `<div class="id-note" id="id-note"></div>${UI.formHtml(fields, vals)}<div id="spoc-box"></div>`,
      footer: [{ label: 'Cancel', cls: 'ghost' }, { label: isEdit ? 'Save changes' : 'Create user', cls: 'primary', icon: 'check', close: false, onClick: (api) => { submit(api); return false; } }],
      onMount: (api) => {
        UI.wireForm(api.body, fields, vals); vis(api.body);
        const g = RV.$('#gen-pw', api.body); if (g) g.onclick = () => { RV.$('[name=pw]', api.body).value = tempPw(); };
        api.body.addEventListener('click', (e) => { if (e.target.closest('#add-spoc')) { spocs.push({ id: ++seq }); drawSpoc(api.body); } const rm = e.target.closest('[data-rmspoc]'); if (rm) { spocs = spocs.filter((s) => s.id !== +rm.dataset.rmspoc); drawSpoc(api.body); } });
      } });
  }

  /* ---------- account actions ---------- */
  const self = (u, verb) => (u.id === RV.me().id ? (UI.toast(`You cannot ${verb} your own account.`, 'err'), true) : false);
  async function toggle(u, after) {
    if (self(u, 'suspend')) return; const next = u.status === 'Suspended' ? 'Active' : 'Suspended';
    if (next === 'Suspended' && !(await UI.confirm({ title: 'Suspend user?', text: `<b>${esc(u.name)}</b> will no longer be able to sign in or use chat until reinstated. Records are kept.`, confirm: 'Yes, suspend' }))) return;
    u.status = next; const s = stu(u); if (s) s.status = next === 'Suspended' ? 'Suspended' : 'Active'; RV.audit('users', next === 'Suspended' ? 'User suspended' : 'User reinstated', u.id); RV.save(); UI.toast(next === 'Active' ? 'User reinstated.' : 'User suspended.', next === 'Active' ? 'ok' : 'warn'); after();
  }
  async function reset(u, after) {
    if (self(u, 'reset the password of')) return;
    if (!(await UI.confirm({ title: 'Reset password?', text: `<b>${esc(u.name)}</b> must sign in with a new temporary password and then set their own.`, confirm: 'Yes, reset' }))) return;
    u.tempPass = tempPw(); u.mustChange = true; RV.audit('users', 'Password reset', u.id); RV.save(); after();
    UI.modal({ title: 'Temporary password issued', subtitle: 'Shown once.', size: 'sm', body: UI.kv([['User', esc(u.name)], ['Username', '@' + esc(u.username)], ['Temporary password', `<code class="pw">${esc(u.tempPass)}</code>`]]), footer: [{ label: 'Copy', cls: 'ghost', icon: 'copy', close: false, onClick: () => { copy(u.username + ' / ' + u.tempPass); return false; } }, { label: 'Done', cls: 'primary' }] });
  }
  function invite(u) {
    const url = location.href.replace(/[^/]*$/, '') + 'index.html'; const msg = `Hello ${u.name}, your Rivan EduSphere account is ready.\nSign in: ${url}\nUsername: ${u.username}\nTemporary password: ${u.tempPass || '(ask your admin)'}\nYou will be asked to set a new password.`;
    const m = mobileOf(u);
    UI.modal({ title: 'Resend invite', subtitle: `${esc(u.name)} · ${esc(m || 'no mobile')}`, size: 'md', body: `<pre class="invite">${esc(msg)}</pre>`, footer: [{ label: 'Copy message', cls: 'ghost', icon: 'copy', close: false, onClick: () => { copy(msg); return false; } }, { label: 'Open WhatsApp', cls: 'success', icon: 'send', close: false, onClick: () => { if (!/^\d{10}$/.test(m)) { UI.toast('No valid mobile number on this account.', 'err'); return false; } window.open('https://wa.me/91' + m + '?text=' + encodeURIComponent(msg), '_blank', 'noopener'); RV.audit('users', 'Invite sent', u.id); RV.save(); return false; } }, { label: 'Close', cls: 'primary' }] });
  }
  function blocker(u) {
    if (u.super && !RV.me().super) return 'Only a Super Admin can delete a Super Admin.'; if (u.super && RV.db.users.filter((x) => x.super).length < 2) return 'The last Super Admin cannot be deleted.';
    const s = stu(u); if (s && (RV.db.enrollments.some((e) => e.studentId === s.id) || RV.db.certificates.some((c) => c.studentId === s.id))) return 'This student has academic history. Suspend instead — records are preserved.';
    if (u.role === 'mentor' && RV.db.batches.some((b) => b.mentorId === u.id)) return 'This mentor leads a batch. Assign another mentor first.';
    if (u.role === 'institute' && RV.db.users.filter((x) => x.role === 'institute' && x.instituteId === u.instituteId).length < 2 && RV.db.certificates.some((c) => c.instituteId === u.instituteId && /Pending/.test(c.status))) return 'This is the only SPOC and certificate approvals are pending for the institute.';
    return '';
  }
  async function remove(u, after) {
    if (self(u, 'delete')) return; const b = blocker(u); if (b) return UI.toast(b, 'err');
    if (!(await UI.confirm({ title: 'Delete user?', tone: 'danger', confirm: 'Delete', text: `Remove <b>${esc(u.name)}</b> (${esc(u.id)}). This cannot be undone.` }))) return;
    const s = stu(u); if (s) RV.db.students.splice(RV.db.students.indexOf(s), 1); RV.db.users.splice(RV.db.users.indexOf(u), 1); RV.audit('users', 'User deleted', `${u.id} ${u.name}`); RV.save(); UI.toast('User deleted.', 'warn'); after();
  }

  /* ---------- profile ---------- */
  const accessList = (u) => RV.MODULES.map((m) => ({ m, acts: kind(u) === 'superadmin' ? RV.ACTIONS : ((RV.db.perms[m.key] || {})[u.role] || []) })).filter((x) => x.acts.length);
  function profile(u, after) {
    const k = kind(u); const s = stu(u); const acts = RV.db.audit.filter((a) => a.userId === u.id || (a.text || '').includes(u.id)).slice(0, 12);
    const enr = s ? RV.db.enrollments.filter((e) => e.studentId === s.id) : []; const att = s ? RV.attStats(s.id).pct : null; const ok = RV.can('users', 'edit') && canManage(u);
    UI.modal({ title: 'User profile', subtitle: `${esc(LABEL[k])} account`, size: 'lg',
      body: `<div class="profile-top">${userAvatar(u, 84)}<div class="pt-main"><h2>${esc(u.name)}</h2><div class="row"><span class="pill brass">${esc(idOf(u))}</span>${UI.badge(u.status, toneOf(u.status))}${UI.badge(LABEL[k], 'violet')}<span class="muted">${esc(orgOf(u))}</span></div></div><div class="access-box"><div>${ic('clock', 15)} Last sign-in <b>${u.last ? RV.ago(u.last) : 'Never'}</b></div><div>${ic('lock', 15)} Password <b class="${u.mustChange ? 'bad' : 'ok'}">${u.mustChange ? 'Temporary' : 'Set by user'}</b></div></div></div><div id="pf-tabs" style="margin-top:14px"></div>`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(ok ? [{ label: 'Reset password', cls: 'ghost', icon: 'lock', close: false, onClick: () => { reset(u, after); return false; } }, { label: 'Edit user', cls: 'primary', icon: 'edit', onClick: () => setTimeout(() => openForm(u, after), 200) }] : []),
      onMount: (api) => UI.tabs(RV.$('#pf-tabs', api.body), [
        { id: 'o', label: 'Overview', icon: 'user', render: (p) => { p.innerHTML = UI.kv([['User ID', esc(idOf(u))], ['Username', '@' + esc(u.username)], ['Role', esc(LABEL[k])], ['Institute / organization', esc(orgOf(u))], ['Batch', esc(batchNames(u))], ['Status', UI.badge(u.status, toneOf(u.status))], ['Mobile', esc(mobileOf(u) || '—')], ['Email', esc(u.email || '—')], ['Created', RV.fmtDate(u.createdOn)], ['Last sign-in', u.last ? RV.fmtDT(u.last) : 'Never signed in']]) + (s ? `<div class="sec-t">Learning</div>${UI.kv([['Enrollments', enr.length + ' (' + enr.filter((e) => e.state === 'Completed').length + ' completed)'], ['Attendance', att == null ? '—' : att + '%']])}` : '') + (PROFILE_ROLES.includes(u.role) ? `<div class="sec-t">Profile</div>${UI.kv([['Specialist', esc(u.spec || '—')], ['Short description', esc(u.shortDesc || '—')]])}<p style="margin-top:10px">${esc(u.bio || '')}</p>` : ''); } },
        { id: 'a', label: 'Access', icon: 'shield', render: (p) => { const L = accessList(u); p.innerHTML = '<p class="muted mb">What this role can do in each module (from the Permission matrix).</p>' + (L.length ? L.map((x) => `<div class="acc-row"><b>${ic(x.m.icon, 15)} ${esc(x.m.title)}</b><span>${x.acts.map((a) => `<i class="pill">${esc(a)}</i>`).join(' ')}</span></div>`).join('') : UI.empty('lock', 'No module access')); } },
        { id: 'l', label: 'Activity', icon: 'clock', render: (p) => { p.innerHTML = acts.length ? `<ul class="timeline">${acts.map((a) => `<li><b>${esc(a.action)}</b><span>${esc(a.text)}</span><small>${esc(a.user)} · ${RV.fmtDT(a.at)}</small></li>`).join('')}</ul>` : UI.empty('clock', 'No recorded activity', 'Actions on this account will appear here.'); } }], { key: 'ufp' }) });
  }

  /* ---------- bulk upload ---------- */
  function sampleRows() {
    const i = RV.db.institutes[0], b = RV.db.batches.find((x) => x.instituteId === i.id);
    return [CSV_COLS, ['institute', i.code, '', 'Sample SPOC', 'sample.spoc', '', '9876543210', 'sample.spoc@mail.com', '', 'Institute contact', '', 'Invited'], ['mentor', '', b.name, 'Sample Mentor', 'sample.mentor', 'Rivan-abc123', '9876543211', 'sample.mentor@mail.com', 'Clinical skills; Emergency care', 'BLS trainer', 'Ten years of clinical teaching.', 'Invited'], ['counsellor', '', '', 'Sample Counsellor', 'sample.counsellor', '', '9876543212', 'sample.counsellor@mail.com', '', '', '', 'Invited'], ['# role is one of: ' + ORDER.join(' | ') + ' · institute_code is needed for the institute role · temp_password is optional (auto-generated)']];
  }
  function bulk(after) {
    let rows = [];
    UI.modal({ title: 'Bulk upload users', subtitle: 'Create many accounts from one CSV file', size: 'lg', persistent: true,
      body: `<p class="muted mb">Columns: <code>${CSV_COLS.join(', ')}</code>. Roles you may create: <b>${creatable().map((r) => LABEL[r]).join(', ')}</b>. Institute users need a valid <b>institute_code</b>; a mentor may name a <b>batch</b>. Students are added from Student Management.</p><div class="row" style="margin-bottom:12px"><button class="btn ghost sm" id="bu-s">${ic('download', 14)} Download sample CSV</button><input type="file" id="bu-f" accept=".csv,text/csv"></div><div class="field"><label>…or paste CSV rows</label><textarea id="bu-t" rows="4" placeholder="${CSV_COLS.join(',')}"></textarea></div><button class="btn ghost sm" id="bu-v" style="margin-top:10px">${ic('search', 14)} Validate</button><div id="bu-p" style="margin-top:14px"></div>`,
      footer: [{ label: 'Close', cls: 'ghost' }, { label: 'Import valid rows', cls: 'primary', icon: 'check', close: false, onClick: (api) => {
        const good = rows.filter((r) => !r.errs.length); if (!good.length) { UI.toast('Validate first — no valid rows to import.', 'err'); return false; }
        const creds = good.map((r) => { const u = createOne(r.role, Object.assign({}, r.v)); if (r.status === 'Suspended') { u.status = 'Suspended'; const s = stu(u); if (s) s.status = 'Suspended'; } return { id: u.id, name: u.name, kind: r.role, username: u.username, pw: u.tempPass }; });
        RV.audit('users', 'Bulk upload', `${creds.length} users created`); RV.save(); api.close(); UI.toast(`${creds.length} user(s) imported · ${rows.length - creds.length} skipped.`); after(); setTimeout(() => showCreds(creds, 'Bulk upload — credentials'), 250); return false; } }],
      onMount: (api) => {
        const validateRows = () => {
          const data = RV.parseCSV(RV.$('#bu-t', api.el).value).filter((r) => !(r[0] || '').trim().startsWith('#')); const prev = RV.$('#bu-p', api.el);
          if (data.length < 2) { rows = []; prev.innerHTML = '<p class="muted">No data rows found. Include the header row.</p>'; return; }
          const h = data[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, '_')); const ix = (k) => h.indexOf(k);
          if (ix('role') < 0 || ix('full_name') < 0) { rows = []; prev.innerHTML = '<div class="form-error on">Missing required columns: role, full_name.</div>'; return; }
          const allowed = creatable(); const seenU = new Set(RV.db.users.map((u) => String(u.username || '').toLowerCase())), seenE = new Set(RV.db.users.map((u) => String(u.email || '').toLowerCase()));
          rows = data.slice(1).map((r, n) => {
            const g = (k) => (ix(k) >= 0 ? (r[ix(k)] || '').trim() : ''); const errs = [];
            const role = ORDER.find((x) => x === g('role').toLowerCase() || LABEL[x].toLowerCase() === g('role').toLowerCase()) || ''; if (!role) errs.push('unknown role'); else if (!allowed.includes(role)) errs.push('you cannot create ' + LABEL[role]);
            let inst = g('institute_code') ? RV.db.institutes.find((i) => i.code.toLowerCase() === g('institute_code').toLowerCase() || i.name.toLowerCase() === g('institute_code').toLowerCase()) : null; if (myKind() === 'institute') inst = RV.get('institutes', RV.me().instituteId);
            if (INST_ROLES.includes(role) && !inst) errs.push('institute not found');
            const batch = g('batch') ? RV.db.batches.find((b) => b.name.toLowerCase() === g('batch').toLowerCase() && (!inst || b.instituteId === inst.id)) : null; if (role === 'student' && !batch) errs.push('batch not found');
            const un = g('username').toLowerCase(), em = g('email').toLowerCase(); const pw = g('temp_password') || tempPw();
            const v = { name: g('full_name'), username: un, mobile: g('mobile'), email: g('email'), pw, instituteId: inst ? inst.id : '', batchId: batch ? batch.id : '', spec: g('specialist').split(/[;,]/).map((x) => x.trim()).filter(Boolean), sd: g('short_description'), bio: g('biography'), org: '' };
            if (!v.name) errs.push('full_name required'); const msg = role ? validate(v, null, role) : ''; if (msg && !errs.length) errs.push(msg.replace(/\.$/, ''));
            if (!errs.length && (seenU.has(un) || seenE.has(em))) errs.push('username or email repeated'); if (!errs.length) { seenU.add(un); seenE.add(em); }
            return { line: n + 2, role, v, status: g('status') || 'Invited', errs };
          });
          const ok = rows.filter((r) => !r.errs.length);
          prev.innerHTML = `<div class="dv-banner">${ic('info', 16)} <b>${ok.length}</b> row(s) ready to import${rows.length - ok.length ? ` · <b>${rows.length - ok.length}</b> with problems (skipped)` : ''}</div><div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Name</th><th>Role</th><th>Username</th><th>Result</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.line}</td><td>${esc(r.v.name)}</td><td>${esc(LABEL[r.role] || '—')}</td><td>@${esc(r.v.username)}</td><td>${r.errs.length ? UI.badge(r.errs.join(', '), 'red') : UI.badge('Valid', 'green')}</td></tr>`).join('')}</tbody></table></div>`;
        };
        RV.$('#bu-v', api.el).onclick = validateRows; RV.$('#bu-s', api.el).onclick = () => RV.download('users-sample.csv', RV.csv(sampleRows()));
        RV.$('#bu-f', api.el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { RV.$('#bu-t', api.el).value = rd.result; validateRows(); }; rd.readAsText(f); };
      } });
  }

  /* ---------- page ---------- */
  RV.modules.users = {
    render(host) {
      host.classList.add('users-page');
      host.innerHTML = UI.head({ num: 14, group: 'Platform', title: 'User Management', sub: 'Create and manage role-based accounts — Super Admin, Admin, Institute, Mentor, Student, Telecaller, Finance and Counsellor.', actions: UI.scopeNote() }) +
        UI.flow(['Add user (role & placement)', 'Temporary password issued', 'Invite sent (Invited)', 'First sign-in → Active', 'Suspend / reinstate / reset'], -1, 'Account lifecycle') + '<div id="ribbon" class="role-ribbon"></div><div id="dv"></div>';
      let dv;
      const ribbon = () => {
        const list = visibleUsers(); const cur = (dv && dv.state.f.role) || '';
        RV.$('#ribbon', host).innerHTML = `<button class="rchip ${cur ? '' : 'on'}" data-r=""><b>${list.length}</b><span>All users</span></button>` + ORDER.filter((r) => list.some((u) => kind(u) === r) || creatable().includes(r)).map((r) => `<button class="rchip ${cur === r ? 'on' : ''}" data-r="${r}"><b>${list.filter((u) => kind(u) === r).length}</b><span>${esc(LABEL[r])}</span></button>`).join('');
      };
      const refresh = () => { dv.refresh(); ribbon(); };
      const can = (act, u) => RV.can('users', act) && canManage(u);
      const canAdd = () => RV.can('users', 'create') && creatable().length > 0;
      dv = UI.dataView(RV.$('#dv', host), { mod: 'users', noun: 'user', exportName: 'users', searchPlaceholder: 'Search name, ID, username, email or mobile…', sort: 'name', deletable: false,
        rows: visibleUsers, getId: (u) => u.id, search: (u) => [u.name, u.id, idOf(u), u.username, u.email, mobileOf(u), LABEL[kind(u)]].join(' '),
        filters: [{ key: 'role', label: 'Role', all: 'All roles', options: () => ORDER.filter((r) => visibleUsers().some((u) => kind(u) === r)).map((r) => ({ v: r, l: LABEL[r] })), match: (u, v) => kind(u) === v }, { key: 'status', label: 'Status', all: 'Any status', options: () => STATUSES, match: (u, v) => u.status === v }, { key: 'inst', label: 'Institute', all: 'All institutes', options: RV.opt.allInstitutes, match: (u, v) => u.instituteId === v }],
        columns: [{ key: 'name', label: 'User', sort: (u) => u.name, render: (u) => `<div class="person">${userAvatar(u, 36)}<div><b>${esc(u.name)}</b><small>${esc(idOf(u))} · @${esc(u.username)}</small></div></div>`, text: (u) => u.name },
          { key: 'role', label: 'Role', sort: (u) => kind(u), render: (u) => UI.badge(LABEL[kind(u)], 'violet'), text: (u) => LABEL[kind(u)] },
          { key: 'org', label: 'Organization / institute', render: (u) => esc(orgOf(u)), text: (u) => orgOf(u) }, { key: 'batch', label: 'Batch', render: (u) => esc(batchNames(u)), text: (u) => batchNames(u) },
          { key: 'mobile', label: 'Contact', render: (u) => `${esc(mobileOf(u) || '—')}<small class="sub">${esc(u.email || '')}</small>`, text: (u) => mobileOf(u) + ' / ' + u.email },
          { key: 'status', label: 'Status', sort: (u) => u.status, render: (u) => UI.badge(u.status, toneOf(u.status)), text: (u) => u.status },
          { key: 'last', label: 'Last sign-in', sort: (u) => u.last || '', render: (u) => (u.last ? RV.ago(u.last) : '<span class="muted">Never signed in</span>'), text: (u) => u.last || 'Never' }],
        onOpen: (u) => profile(u, refresh),
        toolbar: [{ label: 'Bulk upload', icon: 'upload', perm: canAdd, run: () => bulk(refresh) }, { label: 'Add user', icon: 'plus', cls: 'primary', perm: canAdd, run: () => openForm(null, refresh) }],
        actions: [{ id: 'editu', label: 'Edit user', icon: 'edit', perm: (u) => can('edit', u), run: (u) => openForm(u, refresh) },
          { id: 'inv', label: 'Resend invite', icon: 'send', tone: 'primary', perm: (u) => can('edit', u), when: (u) => u.status === 'Invited', run: (u) => invite(u) },
          { id: 'pw', label: 'Reset password', icon: 'lock', perm: (u) => can('edit', u), when: (u) => u.id !== RV.me().id, run: (u) => reset(u, refresh) },
          { id: 'sus', label: 'Suspend', icon: 'ban', perm: (u) => can('edit', u), when: (u) => u.status !== 'Suspended' && u.id !== RV.me().id, run: (u) => toggle(u, refresh) },
          { id: 'rein', label: 'Reinstate', icon: 'check', tone: 'success', perm: (u) => can('edit', u), when: (u) => u.status === 'Suspended', run: (u) => toggle(u, refresh) },
          { id: 'del', label: 'Delete user', icon: 'trash', tone: 'danger', perm: (u) => can('delete', u), when: (u) => u.id !== RV.me().id, run: (u) => remove(u, refresh) }] });
      ribbon();
      RV.$('#ribbon', host).addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; dv.state.f.role = b.dataset.r; dv.state.page = 1; const sel = RV.$('[data-f="role"]', host); if (sel) sel.value = b.dataset.r; refresh(); });
      host.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.f === 'role') ribbon(); });
    }
  };
})();
