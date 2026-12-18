/* Module 16 — Course modules (chapters) & lessons, same flow as the LMS "Modules / topics" editor */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;
  const HOSTS = ['YouTube', 'Video upload', 'Document upload', 'Image upload', 'Editor', 'Google Drive'];
  const HLABEL = { YouTube: 'YouTube upload', 'Google Drive': 'Google Drive upload' };
  const HICON = { YouTube: 'link', 'Video upload': 'camera', 'Document upload': 'file', 'Image upload': 'camera', Editor: 'edit', 'Google Drive': 'link' };
  const FIELD = {
    YouTube: { k: 'url', label: 'YouTube link', hint: 'Paste the video link from YouTube (youtube.com or youtu.be).' },
    'Google Drive': { k: 'url', label: 'Google Drive share link', hint: 'Share the file with "Anyone with the link" first.' },
    Editor: { k: 'content', label: 'Lesson content', hint: 'Write or paste the lesson text.' },
    'Video upload': { k: 'fileName', label: 'Video file name', hint: 'MP4, WebM or MOV video (upload is simulated in the POC).' },
    'Document upload': { k: 'fileName', label: 'Document file name', hint: 'DOC, DOCX, TXT, PPT, PPTX or PDF (upload is simulated in the POC).' },
    'Image upload': { k: 'fileName', label: 'Image file name', hint: 'JPG, PNG or GIF (upload is simulated in the POC).' }
  };
  const PRIV = ['Public', 'Enrolled students only', 'Private'];
  const hl = (h) => HLABEL[h] || h;
  const nid = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  let selId = '';

  const courses = () => (RV.role() === 'admin' ? RV.db.courses : RV.vis.courses());
  const canEdit = () => RV.can('courses', 'edit');
  const chaptersOf = (c) => { if (!c.chapters) c.chapters = []; return c.chapters; };
  const log = (c, t) => { RV.audit('courses', 'Modules', c.code + ' · ' + t); RV.save(); };

  function moduleForm(c, ch, redraw) {
    const edit = !!ch;
    UI.formModal({ title: edit ? 'Edit module' : 'Add module', subtitle: esc(c.name), size: 'sm', submit: edit ? 'Save module' : 'Add module',
      values: edit ? { name: ch.name, status: ch.status || 'Published', desc: ch.desc || '' } : { status: 'Published' },
      fields: [{ key: 'name', label: 'Module name', required: true, span: 2 }, { key: 'status', label: 'Status', type: 'select', options: [{ v: 'Published', l: 'Published' }, { v: 'Draft', l: 'Draft (hidden from students)' }], noBlank: true, span: 2 }, { key: 'desc', label: 'Description', type: 'textarea', span: 2 }],
      onSubmit: (v) => { if (edit) { ch.name = v.name; ch.status = v.status; ch.desc = v.desc; log(c, 'Edited module ' + v.name); } else { chaptersOf(c).push({ id: nid('M'), name: v.name, status: v.status, desc: v.desc, lessons: [] }); log(c, 'Added module ' + v.name); } UI.toast(edit ? 'Module saved.' : 'Module added.'); redraw(); } });
  }

  function lessonForm(c, ch, ls, redraw) {
    const edit = !!ls;
    const fields = [{ key: 'chapterId', label: 'Module', type: 'select', required: true, options: () => chaptersOf(c).map((x) => ({ v: x.id, l: x.name })), noBlank: true, span: 2 }, { key: 'name', label: 'Lesson name', required: true, span: 2 }, { key: 'dur', label: 'Duration (minutes)', type: 'number', min: 1, required: true },
      { key: 'host', label: 'Source', type: 'select', options: HOSTS.map((h) => ({ v: h, l: hl(h) })), noBlank: true },
      { key: 'url', label: 'Link', span: 2 }, { key: 'content', label: 'Lesson content', type: 'textarea', span: 2 }, { key: 'fileName', label: 'File name', span: 2 },
      { key: 'privacy', label: 'Privacy', type: 'select', options: PRIV, noBlank: true }, { key: 'desc', label: 'Description', type: 'textarea', span: 2 }];
    const sync = (root) => {
      const h = (RV.$('[name="host"]', root) || {}).value || 'YouTube'; const f = FIELD[h];
      ['url', 'content', 'fileName'].forEach((k) => { const w = RV.$(`[data-field="${k}"]`, root); if (!w) return; const on = f.k === k; w.style.display = on ? '' : 'none'; if (on) { const l = RV.$('label', w); if (l) l.innerHTML = esc(f.label) + '<i>*</i>'; let hint = RV.$('.hint', w); if (!hint) { hint = document.createElement('small'); hint.className = 'hint'; w.appendChild(hint); } hint.textContent = f.hint; } });
    };
    fields.find((f) => f.key === 'host').onChange = (v, root) => sync(root);
    UI.formModal({ title: edit ? 'Edit lesson' : 'Add lesson', subtitle: `${esc(ch.name)} · ${esc(c.name)}`, size: 'md', submit: edit ? 'Save lesson' : 'Add lesson',
      values: edit ? Object.assign({ chapterId: ch.id }, ls) : { chapterId: ch.id, host: 'YouTube', privacy: 'Enrolled students only', dur: 10 }, fields,
      onMount: (m) => sync(m.body),
      validate: (v) => { const f = FIELD[v.host]; if (!v[f.k]) return f.label + ' is required.'; if (f.k === 'url' && !/^https?:\/\//i.test(v.url)) return 'Enter a valid link starting with https://'; return ''; },
      onSubmit: (v) => {
        const f = FIELD[v.host]; const o = { name: v.name, dur: v.dur, host: v.host, privacy: v.privacy, desc: v.desc || '', url: '', content: '', fileName: '' }; o[f.k] = v[f.k];
        const tgt = chaptersOf(c).find((x) => x.id === v.chapterId) || ch; if (edit) { Object.assign(ls, o); if (tgt !== ch) { ch.lessons = ch.lessons.filter((x) => x !== ls); tgt.lessons.push(ls); } } else tgt.lessons.push(Object.assign({ id: nid('L') }, o));
        log(c, (edit ? 'Edited' : 'Added') + ' lesson ' + v.name); UI.toast(edit ? 'Lesson saved.' : 'Lesson added.'); redraw();
      } });
  }

  function lessonView(c, ch, l) {
    const f = FIELD[l.host]; const val = l[f.k];
    UI.modal({ title: esc(l.name), subtitle: `${esc(ch.name)} · ${esc(c.name)}`, size: 'md',
      body: UI.kv([['Source', esc(hl(l.host))], ['Duration', (l.dur || 0) + ' min'], ['Privacy', esc(l.privacy)], [f.label, f.k === 'url' ? `<a href="${esc(val)}" target="_blank" rel="noopener">${esc(val)}</a>` : f.k === 'content' ? `<div style="white-space:pre-wrap">${esc(val)}</div>` : esc(val)]]) + (l.desc ? `<div class="sec-t">Description</div><p>${esc(l.desc)}</p>` : '') });
  }

  function mount(root, list, fixed, readonly) {
    {
      if (!list.length) { root.innerHTML = UI.empty('book', 'No courses available', 'Create a course first, then add its modules and lessons.'); return; }
      if (!fixed && !list.some((c) => c.id === selId)) selId = list[0].id;
      const draw = () => {
        const c = list.find((x) => x.id === (fixed || selId)); const chs = chaptersOf(c); const edit = canEdit() && c.status !== 'Archived' && !readonly;
        const lessons = chs.reduce((n, ch) => n + ch.lessons.length, 0); const mins = chs.reduce((n, ch) => n + ch.lessons.reduce((t, l) => t + (l.dur || 0), 0), 0);
        root.innerHTML = `<div class="dv-bar" style="margin-bottom:12px">${fixed ? '' : `<label class="dv-filter"><span>Course</span><select data-course>${list.map((x) => `<option value="${esc(x.id)}" ${x.id === selId ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}</select></label>`}<span class="grow"></span>${edit ? `<button class="btn primary" data-addm>${ic('plus', 16)}Add module</button>` : ''}</div>
          <div class="stats"><div class="stat"><div class="stat-v">${chs.length}</div><div class="stat-l">Modules</div></div><div class="stat"><div class="stat-v">${lessons}</div><div class="stat-l">Lessons</div></div><div class="stat"><div class="stat-v">${mins}</div><div class="stat-l">Minutes</div></div></div>
          ${chs.length ? chs.map((ch, i) => `<section class="card cm-ch" data-ch="${esc(ch.id)}" style="margin-bottom:12px"><div class="cm-head" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px"><span class="pill brass">${i + 1}</span><div style="flex:1;min-width:140px"><b>${esc(ch.name)}</b><small class="muted" style="display:block">${ch.lessons.length} lesson${ch.lessons.length === 1 ? '' : 's'}</small></div>${ch.status === 'Draft' ? UI.badge('Draft', 'amber') : ''}
            ${edit ? `<div class="row-acts" style="display:flex;gap:6px"><button class="btn ghost" data-addl="${esc(ch.id)}">${ic('plus', 15)}Add lesson</button><button class="ra" data-editm="${esc(ch.id)}" title="Edit module">${ic('edit', 16)}</button><button class="ra danger" data-delm="${esc(ch.id)}" title="Delete module">${ic('trash', 16)}</button></div>` : ''}</div>
            ${ch.desc ? `<p class="muted" style="padding:0 14px 8px;margin:0">${esc(ch.desc)}</p>` : ''}
            <div class="cm-les">${ch.lessons.length ? ch.lessons.map((l) => `<div class="cm-lesson" data-les="${esc(l.id)}" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--line,rgba(128,128,128,.2));flex-wrap:wrap"><span class="cm-ico">${ic(HICON[l.host] || 'file', 18)}</span><div style="flex:1;min-width:150px"><b>${esc(l.name)}</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px"><span class="pill">${esc(hl(l.host))}</span><span class="pill">${esc(l.privacy)}</span><span class="pill">${l.dur || 0} min</span></div></div><div class="row-acts" style="display:flex;gap:6px"><button class="ra" data-viewl="${esc(ch.id)}|${esc(l.id)}" title="View lesson">${ic('eye', 16)}</button>${edit ? `<button class="ra" data-editl="${esc(ch.id)}|${esc(l.id)}" title="Edit lesson">${ic('edit', 16)}</button><button class="ra danger" data-dell="${esc(ch.id)}|${esc(l.id)}" title="Delete lesson">${ic('trash', 16)}</button>` : ''}</div></div>`).join('') : '<div class="muted" style="padding:10px 14px;border-top:1px solid var(--line,rgba(128,128,128,.2))">No lessons yet.</div>'}</div></section>`).join('') : UI.empty('book', 'No modules yet', edit ? 'Use Add module to create the first module.' : 'This course has no modules yet.')}`;
        root.dispatchEvent(new CustomEvent('cm-change', { bubbles: true, detail: { c, chs, lessons, mins } }));
      };
      draw();
      root.addEventListener('change', (e) => { if (e.target.matches('[data-course]')) { selId = e.target.value; draw(); } });
      root.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return; const c = list.find((x) => x.id === (fixed || selId)); const chs = chaptersOf(c);
        const pair = (s) => { const [a, z] = s.split('|'); const ch = chs.find((x) => x.id === a); return [ch, ch && ch.lessons.find((x) => x.id === z)]; };
        if (b.dataset.addm !== undefined) moduleForm(c, null, draw);
        else if (b.dataset.editm) moduleForm(c, chs.find((x) => x.id === b.dataset.editm), draw);
        else if (b.dataset.delm) { const ch = chs.find((x) => x.id === b.dataset.delm); if (ch.lessons.length && !(await UI.confirm({ title: 'Delete this module?', text: `<b>${esc(ch.name)}</b> and its ${ch.lessons.length} lesson(s) will be removed.`, confirm: 'Delete' }))) return; c.chapters = chs.filter((x) => x !== ch); log(c, 'Deleted module ' + ch.name); UI.toast('Module deleted.'); draw(); }
        else if (b.dataset.addl) lessonForm(c, chs.find((x) => x.id === b.dataset.addl), null, draw);
        else if (b.dataset.editl) { const [ch, l] = pair(b.dataset.editl); lessonForm(c, ch, l, draw); }
        else if (b.dataset.viewl) { const [ch, l] = pair(b.dataset.viewl); lessonView(c, ch, l); }
        else if (b.dataset.dell) { const [ch, l] = pair(b.dataset.dell); if (!(await UI.confirm({ title: 'Delete lesson?', text: `<b>${esc(l.name)}</b> will be removed from the module.`, confirm: 'Delete' }))) return; ch.lessons = ch.lessons.filter((x) => x !== l); log(c, 'Deleted lesson ' + l.name); UI.toast('Lesson deleted.'); draw(); }
      });
    }
  }
  /* sidebar page: every course with its own modules and lessons (accordion) */
  const openIds = new Set();
  RV.modules.modules = {
    render(host) {
      host.innerHTML = UI.head({ num: 21, group: 'Academic Core', title: 'Modules & Lessons', sub: 'Course-wise modules (chapters) and lessons — video, document, image, text or Drive content.', actions: UI.scopeNote() }) +
        '<div class="dv-bar"><div class="dv-search">' + ic('search', 16) + '<input type="search" placeholder="Search course, code or category…" data-q></div><label class="dv-filter"><span>Lifecycle</span><select data-st><option value="">Any status</option><option>Draft</option><option>Published</option><option>Archived</option></select></label></div><div id="mdl" class="cc-list"></div>';
      const root = RV.$('#mdl', host); const q = RV.$('[data-q]', host), st = RV.$('[data-st]', host);
      const stats = (c) => { const chs = chaptersOf(c); return { m: chs.length, l: chs.reduce((n, ch) => n + ch.lessons.length, 0), t: chs.reduce((n, ch) => n + ch.lessons.reduce((x, l) => x + (l.dur || 0), 0), 0) }; };
      const body = (c, el) => mount(el, [c], c.id);
      const draw = () => {
        const term = q.value.trim().toLowerCase(); const list = courses().filter((c) => (!st.value || c.status === st.value) && (!term || [c.name, c.code, c.category].join(' ').toLowerCase().includes(term)));
        if (!list.length) { root.innerHTML = UI.empty('book', 'No courses found', 'Create a course first, or change the search and filters.'); return; }
        root.innerHTML = list.map((c) => { const x = stats(c); const on = openIds.has(c.id); return `<section class="cc-card ${on ? 'open' : ''}" data-cid="${esc(c.id)}"><button type="button" class="cc-head" aria-expanded="${on}"><span class="cc-code">${esc(c.code)}</span><span class="cc-main"><b>${esc(c.name)}</b><small>${esc(c.category)} · ${x.m} module${x.m === 1 ? '' : 's'} · ${x.l} lesson${x.l === 1 ? '' : 's'} · ${x.t} min</small></span>${UI.badge(c.status)}<span class="cc-chev">${ic('chevd', 16)}</span></button><div class="cc-body" ${on ? '' : 'hidden'}></div></section>`; }).join('');
        RV.$$('.cc-card.open', root).forEach((card) => body(list.find((c) => c.id === card.dataset.cid), RV.$('.cc-body', card)));
      };
      root.addEventListener('click', (e) => {
        const h = e.target.closest('.cc-head'); if (!h) return; const card = h.closest('.cc-card'); const c = courses().find((x) => x.id === card.dataset.cid); const bd = RV.$('.cc-body', card);
        const on = !card.classList.contains('open'); card.classList.toggle('open', on); h.setAttribute('aria-expanded', on); bd.hidden = !on;
        if (on) { openIds.add(c.id); body(c, bd); } else openIds.delete(c.id);
      });
      root.addEventListener('cm-change', (e) => { const card = e.target.closest && e.target.closest('.cc-card'); if (!card) return; const d = e.detail; const sm = RV.$('.cc-main small', card); if (sm) sm.textContent = d.c.category + ' · ' + d.chs.length + ' module' + (d.chs.length === 1 ? '' : 's') + ' · ' + d.lessons + ' lesson' + (d.lessons === 1 ? '' : 's') + ' · ' + d.mins + ' min'; });
      q.addEventListener('input', draw); st.addEventListener('change', draw);
      if (!openIds.size && courses()[0]) openIds.add(courses()[0].id);
      draw();
    }
  };
  /* reused by the Courses list row actions */
  RV.lessons = {
    open(c, tab, opts) {
      opts = opts || {}; const ro = opts.mode === 'view';
      UI.modal({ title: esc(c.name), subtitle: esc(c.code) + ' · ' + esc(c.category) + (ro ? '' : ' — add modules, then add lessons inside each module.'), size: 'lg', body: '<div id="cw-tabs"></div>',
        onMount: (m) => UI.tabs(RV.$('#cw-tabs', m.body), [
          { id: 'details', label: 'Course details', icon: 'book', render: (p) => { if (opts.details) return opts.details(p); p.innerHTML = UI.kv([['Code', esc(c.code)], ['Category', esc(c.category)], ['Duration', c.hours + ' hours'], ['Delivery mode', esc(c.mode)], ['Lifecycle', UI.badge(c.status)], ['Prerequisites', esc(c.prereq || '—')], ['Assigned mentors', c.mentorIds.map((x) => esc(RV.name('users', x))).join(', ') || '—']]) + '<div class="sec-t">Learning outcomes</div><p>' + esc(c.outcomes || '—') + '</p>'; } },
          { id: 'mods', label: 'Modules & lessons', icon: 'layers', render: (p) => mount(p, [c], c.id, ro), count: () => (c.chapters || []).length }
        ].concat(opts.extraTabs || []), { key: 'cw-' + c.id + (ro ? 'v' : 'e'), initial: tab || 'mods' }) });
    },
    addModule(c, after) { moduleForm(c, null, after || (() => {})); },
    addLesson(c, after) { const chs = chaptersOf(c); if (!chs.length) { UI.toast('Add a module first — lessons live inside a module.', 'warn'); return moduleForm(c, null, after || (() => {})); } lessonForm(c, chs[chs.length - 1], null, after || (() => {})); }
  };
})();
