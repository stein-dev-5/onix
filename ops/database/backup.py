import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit, parse_qs


def postgres_environment():
    address = urlsplit(os.environ['DATABASE_URL'])
    environment = os.environ.copy()
    settings = {'PGHOST': address.hostname, 'PGPORT': str(address.port or 5432),
                'PGUSER': unquote(address.username or ''), 'PGPASSWORD': unquote(address.password or ''),
                'PGDATABASE': unquote(address.path.lstrip('/')),
                'PGSSLMODE': parse_qs(address.query).get('sslmode', ['prefer'])[0]}
    environment.update(settings)
    return environment


def execute(arguments, environment=None):
    result = subprocess.run(arguments, env=environment, capture_output=True, timeout=180, check=False)
    if result.returncode:
        raise RuntimeError(f'{Path(arguments[0]).name}: код {result.returncode}')
    return result.stdout.decode('utf-8', errors='replace')


def remote_settings():
    host = os.environ.get('BACKUP_REMOTE_HOST', '')
    user = os.environ.get('BACKUP_REMOTE_USER', '')
    directory = os.environ.get('BACKUP_REMOTE_DIR', '')
    if not re.fullmatch(r'[a-zA-Z0-9.-]+', host) or not re.fullmatch(r'[a-zA-Z0-9_-]+', user):
        raise RuntimeError('Не настроен узел резервного копирования')
    if not re.fullmatch(r'/[a-zA-Z0-9/_-]+', directory):
        raise RuntimeError('Некорректный каталог на удалённом узле')
    return f'{user}@{host}', directory


def ssh_options():
    return ['-i', os.environ['BACKUP_SSH_KEY'], '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
            '-o', 'UserKnownHostsFile=' + os.environ['BACKUP_KNOWN_HOSTS'], '-o', 'ConnectTimeout=10']


def transfer_archive(archive, checksum):
    host, directory = remote_settings()
    remote_name = directory + '/' + archive.name
    execute(['scp', *ssh_options(), str(archive), host + ':' + remote_name + '.partial'])
    command = f'sha256sum {remote_name}.partial'
    remote_checksum = execute(['ssh', *ssh_options(), host, command]).split()[0]
    if remote_checksum != checksum:
        raise RuntimeError('Контрольная сумма удалённой копии не совпала')
    execute(['ssh', *ssh_options(), host, f'mv {remote_name}.partial {remote_name}'])
    execute(['ssh', *ssh_options(), host,
             f'find {directory} -maxdepth 1 -type f -name "fenix_*.dump" -mmin +10080 -delete'])


def rotate_local(directory):
    threshold = datetime.datetime.now().timestamp() - 7 * 86400
    for archive in directory.glob('fenix_*.dump'):
        if archive.stat().st_mtime < threshold:
            archive.unlink()


def write_journal(directory, record):
    journal = directory / 'journal.jsonl'
    with journal.open('a', encoding='utf-8') as output:
        output.write(json.dumps(record, ensure_ascii=False) + '\n')
    entries = journal.read_text(encoding='utf-8').splitlines()[-200:]
    temporary = directory / 'journal.tmp'
    temporary.write_text('\n'.join(entries) + '\n', encoding='utf-8')
    temporary.replace(journal)


def create_archive(directory):
    instant = datetime.datetime.now(datetime.timezone.utc)
    archive = directory / instant.strftime('fenix_%Y%m%dT%H%M%S_%fZ.dump')
    partial = archive.with_suffix('.partial')
    try:
        # Migration 009 retired this table. The service role cannot read its offline archive.
        execute(['pg_dump', '--format=custom', '--no-owner', '--no-acl',
                 '--exclude-table=public.archived_lessons', '--file', str(partial)], postgres_environment())
        execute(['pg_restore', '--list', str(partial)])
        checksum = hashlib.sha256(partial.read_bytes()).hexdigest()
        partial.replace(archive)
    finally:
        partial.unlink(missing_ok=True)
    transfer_archive(archive, checksum)
    rotate_local(directory)
    return {'at': instant.isoformat(), 'status': 'success', 'filename': archive.name,
            'bytes': archive.stat().st_size, 'sha256': checksum, 'remoteVerified': True}


def run_backup(directory):
    try:
        record = create_archive(directory)
    except Exception as error:
        record = {'at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                  'status': 'failed', 'error': str(error)}
    write_journal(directory, record)
    return record['status'] == 'success'


def main():
    os.umask(0o077)
    directory = Path(os.environ.get('BACKUP_DIR', '/opt/onix/backups')).resolve()
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (directory / 'backup.lock').open('w') as lock:
        acquire_lock(lock)
        successful = run_backup(directory)
    return 0 if successful else 1


def acquire_lock(lock):
    if os.name == 'nt':
        import msvcrt
        lock.write('0')
        lock.flush()
        lock.seek(0)
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)


if __name__ == '__main__':
    raise SystemExit(main())
