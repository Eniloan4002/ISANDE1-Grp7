# Demo legacy-import files (Bugo–CDO)

Fictional data for Part 1 of the final demo scripts ([16-minute](../demo-script-16min.md), [30-minute](../final-defense-demo-script.md)): Data Migration. All names, numbers and grades are invented. `scripts/demo-up.py --fresh` prepares everything these files need.

| File | Import | Rows | Expected result |
| --- | --- | --- | --- |
| `legacy-students-bugo.csv` | Legacy Import Review → Upload legacy student CSV, campus **Bugo** | 82 | 81 valid, 1 invalid (`STU-2025-0081`, birth date 2008-02-30 → `INVALID_DATE`) |
| `legacy-grades-bugo-2025-2026-sem1.csv` | Upload historical grade matrix CSV, campus **Bugo**, academic year **2025–2026**, 1st-semester term | 80 | 80 valid, 800 grade cells (incl. 2 `INC`); blank cells create no record |

Row 42 of the student file is the demo's legacy record: **Carlos Dizon Bautista**, `STU-2023-1210`, no LRN (old records predate LRNs), born **2009-05-18**, Male, Iligan City National High School, TVL_COOKERY. For the duplicate flag to fire, Carlo's live application must use the same birth date and a first and last name close to these (Carlo Bautista matches; the rule is same birth date plus name similarity ≥ 0.8). The legacy record must have no LRN, or the same LRN as the application: the app refuses to link records whose LRNs conflict. He has no row in the grade file.

## Setup required before uploading the grade file

`scripts/seed-final-demo.py` (run by `scripts/demo-up.py`) already creates all of the following. The grade import itself never creates setup data; on a database not seeded that way, create these in **Academic setup** first:

- Academic year `2025-2026` with a 1st-semester term and grading periods coded `Q1` and `Q2`.
- Subjects coded `ORALCOM`, `GENMATH`, `ELS`, `PEH1`, `COOKFUND`, `CSS1`, `BUSMATH`, `CREATIVEW`.

Import the student file and commit it first; grade rows only match students that already exist at Bugo.

## Data volume

Per the grading rubric (70+ rows per table), these files add 81 students, 162 import rows and 800 legacy grade values. They do not fill applications, enrollments, sections, requirements, attendance, current grades or guidance tables; `scripts/seed-final-demo.py` seeds those (78 applicants, 70 enrolled and placed, sections, Q1 grades, policies), which together with these files meets the 70+ rows target.
