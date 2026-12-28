import hashlib
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import unquote, urlsplit, parse_qs


def postgres_environment(address):
    connection = urlsplit(address)
    environment = os.environ.copy()
    environment.update(PGHOST=connection.hostname, PGPORT=str(connection.port or 5432),
                       PGUSER=unquote(connection.username or ''), PGPASSWORD=unquote(connection.password or ''),
                       PGDATABASE=unquote(connection.path.lstrip('/')),
                       PGSSLMODE=parse_qs(connection.query).get('sslmode', ['prefer'])[0])
    return environment


def execute(arguments, environment):
    result = subprocess.run(arguments, env=environment, capture_output=True, timeout=180, check=True)
    return result.stdout.decode('utf-8').strip()


def query(environment, statement):
    return execute(['psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', statement], environment)


def fingerprint(environment):
    tables = query(environment, "SELECT tablename FROM pg_tables WHERE schemaname='public' "
                                "AND tablename <> 'archived_lessons' ORDER BY tablename").splitlines()
    result = {}
    for table in tables:
        result[table] = table_fingerprint(environment, table)
    return result


def table_fingerprint(environment, table):
    identifier = '"' + table.replace('"', '""') + '"'
    records = query(environment, f'SELECT to_jsonb(record)::text FROM public.{identifier} record ORDER BY to_jsonb(record)::text COLLATE "C"')
    count = int(query(environment, f'SELECT count(*) FROM public.{identifier}'))
    return {'rows': count, 'sha256': hashlib.sha256(records.encode('utf-8')).hexdigest()}


def verify_archive(archive, target, source):
    environment = postgres_environment(target)
    execute(['pg_restore', '--exit-on-error', '--no-owner', '--no-acl', '--dbname', environment['PGDATABASE'], str(archive)], environment)
    expected = fingerprint(postgres_environment(source))
    restored = fingerprint(environment)
    if expected != restored:
        raise RuntimeError('Содержимое восстановленной базы отличается от исходной')
    constraints = query(environment, "SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace")
    invalid = query(environment, "SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated")
    if invalid != '0':
        raise RuntimeError('Есть непроверенные ограничения целостности')
    return {'restored': True, 'constraints': int(constraints), 'tables': restored}


def main():
    target = os.environ['RESTORE_DATABASE_URL']
    connection = urlsplit(target)
    if connection.hostname not in ('127.0.0.1', 'localhost') or not connection.path.endswith('_restorecheck'):
        raise RuntimeError('Разрешена только отдельная локальная база с суффиксом _restorecheck')
    archive = Path(os.environ['RESTORE_ARCHIVE']).resolve(strict=True)
    result = verify_archive(archive, target, os.environ['DATABASE_URL'])
    Path(os.environ['RESTORE_REPORT']).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
