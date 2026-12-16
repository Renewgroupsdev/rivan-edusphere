(function () {
  'use strict';
  const RV = window.RV; RV.load(); document.body.dataset.bg = localStorage.getItem('rv_bg') || 'aurora';
  const ICONS = { super: 'star', admin: 'shield', institute: 'building', mentor: 'book', student: 'user', telecaller: 'phone', counsellor: 'chat', finance: 'wallet' };
  const $ = (id) => document.getElementById(id); const err = $('login-err'); const form = $('login-form');
  const show = (m) => { err.hidden = !m; err.textContent = m || ''; };
  const K = 'rv_fail'; const lockLeft = () => { const t = +sessionStorage.getItem('rv_lock') || 0; return Math.max(0, Math.ceil((t - Date.now()) / 1000)); };
  let timer = null; const tick = () => { const s = lockLeft(); $('lf-go').disabled = s > 0; if (s > 0) { show('Too many attempts. Try again in ' + s + 's.'); timer = setTimeout(tick, 1000); } else if (timer) { show(''); timer = null; } };
  form.addEventListener('submit', (e) => {
    e.preventDefault(); if (lockLeft() > 0) return tick();
    const r = RV.authenticate($('lf-user').value, $('lf-pw').value);
    if (!r.ok) { const n = (+sessionStorage.getItem(K) || 0) + 1; sessionStorage.setItem(K, n); if (n >= 5) { sessionStorage.setItem(K, 0); sessionStorage.setItem('rv_lock', Date.now() + 30000); return tick(); } show(r.error); $('lf-pw').value = ''; $('lf-pw').focus(); return; }
    sessionStorage.setItem(K, 0); RV.login(r.user.id); if (r.user.super) sessionStorage.setItem('rv_super', '1'); else sessionStorage.removeItem('rv_super');
    location.href = 'app.html#/dashboard';
  });
  $('lf-eye').onclick = () => { const p = $('lf-pw'); const t = p.type === 'password'; p.type = t ? 'text' : 'password'; $('lf-eye').textContent = t ? 'Hide' : 'Show'; };
  $('demo-pw').textContent = RV.DEMO_PW;
  $('persona-grid').innerHTML = ['super', 'admin', 'institute', 'mentor', 'student', 'telecaller', 'counsellor', 'finance'].map((r) => {
    const u = r === 'super' ? RV.db.users.find((x) => x.super && x.status === 'Active') : RV.db.users.find((x) => x.role === r && !x.super && x.status === 'Active'); if (!u) return ''; const R = r === 'super' ? { label: 'Super Admin', blurb: 'Unrestricted control' } : RV.ROLES[r];
    return `<button type="button" class="persona-card" data-u="${RV.esc(u.username)}"><span class="pc-ic">${RV.icon(ICONS[r], 22)}</span><span class="pc-t"><b>${R.label}</b><small>${RV.esc(R.blurb)}</small><em>@${RV.esc(u.username)} · ${RV.esc(u.name)}</em></span>${RV.icon('arrow', 18)}</button>`;
  }).join('');
  $('persona-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (!b) return; $('lf-user').value = b.dataset.u; $('lf-pw').value = RV.DEMO_PW; show(''); $('lf-go').focus(); });
  tick();
})();
(function () {
  const b = document.createElement('button'); b.className = 'bg-fab'; b.title = 'Switch background'; b.innerHTML = RV.icon('layers', 18) + '<span>Background</span>';
  b.onclick = () => { const n = document.body.dataset.bg === 'lagoon' ? 'aurora' : 'lagoon'; document.body.dataset.bg = n; localStorage.setItem('rv_bg', n); };
  document.body.appendChild(b);
})();
