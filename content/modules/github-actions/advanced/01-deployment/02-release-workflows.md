---
slug: release-workflows
title: Release workflows — semver tags, release notes, assets aur immutable releases
module: github-actions
difficulty: advanced
order: 2
estimatedMinutes: 45
prerequisites: [cd-to-azure-with-oidc, tags-releases-semver]
projectStep: null
officialDocs:
  - https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository
  - https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes
  - https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases
  - https://cli.github.com/manual/gh_release_create
  - https://semver.org/
  - https://www.conventionalcommits.org/en/v1.0.0/
lastVerified: 2026-12-11
---

## 1. What is it?

Git module mein tags aur semver (`MAJOR.MINOR.PATCH`) seekhe the. Yahan unhe automate karte hain:

- Developer `v1.4.0` tag push kare → **`release.yml`** chale → tests → `dotnet publish` → zip + SHA-256 checksum → **GitHub Release** (auto-generated notes ke saath) → saath mein `docker-publish.yml` us tag ki image `1.4.0` / `1.4` tags se push kare.
- `.github/release.yml` — release notes ki categories (Breaking changes, Features, Bug fixes) PR labels se.
- **Immutable releases** (GitHub pe Oct 2025 se GA): enable ho to publish hone ke baad release ke assets aur tag badle / hataye nahi ja sakte.

Files: `samples/ems-github-actions/.github/workflows/release.yml` aur `.github/release.yml` (actionlint se validated; GitHub pe chalaya nahi gaya).

## 2. Why do we need it?

- "Ye bug kis version mein fix hua?" — release notes ke bina koi nahi jaanta.
- Manual release mein galat binary attach, checksum nahi, notes copy-paste.
- Version number "feel" se choose karna — breaking change patch version mein chala gaya, clients toote.
- Supply-chain attacks mein purani release ke assets badal diye jaate hain — immutability rokti hai.

## 3. What problem does it solve?

1. **Repeatable releases** → tag = trigger, baaki automatic.
2. **Communication** → generated notes, categorized.
3. **Integrity** → checksums, attestations, immutable assets / tags.
4. **Predictable versioning** → conventional commits se semver bump.

## 4. Simple Hinglish explanation

**Semver yaad karo:** MAJOR = breaking change, MINOR = naya feature (backward compatible), PATCH = bug fix.

**Conventional commits** (PR title / commit): `feat(api): ...` → minor, `fix: ...` → patch, `feat!:` ya body mein `BREAKING CHANGE:` → major. `docs:`, `chore:`, `ci:` → release pe asar nahi (ya patch, team policy). PR title check (quality-gates chapter) yahi format enforce karta hai.

**Release workflow ke design choices:**

- Trigger: `push: tags: ["v*.*.*"]` (tag push) — ya `workflow_dispatch` jo version compute karke tag + release dono banaye.
- Permission: `contents: write` sirf release job mein.
- `gh release create --verify-tag` (tag remote pe exist kare), `--generate-notes` (pichle release se ab tak ke PRs), `--draft` (pehle draft).
- **Immutable releases ON** ho to: publish ke baad assets attach nahi ho sakte. Isliye GitHub docs ki salah: pehle **draft**, saare assets, phir publish. Immutable release ka tag delete karke same naam dobara nahi bana sakte — galat release = naya version number.

**Tools jo ye automate karte hain:** release-please (Google), semantic-release, GitVersion (.NET world mein popular), Nerdbank.GitVersioning (`nbgv` — GitHub Ubuntu image pe preinstalled list mein bhi hai). Is lesson mein concept samajhne ke liye chhota bash script.

## 5. Normal-life example

```analogy
Book ka edition: 1st, 2nd (naye chapters), reprint (typo fix)  → MAJOR / MINOR / PATCH
Har edition ke shuru mein "is edition mein kya naya"          → Release notes
Printed book jo chhapne ke baad badal nahi sakti               → Immutable release
Book ke peeche ISBN / hologram                                 → Checksum / attestation
Pehle proof copy, sab pages check, phir print                  → Draft → assets → publish
```

Farak: printer galat page ke saath book chhaap de to naya reprint nikalta hai, purani wapas nahi badalti — immutable release bhi aisi hi hai: galti = naya version.

## 6. Software development example

`release.yml` ka core:

```yaml
on:
  push:
    tags: ["v*.*.*"]

permissions:
  contents: read

jobs:
  release:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: ./.github/actions/setup-ems
      - run: dotnet test tests/Ems.UnitTests -c Release
      - name: Publish + zip
        env:
          TAG: ${{ github.ref_name }}
        run: |
          dotnet publish src/Ems.Api/Ems.Api.csproj -c Release -o "out/ems-api-$TAG"
          (cd out && zip -qr "ems-api-$TAG.zip" "ems-api-$TAG")
      - name: Checksum
        env:
          TAG: ${{ github.ref_name }}
        run: (cd out && sha256sum "ems-api-$TAG.zip" > "ems-api-$TAG.zip.sha256")
      - name: Create GitHub Release (draft → publish)
        env:
          GH_TOKEN: ${{ github.token }}
          TAG: ${{ github.ref_name }}
        run: |
          gh release create "$TAG" "out/ems-api-$TAG.zip" "out/ems-api-$TAG.zip.sha256" \
            --draft --title "EMS $TAG" --generate-notes --verify-tag
          gh release edit "$TAG" --draft=false
```

`.github/release.yml` (notes categories):

```yaml
changelog:
  exclude:
    labels: [ignore-for-release, dependencies]
  categories:
    - title: Breaking changes
      labels: [breaking-change]
    - title: New features
      labels: [enhancement]
    - title: Bug fixes
      labels: [bug]
    - title: Other changes
      labels: ["*"]
```

## 7. Architecture diagram

```mermaid
flowchart LR
    PRs["Merged PRs (feat / fix titles, labels)"] --> V["Next version decide (semver rules)"]
    V --> T["git tag v1.1.0 + push"]
    T --> R["release.yml: test → publish → zip + sha256"]
    T --> D["docker-publish.yml: image 1.1.0, 1.1"]
    R --> DR["Draft release + assets"]
    DR --> P["Publish (immutable: assets + tag lock)"]
    D --> DEP["deploy.yml (main / manual)"]
    P --> U["Users: download + sha256sum -c"]
```

Ek tag do pipelines chalata hai: binary release aur container image; dono same commit se.

## 8. Step-by-step working process

```visual-steps
1. Repo Settings → General → Releases → "Enable release immutability" (sirf aage ki releases pe lagta hai)
2. `.github/release.yml` add karo; PRs pe labels (enhancement, bug, breaking-change) lagane ki aadat
3. `release.yml` workflow add karo (contents: write sirf release job mein)
4. Main pe saare PRs merged; agla version decide karo (conventional commits / tool se)
5. `git tag -a v1.1.0 -m "EMS 1.1.0"` aur `git push origin v1.1.0`
6. Actions mein release aur docker-publish runs dekho; Releases page pe notes, zip, .sha256, "Immutable" label
7. Download karke `sha256sum -c` se verify karo
```

## 9. Installation and configuration

- `gh` CLI GitHub-hosted runners pe preinstalled hai; `GH_TOKEN` env se auth.
- Immutable releases repo ya org level pe enable; existing releases mutable rehti hain jab tak republish na ho.
- Versioning tools (optional): `dotnet tool install -g GitVersion.Tool` ya `nbgv`; JS ecosystem mein release-please / semantic-release (Node).
- Release ko protect karne ke liye tag rulesets: sirf release managers `v*` tags bana sakein (Git module rulesets).

## 10. Practical commands and code

Conventional commits se agla version nikalne wala chhota script (`next-version.sh`), asli git repo pe:

```bash
#!/usr/bin/env bash
last=$(git describe --tags --abbrev=0)
log=$(git log "$last"..HEAD --format=%s)
IFS=. read -r ma mi pa <<< "${last#v}"
if grep -qE '^[a-z]+(\(.+\))?!:|BREAKING CHANGE' <<< "$log"; then ma=$((ma+1)); mi=0; pa=0
elif grep -qE '^feat(\(.+\))?:' <<< "$log"; then mi=$((mi+1)); pa=0
else pa=$((pa+1)); fi
echo "last=$last next=v$ma.$mi.$pa"
```

```terminal
$ ../next-version.sh
$ cd out && sha256sum -c ems-api-v1.1.0.zip.sha256
```

## 11. Expected output

```terminal
#! recorded: git 2.43 + bash 5.2 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ git init -q -b main rel && cd rel && git config user.email ravi@example.com && git config user.name Ravi
$ git commit -q --allow-empty -m "feat: employee list" && git tag v1.0.0
$ git commit -q --allow-empty -m "fix(api): salary rounding" && git commit -q --allow-empty -m "docs: README"
$ git log v1.0.0..HEAD --format='- %s (%h)'
- docs: README (aea8947)
- fix(api): salary rounding (3136d9b)
$ ../next-version.sh
last=v1.0.0 next=v1.0.1
$ git commit -q --allow-empty -m "feat(api): employee search" && ../next-version.sh
last=v1.0.0 next=v1.1.0
$ git commit -q --allow-empty -m "feat(api)!: remove v1 endpoints" && ../next-version.sh
last=v1.0.0 next=v2.0.0
```

Sirf fix → patch, feat → minor, `!` → major. (Commit hashes har machine pe alag honge.)

Asset + checksum (fake publish folder ke saath, `release.yml` jaise hi commands):

```terminal
#! recorded: zip + sha256sum (course workspace, Ubuntu 24.04), 11 Dec 2026
$ mkdir -p out/ems-api-v1.1.0 && echo "fake dll" > out/ems-api-v1.1.0/Ems.Api.dll && echo '{}' > out/ems-api-v1.1.0/appsettings.json
$ (cd out && zip -qr ems-api-v1.1.0.zip ems-api-v1.1.0 && sha256sum ems-api-v1.1.0.zip > ems-api-v1.1.0.zip.sha256) && ls out
ems-api-v1.1.0
ems-api-v1.1.0.zip
ems-api-v1.1.0.zip.sha256
$ cd out && sha256sum -c ems-api-v1.1.0.zip.sha256
ems-api-v1.1.0.zip: OK
```

GitHub run log (SIMULATED):

```terminal
$ gh release edit "$TAG" --draft=false
https://github.com/ravi-dev/ems/releases/tag/v1.1.0
```

## 12. Common errors and solutions

```callout-mistake
Error: "HTTP 403: Resource not accessible by integration" release banate waqt
Kyun: Job ke GITHUB_TOKEN ke paas `contents: write` nahi.
Solution: Release job pe `permissions: contents: write`.
```

```callout-mistake
Error: Immutable release pe asset upload 422
Kyun: Release publish ho chuki; immutable mein assets lock.
Solution: Pehle `--draft` ke saath saare assets, phir publish; galti ho to naya version (v1.1.1).
```

```callout-mistake
Galti: Generated notes mein pichle 6 mahine ke saare PRs
Kyun: Pichla release / tag nahi mila (shallow checkout ya tag naming badla).
Solution: `fetch-depth: 0`, consistent `vX.Y.Z` tags, `--notes-start-tag` se range do.
```

```callout-mistake
Galti: Breaking API change `fix:` ke naam se merge — patch release mein clients toote
Kyun: Version bump commit messages pe based hai.
Solution: PR template / review checklist mein "breaking?" sawal, `!` ya `breaking-change` label.
```

## 13. Industry-level usage

- Libraries / SDKs: automated semver releases (release-please PRs jo version + changelog propose karte hain, merge pe release).
- Apps / services: aksar "release = deploy" with calendar version (2026.12.1) ya build number; GitHub Release internal changelog ke liye.
- Regulated companies: release notes + checksums + attestations audit evidence ke roop mein archive.
- Immutable releases org-wide enable karna supply-chain hardening checklist ka hissa ban raha hai.

## 14. Best practices

- Tag pattern strict (`v*.*.*`), tag rulesets se protect.
- Release job minimal permissions, tests release se pehle bhi.
- Draft → assets → publish (immutable ke saath zaroori).
- Checksums + attestations; users ko verify karne ka tareeka notes mein.
- Conventional commits / labels se automatic notes; manual "Highlights" section upar.
- Ek tag = ek commit = binary + image dono.

## 15. Beginner interview questions

### Q1. Semver ka MAJOR / MINOR / PATCH kab badhta hai?
Breaking change → MAJOR; backward-compatible feature → MINOR; bug fix → PATCH.

### Q2. Tag push pe workflow kaise chalate hain?
`on: push: tags: ["v*.*.*"]`.

### Q3. GitHub release notes automatically kaise bante hain?
`--generate-notes` (ya UI button) pichle release se merged PRs list karta hai; `.github/release.yml` se categories.

### Q4. Release banane ke liye token ko kya permission chahiye?
`contents: write`.

## 16. Advanced interview questions

### Q1. Immutable releases kya protect karti hain aur workflow pe kya asar?
Publish ke baad assets aur tag change / delete nahi (title, notes edit ho sakte hain), aur release attestations milti hain; same tag naam reuse nahi. Workflow ko draft-first banana padta hai aur galat release ka fix naya version hai.

### Q2. Tag-triggered vs workflow_dispatch-driven release — trade-offs?
Tag-triggered: simple, developer version choose karta hai, lekin galat tag push = galat release. Dispatch / release-please: version automatically compute, PR review mein dikhta hai, tag workflow banata hai (tag ruleset bypass ya bot identity chahiye). Bade projects mein PR-based release flow zyada controlled.

### Q3. Release ke liye artifact dobara build karna sahi hai ya CI ka artifact reuse?
Ideal: CI ka tested artifact / image digest promote karna (build once). Practical mein bahut teams tag pe rebuild karti hain — tab reproducible builds (locked deps, pinned SDK) aur provenance zaroori, aur image ke liye wahi digest jo deploy hoga.

## 17. Hands-on assignment

- [ ] `.github/release.yml` aur `release.yml` EMS repo mein add karo
- [ ] Repo mein immutable releases enable karo
- [ ] Labels banao: enhancement, bug, breaking-change, ignore-for-release
- [ ] `next-version.sh` apni repo pe chala ke agla version nikaalo, tag push karo
- [ ] Release page pe notes categories, zip, .sha256 aur "Immutable" check karo
- [ ] Release asset download karke `sha256sum -c` se verify karo

## 18. Revision notes

- Semver: breaking → major, feat → minor, fix → patch
- Conventional commits: `feat:`, `fix:`, `feat!:` / `BREAKING CHANGE`
- `on: push: tags: ["v*.*.*"]`, release job `contents: write`
- `gh release create --draft --generate-notes --verify-tag` → `gh release edit --draft=false`
- `.github/release.yml` = notes categories by labels
- Immutable releases (GA Oct 2025): assets + tag lock; draft first; mistake = new version
- Checksums + attestations; `fetch-depth: 0` for notes / versioning
