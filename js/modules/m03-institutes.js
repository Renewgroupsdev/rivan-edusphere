/* Module 3 — Institute Management (registry, logo governance, geofence) */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  RV.dist = (la1, ln1, la2, ln2) => { const R = 6371000, r = Math.PI / 180; const dA = (la2 - la1) * r, dL = (ln2 - ln1) * r; const a = Math.sin(dA / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dL / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(a))); };
  const nextInstId = () => 'I' + String(RV.db.institutes.reduce((m, i) => Math.max(m, parseInt(String(i.id).replace(/\D/g, ''), 10) || 0), 0) + 1).padStart(2, '0');
  const codeFor = (name) => {
    const taken = RV.db.institutes.map((i) => i.code);
    const base = String(name).split(',')[0].split(/\s+/).filter((w) => w && !/^(of|the|and|&)$/i.test(w)).map((w) => w[0]).join('').toUpperCase().slice(0, 4) || 'ORG';
    let c = base, n = 2; while (taken.includes(c)) c = base + n++; return c;
  };
  const logoState = (i) => { const a = RV.activeLogo(i); const p = i.logos.some((l) => l.status === 'Pending'); return a ? (p ? 'Approved · change pending' : 'Approved') : p ? 'Pending' : 'No logo'; };
  const logoTone = (t) => (t === 'Approved' ? 'green' : t === 'No logo' ? 'red' : 'amber');
  const own = (i) => RV.role() === 'admin' || (RV.role() === 'institute' && RV.me().instituteId === i.id);

  function logoDecision(inst, logo, act, done) {
    if (act === 'approve') {
      inst.logos.forEach((l) => (l.active = false)); logo.status = 'Approved'; logo.active = true; logo.reviewedBy = RV.me().name; logo.reviewedOn = RV.today();
      RV.notify('logo_decided', { roles: ['institute'], instituteId: inst.id, title: 'Logo approved', text: `"${logo.label}" is now the active certificate logo.`, link: '#/institutes' });
      RV.audit('institutes', 'Logo approved', `${inst.code}: ${logo.label}`); RV.save(); UI.toast('Logo approved and set active. Only newly approved certificates will use it.'); done();
    } else if (act === 'activate') {
      inst.logos.forEach((l) => (l.active = false)); logo.active = true; RV.audit('institutes', 'Logo activated', `${inst.code}: ${logo.label}`); RV.save(); UI.toast('Logo set as the active certificate logo.'); done();
    } else UI.note({ title: 'Reject logo', text: `Reject “${esc(logo.label)}” for ${esc(inst.name)}?`, label: 'Reason', confirm: 'Reject logo', tone: 'danger' }).then((n) => {
      if (!n) return; logo.status = 'Rejected'; logo.active = false; logo.reason = n; logo.reviewedBy = RV.me().name;
      RV.notify('logo_decided', { roles: ['institute'], instituteId: inst.id, title: 'Logo rejected', text: `"${logo.label}": ${n}`, link: '#/institutes' }); RV.audit('institutes', 'Logo rejected', `${inst.code}: ${n}`); RV.save(); UI.toast('Logo rejected.', 'warn'); done();
    });
  }

  function uploadLogo(inst, done) {
    UI.formModal({ title: 'Upload institute logo', subtitle: 'New logos stay Pending until Platform Admin approves them.', size: 'sm', submit: 'Submit for approval',
      fields: [{ key: 'label', label: 'Logo label', required: true, placeholder: 'e.g. 2027 refreshed mark' }, { key: 'dataUrl', label: 'Logo image', type: 'file', hint: 'PNG/JPG/SVG, max 400 KB — or leave empty to generate a monogram.' }, { key: 'text', label: 'Monogram text (if no image)', placeholder: inst.code }, { key: 'color', label: 'Monogram colour', type: 'color' }],
      values: { color: '#1768c4', text: inst.code.slice(0, 3) },
      onSubmit: (v) => {
        inst.logos.push({ id: inst.id + '-L' + (inst.logos.length + 1) + Date.now().toString(36), label: v.label, dataUrl: v.dataUrl || null, text: (v.text || inst.code).slice(0, 3).toUpperCase(), color: v.color, status: 'Pending', active: false, at: RV.stamp() });
        RV.notify('logo_pending', { roles: ['admin'], instituteId: inst.id, title: 'Logo awaiting approval', text: `${inst.name} uploaded “${v.label}”.`, link: '#/institutes' });
        RV.feed('logo', `${inst.name} uploaded a new logo — pending approval`, { roles: ['admin'], instituteId: inst.id }); RV.audit('institutes', 'Logo uploaded', `${inst.code}: ${v.label}`); RV.save(); UI.toast('Logo submitted — pending Admin approval.'); done();
      } });
  }

  function geoPanel(i) {
    return `<div class="geo"><svg viewBox="0 0 220 150" class="geo-svg"><defs><pattern id="gp" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#dce4f0"/></pattern></defs><rect width="220" height="150" fill="url(#gp)" rx="12"/><circle cx="110" cy="75" r="52" fill="rgba(23,104,196,.12)" stroke="#1768c4" stroke-dasharray="5 4"/><circle cx="110" cy="75" r="6" fill="#c9a45c"/><text x="110" y="145" text-anchor="middle" font-size="10" fill="#5b6b85">Geofence radius ${i.radius} m</text></svg>
      <div><div class="sec-t" style="margin-top:0">Test attendance check-in</div><div class="geo-form"><input type="number" step="0.0001" id="g-lat" value="${i.lat}"><input type="number" step="0.0001" id="g-lng" value="${i.lng}"><button class="btn ghost sm" id="g-test">Validate</button></div><div id="g-out" class="geo-out">Enter a GPS point to check against ${esc(i.name)}.</div></div></div>`;
  }

  function detail(inst, dv) {
    const refresh = () => { dv.refresh(); m.close(); setTimeout(() => detail(inst, dv), 120); };
    const students = RV.db.students.filter((s) => s.instituteId === inst.id).length; const certs = RV.db.certificates.filter((c) => c.instituteId === inst.id && c.status === 'Issued').length;
    const isAdmin = RV.role() === 'admin'; const canUp = own(inst) && RV.can('institutes', 'edit');
    const m = UI.modal({ title: esc(inst.name), subtitle: `${esc(inst.id)} · ${esc(inst.code)} · ${esc(inst.regNo)}`, size: 'lg',
      body: `<div class="inst-head">${RV.logoHtml(RV.activeLogo(inst), 64)}<div>${UI.badge(inst.status)} ${UI.badge(logoState(inst), logoTone(logoState(inst)))}<p class="muted" style="margin-top:6px">${students} students · ${certs} certificates issued</p></div></div>
      <div class="sec-t">Registry</div>${UI.kv([['Primary contact', esc(inst.contactName)], ['Phone', esc(inst.phone)], ['Email', esc(inst.email)], ['Profile', esc(inst.profile || '—')], ['Address', esc(inst.address)], ['GPS coordinates', `${inst.lat}, ${inst.lng}`], ['Attendance radius', inst.radius + ' m']])}
      <div class="sec-t">Controlled logo governance <span class="pill brass">only Approved + Active logos print on certificates</span></div>
      <div class="logo-list">${inst.logos.slice().reverse().map((l) => `<div class="logo-row">${RV.logoHtml(l, 46)}<div class="lr-m"><b>${esc(l.label)}</b><small>Uploaded ${RV.fmtDate(l.at)}${l.reviewedBy ? ' · reviewed by ' + esc(l.reviewedBy) : ''}${l.reason ? ' · ' + esc(l.reason) : ''}</small></div>${UI.badge(l.status)}${l.active ? UI.badge('Active on certificates', 'green') : ''}
        <div class="lr-a">${isAdmin && l.status === 'Pending' ? `<button class="btn success sm" data-lg="${l.id}" data-a="approve">Approve</button><button class="btn soft-danger sm" data-lg="${l.id}" data-a="reject">Reject</button>` : ''}${isAdmin && l.status === 'Approved' && !l.active ? `<button class="btn ghost sm" data-lg="${l.id}" data-a="activate">Set active</button>` : ''}</div></div>`).join('') || '<p class="muted">No logo uploaded yet.</p>'}</div>
      <p class="hint-line">${ic('lock', 14)} Certificates already issued keep the logo captured at issue — new approvals never alter history.</p>
      <div class="sec-t">Geolocation & geofencing</div>${geoPanel(inst)}`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(canUp ? [{ label: 'Upload new logo', cls: 'brass', icon: 'upload', close: false, onClick: () => { uploadLogo(inst, refresh); return false; } }] : []),
      onMount: (api) => {
        api.body.addEventListener('click', (e) => { const b = e.target.closest('[data-lg]'); if (b) logoDecision(inst, inst.logos.find((l) => l.id === b.dataset.lg), b.dataset.a, refresh); if (e.target.closest('#g-test')) { const la = +RV.$('#g-lat', api.body).value, ln = +RV.$('#g-lng', api.body).value; const d = RV.dist(inst.lat, inst.lng, la, ln); const ok = d <= inst.radius; RV.$('#g-out', api.body).innerHTML = `${UI.badge(ok ? 'Inside geofence' : 'Outside geofence')} <b>${d} m</b> from campus centre (limit ${inst.radius} m) — attendance ${ok ? 'can be marked' : 'would be rejected'}.`; } });
      } });
  }

  function pendingReview(dv) {
    const rows = []; RV.db.institutes.forEach((i) => i.logos.filter((l) => l.status === 'Pending').forEach((l) => rows.push([i, l])));
    const m = UI.modal({ title: 'Pending logo approvals', subtitle: rows.length + ' logo(s) waiting for Platform Admin', size: 'md',
      body: rows.length ? rows.map(([i, l]) => `<div class="logo-row">${RV.logoHtml(l, 46)}<div class="lr-m"><b>${esc(l.label)}</b><small>${esc(i.name)} · ${RV.fmtDate(l.at)}</small></div><div class="lr-a"><button class="btn success sm" data-i="${i.id}" data-l="${l.id}" data-a="approve">Approve</button><button class="btn soft-danger sm" data-i="${i.id}" data-l="${l.id}" data-a="reject">Reject</button></div></div>`).join('') : UI.empty('check', 'No pending logos', 'All logo submissions have been reviewed.'),
      onMount: (api) => api.body.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (!b) return; const i = RV.get('institutes', b.dataset.i); logoDecision(i, i.logos.find((l) => l.id === b.dataset.l), b.dataset.a, () => { api.close(); dv.refresh(); pendingReview(dv); }); }) });
  }

  RV.modules.institutes = {
    render(host) {
      const u = RV.me(); const pend = RV.db.institutes.reduce((a, i) => a + i.logos.filter((l) => l.status === 'Pending').length, 0);
      host.innerHTML = UI.head({ num: 3, group: 'Academic Core', title: 'Institute Management', sub: 'Partner registry, controlled logo governance and GPS geofencing for attendance.', actions: UI.scopeNote() }) +
        UI.flow(['Register institute', 'Upload logo → Pending', 'Admin approves', 'Active logo prints on certificates'], -1, 'Logo workflow') + '<div id="dv"></div>';
      UI.dataView(RV.$('#dv', host), {
        mod: 'institutes', entity: 'institutes', noun: 'institute', idPrefix: 'I', idPad: 2, addLabel: 'Add institute', exportName: 'institutes', searchPlaceholder: 'Search name, code, city, contact…', sort: 'name',
        rows: () => RV.vis.institutes(), search: (i) => [i.name, i.code, i.city, i.contactName, i.regNo].join(' '),
        banner: u.role === 'admin' && pend ? `${ic('alert', 16)} <b>${pend}</b> institute logo(s) are waiting for your approval. <button class="link-btn" id="rv-pend">Review now</button>` : '',
        filters: [{ key: 'status', label: 'Status', all: 'Any status', options: () => RV.opt.list(['Active', 'Inactive']), match: (i, v) => i.status === v },
          { key: 'logo', label: 'Logo state', all: 'Any logo state', options: () => RV.opt.list(['Approved', 'Approved · change pending', 'Pending', 'No logo']), match: (i, v) => logoState(i) === v }],
        columns: [
          { key: 'name', label: 'Institute', sort: (i) => i.name, render: (i) => `<div class="person">${RV.logoHtml(RV.activeLogo(i), 40)}<div><b>${esc(i.name)}</b><small>${esc(i.id)} · ${esc(i.code)} · ${esc(i.regNo)}</small></div></div>`, text: (i) => i.name },
          { key: 'contactName', label: 'Primary contact', render: (i) => `${esc(i.contactName)}<small class="sub">${esc(i.phone)}</small>`, text: (i) => i.contactName + ' ' + i.phone },
          { key: 'city', label: 'Location', render: (i) => `${ic('pin', 13)} ${esc(i.city)}<small class="sub">${i.lat}, ${i.lng} · r=${i.radius}m</small>`, text: (i) => i.city },
          { key: 'students', label: 'Students', cls: 'num', sort: (i) => RV.db.students.filter((s) => s.instituteId === i.id).length, render: (i) => RV.db.students.filter((s) => s.instituteId === i.id).length, text: (i) => RV.db.students.filter((s) => s.instituteId === i.id).length },
          { key: 'logo', label: 'Logo', render: (i) => UI.badge(logoState(i), logoTone(logoState(i))), text: (i) => logoState(i) },
          { key: 'status', label: 'Status', render: (i) => UI.badge(i.status), text: (i) => i.status }],
        onOpen: (i, dv) => detail(i, dv), canEditRow: own,
        beforeDelete: (i) => (RV.db.students.some((s) => s.instituteId === i.id) ? 'Institute has linked students — set it to Inactive instead of deleting.' : ''),
        form: { size: 'lg', intro: '<div class="muted id-note">' + ic('lock', 14) + '<span style="flex:1;min-width:0">A unique <b>Institute ID</b> and <b>code</b> are generated automatically when you save, and cannot be changed afterwards. The code is used to build student IDs.</span></div>', defaults: () => ({ status: 'Active', radius: 200, lat: 12.97, lng: 77.59 }),
          fields: (rec) => [{ type: 'section', label: 'Registry' }, { key: 'name', label: 'Institute name', required: true, span: 2 }, { key: 'regNo', label: 'Legal registration no.', required: true },
            { type: 'section', label: 'Primary contact' }, { key: 'contactName', label: 'Contact person', required: true }, { key: 'phone', label: 'Phone', type: 'tel', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], noBlank: true },
            { key: 'profile', label: 'Institute profile', type: 'textarea', span: 2, rows: 3, hint: 'Short description shown on the details page' }, ...(rec ? [] : [{ key: 'logoFile', label: 'Logo', type: 'file', span: 2, hint: 'Optional — a logo uploaded by Admin is approved immediately; others go for approval' }]),
            { type: 'section', label: 'Location & geofence' }, { key: 'address', label: 'Address', span: 2 }, { key: 'city', label: 'City' }, { key: 'radius', label: 'Attendance radius (m)', type: 'number', min: 10, max: 5000 }, { key: 'lat', label: 'Latitude', type: 'number', step: 'any', min: -90, max: 90 }, { key: 'lng', label: 'Longitude', type: 'number', step: 'any', min: -180, max: 180 }],
          validate: (v, rec) => (RV.db.institutes.some((i) => i.name.trim().toLowerCase() === v.name.trim().toLowerCase() && (!rec || i.id !== rec.id)) ? 'An institute with this name already exists.' : ''),
          save: (v, rec) => { const lf = v.logoFile; delete v.logoFile; v.name = v.name.trim(); if (rec) { Object.assign(rec, v); return rec; } const r = Object.assign({ id: nextInstId(), code: codeFor(v.name), logos: [], createdOn: RV.today() }, v); RV.db.institutes.push(r); if (lf) r.logos.push({ id: r.id + '-L1', label: 'Primary mark', dataUrl: lf, text: r.code.slice(0, 3), color: '#1768c4', status: RV.role() === 'admin' ? 'Approved' : 'Pending', active: RV.role() === 'admin', at: RV.stamp(), reviewedBy: RV.role() === 'admin' ? RV.me().name : undefined }); return r; } },
        toolbar: [{ label: 'Review pending logos', icon: 'flag', perm: () => u.role === 'admin', run: (dv) => pendingReview(dv) }]
      });
      const pb = RV.$('#rv-pend', host); if (pb) pb.onclick = () => pendingReview({ refresh: () => RV.rerender() });
    }
  };
})();
