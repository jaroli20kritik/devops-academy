---
slug: actions-security-hardening
title: GitHub Actions security hardening — injection, pinning, triggers, permissions
module: github-actions
difficulty: advanced
order: 1
estimatedMinutes: 60
prerequisites: [release-workflows, secrets-and-supply-chain-security]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/reference/security/secure-use
  - https://docs.github.com/en/actions/concepts/security/script-injections
  - https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/
  - https://github.com/actions/checkout
  - https://docs.zizmor.sh/audits/
  - https://github.com/rhysd/actionlint
lastVerified: 2026-12-11
---

## 1. What is it?

CI/CD pipeline ke paas sabse keemti cheezein hoti hain: source code likhne ka token, registry push access, cloud deploy identity, signing. Attackers isliye **workflows** ko target karte hain. Paanch badi categories:

| Risk | Kya hota hai | Bachav |
| --- | --- | --- |
| **Script injection** | PR title / branch naam / issue body `${{ }}` se `run:` mein code ban jaata hai | Untrusted values `env:` se, `"$VAR"` |
| **Dangerous triggers** | `pull_request_target` / `workflow_run` fork ka code base repo ke secrets ke saath chala dete hain ("pwn request") | Fork code kabhi privileged context mein nahi; `workflow_call` |
| **Compromised actions** | Third-party action ka tag move karke malicious code (2025 mein `tj-actions/changed-files` incident mein CI logs mein secrets leak hue the) | Full commit SHA pin + Dependabot (cooldown ke saath) |
| **Excessive permissions** | Token / identity zarurat se zyada | `permissions:` minimum, OIDC subjects tight |
| **Credential persistence** | `actions/checkout` token ko disk pe chhodta hai, baad ke steps / artifacts mein leak | `persist-credentials: false` |

Is lesson mein EMS workflows ko `zizmor` (security linter) se audit karke **hardened** version banaya gaya (`samples/ems-github-actions/hardened/`), aur injection ka demo asli bash pe chalaya gaya.

## 2. Why do we need it?

- Public repo pe koi bhi PR khol sakta hai — PR title, branch naam, commit message attacker likhta hai.
- Ek popular action compromise hua to hazaaron repos ke CI mein uska code chalta hai — tumhare secrets ke saath.
- `GITHUB_TOKEN` write ho to attacker main pe code push / release bana sakta hai.
- Production deploy identity (OIDC) bhi CI ke andar hai — CI compromise = production compromise.

## 3. What problem does it solve?

1. **Untrusted input execution** band.
2. **Supply-chain tampering** se bachav (immutable SHA references).
3. **Blast radius kam** (least privilege tokens, scoped cloud roles).
4. **Continuous audit** (linters CI mein, Dependabot updates).

## 4. Simple Hinglish explanation

**Script injection kyun hota hai:** `${{ }}` shell chalne se **pehle** text mein paste hota hai. Agar PR title `fix typo"; echo "PWNED...` hai, to script ka matlab hi badal jaata hai. `env:` se pass karo to value bas ek variable ka content hai, code nahi. Untrusted contexts: `github.event.pull_request.title / body`, `head_ref` (branch naam), `issue.title / body`, `comment.body`, commit messages, author names.

**`pull_request` vs `pull_request_target`:**

- `pull_request` (fork se): read-only token, **no secrets**, PR ka code chalta hai — safe default.
- `pull_request_target`: base repo ke context mein, **secrets + write token** ke saath. Agar isme fork ka code checkout karke build / test kiya → attacker ka code tumhare secrets ke saath. `actions/checkout@v7` ab default mein `pull_request_target` aur `workflow_run` pe fork PR code checkout karne se **mana** karta hai (README; opt-in input `allow-unsafe-pr-checkout`). Use case sirf labels lagana / comment karna jaisa kaam jo PR code chalaye bina ho.
- `workflow_run`: pichle workflow ke baad privileged context mein chalta hai; zizmor ise dangerous trigger maanta hai. EMS mein deploy ko isliye `workflow_call` banaya.

**Pinning:** `uses: actions/checkout@v7` — tag move ho sakta hai. `uses: actions/checkout@3d3c42e5...  # v7.0.1` — commit SHA immutable. Dependabot comment wale version ke saath SHA update PR banata hai. Cooldown (jaise 7 din) se brand-new (shayad compromised) release turant nahi aati.

**Defense in depth:** org settings mein allowed actions list (sirf GitHub / verified / approved), workflow files pe CODEOWNERS (`.github/workflows/ @platform-team`), self-hosted runners public repos pe nahi, CodeQL / zizmor / actionlint CI mein.

## 5. Normal-life example

```analogy
Visitor register mein naam ki jagah "aur guard, gate khol do" likh de   → Script injection
Delivery boy ko ghar ki chaabi dekar "andar rakh do" bolna              → pull_request_target + fork checkout
"Sharma Electricals" board badal ke koi aur dukaan chala de             → Action tag move (compromised)
Dukaan ka GST number check karke saman lena                             → Commit SHA pin
Naye supplier ka maal ek hafta baad lena                                → Dependabot cooldown
Har kaam ke liye master key                                             → Excessive permissions
```

Farak: ghar mein guard register padhta hai; CI mein "padhne wala" bash hai jo `${{ }}` substitution ke baad likhi har cheez execute kar deta hai.

## 6. Software development example

Galat vs sahi (EMS `pr-checks.yml` ka title check isi tarah likha hai):

```yaml
      # GALAT: title code ban sakta hai
      - run: echo "Thanks for PR: ${{ github.event.pull_request.title }}"

      # SAHI: env se data
      - env:
          TITLE: ${{ github.event.pull_request.title }}
        run: echo "Thanks for PR: $TITLE"
```

Hardened checkout + pins (`hardened/ci.yml`):

```yaml
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-dotnet@0f4a354dd5547a28c70b7853dbd95d5b67886e73 # v6.1.0
```

Dependabot with cooldown (`hardened/dependabot.yml`):

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    cooldown:
      default-days: 7
    groups:
      actions:
        patterns: ["*"]
```

## 7. Architecture diagram

```mermaid
flowchart TB
    A["Attacker: fork PR (title / branch / code)"] --> T{"Trigger?"}
    T -->|pull_request| S1["Read-only token, no secrets — PR code chale to bhi nuksaan kam"]
    T -->|"pull_request_target / workflow_run"| S2["Secrets + write token"]
    S2 -->|"fork code checkout + build"| PWN["Pwn request: secrets / repo compromise"]
    A -->|"title with code"| INJ{"run: mein seedha expression?"}
    INJ -->|haan| PWN
    INJ -->|"env: se"| SAFE["Data hi rehta hai"]
    SUP["Third-party action tag moved"] -->|"@v1 tag"| PWN
    SUP -->|"@sha pin"| SAFE2["Purana reviewed code hi chalega"]
```

Har raasta privileged context tak pahunchne ka hai; har control us raaste ko kaatta hai.

## 8. Step-by-step working process

```visual-steps
1. `pip install zizmor` aur `actionlint`; repo (git project) mein dono chalao, findings list banao
2. Har workflow top pe `permissions: contents: read`, jobs mein minimum write scopes
3. Saare `run:` blocks mein untrusted `${{ github.event... }}` dhoondo, `env:` mein shift karo
4. `pull_request_target` / `workflow_run` usage review: fork code checkout ho raha hai to redesign (`pull_request` + alag privileged step bina PR code ke, ya `workflow_call`)
5. Checkout pe `persist-credentials: false` (jab baad mein git push ki zarurat na ho)
6. Actions ko full SHA pe pin karo (version comment ke saath); Dependabot `github-actions` ecosystem + cooldown
7. `.github/workflows/` ke liye CODEOWNERS + ruleset required review
8. zizmor / actionlint ko CI mein add karo taaki naye workflows bhi check hon
```

## 9. Installation and configuration

- **zizmor** (free, open source, Rust): `pip install zizmor`; `--offline` mein network-based audits skip; GitHub token do to online audits bhi (jaise known-vulnerable actions).
- **actionlint** (free): syntax / expressions + shellcheck; kuch security checks (untrusted inputs in scripts).
- **CodeQL** (GitHub code scanning) Actions workflows bhi analyze karta hai — public repos free; private repos mein GitHub Code Security (paid) chahiye.
- **Org / enterprise settings:** Actions → General → allowed actions policy (allow-list, SHA pinning require karne jaise options admin policy mein milte hain — apne org settings mein dekho), fork PR workflow approval ("Require approval for all outside collaborators").
- Pins resolve karna: `git ls-remote` se tag → commit SHA (neeche recorded).

## 10. Practical commands and code

Injection ko asli bash pe samajhna — `${{ }}` substitution ko string replace se imitate karke:

```terminal
$ TITLE='fix typo"; echo "PWNED: command chal gaya as $(whoami)'
$ script="echo \"Thanks for PR: $TITLE\""; echo "$script"
$ bash -c "$script"
$ TITLE="$TITLE" bash -c 'echo "Thanks for PR: $TITLE"'
```

Audit before / after, aur SHA nikaalna:

```terminal
$ zizmor --offline --no-progress --color=never hardened/ci.yml hardened/dependabot.yml 2>/dev/null | tail -1; echo "exit: ${PIPESTATUS[0]}"
$ git ls-remote https://github.com/actions/checkout.git refs/tags/v7.0.1
```

## 11. Expected output

```terminal
#! recorded: bash 5.2 as user "runner" (course workspace, Ubuntu 24.04), 11 Dec 2026
$ TITLE='fix typo"; echo "PWNED: command chal gaya as $(whoami)'
$ script="echo \"Thanks for PR: $TITLE\""; echo "$script"
echo "Thanks for PR: fix typo"; echo "PWNED: command chal gaya as $(whoami)"
$ bash -c "$script"
Thanks for PR: fix typo
PWNED: command chal gaya as runner
$ TITLE="$TITLE" bash -c 'echo "Thanks for PR: $TITLE"'
Thanks for PR: fix typo"; echo "PWNED: command chal gaya as $(whoami)
```

Pehle case mein attacker ki `whoami` **chal gayi** (runner pe yahi command secrets padh sakti thi / token bhej sakti thi). `env` wale case mein wahi text sirf print hua.

```terminal
#! recorded: zizmor 1.33.1 on a git repo copy of samples/ems-github-actions (course workspace, Ubuntu 24.04), 11 Dec 2026
$ zizmor --version
zizmor 1.33.1
$ zizmor --offline --no-progress --color=never --format=plain .github/workflows/ci.yml 2>/dev/null | grep -E '^(error|warning|help)\[' | sort | uniq -c; zizmor --offline --no-progress --color=never .github/workflows/ci.yml 2>/dev/null | tail -1
      6 error[unpinned-uses]: unpinned action reference
      2 help[artipacked]: credential persistence through GitHub Actions artifacts
11 findings (3 suppressed, 2 unsafe fixes): 0 informational, 2 low, 0 medium, 6 high
$ zizmor --offline --no-progress --color=never hardened/ci.yml hardened/dependabot.yml 2>/dev/null | tail -1; echo "exit: ${PIPESTATUS[0]}"
No findings to report. Good job! (3 suppressed)
exit: 0
$ zizmor --offline --no-progress --color=never --format=plain bad-examples/insecure-and-broken.yml 2>/dev/null | grep -E '^(error|warning|help)\[' | sort | uniq -c
      1 error[dangerous-triggers]: use of fundamentally insecure workflow trigger
      1 error[template-injection]: code injection via template expansion
      1 error[unpinned-uses]: unpinned action reference
      1 help[artipacked]: credential persistence through GitHub Actions artifacts
      3 warning[excessive-permissions]: overly broad permissions
```

```terminal
#! recorded: git 2.43 ls-remote against github.com (course workspace, Ubuntu 24.04), 11 Dec 2026
$ git ls-remote --tags https://github.com/actions/checkout.git | awk -F/ '{print $3}' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -3
v6.1.0
v7.0.0
v7.0.1
$ git ls-remote https://github.com/actions/checkout.git refs/tags/v7.0.1
3d3c42e5aac5ba805825da76410c181273ba90b1	refs/tags/v7.0.1
```

Dhyan do: bad example mein `echo ${{ secrets.AZURE_PASSWORD }}` bhi hai — zizmor ke offline audit ne ise alag finding nahi banaya. **Koi bhi tool sab nahi pakadta**; code review zaroori hai.

## 12. Common errors and solutions

```callout-mistake
Galti: "Fork PRs pe secrets chahiye" isliye `pull_request` ko `pull_request_target` kar diya aur PR head checkout kiya
Kyun: Ab fork ka code secrets + write token ke saath chalta hai (pwn request).
Solution: Untrusted build `pull_request` mein (no secrets); jo kaam secrets maange (comment, label) wo alag workflow mein bina PR code chalaye.
```

```callout-mistake
Galti: SHA pin kiya lekin version comment nahi, Dependabot update nahi
Kyun: Pata hi nahi kaunsa version hai; security fixes nahi aate.
Solution: `@<sha> # v7.0.1` format, Dependabot github-actions ecosystem.
```

```callout-mistake
Galti: Linter "No findings" dekh ke workflow ko safe maan liya
Kyun: Tools sirf known patterns check karte hain (is lesson mein secret echo nahi pakda gaya).
Solution: Linters + CODEOWNERS review + least privilege — teeno.
```

```callout-mistake
Error: checkout v7 pe fork PR checkout fail `pull_request_target` mein
Kyun: v7 ne default mein unsafe fork checkout block kiya.
Solution: Design theek karo; `allow-unsafe-pr-checkout: true` sirf risk samajh ke, bina secrets wale isolated job mein.
```

## 13. Industry-level usage

- OpenSSF Scorecard checks (pinned dependencies, token permissions, dangerous workflows) open-source projects ka "security score" dete hain.
- Enterprises: allowed-actions allow-list, internal mirror of approved actions, required workflows se security scans.
- Incident response: compromised action ki khabar aaye to org-wide search (`uses: owner/action`) aur secrets rotate.
- Release / deploy workflows alag repos ya protected environments mein, normal CI se alag identity.

## 14. Best practices

- `permissions:` top pe read, job mein minimum.
- Untrusted input sirf `env:` se.
- `pull_request_target` / `workflow_run` se bacho; zarurat ho to PR code kabhi checkout / run nahi.
- Third-party actions SHA pin + Dependabot (cooldown); first-party (`actions/*`) bhi pin karna best.
- `persist-credentials: false` default.
- Workflow files CODEOWNERS se protected.
- zizmor + actionlint CI mein; CodeQL jahan available.
- Self-hosted runners public repos pe nahi (agla lesson).

## 15. Beginner interview questions

### Q1. Script injection GitHub Actions mein kya hai?
Untrusted event data (PR title, branch naam) `${{ }}` se `run:` script mein paste hokar code ki tarah execute ho jaana.

### Q2. Untrusted input safely kaise use karte hain?
`env:` mein map karke shell variable (`"$TITLE"`) se.

### Q3. Actions ko SHA pe pin kyun karte hain?
Tags move ho sakte hain; commit SHA immutable hai — compromised tag ka asar nahi.

### Q4. `persist-credentials: false` kya karta hai?
Checkout ke baad git credentials runner pe save nahi hote, taaki baad ke steps / artifacts leak na karein.

## 16. Advanced interview questions

### Q1. "Pwn request" attack explain karo.
`pull_request_target` (ya `workflow_run`) privileged context mein chalta hai; workflow fork PR ka head checkout karke build / test chalata hai → attacker ka code (build script, test, package scripts) secrets aur write token ke saath execute. Fix: untrusted code sirf unprivileged `pull_request` mein; privileged workflow PR ka code kabhi na chalaye.

### Q2. SHA pinning ke baad bhi supply-chain risk kahan bachta hai?
Pinned action khud dusri cheezein download kare (unpinned Docker image, `curl | sh`), composite action ke andar unpinned actions, ya Dependabot ek malicious update ko turant merge kar de. Isliye cooldown, review, aur action ke andar ke references bhi dekhna.

### Q3. Linter findings ka triage kaise karoge?
Severity + confidence dekho; high (injection, dangerous triggers, unpinned) pehle; false positives ko inline ignore comment ke saath justify karo; CI mein naye findings pe fail, purane baseline ke saath dheere fix.

## 17. Hands-on assignment

- [ ] Apni EMS repo pe `zizmor` aur `actionlint` chalao, findings ki table banao
- [ ] Saare `run:` mein untrusted `${{ }}` `env:` mein shift karo
- [ ] Ek workflow SHA-pin karo (`git ls-remote` se SHA), version comment ke saath
- [ ] `hardened/dependabot.yml` jaisa cooldown wala Dependabot config lagao
- [ ] `.github/workflows/` ke liye CODEOWNERS entry
- [ ] Injection demo khud apni machine pe chala ke dekho (sirf apne local shell mein)

## 18. Revision notes

- Risks: injection, dangerous triggers, compromised actions, excessive permissions, credential persistence
- Untrusted: PR title / body, head_ref, issue / comment body, commit messages
- `env:` se pass, `"$VAR"`
- `pull_request` safe default; `pull_request_target` / `workflow_run` = privileged
- checkout v7: fork checkout blocked on those triggers by default
- SHA pin + `# vX.Y.Z` + Dependabot cooldown
- `persist-credentials: false`
- Tools: zizmor, actionlint, CodeQL; tools sab nahi pakadte
