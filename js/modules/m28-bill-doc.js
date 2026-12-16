/* m28 — shared bill layout for receipts and invoices (on screen and print). Always a white "paper" sheet, readable in light and dark mode. */
(function () {
  'use strict';
  const RV = window.RV; const UI = RV.ui; const esc = RV.esc;
  const B = (RV.bill = RV.bill || {});
  const ORG = { name: 'Rivan Institute of Aesthetic Science', lines: ['Rivan EduSphere · Academic & Accounts office'] };

  B.css = `.bd{background:#fff;color:#1b2740;border:1px solid #d9e1ee;border-radius:14px;padding:30px 32px;font:13px/1.55 "Segoe UI",Arial,sans-serif;max-width:860px;margin:0 auto;position:relative;overflow:hidden}
.bd *{box-sizing:border-box}.bd h1,.bd h6,.bd p{margin:0}
.bd-top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap}
.bd-brand img{height:46px;display:block}.bd-brand small{display:block;margin-top:6px;color:#5d6b86;font-size:11.5px}
.bd-ttl{text-align:right}.bd .bd-ttl h1{font-size:26px;letter-spacing:.14em;color:#13306b!important;font-weight:800;font-family:inherit!important;text-shadow:none}
.bd .bd-no{display:block;margin-top:2px;font-weight:700;color:#41507a!important}
.bd-stamp{display:inline-block;margin-top:8px;padding:3px 14px;border:2px solid currentColor;border-radius:6px;font-weight:800;letter-spacing:.12em;font-size:12px;text-transform:uppercase;transform:rotate(-3deg)}
.bd-stamp.green{color:#1f8a52}.bd-stamp.amber{color:#b9791a}.bd-stamp.red{color:#c0392b}.bd-stamp.blue{color:#1768c4}
.bd-band{height:5px;border-radius:4px;margin:18px 0 20px;background:linear-gradient(90deg,#13306b,#2f7fd0 60%,#c9a45c)}
.bd-grid{display:grid;grid-template-columns:1.1fr 1fr;gap:22px;margin-bottom:20px}
.bd-grid h6{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#8a6a24;margin-bottom:6px;font-weight:800}
.bd-grid .nm{font-size:16px;font-weight:700;color:#13306b}.bd-grid p{color:#4b5a78}
.bd-dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px}.bd-dl dt{color:#6b7a96}.bd-dl dd{margin:0;font-weight:600;text-align:right}
.bd-t{width:100%;border-collapse:collapse;margin:6px 0 4px}
.bd-t th{background:#13306b;color:#fff;text-align:left;padding:9px 12px;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.bd-t th:first-child{border-radius:8px 0 0 0}.bd-t th:last-child{border-radius:0 8px 0 0}
.bd-t td{padding:10px 12px;border-bottom:1px solid #e3e9f3;vertical-align:top}.bd-t tbody tr:nth-child(even) td{background:#f7f9fd}
.bd-t .r,.bd-t th.r{text-align:right}.bd-t td small{display:block;color:#6b7a96;font-size:11.5px}.bd-t tr.hl td{background:#fff6dc!important;font-weight:700}
.bd-sum{display:grid;grid-template-columns:1fr 290px;gap:22px;margin-top:14px;align-items:start}
.bd-words{color:#4b5a78;font-size:12px}.bd-words b{display:block;color:#13306b;font-size:13px;margin-top:2px}
.bd-tot{border:1px solid #d9e1ee;border-radius:10px;overflow:hidden}
.bd-tot div{display:flex;justify-content:space-between;gap:12px;padding:8px 14px;border-bottom:1px solid #e9eef7}.bd-tot div:last-child{border:0}
.bd-tot .st{background:#eef4fc;font-weight:800;color:#13306b;font-size:14px}.bd-tot .due{background:#fff3f1;color:#c0392b;font-weight:800;font-size:14px}.bd-tot .ok{background:#eaf7ef;color:#1f8a52;font-weight:800;font-size:14px}
.bd-h{margin:20px 0 6px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#8a6a24;font-weight:800}
.bd-note{margin-top:16px;padding:10px 14px;border-left:3px solid #c9a45c;background:#fbf8ef;color:#4b5a78;border-radius:0 8px 8px 0}
.bd-foot{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-top:30px;padding-top:14px;border-top:1px dashed #c6d0e2;color:#6b7a96;font-size:11.5px}
.bd-sig{min-width:190px;text-align:center}.bd-sig i{display:block;border-bottom:1px solid #8a97b3;height:34px;margin-bottom:4px}
@media (max-width:640px){.bd{padding:18px}.bd-grid,.bd-sum{grid-template-columns:1fr}.bd-ttl{text-align:left}}
@media print{.bd{border:0;border-radius:0;box-shadow:none;padding:0;max-width:none}.bd-stamp{transform:none}}`;
  (function inject() { if (document.getElementById('bd-css')) return; const s = document.createElement('style'); s.id = 'bd-css'; s.textContent = B.css; document.head.appendChild(s); })();

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (n) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''));
  const three = (n) => (n >= 100 ? ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n));
  B.words = (amt) => { let n = Math.round(+amt || 0); if (!n) return 'Zero rupees only'; const out = []; const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1e3); n %= 1e3;
    if (cr) out.push(three(cr) + ' Crore'); if (lk) out.push(two(lk) + ' Lakh'); if (th) out.push(two(th) + ' Thousand'); if (n) out.push(three(n)); return out.join(' ') + ' rupees only'; };

  /* spec: { kind, title, number, date, status:[label,tone], party:{label,name,lines[]}, meta:[[k,v]], cols:[..], items:[{desc,sub,detail,amount}],
             totals:[[label,value,cls]], words:number, history:{title,head:[..],rows:[[..]],hl:index}, note, issuer:{name,lines} } */
  B.html = (o) => {
    const money = RV.money; const iss = o.issuer || ORG; const logo = new URL('logos/logo-horizontal.png', location.href).href; const cols = o.cols || ['Description', 'Details', 'Amount'];
    const hist = o.history && o.history.rows.length ? `<div class="bd-h">${esc(o.history.title)}</div><table class="bd-t"><thead><tr>${o.history.head.map((h, i) => `<th class="${i === o.history.head.length - 1 ? 'r' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${o.history.rows.map((r, ri) => `<tr class="${ri === o.history.hl ? 'hl' : ''}">${r.map((c, i) => `<td class="${i === r.length - 1 ? 'r' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
    return `<div class="bd"><div class="bd-top"><div class="bd-brand"><img src="${logo}" alt="Rivan" onerror="this.style.display='none'"><small>${esc(iss.name)}${(iss.lines || []).map((l) => '<br>' + esc(l)).join('')}</small></div>
      <div class="bd-ttl"><h1>${esc(o.title)}</h1><span class="bd-no">No. ${esc(o.number)}</span>${o.status ? `<span class="bd-stamp ${o.status[1] || 'blue'}">${esc(o.status[0])}</span>` : ''}</div></div><div class="bd-band"></div>
      <div class="bd-grid"><div><h6>${esc(o.party.label)}</h6><div class="nm">${esc(o.party.name)}</div>${(o.party.lines || []).map((l) => `<p>${esc(l)}</p>`).join('')}</div>
        <div><h6>Details</h6><dl class="bd-dl">${[['Date', RV.fmtDate(o.date)]].concat(o.meta || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl></div></div>
      <table class="bd-t"><thead><tr><th style="width:36px">#</th>${cols.map((c, i) => `<th class="${i === cols.length - 1 ? 'r' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${o.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.desc)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</td>${cols.length > 2 ? `<td>${esc(it.detail || '')}</td>` : ''}<td class="r">${money(it.amount)}</td></tr>`).join('')}</tbody></table>
      <div class="bd-sum"><div class="bd-words">Amount in words<b>${esc(B.words(o.words != null ? o.words : 0))}</b></div><div class="bd-tot">${o.totals.map(([l, v, c]) => `<div class="${c || ''}"><span>${esc(l)}</span><b>${money(v)}</b></div>`).join('')}</div></div>
      ${hist}${o.note ? `<div class="bd-note">${esc(o.note)}</div>` : ''}
      <div class="bd-foot"><span>This is a computer-generated document${o.kind === 'invoice' ? ' and is not a tax invoice' : ' and does not need a signature'}.</span><div class="bd-sig"><i></i>Authorised signatory</div></div></div>`;
  };

  B.print = (o) => { const w = window.open('', '_blank'); if (!w) return UI.toast('Allow pop-ups to print.', 'warn');
    w.document.open(); w.document.write(`<html><head><title>${esc(o.number)}</title><style>body{margin:28px;background:#fff}${B.css}</style></head><body>${B.html(o)}<script>window.onload=()=>setTimeout(()=>window.print(),400)<\/script></body></html>`); w.document.close(); };

  /* open a bill in a modal; opts.footer = extra buttons (shown before Print) */
  B.show = (o, opts) => { opts = opts || {};
    return UI.modal({ title: opts.title || o.title + ' ' + o.number, subtitle: opts.subtitle, size: 'lg', body: `<div class="bd-wrap">${B.html(o)}</div>`,
      footer: [{ label: 'Close', cls: 'ghost' }].concat(opts.footer || []).concat([{ label: 'Print / save PDF', cls: 'primary', icon: 'download', close: false, onClick: () => B.print(o) }]) }); };
})();
