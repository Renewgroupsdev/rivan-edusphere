/* Rivan EduSphere POC — option lists for selects & filters (all role-scoped) */
(function () {
  'use strict';
  const RV = window.RV;
  const o = (arr, v, l) => arr.map((x) => ({ v: typeof v === 'function' ? v(x) : x[v], l: typeof l === 'function' ? l(x) : x[l] }));
  RV.opt = {
    institutes: () => o(RV.vis.institutes(), 'id', 'name'),
    allInstitutes: () => o(RV.db.institutes, 'id', 'name'),
    batches: (inst) => o(RV.vis.batches().filter((b) => !inst || RV.batchIn(b, inst)), 'id', 'name'),
    allBatches: (inst) => o(RV.db.batches.filter((b) => !inst || RV.batchIn(b, inst)), 'id', 'name'),
    courses: () => o(RV.vis.courses(), 'id', (c) => c.code + ' · ' + c.name),
    allCourses: (pub) => o(RV.db.courses.filter((c) => !pub || c.status === 'Published'), 'id', (c) => c.code + ' · ' + c.name),
    students: () => o(RV.vis.students(), 'id', (s) => s.name + ' (' + s.id.slice(-4) + ')'),
    users: (role) => o(RV.db.users.filter((u) => !role || [].concat(role).includes(u.role)), 'id', 'name'),
    list: (a) => a.map((x) => ({ v: x, l: x }))
  };
  RV.monthLabel = (i) => RV.MON[i];
})();
