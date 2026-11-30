#!/usr/bin/env python3
"""One command to get the final demo ready: Postgres (Docker), backend, seed data, frontend.
Works on Windows, macOS and Linux (Python 3 standard library only).

    python scripts/demo-up.py            bring everything up; seeds only an empty database
    python scripts/demo-up.py --fresh    wipe the demo database, seed it from zero, save a snapshot
    python scripts/demo-up.py --restore  restore the saved pre-demo snapshot (before every rehearsal)
    python scripts/demo-up.py --stop     shut the demo down (backend, frontend, database); data is kept

On Windows use:  py scripts\\demo-up.py --fresh

Needs Docker Desktop (running), Java 21+, Node 22.12+, and a .env in the repo root
(DB_PASSWORD, JWT_SECRET, BOOTSTRAP_ADMIN_*). The demo password for the bugo_* accounts comes from
DEMO_PASSWORD in the environment or the git-ignored .env.demo-final, or is asked once.
Local demo database only. All records are fictional.
"""
import getpass
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = Path.home() / 'ici-demo-snapshots'
DUMP = SNAP / 'ici-demo-before-import.dump'
SNAP_MANIFEST = SNAP / 'demo-final-seed.before-import.json'
MANIFEST = ROOT / '.demo-final-seed.json'
BACKEND_URL = 'http://127.0.0.1:8081/api/auth/login'
FRONTEND_URL = 'http://127.0.0.1:5173/'
WINDOWS = os.name == 'nt'


def load_env(path):
    values = {}
    if path.exists():
        for line in path.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, _, value = line.partition('=')
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in '"\'':
                value = value[1:-1]
            values[key.strip()] = value
    return values


def fail(message):
    raise SystemExit('\nStopped: ' + message)


def run(cmd, env, **kwargs):
    return subprocess.run(cmd, cwd=ROOT, env=env, **kwargs)


def compose(env, *args, **kwargs):
    return run(['docker', 'compose', '-p', 'ici-demo', *args], env, **kwargs)


def is_up(url):
    try:
        request = urllib.request.Request(url, data=b'{}' if url == BACKEND_URL else None,
                                         headers={'Content-Type': 'application/json'})
        urllib.request.urlopen(request, timeout=3)
        return True
    except urllib.error.HTTPError:
        return True  # any HTTP answer means the server is listening
    except (urllib.error.URLError, OSError, socket.timeout):
        return False


def wait_for(url, seconds):
    deadline = time.time() + seconds
    while time.time() < deadline:
        if is_up(url):
            return True
        time.sleep(2)
    return False


def listening_pids(port):
    """PIDs listening on a TCP port, without third-party packages."""
    pids = set()
    if WINDOWS:
        out = subprocess.run(['netstat', '-ano', '-p', 'tcp'], capture_output=True, text=True).stdout
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 5 and parts[3] == 'LISTENING' and parts[1].rsplit(':', 1)[-1] == str(port):
                pids.add(parts[4])
    elif shutil.which('lsof'):
        out = subprocess.run(['lsof', '-ti', f'tcp:{port}', '-sTCP:LISTEN'], capture_output=True, text=True).stdout
        pids.update(out.split())
    return pids


def stop_port(port, url):
    for pid in listening_pids(port):
        if WINDOWS:
            subprocess.run(['taskkill', '/PID', pid, '/T', '/F'], capture_output=True)
        else:
            subprocess.run(['kill', pid], capture_output=True)
    for _ in range(15):
        if not is_up(url):
            return
        time.sleep(1)
    fail(f'Something is still using port {port}. Close it manually and try again.')


def stop_backend():
    stop_port(8081, BACKEND_URL)


def start_detached(cmd, cwd, env, log_name):
    log = open(ROOT / log_name, 'wb')
    kwargs = {'cwd': cwd, 'env': env, 'stdout': log, 'stderr': subprocess.STDOUT, 'stdin': subprocess.DEVNULL}
    if WINDOWS:
        kwargs['creationflags'] = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    else:
        kwargs['start_new_session'] = True
    subprocess.Popen(cmd, **kwargs)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    if mode not in ('', '--fresh', '--restore', '--stop'):
        fail('Use --fresh, --restore, --stop, or no option.')

    if not (ROOT / '.env').exists():
        fail('Missing .env in the repo root. Copy .env.example to .env and fill it in (see the README).')
    env = dict(os.environ)
    env.update(load_env(ROOT / '.env'))
    env.update(load_env(ROOT / '.env.demo-final'))
    if mode != '--stop' and not env.get('DEMO_PASSWORD'):
        env['DEMO_PASSWORD'] = getpass.getpass('Demo password for the bugo_* accounts (12+ characters): ')
    env['JWT_TTL_MINUTES'] = '60'              # the default 15 minutes expires mid-demo
    env['BOOTSTRAP_ADMIN_ENABLED'] = 'true'    # only creates the admin when it is missing; never resets one
    env['PYTHONIOENCODING'] = 'utf-8'

    for tool, hint in (('docker', 'Install and start Docker Desktop.'), ('java', 'Install JDK 21 or later and make sure `java` is on your PATH.'),
                       ('npm', 'Install Node.js 22.12 or later.')):
        if not shutil.which(tool):
            fail(f'`{tool}` was not found. {hint}')

    if mode == '--stop':
        print('Stopping the demo...')
        stop_port(5173, FRONTEND_URL)
        stop_backend()
        compose(env, 'stop', 'database', capture_output=True)
        print('Stopped: frontend, backend and database. Your data is kept. Start again with: python scripts/demo-up.py')
        return

    print('1/4 Database')
    result = compose(env, 'up', '-d', '--wait', 'database', capture_output=True, text=True)
    if result.returncode != 0:
        fail('Docker could not start the database. Is Docker Desktop running?\n' + (result.stderr or result.stdout)[-600:])

    if mode in ('--fresh', '--restore'):
        stop_backend()
        compose(env, 'exec', '-T', 'database', 'psql', '-U', 'ici_local', '-d', 'postgres',
                '-c', 'DROP DATABASE IF EXISTS ici_local WITH (FORCE)', '-c', 'CREATE DATABASE ici_local OWNER ici_local',
                capture_output=True, check=True)
        if mode == '--restore':
            if not DUMP.exists():
                fail(f'No snapshot at {SNAP}. Run: python scripts/demo-up.py --fresh')
            with open(DUMP, 'rb') as dump:
                compose(env, 'exec', '-T', 'database', 'pg_restore', '-U', 'ici_local', '-d', 'ici_local', stdin=dump, check=True)
            shutil.copyfile(SNAP_MANIFEST, MANIFEST)
            print('  restored snapshot')
        else:
            MANIFEST.unlink(missing_ok=True)
            print('  wiped; will seed from zero')

    print('2/4 Backend')
    if not is_up(BACKEND_URL):
        mvnw = ROOT / 'ICILocal2.0' / 'backend' / ('mvnw.cmd' if WINDOWS else 'mvnw')
        start_detached([str(mvnw), '-q', 'spring-boot:run'], ROOT / 'ICILocal2.0' / 'backend', env, '.demo-backend.log')
        if not wait_for(BACKEND_URL, 240):
            fail('The backend did not start. Read .demo-backend.log (usually a missing value in .env, a wrong Java version, or port 8081 in use).')

    if mode != '--restore':
        print('3/4 Demo data')
        seeded = run([sys.executable, str(ROOT / 'scripts' / 'seed-final-demo.py')], env)
        if seeded.returncode != 0:
            fail('The seed script failed; see the message above.')
        if mode == '--fresh' or not DUMP.exists():
            SNAP.mkdir(parents=True, exist_ok=True)
            with open(DUMP, 'wb') as dump:
                compose(env, 'exec', '-T', 'database', 'pg_dump', '-U', 'ici_local', '-Fc', 'ici_local', stdout=dump, check=True)
            shutil.copyfile(MANIFEST, SNAP_MANIFEST)
            print(f'  snapshot saved to {SNAP} (restore with: python scripts/demo-up.py --restore)')
    else:
        print('3/4 Demo data (from snapshot)')

    print('4/4 Frontend')
    if not is_up(FRONTEND_URL):
        frontend = ROOT / 'ICILocal2.0' / 'frontend'
        npm = shutil.which('npm')
        if not (frontend / 'node_modules').exists():
            print('  installing frontend packages (first time only)...')
            run([npm, 'ci'], env, cwd=frontend, check=True)
        start_detached([npm, 'run', 'dev', '--', '--port', '5173', '--strictPort'], frontend, env, '.demo-frontend.log')
        if not wait_for(FRONTEND_URL, 60):
            fail('The frontend did not start. Read .demo-frontend.log (port 5173 may be in use).')

    print('\nReady. Open http://localhost:5173/sign-in')
    print('  bugo_registrar, bugo_teacher, bugo_adviser, bugo_guidance (same demo password)')
    print('Start the demo at Part 1 (Legacy Import Review). Logs: .demo-backend.log, .demo-frontend.log')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('\nStopped.')
