#!/usr/bin/env python3
import subprocess
import sys


def service_state(unit):
    loaded = subprocess.run(
        ['/usr/bin/systemctl', 'show', '--property=LoadState', '--value', unit],
        capture_output=True, text=True, timeout=5, check=False,
    ).stdout.strip()
    state = 'not-found'
    if loaded != 'not-found':
        result = subprocess.run(
            ['/usr/bin/systemctl', 'is-active', unit],
            capture_output=True, text=True, timeout=5, check=False,
        )
        state = result.stdout.strip() or 'unknown'
    return state


def print_state(state):
    print(state)


def run(arguments):
    units = {'site': 'onix-site.service', 'backend': 'onix-backend.service'}
    status = 126
    if len(arguments) == 1 and arguments[0] in units:
        print_state(service_state(units[arguments[0]]))
        status = 0
    return status


if __name__ == '__main__':
    raise SystemExit(run(sys.argv[1:]))
