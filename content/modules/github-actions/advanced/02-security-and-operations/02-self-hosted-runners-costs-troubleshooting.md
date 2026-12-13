---
slug: self-hosted-runners-costs-troubleshooting
title: Self-hosted runners, costs aur troubleshooting — CI ko chalate rehna
module: github-actions
difficulty: advanced
order: 2
estimatedMinutes: 55
prerequisites: [actions-security-hardening]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/concepts/runners/self-hosted-runners
  - https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners
  - https://docs.github.com/en/actions/concepts/runners/actions-runner-controller
  - https://docs.github.com/en/billing/reference/actions-runner-pricing
  - https://docs.github.com/en/billing/concepts/product-billing/github-actions
  - https://docs.github.com/en/actions/how-tos/monitor-workflows/enable-debug-logging
  - https://github.com/actions/runner-images
lastVerified: 2026-12-11
---

## 1. What is it?

Teen operational topics jo CI ko "demo" se "production-grade" banate hain:

1. **Self-hosted runners** — apni machine / VM / Kubernetes pod pe GitHub Actions runner agent (`actions/runner`, open source). Kab: private network (on-prem DB2, internal APIs), special hardware, compliance, ya bahut zyada minutes.
2. **Costs** — GitHub-hosted runner minutes (private repos), storage, larger runners; kaise naapein aur kam karein.
3. **Troubleshooting** — jab pipeline fail / slow / atki ho: systematic debug.

Dec 2026 ke facts (GitHub docs / runner-images repo se verify kiye):

| Runner | Rate (USD / min, private repos) |
| --- | --- |
| `ubuntu-slim` (Linux 1-core) | $0.002 |
| `ubuntu-latest` (Linux 2-core x64) | $0.006 |
| Linux 2-core arm64 | $0.005 |
| `windows-latest` (2-core) | $0.010 |
| `macos-latest` | $0.062 |
| Self-hosted | Abhi koi per-minute charge nahi (1 March 2026 se lagne wala announced platform charge postpone hua tha — billing docs pe current status dekho) |

Included compute per month: Free $12, Pro $18, Team $18, Enterprise Cloud $300 (plus artifact storage quotas). Public repos mein standard hosted runners free; **larger runners public repos mein bhi paid**. Latest runner agent release (ls-remote, 11 Dec 2026): v2.339.0.

## 2. Why do we need it?

- EMS ke integration tests ko on-prem DB2 / internal SQL Server chahiye jo internet se reachable nahi — hosted runner wahan pahunch hi nahi sakta.
- Mahine ke end mein "Actions bill $150" — kisi ko pata nahi kahan gaya.
- "Kal tak chal raha tha, aaj fail" — runner image update, cache, flaky test, rate limit? Debug ka tareeka chahiye.
- Self-hosted runner galat setup = security hole (public repo pe koi bhi PR tumhare network mein code chala sakta hai).

## 3. What problem does it solve?

1. **Network reach** → runner private network ke andar.
2. **Cost control** → right-size runners, fewer / shorter runs, self-hosted at scale.
3. **Reliability** → ephemeral runners, autoscaling (Actions Runner Controller), monitoring.
4. **MTTR** → structured troubleshooting, debug logs.

## 4. Simple Hinglish explanation

**Self-hosted runner kaise kaam karta hai:** runner agent machine pe chalta hai aur GitHub se **outbound HTTPS** long-poll karta hai ("koi job hai?"). Inbound port kholne ki zarurat nahi — firewall ke peeche bhi chal jaata hai (outbound GitHub domains allow hone chahiye).

Setup (repo / org → Settings → Actions → Runners → New self-hosted runner, wahan exact commands aur short-lived registration token milta hai):

```bash
mkdir actions-runner && cd actions-runner
# Settings page se diya gaya download + checksum verify command chalao
./config.sh --url https://github.com/ravi-dev/ems --token <REG_TOKEN> \
  --labels ems-onprem,db2 --ephemeral
sudo ./svc.sh install && sudo ./svc.sh start     # Linux service
```

Workflow mein: `runs-on: [self-hosted, linux, ems-onprem]`.

**Zaroori rules:**

- **Ephemeral** (`--ephemeral`): ek job ke baad runner hat jaata hai → pichle job ka kachra / secrets agle mein nahi. Persistent runners mein workspace, Docker images, credentials bache reh sakte hain.
- **Public repos pe self-hosted runners mat lagao** — fork PR tumhari machine pe code chala sakta hai (GitHub docs bhi yahi kehte hain).
- Runner groups se decide karo kaunsi repos kaunse runners use karein.
- Runner version updated rakho — Node 24 wale actions (checkout v5+, setup-dotnet v5+, cache v5+) ko runner **v2.327.1+** chahiye; checkout v6+ ke kuch Docker-action scenarios ko v2.329.0+.
- Kubernetes pe scale: **Actions Runner Controller (ARC)** — jobs ke hisaab se runner pods auto-scale.

**Costs ka hisaab:** har job ke minutes upar round hote hain (job level). Kharche ke bade sources: Windows / macOS matrix, slow tests, duplicate runs (concurrency nahi), docs changes pe full CI, bade artifacts. `ubuntu-slim` (1-core, $0.002) chhote scripting jobs ke liye (gate, PR title) — lekin runner-images readme ke hisaab se isme .NET SDK preinstalled nahi.

**Troubleshooting ka order:**

1. Annotation / fail step ka log padho (`gh run view --log-failed`).
2. Kya badla? Commit diff, action versions, runner image version (job log ke "Set up job" mein image version likha hota hai).
3. Local reproduce (wahi commands).
4. Debug logs: `ACTIONS_STEP_DEBUG=true` (step) aur `ACTIONS_RUNNER_DEBUG=true` (runner) variables, ya re-run with debug logging.
5. Flaky? Re-run se pass hua to bhi issue banao.

## 5. Normal-life example

```analogy
Ola / Uber cab (per-km bill, maintenance unki)        → GitHub-hosted runner
Apni car (EMI, petrol, service tumhari)               → Self-hosted runner
Har ride ke baad car saaf (koi saman na chhoote)      → Ephemeral runner
Car ko anjaan logon ko chalane dena                  → Public repo pe self-hosted runner
Mahine ka fuel bill category-wise dekhna              → Actions usage report
Gaadi kharab: pehle dashboard light, phir mechanic    → Logs → debug logs → local repro
```

Farak: apni car ghar ke peeche wali gali (private network) tak jaa sakti hai, cab nahi — self-hosted runner ka asli fayda yahi hai.

## 6. Software development example

EMS ka hybrid setup:

```yaml
jobs:
  build-test:                        # hosted: fast, clean, zero maintenance
    runs-on: ubuntu-latest
    # ...

  db2-integration:                   # self-hosted: on-prem DB2 tak pahunch
    needs: build-test
    if: github.event_name == 'schedule' || github.ref == 'refs/heads/main'
    runs-on: [self-hosted, linux, ems-onprem, db2]
    timeout-minutes: 30
    environment: onprem-test         # approval / secrets scope
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: ./.github/actions/setup-ems
      - name: DB2 integration tests
        env:
          ConnectionStrings__Db2: ${{ secrets.DB2_TEST_CONNECTION }}
        run: dotnet test tests/Ems.IntegrationTests --filter Category=Db2 -c Release

  gate:
    if: always()
    needs: [build-test, db2-integration]
    runs-on: ubuntu-slim               # chhota job, sasta runner
    steps:
      - env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
        run: echo "$RESULTS" | grep -qvE 'failure|cancelled'
```

DB2 job sirf main / nightly pe (fork PRs kabhi self-hosted pe nahi), environment ke through secrets.

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph GitHub
      Q["Job queue"]
      H["Hosted runners: ubuntu-latest, ubuntu-slim, windows-latest"]
    end
    subgraph OnPrem["Company network"]
      R1["Self-hosted runner (ephemeral, labels: ems-onprem, db2)"]
      DB[("DB2 test instance")]
      SQL[("SQL Server test")]
    end
    Q -->|"runs-on: ubuntu-latest"| H
    R1 -->|"outbound HTTPS long-poll"| Q
    R1 --> DB
    R1 --> SQL
    ARC["ARC on Kubernetes (optional autoscale)"] -.-> R1
```

Hosted runners internet pe; self-hosted runner andar se GitHub ko poll karta hai, isliye firewall mein inbound rule nahi chahiye.

## 8. Step-by-step working process

Pipeline fail hone pe troubleshooting checklist:

```visual-steps
1. Run page → fail job → annotations padho; `gh run view <id> --log-failed`
2. "Set up job" section mein runner image version / runner version note karo; pichle green run se compare
3. `git diff <last-green-sha>..HEAD -- .github/ '**/*.csproj' global.json` — workflow ya dependencies badle?
4. Wahi commands local / WSL mein chalao (CI jaise flags: Release, --locked-mode)
5. Repro nahi hua → re-run with "Enable debug logging" (ya ACTIONS_STEP_DEBUG / ACTIONS_RUNNER_DEBUG variables)
6. Self-hosted: runner online? (`Settings → Actions → Runners`), disk space, `_diag/` folder ke logs
7. Billing / limits: "spending limit" ya "recent account payments have failed" message → org billing settings
8. Fix ke baad issue mein root cause likho; flaky test ho to quarantine + ticket
```

## 9. Installation and configuration

- **Self-hosted (single VM):** Linux / Windows / macOS supported; Settings page ke commands; service ke roop mein install; dedicated non-admin user; Docker chahiye ho to rootless / alag VM.
- **ARC (Kubernetes):** Helm charts (`gha-runner-scale-set-controller` + `gha-runner-scale-set`) — Kubernetes / Helm module ke baad try karna.
- **Cost visibility:** org / account → Settings → Billing → Usage (Actions minutes by repo / workflow / runner); budgets aur alerts set karo.
- **Spending limit / budgets:** private repos mein included compute ke baad charges; budget 0 rakho to included khatam hone pe jobs ruk jaate hain.
- Runner images updates track karo: `actions/runner-images` repo ki announcements (jaise `ubuntu-latest` Nov 2026 mein 26.04 pe shift hua).

## 10. Practical commands and code

EMS ka monthly hosted-runner kharcha estimate (private repo, 22 working days, GitHub ke Dec 2026 rates) — chhota Python script:

```bash
python3 actions-cost.py
```

Runner agent ka latest version check:

```terminal
$ git ls-remote --tags https://github.com/actions/runner.git | awk -F/ '{print $3}' | grep -E '^v2\.[0-9]+\.[0-9]+$' | sort -V | tail -2
```

```bash
gh run list --status failure --limit 10          # recent failures
gh run view <run-id> --log-failed
gh variable set ACTIONS_STEP_DEBUG --body true   # debug on (kaam ke baad delete karo)
gh api /repos/ravi-dev/ems/actions/runners --jq '.runners[] | {name, status, labels: [.labels[].name]}'
```

## 11. Expected output

```terminal
#! recorded: Python 3 cost model + git ls-remote (course workspace, Ubuntu 24.04), 11 Dec 2026
$ python3 actions-cost.py
ci build-test          linux       6 min x 60/day = $  47.52/month
ci integration-test    linux       8 min x 60/day = $  63.36/month
pr-checks gate etc.    linux-slim  1 min x 60/day = $   2.64/month
compat windows         windows     9 min x 20/day = $  39.60/month
docker-publish         linux       7 min x 10/day = $   9.24/month
TOTAL                                                        $ 162.36/month
  Free              included $ 12 -> extra bill ~ $ 150.36
  Pro               included $ 18 -> extra bill ~ $ 144.36
  Team              included $ 18 -> extra bill ~ $ 144.36
  Enterprise Cloud  included $300 -> extra bill ~ $   0.00
$ git ls-remote --tags https://github.com/actions/runner.git | awk -F/ '{print $3}' | grep -E '^v2\.[0-9]+\.[0-9]+$' | sort -V | tail -2
v2.338.2
v2.339.0
```

Padhna: integration tests sabse mehenge (60 runs × 8 min). Saste karne ke tareeke: concurrency cancel (duplicate runs), changes detection (docs PRs pe skip), integration sirf `needs` unit-tests pass hone pe, Windows matrix nightly pe. Ye **estimate** hai — asli bill Billing → Usage report se milao (included amount plan / account level pe kaise lagta hai, billing docs mein confirm karo). Public repo hota to standard runners ka kharcha $0.

Self-hosted runner config ka output (SIMULATED — is workspace mein GitHub registration token nahi tha):

```terminal
$ ./config.sh --url https://github.com/ravi-dev/ems --token <REG_TOKEN> --labels ems-onprem,db2 --ephemeral
√ Connected to GitHub
√ Runner successfully added
√ Settings Saved.
```

## 12. Common errors and solutions

```callout-mistake
Error: "No space left on device" (hosted ya self-hosted)
Kyun: Bade Docker images / build outputs; self-hosted pe purane jobs ka kachra.
Solution: Ephemeral runners, `docker system prune` scheduled, outputs chhote; hosted pe unused toolchains hatane wale steps (soch ke).
```

```callout-mistake
Error: "The job was not started because recent account payments have failed or your spending limit needs to be increased"
Kyun: Private repo mein included compute khatam aur budget / payment issue.
Solution: Billing settings check, budget badhao ya usage kam karo; public repo hai to standard runners free.
```

```callout-mistake
Galti: Self-hosted runner pe job "Waiting for a runner" mein
Kyun: Runner offline, labels match nahi, ya runner group is repo ko allow nahi karta.
Solution: Settings → Runners mein status + labels; runner group repository access; service logs (`_diag/`).
```

```callout-mistake
Galti: Action upgrade ke baad self-hosted pe "node24 not supported" jaisa error
Kyun: Purana runner agent (v2.327.1 se pehle) Node 24 actions nahi chala sakta.
Solution: Runner auto-update on rakho ya manually latest (Dec 2026: v2.339.0) pe upgrade.
```

## 13. Industry-level usage

- Bade orgs: ARC on Kubernetes, ephemeral pods, per-team runner groups; GPU / ARM / high-memory runners.
- FinOps for CI: monthly usage reviews, slowest / costliest workflows ka leaderboard, budgets per org.
- Platform teams flaky-test dashboards rakhti hain (re-run rate) — flaky CI trust khatam karta hai.
- Regulated domains (bank / insurance): build agents on-prem, outbound sirf GitHub domains, audit logs SIEM mein.

## 14. Best practices

- Hosted runners default; self-hosted sirf network / hardware / compliance ki zarurat pe.
- Self-hosted: ephemeral, non-admin user, private repos only, runner groups, auto-update.
- Har job pe `timeout-minutes`; concurrency cancel; changes detection.
- Expensive matrices nightly; PR pe minimal fast path.
- Billing usage monthly dekho, budgets / alerts set.
- Debug logging sirf zarurat pe, kaam ke baad off.
- Har failure ka root cause likho; flaky tests ko ignore mat karo.

## 15. Beginner interview questions

### Q1. Self-hosted runner kab use karte hain?
Private network resources (on-prem DB, internal APIs), special hardware, compliance, ya bahut high usage pe cost.

### Q2. Self-hosted runner ko inbound firewall port chahiye?
Nahi — runner GitHub ko outbound HTTPS se poll karta hai.

### Q3. Public repo mein GitHub-hosted standard runners ka kharcha?
Free (larger runners paid).

### Q4. Debug logging kaise on karte ho?
Re-run with debug logging, ya `ACTIONS_STEP_DEBUG` / `ACTIONS_RUNNER_DEBUG` variables `true`.

## 16. Advanced interview questions

### Q1. Public repos pe self-hosted runners kyun dangerous hain?
Fork PRs workflows trigger kar sakte hain; persistent runner pe attacker ka code tumhare network mein chalta hai, persistence chhod sakta hai, agle jobs ke secrets chura sakta hai. Ephemeral + private-only + approval for outside contributors zaroori.

### Q2. Ephemeral runners aur ARC kaise reliability / security dono badhate hain?
Har job naya clean environment (no state leakage, reproducible), aur ARC demand ke hisaab se pods banata / hatata hai — idle cost kam, queue time kam. Image ko versioned rakho (runner image bhi code).

### Q3. CI cost 40% kam karne ka plan?
Usage report se top workflows; concurrency cancel; path / changes detection; caching (NuGet, Docker layers); tests parallel shards par sahi size runners; Windows / macOS sirf zaroori; nightly heavy suites; artifact retention kam; chhote jobs `ubuntu-slim` pe. Har change ke pehle / baad minutes compare.

## 17. Hands-on assignment

- [ ] Apni repo ka Billing → Usage (ya `actions-cost.py` apne numbers ke saath) dekho
- [ ] Gate / PR-title jaise chhote jobs `ubuntu-slim` pe shift karo
- [ ] Ek local VM / WSL pe test repo ke liye ephemeral self-hosted runner register karo (private repo)
- [ ] `runs-on: [self-hosted, linux, <label>]` wala job chalao, phir runner remove karo
- [ ] Ek jaan-boojh ke fail run ko troubleshooting checklist se debug karo, root cause likho
- [ ] Debug logging on → re-run → off

## 18. Revision notes

- Rates (Dec 2026, private): slim $0.002, Linux $0.006, Windows $0.010, macOS $0.062 / min
- Included: Free $12, Pro $18, Team $18, Enterprise Cloud $300; public standard runners free
- Self-hosted: no per-minute charge abhi (planned charge postponed); outbound poll; ephemeral; never on public repos
- Runner v2.327.1+ for Node 24 actions; latest v2.339.0 (11 Dec 2026)
- ARC = Kubernetes autoscaling runners
- Cost levers: concurrency, changes detection, caching, matrix nightly, slim runners
- Troubleshoot: annotations → diff → local repro → debug logs → runner / billing
