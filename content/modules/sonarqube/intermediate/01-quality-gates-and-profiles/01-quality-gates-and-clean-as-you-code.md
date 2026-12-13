---
slug: quality-gates-and-clean-as-you-code
title: Quality gates aur Clean as You Code — kab pass, kab fail
module: sonarqube
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [metrics-ratings-and-technical-debt]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates
  - https://docs.sonarsource.com/sonarqube-server/user-guide/about-new-code
  - https://docs.sonarsource.com/sonarqube-server/extension-guide/web-api
lastVerified: 2026-12-12
---

## 1. What is it?

**Quality gate** = conditions ka set jo har analysis ke baad **Passed** ya **Failed** deta hai. CI / PR isi pe green / red hota hai.

Built-in **"Sonar way"** gate (SonarQube docs, Dec 2026) — chaar conditions, sab **new code** pe:

| # | Condition | Fail kab |
| --- | --- | --- |
| 1 | No new issues | New issues > 0, ya new code ki Reliability / Security / Maintainability rating A se kharab |
| 2 | Security Hotspots reviewed | Naye hotspots ka reviewed % < 100% |
| 3 | Coverage | New code coverage < 80.0% |
| 4 | Duplication | New code mein duplicated lines > 3.0% |

Docs ek aur built-in gate bhi batate hain — **"Sonar way for agentic AI"**, un teams ke liye jahan code ka bada hissa AI agents likhte hain.

**Clean as You Code** = gate sirf us code pe jo tumne abhi likha / badla. Purana code (legacy) gate ko fail nahi karta — lekin jab use chhuoge, woh "new code" ban jaata hai aur saaf karna padega.

## 2. Why do we need it?

- Bina gate ke Sonar dashboard sirf "report" hai jo koi nahi padhta.
- Overall-code gate ("total coverage ≥ 80%") legacy EMS pe pehle din fail hoga — team gate band kar degi.
- New code pe gate realistic hai: tumhara PR tumhari zimmedari.
- Release managers ko ek objective signal chahiye: "is build ki quality acceptable hai".

## 3. What problem does it solve?

1. **Automatic enforcement** → standard todne wala code merge / release nahi.
2. **Legacy-friendly** → purane debt ki saza naye kaam ko nahi.
3. **Gradual improvement** → jo badla woh saaf, isliye zyada-change wala code dheere dheere clean.
4. **Single signal** → CI mein ek exit code.

## 4. Simple Hinglish explanation

**New code kya hai?** Project setting "New code definition":

- **Previous version** — jab `sonar.projectVersion` badalta hai (har release), tab se naya.
- **Number of days** — pichle N din.
- **Reference branch** — `main` se jo alag hai (feature branches / PRs ke liye natural, Developer+).
- **Specific analysis** — ek fixed baseline.

PR analysis (Developer+ / Cloud) mein new code = PR ka diff.

**Gate status values:** OK (Passed), ERROR (Failed). Purane versions mein WARN bhi tha, ab nahi.

**Custom gates:** "Sonar way" copy karke conditions badlo (jaise coverage 70% legacy-heavy project ke liye, ya new code security rating = A). Cloud **Free** plan mein custom gates nahi — default hi.

**Gate kahan dikhta hai:** project dashboard, PR decoration (Developer+ / Cloud paid), CI (`sonar.qualitygate.wait=true` ya API), badge.

**"Fudge factor":** bahut chhote changes (jaise 5 lines) pe coverage / duplication conditions ignore ho jaati hain taaki 1 untested line se 0% coverage na dikhe — docs mein ye small-changeset behaviour hai; exact threshold version-dependent, isliye apne server docs dekho.

## 5. Normal-life example

```analogy
Building society ka rule: "naye construction mein fire exit zaroori"   → Gate on new code
Purani building ko turant tod ke dobara banao                           → Overall-code gate (unrealistic)
Jab purani building ka koi floor renovate karo, tab naye rule lagu       → Clean as You Code
Completion certificate: pass / fail                                     → Quality gate status
```

Farak: society inspector mahine mein ek baar; quality gate har analysis pe.

## 6. Software development example

CI mein gate ka result API se padhna (`samples/ems-sonarqube/scripts/gate_status.py`):

```python
import json, sys

data = json.load(open(sys.argv[1]))["projectStatus"]
print(f"Quality gate: {data['status']}")
for c in data["conditions"]:
    mark = "FAIL" if c["status"] == "ERROR" else "ok  "
    print(f"  {mark} {c['metricKey']:32} actual={c['actualValue']:>6} {c['comparator']} {c['errorThreshold']}")
sys.exit(0 if data["status"] == "OK" else 1)
```

Asli server se JSON aise milta hai:

```bash
curl -s -u "$SONAR_TOKEN:" \
  "https://sonar.example.com/api/qualitygates/project_status?projectKey=ems-api" > status.json
python3 gate_status.py status.json
```

Zyada tar cases mein ye khud likhne ki zarurat nahi — `.NET` scanner ka `/d:sonar.qualitygate.wait=true` ye kaam karta hai (CI lesson). Script samajhne ke liye aur custom reporting ke liye hai.

EMS ke liye custom gate idea ("EMS gate"): Sonar way + condition "New code Security rating worse than A → fail" explicitly, aur coverage 80% → shuru mein 70% (team agree kare to), 3 mahine baad 80%.

## 7. Architecture diagram

```mermaid
flowchart TB
    A["Analysis report (CI)"] --> CE["Compute Engine"]
    CE --> NC{"New code period / PR diff"}
    NC --> C1["New issues = 0 ?"]
    NC --> C2["Hotspots reviewed = 100% ?"]
    NC --> C3["New coverage ≥ 80% ?"]
    NC --> C4["New duplication ≤ 3% ?"]
    C1 --> G{"Sab OK?"}
    C2 --> G
    C3 --> G
    C4 --> G
    G -->|haan| P["Quality gate: Passed (OK)"]
    G -->|nahi| F["Quality gate: Failed (ERROR) → CI red / PR block"]
```

Har condition sirf new code ke metrics dekhti hai; ek bhi fail to poora gate fail.

## 8. Step-by-step working process

```visual-steps
1. Project Settings → New Code → EMS ke liye "Previous version" chuno (release ke saath sonar.projectVersion badlo)
2. Quality Gates → Sonar way dekho; zaroorat ho to "Copy" karke "EMS gate" banao
3. EMS gate mein conditions review: new issues, hotspots, coverage, duplication (+ team-specific)
4. Project → Project Settings → Quality Gate → "EMS gate" assign
5. Analysis chalao; Overview mein gate status aur failed conditions dekho
6. CI mein gate wait enable karo (agla chapter) taaki failed gate = failed pipeline
7. Har mahine gate failures ka review: condition sahi hai ya team ko training chahiye?
```

## 9. Installation and configuration

- Gates banana / edit: "Administer Quality Gates" permission.
- Default gate: Quality Gates page pe "Set as default" — naye projects ko automatically.
- Cloud Free: default gate fixed; custom gate ke liye Team plan.
- Gate badge: Project Information → badges (private projects mein token-based badge).
- Web API reference: SonarQube UI ke neeche "Web API" link (instance-specific docs).

## 10. Practical commands and code

Gate result parser ko ek **SAMPLE** JSON pe chalana (`sample-project-status.json` — maine `api/qualitygates/project_status` ke response shape ke hisaab se haath se likha; asli server se nahi aaya):

```terminal
$ python3 gate_status.py sample-project-status.json; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: Python 3 gate_status.py on a handwritten sample JSON (course workspace, Ubuntu 24.04), 12 Dec 2026
$ python3 gate_status.py sample-project-status.json; echo "exit: $?"
Quality gate: ERROR
  FAIL new_violations                   actual=     3 GT 0
  ok   new_security_hotspots_reviewed   actual= 100.0 LT 100
  FAIL new_coverage                     actual=  71.4 LT 80
  ok   new_duplicated_lines_density     actual=   0.0 GT 3
exit: 1
```

Script asli chala; input sample tha. Padhna: `GT 0` = "0 se zyada ho to fail" (3 new issues → fail), `LT 80` = "80 se kam ho to fail" (71.4% → fail). Exit code 1 → CI step fail.

SonarQube UI pe yahi (SIMULATED):

```terminal
$ # Overview → Quality Gate: Failed
2 conditions failed on New Code:
  3 New issues (required = 0)
  71.4% Coverage (required ≥ 80.0%)
```

## 12. Common errors and solutions

```callout-mistake
Galti: Gate mein "Overall coverage ≥ 80%" condition legacy project pe
Kyun: Purane untested code ki wajah se har build fail; team gate bypass karna seekh leti hai.
Solution: Conditions new code pe; overall ko trend ke roop mein monitor.
```

```callout-mistake
Galti: Gate fail, developer ne issues "Accepted" mark karke pass karwaya
Kyun: Gate ko khel bana diya.
Solution: Issue admin permission limited, Accepted ke liye reason + review; audits mein check.
```

```callout-mistake
Galti: Gate passed, lekin CI pehle hi green ho chuka tha
Kyun: Scanner ne report upload karke wait nahi kiya; gate baad mein fail hua.
Solution: `sonar.qualitygate.wait=true` (ya quality-gate action / API polling) CI step mein.
```

## 13. Industry-level usage

- Org-wide default gate (platform team), projects ko exception ke liye architecture board approval.
- Regulated releases: gate status release ticket mein attach.
- AI-assisted coding mein stricter gates (Sonar ka "agentic AI" gate) ka trend.
- Gate failures ka dashboard: kaunsi condition sabse zyada fail — training ya tooling problem.

## 14. Best practices

- Sonar way se shuru; data ke baad hi customize.
- Sab conditions new code pe.
- Gate ko CI / PR mein enforce karo, warna sirf dikhawa.
- Coverage target realistic aur bhadhte hue.
- New code definition release process ke saath align.
- Gate change = team announcement + reason.

## 15. Beginner interview questions

### Q1. Quality gate kya hai?
Conditions ka set jo analysis ko Passed / Failed deta hai.

### Q2. Sonar way gate ki conditions?
New code pe: 0 new issues (ratings A), 100% hotspots reviewed, coverage ≥ 80%, duplication ≤ 3%.

### Q3. Clean as You Code kya hai?
Sirf naye / badle code pe quality standard lagana, legacy ko dheere dheere saaf karna.

### Q4. Gate status API se kaise milta hai?
`api/qualitygates/project_status?projectKey=<key>`.

## 16. Advanced interview questions

### Q1. New code definition choices ke trade-offs?
Previous version: release-based, version bump discipline chahiye. Days: simple lekin release cycle se mismatch. Reference branch: PR / feature workflows ke liye natural (Developer+). Specific analysis: migration / baseline projects ke liye.

### Q2. Legacy-heavy project pe 80% new-code coverage unrealistic lage to kya karoge?
Temporary lower threshold with date-bound plan, testability refactoring (dependency injection, seams), characterization tests, aur gate ko kabhi off nahi — sirf threshold adjust.

### Q3. Gate gaming kaise rokoge?
Permissions (issue admin, gate admin) limited, Accepted / FP pe review, exclusions change via PR review (sonar settings as code), audit logs (Enterprise), aur metrics trend review.

## 17. Hands-on assignment

- [ ] EMS project ka new code definition set karo
- [ ] Sonar way copy karke "EMS gate" banao aur assign karo
- [ ] `gate_status.py` ko lab server ke asli JSON pe chalao
- [ ] Ek PR / commit mein jaan-boojh ke untested code daal ke gate fail dekho
- [ ] Team ke saath coverage threshold ka roadmap likho

## 18. Revision notes

- Sonar way (new code): 0 new issues + ratings A, hotspots 100% reviewed, coverage ≥ 80%, duplication ≤ 3%
- "Sonar way for agentic AI" bhi built-in (docs)
- Clean as You Code: gate new code pe
- New code: previous version, days, reference branch, specific analysis
- Status: OK / ERROR; API `api/qualitygates/project_status`
- Cloud Free: custom gates nahi
- CI mein wait enable karna zaroori
