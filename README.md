	

# Rivan EduSphere — Workflow Prototype (POC)

Working front-end prototype of all **13 modules** from *Rivan_EduSphere_Functional_Scope_and_Workflows.pdf* and
*rivan_edusphere_management_scope.docx*: real CRUD, search/filters, role-based access and the cross-module workflows.
Pure HTML + CSS + JS (no build step, no server). Data lives in the browser's `localStorage`; every name and amount is fictional.

## Run

Open **`index.html`** (double-click, or serve via Laragon: `http://localhost/rivan_edusphere/rivan-edusphere-poc/`).
Pick a persona. Switch persona any time from **Viewing as …** in the top bar. **Reset demo data** is in the avatar menu.
Deep link: `app.html?as=admin|institute|mentor|student|telecaller|finance#/certificates`.

## Structure

```
index.html        persona login            app.html       application shell        verify.html   public certificate check
css/   theme.css (tokens, shell) · components.css (tables, forms, modals, charts) · modules.css (module UI) · login.css
js/core/   util · store (RBAC, scoping, business rules) · seed (demo data) · ui (components) · lookup · app (router/shell)
js/modules/ m01-dashboard … m13-admin      one file per module
```

## Roles (RBAC + data scoping)

| Persona                | Sees                           | Key powers                                                           |
| ---------------------- | ------------------------------ | -------------------------------------------------------------------- |
| Platform Admin         | everything                     | 1st-stage cert approval, issue/cancel, logo approval, administration |
| Institute User         | own institute only             | 2nd-stage cert approval (ownership enforced), logo upload            |
| Mentor                 | assigned batches/courses       | attendance, grading, proctoring review, correction approval          |
| Student                | own record                     | tasks/exams, corrections, chat, certificate download                 |
| Admission / Telecaller | enquiries, calls, appointments | pipeline, dialer, conversion                                         |
| Accounts / Finance     | vouchers, ledgers              | approve, payout (+TDS), reversals                                    |

Permissions are a live matrix (Administration → Permission matrix): edit it and the sidebar/actions change instantly.

## Modules & what is workable

1. **Dashboard** – role-specific KPIs, clickable enrollment-trend chart (drill-down roster), action queue, live feed.
2. **Students** – CRUD, auto ID + login, Active/Suspended/Inactive (blocks login & chat, keeps records), profile.
3. **Institutes** – CRUD, logo upload → Pending → Admin approve/reject → one Active logo; GPS geofence tester.
4. **Courses & Learning** – Draft→Published→Archived; assignments, assessments, quizzes, 7-type question bank;
   **proctored attempt player** (Off/Standard/Strict, violation log, auto-submit), 8-stage evaluation, mentor review of flags.
5. **Enrollment** – single, bulk, CSV import with validation, batch cloning, progress state machine → eligibility check.
6. **Attendance** – register with bulk marking + GPS validation, student correction requests, eligibility report.
7. **Certificates** – eligibility → Admin → Institute → Issue; return/resubmit, cancel/revoke, frozen logo & rate, QR verify, print/PDF.
8. **Accounts** – payable per issued cert (duplicate-proof), approve → pay (mode, UTR, TDS), reversals, ledger, day book, report.
9. **Admission Enquiries** – drag-and-drop kanban, 6 stages, one-click conversion to student + enrolment, conversion metrics.
10. **Appointments** – month calendar + list, reschedule/complete/cancel/no-show, auto follow-up reminders.	
11. **Telecaller** – dialer with live timer & outcome log, missed-call recovery, follow-up queue (incl. auto reminders), call log.
12. **Community Chat** – channels derived from enrolment (instant revocation), DMs, read-only announcements, blocked words,
    file rules, mentions, reports, hide/delete/mute, immutable moderation log. Open two tabs to see live sync.
13. **Administration** – users, RBAC matrix, notification rules, global settings, rate cards (locked at approval), audit log.

## Suggested demo path (≈5 min)

1. **Admin** → Certificates → approve a *Pending Admin* request. 2. **Institute** (Lotus) → approve it (rate & logo are locked).
2. **Admin** → Issue → payable created. 4. **Finance** → Accounts → approve → Pay (TDS). 5. **Admin** → cancel → see reversal in the ledger.
3. **Student** → take a Strict exam, trigger violations → **Mentor** reviews the flag timeline and publishes the result.
4. **Telecaller** → drag a lead through the funnel → *Convert to student* → credentials generated.

## POC limits

Webcam/screen-share and the QR code are simulated; “server-side” checks run in the browser; images are limited to 400 KB.
