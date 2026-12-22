/* Rivan EduSphere POC — UI component library */
(function () {
  'use strict';
  const RV = window.RV; const esc = RV.esc; const ic = RV.icon;
  const UI = (RV.ui = {});

  /* ---------- badges ---------- */
  const TONES = {
    green: ['active', 'approved', 'issued', 'completed', 'present', 'published', 'paid', 'approved for issue', 'enrolled', 'result published', 'accepted', 'posted', 'connected', 'interested', 'yes', 'ok', 'recovered', 'appointment booked', 'verified', 'inside geofence', 'eligible', 'live'],
    amber: ['pending', 'in progress', 'draft', 'rescheduled', 'counselling', 'application', 'under review', 'suspended', 'callback requested', 'pending admin approval', 'pending finance approval', 'pending mentor review', 'returned', 'late', 'flagged', 'warning', 'open', 'medium'],
    red: ['inactive', 'rejected', 'cancelled', 'revoked', 'absent', 'reversed', 'missed', 'not converted', 'not interested', 'no-show', 'blocked', 'not eligible', 'void', 'outside geofence', 'reversal', 'high', 'removed'],
    blue: ['new', 'contacted', 'scheduled', 'outbound', 'inbound', 'approved by admin', 'standard', 'quiz', 'assessment', 'assignment', 'certificate payable', 'settlement', 'mentor', 'blended', 'online', 'classroom'],
    /* institute-stage approval is violet, so it reads differently from admin-stage approval (amber) */
    violet: ['pending institute approval', 'strict', 'adjustment', 'tax deduction', 'admin', 'institute', 'counselling', 'orientation', 'mentor review'],
    gray: ['archived', 'not started', 'off', 'closed', 'none', 'n/a', 'inactive logo', 'done', 'system']
  };
  UI.tone = (t) => {
    const s = String(t).toLowerCase();
    if (s.startsWith('returned') || s.startsWith('flagged')) return 'amber';
    for (const k of ['green', 'amber', 'red', 'blue', 'violet', 'gray']) if (TONES[k].includes(s)) return k;
    for (const k of ['red', 'amber', 'green', 'blue']) if (TONES[k].some((w) => s.includes(w))) return k;
    return 'gray';
  };
  UI.badge = (text, tone) => `<span class="badge ${tone || UI.tone(text)}"><i></i>${esc(text)}</span>`;
  UI.pill = (text, tone) => `<span class="pill ${tone || ''}">${esc(text)}</span>`;
  UI.avatar = (name, size) => `<span class="avatar" style="--h:${RV.hash(String(name)) % 360};width:${size || 34}px;height:${size || 34}px;font-size:${Math.round((size || 34) * 0.38)}px">${esc(RV.initials(name))}</span>`;
  UI.person = (name, sub, size) => `<div class="person">${UI.avatar(name, size)}<div><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  UI.bar = (pct, tone) => `<div class="meter ${tone || ''}"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>`;
  UI.empty = (icon, title, text) => `<div class="empty">${ic(icon || 'file', 34)}<h4>${esc(title)}</h4><p>${esc(text || '')}</p></div>`;
  UI.kv = (pairs) => `<dl class="kv">${pairs.map((p) => `<div><dt>${esc(p[0])}</dt><dd>${p[1] == null || p[1] === '' ? '—' : p[1]}</dd></div>`).join('')}</dl>`;
  UI.stat = (o) => `<${o.href ? 'a href="' + o.href + '"' : 'div'} class="stat ${o.tone || ''}"><div class="stat-ic">${ic(o.icon || 'chart', 20)}</div><div class="stat-v">${o.value}</div><div class="stat-l">${esc(o.label)}</div>${o.sub ? `<div class="stat-s">${o.sub}</div>` : ''}</${o.href ? 'a' : 'div'}>`;
  UI.head = (o) => `<div class="page-head"><div><div class="eyebrow">${o.num ? 'Module ' + String(o.num).padStart(2, '0') + ' · ' : ''}${esc(o.group || '')}</div><h1>${esc(o.title)}</h1><p>${o.sub || ''}</p></div><div class="head-actions">${o.actions || ''}</div></div>`;
  UI.flow = (steps, active, label) => `<div class="flow-wrap">${label ? `<span class="flow-label">${ic('layers', 14)} ${esc(label)}</span>` : ''}<ol class="flow">${steps.map((s, i) => `<li class="${active == null || active < 0 ? '' : i < active ? 'done' : i === active ? 'on' : ''}"><span>${i + 1}</span>${esc(typeof s === 'string' ? s : s.label)}</li>`).join('')}</ol></div>`;
  UI.scopeNote = () => {
    const u = RV.me(); let t = '';
    if (u.super) t = 'Unrestricted platform control · all institutes, users & system tools'; else if (u.role === 'admin') t = 'Full visibility across all partner institutes';
    else if (u.role === 'institute') t = 'Scoped to ' + RV.name('institutes', u.instituteId);
    else if (u.role === 'mentor') t = 'Scoped to your assigned batches & courses';
    else if (u.role === 'student') t = 'Scoped to your own academic record';
    else if (RV.isFront(u.role)) t = 'Scoped to enquiry pipeline, call logs & appointments';
    else t = 'Scoped to ledgers, vouchers & payouts';
    return `<span class="scope-chip">${ic('shield', 14)} ${esc(RV.roleShort(u))} view · ${esc(t)}</span>`;
  };

  /* ---------- toast ---------- */
  UI.toast = (msg, tone) => {
    const root = RV.$('#toast-root'); if (!root) return;
    const t = document.createElement('div'); t.className = 'toast ' + (tone || 'ok');
    t.innerHTML = `${ic(tone === 'err' ? 'alert' : tone === 'warn' ? 'alert' : 'check', 18)}<span>${msg}</span>`;
    root.appendChild(t); requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, tone === 'err' ? 5200 : 3400);
  };

  /* ---------- modal ---------- */
  const stack = [];
  UI.modal = (o) => {
    const root = RV.$('#modal-root'); const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${o.size || 'md'}" role="dialog" aria-modal="true"><div class="modal-head"><div><h3>${o.title || ''}</h3>${o.subtitle ? `<p>${o.subtitle}</p>` : ''}</div><button class="icon-btn" data-close aria-label="Close">${ic('x', 18)}</button></div><div class="modal-body"></div><div class="modal-foot"></div></div>`;
    root.appendChild(wrap); document.body.classList.add('modal-open');
    const body = RV.$('.modal-body', wrap), foot = RV.$('.modal-foot', wrap);
    const api = { el: wrap, body, foot, persistent: !!o.persistent,
      close() { const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1); wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 160); if (!stack.length) document.body.classList.remove('modal-open'); if (o.onClose) o.onClose(); },
      setBody(h) { body.innerHTML = h; }, setTitle(h) { RV.$('h3', wrap).innerHTML = h; },
      setFooter(btns) {
        foot.innerHTML = (btns || []).map((b, i) => `<button type="button" class="btn ${b.cls || 'ghost'}" data-fb="${i}" ${b.disabled ? 'disabled' : ''}>${b.icon ? ic(b.icon, 16) : ''}${esc(b.label)}</button>`).join('');
        foot.style.display = btns && btns.length ? '' : 'none';
        RV.$$('[data-fb]', foot).forEach((el) => el.addEventListener('click', (ev) => { const b = btns[+el.dataset.fb]; const r = b.onClick ? b.onClick(api, ev) : null; if (b.close !== false && r !== false) api.close(); }));
      } };
    body.innerHTML = o.body || ''; api.setFooter(o.footer || [{ label: 'Close', cls: 'ghost' }]);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && !o.persistent) api.close(); });
    RV.$('[data-close]', wrap).addEventListener('click', () => api.close());
    stack.push(api); requestAnimationFrame(() => wrap.classList.add('in'));
    if (o.onMount) o.onMount(api);
    return api;
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) { const top = stack[stack.length - 1]; if (!top.persistent) top.close(); } });
  UI.closeAll = () => { while (stack.length) stack[stack.length - 1].close(); };
  UI.confirm = (o) => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    UI.modal({ title: o.title || 'Please confirm', size: 'sm', body: `<div class="confirm-body ${o.tone || ''}">${ic(o.tone === 'danger' ? 'alert' : 'info', 26)}<p>${o.text}</p></div>`, onClose: () => fin(false),
      footer: [{ label: o.cancel || 'Cancel', cls: 'ghost', onClick: () => { fin(false); } }, { label: o.confirm || 'Confirm', cls: o.tone === 'danger' ? 'danger' : 'primary', onClick: () => { fin(true); } }] });
  });
  UI.note = (o) => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const m = UI.modal({ title: o.title, size: 'sm', body: `${o.text ? `<p class="muted mb">${o.text}</p>` : ''}<div class="field"><label>${esc(o.label || 'Reason')}${o.required === false ? '' : '<i>*</i>'}</label><textarea id="note-ta" rows="3" placeholder="${esc(o.placeholder || '')}"></textarea></div><div class="form-error" id="note-err"></div>`, onClose: () => fin(null),
      footer: [{ label: 'Cancel', cls: 'ghost', onClick: () => { fin(null); } }, { label: o.confirm || 'Submit', cls: o.tone || 'primary', close: false, onClick: (api) => { const v = RV.$('#note-ta', api.el).value.trim(); if (!v && o.required !== false) { RV.$('#note-err', api.el).textContent = 'A reason is required and will be recorded in the audit trail.'; return false; } fin(v); api.close(); } }] });
    setTimeout(() => RV.$('#note-ta', m.el).focus(), 60);
  });

  /* ---------- forms ---------- */
  const optList = (f, vals) => (typeof f.options === 'function' ? f.options(vals) : f.options || []).map((o) => (typeof o === 'object' ? o : { v: o, l: o }));
  UI.fieldHtml = (f, vals) => {
    const v = vals[f.key]; const name = `name="${f.key}"`; const req = f.required ? 'required' : ''; let c = '';
    const attrs = `${name} ${req} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.readonly ? 'readonly' : ''} ${f.disabled ? 'disabled' : ''}`;
    if (f.type === 'select') c = `<select ${name} ${req} ${f.disabled ? 'disabled' : ''}>${f.blank !== false && !f.noBlank ? `<option value="">${esc(f.blank || 'Select…')}</option>` : ''}${optList(f, vals).map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') c = `<textarea ${attrs} rows="${f.rows || 3}">${esc(v)}</textarea>`;
    else if (f.type === 'checkbox') c = `<label class="check"><input type="checkbox" ${name} ${v ? 'checked' : ''} ${f.disabled ? 'disabled' : ''}><span>${esc(f.text || f.label)}</span></label>`;
    else if (f.type === 'multi') c = `<div class="multi" data-multi="${f.key}">${f.selectAll ? `<label class="chip-check"><input type="checkbox" data-all="${f.key}"><span><b>Select all</b></span></label>` : ""}${optList(f, vals).map((o) => `<label class="chip-check"><input type="checkbox" value="${esc(o.v)}" ${(v || []).includes(o.v) ? 'checked' : ''}><span>${esc(o.l)}</span></label>`).join('')}</div>`;
    else if (f.type === 'file') c = `<div class="file-in"><input type="file" ${name} accept="${f.accept || 'image/*'}"><div class="file-prev" data-prev="${f.key}">${v ? `<img src="${v}" alt="">` : '<span>No file chosen</span>'}</div></div>`;
    else if (f.type === 'color') c = `<input type="color" ${attrs} value="${esc(v || '#1768c4')}">`;
    else c = `<input type="${f.type || 'text'}" ${attrs} value="${esc(v)}">`;
    return `<div class="field ${f.span === 2 ? 'span2' : ''} ${f.type === 'checkbox' ? 'is-check' : ''}" data-field="${f.key}">${f.type === 'checkbox' ? '' : `<label>${esc(f.label)}${f.required ? '<i>*</i>' : ''}</label>`}${c}${f.hint ? `<small class="hint">${f.hint}</small>` : ''}</div>`;
  };
  UI.formHtml = (fields, vals) => `<form class="form-grid" autocomplete="off" onsubmit="return false">${fields.map((f) => (f.type === 'section' ? `<h5 class="form-sec span2">${esc(f.label)}</h5>` : UI.fieldHtml(f, vals))).join('')}</form><div class="form-error" data-err></div>`;
  UI.readForm = (root, fields) => {
    const out = {};
    fields.forEach((f) => {
      if (f.type === 'section') return;
      if (f.type === 'multi') { out[f.key] = RV.$$(`[data-multi="${f.key}"] input:checked:not([data-all])`, root).map((x) => x.value); return; }
      if (f.type === 'file') { out[f.key] = root.__files && root.__files[f.key] !== undefined ? root.__files[f.key] : f.current || null; return; }
      const el = RV.$(`[name="${f.key}"]`, root); if (!el) return;
      if (f.type === 'checkbox') out[f.key] = el.checked;
      else if (f.type === 'number') out[f.key] = el.value === '' ? null : Number(el.value);
      else out[f.key] = typeof el.value === 'string' ? el.value.trim() : el.value;
    });
    return out;
  };
  UI.wireForm = (root, fields, vals) => {
    root.__files = {};
    root.addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.all; if (!k) return; RV.$$(`[data-multi="${k}"] input:not([data-all])`, root).forEach((x) => { x.checked = e.target.checked; }); });
    const refreshDeps = (changed) => {
      const cur = UI.readForm(root, fields);
      fields.filter((f) => f.dependsOn && f.dependsOn.includes(changed) && f.type === 'select').forEach((f) => {
        const el = RV.$(`[name="${f.key}"]`, root); if (!el) return; const old = el.value; const list = optList(f, cur);
        el.innerHTML = (f.blank !== false && !f.noBlank ? `<option value="">${esc(f.blank || 'Select…')}</option>` : '') + list.map((o) => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join('');
        el.value = list.some((o) => String(o.v) === old) ? old : f.noBlank && list.length ? list[0].v : '';
      });
    };
    root.addEventListener('change', (e) => {
      const n = e.target.name; if (!n) return;
      const f = fields.find((x) => x.key === n);
      if (f && f.type === 'file') {
        const file = e.target.files[0]; if (!file) return;
        if (file.size > 400 * 1024) { UI.toast('Image too large for the POC store (max 400 KB).', 'err'); e.target.value = ''; return; }
        const rd = new FileReader(); rd.onload = () => { root.__files[n] = rd.result; const pv = RV.$(`[data-prev="${n}"]`, root); if (pv) pv.innerHTML = `<img src="${rd.result}" alt="">`; }; rd.readAsDataURL(file);
      }
      refreshDeps(n); if (f && f.onChange) f.onChange(UI.readForm(root, fields), root);
    });
    root.addEventListener('input', (e) => { const f = fields.find((x) => x.key === e.target.name); if (f && f.onInput) f.onInput(UI.readForm(root, fields), root); });
  };
  UI.validate = (root, fields, vals) => {
    for (const f of fields) {
      if (f.type === 'section') continue;
      const v = vals[f.key];
      if (f.required && (v == null || v === '' || (Array.isArray(v) && !v.length)) && f.type !== 'checkbox') return `${f.label} is required.`;
      if (f.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return 'Enter a valid email address.';
      if (f.type === 'tel' && v && !/^[+\d][\d\s-]{6,}$/.test(v)) return 'Enter a valid phone number.';
      if (f.type === 'number' && v != null && ((f.min != null && v < f.min) || (f.max != null && v > f.max))) return `${f.label} must be between ${f.min != null ? f.min : '−∞'} and ${f.max != null ? f.max : '∞'}.`;
    }
    return '';
  };
  UI.formModal = (o) => {
    const fields = o.fields; const vals = o.values || {}; let api;
    api = UI.modal({ title: o.title, subtitle: o.subtitle, size: o.size || 'md', persistent: true, body: (o.intro || '') + UI.formHtml(fields, vals),
      footer: [{ label: 'Cancel', cls: 'ghost' }].concat(o.extraButtons || []).concat([{ label: o.submit || 'Save', cls: 'primary', icon: 'check', close: false, onClick: (m) => {
        const root = m.body; const v = UI.readForm(root, fields); const errBox = RV.$('[data-err]', root);
        let e = UI.validate(root, fields, v); if (!e && o.validate) e = o.validate(v); if (e) { errBox.textContent = e; errBox.classList.add('on'); return false; }
        const r = o.onSubmit(v, m); if (typeof r === 'string') { errBox.textContent = r; errBox.classList.add('on'); return false; } if (r === false) return false; m.close(); } }]),
      onMount: (m) => { UI.wireForm(m.body, fields, vals); if (o.onMount) o.onMount(m); } });
    return api;
  };

  /* ---------- tabs ---------- */
  const tabMem = {};
  UI.tabs = (host, tabs, opt) => {
    opt = opt || {}; const key = opt.key || 'tabs'; tabs = tabs.filter((t) => t.show !== false);
    host.innerHTML = `<div class="tabs" role="tablist">${tabs.map((t) => `<button class="tab" data-tab="${t.id}" role="tab">${t.icon ? ic(t.icon, 16) : ''}${esc(t.label)}<span class="tab-count" data-tc="${t.id}"></span></button>`).join('')}</div><div class="tab-panel"></div>`;
    const show = (id) => {
      const t = tabs.find((x) => x.id === id) || tabs[0]; if (!t) return; tabMem[key] = t.id;
      RV.$$('.tab', host).forEach((b) => b.classList.toggle('on', b.dataset.tab === t.id));
      const old = RV.$('.tab-panel', host); const panel = document.createElement('div'); panel.className = 'tab-panel fade'; old.parentNode.replaceChild(panel, old); t.render(panel);
    };
    const counts = () => tabs.forEach((t) => { if (t.count) { const el = RV.$(`[data-tc="${t.id}"]`, host); const n = t.count(); if (el) el.textContent = n ? n : ''; el && el.classList.toggle('on', !!n); } });
    host.addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b && host.contains(b)) { show(b.dataset.tab); } });
    counts(); show(opt.initial || tabMem[key] || tabs[0].id);
    return { show, counts };
  };

  /* ---------- data view (table + search + filters + CRUD) ---------- */
  /* redraw only the tables currently on screen (filters, search, page and tab stay as they are) */
  UI.refreshTables = () => { let n = 0; (UI.live || new Set()).forEach((dv) => { if (!dv.host.isConnected) return UI.live.delete(dv); try { dv.refresh(); n++; } catch (e) { /* ignore */ } }); return n; };
  UI.dataView = (host, cfg) => {
    const st = { q: '', f: {}, sort: cfg.sort || null, dir: cfg.sortDir || 1, page: 1, view: cfg.card ? (localStorage.getItem('rv_view_' + cfg.mod) || 'grid') : 'table' }; const size = cfg.pageSize || 10; const can = (a) => RV.can(cfg.mod, a);
    const perm = (p, row) => (typeof p === 'function' ? p(row) : Array.isArray(p) ? RV.can(p[0], p[1]) : p ? can(p) : true);
    const getId = (r) => (cfg.getId ? cfg.getId(r) : r.id);
    const addBtn = cfg.form && can('create') && cfg.canAdd !== false;
    const toolbarBtns = (cfg.toolbar || []).filter((b) => perm(b.perm));
    host.innerHTML = `<div class="dv"><div class="dv-stats"></div><div class="dv-bar"><div class="dv-search">${ic('search', 16)}<input type="search" placeholder="${esc(cfg.searchPlaceholder || 'Search…')}" data-q></div>
      ${(cfg.filters || []).filter((f) => !(RV.role() === 'student' && ['inst', 'batch'].includes(f.key))).map((f) => f.type === 'date' ? `<label class="dv-filter"><span>${esc(f.label)}</span><input type="date" data-f="${f.key}"></label>` : `<label class="dv-filter"><span>${esc(f.label)}</span><select data-f="${f.key}"><option value="">${esc(f.all || 'All')}</option>${f.options().map((o) => { o = typeof o === 'object' ? o : { v: o, l: o }; return `<option value="${esc(o.v)}">${esc(o.l)}</option>`; }).join('')}</select></label>`).join('')}
      <button class="link-btn" data-clear hidden>Clear filters</button><span class="grow"></span>${cfg.card ? `<div class="view-toggle" role="group" aria-label="View mode"><button type="button" data-view="grid" title="Card view">${ic('layers', 16)}</button><button type="button" data-view="table" title="Table view">${ic('file', 16)}</button></div>` : ''}
      ${toolbarBtns.map((b, i) => `<button class="btn ${b.cls || 'ghost'}" data-tb="${i}">${b.icon ? ic(b.icon, 16) : ''}${esc(b.label)}</button>`).join('')}
      ${cfg.exportName && can('export') ? `<button class="btn ghost" data-export>${ic('download', 16)}Export CSV</button>` : ''}
      ${addBtn ? `<button class="btn primary" data-add>${ic('plus', 16)}${esc(cfg.addLabel || 'Add new')}</button>` : ''}</div>
      ${cfg.banner ? `<div class="dv-banner">${cfg.banner}</div>` : ''}<div class="dv-sum"></div><div class="dv-body"></div></div>`;
    const body = RV.$('.dv-body', host), sum = RV.$('.dv-sum', host), clearBtn = RV.$('[data-clear]', host);
    let current = [], filtered = [];

    const rowActions = (r) => {
      const a = [];
      if (cfg.onOpen) a.push(['view', 'Open details', 'eye', '']);
      (cfg.actions || []).forEach((x) => { if ((!x.when || x.when(r)) && perm(x.perm, r)) a.push([x.id, x.label, x.icon, x.tone || '']); });
      if (cfg.form && can('edit') && (!cfg.canEditRow || cfg.canEditRow(r))) a.push(['edit', 'Edit', 'edit', '']);
      if ((cfg.entity || cfg.onDelete) && cfg.deletable !== false && can('delete') && (!cfg.canDeleteRow || cfg.canDeleteRow(r))) a.push(['delete', 'Delete', 'trash', 'danger']);
      return a;
    };
    const compute = () => {
      current = cfg.rows(); let r = current; const q = st.q.toLowerCase();
      if (q && cfg.search) r = r.filter((x) => String(cfg.search(x)).toLowerCase().includes(q));
      (cfg.filters || []).forEach((f) => { const v = st.f[f.key]; if (v) r = r.filter((x) => f.match(x, v)); });
      if (st.sort) { const c = cfg.columns.find((x) => x.key === st.sort); const g = c && (c.sort || ((x) => x[c.key])); if (g) r = r.slice().sort((a, b) => { const A = g(a), B = g(b); return (A > B ? 1 : A < B ? -1 : 0) * st.dir; }); }
      else if (cfg.newestFirst !== false) r = r.slice().reverse(); /* default: last added shows first */
      filtered = r;
    };
    const render = () => {
      compute(); const total = filtered.length; const pages = Math.max(1, Math.ceil(total / size)); if (st.page > pages) st.page = pages;
      const slice = filtered.slice((st.page - 1) * size, st.page * size);
      clearBtn.hidden = !(st.q || Object.values(st.f).some(Boolean));
      sum.innerHTML = cfg.summary ? cfg.summary(filtered, current) : '';
      const showActs = slice.some((r) => rowActions(r).length); const useMenu = cfg.actionMenu !== false && slice.some((r) => rowActions(r).length > 1);
      body.innerHTML = `<div class="table-wrap"><table class="tbl dv-tbl"><thead><tr>${cfg.columns.map((c) => `<th ${c.w ? `style="width:${c.w}"` : ''} class="${c.cls || ''} ${c.sort || c.sortable ? 'sortable' : ''} ${st.sort === c.key ? 'sorted' : ''}" data-sort="${c.sort || c.sortable ? c.key : ''}">${esc(c.label)}${st.sort === c.key ? `<em>${st.dir > 0 ? '▲' : '▼'}</em>` : ''}</th>`).join('')}${showActs ? '<th class="act-col"></th>' : ''}</tr></thead>
        <tbody>${slice.length ? slice.map((r) => `<tr data-id="${esc(getId(r))}" class="${cfg.onOpen ? 'clickable' : ''} ${cfg.rowClass ? cfg.rowClass(r) : ''}">${cfg.columns.map((c) => `<td class="${c.cls || ''}" data-label="${esc(c.label)}">${c.render ? c.render(r) : esc(r[c.key] == null || r[c.key] === '' ? '—' : r[c.key])}</td>`).join('')}${showActs ? `<td class="act-col"><div class="row-acts">${useMenu && rowActions(r).length ? `<button class="ra show ra-dd" data-dd title="Actions">${ic('dots', 16)}<span>Actions</span>${ic('chevd', 12)}</button>` : rowActions(r).map((a) => `<button class="ra ${a[3]}" data-ra="${a[0]}" title="${esc(a[1])}">${ic(a[2] || 'dots', 16)}<span>${esc(a[1])}</span></button>`).join('')}</div></td>` : ''}</tr>`).join('') : `<tr><td colspan="${cfg.columns.length + 1}">${UI.empty('search', cfg.emptyTitle || 'No records found', cfg.emptyText || 'Try changing the search or filters.')}</td></tr>`}</tbody></table></div>
        <div class="dv-foot"><span>${total ? `Showing <b>${(st.page - 1) * size + 1}–${Math.min(total, st.page * size)}</b> of <b>${total}</b>` : '0 records'}</span><div class="pager">${pages > 1 ? `<button data-pg="${st.page - 1}" ${st.page <= 1 ? 'disabled' : ''}>${ic('chevl', 14)}</button>${Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - st.page) <= 1).map((p, i, a) => `${i && p - a[i - 1] > 1 ? '<span>…</span>' : ''}<button data-pg="${p}" class="${p === st.page ? 'on' : ''}">${p}</button>`).join('')}<button data-pg="${st.page + 1}" ${st.page >= pages ? 'disabled' : ''}>${ic('chevr', 14)}</button>` : ''}</div></div>`;
      if (st.view === 'grid' && cfg.card) {
        const w = RV.$('.table-wrap', body);
        const cards = slice.length ? `<div class="cc-grid">${slice.map((r) => { const ra = rowActions(r).filter((a) => a[0] !== 'view'); return `<article class="cc-card ${cfg.cardClass ? cfg.cardClass(r) : ''}" data-id="${esc(getId(r))}">${cfg.card(r)}<div class="cc-foot">${cfg.onOpen ? `<button type="button" class="btn primary sm" data-ra="view">${ic('eye', 15)}View profile</button>` : ''}${ra.length ? `<button type="button" class="ra show ra-dd" data-dd title="Actions">${ic('dots', 16)}<span>Actions</span>${ic('chevd', 12)}</button>` : ''}</div></article>`; }).join('')}</div>` : `<div class="table-wrap">${UI.empty('search', cfg.emptyTitle || 'No records found', cfg.emptyText || 'Try changing the search or filters.')}</div>`;
        if (w) w.outerHTML = cards;
      }
      if (cfg.stats) { const ss = cfg.stats(current) || []; RV.$('.dv-stats', host).innerHTML = ss.length ? `<div class="stats">${ss.map(UI.stat).join('')}</div>` : ''; }
      RV.$$('[data-view]', host).forEach((b) => b.classList.toggle('on', b.dataset.view === st.view));
    };
    const dv = { refresh: render, state: st, host, rows: () => filtered, find: (id) => current.find((r) => String(getId(r)) === String(id)) };

    const openForm = (rec) => {
      if (rec && cfg.openEdit) return cfg.openEdit(rec, dv);
      const F = cfg.form; const editing = !!rec; const vals = editing ? JSON.parse(JSON.stringify(rec)) : F.defaults ? F.defaults() : {}; if (F.toForm) F.toForm(vals, rec);
      UI.formModal({ title: (editing ? 'Edit ' : 'Add ') + (cfg.noun || 'record'), subtitle: F.subtitle, size: F.size, fields: typeof F.fields === 'function' ? F.fields(rec) : F.fields, values: vals, intro: F.intro,
        validate: (v) => (F.validate ? F.validate(v, rec) : ''), submit: editing ? 'Save changes' : cfg.addLabel || 'Create',
        onSubmit: (v) => {
          let out;
          if (F.save) { out = F.save(v, rec); if (typeof out === 'string') return out; rec = out || rec; }
          else if (editing) Object.assign(rec, v);
          else { rec = Object.assign({ id: RV.uid(cfg.idPrefix || 'X', cfg.idPad || 3) }, v); RV.db[cfg.entity].push(rec); }
          RV.audit(cfg.mod, editing ? 'Updated' : 'Created', `${cfg.noun || 'Record'} ${getId(rec)}`); RV.save();
          UI.toast(`${cfg.noun || 'Record'} ${editing ? 'updated' : 'created'} successfully.`); render(); if (cfg.afterSave) cfg.afterSave(rec, !editing, dv);
        } });
    };
    dv.cfg = cfg; dv.openForm = openForm; dv.del = (r) => del(r);
    const del = async (r) => {
      const blk = cfg.beforeDelete ? cfg.beforeDelete(r) : ''; if (blk) { UI.toast(blk, 'err'); return; }
      const ok = await UI.confirm({ title: 'Delete ' + (cfg.noun || 'record'), tone: 'danger', confirm: 'Delete', text: cfg.deleteText ? cfg.deleteText(r) : `This will permanently remove <b>${esc(getId(r))}</b>. This action is recorded in the audit log.` });
      if (!ok) return;
      if (cfg.onDelete) cfg.onDelete(r); else { const arr = RV.db[cfg.entity]; arr.splice(arr.indexOf(r), 1); }
      RV.audit(cfg.mod, 'Deleted', `${cfg.noun || 'Record'} ${getId(r)}`); RV.save(); UI.toast('Deleted.', 'warn'); render();
    };

    host.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { st.q = e.target.value; st.page = 1; render(); } });
    host.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.f; if (k !== undefined && k !== '') { st.f[k] = e.target.value; st.page = 1; render(); } });
    host.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-clear]')) { st.q = ''; st.f = {}; st.page = 1; RV.$('[data-q]', host).value = ''; RV.$$('[data-f]', host).forEach((x) => (x.value = '')); render(); return; }
      if (t.closest('[data-add]')) return openForm();
      if (t.closest('[data-export]')) {
        compute(); const cols = cfg.exportCols || cfg.columns.filter((c) => c.render || c.key);
        const rows = [cols.map((c) => c.label)].concat(filtered.map((r) => cols.map((c) => (c.text ? c.text(r) : r[c.key]))));
        RV.download(cfg.exportName + '-' + RV.today() + '.csv', RV.csv(rows)); UI.toast('Exported ' + filtered.length + ' rows.'); return;
      }
      const tb = t.closest('[data-tb]'); if (tb) { toolbarBtns[+tb.dataset.tb].run(dv); return; }
      const pg = t.closest('[data-pg]'); if (pg && !pg.disabled) { st.page = +pg.dataset.pg; render(); return; }
      const th = t.closest('th[data-sort]'); if (th && th.dataset.sort) { if (st.sort === th.dataset.sort) st.dir *= -1; else { st.sort = th.dataset.sort; st.dir = 1; } render(); return; }
      const vb = t.closest('[data-view]'); if (vb) { st.view = vb.dataset.view; try { localStorage.setItem('rv_view_' + cfg.mod, st.view); } catch (x) { /* ignore */ } render(); return; }
      const tr = t.closest('tbody tr[data-id], .cc-card[data-id]'); if (!tr) return; const r = dv.find(tr.dataset.id); if (!r) return;
      const doAct = (a) => { if (a === 'view') cfg.onOpen(r, dv); else if (a === 'edit') openForm(r); else if (a === 'delete') del(r); else { const x = cfg.actions.find((y) => y.id === a); x.run(r, dv); } };
      const dd = t.closest('[data-dd]');
      if (dd) {
        document.querySelectorAll('.ra-pop,.ra-back').forEach((p) => p.remove());
        const acts = rowActions(r); const G = (cfg.actionMenu && cfg.actionMenu.groups) || [['', acts.map((a) => a[0])]];
        const seen = new Set(); const item = (a) => `<button class="${a[3]}" data-pa="${a[0]}"><i>${ic(a[2] || 'dots', 16)}</i><span>${esc(a[1])}</span></button>`;
        let html = G.map((g) => { const its = acts.filter((a) => g[1].includes(a[0])); its.forEach((a) => seen.add(a[0])); return its.length ? `<div class="ra-g">${g[0] ? `<div class="ra-gt">${esc(g[0])}</div>` : ''}${its.map(item).join('')}</div>` : ''; }).join('');
        const rest = acts.filter((a) => !seen.has(a[0])); if (rest.length) html += `<div class="ra-g">${rest.map(item).join('')}</div>`;
        const mobile = window.innerWidth <= 760; const pop = document.createElement('div'); pop.className = 'ra-pop' + (mobile ? ' sheet' : '');
        pop.innerHTML = (mobile ? `<div class="ra-hd"><b>${esc(cfg.rowTitle ? cfg.rowTitle(r) : getId(r))}</b><small>Choose an action</small></div>` : '') + html;
        let back = null; if (mobile) { back = document.createElement('div'); back.className = 'ra-back'; document.body.appendChild(back); }
        document.body.appendChild(pop);
        if (!mobile) { const bb = dd.getBoundingClientRect(), ph = pop.offsetHeight, pw = pop.offsetWidth;
          pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, bb.right - pw)) + 'px';
          pop.style.top = (bb.bottom + ph + 8 > window.innerHeight ? Math.max(8, bb.top - ph - 4) : bb.bottom + 4) + 'px'; }
        const off = () => { pop.remove(); if (back) back.remove(); document.removeEventListener('mousedown', away, true); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', off); };
        const away = (e) => { if (!pop.contains(e.target)) off(); };
        const onScroll = (e) => { if (!pop.contains(e.target) && !mobile) off(); };
        pop.addEventListener('click', (e) => { const pa = e.target.closest('[data-pa]'); if (!pa) return; const id = pa.dataset.pa; off(); doAct(id); });
        if (back) back.addEventListener('click', off);
        setTimeout(() => { document.addEventListener('mousedown', away, true); window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', off); }, 0);
        return;
      }
      const ra = t.closest('[data-ra]');
      if (ra) { doAct(ra.dataset.ra); return; }
      if (cfg.onOpen && !t.closest('a,button,input,select')) cfg.onOpen(r, dv);
    });
    (UI.live = UI.live || new Set()).add(dv); render(); return dv;
  };

  /* ---------- charts ---------- */
  UI.PALETTE = ['#1768c4', '#c9a45c', '#2f7fd0', '#b5473c', '#6b5aa6', '#2d8a57', '#c27d1a', '#8a6d3b'];
  UI.barChart = (data, o) => {
    o = o || {}; const W = 720, H = o.height || 240, pl = 36, pr = 8, pt = 22, pb = 30; const mx0 = Math.max(1, ...data.map((d) => d.value));
    const step = mx0 <= 5 ? 1 : mx0 <= 10 ? 2 : mx0 <= 25 ? 5 : mx0 <= 60 ? 10 : 20; const mx = Math.ceil(mx0 / step) * step; const ih = H - pt - pb; const bw = (W - pl - pr) / data.length;
    let g = ''; for (let v = 0; v <= mx; v += step) { const y = pt + ih - (v / mx) * ih; g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 8}" y="${y + 4}" class="ax" text-anchor="end">${v}</text>`; }
    const bars = data.map((d, i) => { const h = (d.value / mx) * ih; const x = pl + i * bw + bw * 0.2, w = bw * 0.6, y = pt + ih - h;
      return `<g class="bar ${o.clickable ? 'click' : ''}" data-i="${i}" ${o.clickable ? 'tabindex="0" role="button"' : ''}><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${ih}" fill="transparent"/><rect class="bar-r" x="${x}" y="${y}" width="${w}" height="${Math.max(h, 0)}" rx="6" style="fill:${d.color || 'url(#gbar)'}"/><text x="${x + w / 2}" y="${y - 6}" class="val" text-anchor="middle">${d.value}</text><text x="${x + w / 2}" y="${H - 10}" class="ax" text-anchor="middle">${esc(d.label)}</text></g>`; }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><defs><linearGradient id="gbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b76a"/><stop offset="1" stop-color="#1768c4"/></linearGradient></defs>${g}${bars}</svg>`;
  };
  UI.donut = (segs, center, sub) => {
    const tot = segs.reduce((a, s) => a + s.value, 0) || 1; const R = 54, C = 2 * Math.PI * R; let off = 0;
    const arcs = segs.map((s, i) => { const len = (s.value / tot) * C; const el = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${s.color || UI.PALETTE[i % 8]}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; return el; }).join('');
    return `<div class="donut"><svg viewBox="0 0 140 140"><circle r="${R}" cx="70" cy="70" fill="none" stroke="#efe9db" stroke-width="18"/>${arcs}<text x="70" y="68" text-anchor="middle" class="d-big">${center}</text><text x="70" y="86" text-anchor="middle" class="d-sub">${esc(sub || '')}</text></svg><ul class="legend">${segs.map((s, i) => `<li><i style="background:${s.color || UI.PALETTE[i % 8]}"></i>${esc(s.label)}<b>${s.value}</b></li>`).join('')}</ul></div>`;
  };
  UI.hbars = (rows, o) => { o = o || {}; const mx = Math.max(1, ...rows.map((r) => r.value)); return `<div class="hbars">${rows.map((r, i) => `<div class="hb"><div class="hb-l">${esc(r.label)}</div><div class="hb-t"><span style="width:${(r.value / mx) * 100}%;background:${r.color || UI.PALETTE[i % 8]}"></span></div><div class="hb-v">${r.display != null ? r.display : r.value}</div></div>`).join('')}</div>`; };

  /* ---------- QR placeholder (deterministic pattern — not scannable) ---------- */
  UI.qr = (text, size) => {
    const n = 25, cell = 4; let seed = RV.hash(text); const rnd = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0; seed ^= seed >>> 13; return (seed & 255) / 255; };
    const finder = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8); let r = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (finder(x, y)) continue; if (rnd() > 0.52) r += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`; }
    const fp = (ox, oy) => `<rect x="${ox}" y="${oy}" width="28" height="28" fill="none" stroke="#0a2350" stroke-width="4"/><rect x="${ox + 8}" y="${oy + 8}" width="12" height="12"/>`;
    return `<svg class="qr" width="${size || 92}" height="${size || 92}" viewBox="0 0 ${n * cell} ${n * cell}" fill="#0a2350" shape-rendering="crispEdges">${r}${fp(2, 2)}${fp((n - 8) * cell + 2, 2)}${fp(2, (n - 8) * cell + 2)}</svg>`;
  };
})();
