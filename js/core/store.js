/* Rivan EduSphere POC — data store, RBAC, scoping and business rules */
(function () {
  'use strict';
  const RV = window.RV;
  const KEY = 'rivan_edusphere_poc_v4';

  RV.ROLES = {
    admin: { label: 'Platform Admin', short: 'Admin', blurb: 'Full visibility · first-stage approval · issues certificates' },
    institute: { label: 'Institute User', short: 'Institute', blurb: 'Own institute only · second-stage approval · logo upload' },
    mentor: { label: 'Mentor', short: 'Mentor', blurb: 'Assigned batches · attendance · grading · proctoring review' },
    student: { label: 'Student', short: 'Student', blurb: 'Own record · tasks & exams · chat · certificate download' },
    telecaller: { label: 'Admission / Telecaller', short: 'Telecaller', blurb: 'Enquiries · call queues · counselling appointments' },
    counsellor: { label: 'Counsellor', short: 'Counsellor', blurb: 'Counselling appointments · enquiry follow-up · prospect guidance' },
    finance: { label: 'Accounts / Finance', short: 'Finance', blurb: 'Payable vouchers · approvals · settlements & reversals' }
  };
  RV.MODULES = [
    { key: 'dashboard', num: 1, title: 'Dashboard', icon: 'home', group: 'Academic Core' },
    { key: 'students', num: 2, title: 'Student Management', icon: 'users', group: 'Academic Core' },
    { key: 'institutes', num: 3, title: 'Institute Management', treeLabel: 'Institutes', icon: 'building', group: 'Academic Core' },
    { key: 'batches', num: 15, title: 'Batches', icon: 'calendar', group: 'Academic Core', parent: 'institutes' },
    { key: 'courses', num: 4, title: 'Course & Learning', treeLabel: 'Courses', icon: 'book', group: 'Academic Core' },
    { key: 'coursefees', num: 22, title: 'Course Fees', icon: 'wallet', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor', 'institute', 'telecaller', 'counsellor'] },
    { key: 'modules', num: 21, title: 'Modules & Lessons', icon: 'layers', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor'] },
    { key: 'assignments', num: 16, title: 'Assignments', icon: 'file', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor'] },
    { key: 'assessments', num: 17, title: 'Assessments', icon: 'shield', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor'] },
    { key: 'quiz', num: 18, title: 'Quiz', icon: 'hash', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor'] },
    { key: 'qbank', num: 19, title: 'Question Bank', icon: 'layers', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor'] },
    { key: 'submissions', num: 20, title: 'Submissions', icon: 'flag', group: 'Academic Core', parent: 'courses', alias: 'courses', roles: ['admin', 'mentor', 'institute'] },
    { key: 'enrollment', num: 5, title: 'Course Enrollment', icon: 'clipboard', group: 'Academic Core', hidden: true },
    { key: 'attendance', num: 6, title: 'Attendance', icon: 'checksq', group: 'Academic Core' },
    { key: 'certificates', num: 7, title: 'Certificates', icon: 'award', group: 'Certification' },
    { key: 'accounts', num: 8, title: 'Accounts', icon: 'wallet', group: 'Business Operations' },
    { key: 'enquiries', num: 9, title: 'Admission Enquiries', icon: 'userplus', group: 'Business Operations' },
    { key: 'appointments', num: 10, title: 'Appointments', icon: 'calendar', group: 'Business Operations' },
    { key: 'telecaller', num: 11, title: 'Telecaller', icon: 'phone', group: 'Business Operations' },
    { key: 'chat', num: 12, title: 'Community Chat', icon: 'chat', group: 'Engagement' },
    { key: 'users', num: 14, title: 'User Management', icon: 'users', group: 'Platform' },
    { key: 'admin', num: 13, title: 'Administration', icon: 'sliders', group: 'Platform' }
  ];
  RV.roleLabel = (u) => (u && u.super ? 'Super Admin' : RV.ROLES[u.role].label);
  RV.roleShort = (u) => (u && u.super ? 'Super Admin' : RV.ROLES[u.role].short);
  RV.SUPER_USER = { id: 'U000', name: 'Rajan Mehta', email: 'superadmin@rivan.edu', role: 'admin', super: true, status: 'Active', createdOn: '2026-01-01' };
  RV.ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'return', 'issue', 'payout', 'voucher', 'export', 'settings'];

  RV.defaultPerms = () => ({
    dashboard: { admin: ['view', 'export'], institute: ['view'], mentor: ['view'], student: ['view'], telecaller: ['view'], finance: ['view'] },
    students: { admin: ['view', 'create', 'edit', 'delete', 'export'], institute: ['view', 'create', 'edit', 'export'], mentor: ['view'], student: ['view'], telecaller: ['view', 'create', 'edit'], finance: [] },
    institutes: { admin: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'settings'], institute: ['view', 'edit'], mentor: [], student: [], telecaller: ['view'], finance: ['view'] },
    courses: { admin: ['view', 'create', 'edit', 'delete', 'approve', 'return', 'export'], institute: ['view'], mentor: ['view', 'create', 'edit', 'approve', 'return'], student: ['view'], telecaller: ['view'], finance: [] },
    enrollment: { admin: ['view', 'create', 'edit', 'delete', 'export'], institute: ['view', 'create', 'export'], mentor: ['view', 'edit'], student: ['view'], telecaller: ['view', 'create'], finance: [] },
    attendance: { admin: ['view', 'edit', 'approve', 'export'], institute: ['view', 'export'], mentor: ['view', 'create', 'edit', 'approve', 'return', 'export'], student: ['view', 'create'], telecaller: [], finance: [] },
    certificates: { admin: ['view', 'approve', 'return', 'issue', 'delete', 'export'], institute: ['view', 'approve', 'return', 'export'], mentor: ['view'], student: ['view'], telecaller: [], finance: ['view'] },
    accounts: { admin: ['view', 'approve', 'export', 'payout'], institute: ['view', 'export', 'create'], mentor: [], student: [], telecaller: [], finance: ['view', 'create', 'edit', 'approve', 'payout', 'voucher', 'export'] },
    enquiries: { admin: ['view', 'create', 'edit', 'delete', 'export'], institute: [], mentor: [], student: [], telecaller: ['view', 'create', 'edit', 'delete', 'export'], finance: [] },
    appointments: { admin: ['view', 'create', 'edit', 'delete'], institute: [], mentor: [], student: [], telecaller: ['view', 'create', 'edit', 'delete'], finance: [] },
    telecaller: { admin: ['view', 'export'], institute: [], mentor: [], student: [], telecaller: ['view', 'create', 'edit', 'export'], finance: [] },
    chat: { admin: ['view', 'create', 'edit', 'delete', 'approve'], institute: ['view', 'create'], mentor: ['view', 'create'], student: ['view', 'create'], telecaller: ['view'], finance: ['view'] },
    admin: { admin: ['view', 'create', 'edit', 'delete', 'approve', 'return', 'issue', 'payout', 'voucher', 'export', 'settings'], institute: [], mentor: [], student: [], telecaller: [], finance: [] }
  });

  RV.defaultSettings = () => ({
    academicYear: '2026-27', ayStartMonth: 4, idFormat: 'RVN-{YYYY}-{####}', certFormat: '{CODE}-{YYYY}-{######}',
    payoutMode: 'voucher', minAttendance: 75, minScore: 60, completionThreshold: 100, defaultRate: 500, taxPct: 10, dueDays: 15,
    proctorDefault: 'Standard', maxViolations: 3, videoRetentionDays: 90, allowSamePerson: false,
    allowStudentDM: true, blockedWords: ['spam', 'scam', 'idiot', 'stupid'], allowedFileTypes: ['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xlsx'], maxFileMB: 5, lateWindowDays: 3, latePenaltyPct: 10
  });

  RV.EVENTS = [
    { k: 'cert_eligible', label: 'Certificate eligibility confirmed', to: 'Admin' },
    { k: 'admin_approved', label: 'Admin approved — institute action pending', to: 'Institute' },
    { k: 'cert_approved', label: 'Both approvals complete — ready to issue', to: 'Admin' },
    { k: 'cert_returned', label: 'Certificate returned for correction', to: 'Admin · Institute' },
    { k: 'cert_issued', label: 'Certificate issued', to: 'Student · Institute' },
    { k: 'payable_created', label: 'Institute payable created', to: 'Accounts' },
    { k: 'payout_done', label: 'Payout recorded', to: 'Institute · Accounts' },
    { k: 'logo_pending', label: 'Institute logo awaiting approval', to: 'Admin' },
    { k: 'logo_decided', label: 'Logo approved / rejected', to: 'Institute' },
    { k: 'task_due', label: 'Task or assessment due soon', to: 'Student' },
    { k: 'exam_flag', label: 'Exam integrity flag raised', to: 'Mentor' },
    { k: 'correction_request', label: 'Attendance correction requested', to: 'Mentor' },
    { k: 'enquiry_new', label: 'New admission enquiry', to: 'Telecaller' },
    { k: 'chat_mention', label: 'Mentioned in community chat', to: 'Mentioned user' }
  ];

  /* ---------- persistence ---------- */
  RV.load = () => {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || !d.users) { d = RV.seed(); localStorage.setItem(KEY, JSON.stringify(d)); }
    d.users.forEach((u) => { if (!u.pw && !u.tempPass) u.pw = String(RV.hash('Rivan@123')); });
    d.users.forEach((u) => { if (!u.username) { let b = String(u.email || u.id).split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, ''); if (b.length < 3) b = (b + u.id.toLowerCase()).replace(/[^a-z0-9._-]/g, ''); let n = b, i = 1; while (d.users.some((x) => x !== u && x.username === n)) n = b + (++i); u.username = n; } });
    const dp = RV.defaultPerms(); Object.keys(dp).forEach((m) => { d.perms[m] = d.perms[m] || dp[m]; Object.keys(RV.ROLES).forEach((r) => { if (!d.perms[m][r]) d.perms[m][r] = dp[m][r] || []; }); });
    if (!d.users.some((u) => u.super)) { d.users.unshift(Object.assign({}, RV.SUPER_USER)); localStorage.setItem(KEY, JSON.stringify(d)); }
    /* repair duplicate ids from older builds (a later record reusing an id made details/edit open the first record) */
    let fixed = false;
    [['courses', 'C', 2], ['institutes', 'I', 2]].forEach(([k, p, pad]) => {
      const arr = d[k] || []; const seen = new Set(); let max = arr.reduce((m, r) => Math.max(m, parseInt(String(r.id).replace(/\D/g, ''), 10) || 0), 0);
      arr.forEach((r) => { if (seen.has(r.id)) { r.id = p + String(++max).padStart(pad, '0'); fixed = true; } seen.add(r.id); });
    });
    (d.courses || []).forEach((c) => { if (!c.level) { c.level = 'Beginner'; fixed = true; } });
    if (!d.apptCounsellingOnly) { d.appointments = (d.appointments || []).filter((x) => x.type === 'Counselling'); ['institute', 'mentor', 'student'].forEach((r) => { if (d.perms && d.perms.appointments) d.perms.appointments[r] = []; }); d.apptCounsellingOnly = true; fixed = true; }
    if (!d.payoutPerms1) { const ap = d.perms && d.perms.accounts; if (ap) { if (ap.admin && !ap.admin.includes('payout')) ap.admin.push('payout'); if (ap.institute && !ap.institute.includes('create')) ap.institute.push('create'); } d.payoutPerms1 = true; }
    /* admin can also approve payable vouchers (was finance only), so the voucher flow works without a finance login */
    if (!d.payoutPerms2) { const ap = d.perms && d.perms.accounts; if (ap && ap.admin && !ap.admin.includes('approve')) ap.admin.push('approve'); d.payoutPerms2 = true; fixed = true; }
    if (!d.crmSeed2) { const f = RV.seed(); d.enquiries = f.enquiries; d.appointments = f.appointments; d.calls = f.calls; d.followups = f.followups; d.crmSeed2 = true; fixed = true; }
    if (fixed) localStorage.setItem(KEY, JSON.stringify(d));
    RV.db = d;
    return d;
  };
  /* Save to localStorage. When the browser quota is full (large uploaded files), drop the stored preview content of the oldest
     uploads until it fits, and tell the user — a silent failure would make changes (e.g. a published result) vanish on reload. */
  RV.save = () => {
    const put = () => localStorage.setItem(KEY, JSON.stringify(RV.db));
    try { put(); return true; } catch (e) { /* quota — try to free space below */ }
    const files = []; (RV.db.submissions || []).forEach((s) => ((s.answers || {}).files || []).forEach((f) => { if (f.dataUrl) files.push(f); }));
    while (files.length) { delete files.shift().dataUrl; try { put(); if (RV.ui) RV.ui.toast('Browser storage was full — older uploaded files lost their preview to make room.', 'warn'); return true; } catch (e) { /* keep freeing */ } }
    if (RV.ui) RV.ui.toast('Could not save: browser storage is full. Changes will be lost on reload.', 'err');
    return false;
  };
  RV.reset = () => { localStorage.removeItem(KEY); RV.load(); };
  RV.uid = (prefix, pad) => RV.nextId(RV.db, prefix, pad);
  RV.STORAGE_KEY = KEY;

  /* ---------- session & RBAC ---------- */
  RV.isFront = (r) => r === 'telecaller' || r === 'counsellor';
  /* demo accounts without a stored password share one demo password */
  RV.DEMO_PW = 'Rivan@123';
  RV.DEFAULT_TEMP = 'rivan2026'; /* temporary password given to every newly created user */
  RV.authenticate = (identity, pw) => {
    const q = String(identity || '').trim().toLowerCase(); if (!q || !pw) return { ok: false, error: 'Enter your username and password.' };
    const u = RV.db.users.find((x) => String(x.username || '').toLowerCase() === q || String(x.email || '').toLowerCase() === q);
    const good = u && ((u.pw && (pw === u.pw || String(RV.hash(pw)) === String(u.pw))) || (u.tempPass && pw === u.tempPass));
    if (!good) return { ok: false, error: 'Invalid username or password.' };
    const b = RV.loginBlock(u); if (b) return { ok: false, error: b };
    return { ok: true, user: u };
  };
  RV.login = (id) => { sessionStorage.setItem('rv_uid', id); const u = RV.db && RV.db.users.find((x) => x.id === id); if (u) { u.last = RV.stamp(); if (u.status === 'Invited') u.status = 'Active'; RV.save(); } };
  RV.logout = () => { sessionStorage.removeItem('rv_uid'); sessionStorage.removeItem('rv_super'); };
  RV.me = () => (RV.db ? RV.db.users.find((u) => u.id === sessionStorage.getItem('rv_uid')) : null);
  RV.loginBlock = (u) => { if (!u) return 'Unknown user'; if (['Suspended', 'Inactive'].includes(u.status)) return 'This account is ' + u.status.toLowerCase() + '. Contact the Platform Admin.'; if (u.studentId) { const st = RV.get('students', u.studentId); if (st && st.status !== 'Active') return 'Student status is ' + st.status + ' — login is blocked. Academic records are preserved.'; } return ''; };
  RV.isSuper = () => !!(RV.me() && RV.me().super);
  RV.role = () => (RV.me() ? RV.me().role : null);
  RV.can = (mod, act, role) => { const r = role || RV.role(); const md = RV.MODULES.find((m) => m.key === mod); if (md && md.roles && !md.roles.includes(r)) return false; if (md && md.alias) mod = md.alias; const p = RV.db.perms[mod]; return !!(p && p[r] && p[r].includes(act)); };
  RV.get = (coll, id) => RV.db[coll].find((x) => x.id === id);
  RV.name = (coll, id, f) => { const o = RV.get(coll, id); return o ? o[f || 'name'] : '—'; };
  RV.myStudent = () => { const u = RV.me(); return u && u.studentId ? RV.get('students', u.studentId) : null; };

  /* ---------- data visibility (role scoping) ---------- */
  RV.batchIn = (b, iid) => (b.orgIds && b.orgIds.length ? b.orgIds.includes(iid) : b.instituteId === iid);
  const V = (RV.vis = {});
  V.batches = () => {
    const u = RV.me(), db = RV.db;
    if (u.role === 'admin' || RV.isFront(u.role)) return db.batches;
    if (u.role === 'institute') return db.batches.filter((b) => RV.batchIn(b, u.instituteId));
    if (u.role === 'mentor') return db.batches.filter((b) => b.mentorId === u.id);
    if (u.role === 'student') { const s = RV.myStudent(); return db.batches.filter((b) => s && b.id === s.batchId); }
    return [];
  };
  V.students = () => {
    const u = RV.me(), db = RV.db;
    if (u.role === 'admin' || RV.isFront(u.role)) return db.students;
    if (u.role === 'institute') return db.students.filter((s) => s.instituteId === u.instituteId);
    if (u.role === 'mentor') { const ids = V.batches().map((b) => b.id); return db.students.filter((s) => ids.includes(s.batchId)); }
    if (u.role === 'student') return db.students.filter((s) => s.id === u.studentId);
    return [];
  };
  V.studentIds = () => new Set(V.students().map((s) => s.id));
  V.institutes = () => {
    const u = RV.me(), db = RV.db;
    if (['admin', 'telecaller', 'counsellor', 'finance'].includes(u.role)) return db.institutes;
    if (u.role === 'institute') return db.institutes.filter((i) => i.id === u.instituteId);
    const ids = new Set(V.students().map((s) => s.instituteId));
    return db.institutes.filter((i) => ids.has(i.id));
  };
  V.courses = () => {
    const u = RV.me(), db = RV.db;
    if (u.role === 'mentor') return db.courses.filter((c) => c.mentorIds.includes(u.id));
    if (u.role === 'student') { const ids = V.enrollments().map((e) => e.courseId); return db.courses.filter((c) => ids.includes(c.id) || c.status === 'Published'); }
    if (u.role === 'finance') return [];
    return db.courses;
  };
  V.enrollments = () => { const ids = V.studentIds(); return RV.db.enrollments.filter((e) => ids.has(e.studentId)); };
  V.certs = () => {
    const u = RV.me(), db = RV.db;
    if (['admin', 'finance'].includes(u.role)) return db.certificates;
    if (RV.isFront(u.role)) return [];
    if (u.role === 'institute') return db.certificates.filter((c) => c.instituteId === u.instituteId);
    const ids = V.studentIds(); return db.certificates.filter((c) => ids.has(c.studentId));
  };
  V.vouchers = () => {
    const u = RV.me(), db = RV.db;
    if (['admin', 'finance'].includes(u.role)) return db.vouchers;
    if (u.role === 'institute') return db.vouchers.filter((v) => v.instituteId === u.instituteId);
    return [];
  };
  V.sessions = () => {
    const ids = V.batches().map((b) => b.id);
    const u = RV.me();
    let s = RV.db.sessions.filter((x) => ids.includes(x.batchId));
    if (u.role === 'student') s = s.filter((x) => x.records[u.studentId]);
    return s;
  };
  V.activities = () => {
    const u = RV.me(), db = RV.db;
    if (u.role === 'mentor') return db.activities.filter((a) => V.courses().some((c) => c.id === a.courseId));
    if (u.role === 'student') { const cids = V.enrollments().map((e) => e.courseId); return db.activities.filter((a) => cids.includes(a.courseId) && a.status !== 'Draft'); }
    if (u.role === 'institute') { const cids = V.enrollments().map((e) => e.courseId); return db.activities.filter((a) => cids.includes(a.courseId)); }
    return db.activities;
  };
  V.submissions = () => {
    const ids = V.studentIds(); const acts = new Set(V.activities().map((a) => a.id));
    return RV.db.submissions.filter((s) => ids.has(s.studentId) && acts.has(s.activityId));
  };
  V.enquiries = () => (['admin', 'telecaller', 'counsellor'].includes(RV.role()) ? RV.db.enquiries : []);

  /* ---------- logs, feed, notifications ---------- */
  RV.audit = (module, action, text) => {
    const u = RV.me();
    RV.db.audit.unshift({ id: RV.uid('AU', 5), at: RV.stamp(), userId: u ? u.id : 'system', user: u ? u.name : 'System', role: u ? u.role : 'system', module, action, text });
    if (RV.db.audit.length > 2000) RV.db.audit.length = 2000;
  };
  RV.feed = (type, text, o) => {
    o = o || {};
    RV.db.feed.unshift({ id: RV.uid('F', 5), at: RV.stamp(), type, text, roles: o.roles || ['admin'], instituteId: o.instituteId, studentId: o.studentId, batchId: o.batchId });
    if (RV.db.feed.length > 200) RV.db.feed.length = 200;
  };
  RV.myFeed = () => {
    const u = RV.me(); const bids = new Set(RV.vis.batches().map((b) => b.id)); const sids = RV.vis.studentIds();
    return RV.db.feed.filter((f) => {
      if (u.role === 'admin') return true;
      if (!f.roles.includes(u.role)) return false;
      if (u.role === 'institute') return !f.instituteId || f.instituteId === u.instituteId;
      if (u.role === 'mentor') return (f.batchId && bids.has(f.batchId)) || (f.studentId && sids.has(f.studentId));
      if (u.role === 'student') return f.studentId === u.studentId;
      return true;
    });
  };
  RV.notify = (ev, o) => {
    if (RV.db.notifRules[ev] === false) return;
    RV.db.notifications.unshift(Object.assign({ id: RV.uid('N', 5), ev, at: RV.stamp(), read: [] }, o));
    if (RV.db.notifications.length > 300) RV.db.notifications.length = 300;
  };
  RV.myNotifs = () => {
    const u = RV.me();
    return RV.db.notifications.filter((n) => {
      if (n.userId) return n.userId === u.id;
      if (!(n.roles || []).includes(u.role)) return false;
      if (u.role === 'institute' && n.instituteId && n.instituteId !== u.instituteId) return false;
      if (u.role === 'student' && n.studentId && n.studentId !== u.studentId) return false;
      if (u.role === 'mentor' && n.batchId && !RV.vis.batches().some((b) => b.id === n.batchId)) return false;
      return true;
    });
  };

  /* ---------- logo helpers ---------- */
  RV.activeLogo = (inst) => (inst && inst.logos ? inst.logos.find((l) => l.active && l.status === 'Approved') : null);
  RV.logoHtml = (l, size) => {
    size = size || 36;
    if (!l) return `<span class="logo-mono none" style="width:${size}px;height:${size}px;font-size:${size * 0.34}px">—</span>`;
    if (l.dataUrl) return `<img class="logo-img" src="${l.dataUrl}" style="width:${size}px;height:${size}px" alt="logo">`;
    return `<span class="logo-mono" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px;background:${l.color}">${RV.esc(l.text)}</span>`;
  };

  /* ---------- attendance, rates, eligibility ---------- */
  /* RV.attStats (check-in based) is defined in modules/m17-punch.js */
  RV.rateFor = (instId, courseId) => {
    const today = RV.today();
    const cards = RV.db.rateCards.filter((r) => r.status === 'Active' && r.effectiveFrom <= today &&
      (r.instituteId === '*' || r.instituteId === instId) && (r.courseId === '*' || r.courseId === courseId));
    const rank = (r) => (r.instituteId !== '*' ? 2 : 0) + (r.courseId !== '*' ? 1 : 0);
    cards.sort((a, b) => rank(b) - rank(a) || (b.effectiveFrom > a.effectiveFrom ? 1 : -1));
    return cards.length ? cards[0].rate : RV.db.settings.defaultRate;
  };
  RV.eligibility = (enr) => {
    const S = RV.db.settings; const st = RV.attStats(enr.studentId, enr.courseId); const a = st.coursePct; const reasons = [];
    if (a == null) reasons.push('No attendance recorded'); else if (a < S.minAttendance) reasons.push(`Attendance ${a}% is below ${S.minAttendance}%`);
    if (enr.score == null) reasons.push('No assessment score'); else if (enr.score < S.minScore) reasons.push(`Score ${enr.score}% is below ${S.minScore}%`);
    return { att: a, score: enr.score, ok: reasons.length === 0, reasons };
  };

  /* ---------- progress state machine → certificate request ---------- */
  RV.setProgress = (enr, pct) => {
    const th = RV.db.settings.completionThreshold;
    enr.progress = Math.max(0, Math.min(100, Math.round(pct)));
    enr.state = enr.progress >= th ? 'Completed' : enr.progress > 0 ? 'In Progress' : 'Not Started';
    if (enr.state === 'Completed') { if (!enr.completedOn) enr.completedOn = RV.today(); return RV.certs.onCompletion(enr); }
    return null;
  };

  /* ---------- certificate state machine ---------- */
  const C = (RV.certs = {});
  const ACTIVE = ['Pending Admin Approval', 'Pending Institute Approval', 'Approved for Issue', 'Issued', 'Returned for Correction'];
  C.STATUSES = ['Pending Admin Approval', 'Pending Institute Approval', 'Approved for Issue', 'Issued', 'Returned for Correction', 'Cancelled', 'Revoked'];
  C.logEntry = (c, action, note, by) => { const u = RV.me(); c.log.push({ at: RV.stamp(), by: by || (u ? u.name : 'System'), role: by ? 'system' : u ? u.role : 'system', action, note: note || '' }); };
  RV.certCfg = () => Object.assign({ template: 'Classic', type: 'Completion', title: 'Certificate of Completion', body: 'This is to certify that {student} has successfully completed the programme “{course}” with a score of {score}% on {date}.', accent: '#B8892B', showProfile: false, profilePos: 'center', profileShape: 'round', showQr: true, showLogo: true, logoPos: 'left', logoImage: null, logos: [], sigName: 'Platform Admin', sigRole: 'Rivan EduSphere', sigImage: null }, (RV.db && RV.db.settings && RV.db.settings.cert) || {});
  C.onCompletion = (enr, quiet) => {
    const exist = RV.db.certificates.find((c) => c.enrollmentId === enr.id && ACTIVE.includes(c.status));
    if (exist) return { cert: exist, existing: true };
    const el = RV.eligibility(enr); const st = RV.get('students', enr.studentId);
        const c = { id: RV.uid('CR', 4), enrollmentId: enr.id, studentId: enr.studentId, courseId: enr.courseId, instituteId: st.instituteId, batchId: st.batchId,
      att: el.att, score: el.score, status: 'Pending Admin Approval', createdAt: RV.stamp(), approvals: { admin: null, institute: null }, log: [], override: !el.ok };
    C.logEntry(c, 'Request created', el.ok ? `Eligibility passed — attendance ${el.att}%, score ${el.score}%` : `Course completed — sent for approval with override flag: ${el.reasons.join('; ')}`, 'System');
    RV.db.certificates.push(c); enr.certNote = (el.ok ? 'Eligible' : 'Override needed') + ' — certificate request ' + c.id + ' created';
    if (!quiet) RV.notify('cert_eligible', { roles: ['admin'], title: 'Certificate request created', text: `${st.name} completed ${RV.name('courses', enr.courseId)}${el.ok ? ' and is eligible' : ' — below the minimum, override needed'}.`, link: '#/certificates' });
    if (!quiet) RV.feed('certificate', `${st.name} became eligible for a ${RV.name('courses', enr.courseId)} certificate`, { roles: ['admin', 'institute', 'mentor', 'student'], instituteId: st.instituteId, studentId: st.id, batchId: st.batchId });
    return { ok: true, cert: c };
  };
  /* every completed course without a live request is sent to the approval pipeline */
  C.backfill = () => { let n = 0; RV.db.enrollments.filter((e) => e.state === 'Completed').forEach((e) => { if (!RV.db.certificates.some((c) => c.enrollmentId === e.id)) { const r = C.onCompletion(e, true); if (r && r.cert && !r.existing) n++; } }); if (n) RV.save(); return n; };
  const err = (m) => ({ ok: false, error: m });
  C.adminApprove = (c) => {
    const u = RV.me();
    if (u.role !== 'admin' || !RV.can('certificates', 'approve')) return err('Only Platform Admin can give the first-stage approval.');
    if (c.status !== 'Pending Admin Approval') return err('This request is not awaiting Admin approval.');
    c.approvals.admin = { by: u.id, name: u.name, at: RV.stamp() }; c.status = 'Pending Institute Approval';
    C.logEntry(c, 'Admin approved', 'Identity, completion and eligibility verified');
    const st = RV.get('students', c.studentId);
    RV.notify('admin_approved', { roles: ['institute'], instituteId: c.instituteId, title: 'Admin approved — your action is pending', text: `${st.name} · ${RV.name('courses', c.courseId)}`, link: '#/certificates' });
    RV.feed('certificate', `Admin approved certificate for ${st.name}; awaiting institute`, { roles: ['admin', 'institute', 'student'], instituteId: c.instituteId, studentId: c.studentId });
    RV.audit('certificates', 'Admin approval', `${c.id} approved by ${u.name}`); RV.save(); return { ok: true };
  };
  C.instApprove = (c) => {
    const u = RV.me();
    if (u.role !== 'institute' || !RV.can('certificates', 'approve')) return err('Only the linked Institute User can give the second-stage approval.');
    if (u.instituteId !== c.instituteId) return err('Ownership check failed: this student belongs to a different institute.');
    if (c.status !== 'Pending Institute Approval') return err('This request is not awaiting Institute approval.');
    if (c.approvals.admin && c.approvals.admin.by === u.id && !RV.db.settings.allowSamePerson) return err('Separation of duties: the same person cannot give both approvals.');
    const inst = RV.get('institutes', c.instituteId); const logo = RV.activeLogo(inst);
    if (!logo) return err('Institute has no approved active logo. Admin must approve a logo first.');
    c.approvals.institute = { by: u.id, name: u.name, at: RV.stamp() }; c.status = 'Approved for Issue';
    c.logoSnapshot = JSON.parse(JSON.stringify(logo)); c.lockedRate = RV.rateFor(c.instituteId, c.courseId);
    C.logEntry(c, 'Institute approved', `Logo "${logo.label}" captured · payable rate locked at ${RV.money(c.lockedRate)}`);
    RV.notify('cert_approved', { roles: ['admin'], title: 'Approved for issue', text: `${RV.name('students', c.studentId)} — both approvals complete.`, link: '#/certificates' });
    RV.feed('certificate', `${inst.name} approved certificate for ${RV.name('students', c.studentId)}`, { roles: ['admin', 'institute', 'student'], instituteId: c.instituteId, studentId: c.studentId });
    RV.audit('certificates', 'Institute approval', `${c.id} approved by ${u.name}`); RV.save(); return { ok: true };
  };
  C.returnFor = (c, note) => {
    const u = RV.me();
    const okAdmin = u.role === 'admin' && ['Pending Admin Approval', 'Pending Institute Approval', 'Approved for Issue'].includes(c.status);
    const okInst = u.role === 'institute' && u.instituteId === c.instituteId && c.status === 'Pending Institute Approval';
    if (!(okAdmin || okInst) || !RV.can('certificates', 'return')) return err('You cannot return this request at its current stage.');
    c.status = 'Returned for Correction'; c.returnNote = note; c.returnedBy = u.name; c.approvals = { admin: null, institute: null }; c.logoSnapshot = null; c.lockedRate = null;
    C.logEntry(c, 'Returned for correction', note);
    RV.notify('cert_returned', { roles: ['admin', 'institute'], instituteId: c.instituteId, title: 'Certificate returned', text: `${RV.name('students', c.studentId)}: ${note}`, link: '#/certificates' });
    RV.audit('certificates', 'Returned', `${c.id}: ${note}`); RV.save(); return { ok: true };
  };
  C.resubmit = (c) => {
    if (RV.role() !== 'admin') return err('Only Admin can resubmit after correction.');
    if (c.status !== 'Returned for Correction') return err('Request is not in a returned state.');
    c.status = 'Pending Admin Approval'; C.logEntry(c, 'Resubmitted', 'Corrected data resubmitted — both approvals reset');
    RV.audit('certificates', 'Resubmitted', c.id); RV.save(); return { ok: true };
  };
  C.fmtNo = (course) => {
    const k = 'CN-' + course.code; RV.db.seq[k] = (RV.db.seq[k] || 0) + 1;
    return RV.db.settings.certFormat.replace('{CODE}', course.code).replace('{YYYY}', new Date().getFullYear()).replace(/\{(#+)\}/, (m, h) => String(RV.db.seq[k]).padStart(h.length, '0'));
  };
  C.issue = (c) => {
    const u = RV.me();
    if (u.role !== 'admin' || !RV.can('certificates', 'issue')) return err('Only Platform Admin can issue certificates.');
    if (c.certNo) return err('Duplicate issuance blocked: certificate ' + c.certNo + ' already issued.');
    if (c.status !== 'Approved for Issue') return err('Both approvals are required before issue.');
    const st = RV.get('students', c.studentId), course = RV.get('courses', c.courseId), inst = RV.get('institutes', c.instituteId);
    c.certNo = C.fmtNo(course); c.status = 'Issued'; c.issuedOn = RV.today(); c.issuedBy = u.name;
    c.frozen = { studentName: st.name, courseName: course.name, courseHours: course.hours, instituteName: inst.name, logo: c.logoSnapshot, template: RV.certCfg().template, design: JSON.parse(JSON.stringify(RV.certCfg())), issuedOn: c.issuedOn, att: c.att, score: c.score };
    C.logEntry(c, 'Issued', `Certificate ${c.certNo} issued · design & logo frozen · QR verification enabled`);
    const v = RV.acct.createPayable(c);
    RV.notify('cert_issued', { roles: ['student', 'institute'], instituteId: c.instituteId, studentId: c.studentId, title: 'Certificate issued', text: `${c.certNo} — ${st.name}`, link: '#/certificates' });
    RV.feed('certificate', `Certificate ${c.certNo} issued to ${st.name}`, { roles: ['admin', 'institute', 'mentor', 'student', 'finance'], instituteId: c.instituteId, studentId: c.studentId, batchId: c.batchId });
    RV.audit('certificates', 'Issued', `${c.certNo} to ${st.name}; payable ${v ? v.id : 'none (pro-forma based payouts)'}`); RV.save(); return { ok: true, voucher: v };
  };
  C.cancel = (c, reason, revoke) => {
    if (RV.role() !== 'admin') return err('Only Admin can cancel or revoke.');
    if (c.status !== 'Issued') return err('Only issued certificates can be cancelled or revoked.');
    c.status = revoke ? 'Revoked' : 'Cancelled'; c.cancelReason = reason; C.logEntry(c, revoke ? 'Revoked' : 'Cancelled', reason);
    const pv = RV.db.vouchers.find((v) => v.id === c.payableId);
    let rv = null; if (pv) rv = RV.acct.reverse(pv, 'Certificate ' + c.certNo + ' ' + (revoke ? 'revoked' : 'cancelled') + ': ' + reason, true);
    RV.audit('certificates', revoke ? 'Revoked' : 'Cancelled', `${c.certNo}: ${reason}`); RV.save(); return { ok: true, reversal: rv };
  };

  /* ---------- accounts / vouchers ---------- */
  const A = (RV.acct = {});
  /* how institutes are paid: 'voucher' = a payable is created per issued certificate; 'proforma' = the institute raises a pro-forma for approved certificates */
  RV.payoutMode = () => (RV.db.settings.payoutMode === 'proforma' ? 'proforma' : 'voucher');
  A.TYPES = ['Certificate Payable', 'Pro-forma Payable', 'Settlement', 'Adjustment', 'Tax Deduction', 'Reversal'];
  A.post = (o) => {
    const v = Object.assign({ id: RV.uid('V-', 4), date: RV.today(), tax: 0, createdBy: RV.me() ? RV.me().name : 'System', status: 'Posted' }, o);
    RV.db.vouchers.push(v);
    RV.audit('accounts', 'Voucher posted', `${v.id} · ${v.type} · ${v.dir || ''} ${RV.money(v.net != null ? v.net : v.amount)} · ${RV.name('institutes', v.instituteId)}${v.narration ? ' · ' + v.narration : ''}`); return v;
  };
  A.createPayable = (c) => {
    const ex = RV.db.vouchers.find((v) => v.certId === c.id && v.type === 'Certificate Payable' && v.status !== 'Reversed');
    if (ex) return ex; /* duplicate-proof */
    /* pro-forma based payouts (or a certificate already on a pro-forma) never get a separate payable, so nothing is paid twice */
    if (RV.payoutMode() === 'proforma' || (RV.payouts && RV.payouts.lineInfo(c.studentId, c.courseId))) return null;
    const rate = c.lockedRate != null ? c.lockedRate : RV.rateFor(c.instituteId, c.courseId);
    const v = A.post({ type: 'Certificate Payable', instituteId: c.instituteId, certId: c.id, amount: rate, net: rate, rate, dir: 'Cr', due: RV.addDays(RV.today(), RV.db.settings.dueDays), status: 'Pending Finance Approval', narration: `Certificate ${c.certNo} · ${RV.name('students', c.studentId)} · ${RV.name('courses', c.courseId)}` });
    c.payableId = v.id;
    RV.notify('payable_created', { roles: ['finance'], instituteId: c.instituteId, title: 'New institute payable', text: `${v.id} · ${RV.money(rate)} for ${RV.name('institutes', c.instituteId)}`, link: '#/accounts' });
    RV.feed('voucher', `Payable ${v.id} (${RV.money(rate)}) created for ${RV.name('institutes', c.instituteId)}`, { roles: ['admin', 'finance', 'institute'], instituteId: c.instituteId });
    return v;
  };
  A.approve = (v) => {
    if (!RV.can('accounts', 'approve')) return err('You do not have approval rights on vouchers.');
    if (v.status !== 'Pending Finance Approval') return err('Voucher is not pending approval.');
    v.status = 'Approved'; v.approvedBy = RV.me().name; v.approvedOn = RV.today();
    RV.audit('accounts', 'Voucher approved', v.id); RV.save(); return { ok: true };
  };
  A.pay = (v, o) => {
    if (!RV.can('accounts', 'payout')) return err('You do not have payout rights.');
    if (v.status !== 'Approved') return err('Finance approval is required before payout.');
    if (!o.mode || !o.bankRef) return err('Payment mode and bank reference are mandatory.');
    const tds = Math.round((v.amount * (o.tdsPct || 0)) / 100);
    const s = A.post({ type: 'Settlement', instituteId: v.instituteId, certId: v.certId, refVoucherId: v.id, amount: v.amount, tax: tds, net: v.amount - tds, dir: 'Dr', date: o.date || RV.today(), mode: o.mode, bankRef: o.bankRef, narration: 'Settlement of ' + v.id });
    if (tds) A.post({ type: 'Tax Deduction', instituteId: v.instituteId, refVoucherId: v.id, amount: tds, net: tds, dir: '—', date: s.date, narration: `TDS ${o.tdsPct}% on ${v.id} (memo — not part of ledger balance)` });
    v.status = 'Paid'; v.settledBy = s.id; v.paidOn = s.date;
    RV.notify('payout_done', { roles: ['institute', 'finance'], instituteId: v.instituteId, title: 'Payout recorded', text: `${s.id} · ${RV.money(s.net)} via ${o.mode} (${o.bankRef})`, link: '#/accounts' });
    RV.feed('payout', `Payout ${s.id} of ${RV.money(s.net)} recorded for ${RV.name('institutes', v.instituteId)}`, { roles: ['admin', 'finance', 'institute'], instituteId: v.instituteId });
    RV.audit('accounts', 'Payout', `${s.id} for ${v.id} · ${o.mode} ${o.bankRef}`); RV.save(); return { ok: true, voucher: s };
  };
  A.reverse = (v, reason, silent) => {
    if (v.reversedBy) return v.reversedBy;
    const r = A.post({ type: 'Reversal', instituteId: v.instituteId, certId: v.certId, refVoucherId: v.id, amount: v.amount, net: v.amount, dir: v.dir === 'Cr' ? 'Dr' : 'Cr', narration: reason });
    v.reversedBy = r.id; if (v.status !== 'Paid') v.status = 'Reversed';
    if (!silent) { RV.audit('accounts', 'Reversal', `${r.id} reverses ${v.id}`); RV.save(); }
    return r;
  };
  A.ledger = (instId) => {
    const rows = RV.db.vouchers.filter((v) => v.instituteId === instId && (v.dir === 'Cr' || v.dir === 'Dr'))
      .sort((a, b) => (a.date + a.id > b.date + b.id ? 1 : -1));
    let bal = 0; return rows.map((v) => { bal += v.dir === 'Cr' ? v.amount : -v.amount; return Object.assign({}, v, { balance: bal }); });
  };

  /* Copy `src` into `dst` IN PLACE and return `dst`: objects keep their identity (arrays of records are matched by id), so a form or
     window that holds a record from before another tab saved keeps pointing at the live record instead of a stale copy. */
  RV.adopt = (dst, src) => {
    const isO = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (Array.isArray(dst) && Array.isArray(src)) {
      const byId = new Map(); dst.forEach((x) => { if (isO(x) && x.id != null) byId.set(x.id, x); });
      const out = src.map((x) => (isO(x) && x.id != null && byId.has(x.id) ? RV.adopt(byId.get(x.id), x) : x));
      dst.length = 0; out.forEach((x) => dst.push(x)); return dst;
    }
    if (isO(dst) && isO(src)) { Object.keys(dst).forEach((k) => { if (!(k in src)) delete dst[k]; }); Object.keys(src).forEach((k) => { dst[k] = RV.adopt(dst[k], src[k]); }); return dst; }
    return src;
  };

  /* ---------- cross-tab sync (chat etc.) ---------- */
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    let nd; try { nd = JSON.parse(e.newValue); } catch (x) { return; }
    /* other tabs save a presence heartbeat (user.seen) every 30 s — that alone must not redraw this page */
    const sig = (d) => JSON.stringify(d, (k, v) => (k === 'seen' ? undefined : v)); const same = RV.db && sig(RV.db) === sig(nd);
    if (same) return;   /* heartbeat only: nothing to take over */
    RV.db = RV.adopt(RV.db, nd); if (RV.onExternalChange) RV.onExternalChange();
  });
  /* counsellor + user-management permissions */
  const _dp = RV.defaultPerms;
  RV.defaultPerms = () => { const p = _dp(); const ADD = { dashboard: ['view'], students: ['view'], institutes: ['view'], courses: ['view'], enrollment: ['view'], attendance: [], certificates: [], accounts: [], enquiries: ['view', 'create', 'edit', 'export'], appointments: ['view', 'create', 'edit'], telecaller: ['view'], chat: ['view', 'create'], admin: [] }; Object.keys(ADD).forEach((m) => { p[m].counsellor = ADD[m]; }); p.batches = { admin: ['view', 'create', 'edit', 'delete', 'export'], institute: ['view', 'create', 'edit', 'export'], mentor: ['view'], student: [], telecaller: [], finance: [], counsellor: [] }; p.users = { admin: ['view', 'create', 'edit', 'delete', 'export'], institute: ['view'], mentor: [], student: [], telecaller: [], finance: [], counsellor: [] }; return p; };
})();
