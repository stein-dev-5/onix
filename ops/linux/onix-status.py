#!/usr/bin/env python3
"""Return the status of the two fixed Onix units for the power panel."""
import subprocess
import sys

UNITS = {"site": "onix-site.service", "backend": "onix-backend.service"}

if len(sys.argv) != 2 or sys.argv[1] not in UNITS:
    sys.exit(126)

unit = UNITS[sys.argv[1]]
loaded = subprocess.run(
    ["/usr/bin/systemctl", "show", "--property=LoadState", "--value", unit],
    capture_output=True, text=True, timeout=5, check=False,
).stdout.strip()
if loaded == "not-found":
    print("not-found")
else:
    result = subprocess.run(
        ["/usr/bin/systemctl", "is-active", unit],
        capture_output=True, text=True, timeout=5, check=False,
    )
    print(result.stdout.strip() or "unknown")
