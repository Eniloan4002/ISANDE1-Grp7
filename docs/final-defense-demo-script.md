# Final defense: 30-minute demo script

> Short version (16 minutes, one story, prototype comparison): [demo-script-16min.md](demo-script-16min.md). Its setup no longer needs the manual Academic Setup steps below; `scripts/seed-final-demo.py` now creates them.

One story, **Carlo Bautista**, a Grade 11 TVL Cookery transferee at Bugo, CDO. He moves from a legacy record through enrollment, grades, an INC and a guidance case. Each step below says who is signed in, what to click, and what the panel should see. Text to type appears under the step.

Every step was run end to end on a fresh copy of the demo database on 2026-11-30 (seed: `scripts/seed-final-demo.py`). All people and numbers are fictional.

## Timing at a glance

| Clock | Block | Speaker |
| --- | --- | --- |
| 0:00 – 8:00 | Slides: problem, scope, architecture/ERD, what changed since the prototype | |
| 8:00 – 10:00 | **A. Migration**: legacy students, legacy grades, reconciliation | |
| 10:00 – 11:30 | **B. Carlo applies online** | |
| 11:30 – 13:00 | **C. Duplicate detection and merge** | |
| 13:00 – 14:30 | **D. Requirements checklist and its gate** | |
| 14:30 – 16:30 | **E. Attendance gate, confirm enrollment, section placement** | |
| 16:30 – 18:00 | **F. Teacher encodes grades with an INC** | |
| 18:00 – 19:30 | **G. Adviser monitoring and referral to Guidance** | |
| 19:30 – 20:30 | **H. Guidance case and intervention** | |
| 20:30 – 22:00 | **I. INC resolution and academic history** | |
| 22:00 – 23:30 | **J. Official document guard and access control** | |
| 23:30 – 25:00 | Wrap-up slide (data volume, testing, limitations) | |
| 25:00 – 30:00 | Q&A buffer | |

If you run long, cut in this order: A3 (reconciliation), the D report aside, H's Reports page, the J audit log.

---

## Before the defense (do the day before, then again 20 minutes before)

### 1. Database state

The demo must **start after seeding and before Part A**. The legacy import has to happen before Carlo applies; otherwise no duplicate flag fires.

The current `ici-demo` database has already been rehearsed: imports done, Carlo applied and merged. Rebuild it once, then keep a snapshot:

1. Fresh database, backend with the bootstrap admin, Bugo accounts (`provision-review-accounts.py --prefix bugo --campus-code BUGO`).
2. Academic setup (Setup screen):
   - Academic year `2025-2026` (2025-06-16 to 2026-04-03), term `SEM1` (2025-06-16 to 2025-10-31), periods `Q1` (2025-06-16 to 2025-08-22) and `Q2` (2025-08-25 to 2025-10-31)
   - Academic year `2026-2027` (2026-06-15 to 2027-04-02), term `SEM1` (2026-06-15 to 2026-10-30) with `Q1`/`Q2`, term `SEM2` (2026-11-03 to 2027-04-02) with `Q3`/`Q4`
   - Subjects `ORALCOM`, `GENMATH`, `ELS`, `PEH1`, `COOKFUND`, `CSS1`, `BUSMATH`, `CREATIVEW`
   - Bugo attendance window for 2026-2027 1st Semester: first week **2026-06-15 to 2026-06-19**, orientation 2026-06-11 to 2026-06-12
3. `python3 scripts/seed-final-demo.py` (prints `DEMO DATA READY`).
4. Snapshot it:

```bash
docker exec ici-demo-database-1 pg_dump -U ici_local -Fc ici_local > ~/ici-demo-before-part-a.dump
```

To reset before each rehearsal and before the defense: stop the backend, then run

```bash
docker exec ici-demo-database-1 psql -U ici_local -d postgres -c "DROP DATABASE ici_local WITH (FORCE)" -c "CREATE DATABASE ici_local OWNER ici_local"
```

```bash
docker exec -i ici-demo-database-1 pg_restore -U ici_local -d ici_local < ~/ici-demo-before-part-a.dump
```

Then start the backend again.

### 2. Session length

Set `JWT_TTL_MINUTES=60` in `.env` (60 is the maximum; the default 15 expires mid-defense). Restart the backend after changing it. Sign everyone in **no more than 20 minutes before** you start.

### 3. Browser tabs

Sessions are stored per tab, so each role lives in its own tab. Open each tab by typing the URL into a **new blank tab**; don't duplicate a tab, because that copies its session.

| Tab | Account | Open at |
| --- | --- | --- |
| 1 Registrar | `bugo_registrar` (R. Santos) | `/migration/legacy-imports` |
| 2 Public | not signed in | `/apply` |
| 3 Teacher | `bugo_teacher` (Michael Reyes) | `/academic/grade-entry` |
| 4 Adviser | `bugo_adviser` (Nicole Chua) | `/academic/advisory` |
| 5 Guidance | `bugo_guidance` (Angela Cruz) | `/reporting/guidance` |
| 6 Other campus | `iligan_registrar` | `/enrollment/queue` |

Keep `docs/demo-data/legacy-students-bugo.csv` and `legacy-grades-bugo-2025-2026-sem1.csv` in an easy-to-reach folder for the file picker.

**Optional time saver (tab 2):** fill steps 1–5 of the application beforehand and click **Save progress**; the draft comes back after a reload on the same browser. Then show only steps 5–6 live.

### 4. Stay off these screens

- **Grade Approvals** and **Grade Finalization** still run on built-in sample data ("Mathematics 9 · 9-Rizal", "11-STEM-A"), not the database. Don't open them.

---

## A. Migration (8:00 – 10:00) · Tab 1, Registrar

**A1. Legacy student import**
1. **Legacy Import Review** → **Student CSV** is selected → Campus **Bugo, Cagayan de Oro** → choose the file → **Run dry-run upload**.
   - File: `docs/demo-data/legacy-students-bugo.csv`
2. Point out: *Dry-run batch staged (81 valid, 0 flagged, 1 invalid). Nothing has been written yet.*
3. Click the **Errors & warnings (1)** tab: row `STU-2025-0081`, `INVALID_DATE` (birth date 2008-02-30).
4. **Commit batch (81)** → **Commit to student records**.
   - Result: *Batch #1 committed: 81 student(s) created.*

> Say: "Imports always dry-run first. Bad rows are kept out and reported, never silently dropped."

**A2. Legacy grade matrix**
1. **Grade Matrix** → Academic year **2025-2026** → Academic term **2025-2026 / 1st Semester** → choose the file → **Run dry-run upload**.
   - File: `docs/demo-data/legacy-grades-bugo-2025-2026-sem1.csv`
   - Result: *80 valid … 800 grade cells*
2. **Commit batch (80)** → **Commit legacy grades**.
   - Result: *800 legacy grade record(s) created across 80 row(s).*

**A3. Cutover reconciliation** (cut first if short on time)
1. Open `/migration/reconciliation` (not in the sidebar; type it). Stats: **162 source rows · 161 imported · 1 not imported**.
2. Grade-matrix row → **Sign off** → tick the confirmation → **Sign off batch**.
   - Note: `Totals checked against the legacy grade sheet.`

> Say: "The old system can only be retired once every batch is signed off, and the student batch still has its one discrepancy on record."

---

## B. Carlo applies online (10:00 – 11:30) · Tab 2, Public

Fill the 6 steps, clicking **Next** after each.

**Step 1 – Preferences**
- Grade Level: `Grade 11`
- Track: `Technical-Vocational-Livelihood (TVL)`
- Strand: `TVL_COOKERY — TVL: Cookery`
- Campus: `Bugo, Cagayan de Oro`
- Academic Term: **`2026-2027 — 1st Semester`** (it defaults to 2nd Semester, so change it)
- Student Type: `Transferee`

**Step 2 – Student Info**
- LRN status: `With LRN`; LRN: `121456789012`
- Last / First / Middle: `Bautista` / `Carlo` / `Dizon`
- Date of birth: `05/18/2009`; Sex: `Male`
- Contact: `09171234567`; Email: `carlo.bautista@example.invalid`
- IP community: `No`; Mother tongue: `Cebuano`

**Step 3 – Home Address**
- Street: `Purok 3, Zone 2` · Province: `Misamis Oriental` · City: `Cagayan de Oro City` · Barangay: `Bugo`

**Step 4 – Current School**
- Currently enrolled: `No`
- School: `Iligan City National High School`
- Address: `Iligan City, Lanao del Norte`

**Step 5 – Parent / Guardian**
- Father: `Bautista, Edwin Ramos` · Mother: `Bautista, Liza Dizon`
- Primary guardian: `Edwin Bautista` · Relationship: `Father` · Contact: `09181234567`

**Step 6 – Requirements** (optional) attach any small PDF to Certificate of Completion and PSA → **Submit application**.

- Result: a reference number like `APP-2026-XXXXXXXX`, and queue status **Under identity verification**.

> Say: "The system has already noticed Carlo might not be new."

---

## C. Duplicate detection and merge (11:30 – 13:00) · Tab 1, Registrar

1. **Enrollment Queue** → Carlo shows **Duplicate flagged** (Duplicate flags = 1) → **Resolve duplicate**. The applicant page shows *Possible duplicate — review needed*.
2. **Duplicate Records** → **Review case**. Walk through the side-by-side:
   - `APP-…` vs **`STU-2023-1210`**, **Carlo** vs **Carlos**, middle name Dizon ✓, last name ✓, **DOB 2009-05-18 ✓**, LRN `121456789012` vs *Not recorded*.
3. Decision: `Same person: link to matched student`
   - Reason: `Same learner: PSA birth certificate and guardian Edwin Bautista confirm Carlos D. Bautista (STU-2023-1210) is Carlo.`
4. **Review decision** → **Confirm** → *Decision saved with its staff attribution and history*; the history shows R. Santos.
5. **Evaluate Applications** → Carlo (**Review & pre-enlist**) → **Review and pre-enlist** → status **Pre-enlisted**.

> Say: "The rule is same birth date plus name similarity of at least 0.8. A conflicting LRN would block the link. We keep his 2023 record instead of creating a second student."

---

## D. Requirements checklist and its gate (13:00 – 14:30) · Tab 1

1. On Carlo's page click **Open requirements** (the drawer opens). For each item click **Edit**, set the status, add the note, then **Save**:

| Item | Status | Note |
| --- | --- | --- |
| Certificate of Completion | Submitted | `Original sighted.` |
| PSA Birth Certificate | Submitted | `PSA original sighted.` |
| Form 137 / Report Card | Pending | `Requested from Iligan City National High School.` |
| Good Moral | Missing | `Not yet released by previous school.` |

2. Scroll to **Verification history**: each change shows *Unrecorded → status*, by R. Santos, with a timestamp.
3. **Continue to attendance**. Carlo's row shows Documents **Incomplete**, and his only action is **Open checklist**; there is no Record attendance yet. *That is the gate.*
4. *(Optional aside, 20 s)* **Reporting & Monitoring** → Campus Bugo, Year 2026-2027, Requirements **Incomplete** → **Apply filters**: 6 enrolled students with missing originals.
5. Back in the requirements drawer:
   - Form 137 → `Submitted`, note `Original received from Iligan City NHS.`
   - Good Moral → `Submitted`, note `Original submitted by guardian.`
   - History now shows *pending → submitted* and *missing → submitted*.

---

## E. Attendance gate, confirm, place (14:30 – 16:30) · Tab 1

1. **Continue to attendance** → **Record attendance: Carlo Bautista**. The confirmation panel shows *Documents: Complete · Present attendance: **Not verified***, and **Confirm enrollment** is disabled.
2. Show the date rule: leave today's date, Status `present` → **Save attendance**.
   - Result: *Attendance date is outside the approved orientation/first-week window.*
3. Attendance date: `06/15/2026`, Status: `present` → **Save attendance** → *Present attendance: **Verified***.
4. **Confirm enrollment**. The dialog lists 3 checks (documents complete, first-week attendance, no open duplicate flags) → **Confirm enrollment**.
5. **Continue to section allocation →**. Cards: Cookery-1 **20 of 25**, Cookery-2 **Full (1 of 1)**, Cookery-3 **24 of 25**.
   - Click Cookery-2: nothing happens (a full section can't be chosen).
   - Click **Cookery-1** → **Place in Cookery-1** → *Carlo Bautista placed in Cookery-1.*
6. **Teacher & Adviser Assignments**. The page opens on 2026-2027 / 1st Semester. In **Class offerings**, Cookery-1 COOKFUND row → **Sync roster**.
   - Result: *Cookery-1 COOKFUND roster synced: 1 student added.*

---

## F. Teacher encodes grades with an INC (16:30 – 18:00) · Tab 3, Teacher

1. **Grade Entry** opens on *COOKFUND Cookery Fundamentals · 11 Cookery-1 · Q1*, with **20 of 21 graded**.
2. Scroll to the last row: **Carlos Dizon Bautista, STU-2023-1210**. *Point out that his legacy student number carried through the merge.*
3. Click his grade cell, type `INC`, press **Tab**. Status: **Incomplete**.
4. **Save draft** → **Submit grades** → **Confirm**. Result: *Submitted · read-only*.
5. **Incomplete Grades** → **Review 2** (Carlos). Status: *Pending Teacher Submission*. Log a follow-up:
   - Type: `In person`
   - Note: `Carlo missed Performance Task 1 (practical). Make-up practical scheduled next week.`
   - **Save follow-up**

---

## G. Adviser monitoring and referral (18:00 – 19:30) · Tab 4, Adviser

1. **Advisory Class**: Cookery-1, roster (21) includes **Carlos Dizon Bautista · Enrolled · Complete**. The view is read-only.
2. **Student Monitoring** → Signal filter **Flagged at risk only**. Three students: two with *Overdue credentials*, and Carlos with **Incomplete grades (INC: 1)**.
3. **Monitor Carlos Dizon Bautista**. Signal cards: INC 1, failing 0, missing 0, absences 0.
4. Referral reason:
   - `New transferee with an INC in Cookery Fundamentals Q1 (missed practical). Please check adjustment to the new campus.`
5. **Refer to Guidance** → **Confirm** → status **Referred**.

> Say: "The adviser sees risk signals only for their own section and can't read counseling notes."

---

## H. Guidance case and intervention (19:30 – 20:30) · Tab 5, Guidance

1. **Guidance Records**: case **#1, Carlos Dizon Bautista, Open**, created from the referral.
2. Intervention note → **Log intervention note**:
   - `Met Carlo and guardian. Adjusting well after transfer; make-up practical agreed with Mr. Reyes. Adviser to keep monitoring next grading period.`
3. Case status `Monitoring`, reason `Intervention done; monitor until the INC is completed.` → **Save case status**.
   - Intervention history (1) shows Angela Cruz and a timestamp.
4. *(Optional)* **Reports** → Signal type **Flagged at risk only**: 71 evaluated, 10 flagged across Bugo.

---

## I. INC resolution and academic history (20:30 – 22:00)

**Tab 3, Teacher:** Incomplete Grades → **Review 2** → Propose completed grade:
- Proposed grade: `78`
- Completion note: `Make-up practical (Performance Task 1) completed and checked; Q1 grade computes to 78.`
- **Submit proposal**. *The proposal does not change the grade by itself.*

**Tab 1, Registrar:** **Incomplete Grades** → **Review 2** (status *For Registrar Review / Update*) → Finalize completion:
- Final grade: `78`
- Resolution note: `Verified make-up practical with Mr. Reyes; INC resolved to 78.`
- **Record final mark and close**. Result: **Completed**, *final mark is 78.00*; the history shows 3 entries by 2 people.

**Academic History** → search `Bautista` → Carlos:
- Cookery Fundamentals Q1 **78.00\*** (submitted), Incomplete **0 · None open**, Credentials **4/4 Complete**, Cookery-1, Enrolled.

---

## J. Integrity guard and access control (22:00 – 23:30)

1. **Tab 1, Official Documents** → search `STU-2023-1210` → select Carlos → Form 137 with the Bugo TVL_COOKERY policy:
   - Verification **Blocked**: *Some grades are not finalized*.
   > Say: "An official Form 137 can't be issued until every grading period in the term is finalized."
2. **Tab 3, Teacher:** go to `/enrollment/queue`. Result: **Error 403**, *Enrollment Queue is only for Registrar Staff or System Administrator accounts.*
3. **Tab 6, Iligan registrar:** Enrollment Queue shows **0** applicants; the campus list only offers Iligan Main. Optionally paste Carlo's applicant URL from tab 1: *Application not found* (the server enforces it too).
4. *(Optional, admin account)* **Audit Log**: every change above, with who, when and before/after values.

---

## Known issues to avoid or explain

| Issue | Handling |
| --- | --- |
| Grade Approvals and Grade Finalization show sample data | Don't open them. If asked: the backend finalize endpoint exists; that UI is the open ICI2-25 wiring task |
| Merged record shows **LRN not recorded** | Linking keeps the canonical legacy record as-is; the application keeps the LRN. Say it is a known follow-up |
| Attendance entry shows "Recorded by staff #2" | Cosmetic (shows the ID, not the name) |
| Incomplete Grades filter reads "All case statuss" | Cosmetic typo |
| Seeded students have long IDs (`STU-98e4cfdc-…`) | Generated IDs; legacy students keep their `STU-2025-xxxx` numbers |
| Export CSV/PDF, Preview draft PDF, Print record | Not exercised in the test run (they download files); try each once before the defense |

## Fixes made while testing this script

- Public form: clicking **Next** on step 5 submitted the application immediately, skipping the upload/review step (`EnrollmentSubmission.jsx`).
- "Grade Grade 11" labels for online applicants on Attendance, Enrolled & Assigned and Official Documents.
- Teacher & Adviser Assignments opened with *"The selected term does not belong to the selected academic year"*.
- Added **Sync roster** to class offerings, replacing the `seed-final-demo.py --sync-classes` terminal step.
