import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

function validMessage(message) {
  return /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z][a-z0-9-]*\))?!?: [А-Яа-яЁё0-9][^\r\n]{4,119}$/u.test(message);
}

function messages(argumentsList) {
  if (argumentsList[0] === '--history') {
    return execFileSync('git', ['log', '--format=%s', 'HEAD'], { encoding: 'utf8' }).trim().split('\n');
  }
  return [readFileSync(argumentsList[0], 'utf8').trim().split('\n')[0]];
}

function print_invalidMessages(invalid) {
  for (const message of invalid) console.error(`Некорректный коммит: ${message}`);
  if (invalid.length) console.error('Формат Conventional Commits 1.0.0: feat(область латиницей): описание по-русски');
}

function main(argumentsList) {
  const invalid = messages(argumentsList).filter(message => !validMessage(message));
  print_invalidMessages(invalid);
  return invalid.length ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
