"""api/qualitygates/project_status ka JSON padh ke gate pass / fail (CI mein exit code)."""
import json, sys

data = json.load(open(sys.argv[1]))["projectStatus"]
print(f"Quality gate: {data['status']}")
for c in data["conditions"]:
    mark = "FAIL" if c["status"] == "ERROR" else "ok  "
    print(f"  {mark} {c['metricKey']:32} actual={c['actualValue']:>6} {c['comparator']} {c['errorThreshold']}")
sys.exit(0 if data["status"] == "OK" else 1)
