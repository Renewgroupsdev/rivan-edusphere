/* Course QR codes — dependency-free QR encoder (byte mode, ECC level M, versions 1-10) + scan landing page.
   Modelled on the ERP "Branch / Franchise QR code" flow: generate -> preview -> download, and the QR opens a landing page that logs the scan. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const ic = RV.icon; const esc = RV.esc;

  /* ---------- QR encoder ---------- */
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // ECC codewords per block, level M, versions 1..10
  const BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]; // number of blocks, level M
  const rawModules = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const gmul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  const rsDivisor = (deg) => { const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < r.length; j++) { r[j] = gmul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = gmul(root, 2); } return r; };
  const rsRemainder = (data, div) => { const r = new Array(div.length).fill(0); data.forEach((b) => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gmul(c, f); }); }); return r; };

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 1, cap = 0;
    for (; ver <= 10; ver++) { cap = Math.floor(rawModules(ver) / 8) - ECC[ver] * BLK[ver]; if (4 + (ver <= 9 ? 8 : 16) + bytes.length * 8 <= cap * 8) break; }
    if (ver > 10) throw new Error('Link is too long for the QR code.');
    const bits = []; const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, ver <= 9 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    for (let p = 0xEC; bits.length < cap * 8; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }

    /* error correction + interleave */
    const nb = BLK[ver], ec = ECC[ver], raw = Math.floor(rawModules(ver) / 8), nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb); const div = rsDivisor(ec); const blocks = []; let k = 0;
    for (let i = 0; i < nb; i++) { const d = data.slice(k, k + shortLen - ec + (i < nShort ? 0 : 1)); k += d.length; const e = rsRemainder(d, div); if (i < nShort) d.push(0); blocks.push(d.concat(e)); }
    const out = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ec || j >= nShort) out.push(b[i]); });

    /* matrix */
    const size = ver * 4 + 17; const M = Array.from({ length: size }, () => new Array(size).fill(false)); const F = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, v) => { M[y][x] = v; F[y][x] = true; };
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const pos = []; if (ver > 1) { const n = Math.floor(ver / 7) + 2; const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2; pos.push(6); for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p); }
    pos.forEach((px, i) => pos.forEach((py, j) => { if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const formatBits = (mask) => { const d = mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const bits15 = ((d << 10) | r) ^ 0x5412; const b = (i) => ((bits15 >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, b(i)); setF(8, 7, b(6)); setF(8, 8, b(7)); setF(7, 8, b(8)); for (let i = 9; i < 15; i++) setF(14 - i, 8, b(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) setF(8, size - 15 + i, b(i)); setF(8, size - 8, true); };
    formatBits(0);
    if (ver >= 7) { let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const bits18 = (ver << 12) | r; for (let i = 0; i < 18; i++) { const bit = ((bits18 >>> i) & 1) !== 0; const a = size - 11 + (i % 3), b = Math.floor(i / 3); setF(a, b, bit); setF(b, a, bit); } }
    let bi = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) { const x = right - j; const up = ((right + 1) & 2) === 0; const y = up ? size - 1 - vert : vert; if (!F[y][x] && bi < out.length * 8) { M[y][x] = ((out[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; } } }

    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
    const apply = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!F[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; };
    const penalty = () => { let p = 0; const lines = [];
      for (let y = 0; y < size; y++) { lines.push(M[y].slice()); } for (let x = 0; x < size; x++) lines.push(M.map((r) => r[x]));
      lines.forEach((ln) => { let run = 1; for (let i = 1; i <= ln.length; i++) { if (i < ln.length && ln[i] === ln[i - 1]) run++; else { if (run >= 5) p += 3 + (run - 5); run = 1; } }
        const s = ln.map((v) => (v ? 1 : 0)).join(''); [/10111010000/g, /00001011101/g].forEach((re) => { let m; while ((m = re.exec(s))) { p += 40; re.lastIndex = m.index + 1; } }); });
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) if (M[y][x] === M[y][x + 1] && M[y][x] === M[y + 1][x] && M[y][x] === M[y + 1][x + 1]) p += 3;
      let dark = 0; M.forEach((r) => r.forEach((v) => { if (v) dark++; })); const total = size * size; p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10; return p; };
    let best = 0, bestP = Infinity; for (let m = 0; m < 8; m++) { apply(m); formatBits(m); const p = penalty(); if (p < bestP) { bestP = p; best = m; } apply(m); }
    apply(best); formatBits(best);
    return { size, get: (x, y) => M[y][x] };
  }

  function svg(text, opt) {
    opt = opt || {}; const q = encode(text); const m = opt.margin == null ? 2 : opt.margin; const n = q.size + m * 2; let d = '';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) d += `M${x + m} ${y + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="${opt.dark || '#0b1b3f'}"/></svg>`;
  }
  function png(text, width) {
    const q = encode(text); const m = 2; const n = q.size + m * 2; const scale = Math.max(1, Math.floor((width || 320) / n)); const c = document.createElement('canvas'); c.width = c.height = n * scale; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#0b1b3f'; for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) g.fillRect((x + m) * scale, (y + m) * scale, scale, scale);
    return c.toDataURL('image/png');
  }
  RV.qr = { svg, png, encode };

  /* ---------- course QR dialog ---------- */
  const defaultBase = () => { const u = (RV.db.settings && RV.db.settings.publicUrl) || (location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0]); return u; };
  const scansOf = (c) => (RV.db.qrScans || []).filter((x) => x.courseId === c.id);
  const targetOf = (c, base) => base.replace(/#.*$/, '') + '#/scan/' + encodeURIComponent(c.code);

  RV.courseQr = (c) => {
    const canSet = RV.can('courses', 'edit'); let base = defaultBase();
    const m = UI.modal({ title: 'Course QR code', subtitle: esc(c.name) + ' · ' + esc(c.code), size: 'md',
      body: '<div id="qr-b"></div>', footer: [{ label: 'Close', cls: 'ghost' }, { label: 'Print', cls: 'ghost', icon: 'file', close: false, onClick: () => { print(); return false; } }, { label: 'Copy link', cls: 'ghost', close: false, onClick: () => { copy(); return false; } }, { label: 'Download PNG', cls: 'primary', icon: 'download', close: false, onClick: () => { download(); return false; } }] });
    const host = RV.$('#qr-b', m.el);
    const link = () => targetOf(c, base);
    const local = () => /^(file:|https?:\/\/(localhost|127\.|\[::1\]))/i.test(base);
    const draw = () => { let s = ''; let err = ''; try { s = svg(link(), { margin: 2 }); } catch (e) { err = e.message; }
      const sc = scansOf(c);
      host.innerHTML = `${local() ? `<div class="qr-warn">${ic('alert', 16)}<span>The link points at <b>${esc(base)}</b> — a phone cannot open a local file or "localhost". Enter this app's public / LAN address below before sharing the QR.</span></div>` : ''}
        <div class="qr-wrap"><div class="qr-img">${err ? `<p class="muted">${esc(err)}</p>` : s}</div>
        <div class="qr-side"><div class="qr-cap"><b>${esc(c.name)}</b><small>${esc(c.code)} · ${c.hours} hrs · ${esc(c.mode)}</small></div>${UI.badge(c.status)}<div class="qr-stat"><b>${sc.length}</b><small>scan${sc.length === 1 ? '' : 's'} logged${sc.length ? ' · last ' + RV.fmtDate(sc[sc.length - 1].at.slice(0, 10)) : ''}</small></div></div></div>
        ${canSet ? `<div class="field"><label>Public app URL <small class="muted">(what the QR opens)</small></label><div class="qr-url"><input id="qr-base" value="${esc(base)}" placeholder="https://your-domain/app.html"><button class="btn ghost sm" id="qr-apply" type="button">Update</button></div></div>` : ''}
        <div class="qr-link"><small class="muted">Scan target</small><code>${esc(link())}</code></div><p class="muted qr-note">Scanning opens a landing page for this course and logs the scan, like the branch QR in the ERP.</p>`;
    };
    const download = () => { try { const a = document.createElement('a'); a.href = png(link(), 640); a.download = 'qr-' + c.code + '.png'; a.click(); } catch (e) { UI.toast(e.message, 'err'); } };
    const copy = () => { const t = link(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => UI.toast('Link copied.'), () => UI.toast(t)); };
    const print = () => { const w = window.open('', '_blank'); if (!w) return UI.toast('Allow pop-ups to print.', 'warn'); w.document.write(`<title>${esc(c.code)} QR</title><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>${esc(c.name)}</h2><p>${esc(c.code)} · ${c.hours} hrs · ${esc(c.mode)}</p><div style="width:320px;margin:20px auto">${svg(link())}</div><p style="font-size:13px;color:#555">Scan to open the course page</p><script>setTimeout(function(){window.print()},300)<\/script></body>`); w.document.close(); };
    host.addEventListener('click', (e) => { if (e.target.closest('#qr-apply')) { const v = RV.$('#qr-base', host).value.trim(); if (!v) return UI.toast('Enter a URL.', 'warn'); base = v; RV.db.settings.publicUrl = v; RV.save(); draw(); } });
    draw();
  };


  /* ---------- certificate QR (one per enrollment, shown in the student profile) ---------- */
  /* Scanning opens verify.html?e=<enrollment>, a public page: course not completed -> certificate not issued -> original certificate. */
  const certBase = () => { const b = defaultBase().replace(/#.*$/, ''); return b.replace(/[^/]*$/, ''); };
  const certScan = {
    url: (e) => certBase() + 'verify.html?e=' + encodeURIComponent(e.id),
    state: (e) => {
      const certs = RV.db.certificates.filter((x) => x.studentId === e.studentId && x.courseId === e.courseId);
      const issued = certs.find((x) => x.status === 'Issued'); if (issued) return { kind: 'issued', cert: issued };
      const dead = certs.find((x) => x.status === 'Revoked' || x.status === 'Cancelled'); if (dead) return { kind: 'revoked', cert: dead };
      if (e.state !== 'Completed') return { kind: 'incomplete' };
      return { kind: 'pending', cert: certs[0] || null };
    },
    label: (s) => ({ issued: ['Certificate issued', 'green'], revoked: ['Certificate withdrawn', 'red'], incomplete: ['Course not completed', 'amber'], pending: ['Certificate not issued', 'blue'] }[s.kind]),
    view: (e) => {
      const st = certScan.state(e); const stu = RV.get('students', e.studentId) || {}; const crs = RV.get('courses', e.courseId) || {};
      const head = `<div class="cs-head"><b>${esc(stu.name || e.studentId)}</b><small>${esc(crs.name || e.courseId)}${crs.code ? ' · ' + esc(crs.code) : ''}</small></div>`;
      if (st.kind === 'issued') return `<div class="verify ok">${ic('check', 28)}<div><b>Authentic — certificate issued</b><small>No. ${esc(st.cert.certNo)}</small></div></div>${head}<div class="cert-scale">${RV.certArt(st.cert)}</div>`;
      if (st.kind === 'revoked') return `<div class="verify bad">${ic('ban', 28)}<div><b>Certificate ${esc(st.cert.status.toLowerCase())}</b><small>${esc(st.cert.certNo || '')} is no longer valid.</small></div></div>${head}`;
      if (st.kind === 'incomplete') return `<div class="verify warn">${ic('clock', 28)}<div><b>Course not completed</b><small>Progress ${e.progress || 0}% · ${esc(e.state || 'Not Started')}. A certificate is issued after the course is completed and approved.</small></div></div>${head}<div class="meter-row cs-bar">${UI.bar(e.progress || 0)}<b>${e.progress || 0}%</b></div>`;
      return `<div class="verify info">${ic('file', 28)}<div><b>Certificate not issued yet</b><small>Course completed. ${st.cert ? 'Current stage: ' + esc(st.cert.status) + '.' : 'Eligibility is being checked.'}</small></div></div>${head}`;
    },
    open: (e) => UI.modal({ title: 'Certificate status', subtitle: esc((RV.get('courses', e.courseId) || {}).name || ''), size: certScan.state(e).kind === 'issued' ? 'lg' : 'md', body: certScan.view(e),
      footer: [{ label: 'Close', cls: 'ghost' }, { label: 'Open public page', cls: 'ghost', icon: 'link', close: false, onClick: () => { window.open(certScan.url(e), '_blank'); return false; } }] })
  };
  RV.certScan = certScan;

  /* ---------- scan landing (#/scan/<course code>) ---------- */
  RV.scanLanding = (host, code) => {
    const c = RV.db.courses.find((x) => x.code === decodeURIComponent(code || ''));
    const bad = !c;
    if (c) { RV.db.qrScans = RV.db.qrScans || []; const u = RV.me(); RV.db.qrScans.push({ id: RV.uid('QS', 4), courseId: c.id, at: RV.stamp(), by: u ? u.id : '', device: (navigator.userAgent || '').slice(0, 80) }); RV.audit('courses', 'QR scan', c.code); RV.save(); }
    const mine = c && RV.role() === 'student' && RV.db.enrollments.some((e) => e.courseId === c.id && e.studentId === (RV.me() || {}).studentId);
    host.innerHTML = `<div class="scan-page"><div class="scan-card">${bad ? `<div class="scan-ic bad">${ic('alert', 34)}</div><h1>QR code not recognised</h1><p class="muted">This course code does not exist any more. Ask the institute for a fresh QR code.</p><a class="btn primary" href="#/dashboard">Go to dashboard</a>`
      : `<div class="scan-ic">${ic('check', 34)}</div><h1>Thanks for scanning!</h1><p class="muted">You scanned the code for</p><h2>${esc(c.name)}</h2><div class="scan-tags"><span class="pill brass">${esc(c.code)}</span>${UI.badge(c.status)}</div>
      ${UI.kv([['Duration', c.hours + ' hours'], ['Delivery', esc(c.mode)], ['Level', esc(c.level || '—')], ['Category', esc(c.category || '—')]])}
      ${c.outcomes ? `<p class="scan-out">${esc(c.outcomes)}</p>` : ''}
      ${c.status !== 'Published' ? '<p class="muted">This course is not open for enrollment right now.</p>' : mine ? '<p class="scan-ok">You are enrolled in this course.</p>' : RV.role() === 'student' ? '<p class="muted">Ask your institute to enrol you in this course.</p>' : ''}
      <a class="btn primary" href="#/courses">${mine || RV.role() !== 'student' ? 'Open courses' : 'Browse courses'}</a>`}</div></div>`;
    document.title = (c ? c.name : 'Course QR') + ' · Rivan EduSphere';
  };
})();
