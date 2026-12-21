/* Rivan EduSphere POC — application shell, router, notifications */
(function () {
  'use strict';
  const RV = window.RV; const ic = RV.icon; const esc = RV.esc;

  RV.load();
  document.documentElement.dataset.nav = localStorage.getItem('rv_nav') || 'side';
  document.documentElement.dataset.mode = localStorage.getItem('rv_mode') || 'dark';
  document.body.dataset.bg = localStorage.getItem('rv_bg') || 'aurora'; if (localStorage.getItem('rv_side') === '1') document.body.classList.add('side-collapsed');
  const asParam = new URLSearchParams(location.search).get('as'); /* deep link: app.html?as=admin|institute|mentor|student|telecaller|finance */
  if (asParam) { const pu = RV.db.users.find((u) => u.id === asParam) || RV.db.users.find((u) => u.role === asParam && u.status === 'Active'); if (pu) RV.login(pu.id); }
  if (!RV.me() || RV.loginBlock(RV.me())) { RV.logout(); location.replace('index.html'); return; }

  const PERSONAS = () => { const l = ['admin', 'institute', 'mentor', 'student', 'telecaller', 'counsellor', 'finance'].map((r) => RV.db.users.find((u) => u.role === r && !u.super && u.status === 'Active')); const s = RV.db.users.find((u) => u.super && u.status === 'Active'); if (s) l.unshift(s); return l; };
  const keyOf = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'dashboard');
  const paramOf = () => location.hash.replace(/^#\/?/, '').split('/').slice(1);

  const modLabel = (m) => (RV.role() === 'student' && m.key === 'students' ? 'My Profile' : m.title);
  const navLink = (m, label, sub) => `<a class="nav-i${sub ? ' nav-sub' : ''}" href="#/${m.key}" data-key="${m.key}" title="${esc(label)}"><span class="nav-n">${sub ? '\u21b3' : String(m.num).padStart(2, '0')}</span>${ic(m.icon, 18)}<span>${esc(label)}</span></a>`;
  /* Institute Management is a tree: Institutes + Batches */
  function navItem(m, list) {
    const kids = list.filter((x) => x.parent === m.key);
    if (!kids.length) return navLink(m, modLabel(m));
    const all = [{ mod: m, label: m.treeLabel || m.title }].concat(kids.map((k) => ({ mod: k, label: k.title })));
    return `<div class="nav-tree" data-tree="${m.key}"><button type="button" class="nav-i nav-parent" title="${esc(m.title)}"><span class="nav-n">${String(m.num).padStart(2, '0')}</span>${ic(m.icon, 18)}<span>${esc(m.title)}</span><span class="nav-chev">${ic('chevd', 14)}</span></button><div class="nav-kids">${all.map((x) => navLink(x.mod, x.label, true)).join('')}</div></div>`;
  }
  function buildSidebar() {
    const u = RV.me(); const groups = {};
    RV.MODULES.filter((m) => !m.hidden && RV.can(m.key, 'view')).forEach((m) => (groups[m.group] = groups[m.group] || []).push(m));
    const unread = RV.myNotifs().filter((n) => !n.read.includes(u.id)).length;
    RV.$('#sidebar').innerHTML = `
      <a class="brand brand-h" href="#/dashboard" title="Rivan EduSphere"><img class="bh-full" src="logos/logo-horizontal.png" alt="Rivan Institute of Aesthetic Science"><img class="bh-mark" src="logos/logo-mark.png" alt="Rivan"></a>
      <nav class="nav">${Object.keys(groups).map((g) => `<div class="nav-g"><div class="nav-gl">${esc(g)}</div>${groups[g].filter((m) => !m.parent).map((m) => navItem(m, groups[g])).join('')}</div>`).join('')}</nav>
      <div class="side-foot"><div class="side-user">${RV.ui.avatar(u.name, 38)}<div><b>${esc(u.name)}</b><small>${esc(RV.roleLabel(u))}</small></div></div></div>`;
    let tn = RV.$('#topnav'); if (!tn) { tn = document.createElement('nav'); tn.id = 'topnav'; tn.className = 'topnav'; RV.$('#topbar').after(tn); }
    tn.innerHTML = `<button class="tn-arr prev" aria-label="Previous" title="Previous">${ic('chevl', 18)}</button><div class="tn-track">` + RV.MODULES.filter((m) => !m.hidden && RV.can(m.key, 'view')).map((m) => `<a class="tn-i" href="#/${m.key}" data-key="${m.key}" title="${esc(modLabel(m))}">${ic(m.icon, 17)}<span>${esc(modLabel(m))}</span></a>`).join('') + `</div><button class="tn-arr next" aria-label="Next" title="Next">${ic('chevr', 18)}</button>`;
    tn.onclick = (e) => { const b = e.target.closest('.tn-arr'); if (!b) return; const t = RV.$('.tn-track', tn); t.scrollBy({ left: (b.classList.contains('next') ? 1 : -1) * Math.max(160, t.clientWidth * 0.7), behavior: 'smooth' }); };
    RV.$('.tn-track', tn).addEventListener('scroll', () => RV.updateTopnav());
    setTimeout(() => RV.updateTopnav(), 0);
    return unread;
  }

  function buildTopbar() {
    const u = RV.me(); const unread = RV.myNotifs().filter((n) => !n.read.includes(u.id)).length;
    RV.$('#topbar').innerHTML = `
      <a class="top-brand" href="#/dashboard"><img src="logos/logo-horizontal.png" alt="Rivan"></a>
      <button class="icon-btn menu-btn" id="menu-btn" aria-label="Menu">${ic('menu', 20)}</button>
      <div class="crumb"><span id="crumb-mod">Dashboard</span></div><span class="grow"></span>
      <div class="persona" id="persona" ${sessionStorage.getItem('rv_super') ? '' : 'hidden'}><button class="persona-btn" id="persona-btn" title="Switch demo role">${ic('users', 16)}<span>Viewing as <b>${esc(RV.roleShort(u))}</b></span>${ic('chevd', 14)}</button>
        <div class="menu persona-menu" id="persona-menu" hidden><div class="menu-h">Switch demo persona</div>${PERSONAS().map((p) => `<button class="menu-i ${p.id === u.id ? 'on' : ''}" data-persona="${p.id}">${RV.ui.avatar(p.name, 30)}<div><b>${esc(p.name)}</b><small>${esc(RV.roleLabel(p))}${p.instituteId ? ' · ' + esc(RV.name('institutes', p.instituteId, 'code')) : ''}</small></div></button>`).join('')}</div></div>
      <button class="icon-btn" id="nav-btn" title="Switch navigation: side / top" aria-label="Switch navigation layout">${ic('layout', 20)}</button>
      <button class="icon-btn" id="mode-btn" title="Switch light / dark mode" aria-label="Switch light or dark mode">${ic(document.documentElement.dataset.mode === 'dark' ? 'sun' : 'moon', 20)}</button>
      <div class="bell-wrap"><button class="icon-btn" id="bell" aria-label="Notifications">${ic('bell', 20)}${unread ? `<span class="dot-n">${unread > 9 ? '9+' : unread}</span>` : ''}</button><div class="menu notif-menu" id="notif-menu" hidden></div></div>
      <div class="user-wrap"><button class="user-btn" id="user-btn">${RV.ui.avatar(u.name, 34)}</button><div class="menu user-menu" id="user-menu" hidden><div class="menu-h">${esc(u.name)}<small>${esc(u.email)}</small></div><button class="menu-i" id="bg-switch">${ic('layers', 16)}<div><b>Switch background</b><small>Aurora ⇄ Lagoon</small></div></button><button class="menu-i" id="reset-demo">${ic('refresh', 16)}<div><b>Reset demo data</b><small>Restore the seeded dataset</small></div></button><button class="menu-i" id="chg-pw">${ic('lock', 16)}<div><b>Change password</b><small>Update your sign-in password</small></div></button><button class="menu-i" id="do-logout">${ic('logout', 16)}<div><b>Sign out</b></div></button></div></div>`;
  }

  function renderNotifs() {
    const u = RV.me(); const list = RV.myNotifs().slice(0, 12); const m = RV.$('#notif-menu');
    m.innerHTML = `<div class="menu-h">Notifications <button class="link-btn" id="mark-all">Mark all read</button></div>${list.length ? '' : ''}${list.length ? list.map((n) => `<a class="notif ${n.read.includes(u.id) ? '' : 'unread'}" href="${n.link || '#'}" data-nid="${n.id}"><i></i><div><b>${esc(n.title)}</b><span>${esc(n.text)}</span><small>${RV.ago(n.at)}</small></div></a>`).join('') : '<div class="menu-empty">You are all caught up.</div>'}<a class="menu-foot" href="#/notifications" data-nid="">View all notifications</a>`;
  }

  RV.updateTopnav = () => { const tn = RV.$('#topnav'); const t = tn && RV.$('.tn-track', tn); if (!t) return; tn.classList.toggle('has-ov', t.scrollWidth > t.clientWidth + 2); const p = RV.$('.prev', tn), n = RV.$('.next', tn); p.disabled = t.scrollLeft <= 2; n.disabled = t.scrollLeft + t.clientWidth >= t.scrollWidth - 2; };
  window.addEventListener('resize', () => RV.updateTopnav());
  function closeMenus(except) { ['persona-menu', 'notif-menu', 'user-menu'].forEach((id) => { const el = RV.$('#' + id); if (el && id !== except) el.hidden = true; }); }

  function wireChrome() {
    const toggle = (id, fn) => { const el = RV.$('#' + id); const was = el.hidden; closeMenus(id); el.hidden = !was; if (!el.hidden && fn) fn(); };
    RV.$('#persona-btn').onclick = (e) => { e.stopPropagation(); toggle('persona-menu'); };
    RV.$('#bell').onclick = (e) => { e.stopPropagation(); toggle('notif-menu', renderNotifs); };
    RV.$('#user-btn').onclick = (e) => { e.stopPropagation(); toggle('user-menu'); };
    RV.$('#menu-btn').onclick = () => { if (window.innerWidth > 1000) { const c = document.body.classList.toggle('side-collapsed'); localStorage.setItem('rv_side', c ? '1' : '0'); } else document.body.classList.toggle('side-open'); };
    RV.$('#persona-menu').onclick = (e) => { const b = e.target.closest('[data-persona]'); if (!b) return; RV.login(b.dataset.persona); location.hash = '#/dashboard'; boot(); RV.ui.toast('Switched persona — permissions and data scope updated.'); };
    RV.$('#notif-menu').onclick = (e) => {
      e.stopPropagation(); const u = RV.me();
      if (e.target.closest('#mark-all')) { RV.myNotifs().forEach((n) => { if (!n.read.includes(u.id)) n.read.push(u.id); }); RV.save(); renderNotifs(); buildTopbar(); wireChrome(); return; }
      const a = e.target.closest('[data-nid]'); if (a) { const n = RV.get('notifications', a.dataset.nid); if (n && !n.read.includes(u.id)) { n.read.push(u.id); RV.save(); } buildTopbar(); wireChrome(); closeMenus(); }
    };
    RV.$('#bg-switch').onclick = () => { const n = document.body.dataset.bg === 'lagoon' ? 'aurora' : 'lagoon'; document.body.dataset.bg = n; localStorage.setItem('rv_bg', n); };
    RV.$('#nav-btn').onclick = () => { const n = document.documentElement.dataset.nav === 'top' ? 'side' : 'top'; document.documentElement.dataset.nav = n; localStorage.setItem('rv_nav', n); RV.ui.toast(n === 'top' ? 'Top navigation enabled.' : 'Side navigation enabled.'); };
    RV.$('#mode-btn').onclick = () => { const n = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.mode = n; localStorage.setItem('rv_mode', n); RV.$('#mode-btn').innerHTML = ic(n === 'dark' ? 'sun' : 'moon', 20); };
    RV.$('#chg-pw').onclick = () => { closeMenus(); RV.changePassword && RV.changePassword(); }; if (RV.me().mustChange && !window.__mcShown && RV.changePassword) { window.__mcShown = 1; setTimeout(() => RV.changePassword(), 400); }
    RV.$('#do-logout').onclick = () => { RV.logout(); location.href = 'index.html'; };
    RV.$('#reset-demo').onclick = async () => { if (await RV.ui.confirm({ title: 'Reset demo data', text: 'All changes made in this prototype will be discarded and the seeded dataset restored.', confirm: 'Reset' })) { const id = RV.me().id; RV.reset(); RV.login(id); location.hash = '#/dashboard'; boot(); RV.ui.toast('Demo data restored.'); } };
  }
  document.addEventListener('click', () => closeMenus());
  document.addEventListener('click', (e) => { const p = e.target.closest('.nav-parent'); if (p) p.parentElement.classList.toggle('open'); });

  function render() {
    document.body.dataset.role = RV.role(); try { RV.certs && RV.certs.backfill(); RV.crm && RV.crm.migrate(); RV.crm && RV.crm.start && RV.crm.start(); } catch (e) { console.warn(e); }
    const key = keyOf(); const mod = RV.MODULES.find((m) => m.key === key) || RV.MODULES[0]; const host = RV.$('#view');
    RV.$$('.nav-i, .tn-i').forEach((a) => a.classList.toggle('on', a.dataset.key === mod.key));
    RV.$$('.nav-tree').forEach((t) => { const hit = !!RV.$('.nav-sub.on', t); t.classList.toggle('has-on', hit); if (hit) t.classList.add('open'); });
    const act = RV.$('.tn-i.on'); const trk = RV.$('.tn-track'); if (act && trk) { trk.scrollLeft = Math.max(0, act.offsetLeft - trk.clientWidth / 2 + act.offsetWidth / 2); RV.updateTopnav(); }
    const cm = RV.$('#crumb-mod'); if (cm) cm.innerHTML = `<small>${esc(mod.group)}</small><i class="crumb-sep" style="font-style:normal"> / </i><span>${esc(modLabel(mod))}</span>`;
    document.title = mod.title + ' · Rivan EduSphere';
    document.body.classList.remove('side-open'); window.scrollTo(0, 0); RV.ui.closeAll(); host.className = 'view fade'; host.innerHTML = '';
    if (key === 'notifications' && RV.modules.notifications) { RV.current = 'notifications'; const cm0 = RV.$('#crumb-mod'); if (cm0) cm0.innerHTML = '<small>Account</small><i class="crumb-sep" style="font-style:normal"> / </i><span>Notifications</span>'; RV.modules.notifications.render(host); return; }
    if (key === 'scan' && RV.scanLanding) { RV.scanLanding(host, paramOf()[0]); return; }
    if (!RV.can(mod.key, 'view')) { host.innerHTML = `<div class="denied">${ic('lock', 44)}<h2>Access restricted</h2><p>Your role (<b>${esc(RV.ROLES[RV.role()].label)}</b>) does not have <i>View</i> permission on <b>${esc(mod.title)}</b>. Permissions are managed in Administration → Permission Matrix.</p><a class="btn primary" href="#/dashboard">Back to dashboard</a></div>`; return; }
    try { RV.current = mod.key; RV.modules[mod.key].render(host, { params: paramOf() }); }
    catch (e) { console.error(e); host.innerHTML = `<div class="denied">${ic('alert', 40)}<h2>Module error</h2><pre>${esc(e.stack || e.message)}</pre></div>`; }
  }
  RV.rerender = render;
  RV.refreshChrome = () => { buildSidebar(); buildTopbar(); wireChrome(); render(); };
  let extT = null; /* changes from other tabs: coalesce bursts into one redraw, keep the breadcrumb */
  RV.onExternalChange = () => { clearTimeout(extT); extT = setTimeout(() => { const cm = RV.$('#crumb-mod'); const keep = cm ? cm.innerHTML : null; const m = RV.modules[RV.current]; if (m && m.onExternal) m.onExternal(); buildTopbar(); wireChrome(); const c2 = RV.$('#crumb-mod'); if (c2 && keep) c2.innerHTML = keep; }, 800); };

  function boot() { buildSidebar(); buildTopbar(); wireChrome(); render(); }
  window.addEventListener('hashchange', render);
  boot();
})();
