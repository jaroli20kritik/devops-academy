# Private repo ka monthly GitHub-hosted runner kharcha (rates: GitHub docs, Dec 2026, USD/min)
RATE = {"linux": 0.006, "linux-slim": 0.002, "windows": 0.010, "macos": 0.062}
INCLUDED = {"Free": 12, "Pro": 18, "Team": 18, "Enterprise Cloud": 300}   # $ compute / month
WORKDAYS = 22
jobs = [  # (naam, runner, minutes per run, runs per day)
    ("ci build-test",        "linux",   6, 60),
    ("ci integration-test",  "linux",   8, 60),
    ("pr-checks gate etc.",  "linux-slim", 1, 60),
    ("compat windows",       "windows", 9, 20),
    ("docker-publish",       "linux",   7, 10),
]
total = 0.0
for name, r, mins, runs in jobs:
    cost = RATE[r] * mins * runs * WORKDAYS
    total += cost
    print(f"{name:22} {r:10} {mins:>2} min x {runs:>2}/day = ${cost:7.2f}/month")
print(f"{'TOTAL':22} {'':10} {'':24}   ${total:7.2f}/month")
for plan, inc in INCLUDED.items():
    print(f"  {plan:17} included ${inc:>3} -> extra bill ~ ${max(0, total - inc):7.2f}")
