# DTLX360 – Migration from customer prototypes

Sources reviewed: dtlx360-sitev2.zip (standalone HTML admin prototype), OnThiGPLX_T51_web_v16j.zip (client), Huong dan su dung DTLX 360.docx, MeU_DTLX360_Bao_cao_Tien_do.docx, and DTLX 360 introduction PDF. The proposal estimates 23 technical groups, 12 roles and 60–80 screens/forms; the documents are requirements, not evidence of implemented parity.

## Running the current iteration

Use pnpm (lockfile present): pnpm dev. Open /preview for the admin prototype, /practice for the learner portal. These are isolated previews; authentication and real backend integration remain unchanged. Do not enter real personal information. All entered data is held in memory.

For the practice portal, use the extracted dtlx360-bank600.json (600 questions, 60 critical, 317 images embedded). Import it using the file picker, or copy it to public/practice/bank600.json before running the dev server. The attachment lives outside the connected Windows workspace; it has not been copied there automatically. No original HTML or scripts are executed.

## Implemented frontend scope

- Admin: linked CRUD for investors, training vehicles, teachers, courses, students, vehicle inspections, cabin/DAT schedules, expense invoices and examination sessions.
- Dashboard and expiry/document warnings, 9-stage manual tracking, tentative allocation by active practical teachers and valid training permits, readiness comparison from supplied program thresholds, configurable factors and in-session audit.
- Learner: JSON question bank, topics, critical/saved/wrong questions, explanations and image display, random timed B/C1 exams, scoring and critical-question failure, review and in-session history.
- No CASL. No production authentication bypass: preview routes do not set a real session or call backend APIs.

## Remaining before functional parity

- Confirm production API, server authorization and 12 role-specific portals.
- Confirm allocation rules, snapshot/lock allocation, transfer carry, and enforce center-wide capacity.
- Reports 1/2 and official forms, QR CCCD, file uploads, Excel imports and external data reconciliation.
- Full graduation/exam candidate lifecycle, sequential scoring, retakes/reservation and fee rules.
- Finance: investor submission slips, receivables, accounting, salary, budget and approval.
- Document library, quality management, advanced configuration and durable audit.
- Client: all license classes, fixed test sets, simulations/3D, practical driving videos and instructions, teacher/student sync, persistence.
- Confirm official examination parameters with customer: B current spec from old client; C1 time/count from client, passing score from admin settings. Do not represent them as verified current regulations.

## Verification

Typecheck, lint and production build are required after changes. Run pnpm test for the included Vitest suites. Browser/UAT and real data/API verification are separate gates. This iteration is not a production release.
