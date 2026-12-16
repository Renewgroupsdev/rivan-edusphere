/* Certificate settings — design, wording, logos, signature, photo & QR, numbering & eligibility, with live preview. */
(function () {
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const LAYOUTS = ['Classic', 'Modern', 'Minimal', 'Elegant', 'Corporate', 'Royal'];
  const TYPES = ['Completion', 'Participation', 'Achievement', 'Merit'];
  const ACCENTS = ['#B8892B', '#0E7A4E', '#1868B0', '#7B3FA0', '#B42318', '#C4620A', '#0E7490', '#475467'];
  const POS = [['top-left', 'Top left'], ['top-center', 'Top centre'], ['top-right', 'Top right'], ['left', 'Above name · left'], ['center', 'Above name · centre'], ['right', 'Above name · right']];
  const MAXB = 150 * 1024;
  const TABS = [['design', 'Design', 'layout'], ['wording', 'Wording', 'edit'], ['logos', 'Logos', 'layers'], ['signature', 'Signature', 'edit'], ['extras', 'Photo & QR', 'camera'], ['numbering', 'Numbering', 'hash']];

  function render(panel) {
    const S = RV.db.settings; const M = JSON.parse(JSON.stringify(RV.certCfg())); const N = { certFormat: S.certFormat, minAttendance: S.minAttendance, minScore: S.minScore };
    let tab = 'design';
    const sample = () => { const st = RV.db.students.find((x) => x.photo) || RV.db.students[0]; const c = RV.db.courses[0];
      const no = N.certFormat.replace('{CODE}', c.code).replace('{YYYY}', new Date().getFullYear()).replace(/\{(#+)\}/, (m, h) => '1'.padStart(h.length, '0'));
      return { id: 'PREVIEW', studentId: st.id, courseId: c.id, instituteId: st.instituteId, att: 92, score: 86, certNo: no, status: 'Issued', logoSnapshot: RV.activeLogo(RV.get('institutes', st.instituteId)) }; };
    const prev = () => { const h = RV.$('#cs-prev', panel); if (h) h.innerHTML = RV.certArt(sample(), M).replace(/\bwm\b/g, 'wm'); };
    const file = (inp, cb) => { const f = inp.files && inp.files[0]; if (!f) return; if (!/^image\/(png|jpeg)$/.test(f.type)) { UI.toast('Use a PNG or JPEG image.', 'err'); return; } if (f.size > MAXB) { UI.toast('Image must be 150 KB or smaller.', 'err'); return; } const r = new FileReader(); r.onload = () => cb(String(r.result)); r.readAsDataURL(f); };
    const sw = (label, key, on, hint) => `<label class="cs-switch"><input type="checkbox" data-k="${key}" ${on ? 'checked' : ''}><span class="track"></span><span class="txt"><b>${label}</b><small>${hint}</small></span></label>`;
    const posSel = (key, val) => `<select data-k="${key}">${['left', 'center', 'right'].map((p) => `<option value="${p}" ${val === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select>`;
    const sec = {
      design: () => `<div class="field"><label>Layout</label><div class="cs-layouts">${LAYOUTS.map((l) => `<button type="button" class="cs-layout ${M.template === l ? 'on' : ''}" data-layout="${l}"><span class="mini ct-${l.toLowerCase()}" style="--ca:${esc(M.accent)}"><i></i><i></i><i></i></span><b>${l}</b></button>`).join('')}</div></div>
        <div class="field"><label>Accent colour</label><div class="cs-colors">${ACCENTS.map((c) => `<button type="button" class="sw ${M.accent.toLowerCase() === c.toLowerCase() ? 'on' : ''}" style="background:${c}" data-accent="${c}" aria-label="${c}"></button>`).join('')}<label class="sw custom" title="Any colour"><input type="color" data-k="accent" value="${esc(M.accent)}"></label></div></div>`,
      wording: () => `<div class="cs-grid"><div class="field"><label>Certificate type</label><select data-k="type">${TYPES.map((t) => `<option ${M.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Title <i>*</i></label><input data-k="title" maxlength="120" value="${esc(M.title)}"></div></div>
        <div class="field"><label>Wording</label><textarea data-k="body" rows="4" maxlength="1000">${esc(M.body)}</textarea><small class="hint">Placeholders: {student} {course} {score} {date} {no}</small></div>`,
      logos: () => `${sw('Institute logo', 'showLogo', M.showLogo !== false, 'The logo of the learner’s institute (or the image below).')}
        <div class="cs-grid"><div class="field"><label>Institute logo position</label>${posSel('logoPos', M.logoPos)}</div>
        <div class="field"><label>Replace institute logo</label><div class="cs-up-row">${M.logoImage ? `<img class="cs-thumb" src="${M.logoImage}" alt=""><button type="button" class="link-btn" data-clr="logoImage">${ic('trash', 14)} Remove</button>` : '<span class="muted">Using institute logo</span>'}<label class="btn ghost sm cs-up">${ic('upload', 14)} Upload<input type="file" hidden accept="image/png,image/jpeg" data-up="logoImage"></label></div></div></div>
        <div class="sec-t">Extra logos</div>${M.logos.map((l, i) => `<div class="cs-logo-row"><img class="cs-thumb" src="${l.image}" alt=""><select data-lp="${i}">${['left', 'center', 'right'].map((p) => `<option value="${p}" ${l.position === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select><button type="button" class="link-btn" data-lrm="${i}">${ic('trash', 14)} Remove</button></div>`).join('') || '<p class="muted">No extra logos.</p>'}
        <label class="btn ghost sm cs-up">${ic('plus', 14)} Add logo<input type="file" hidden accept="image/png,image/jpeg" data-up="addLogo"></label><small class="hint">PNG or JPEG, 150 KB or smaller.</small>`,
      signature: () => `<div class="cs-grid"><div class="field"><label>Signature name</label><input data-k="sigName" maxlength="80" value="${esc(M.sigName)}"></div><div class="field"><label>Designation</label><input data-k="sigRole" maxlength="80" value="${esc(M.sigRole)}"></div></div>
        <div class="field"><label>Signature image</label><div class="cs-up-row">${M.sigImage ? `<img class="cs-sig" src="${M.sigImage}" alt=""><button type="button" class="link-btn" data-clr="sigImage">${ic('trash', 14)} Remove</button>` : '<span class="muted">No signature image</span>'}<label class="btn ghost sm cs-up">${ic('upload', 14)} ${M.sigImage ? 'Replace' : 'Upload'}<input type="file" hidden accept="image/png,image/jpeg" data-up="sigImage"></label></div><small class="hint">Optional. PNG or JPEG, 150 KB or smaller.</small></div>`,
      extras: () => `${sw('Student’s photo', 'showProfile', M.showProfile, 'Their picture, or initials when there is none.')}
        ${M.showProfile ? `<div class="field"><label>Photo position</label><div class="cs-pos">${POS.map(([v, l]) => `<button type="button" class="${M.profilePos === v ? 'on' : ''}" data-pos="${v}">${l}</button>`).join('')}</div><div class="cs-shape"><button type="button" class="${M.profileShape !== 'square' ? 'on' : ''}" data-shape="round">Round</button><button type="button" class="${M.profileShape === 'square' ? 'on' : ''}" data-shape="square">Square</button></div></div>` : ''}
        ${sw('Verification QR code', 'showQr', M.showQr !== false, 'Scanning it opens the public verification page.')}`,
      numbering: () => `<div class="cs-grid three"><div class="field"><label>Number format</label><input data-n="certFormat" maxlength="40" value="${esc(N.certFormat)}"><small class="hint">Tokens {CODE} {YYYY} {######}</small></div>
        <div class="field"><label>Minimum attendance %</label><input type="number" min="0" max="100" data-n="minAttendance" value="${N.minAttendance}"><small class="hint">Below this is flagged “Override needed”.</small></div>
        <div class="field"><label>Minimum score %</label><input type="number" min="0" max="100" data-n="minScore" value="${N.minScore}"><small class="hint">0 means no minimum.</small></div></div>
        <div class="dv-banner">${ic('info', 16)} Every completed course is sent to <b>Pending Admin Approval</b>. Learners below these minimums are flagged and need an approver override.</div>`
    };
    const draw = () => {
      panel.innerHTML = `<div class="cs"><div class="cs-left"><div class="cs-ribbon" role="tablist">${TABS.map(([k, l, i]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-t="${k}">${ic(i, 15)}<span>${l}</span></button>`).join('')}</div><section class="cs-sec">${sec[tab]()}</section>
        <div class="cs-actions"><button type="button" class="btn primary" data-save>${ic('check', 15)} Save settings</button><button type="button" class="btn ghost" data-reset>Reset to defaults</button></div></div>
        <aside class="cs-right"><h4>${ic('eye', 16)} Live preview</h4><div class="cert-scale"><div id="cs-prev"></div></div><p class="hint">A sample learner and course are shown. Issued certificates keep the design they were issued with.</p></aside></div>`;
      prev();
    };
    draw();
    const sync = (el) => { if (el.dataset.k) { const k = el.dataset.k; M[k] = el.type === 'checkbox' ? el.checked : el.value; if (k === 'showProfile' || k === 'showLogo') { if (k === 'showProfile') draw(); else prev(); return; } prev(); } else if (el.dataset.n) { const k = el.dataset.n; N[k] = el.type === 'number' ? +el.value : el.value; prev(); } else if (el.dataset.lp) { M.logos[+el.dataset.lp].position = el.value; prev(); } };
    panel.oninput = (ev) => { const el = ev.target; if (el.matches('input:not([type=file]):not([type=checkbox]), textarea')) sync(el); };
    panel.onchange = (ev) => { const el = ev.target; if (el.dataset.up) { file(el, (d) => { if (el.dataset.up === 'addLogo') M.logos.push({ image: d, position: 'right' }); else M[el.dataset.up] = d; draw(); }); return; } if (el.matches('select, input[type=checkbox]')) sync(el); };
    panel.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.t) { tab = b.dataset.t; draw(); } else if (b.dataset.layout) { M.template = b.dataset.layout; draw(); } else if (b.dataset.accent) { M.accent = b.dataset.accent; draw(); }
      else if (b.dataset.pos) { M.profilePos = b.dataset.pos; draw(); } else if (b.dataset.shape) { M.profileShape = b.dataset.shape; draw(); }
      else if (b.dataset.clr) { M[b.dataset.clr] = null; draw(); } else if (b.dataset.lrm) { M.logos.splice(+b.dataset.lrm, 1); draw(); }
      else if ('reset' in b.dataset) { delete S.cert; Object.assign(M, RV.certCfg()); M.logos = []; RV.save(); UI.toast('Design reset to defaults.'); draw(); }
      else if ('save' in b.dataset) {
        if (!String(M.title || '').trim()) return UI.toast('Title is required — add it on the Wording tab.', 'err');
        if (!String(N.certFormat || '').includes('{')) return UI.toast('Number format needs a token such as {######}.', 'err');
        S.cert = JSON.parse(JSON.stringify(M)); S.certFormat = N.certFormat.trim(); S.minAttendance = Math.max(0, Math.min(100, +N.minAttendance || 0)); S.minScore = Math.max(0, Math.min(100, +N.minScore || 0));
        RV.audit('certificates', 'Settings', `Template ${M.template} · min attendance ${S.minAttendance}% · min score ${S.minScore}%`); RV.save(); UI.toast('Certificate settings saved.'); } };
  }
  RV.certSettings = { render };
})();
