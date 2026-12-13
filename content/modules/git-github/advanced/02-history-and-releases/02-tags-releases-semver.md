---
slug: tags-releases-semver
title: Tags, GitHub Releases aur Semantic Versioning
module: git-github
difficulty: advanced
order: 2
estimatedMinutes: 45
prerequisites: [undo-and-history, branching-strategies]
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Basics-Tagging
  - https://semver.org/
  - https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases
  - https://cli.github.com/manual/gh_release_create
lastVerified: 2026-12-10
---

## 1. What is it?

**Tag** Git mein kisi commit pe lagaya gaya **permanent naam** hai — branch ki tarah aage nahi badhta. Releases mark karne ke liye: `v1.0.0`.

Do types:

- **Annotated tag** (`git tag -a v1.0.0 -m "..."`) — apna object: tagger, date, message (aur sign ho sakta hai). Releases ke liye yahi.
- **Lightweight tag** (`git tag v1.0.0`) — sirf commit ka pointer, koi extra info nahi. Local bookmarks ke liye.

**GitHub Release** — tag ke upar GitHub ka page: release notes, binaries/assets (zip, installers), "pre-release" / "latest" mark. GitHub auto-generated release notes (merged PRs ki list) bhi bana sakta hai.

**Semantic Versioning (SemVer)** — version number `MAJOR.MINOR.PATCH`:

- **MAJOR** — breaking change (purane clients toot sakte hain).
- **MINOR** — naya feature, backward compatible.
- **PATCH** — bug fix, backward compatible.
- Pre-release: `2.0.0-rc.1`; build metadata: `1.0.0+build.45`.

## 2. Why do we need it?

- "Production mein kaunsa version chal raha hai?" — tag + Docker image tag `ems-api:1.4.2` se turant jawab.
- Rollback: "1.4.1 pe wapas jao" — tag se exact code aur image.
- API consumers (React frontend, mobile app, doosri teams) ko pata chale kaunsa update safe hai (MINOR/PATCH) aur kaunsa breaking (MAJOR).
- CI/CD: tag push pe release pipeline — build, Docker image `:1.4.2`, GitHub Release, production deploy (GitHub Actions module).
- Changelog / release notes customers aur support team ke liye.

## 3. What problem does it solve?

1. **"Latest" confusion** → fixed, immutable version names.
2. **Rollback ka target** → tag = known-good point.
3. **Breaking changes ka surprise** → SemVer contract.
4. **Manual release notes** → auto-generated from PRs.
5. **Image ↔ code traceability** → tag, commit SHA aur image tag linked.

## 4. Simple Hinglish explanation

Tag = kitaab ke **edition ka naam** ("2nd Edition, 2026"). Kitaab (branch) mein aage aur pages judte rahenge, lekin "2nd Edition" hamesha usi state ko point karega.

**SemVer** ko mobile app updates jaisa samjho:

- `5.2.3 → 5.2.4` (PATCH): bug fix, bina soche update karo.
- `5.2.4 → 5.3.0` (MINOR): naye features, purana sab chalega.
- `5.3.0 → 6.0.0` (MAJOR): kuch purana band/badal gaya — release notes padho.

EMS API ke liye "breaking change" examples: endpoint hataya, response field rename, required field add, status code ka matlab badla. Isliye API ke liye MAJOR bump ya API versioning (`/api/v2`).

**`git describe --tags`** batata hai current commit latest tag se kitna aage hai: `v1.0.0-1-gdf394ce` = v1.0.0 ke baad 1 commit, commit `df394ce` (`g` = git). Builds mein version string ke liye useful.

**Tags push nahi hote by default** — `git push` sirf branches bhejta hai; tag ke liye `git push origin v1.0.0` ya `git push --follow-tags` (annotated tags jo push ho rahe commits pe hain).

## 5. Normal-life example

```analogy
Kitaab / mobile app (normal life)            → Git / SemVer
"2nd Edition" chhapa hua naam                → Annotated tag (v2.0.0)
Pencil ka bookmark                           → Lightweight tag
Edition ke saath "What's new" page           → GitHub Release notes
App update 5.2.3 → 5.2.4 (bug fix)           → PATCH
5.2 → 5.3 (naye features)                    → MINOR
5 → 6 (bada badlav, kuch purana band)        → MAJOR
Beta version                                 → Pre-release (2.0.0-rc.1)
```

Farak: chhapi kitaab ka edition badal nahi sakte; Git tag delete/move ho sakta hai — isliye release tags ko rulesets se protect karte hain (move/delete block).

## 6. Software development example

EMS release flow (GitHub flow + tags):

1. `main` pe PRs merge hote hain (squash).
2. Release decide: pichhle `v1.0.0` ke baad 1 feature + 2 fixes → **v1.1.0**.
3. Tag:

```powershell
git switch main
git pull
git tag -a v1.1.0 -m "EMS 1.1.0: employee search, null-check fixes"
git push origin v1.1.0
```

4. GitHub Release (CLI se, auto notes):

```powershell
gh release create v1.1.0 --title "EMS 1.1.0" --generate-notes
```

5. Release workflow (aage ke module mein) tag push pe trigger: Docker image `ems-api:1.1.0` aur `ems-api:sha-<commit>`.

.NET project mein version (`Directory.Build.props`):

```xml
<PropertyGroup>
  <Version>1.1.0</Version>
</PropertyGroup>
```

CI tag se version inject kar sakti hai: `dotnet build -p:Version=1.1.0`. API ka `/health` ya `/version` endpoint version + commit SHA dikhaye to support ko turant pata chale.

## 7. Architecture diagram

```mermaid
flowchart LR
    M["main: merged PRs"] --> T["git tag -a v1.1.0<br/>git push origin v1.1.0"]
    T --> GA["GitHub Actions<br/>on: push tags v*"]
    GA --> B["dotnet build/test<br/>-p:Version=1.1.0"]
    B --> IMG["Docker image<br/>ems-api:1.1.0"]
    GA --> REL["GitHub Release v1.1.0<br/>auto-generated notes"]
    IMG --> DEP["Deploy (staging → prod)"]
    DEP --> RB["Rollback = redeploy ems-api:1.0.0"]
```

Tag push release pipeline ka trigger hai: version inject karke build, same version ka Docker image, GitHub Release notes, aur deploy. Rollback = purane version tag ka image dobara deploy.

## 8. Step-by-step working process

1. Merged changes dekho: `git log --oneline v1.0.0..HEAD`.
2. SemVer decide: breaking? → MAJOR; naya feature? → MINOR; sirf fixes → PATCH.
3. `git tag -a vX.Y.Z -m "..."` (latest main pe).
4. `git push origin vX.Y.Z`.
5. GitHub Release banao (UI: Releases → Draft a new release, ya `gh release create`), "Generate release notes".
6. Pre-release ke liye `-rc.1` + "Set as a pre-release".
7. Release tags ko ruleset se protect (Advanced protection lesson).

Conventional Commits use karte ho to version bump aur changelog automate karne ke tools hain (jaise release-please, semantic-release) — inhe adopt karne se pehle unka current docs/licence dekho.

## 9. Installation and configuration

- Git tags: kuch install nahi.
- GitHub CLI (`gh`) releases ke liye (free).
- Auto release notes categories: `.github/release.yml` (labels ke hisaab se sections):

```yaml
changelog:
  exclude:
    labels: ["skip-changelog"]
  categories:
    - title: "New features"
      labels: ["feature"]
    - title: "Bug fixes"
      labels: ["bug"]
    - title: "Other changes"
      labels: ["*"]
```

- Tag signing (verified badge): `git tag -s` (GPG) ya SSH signing configure — optional, regulated teams mein common.

## 10. Practical commands and code

```terminal
$ git tag -a v1.0.0 -m "EMS 1.0.0 release"
$ git tag v1.0.0-lw
$ git tag -n
$ git cat-file -t v1.0.0
$ git describe --tags
$ git push origin v1.0.0
$ git ls-remote --tags origin
$ gh release create v1.0.0 --title "EMS 1.0.0" --generate-notes
```

```code-explain
git tag -a v1.0.0 -m "EMS 1.0.0 release"
1. git tag   → tag banao (current HEAD pe; doosre commit ke liye end mein hash do)
2. -a        → annotated: tagger, date, message wala object
3. v1.0.0    → naam: "v" + SemVer (common convention)
4. -m "..."  → tag message
```

Galat tag theek karna (sirf agar abhi kisi ne use nahi kiya): local `git tag -d v1.0.0`, remote `git push origin --delete v1.0.0`. Published release tag move karna avoid karo — naya PATCH version better.

`gh release create` is course mein GitHub pe run karke verify nahi kiya gaya.

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026 — remote = local bare repo
$ git tag -a v1.0.0 -m "EMS 1.0.0 release"
$ git tag v1.0.0-lw
$ git tag -n
v1.0.0          EMS 1.0.0 release
v1.0.0-lw       feat: employee CRUD API
$ git cat-file -t v1.0.0
tag
$ git cat-file -t v1.0.0-lw
commit
$ git describe --tags
v1.0.0-1-gdf394ce
$ git push origin v1.0.0
To ../tg.git
 * [new tag]         v1.0.0 -> v1.0.0
$ git ls-remote --tags origin
8a0bf7b01b0d891852f2e42954689d7ade35c395	refs/tags/v1.0.0
a2b6eb0d93dcb72308e6c7f0dde2b5d9e7c20e93	refs/tags/v1.0.0^{}
```

Notes:

- `cat-file -t`: annotated tag apna `tag` object hai; lightweight seedha `commit`.
- `describe` se pehle ek naya commit ("fix: null check") kiya gaya tha, isliye `-1-g…`.
- `ls-remote` mein `^{}` wali line = annotated tag jis commit pe point karta hai.

## 12. Common errors and solutions

```callout-mistake
Galti: Tag banaya lekin push nahi kiya; release pipeline chali hi nahi
Kyun: `git push` tags nahi bhejta.
Solution: `git push origin v1.1.0` ya `git push --follow-tags`.
```

```callout-mistake
Error: "fatal: tag 'v1.1.0' already exists"
Kyun: Same naam ka tag pehle se.
Solution: Version bump karo (v1.1.1). Published tag delete/move karna doosron ke clones aur pipelines ko confuse karta hai.
```

```callout-mistake
Galti: Breaking API change ko MINOR version mein
Kyun: SemVer ka contract toota; clients bina warning toot gaye.
Solution: Breaking = MAJOR (ya naya API version route); release notes mein "Breaking changes" section.
```

```callout-mistake
Galti: Docker image sirf :latest tag ke saath deploy
Kyun: Kaunsa code chal raha hai pata nahi; rollback target nahi.
Solution: Image tags = SemVer + commit SHA; deploy specific tag.
```

## 13. Industry-level usage

- Tag push → release pipeline (build, sign, publish images/packages, GitHub Release, deploy).
- Release tags rulesets se protected (sirf release bot / maintainers).
- Conventional Commits + automated versioning/changelog tools.
- Container registries mein immutable tags; `latest` sirf convenience, production deploy mein nahi.
- NuGet packages (internal libraries) SemVer follow karte hain; consumers version ranges pe depend karte hain.

## 14. Best practices

- Release ke liye annotated tags, `v` prefix, SemVer.
- Published tags immutable — galti ho to naya PATCH.
- Har release ke saath notes (auto-generated + human summary, breaking changes upar).
- Version build mein inject; app version endpoint pe dikhaye.
- Docker image tag = version + SHA.
- Pre-releases (`-rc.N`) staging / beta ke liye.

## 15. Beginner interview questions

### Q1. Git tag kya hai?
Kisi specific commit ka permanent naam (jaise v1.0.0), aam taur pe release mark karne ke liye.

### Q2. Annotated aur lightweight tag mein farak?
Annotated apna object hai (tagger, date, message, signing possible); lightweight sirf commit pointer.

### Q3. SemVer ka format?
MAJOR.MINOR.PATCH — breaking / feature / fix.

### Q4. Tag remote pe kaise bhejte hain?
`git push origin <tag>` ya `git push --follow-tags`.

## 16. Advanced interview questions

### Q1. API mein ek response field rename kiya — version kya hoga aur kaise release karoge?
Breaking change → MAJOR (ya API versioning: v2 endpoint, v1 kuch time deprecated). Behtar: expand-contract — pehle naya field add (MINOR), clients migrate, phir purana hatao (MAJOR).

### Q2. `git describe --tags` CI mein kaise use hota hai?
Latest tag + commits ahead + short SHA se unique build version (jaise 1.0.0-1-gdf394ce) — non-release builds ke liye traceable version strings.

### Q3. Published tag galat commit pe lag gaya — kya karoge?
Ideally naya version tag sahi commit pe (v1.0.1) aur release notes mein note. Delete/re-tag sirf agar koi pipeline/consumer ne use nahi kiya; warna caches/clones mein purana tag reh jaata hai (Git clients existing tags overwrite nahi karte by default).

### Q4. GitHub Release aur Git tag ka relation?
Release ek GitHub feature hai jo tag pe based hota hai, uske upar notes, assets, pre-release/latest flags; tag Git ka core object hai, release GitHub-specific metadata.

## 17. Hands-on assignment

- [ ] EMS repo mein `v1.0.0` annotated tag banao aur push karo
- [ ] Ek lightweight tag banao aur `git cat-file -t` se dono ka farak dekho
- [ ] Ek fix commit ke baad `git describe --tags` chalao
- [ ] `.github/release.yml` add karo, PRs pe labels lagao, aur GitHub pe "Generate release notes" se release banao
- [ ] `Directory.Build.props` mein Version rakho aur `/api/version` endpoint banao jo version dikhaye
- [ ] 5 changes ki list pe decide karo: MAJOR, MINOR ya PATCH (aur kyun)

## 18. Revision notes

- Tag = commit ka permanent naam; annotated (`-a`) releases ke liye
- `git tag -n`, `git cat-file -t`, `git describe --tags`
- Tags push alag: `git push origin vX.Y.Z` / `--follow-tags`
- SemVer: MAJOR (breaking), MINOR (feature), PATCH (fix); pre-release `-rc.1`
- GitHub Release = tag + notes + assets; `gh release create --generate-notes`; `.github/release.yml`
- Published tags immutable; galti = naya PATCH
- Docker image tag = version + SHA; `latest` pe deploy nahi
- Tag push → release pipeline (GitHub Actions module)
