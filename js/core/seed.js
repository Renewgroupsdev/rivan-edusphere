/* Rivan EduSphere POC — illustrative seed data (all names & figures are fictional) */
(function () {
  'use strict';
  const RV = window.RV;

  RV.seed = function () {
    let s = 20260705; const R = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (a) => a[Math.floor(R() * a.length)];
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const TODAY = RV.today();
    const dAgo = (n) => RV.addDays(TODAY, -n);
    const p2 = (n) => String(n).padStart(2, '0');
    const db = { v: 2, seq: {}, settings: RV.defaultSettings(), perms: RV.defaultPerms(), notifRules: {},
      users: [], institutes: [], batches: [], students: [], courses: [], enrollments: [], sessions: [], corrections: [],
      activities: [], questions: [], submissions: [], certificates: [], vouchers: [], rateCards: [],
      enquiries: [], appointments: [], calls: [], followups: [], messages: [], modlog: [], mutes: [], notifications: [], feed: [], audit: [] };
    RV.EVENTS.forEach((e) => (db.notifRules[e.k] = true));
    const id = (p, pad) => RV.nextId(db, p, pad);

    /* ---- institutes ---- */
    const INST = [
      ['Lotus Institute of Health Sciences', 'LTS', '#b64a68', 'LI', 'Chennai', 13.0827, 80.2707, 200],
      ['Crescent Health Academy', 'CRH', '#2f7fd0', 'CH', 'Bengaluru', 12.9716, 77.5946, 250],
      ['Banyan Skills College', 'BSC', '#2d8a57', 'BC', 'Hyderabad', 17.385, 78.4867, 150],
      ['Meridian Institute of Care', 'MIC', '#6b5aa6', 'MI', 'Pune', 18.5204, 73.8567, 300],
      ['Orchid Nursing School', 'ONS', '#a0529a', 'ON', 'Kochi', 9.9312, 76.2673, 180],
      ['Helix Paramedical Academy', 'HPA', '#c27d1a', 'HP', 'Mumbai', 19.076, 72.8777, 220]
    ];
    const CONTACTS = ['Dr. Kavita Menon', 'Farhan Siddiqui', 'Lakshmi Reddy', 'Dr. Omkar Joshi', 'Sr. Mercy Thomas', 'Rahul Deshmukh'];
    INST.forEach((r, i) => {
      const iid = 'I' + p2(i + 1);
      const logos = [];
      if (i !== 5) logos.push({ id: iid + '-L1', label: 'Primary mark', color: r[2], text: r[3], dataUrl: null, status: 'Approved', active: true, at: '2026-01-1' + (i + 1) + 'T10:00', reviewedBy: 'Meera Nair' });
      if (i === 3) logos.push({ id: iid + '-L2', label: 'Refreshed mark 2026', color: '#3f3280', text: 'MIC', dataUrl: null, status: 'Pending', active: false, at: dAgo(2) + 'T11:20' });
      if (i === 5) logos.push({ id: iid + '-L1', label: 'Primary mark', color: r[2], text: r[3], dataUrl: null, status: 'Pending', active: false, at: dAgo(1) + 'T09:40' });
      if (i === 4) logos.unshift({ id: iid + '-L0', label: 'Legacy mark', color: '#6d3a69', text: 'ON', dataUrl: null, status: 'Approved', active: false, at: '2025-06-02T10:00', reviewedBy: 'Meera Nair' });
      db.institutes.push({ id: iid, code: r[1], name: r[0], regNo: 'REG/' + (2011 + i * 2) + '/TN-' + (4100 + i * 37), contactName: CONTACTS[i],
        phone: '+91 98' + ri(10000000, 99999999), email: 'admin@' + r[0].split(' ')[0].toLowerCase() + '.edu.in', address: ri(10, 99) + ', Academy Road, ' + r[4], city: r[4],
        lat: r[5], lng: r[6], radius: r[7], status: i === 4 && false ? 'Inactive' : 'Active', logos, createdOn: '2025-0' + (i + 3) + '-15' });
    });
    const mono = (n) => n;

    /* ---- courses ---- */
    const COURSES = [
      ['BLS', 'Basic Life Support', 'Emergency Care', 40, 'Blended', 'Published', 'None', 'Perform adult/child CPR; use an AED; manage choking.'],
      ['PCA', 'Patient Care Assistant', 'Clinical Support', 120, 'Classroom', 'Published', '10+2 or equivalent', 'Deliver bedside care, vitals monitoring and hygiene.'],
      ['PHB', 'Phlebotomy Technician', 'Diagnostics', 80, 'Classroom', 'Published', '10+2 Science', 'Safe venipuncture, specimen handling and labelling.'],
      ['ICS', 'Infection Control & Safety', 'Quality & Safety', 30, 'Online', 'Published', 'None', 'Apply standard precautions and biomedical waste protocol.'],
      ['EMR', 'Emergency Medical Response', 'Emergency Care', 90, 'Blended', 'Published', 'BLS certified', 'Triage, trauma stabilisation and ambulance protocols.'],
      ['GCE', 'Geriatric Care Essentials', 'Clinical Support', 60, 'Blended', 'Draft', 'None', 'Elder-care communication, mobility and dementia care.'],
      ['FAF', 'First Aid Foundations (v1)', 'Emergency Care', 16, 'Classroom', 'Archived', 'None', 'Replaced by Basic Life Support in 2026.']
    ];
    const MENTORS = ['U003', 'U008', 'U009', 'U010'];
    COURSES.forEach((c, i) => db.courses.push({ id: 'C' + p2(i + 1), code: c[0], name: c[1], category: c[2], hours: c[3], mode: c[4], status: c[5], prereq: c[6], outcomes: c[7], mentorIds: [], hue: [350, 210, 160, 270, 25, 190, 0][i], createdOn: '2026-01-05' }));

    /* ---- users ---- */
    const U = (uid, name, role, extra) => db.users.push(Object.assign({ id: uid, name, email: name.toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, '.') + '@rivan.edu', role, status: 'Active', createdOn: '2026-01-02' }, extra || {}));
    db.users.push(Object.assign({}, RV.SUPER_USER)); U('U001', 'Meera Nair', 'admin'); U('U002', 'Dr. Kavita Menon', 'institute', { instituteId: 'I01' }); U('U003', 'Arjun Sharma', 'mentor');
    U('U005', 'Rohit Verma', 'telecaller'); U('U006', 'Sunil Pillai', 'finance'); U('U007', 'Neha Kulkarni', 'telecaller');
    U('U008', 'Priya Iyer', 'mentor'); U('U009', 'Vikram Bhat', 'mentor'); U('U010', 'Sana Qureshi', 'mentor'); U('U011', 'Anjali Desai', 'counsellor'); U('U012', 'Karan Malhotra', 'finance', { status: 'Invited' }); U('U013', 'Pooja Nambiar', 'counsellor', { status: 'Suspended' });
    ['I02', 'I03', 'I04', 'I05', 'I06'].forEach((iid, k) => U('U1' + p2(k + 1), CONTACTS[k + 1], 'institute', { instituteId: iid }));

    /* ---- batches ---- */
    const BATCH_COURSES = [[['C01', 'C04'], ['C02', 'C03']], [['C05', 'C01'], ['C02', 'C04']], [['C01', 'C03'], ['C04', 'C05']], [['C02', 'C01'], ['C03', 'C04']], [['C01', 'C05'], ['C02', 'C04']], [['C01', 'C04'], ['C03', 'C02']]];
    db.institutes.forEach((inst, i) => ['A', 'B'].forEach((suf, j) => {
      const k = i * 2 + j; const b = { id: 'B' + p2(k + 1), name: inst.code + ' 2026-' + suf, instituteId: inst.id, mentorId: MENTORS[k % 4], start: j ? '2026-06-01' : '2026-03-02', end: j ? '2027-01-30' : '2026-12-18', courseIds: BATCH_COURSES[i][j] };
      db.batches.push(b); b.courseIds.forEach((cid) => { const c = db.courses.find((x) => x.id === cid); if (!c.mentorIds.includes(b.mentorId)) c.mentorIds.push(b.mentorId); });
    }));
    db.courses.forEach((c) => { if (!c.mentorIds.length) c.mentorIds.push('U003'); });

    /* ---- students ---- */
    const FN = ['Anita', 'Ravi', 'Divya', 'Karthik', 'Sneha', 'Imran', 'Pooja', 'Aditya', 'Nandini', 'Suresh', 'Fathima', 'Rohan', 'Lavanya', 'Gautam', 'Meghna', 'Harish', 'Jyoti', 'Naveen', 'Ritu', 'Arvind', 'Shruti', 'Manoj', 'Tanvi', 'Deepak', 'Aisha', 'Vivek', 'Kriti', 'Sandeep', 'Bhavna', 'Yusuf'];
    const LN = ['Rao', 'Kumar', 'Nair', 'Sharma', 'Pillai', 'Khan', 'Patel', 'Reddy', 'Iyer', 'Menon', 'Das', 'Joshi', 'Singh', 'Verma', 'Gupta', 'Naidu', 'Thomas', 'Shetty', 'Bhatt', 'Mishra'];
    const QUAL = ['B.Sc. Nursing', 'GNM Diploma', '10+2 Science', 'B.Sc. Life Sciences', 'DMLT', 'ANM Certificate', 'B.Pharm', '10+2 Arts'];
    let sn = 0;
    db.batches.forEach((b, k) => {
      const n = k % 2 ? 4 : 5;
      for (let q = 0; q < n; q++) {
        sn++; const nm = sn === 1 ? 'Anita Rao' : pick(FN) + ' ' + pick(LN); const sid = 'RVN-2026-' + String(sn).padStart(4, '0');
        db.students.push({ id: sid, name: nm, gender: ['Female', 'Male'][ri(0, 1)], dob: (1995 + ri(0, 8)) + '-' + p2(ri(1, 12)) + '-' + p2(ri(1, 28)), mobile: '9' + ri(100000000, 999999999),
          email: nm.toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, '.') + sn + '@mail.com', instituteId: b.instituteId, batchId: b.id, qualification: pick(QUAL), address: '',
          status: sn % 17 === 0 ? 'Inactive' : sn % 13 === 0 ? 'Suspended' : 'Active', createdOn: b.start, photo: null });
        db.users.push({ id: sn === 1 ? 'U004' : 'U-' + sid, name: nm, email: db.students[db.students.length - 1].email, role: 'student', studentId: sid, instituteId: b.instituteId, status: 'Active', createdOn: b.start });
      }
    });
    db.seq.studentNo = sn;
    db.students.forEach((st) => { st.address =ri(1, 99) + ', Green Park, ' + db.institutes.find((i) => i.id === st.instituteId).city; });

    /* ---- enrollments & attendance ---- */
    RV.db = db; /* helpers below rely on RV.db */
    const clamp = (d) => (d > TODAY ? dAgo(ri(1, 10)) : d);
    const MW = [2, 3, 4, 5, 6, 7, 6, 8, 9, 9, 10, 5];
    const pickMonth = () => { const t = MW.reduce((a, b) => a + b, 0); let r = R() * t; for (let i = 0; i < 12; i++) { r -= MW[i]; if (r <= 0) return i; } return 11; };
    const lowAtt = new Set();
    db.students.forEach((st) => {
      const b = db.batches.find((x) => x.id === st.batchId);
      if (R() < 0.14) lowAtt.add(st.id);
      b.courseIds.forEach((cid) => {
        const e = { id: id('E', 4), studentId: st.id, courseId: cid, batchId: b.id, enrolledOn: clamp('2026-' + p2(pickMonth() + 1) + '-' + p2(ri(1, 27))) };
        let r = R(); if (st.id === 'RVN-2026-0001') r = cid === 'C01' ? 0.05 : 0.5;
        if (r < 0.3) { e.progress = 100; e.state = 'Completed'; e.completedOn = clamp(RV.addDays(e.enrolledOn, ri(30, 90))); e.score = R() < 0.1 ? ri(42, 58) : ri(62, 96); }
        else if (r < 0.82) { e.progress = ri(8, 92); e.state = 'In Progress'; e.score = R() < 0.7 ? ri(50, 92) : null; }
        else { e.progress = 0; e.state = 'Not Started'; e.score = null; }
        if (st.id === 'RVN-2026-0001' && cid === 'C01') { e.score = 81; e.enrolledOn = '2026-03-04'; e.completedOn = dAgo(9); }
        if (st.id === 'RVN-2026-0001' && cid === 'C04') { e.progress = 60; e.score = 72; }
        db.enrollments.push(e);
      });
    });
    db.batches.forEach((b) => b.courseIds.forEach((cid, ci) => {
      const studs = db.students.filter((x) => x.batchId === b.id);
      const topics = ['Orientation & safety', 'Core concepts', 'Skills lab I', 'Case discussion', 'Skills lab II', 'Revision & checkpoint'];
      for (let k = 0; k < 6; k++) {
        const rec = {};
        studs.forEach((st) => { const e = db.enrollments.find((x) => x.studentId === st.id && x.courseId === cid); if (e.state === 'Not Started' && k > 1) { return; } const pr = lowAtt.has(st.id) ? 0.5 : st.id === 'RVN-2026-0001' ? 0.93 : 0.91; rec[st.id] = { s: R() < pr ? 'P' : 'A', r: '' }; });
        db.sessions.push({ id: id('SS', 3), batchId: b.id, courseId: cid, date: dAgo((6 - k) * 6 + ci * 2 + 1), topic: topics[k], mentorId: b.mentorId, records: rec, geo: { checked: k % 2 === 0, ok: true }, markedBy: b.mentorId });
      }
    }));
    db.sessions.filter((x) => x.courseId === 'C01' && x.records['RVN-2026-0001']).forEach((x, i) => { x.records['RVN-2026-0001'] = { s: i === 3 ? 'A' : 'P', r: '' }; });
    const ravi = db.students[1];
    const rs = db.sessions.find((x) => x.records[ravi.id] && x.records[ravi.id].s === 'A');
    if (rs) db.corrections.push({ id: id('COR', 3), sessionId: rs.id, studentId: ravi.id, reason: 'Medical absence — viral fever (certificate attached)', at: dAgo(2) + 'T10:15', status: 'Pending', note: '' });
    const rs2 = db.sessions.find((x) => x.records['RVN-2026-0001'] && x.records['RVN-2026-0001'].s === 'A' && x.courseId === 'C04');
    if (rs2) db.corrections.push({ id: id('COR', 3), sessionId: rs2.id, studentId: 'RVN-2026-0001', reason: 'Connectivity outage during online session', at: dAgo(4) + 'T18:02', status: 'Approved', note: 'Verified with platform logs.' });
    if (rs2) rs2.records['RVN-2026-0001'] = { s: 'P', r: 'Corrected on approval' };

    /* ---- questions & activities ---- */
    const Q = (cat, type, text, options, answer, marks) => db.questions.push({ id: id('Q', 3), category: cat, type, text, options: options || [], answer, marks: marks || 2 });
    Q('BLS', 'single', 'What is the recommended chest compression rate for adult CPR?', ['60–80 /min', '100–120 /min', '140–160 /min', '30 /min'], '100–120 /min');
    Q('BLS', 'truefalse', 'An AED may be used on a child with appropriate pads.', ['True', 'False'], 'True', 1);
    Q('BLS', 'multiple', 'Select the signs of effective CPR.', ['Chest rises with ventilation', 'Compression depth about 5 cm', 'Pausing 30 s between cycles', 'Full chest recoil'], ['Chest rises with ventilation', 'Compression depth about 5 cm', 'Full chest recoil'], 3);
    Q('BLS', 'fill', 'The compression-to-ventilation ratio for a single rescuer is 30 : ___', [], '2', 1);
    Q('BLS', 'short', 'Name two conditions that should prompt you to stop CPR.', [], '', 4);
    Q('PCA', 'single', 'Normal adult resting pulse range is:', ['40–60', '60–100', '100–140', '120–160'], '60–100');
    Q('PCA', 'truefalse', 'Hand hygiene is required before and after patient contact.', ['True', 'False'], 'True', 1);
    Q('PCA', 'descriptive', 'Describe the steps to safely reposition a bedridden patient.', [], '', 8);
    Q('PCA', 'fill', 'Normal adult respiratory rate is ___ to 20 breaths per minute.', [], '12', 1);
    Q('PHB', 'single', 'Which tube colour is typically used for a CBC?', ['Red', 'Lavender', 'Light blue', 'Green'], 'Lavender');
    Q('PHB', 'multiple', 'Select correct order-of-draw tubes (first group).', ['Blood culture', 'Light blue', 'Lavender', 'Red before light blue'], ['Blood culture', 'Light blue']);
    Q('PHB', 'file', 'Upload a photo of your labelled specimen practical record.', [], '', 6);
    Q('ICS', 'single', 'Which colour bag is used for general infectious biomedical waste?', ['Yellow', 'Black', 'Blue', 'Red'], 'Yellow');
    Q('ICS', 'truefalse', 'Gloves replace the need for hand hygiene.', ['True', 'False'], 'False', 1);
    Q('ICS', 'short', 'List three standard precautions.', [], '', 3);
    Q('EMR', 'single', 'In START triage, which colour denotes immediate priority?', ['Green', 'Yellow', 'Red', 'Black'], 'Red');
    Q('EMR', 'multiple', 'Primary survey elements include:', ['Airway', 'Breathing', 'Circulation', 'Insurance check'], ['Airway', 'Breathing', 'Circulation'], 3);
    Q('EMR', 'descriptive', 'Outline the handover (SBAR) you would give to the receiving ER team.', [], '', 8);
    const qids = (cat) => db.questions.filter((q) => q.category === cat).map((q) => q.id);
    const ACT = [
      ['Assignment', 'C01', 'CPR Practical Record', 'Practical record', 'Off', 0, 100, 50, 'Published', -12],
      ['Assessment', 'C01', 'BLS Theory Examination', '', 'Strict', 30, 100, 60, 'Published', 5],
      ['Quiz', 'C01', 'Module 1 Checkpoint Quiz', '', 'Off', 10, 20, 50, 'Published', 10],
      ['Assignment', 'C02', 'Patient Hygiene Case Write-up', 'Written', 'Off', 0, 50, 50, 'Published', 4],
      ['Assessment', 'C02', 'PCA Mid-term Assessment', '', 'Standard', 45, 100, 60, 'Published', 8],
      ['Quiz', 'C02', 'Vitals Quick Quiz', '', 'Off', 8, 10, 50, 'Published', 2],
      ['Assessment', 'C03', 'Phlebotomy Practical Theory', '', 'Strict', 40, 100, 60, 'Published', 14],
      ['Quiz', 'C03', 'Order-of-Draw Quiz', '', 'Off', 10, 10, 60, 'Draft', 20],
      ['Quiz', 'C04', 'Standard Precautions Quiz', '', 'Off', 10, 10, 60, 'Published', 3],
      ['Assessment', 'C04', 'Infection Control Final', '', 'Standard', 30, 50, 60, 'Published', 12],
      ['Assessment', 'C05', 'EMR Triage Assessment', '', 'Standard', 45, 100, 60, 'Published', 9],
      ['Assignment', 'C05', 'Mock Scene Project Report', 'Project', 'Off', 0, 100, 50, 'Draft', 25]
    ];
    ACT.forEach((a) => {
      const cat = db.courses.find((c) => c.id === a[1]).code; const qs = a[0] === 'Assignment' ? [] : qids(cat).slice(0, a[0] === 'Quiz' ? 3 : 6);
      db.activities.push({ id: id('A', 3), type: a[0], courseId: a[1], title: a[2], subtype: a[3], proctoring: a[4], durationMin: a[5], totalMarks: a[6], passPct: a[7], status: a[8], due: RV.addDays(TODAY, a[9]),
        shuffle: a[0] !== 'Assignment', negMarking: a[0] === 'Assessment' ? 0.25 : 0, lateWindowDays: 3, latePenaltyPct: 10, maxResubmits: 1, gate: a[0] === 'Quiz', questionIds: qs, desc: 'Complete as per the instructions shared in class.' });
    });
    const flagTypes = [['Tab switch', 'Left the exam tab for 12 s'], ['Face not detected', 'No face in frame for 8 s'], ['Multiple faces', '2 faces detected at 00:21:14'], ['Shortcut blocked', 'Ctrl+C attempt blocked']];
    let subN = 0;
    db.activities.filter((a) => a.status === 'Published' && a.type !== 'Assignment').forEach((a) => {
      const enr = db.enrollments.filter((e) => e.courseId === a.courseId && e.state !== 'Not Started').slice(0, 5);
      enr.forEach((e, k) => {
        const autoScore = Math.round((a.totalMarks * ri(45, 95)) / 100); const flagged = a.proctoring !== 'Off' && R() < 0.3;
        const flags = flagged ? [0, 1].slice(0, ri(1, 2)).map(() => { const f = pick(flagTypes); return { at: dAgo(ri(1, 6)) + 'T1' + ri(0, 9) + ':' + p2(ri(0, 59)), type: f[0], detail: f[1] }; }) : [];
        let status = flagged ? 'Flagged – Mentor Review' : k % 3 === 0 ? 'Pending Mentor Review' : 'Result Published';
        const sub = { id: id('SUB', 3), activityId: a.id, studentId: e.studentId, at: dAgo(ri(1, 14)) + 'T1' + ri(0, 9) + ':' + p2(ri(0, 59)), attempt: 1, status, autoScore, manualScore: status === 'Result Published' ? 0 : null, score: status === 'Result Published' ? autoScore : null, flags, remarks: '', answers: {}, late: false };
        db.submissions.push(sub); subN++;
      });
    });
    db.activities.filter((a) => a.type === 'Assignment' && a.status === 'Published').forEach((a) => {
      db.enrollments.filter((e) => e.courseId === a.courseId && e.state !== 'Not Started').slice(0, 4).forEach((e, k) => {
        const st = k === 0 ? 'Returned for Resubmission' : k === 1 ? 'Pending Mentor Review' : 'Result Published';
        db.submissions.push({ id: id('SUB', 3), activityId: a.id, studentId: e.studentId, at: dAgo(ri(2, 12)) + 'T14:' + p2(ri(0, 59)), attempt: 1, status: st, autoScore: 0, manualScore: st === 'Result Published' ? ri(60, 95) : null, score: st === 'Result Published' ? ri(60, 95) : null, flags: [], remarks: st === 'Returned for Resubmission' ? 'Please add the patient consent section and resubmit.' : '', answers: { text: 'Submitted document' }, late: k === 3 });
      });
    });

    /* ---- rate cards ---- */
    [['*', '*', 500, '2026-01-01'], ['I01', 'C02', 650, '2026-03-01'], ['*', 'C05', 750, '2026-06-01'], ['I03', '*', 550, '2026-02-01']].forEach((r) => db.rateCards.push({ id: id('RC', 3), instituteId: r[0], courseId: r[1], rate: r[2], effectiveFrom: r[3], status: 'Active', note: '' }));

    /* ---- certificates / vouchers ---- */
    db.seq['CN-BLS'] = 186;
    const reasonCancel = ['Name spelling error found after issue', 'Duplicate registration identified'];
    db.enrollments.filter((e) => e.state === 'Completed').forEach((e) => {
      const st = db.students.find((x) => x.id === e.studentId); const el = RV.eligibility(e);
      if (!el.ok) { e.certNote = 'Not eligible — ' + el.reasons.join('; '); return; }
      const helix = st.instituteId === 'I06'; const isAnita = st.id === 'RVN-2026-0001' && e.courseId === 'C01';
      let r = R(); let status = isAnita ? 'Issued' : helix ? (r < 0.5 ? 'Pending Admin Approval' : 'Pending Institute Approval') : r < 0.2 ? 'Pending Admin Approval' : r < 0.4 ? 'Pending Institute Approval' : r < 0.5 ? 'Approved for Issue' : r < 0.9 ? 'Issued' : r < 0.95 ? 'Returned for Correction' : 'Issued';
      const c = { id: id('CR', 4), enrollmentId: e.id, studentId: st.id, courseId: e.courseId, instituteId: st.instituteId, batchId: st.batchId, att: el.att, score: el.score, status: 'Pending Admin Approval', createdAt: RV.addDays(e.completedOn || TODAY, 1) + 'T09:00', approvals: { admin: null, institute: null }, log: [] };
      const L = (action, note, by, at) => c.log.push({ at: at || c.createdAt, by, role: by === 'System' ? 'system' : 'user', action, note });
      L('Request created', `Eligibility passed — attendance ${el.att}%, score ${el.score}%`, 'System');
      const instUser = db.users.find((u) => u.role === 'institute' && u.instituteId === st.instituteId);
      if (status !== 'Pending Admin Approval' && status !== 'Returned for Correction') { c.status = 'Pending Institute Approval'; c.approvals.admin = { by: 'U001', name: 'Meera Nair', at: RV.addDays(c.createdAt.slice(0, 10), 1) + 'T11:00' }; L('Admin approved', 'Identity, completion and eligibility verified', 'Meera Nair', c.approvals.admin.at); }
      if (['Approved for Issue', 'Issued'].includes(status)) {
        const inst = db.institutes.find((i) => i.id === st.instituteId); const logo = RV.activeLogo(inst);
        c.status = 'Approved for Issue'; c.approvals.institute = { by: instUser.id, name: instUser.name, at: RV.addDays(c.createdAt.slice(0, 10), 3) + 'T15:30' };
        c.logoSnapshot = JSON.parse(JSON.stringify(logo)); c.lockedRate = RV.rateFor(inst.id, e.courseId); L('Institute approved', `Logo "${logo.label}" captured · payable rate locked at ${RV.money(c.lockedRate)}`, instUser.name, c.approvals.institute.at);
      }
      if (status === 'Returned for Correction') { c.status = status; c.returnNote = 'Student name spelling differs from ID proof'; c.returnedBy = 'Meera Nair'; L('Returned for correction', c.returnNote, 'Meera Nair'); }
      if (status === 'Issued') {
        const course = db.courses.find((x) => x.id === e.courseId); c.certNo = RV.certs.fmtNo(course); if (isAnita) { c.certNo = 'BLS-2026-000187'; }
        c.status = 'Issued'; c.issuedOn = RV.addDays(c.createdAt.slice(0, 10), 3); c.issuedBy = 'Meera Nair';
        c.frozen = { studentName: st.name, courseName: course.name, courseHours: course.hours, instituteName: inst_name(st.instituteId), logo: c.logoSnapshot, template: 'Classic Brass v1', issuedOn: c.issuedOn, att: c.att, score: c.score };
        L('Issued', `Certificate ${c.certNo} issued · design & logo frozen · QR verification enabled`, 'Meera Nair', c.issuedOn + 'T16:00');
        const v = RV.acct.createPayable(c); const vd = RV.addDays(c.issuedOn, 0); v.date = vd; v.due = RV.addDays(vd, 15); v.createdBy = 'System';
        const q = R();
        if (isAnita) { v.status = 'Paid'; }
        if (q > 0.3 || isAnita) { v.status = 'Approved'; v.approvedBy = 'Sunil Pillai'; v.approvedOn = RV.addDays(vd, 1); }
        if (q > 0.55 || isAnita) { const pd = RV.addDays(vd, 5) > TODAY ? TODAY : RV.addDays(vd, 5); const tds = Math.round(v.amount * 0.1); const sv = RV.acct.post({ type: 'Settlement', instituteId: v.instituteId, certId: c.id, refVoucherId: v.id, amount: v.amount, tax: tds, net: v.amount - tds, dir: 'Dr', date: pd, mode: pick(['NEFT', 'IMPS', 'Cheque']), bankRef: 'UTR' + ri(100000000, 999999999), narration: 'Settlement of ' + v.id, createdBy: 'Sunil Pillai' }); v.status = 'Paid'; v.settledBy = sv.id; v.paidOn = pd; }
        if (!isAnita && status === 'Issued' && R() < 0.07) { c.status = 'Cancelled'; c.cancelReason = pick(reasonCancel); L('Cancelled', c.cancelReason, 'Meera Nair'); RV.acct.reverse(v, 'Certificate ' + c.certNo + ' cancelled: ' + c.cancelReason, true); }
      } else c.status = status === 'Issued' ? c.status : c.status;
      db.certificates.push(c); e.certNote = 'Eligible — certificate request ' + c.id + ' created';
    });
    function inst_name(iid) { return db.institutes.find((i) => i.id === iid).name; }

    /* ---- enquiries ---- */
    const ENQ = ['Aarav Malhotra', 'Bhavya Krishnan', 'Chetan Pawar', 'Disha Menon', 'Eshan Kapoor', 'Farah Sheikh', 'Gopal Rao', 'Harini Subramanian', 'Irfan Ali', 'Janaki Raman', 'Kunal Mehta', 'Leena Thomas', 'Mohit Saxena', 'Nisha George', 'Om Prakash', 'Pallavi Desai', 'Qadir Hussain', 'Rekha Nambiar', 'Sahil Arora', 'Tara Fernandes', 'Uday Shankar', 'Vidya Hegde', 'Waseem Akram', 'Yamini Rao', 'Zoya Kazmi', 'Abhay Kulkarni'];
    const STG = ['New', 'New', 'New', 'Contacted', 'Contacted', 'Contacted', 'Counselling', 'Counselling', 'Application', 'Application', 'Enrolled', 'Not Converted'];
    const SRC = ['Website', 'Walk-in', 'Referral', 'Social Media', 'Campaign', 'Call'];
    ENQ.forEach((n, i) => {
      const stage = STG[i % STG.length];
      db.enquiries.push({ id: id('L', 3), name: n, mobile: '9' + ri(100000000, 999999999), email: n.toLowerCase().replace(/ /g, '.') + '@mail.com', courseId: 'C0' + ri(1, 5), instituteId: pick(db.institutes).id, source: pick(SRC),
        counsellorId: i % 2 ? 'U007' : 'U005', stage, nextFollowUp: stage === 'Enrolled' || stage === 'Not Converted' ? '' : RV.addDays(TODAY, ri(-3, 6)), notes: pick(['Interested in weekend batch', 'Parent will visit campus', 'Asked about fee instalments', 'Wants blended mode', 'Needs scholarship info']),
        createdOn: dAgo(ri(1, 40)), history: [{ at: dAgo(ri(1, 9)) + 'T11:00', by: i % 2 ? 'Neha Kulkarni' : 'Rohit Verma', text: 'Enquiry captured from ' + pick(SRC) }], convertedStudentId: null, reason: stage === 'Not Converted' ? 'Chose a different institute' : '' });
    });

    /* ---- appointments ---- */
    const APT = [['Counselling', 'U005'], ['Counselling', 'U007']];
    for (let i = 0; i < 16; i++) {
      const a = APT[i % APT.length]; const off = ri(-9, 14); const enq = a[0] === 'Counselling' ? db.enquiries[i % db.enquiries.length] : null; const stu = a[0] === 'Mentor Review' ? db.students[(i * 3) % db.students.length] : null;
      db.appointments.push({ id: id('AP', 3), type: a[0], title: enq ? enq.name : stu ? stu.name : a[0] === 'Orientation' ? 'Batch 2026-B orientation' : 'Campus visit — ' + pick(db.institutes).name, enquiryId: enq ? enq.id : '', studentId: stu ? stu.id : '', hostId: a[1],
        date: RV.addDays(TODAY, off), time: pick(['09:30', '10:30', '11:30', '14:00', '15:30', '16:30']), duration: pick([30, 45, 60]), mode: pick(['In person', 'Phone', 'Video']), location: pick(['Counselling Room 2', 'Main Campus', 'Google Meet', 'Phone']),
        status: off < -1 ? pick(['Completed', 'Completed', 'No-show', 'Cancelled']) : 'Scheduled', notes: '', rescheduled: i % 5 === 0 ? 1 : 0 });
    }

    /* ---- calls & follow-ups ---- */
    for (let i = 0; i < 22; i++) {
      const en = db.enquiries[i % db.enquiries.length]; const missed = i % 6 === 0; const dir = missed ? 'Missed' : i % 4 === 0 ? 'Inbound' : 'Outbound';
      db.calls.push({ id: id('CL', 3), at: dAgo(ri(0, 12)) + 'T' + p2(ri(9, 17)) + ':' + p2(ri(0, 59)), direction: dir, name: en.name, mobile: en.mobile, enquiryId: en.id, agentId: i % 2 ? 'U007' : 'U005',
        duration: missed ? 0 : ri(40, 480), outcome: missed ? 'Missed' : pick(['Interested', 'Callback requested', 'Not reachable', 'Appointment booked', 'Not interested', 'Interested']), notes: missed ? '' : pick(['Shared fee structure', 'Will confirm by Friday', 'Asked for brochure', 'Voicemail left']),
        recording: missed ? '' : 'REC-' + ri(10000, 99999) + '.mp3', recovered: missed ? i % 12 === 0 : true });
    }
    [['Enquiry', db.enquiries[2], 'Application documents pending', 'Incomplete enrollment'], ['Enquiry', db.enquiries[5], 'Reminder from counselling appointment', 'Appointment'], ['Student', db.students[4], 'Attendance dropped below 75%', 'Low attendance'], ['Enquiry', db.enquiries[8], 'Callback requested by parent', 'Manual']].forEach((f) =>
      db.followups.push({ id: id('FU', 3), kind: f[0], refId: f[1].id, name: f[1].name, mobile: f[1].mobile, reason: f[2], source: f[3], due: RV.addDays(TODAY, ri(-2, 3)), status: 'Open', agentId: 'U005' }));

    db.crmSeed2 = true;

    /* ---- chat ---- */
    const M = (ch, uid, text, ago, extra) => db.messages.push(Object.assign({ id: id('M', 4), ch, userId: uid, text, at: dAgo(Math.floor(ago / 24)) + 'T' + p2(10 + (ago % 8)) + ':' + p2((ago * 7) % 60), hidden: false, deleted: false, reports: [] }, extra || {}));
    M('announce', 'U001', 'Welcome to the 2026-27 academic year! Please keep your profile photo updated — it is used for exam ID verification.', 70);
    M('announce', 'U001', 'Reminder: Strict-proctored exams need a working webcam and whole-screen sharing. Run the pre-flight check the day before.', 20);
    M('course:C01', 'U003', 'Hello BLS learners — the CPR practical record is due this week. Upload clear photos of your signed checklist.', 30);
    M('course:C01', 'U004', 'Sir, can we submit the record as a single PDF?', 28);
    M('course:C01', 'U003', '@Anita Rao yes, a single PDF under 5 MB is fine.', 27);
    M('batch:B01', 'U003', 'Skills lab II is on Thursday. Please wear scrubs and carry your ID card.', 12);
    M('batch:B01', 'U-RVN-2026-0002', 'Can someone share the notes from the last session?', 10);
    M('batch:B01', 'U004', 'I have uploaded them here — check the Course channel.', 9);
    M('inst:I01', 'U002', 'Institute notice: Lotus logo refresh approved — new certificates will carry the updated mark.', 40);
    M('inst:I01', 'U004', 'Thank you for the update!', 38);
    M('batch:B01', 'U-RVN-2026-0003', 'This is spam, buy followers now!!', 6, { reports: [{ by: 'U004', reason: 'Spam', at: dAgo(0) + 'T09:10' }] });

    /* ---- activity feed, audit, notifications (curated) ---- */
    db.feed = []; db.notifications = [];
    const ev = [
      ['certificate', 'Admin approved certificate for Divya Nair; awaiting Lotus Institute', ['admin', 'institute'], 'I01', null, 3],
      ['enrollment', 'Batch CRH 2026-B enrolled in Infection Control & Safety (4 students)', ['admin', 'institute', 'mentor'], 'I02', null, 5],
      ['attendance', 'Arjun Sharma marked 4 of 5 present — BLS, LTS 2026-A', ['admin', 'institute', 'mentor'], 'I01', null, 8],
      ['payout', 'Payout V-0012 of ₹450 recorded for Banyan Skills College', ['admin', 'finance', 'institute'], 'I03', null, 14],
      ['enquiry', 'New website enquiry: Aarav Malhotra — Basic Life Support', ['admin', 'telecaller'], null, null, 20],
      ['certificate', 'Certificate BLS-2026-000187 issued to Anita Rao', ['admin', 'institute', 'mentor', 'student', 'finance'], 'I01', 'RVN-2026-0001', 30],
      ['voucher', 'Payable V-0001 (₹500) created for Lotus Institute of Health Sciences', ['admin', 'finance', 'institute'], 'I01', null, 31],
      ['logo', 'Meridian Institute of Care uploaded a new logo — pending approval', ['admin'], 'I04', null, 46],
      ['enrollment', 'Anita Rao enrolled in Infection Control & Safety', ['admin', 'institute', 'mentor', 'student'], 'I01', 'RVN-2026-0001', 60],
      ['appointment', 'Counselling appointment completed for Farah Sheikh', ['admin', 'telecaller'], null, null, 75]
    ];
    ev.forEach((e) => db.feed.push({ id: id('F', 5), at: dAgo(Math.floor(e[5] / 24)) + 'T' + p2(8 + (e[5] % 10)) + ':' + p2((e[5] * 3) % 60), type: e[0], text: e[1], roles: e[2], instituteId: e[3] || undefined, studentId: e[4] || undefined }));
    db.feed.sort((a, b) => (a.at < b.at ? 1 : -1));
    const nt = (ev2, roles, title, text, link, extra) => db.notifications.push(Object.assign({ id: id('N', 5), ev: ev2, at: dAgo(0) + 'T0' + ri(7, 9) + ':' + p2(ri(0, 59)), read: [], roles, title, text, link }, extra || {}));
    const pend = db.certificates.filter((c) => c.status === 'Pending Admin Approval').length;
    nt('cert_eligible', ['admin'], 'Certificates awaiting Admin approval', pend + ' request(s) are waiting for first-stage review.', '#/certificates');
    nt('admin_approved', ['institute'], 'Admin approved — your action is pending', 'Review certificate requests for your students.', '#/certificates', { instituteId: 'I01' });
    nt('logo_pending', ['admin'], 'Institute logo awaiting approval', 'Meridian Institute of Care and Helix Paramedical Academy have pending logos.', '#/institutes');
    nt('payable_created', ['finance'], 'Payables awaiting finance approval', 'Open Accounts → Payables to approve.', '#/accounts');
    nt('correction_request', ['mentor'], 'Attendance correction requested', 'A student has submitted a correction request.', '#/attendance');
    nt('enquiry_new', ['telecaller', 'admin'], 'New admission enquiries', 'Several enquiries need first contact today.', '#/enquiries');
    nt('cert_issued', ['student'], 'Certificate issued', 'BLS-2026-000187 is ready to download.', '#/certificates', { studentId: 'RVN-2026-0001' });
    nt('task_due', ['student'], 'Task due soon', 'BLS Theory Examination closes in 5 days.', '#/courses', { studentId: 'RVN-2026-0001' });
    db.audit = [{ id: 'AU00001', at: dAgo(1) + 'T10:00', userId: 'U001', user: 'Meera Nair', role: 'admin', module: 'admin', action: 'Settings updated', text: 'Minimum attendance set to 75%, minimum score 60%' }];
    db.users.forEach((u, i) => { if (u.status === 'Active' && i % 2 === 0) u.last = RV.addDays(TODAY, -(i % 6)) + 'T' + p2(9 + (i % 8)) + ':' + p2((i * 7) % 60); u.mobile = u.mobile || '9' + String(100000000 + (RV.hash(u.id) % 899999999)); });
    return db;
  };
})();
