#!/usr/bin/env python3
"""Prepare the final cross-module demo (Bugo-CDO) through the running backend's real APIs.

Run once on a disposable local database with the backend running (first start: BOOTSTRAP_ADMIN_ENABLED=true).
It creates the bugo_* accounts, the academic setup and all demo records itself:
    python3 scripts/seed-final-demo.py
Prompts are skipped when DEMO_PASSWORD, BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD are set.
Or use scripts/demo-up.sh, which also starts Postgres, the backend and the frontend.

All people, numbers and grades are fictional. Passwords are prompted privately and never stored.
"""
import argparse
import csv
import getpass
import json
import os
import random
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / '.demo-final-seed.json'
LEGACY_CSV = ROOT / 'docs' / 'demo-data' / 'legacy-students-bugo.csv'
YEAR, TERM_CODE, PERIOD = '2026-2027', 'SEM1', 'Q1'
PERSONAS = {'bugo_registrar': 'R. Santos', 'bugo_adviser': 'Nicole Chua', 'bugo_teacher': 'Michael Reyes',
            'bugo_guidance': 'Angela Cruz', 'bugo_principal': 'Bugo Principal (demo)', 'bugo_cashier_ref': 'Bugo Cashiering (demo)'}
ACCOUNT_ROLES = {'bugo_registrar': 'ROLE_REGISTRAR', 'bugo_adviser': 'ROLE_ADVISER', 'bugo_teacher': 'ROLE_TEACHER',
                 'bugo_guidance': 'ROLE_GUIDANCE', 'bugo_principal': 'ROLE_PRINCIPAL', 'bugo_cashier_ref': 'ROLE_CASHIER_REF'}
SECTIONS = [  # name, program, room, capacity, students placed now
    ('Cookery-1', 'TVL_COOKERY', 'Cookery Lab 1', 25, 20),
    ('Cookery-2', 'TVL_COOKERY', 'Cookery Lab 2', 1, 1),
    ('Cookery-3', 'TVL_COOKERY', 'Cookery Lab 3', 25, 24),
    ('ICT-1', 'TVL_ICT', 'ICT Lab 1', 30, 25),
]
CLASS_SUBJECT = {'TVL_COOKERY': 'COOKFUND', 'TVL_ICT': 'CSS1'}
QUEUE_ONLY = [('submitted', 3), ('pre_enlisted', 3), ('documents_complete', 2)]
LAST = """Abrenica Acuna Advincula Agustin Alvarado Ambrosio Andrada Antonio Apostol Aragon Araneta Arroyo Atienza
Austria Avila Bagsit Balderas Banaag Bandiola Barcelona Basa Bermudez Bernardo Bolante Borja Briones Bulatao
Bustamante Caballero Cajucom Calma Canlas Carpio Casilao Castro Cayabyab Cinco Coloma Cuenca Dacanay Dagdag
Dantes Diaz Dimaculangan Divinagracia Dulay Eugenio Fabian Fontanilla Francisco Galvez Garalde Gregorio Guinto
Gutierrez Ibanez Inocencio Jimenez Juarez Lacuesta Ladera Lansangan Laurel Legaspi Leyva Llamas Lozada Luna
Madrigal Magno Mangubat Maravilla Mariano Matias Mendiola Molina Morales Natividad Nolasco Oliveros Ordonez
Pamintuan Paredes Pineda Ponce Quinto Ramirez Rivera Robles Roque Saavedra Samonte Santiago Sarmiento Sison
Suarez Tabora Tolentino Torres Umali Valencia Velasco Vergara Yulo Zamora""".split()
FIRST = """Aaron Abigail Adrian Alyssa Angelo Bianca Carl Clarisse Darren Denise Edward Ella Francis Frances Gian
Gwen Hans Hazel Ian Irish Jake Jasmine Joshua Joy Kevin Kim Leo Lyka Marco Mika Neil Nina Paul Pia Ralph Rina
Sean Shaira Troy Tricia""".split()


SETUP_SUBJECTS = [('ORALCOM', 'Oral Communication'), ('GENMATH', 'General Mathematics'), ('ELS', 'Earth and Life Science'),
                  ('PEH1', 'Physical Education and Health 1'), ('COOKFUND', 'Cookery Fundamentals'),
                  ('CSS1', 'Computer Systems Servicing 1'), ('BUSMATH', 'Business Mathematics'), ('CREATIVEW', 'Creative Writing')]
SETUP_YEARS = [  # label, start, end, [(term code, name, start, end, [(period code, sequence, start, end)])]
    ('2025-2026', '2025-06-16', '2026-04-03', [
        ('SEM1', '1st Semester', '2025-06-16', '2025-10-31', [('Q1', 1, '2025-06-16', '2025-08-22'), ('Q2', 2, '2025-08-25', '2025-10-31')])]),
    ('2026-2027', '2026-06-15', '2027-04-02', [
        ('SEM1', '1st Semester', '2026-06-15', '2026-10-30', [('Q1', 1, '2026-06-15', '2026-08-21'), ('Q2', 2, '2026-08-24', '2026-10-30')]),
        ('SEM2', '2nd Semester', '2026-11-03', '2027-04-02', [('Q3', 1, '2026-11-03', '2027-01-15'), ('Q4', 2, '2027-01-18', '2027-04-02')])]),
]
ATTENDANCE_WINDOW = {'startsOn': '2026-06-15', 'endsOn': '2026-06-19', 'orientationStartsOn': '2026-06-11', 'orientationEndsOn': '2026-06-12',
                     'approvalNote': 'FICTIONAL final-demo schedule only; not an approved ICI calendar.'}


class Api:
    def __init__(self, base):
        self.base, self.token = base, None

    def call(self, path, method='GET', body=None):
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        req = urllib.request.Request(self.base + '/api' + path, headers=headers, method=method,
                                     data=None if body is None else json.dumps(body).encode())
        try:
            with urllib.request.urlopen(req, timeout=90) as response:
                raw = response.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as error:
            try:
                detail = json.loads(error.read()).get('detail', 'Request rejected')
            except (ValueError, AttributeError):
                detail = 'Request rejected'
            raise RuntimeError(f'{method} {path}: HTTP {error.code}: {detail}') from None

    def login(self, username, password):
        self.token = self.call('/auth/login', 'POST', {'username': username, 'password': password})['accessToken']
        return self

    def logout(self):
        if self.token:
            try:
                self.call('/auth/logout', 'POST', {})
            finally:
                self.token = None


def items(result):
    return result.get('items', result) if isinstance(result, dict) else result


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--base-url', default='http://127.0.0.1:8081')
    parser.add_argument('--sync-classes', action='store_true', help='Add newly placed students (Carlo) to the class rosters')
    args = parser.parse_args()
    origin = urllib.parse.urlsplit(args.base_url)
    if origin.scheme != 'http' or origin.hostname not in ('127.0.0.1', 'localhost', '::1') or origin.path not in ('', '/'):
        parser.error('Use a localhost backend origin; this seeds a local demo database only.')
    base = args.base_url.rstrip('/')
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {'baseUrl': base, 'done': [], 'applications': []}

    def save():
        temporary = MANIFEST.with_suffix('.tmp')
        temporary.write_text(json.dumps(manifest, indent=2) + '\n')  # fictional IDs only, no credentials
        os.replace(temporary, MANIFEST)

    def done(step):
        return step in manifest['done']

    def mark(step):
        manifest['done'].append(step)
        save()
        print('  done:', step, flush=True)

    demo_password = os.environ.get('DEMO_PASSWORD') or getpass.getpass('Demo password for the bugo_* accounts: ')
    admin_credentials = []

    def admin_login():
        """Sign in as the administrator, asking for the credentials at most once per run."""
        if not admin_credentials:
            admin_credentials.append(os.environ.get('BOOTSTRAP_ADMIN_USERNAME') or input('Administrator username: ').strip())
            admin_credentials.append(os.environ.get('BOOTSTRAP_ADMIN_PASSWORD') or getpass.getpass('Administrator password: '))
        # demo-up.py treats the backend as up on its first HTTP answer, but the bootstrap administrator is created
        # just after Tomcat starts listening, so a first sign-in on a fresh database can briefly return 401.
        deadline = time.time() + 30
        while True:
            try:
                return Api(base).login(*admin_credentials)
            except RuntimeError as error:
                if 'HTTP 401' not in str(error) or time.time() > deadline:
                    raise
                time.sleep(2)
    registrar = Api(base)

    def manifest_matches_database():
        """A manifest left over from an earlier database would make the seed skip steps; detect that and start over."""
        if not manifest['done']:
            return True
        try:
            probe = Api(base).login('bugo_registrar', demo_password)
        except RuntimeError:
            return False  # accounts are gone: the database was recreated
        try:
            if manifest['applications']:
                probe.call(f"/applications/{manifest['applications'][0]['id']}/enrollment")
        except RuntimeError:
            return False
        finally:
            probe.logout()
        return True

    if not args.sync_classes and not manifest_matches_database():
        print('  Found a seed manifest from a different database; starting over.', flush=True)
        manifest.clear()
        manifest.update({'baseUrl': base, 'done': [], 'applications': []})
        save()

    if args.sync_classes:
        registrar.login('bugo_registrar', demo_password)
        try:
            for offering in manifest.get('offerings', []):
                result = registrar.call(f"/academic/class-offerings/{offering['classId']}/members/sync?academicYearId={manifest['yearId']}&termId={manifest['termId']}", 'POST')
                print(f"{offering['section']} {offering['subject']}: added {result.get('addedMembers', 0)} student(s)")
        finally:
            registrar.logout()
        return

    # 1. Administrator: persona names and the Iligan-only registrar for the campus-access aside.
    if not done('accounts'):
        admin = admin_login()
        try:
            bugo_campus = next(c['id'] for c in admin.call('/admin/accounts/reference-data')['campuses'] if c['code'] == 'BUGO')
            for username, full_name in PERSONAS.items():
                found = [a for a in items(admin.call('/admin/accounts?search=' + urllib.parse.quote(username))) if a['username'] == username]
                if not found:  # create the Bugo account (no need to run provision-review-accounts.py first)
                    admin.call('/admin/accounts', 'POST', {'username': username, 'email': f'{username}@example.invalid', 'fullName': full_name,
                                                           'password': demo_password, 'role': ACCOUNT_ROLES[username], 'campusIds': [bugo_campus]})
                    print('  created account:', username, flush=True)
                    found = [a for a in items(admin.call('/admin/accounts?search=' + urllib.parse.quote(username))) if a['username'] == username]
                account = admin.call(f"/admin/accounts/{found[0]['id']}")
                if account['fullName'] != full_name:
                    admin.call(f"/admin/accounts/{account['id']}", 'PUT', {
                        'username': username, 'email': account['email'], 'fullName': full_name, 'version': account['version'],
                        'grants': [{'role': g['role'], 'campusId': g['campusId']} for g in account['grants']],
                        'reason': 'Final demo persona name (fictional).'})
            if not [a for a in items(admin.call('/admin/accounts?search=iligan_registrar')) if a['username'] == 'iligan_registrar']:
                campuses = admin.call('/admin/accounts/reference-data')['campuses']
                iligan = next(c['id'] for c in campuses if c['code'] == 'ILIGAN')
                admin.call('/admin/accounts', 'POST', {'username': 'iligan_registrar', 'email': 'iligan_registrar@example.invalid',
                                                      'fullName': 'Iligan Registrar (demo)', 'password': demo_password,
                                                      'role': 'ROLE_REGISTRAR', 'campusIds': [iligan]})
        finally:
            admin.logout()
        mark('accounts')

    registrar.login('bugo_registrar', demo_password)
    try:
        # 1b. Academic setup (years, terms, grading periods, subjects), so no manual Setup-screen work is needed. Idempotent.
        if not done('setup'):
            # Subjects, years, terms and grading periods are global setup: since ICI2-91 only setup.manage
            # (administrators) may create them, so this part runs as the administrator.
            admin = admin_login()
            try:
                have_subjects = {s['code'] for s in items(admin.call('/setup/subjects'))}
                for code, name in SETUP_SUBJECTS:
                    if code not in have_subjects:
                        admin.call('/setup/subjects', 'POST', {'code': code, 'name': name, 'units': 1, 'active': True})
                for label, y_start, y_end, terms in SETUP_YEARS:
                    existing_year = next((y for y in items(admin.call('/setup/academic-years')) if y['label'] == label), None)
                    year_row = existing_year or admin.call('/setup/academic-years', 'POST', {'label': label, 'startsOn': y_start, 'endsOn': y_end})
                    for t_code, t_name, t_start, t_end, periods in terms:
                        existing_term = next((t for t in items(admin.call(f"/setup/terms?academicYearId={year_row['id']}")) if t['code'] == t_code), None)
                        term_row = existing_term or admin.call('/setup/terms', 'POST', {'academicYearId': year_row['id'], 'code': t_code, 'name': t_name, 'startsOn': t_start, 'endsOn': t_end})
                        have_periods = {p['code'] for p in items(admin.call(f"/setup/grading-periods?termId={term_row['id']}"))}
                        for p_code, sequence, p_start, p_end in periods:
                            if p_code not in have_periods:
                                admin.call('/setup/grading-periods', 'POST', {'termId': term_row['id'], 'code': p_code, 'sequence': sequence, 'startsOn': p_start, 'endsOn': p_end})
            finally:
                admin.logout()
            ref0 = registrar.call('/intake/reference-data')
            bugo0 = next(c for c in ref0['campuses'] if c['code'] == 'BUGO')
            term0 = next(t for t in ref0['terms'] if t['academicYear'] == YEAR and t['code'] == TERM_CODE)
            window_path = f"/enrollment/attendance-window?campusId={bugo0['id']}&termId={term0['id']}"
            current_window = registrar.call(window_path)
            if not current_window.get('configured'):
                registrar.call(window_path, 'PUT', {**ATTENDANCE_WINDOW, 'version': current_window.get('version', 0)})
            mark('setup')

        ref = registrar.call('/intake/reference-data')
        campus = next(c for c in ref['campuses'] if c['code'] == 'BUGO')
        programs = {p['code']: p for p in ref['programs']}
        term = next(t for t in ref['terms'] if t['academicYear'] == YEAR and t['code'] == TERM_CODE)
        year = next(y for y in registrar.call('/setup/academic-years') if y['label'] == YEAR)
        manifest.update({'campusId': campus['id'], 'termId': term['id'], 'yearId': year['id']})
        save()

        # 2. Sections (Cookery-1/2 may already exist from the database setup).
        if not done('sections'):
            existing = {s['name']: s for s in items(registrar.call(f"/sections?campusId={campus['id']}&termId={term['id']}"))}
            for name, program, room, capacity, _ in SECTIONS:
                if name not in existing:
                    registrar.call('/sections', 'POST', {'campusId': campus['id'], 'termId': term['id'], 'programId': programs[program]['id'],
                                                         'name': name, 'gradeLevel': '11', 'room': room, 'capacity': capacity})
            mark('sections')
        sections = {s['name']: s for s in items(registrar.call(f"/sections?campusId={campus['id']}&termId={term['id']}"))}

        # 3. Applicants: 70 enrolled and placed, 8 left in the queue at different stages.
        legacy = {row['Last Name'] for row in csv.DictReader(LEGACY_CSV.open(encoding='utf-8'))} if LEGACY_CSV.exists() else set()
        surnames = [n for n in LAST if n not in legacy and n != 'Bautista']
        rng = random.Random(2026)
        plan = [(name, program) for name, program, _, _, count in SECTIONS for _ in range(count)] + \
               [(stage, 'TVL_COOKERY') for stage, count in QUEUE_ONLY for _ in range(count)]
        if len(surnames) < len(plan):
            raise RuntimeError('Not enough distinct surnames for the plan.')
        first_week = ['2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19']

        def detail(app_id):
            return registrar.call(f'/applications/{app_id}/enrollment')

        for index, (target, program) in enumerate(plan):
            if index < len(manifest['applications']):
                continue
            first, last = FIRST[index % len(FIRST)], surnames[index]
            app = registrar.call('/intake/applications', 'POST', {
                'campusId': campus['id'], 'termId': term['id'], 'programId': programs[program]['id'], 'category': 'new',
                'firstName': first, 'lastName': last, 'birthDate': f'2010-{index % 12 + 1:02d}-{index % 28 + 1:02d}',
                'lrn': f'1366{20260000 + index:08d}', 'voucher': rng.choice(['QVR', 'QVR', 'ESC', 'REGULAR']), 'track': 'TVL',
                'gradeLevel': '11', 'district': 'Bugo', 'transportRoute': 'Bugo - Puerto',
                'previousSchool': rng.choice(['Bugo National High School', 'Puerto National High School', 'Agusan National High School']),
                'email': f'{first.lower()}.{last.lower()}@example.invalid',
                'guardians': [{'fullName': f'{rng.choice(FIRST)} {last}', 'relationship': 'Parent', 'phone': f'0917{5000000 + index:07d}',
                               'address': 'Bugo, Cagayan de Oro (fictional)', 'primaryContact': True}]})
            if app['status'] != 'submitted':
                raise RuntimeError(f'{first} {last} was flagged ({app["status"]}); records kept for review.')
            if target != 'submitted':
                app = registrar.call(f"/intake/applications/{app['id']}/review", 'POST', {'version': app['version']})
                for item in detail(app['id'])['checklist']['items']:
                    if not item['mandatory']:
                        continue
                    status = 'pending' if target == 'pre_enlisted' and item['code'] in ('FORM137', 'GOOD_MORAL') else 'submitted'
                    registrar.call(f"/applications/{app['id']}/requirements/{urllib.parse.quote(item['code'])}", 'PUT',
                                   {'status': status, 'notes': 'Original sighted (fictional demo record).' if status == 'submitted' else 'Requested from previous school.',
                                    'version': item['version']})
            if target in sections:
                registrar.call(f"/applications/{app['id']}/attendance/{rng.choice(first_week)}", 'PUT', {'status': 'present', 'version': 0})
                ready = detail(app['id'])
                registrar.call(f"/applications/{app['id']}/confirm-enrollment", 'POST', {'version': ready['application']['version']})
                enrollment = detail(app['id'])['enrollment']
                registrar.call(f"/enrollments/{enrollment['id']}/section", 'PUT', {'sectionId': sections[target]['id'], 'version': enrollment['version']})
            manifest['applications'].append({'id': app['id'], 'name': f'{first} {last}', 'target': target})
            save()
            if (index + 1) % 10 == 0:
                print(f'  applicants prepared: {index + 1}/{len(plan)}', flush=True)
        if not done('applicants'):
            mark('applicants')

        # 4. Adviser for Cookery-1 and one graded class per section, all taught by bugo_teacher.
        def assignments():
            return registrar.call(f"/academic/assignments?academicYearId={year['id']}&termId={term['id']}&campusId={campus['id']}")
        if not done('assignments'):
            current = assignments()
            adviser = next(a for a in current['advisers'] if a['name'] == PERSONAS['bugo_adviser'])
            teacher = next(t for t in current['teachers'] if t['name'] == PERSONAS['bugo_teacher'])
            subjects = {s['code']: s for s in current['subjects']}
            row = next(s for s in current['sections'] if s['name'] == 'Cookery-1')
            if row.get('adviserId') != adviser['id']:
                registrar.call(f"/academic/sections/{row['id']}/adviser", 'PUT', {'academicYearId': year['id'], 'termId': term['id'], 'adviserId': adviser['id'], 'version': row['version']})
            have = {(c['section'], c['subjectCode']) for c in current['classes']}
            for name, program, *_ in SECTIONS:
                if (name, CLASS_SUBJECT[program]) not in have:
                    registrar.call('/academic/class-offerings', 'POST', {'academicYearId': year['id'], 'termId': term['id'], 'sectionId': sections[name]['id'],
                                                                         'subjectId': subjects[CLASS_SUBJECT[program]]['id'], 'teacherId': teacher['id']})
            mark('assignments')
        manifest['offerings'] = [{'classId': c['classId'], 'section': c['section'], 'subject': c['subjectCode']} for c in assignments()['classes']]
        save()

        # 5. Guidance thresholds and an approved Form 137 policy (illustrative values, not ICI policy).
        if not done('policies'):
            policy = registrar.call(f"/guidance/policies/{campus['id']}/{term['id']}")
            registrar.call(f"/guidance/policies/{campus['id']}/{term['id']}", 'PUT', {
                'failingBelow': 75, 'consecutiveAbsences': 3, 'credentialsDueOn': '2026-06-26',
                'reason': 'Illustrative demo policy only; replace with institution-approved values.', 'version': policy.get('version', 0)})
            existing = [p for p in items(registrar.call('/official-documents/policies'))
                        if p.get('campus_id', p.get('campusId')) == campus['id']
                        and p.get('program_id', p.get('programId')) == programs['TVL_COOKERY']['id']
                        and p.get('document_type', p.get('documentType')) == 'FORM137']
            doc = existing[0] if existing else registrar.call('/official-documents/policies', 'POST', {
                'campusId': campus['id'], 'programId': programs['TVL_COOKERY']['id'], 'documentType': 'FORM137',
                'institutionName': 'ICI Bugo-CDO Campus (demo)', 'institutionAddress': 'Bugo, Cagayan de Oro City (demo)',
                'signatories': 'R. Santos, Registrar (demo)', 'templateReference': 'Demo layout v1 - pending ICI approval',
                'soRequired': False, 'soPrefix': '', 'soMaxLength': 120})
            if not doc.get('approvedAt') and not doc.get('approved_at'):
                registrar.call(f"/official-documents/policies/{doc['id']}/approve", 'POST', {'version': doc['version'], 'approvalReference': 'Demo sign-off DEMO-2026-001 (fictional)'})
            mark('policies')

        # 5b. Enrolled students whose originals are still outstanding, so the Requirements: Incomplete report has rows.
        if not done('followups'):
            for section in ('Cookery-1', 'Cookery-3', 'ICT-1'):
                members = [a for a in manifest['applications'] if a['target'] == section]
                for position in (3, 8):
                    app_id = members[position]['id']
                    items_ = {i['code']: i for i in detail(app_id)['checklist']['items']}
                    registrar.call(f'/applications/{app_id}/requirements/FORM137', 'PUT', {
                        'status': 'pending', 'version': items_['FORM137']['version'],
                        'notes': 'Photocopy accepted at enrollment; original Form 137 requested from the previous school.'})
                    if position == 8:
                        registrar.call(f'/applications/{app_id}/requirements/GOOD_MORAL', 'PUT', {
                            'status': 'missing', 'version': items_['GOOD_MORAL']['version'],
                            'notes': 'Good Moral certificate not yet released by the previous school.'})
            mark('followups')
    finally:
        registrar.logout()

    # 6. Teacher: Q1 grades. Cookery-1 stays a saved draft so Michael submits it live (Step 13); the rest are submitted.
    if not done('grades'):
        teacher = Api(base).login('bugo_teacher', demo_password)
        try:
            context = f"academicYearId={manifest['yearId']}&termId={manifest['termId']}"
            for offering in manifest['offerings']:
                periods = teacher.call(f"/academic/classes/{offering['classId']}/grading-periods?{context}")['periods']
                period = next(p for p in periods if p['code'] == PERIOD)
                book = teacher.call(f"/academic/classes/{offering['classId']}/grades?{context}&gradingPeriodId={period['id']}")
                if book.get('state') in ('submitted', 'finalized'):
                    continue
                rng = random.Random(offering['classId'])
                entries = []
                for n, student in enumerate(book['students']):
                    value, mark_ = round(rng.uniform(78, 95), 2), None
                    if offering['section'] == 'Cookery-3' and n in (3, 11):
                        value = 72.0 if n == 3 else 70.5  # failing signals for Guidance
                    if offering['section'] == 'Cookery-3' and n == 7:
                        value, mark_ = None, 'INC'          # a second incomplete-grade case besides Carlo's
                    if offering['section'] == 'ICT-1' and n == 5:
                        value = 73.25
                    entries.append({'enrollmentId': student['enrollmentId'], 'value': value, 'mark': mark_, 'version': student.get('version')})
                body = {'academicYearId': manifest['yearId'], 'termId': manifest['termId'], 'gradingPeriodId': period['id']}
                teacher.call(f"/academic/classes/{offering['classId']}/grades", 'PUT', {**body, 'entries': entries})
                if offering['section'] != 'Cookery-1':
                    teacher.call(f"/academic/classes/{offering['classId']}/grades/submit", 'POST', body)
                print(f"  {offering['section']} {offering['subject']} Q1: {len(entries)} grades{' (draft)' if offering['section'] == 'Cookery-1' else ' submitted'}", flush=True)
        finally:
            teacher.logout()
        mark('grades')

    print('\nDEMO DATA READY (Bugo-CDO, 2026-2027 1st Semester). All records are fictional.')
    print('Sign-ins: bugo_registrar (R. Santos), bugo_adviser (Nicole Chua), bugo_teacher (Michael Reyes),')
    print('          bugo_guidance (Angela Cruz), iligan_registrar (campus-access aside). Same demo password.')
    print('You can start the demo now: Carlo is not yet applied, imported or placed. Roster sync is done live in the demo (Sync roster).')


if __name__ == '__main__':
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print('\nStopped. Completed steps are kept; rerun to continue.')
    except Exception as error:  # noqa: BLE001 - show the API's reason, keep partial progress
        raise SystemExit(f'Stopped: {error}\nCompleted steps are kept in {MANIFEST.name}; fix the cause and rerun to continue.')
