# 16-Minute Demo Script: Real Implementation

Nov 30, 2026 · Bugo–CDO · TVL Cookery

## About this script

This is the short, live-system version of our prototype demo: the same Carlo Bautista story, now run end to end in ICI Local 2.0 against a real backend and database. Every step uses screens, buttons and statuses that exist in the current build. All people and numbers are fictional.

The demo opens differently from the prototype. We first simulate ICI going live: the registrar imports the legacy student and grade records. One of those imported records is Carlo's older profile, **Carlos D. Bautista (STU-2023-1210)**. When Carlo applies, the system flags him against that imported record, which ties Data Migration directly to Enrollment.

The story then passes through Academic Records (Carlo is submitted as INC and referred), Reporting & Monitoring (Guidance case and reports), and closes the loop: the INC is resolved, his record is shown, and an official document is refused until his grades are finalized. Where the real system behaves differently from the prototype, the script marks it with **What changed**. The full list is in the *Prototype vs real implementation* section.

The longer 30-minute version, with optional asides, is [final-defense-demo-script.md](final-defense-demo-script.md). The prototype it is compared against is [prototype/DEMO_SCENARIO.md](../prototype/DEMO_SCENARIO.md).

**Rehearsal status (2026-11-30, Docker database):** all 12 steps were clicked through in the browser as the role accounts, including step 10 (proposed grade 78 → case closed), step 11 (Academic History) and the step 12 checks (Form 137 Blocked, teacher 403), and the on-screen results match. Not done: a stopwatch run, and **Export CSV/PDF** (it downloads a file).

## Cast and system accounts

Presenters speak; the system is signed in as a persona. Keep the two distinct when you hand off. All demo accounts share one password (set during seeding; stored in the git-ignored `.env.demo-final`).

| Persona | System role | Demo login | Used in |
| --- | --- | --- | --- |
| Carlo Bautista | Prospective Student (no login) | Enrollment Submission portal | Step 2 |
| R. Santos | Registrar Staff | `bugo_registrar` | Steps 1, 3–5, 9–12 |
| Michael Reyes | Subject Teacher | `bugo_teacher` | Steps 6, 10, 12 |
| Nicole Chua | Teacher Adviser | `bugo_adviser` | Step 7 |
| Angela Cruz | Guidance Staff | `bugo_guidance` | Steps 8–9 |

| Presenter | Covers |
| --- | --- |
| Lead Presenter | Opening, handoffs, closing |
| Data Migration representative | Part 1 |
| Enrollment Management representative | Part 2 |
| Academic Records representative | Part 3 |
| Reporting & Monitoring representative | Part 4 |

One person can cover several parts; the handoff lines still mark where the module changes.

## Pre-demo preparation

Everything below must exist before the panel arrives. Nothing in the demo should require typing setup data live.

1. **One command brings everything up** (repo root; needs `.env` with the DB, JWT and bootstrap-admin values, and the shared demo password, which it asks for once or reads from the git-ignored `.env.demo-final`):

```bash
python3 scripts/demo-up.py --fresh     # wipe, then Postgres + backend + all demo data + frontend, and save a snapshot (about a minute)
python3 scripts/demo-up.py --restore   # before every rehearsal: put the database back to the saved snapshot
python3 scripts/demo-up.py             # just make sure everything is running (seeds only an empty database)
python3 scripts/demo-up.py --stop      # shut everything down when you are finished (data is kept)
```

   It starts Docker Postgres, starts the backend with `JWT_TTL_MINUTES=60` (the default 15 expires mid-demo), creates the `bugo_*` accounts, the academic setup, the Bugo attendance window, 78 applicants, sections, assignments, Q1 grades and policies, and starts the frontend. A seed manifest left over from an older database is detected and ignored. It ends with `DEMO DATA READY`, and the demo can start at Part 1. Under the hood it runs `scripts/seed-final-demo.py`; logs are in `.demo-backend.log` and `.demo-frontend.log`.

2. **Sign everyone in no more than 20 minutes before you start** (60-minute sessions).
3. **One browser tab per persona**, each opened by typing the URL into a new blank tab (sessions are per tab; duplicating a tab copies its session):

| Tab | Account | Open at |
| --- | --- | --- |
| 1 Registrar | `bugo_registrar` | `/migration/legacy-imports` |
| 2 Public | not signed in | `/apply` |
| 3 Teacher | `bugo_teacher` | `/academic/grade-entry` |
| 4 Adviser | `bugo_adviser` | `/academic/student-monitoring` |
| 5 Guidance | `bugo_guidance` | `/reporting/guidance` |

4. **Files ready** in an easy folder for the file picker: `docs/demo-data/legacy-students-bugo.csv` (82 rows: 81 valid and one invalid birth date; Carlos Dizon Bautista, STU-2023-1210, born 2009-05-18, no LRN) and `legacy-grades-bugo-2025-2026-sem1.csv` (80 students, 800 grade cells).
5. **Optional time saver (tab 2):** fill application steps 1–5 beforehand and click **Save progress**; the draft returns after a reload. Show only the last step live.
6. **Dry run once end to end**, then run `scripts/demo-up.py --restore` so the live run starts clean.

### Setup directions

**First time on a machine**

Run every command in a terminal from the repo root (double-clicking a script only opens it in an editor). On **Windows** use **PowerShell** and `py` in place of `python3`.

1. Install and start **Docker Desktop**; install JDK 21+ (so `java -version` works), Node 22.12+ and Python 3 (on Windows, from python.org with the `py` launcher). Maven is bundled; the scripts use only Python's standard library.
2. Create `.env` from the template:

```bash
cp .env.example .env            # Windows PowerShell: copy .env.example .env
```

   Fill in `DB_PASSWORD`, `JWT_SECRET`, and a bootstrap administrator (`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, at least 12 characters). Leave `DB_USER` and `DB_URL` at their defaults. Generate a signing key for `JWT_SECRET` on any system with:

```bash
python3 -c "import secrets,base64; print(base64.b64encode(secrets.token_bytes(32)).decode())"   # Windows: py -c "..."
```

   `.env` is git-ignored; keep it private.
3. Run the setup (the first run installs the frontend packages and compiles the backend, so allow a few extra minutes):

```bash
python3 scripts/demo-up.py --fresh      # Windows: py scripts\demo-up.py --fresh
```

   It asks once for the demo password (12 or more characters) that every `bugo_*` account will share, or reads `DEMO_PASSWORD` from the git-ignored `.env.demo-final` (a single line: `DEMO_PASSWORD=...`).

**Open the application**

When `demo-up` prints `Ready`, the app is already running. Nothing else needs starting.

1. In Chrome or Edge, open **http://localhost:5173/sign-in** (the sign-in page, titled *Staff sign in*). Use the same address in every tab; `localhost` and `127.0.0.1` count as different sites and would not share anything.
2. **Tab 1, Registrar:** username `bugo_registrar`, password = the demo password, **Sign in**. Then type `http://localhost:5173/migration/legacy-imports` into the address bar (or pick *Legacy Import Review* under *Data migration* in the sidebar). You should see *Legacy Import Review* with *Import Batches (0)*.
3. **Tab 2, Public:** open a **new blank tab** and go to `http://localhost:5173/apply`. Do not sign in. You should see *Enrollment Submission*, step 1 of 6.
4. **Tab 3, Teacher:** new blank tab, `http://localhost:5173/sign-in`, sign in as `bugo_teacher`, then go to `http://localhost:5173/academic/grade-entry`.
5. **Tab 4, Adviser:** new blank tab, sign in as `bugo_adviser`, then go to `http://localhost:5173/academic/student-monitoring`.
6. **Tab 5, Guidance:** new blank tab, sign in as `bugo_guidance`, then go to `http://localhost:5173/reporting/guidance`.
7. Open each tab by typing its address into a **new blank tab**. Do not duplicate a tab (that copies its session), and do not sign out. Each tab keeps its own sign-in.
8. Check you are ready: the signed-in name shows at the top right of each tab (R. Santos, Michael Reyes, Nicole Chua, Angela Cruz), and the sign-in is good for 60 minutes. If a tab shows the sign-in page, sign in again.

The demo password is the one you chose when you first ran the setup. If the sign-in says *Invalid username or password*, see the troubleshooting table below.

**Every rehearsal and on the day**

1. Make sure Docker Desktop is running, then run `python3 scripts/demo-up.py --restore` (Windows: `py scripts\demo-up.py --restore`). It takes seconds and leaves the system exactly as it was after seeding.
2. Open the five browser tabs from the table above and sign in (60-minute sessions).
3. Start at Part 1. If a rehearsal goes wrong halfway, run `--restore` again and reopen or reload the tabs.

**When you are finished (close the demo)**

1. Close the browser tabs. (Optional: click **Sign out** in each tab first.)
2. Stop the services from the repo root:

```bash
python3 scripts/demo-up.py --stop     # Windows: py scripts\demo-up.py --stop
```

   This stops the frontend, the backend and the database container. Nothing is deleted, so the demo data and the snapshot are still there. Start again later with `python3 scripts/demo-up.py` (or `--restore` for a clean start). To free the space completely, quit Docker Desktop as well.

**If something doesn't work**

| Symptom | Fix |
| --- | --- |
| `Cannot connect to the Docker daemon`, or *Is Docker Desktop running?* | Start Docker Desktop, wait until it says it is running, and rerun |
| `'java' was not found` or the backend log shows a Java version error | Install JDK 21 or later and reopen the terminal |
| Backend did not start | Read `.demo-backend.log`; the usual cause is a missing or empty value in `.env`, or something else already using port 8081 |
| Page won't load on 5173 | Read `.demo-frontend.log`; stop anything else using port 5173 and rerun `scripts/demo-up.py` |
| Sign-in says invalid username or password | The accounts were made with a different demo password. Rerun `scripts/demo-up.py --fresh` with the password you want |
| Step 3 shows no *Duplicate flagged* | The legacy import (Step 1) was skipped, or Carlo's name or birth date differs from the script. `--restore` and start again |
| Anything else odd | `python3 scripts/demo-up.py --fresh` rebuilds everything from zero in about a minute (it replaces the saved snapshot) |

## Opening

**Lead Presenter**

“Last time we showed you a prototype of ICI Local 2.0. Today we are demonstrating the working system: a React application on a Spring Boot API and a PostgreSQL database, with real sign-ins, permissions and an audit trail.

We will follow Carlo Bautista, a Grade 11 transferee applying to TVL Cookery at ICI's Bugo–CDO campus. But before Carlo applies, we do what ICI would do on day one: bring its existing records into the new system.

The key point is the same as before: every module works from one verified student record. What is new is that the record is persisted, every action is attributed to a signed-in staff member, and the system enforces each rule on the server, not just on screen.”

**Handoff:** “We begin with Data Migration.”

---

## Part 1: Data Migration (0:30 – 2:30)

### Step 1: Import legacy student and grade records

**Module:** Data Migration · **System user:** R. Santos / Registrar Staff · **Screen:** Legacy Import Review

**Onscreen actions**

1. Sign in as R. Santos (tab 1). Open **Legacy Import Review**.
2. **Student CSV** → campus **Bugo, Cagayan de Oro** → choose `legacy-students-bugo.csv` → **Run dry-run upload**.
3. Show the result: *81 valid, 0 flagged, 1 invalid. Nothing has been written to student records yet.*
4. Open **Errors & warnings (1)**: row 63, `INVALID_DATE` (2008-02-30).
5. **Commit batch (81)** → **Commit to student records** → *Batch #1 committed: 81 student(s) created.*
6. **Grade Matrix** → academic year **2025-2026**, term **2025-2026 / 1st Semester** → choose `legacy-grades-bugo-2025-2026-sem1.csv` → **Run dry-run upload** (*80 valid … 800 grade cells*) → **Commit batch (80)** → **Commit legacy grades** → *800 legacy grade record(s) created across 80 row(s).*
7. Type `/migration/reconciliation` (not in the sidebar): **162 source rows · 161 imported · 1 not imported**.

**Data Migration representative script**

“ICI keeps student records in a separate legacy database per campus. The registrar uploads that export as a dry run first: nothing is written to the student master yet.

Each row is validated. Clean rows are marked valid; this row has an impossible birth date, so it is held back with an exact reason and never silently dropped. When the registrar commits, only valid rows become student records. One of them is Carlos D. Bautista, a learner with an older ICI record. Remember this name.

Historical grades come in as a matrix, one row per student. The system will not invent students or subjects: every row must match a student that already exists, and every column must match our academic setup. The reconciliation page then shows what each file contained against what was imported, and the one rejected row stays on record as a discrepancy.”

**What changed:** the prototype had no migration. Imports are now dry-run first, validated row by row, committed in one transaction, and reconciled against their source.

*Cut first if short on time: the reconciliation page.*

**Lead Presenter handoff:** “ICI's existing records are now in the system. Let's see what happens when a new applicant, Carlo, applies.”

---

## Part 2: Enrollment Management (2:30 – 7:00)

### Step 2: Carlo submits his transferee application

**System user:** Carlo Bautista / Prospective Student · **Screen:** Enrollment Submission (tab 2, no staff sign-in)

**Onscreen actions**

1. Walk the six steps, **Next** after each: Preferences → Student Info → Home Address → Current School → Parent / Guardian → Requirements.
2. **Preferences:** Grade 11 · Technical-Vocational-Livelihood (TVL) · `TVL_COOKERY — TVL: Cookery` · Bugo, Cagayan de Oro · Academic Term **`2026-2027 — 1st Semester`** (it defaults to 2nd Semester, change it) · Student Type **Transferee**.
3. **Student Info:** With LRN `121456789012` · Bautista / Carlo / Dizon · date of birth `05/18/2009` · Male · `09171234567` · `carlo.bautista@example.invalid` · IP community No · Mother tongue Cebuano. *The birth date and name must match the imported record for the flag to fire.*
4. **Home Address:** `Purok 3, Zone 2` · Misamis Oriental · Cagayan de Oro City · Bugo.
5. **Current School:** not currently enrolled · `Iligan City National High School` · `Iligan City, Lanao del Norte`.
6. **Parent / Guardian:** Father `Bautista, Edwin Ramos` · Mother `Bautista, Liza Dizon` · Primary guardian `Edwin Bautista`, Father, `09181234567`.
7. **Requirements:** attach any small PDF to Certificate of Completion and PSA Birth Certificate (leave Form 137 and Good Moral empty) → **Submit application**.
8. Show the confirmation: reference `APP-2026-XXXXXXXX` and status **Under identity verification**.

**Enrollment representative script**

“Carlo applies online. He gives his LRN, previous school, track, campus and guardian, and uploads the documents he has. Each step validates before he can continue.

After he submits he receives a reference number. Notice the status: *Under identity verification*. The system has already noticed that Carlo may not be new.”

**What changed:** the prototype simulated the submission with a scenario picker. Now it is a real form that stores the application and the uploaded files.

### Step 3: Resolve the possible duplicate

**System user:** R. Santos / Registrar · **Screens:** Enrollment Queue, Duplicate Records, Evaluate Applications (tab 1)

**Onscreen actions**

1. **Enrollment Queue**: Carlo's row shows **Duplicate flagged** and the next step **Resolve duplicate**.
2. **Duplicate Records** → **Review case**. Walk the side-by-side with the imported record: `APP-…` vs **`STU-2023-1210`**, **Carlo** vs **Carlos**, middle name Dizon ✓, last name ✓, **date of birth 2009-05-18 ✓**, LRN `121456789012` vs *Not recorded*.
3. Decision: **Same person: link to matched student**. Reason: `Same learner: PSA birth certificate and guardian Edwin Bautista confirm Carlos D. Bautista (STU-2023-1210) is Carlo.`
4. **Review decision** → **Confirm**. Show *Decision saved with its staff attribution and history*, with R. Santos's name and time.
5. **Evaluate Applications** → Carlo → **Review & pre-enlist** → **Review and pre-enlist** → status **Pre-enlisted**.

**Enrollment representative script**

“The system matched Carlo against the record we imported in Part 1. The rule is the same birth date plus a name similarity of at least 0.8. The first name and legacy LRN differ, but the identity details line up. After checking the PSA document and the guardian, the registrar records that they are the same person.

Instead of creating a second student, Carlo's application is linked to his existing identity, so his earlier history stays with him. The decision cannot be saved without a reason, and it is permanently recorded.”

**What changed:** the prototype had a single Merge Records button. The real system has three explicit decisions (Same person, Distinct people, Reject incoming duplicate), requires a reason, and deletes nothing.

### Step 4: Requirements checklist and the attendance gate

**System user:** R. Santos / Registrar · **Screens:** Requirements drawer, First-Week Attendance (tab 1)

**Onscreen actions**

1. On Carlo's page click **Open requirements**. For each item click **Edit**, set the status and note, **Save**:

| Item | Status | Note |
| --- | --- | --- |
| Certificate of Completion | Submitted | `Original sighted.` |
| PSA Birth Certificate | Submitted | `PSA original sighted.` |
| Form 137 / Report Card | Pending | `Requested from Iligan City National High School.` |
| Good Moral | Missing | `Not yet released by previous school.` |

2. Scroll to **Verification history**: each change shows *old status → new status*, by R. Santos, with a time. Certificate of Completion and PSA read *pending → submitted* (Carlo's portal uploads already created them as pending); Form 137 and Good Moral read *Unrecorded → …* because he did not upload them.
3. **Continue to attendance**: Documents **Incomplete**, and the only action is **Open checklist**. *That is the gate.*
4. Back in the drawer set Form 137 → `Submitted` (`Original received from Iligan City NHS.`) and Good Moral → `Submitted` (`Original submitted by guardian.`). Meter: **4 of 4 submitted**.
5. **Continue to attendance** → **Record attendance: Carlo Bautista**. **Confirm enrollment** is disabled (*Present attendance: Not verified*).
6. Keep today's date, status `present` → **Save attendance** → *Attendance date is outside the approved orientation/first-week window.*
7. Set date `06/15/2026` **and set the status to `present` again** (it resets after a refusal) → **Save attendance** → *Present attendance: **Verified***.
8. **Confirm enrollment** → confirm the three checks (documents complete, first-week attendance, no open duplicate flags). Result: *Carlo Bautista is enrolled.*

**Enrollment representative script**

“The registrar verifies each credential against the original. Carlo's Form 137 is pending and his Good Moral is missing, so his requirements are Incomplete, and the next step is blocked. Every change is saved to the audit history.

ICI requires both complete credentials and verified first-week attendance. With the documents complete, the system still refuses to confirm without attendance, and attendance outside the approved dates is rejected. Once a Present day is recorded, all checks pass. The server checks them again when we click Confirm, so the rule cannot be bypassed from the screen.”

**What changed:** the prototype “sent a follow-up notice” and required five Present days. The real system sends no messages; it records the verification. The policy is at least one Present day inside the approved window, and open duplicate cases are a third gate.

### Step 5: Place Carlo in a section

**System user:** R. Santos / Registrar · **Screens:** Enrolled & Assigned, Teacher & Adviser Assignments (tab 1)

**Onscreen actions**

1. **Continue to section allocation**. Cards: Cookery-1 **20 of 25**, Cookery-2 **Full (1 of 1)**, Cookery-3 **24 of 25**. A full section cannot be chosen.
2. Click **Cookery-1** → **Place in Cookery-1** → *Carlo Bautista placed in Cookery-1.*
3. **Teacher & Adviser Assignments** → Cookery-1 COOKFUND row → **Sync roster** → *Cookery-1 COOKFUND roster synced: 1 student added.*

**Enrollment representative script**

“Carlo is placed in Cookery-1, which still has room; a full section can't be selected. Syncing the class roster puts him in his subject teacher's grade sheet. His student number is the one from his existing record, because we linked rather than duplicated him.”

*Cut first if short on time: clicking the full section.*

**What changed:** the prototype generated a brand-new ID (STU-2026-0456). Because Carlo was linked, he keeps his original student number.

**Lead Presenter handoff:** “Carlo is officially enrolled. Now Academic Records: how his teacher and adviser see the same record.”

---

## Part 3: Academic Records (7:00 – 9:15)

*Fast-forward to the end of Quarter 1.*

### Step 6: The subject teacher submits Carlo as Incomplete

**System user:** Michael Reyes / Subject Teacher · **Screen:** Grade Entry (tab 3)

**Onscreen actions**

1. **Grade Entry** opens on *COOKFUND Cookery Fundamentals · 11 Cookery-1 · Q1*, with **20 of 21 graded**.
2. Scroll to the last row: **Carlos Dizon Bautista, STU-2023-1210**. *Point out that his legacy student number carried through the merge.*
3. Click his grade cell, type `INC`, press **Tab**. Status: **Incomplete**.
4. **Save draft** → **Submit grades** → **Confirm** → *Submitted · read-only*.

**Academic Records representative script**

“Carlo has not completed his first practical assessment, so Michael records him as INC, Incomplete, rather than entering an inaccurate number. A grade accepts 0 to 100, or the approved marks INC, NG and DRP.

Carlo appears in Michael's sheet with his original student number, and nobody re-encoded him. When Michael submits, the sheet becomes read-only.”

**What changed:** the prototype computed the grade from weighted components. The real system records one grade per subject per period. Roles are real sign-ins; the prototype used a role switcher.

### Step 7: Checkpoint: the adviser sees Carlo at risk and refers him

**System user:** Nicole Chua / Teacher Adviser · **Screen:** Student Monitoring (tab 4)

**Onscreen actions**

1. Open `/academic/student-monitoring` (the adviser lands on Withdrawal Approvals after sign-in). Signal filter **Flagged at risk only**: three students; Carlos shows **Incomplete grades (INC: 1)**.
2. **Monitor Carlos Dizon Bautista**. Referral reason: `New transferee with an INC in Cookery Fundamentals Q1 (missed practical). Please check adjustment to the new campus.`
3. **Refer to Guidance** → **Confirm** → *Referral submitted for Carlos Dizon Bautista.* Status **Referred**.

**Academic Records representative script**

“Because Carlo now has a submitted INC, he shows as at risk in his adviser's monitor. Nicole sees risk signals for her own section only, and refers him to Guidance. That opens a confidential case; counseling notes are visible only to Guidance staff, not to the adviser.”

**What changed:** the prototype's adviser wrote a free-text follow-up note. The adviser now makes a formal referral that opens a confidential Guidance case.

**Lead Presenter handoff:** “Finally, Reporting & Monitoring: how Guidance closes the loop.”

---

## Part 4: Reporting & Monitoring (9:15 – 11:30)

### Step 8: Guidance case and intervention

**System user:** Angela Cruz / Guidance Staff · **Screen:** Guidance Records (tab 5)

**Onscreen actions**

1. **Guidance Records**: case **#1, Carlos Dizon Bautista, Open**, created from the referral. Open the case.
2. **Log intervention note**: `Met Carlo and guardian. Adjusting well after transfer; make-up practical agreed with Mr. Reyes. Adviser to keep monitoring next grading period.`
3. Case status `Monitoring`; replace the pre-filled reason with `Intervention done; monitor until the INC is completed.` → **Save case status** → *Case #1 status updated to monitoring.* Intervention history (1) shows Angela Cruz and a time.

**Reporting representative script**

“Guidance sees the case Nicole opened and records what was done, so Carlo's concern has an accountable follow-up. Notes are attributed and kept; the adviser and registrar reports never show them. Carlo stays under Monitoring until his incomplete grade is completed.”

**What changed:** the prototype's intervention was a status on a report row. It is now a confidential counseling case with attributed notes and a status reason.

### Step 9: At-risk and enrollment reports

**System users:** Angela Cruz (tab 5), then R. Santos (tab 1) · **Screens:** Reports, Reporting & Monitoring

**Onscreen actions**

1. **Reports** → Signal type **Flagged at risk only**: **71 evaluated, 10 flagged** across Bugo; Carlo is among them.
2. *(Tab 1, R. Santos)* **Reporting & Monitoring** → Campus Bugo, Academic year 2026-2027, Requirements **Incomplete** → **Apply filters**: **6** enrolled students with missing originals, with the missing documents listed per student and voucher counts above.
3. *(Cut first if short)* **Export CSV**.

**Reporting representative script**

“Guidance sees every student flagged by the signals the school has configured: incomplete grades, failing grades, overdue credentials and absences. The registrar can pull every enrolled student with outstanding credentials for a campus, and export it for follow-up.”

**What changed:** the prototype's reports were static. These are live queries over the same records, filtered on the server.

**Lead Presenter handoff:** “One last screen: Carlo's record in one place, and who is allowed to see what.”

---

## Part 5: Closing the loop (11:30 – 15:00)

### Step 10: Resolve the incomplete grade (11:30 – 13:15)

**System users:** Michael Reyes / Subject Teacher (tab 3), then R. Santos / Registrar (tab 1) · **Screen:** Incomplete Grades

**Onscreen actions**

1. *(Tab 3, Teacher)* **Incomplete Grades** → Carlos's case → **Review**. Status: **Pending Teacher Submission**.
2. **Propose completed grade:** `78`. Completion note: `Make-up practical (Performance Task 1) completed and checked; Q1 grade computes to 78.` → **Submit proposal**. *The proposal does not change the grade by itself.*
3. *(Tab 1, Registrar)* **Incomplete Grades** → Carlos's case → **Review**. Status: **For Registrar Review / Update**.
4. **Finalize completion:** final grade `78`. Resolution note: `Verified make-up practical with Mr. Reyes; INC resolved to 78.` → **Record final mark and close**.
5. Show **Completed**, *final mark is 78.00*, and the history with both names.

**Academic Records representative script**

“The teacher does not overwrite the grade himself. After the make-up practical, he proposes the completed grade, and the registrar verifies and closes the case. Carlo's Q1 grade becomes 78 and the case is Completed, with both the teacher and the registrar on record.”

**What changed:** in the prototype the registrar typed the missing score and the system recomputed. Now it is a two-person flow: teacher proposal, registrar completion.

### Step 11: Carlo's academic history (13:15 – 14:00)

**System user:** R. Santos / Registrar · **Screen:** Academic History (tab 1)

**Onscreen actions**

1. **Academic History** → search `Bautista` → **Carlos Dizon Bautista**.
2. Show: STU-2023-1210, Enrolled, Cookery-1, Cookery Fundamentals Q1 **78.00\*** (submitted), **Incomplete 0 · None open**, **Credentials 4/4 Complete**.

*If the panel notices **LRN: Not recorded** on this screen:* that is expected. The legacy record `STU-2023-1210` never had an LRN, and linking in step 3 reuses the existing student identity without copying the application's LRN (`121456789012`) onto it. The LRN stays on Carlo's application. Do not edit it live.

**Academic Records representative script**

“This is Carlo's record: the identity we verified, his enrollment and section, his credentials, and the resolved incomplete grade, all under the student number ICI first gave him.”

### Step 12: The finalization guard and the access check (14:00 – 15:00)

**System users:** R. Santos / Registrar (tab 1), then Michael Reyes (tab 3) · **Screens:** Official Documents, Enrollment Queue

**Onscreen actions**

1. *(Tab 1)* **Official Documents** → search `STU-2023-1210` → select Carlos → choose Form 137 with the Bugo TVL_COOKERY policy. Verification: **Blocked**, *Some grades are not finalized*.
2. *(Tab 3, Teacher)* type `/enrollment/queue` → **Error 403**, *Enrollment Queue is only for Registrar Staff or System Administrator accounts.*

**Reporting representative script**

“The registrar can issue an official Form 137 only when every grading period is finalized. Carlo's Q1 grade is submitted but not finalized, so the system refuses to issue it. And this is the teacher trying to open the registrar's queue: the server refuses it, not just the menu. Each role sees only what it is meant to.”

**What changed:** the prototype's print was a browser print. Official documents are now policy-controlled and refuse unfinalized records. The document layout still needs ICI's approval before official use.

---

## Closing

**Lead Presenter**

“That concludes Carlo Bautista's journey through the working system.

We started by bringing ICI's legacy records in. When Carlo applied, the system matched him to his imported record, and the registrar linked rather than duplicated him. Documents and first-week attendance were enforced by the server before he could be enrolled and placed in a section.

The same record then reached his subject teacher and adviser. His incomplete grade surfaced as a risk, was referred to Guidance, and became a confidential case with an intervention on record. It was then resolved through a teacher proposal and registrar completion, and the system still refused an official document until his grades are finalized.

One verified identity, one connected history, and every action attributed to the person who took it, across Data Migration, Enrollment Management, Academic Records, and Reporting and Monitoring. Thank you for listening.”

---

## Prototype vs real implementation

Each change is called out at its step.

| Area | Prototype demo | Real implementation | Step |
| --- | --- | --- | --- |
| Starting data | Preloaded browser mock data | Legacy CSV imports: dry run, commit, reconciliation | 1 |
| Application | Scenario picker simulation | Six-step form that stores the application and uploads | 2 |
| Duplicate | One Merge Records button | Same person (link) / Distinct / Reject, reason required, history kept | 3 |
| Follow-up notice | System “sends” a notice | Verification recorded with history; no message is sent | 4 |
| Attendance gate | Five Present days | At least one Present day inside the approved window; open duplicates also block | 4 |
| Student ID | New ID generated (STU-2026-0456) | Linked student keeps the existing student number | 5 |
| Access | Role switcher | Real sign-in; each role sees only its screens and scope | 6, 12 |
| Grade entry | Weighted components computed | One grade per subject per period (0–100 or INC/NG/DRP) | 6 |
| Guidance | Status on a report row | Adviser referral opens a confidential case with attributed notes | 7–8 |
| INC resolution | Registrar types the score | Teacher proposal, registrar completion | 10 |
| Documents | Browser print | Policy-controlled; refuses unfinalized records | 12 |
| Reports | Static | Live filtered queries | 9 |

## Presentation notes

- **Keep the order.** The legacy import must come before Carlo applies, or the duplicate flag will not fire. Part 3 must come after Carlo is placed and the roster synced, or he will not be on Michael's sheet.
- **One tab per persona**, signed in before the demo, so switching is a tab change, not a login.
- **Pause on status changes:** Under identity verification, Duplicate flagged, Pre-enlisted, Incomplete, Complete, Verified, Enrolled, Placed, Incomplete (INC), Referred, Monitoring.
- **Separate presenter from persona.** “I'm signed in as R. Santos, the registrar…”
- **If the panel asks about refusals**, show one live: the out-of-window attendance date (step 4) or the Form 137 block or the teacher's 403 (step 12). Both are enforced by the server.
- **Fallback:** if the duplicate flag does not appear, the legacy import was skipped or the name/birth date was typed differently. Restore the snapshot and start again.
- **Be honest about scope.** Legacy file formats are validated on synthetic data until ICI provides real exports.
- **Notices you may be asked about:** *Mapping … not marked as real-file validated* on both imports, a leftover *Dry-run batch … staged* line next to the commit result, *School calendar has unconfigured dates* on Student Monitoring, and *1 overlap flagged* on Teacher & Adviser Assignments.
- **Cut order if running long (down to about 13 min):** the reconciliation page (step 1), clicking the full section (step 5), Export CSV (step 9), then step 11 (history).
- **Q&A backup (not in the 16 minutes):** `iligan_registrar` sees 0 Bugo applicants. Grade Approvals and Grade Finalization were on sample data in the last full rehearsal and are still For Review in Jira (ICI2-50, 51, 102); check them before offering them. Locking and finalizing the quarter is what would unblock the Form 137 in step 12.
- **Time budget (target 15:45, hard cap 16:00):** Opening 0:30 · Data Migration 2:00 · Enrollment 4:30 · Academic Records 2:15 · Reporting 2:15 · Closing the loop 3:30 · Closing 0:45.

## Jira status behind this script (2026-11-30)

Steps 1 to 6 and 8 to 9 rest on **Done** tickets: 37–39, 64, 73 (import and reconciliation), 13–19, 76–82, 97–100 (enrollment), 24, 86, 101 (grade entry), 32, 33, 57, 58 (reports and guidance). The board has no separate QA column; **For Review** is the last state before Done. These steps touch tickets still **For Review**, so rehearse them extra:

| Step | For Review tickets |
| --- | --- |
| 2 | ICI2-68 (online application) |
| 7 | ICI2-67 (adviser monitoring) |
| 10 | ICI2-28 (incomplete grade resolution) |
| 11 | ICI2-29, 103 (academic history) |
| 12 | ICI2-61 (official documents screen) |
| 1 | ICI2-40 (reconciliation backend) |
| 9 | ICI2-31 (report query engine) |

Still **To Do** and not shown: ICI2-35 (Form 137/TOR formatter) and ICI2-45 (honor rules).
