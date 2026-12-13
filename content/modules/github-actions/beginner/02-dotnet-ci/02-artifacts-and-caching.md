---
slug: artifacts-and-caching
title: Artifacts aur caching — build output sambhalna, pipeline tez karna
module: github-actions
difficulty: beginner
order: 2
estimatedMinutes: 40
prerequisites: [build-and-test-dotnet]
projectStep: 8
officialDocs:
  - https://docs.github.com/en/actions/tutorials/store-and-share-data
  - https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching
  - https://github.com/actions/upload-artifact
  - https://github.com/actions/download-artifact
  - https://github.com/actions/cache
lastVerified: 2026-12-11
---

## 1. What is it?

Do alag cheezein jo log aksar mix kar dete hain:

| | **Artifact** | **Cache** |
| --- | --- | --- |
| Kya | Run ka **output** (files) jo baad mein chahiye | Dependencies jo **har run mein dobara download** na karni padein |
| Examples | TRX test results, `dotnet publish` zip, React `dist/`, coverage report | `~/.nuget/packages`, `~/.npm`, Docker layer cache |
| Kaun dekhta hai | Insaan (download) + doosri jobs (`download-artifact`) | Sirf future runs |
| Key | Naam (`test-results`) | Hash wali key (`nuget-<lock file hash>`) |
| Life | Default 90 din, `retention-days` se kam | 7 din use na ho to evict; repo limit 10 GB (README ke hisaab se) |
| Action | `actions/upload-artifact@v7`, `actions/download-artifact@v8` | `actions/cache@v6` ya setup actions ka `cache:` input |

Simple rule: **"Ye result hai?" → artifact. "Ye kachcha maal hai jo baar-baar lagta hai?" → cache.**

## 2. Why do we need it?

- Har job fresh machine pe — `build` job ki `bin/` folder `deploy` job ko apne aap nahi milti. Artifact se milti hai.
- Test fail hua to TRX / screenshots download karke Visual Studio mein dekhna hai.
- NuGet / npm restore har run pe 30 sec – 2 min le sakta hai; din ke 100 runs × private repo = paisa aur intezaar.
- Release ke liye exact woh binary chahiye jo test hui thi — dobara build nahi (build once, deploy many).

## 3. What problem does it solve?

1. **Jobs ke beech files** → upload in job A, download in job B.
2. **Debugging** → logs ke alawa asli files (reports, dumps).
3. **Speed** → cache hit pe restore tez.
4. **Traceability** → `ems-api-<sha>` naam ka artifact = kaunsa commit, pakka.

## 4. Simple Hinglish explanation

**Artifacts (v4 se aage):**

- Har artifact **immutable** — same run mein same naam se dobara upload error deta hai (pehle v3 mein overwrite / mix ho jaata tha). Jaan-boojh ke replace karna ho to `overwrite: true` (naya artifact ID banta hai).
- Matrix jobs mein naam unique rakho: `test-results-${{ matrix.os }}`.
- Upload zip mein hota hai; **file permissions (executable bit) nahi bachti**. Zarurat ho to pehle `tar` banao aur `archive: false` se single file upload karo.
- `download-artifact` mein naam na do to saare artifacts aate hain; `pattern` + `merge-multiple: true` se ek folder mein.

**Cache:**

- Key exact match → **hit**, restore. Miss → `restore-keys` prefix se purana cache (partial), aur job ke end mein nayi key se save.
- Key mein lock file ka hash: `hashFiles('**/packages.lock.json')` — package badla to key badli, naya cache.
- Setup actions (`setup-dotnet`, `setup-node`) ka built-in `cache:` input yahi kaam kam YAML mein karta hai — pehle wahi use karo.
- Cache mein secrets ya build outputs mat rakho; cache "best effort" hai — miss hone pe bhi build sahi chalna chahiye.

## 5. Normal-life example

```analogy
Office courier se file doosri branch bhejna            → Artifact (job A → job B)
Report ki printed copy file cabinet mein               → Artifact retention (90 din)
Kitchen mein pehle se kata pyaaz fridge mein            → Cache (agli baar time bachega)
Pyaaz ka packet expiry date wala                        → Cache key (lock file hash)
Fridge khali mila to bazaar se le aao                   → Cache miss → normal restore
```

Farak: fridge ka saman kabhi kabhi purana ho jaata hai aur tum fir bhi kha lete ho; cache key galat bani ho (hash nahi) to purane packages se build chal sakta hai — isliye key mein hash zaroori.

## 6. Software development example

EMS `ci.yml` mein dono:

```yaml
      - uses: actions/setup-dotnet@v6
        with:
          global-json-file: global.json
          cache: true                                  # NuGet cache
          cache-dependency-path: "**/packages.lock.json"

      - name: Upload test results
        if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v7
        with:
          name: test-results
          path: TestResults/
          retention-days: 7
```

Build once, deploy many — `publish` job ka output doosri job mein:

```yaml
  package:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-dotnet@v6
        with: { global-json-file: global.json }
      - run: dotnet publish src/Ems.Api/Ems.Api.csproj -c Release -o out/api
      - uses: actions/upload-artifact@v7
        with:
          name: ems-api-${{ github.sha }}
          path: out/api/
  smoke:
    needs: package
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v8
        with:
          name: ems-api-${{ github.sha }}
          path: api
      - run: ls api && test -f api/Ems.Api.dll
```

Manual cache (jab setup action ka cache option na ho), jaise frontend:

```yaml
      - uses: actions/cache@v6
        with:
          path: ~/.npm
          key: npm-${{ runner.os }}-${{ hashFiles('web/package-lock.json') }}
          restore-keys: npm-${{ runner.os }}-
```

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Run1["Run #41 (commit a1b2)"]
      B1["build job"] -->|upload| A1[("artifact: ems-api-a1b2")]
      A1 -->|download| D1["smoke / deploy job"]
      B1 -->|save| C[("cache: nuget-<lock hash>")]
    end
    subgraph Run2["Run #42 (commit c3d4, same lock file)"]
      B2["build job"] -->|restore HIT| C
    end
    A1 -.->|"90 din baad delete"| X["expired"]
```

Artifact ek run ke andar (aur run page se insaan ko) data deta hai; cache alag runs ke beech dependencies share karta hai.

## 8. Step-by-step working process

Cache ka lifecycle:

1. Step start: key compute (`nuget-Linux-<hash>`).
2. Exact key mili? → restore, output `cache-hit=true`.
3. Nahi mili → `restore-keys` prefix se sabse naya match restore (partial).
4. Build normal chalta hai (missing packages download).
5. Job **successful** khatam hone pe (post step) agar exact key pehle nahi thi to nayi key se save.
6. 7 din koi use na kare ya repo limit cross ho → evict.

Artifact ka lifecycle: upload (zip, checksum) → run page pe list → `download-artifact` / UI / `gh run download` → retention ke baad auto delete. Storage plan ke artifact storage quota mein ginti hota hai (Free 500 MB, Pro 1 GB, Team 2 GB, Enterprise Cloud 50 GB — private repos).

## 9. Installation and configuration

- Kuch install nahi; actions use karo. Versions (Dec 2026): `upload-artifact@v7`, `download-artifact@v8`, `cache@v6` — sab Node 24 runtime, self-hosted runner v2.327.1+.
- **GitHub Enterprise Server (GHES)** pe artifact actions v4+ supported nahi (README note) — wahan purane versions; company GHES use karti ho to check karo.
- Retention org / repo level pe bhi set hota hai: Settings → Actions → General → "Artifact and log retention".
- Caches dekhna / delete: repo → Actions → Caches, ya `gh cache list` / `gh cache delete <key>`.

## 10. Practical commands and code

Cache ka asar khud naapna — is course ki apni website (`web/`) ke npm dependencies, khali cache vs bhara cache:

```terminal
$ time npm ci --cache /tmp/npm-cache --no-audit --no-fund
$ time npm ci --cache /tmp/npm-cache --prefer-offline --no-audit --no-fund
```

Artifact size ka andaza (website ka build output):

```bash
npm run build
du -sh dist
tar -czf /tmp/web-dist.tgz -C dist .
```

```bash
gh run download <run-id> -n test-results      # artifact terminal se
gh cache list --limit 5
```

## 11. Expected output

```terminal
#! recorded: npm 10.9.9 / Node 22.23.5, web/ dependencies (course workspace, Ubuntu 24.04), 11 Dec 2026
$ node --version; npm --version
v22.23.5
10.9.9
$ rm -rf node_modules /tmp/npm-cache
$ time npm ci --cache /tmp/npm-cache --no-audit --no-fund

added 346 packages in 11s
npm notice
npm notice New major version of npm available! 10.9.9 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
time: 10.923s
$ du -sh /tmp/npm-cache | cut -f1
111M
$ rm -rf node_modules
$ time npm ci --cache /tmp/npm-cache --prefer-offline --no-audit --no-fund

added 346 packages in 9s
time: 8.865s
```

Padhna: khali cache se ~10.9 s, bhare cache se ~8.9 s (is workspace ka network bahut fast hai, isliye farak chhota). `npm ci` har baar `node_modules` mita ke banata hai — isliye `node_modules` nahi, **download cache** (`~/.npm`) cache karte hain. GitHub runner pe network aur package count ke hisaab se bachat zyada / kam hogi — apne runs ka "Restore" step time compare karke dekho.

Is course ki apni website ke CI steps (repo ka `.github/workflows/academy-ci.yml` web job — check, test, build) locally, aur `dist/` artifact ka size:

```terminal
#! recorded: web/ folder, npm 10.9.9 / Node 22 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ npm run -s content:check 2>&1 | tail -1
Checked 11 modules, 39 chapters, 83 lessons — 0 errors, 5 warnings
$ npm test 2>&1 | grep -E "Test Files|Tests |^# (pass|fail)"
 Test Files  4 passed (4)
      Tests  24 passed (24)
# pass 10
# fail 0
$ npm run build 2>&1 | grep -E "built in|error" | tail -2; echo "exit: ${PIPESTATUS[0]}"
✓ built in 2.75s
exit: 0
$ du -sh dist
9.5M	dist
$ tar -czf /tmp/web-dist.tgz -C dist . && ls -lh /tmp/web-dist.tgz | awk '{print $5}'
2.7M
```

9.5 MB ka `dist/` compress hoke ~2.7 MB — `upload-artifact` bhi zip compression karta hai, isliye artifact storage mein lagbhag itna hi jaayega. (Workflow Node 24 use karta hai; ye local run Node 22 pe tha.)

GitHub pe cache step ka log (SIMULATED):

```terminal
$ # actions/setup-dotnet cache restore
Cache restored successfully
Cache restored from key: <OS + lock file hash wali key>
```

## 12. Common errors and solutions

```callout-mistake
Error: Upload step 409 Conflict — is naam ka artifact is run mein pehle se hai
Kyun: v4+ artifacts immutable; matrix jobs ya re-upload mein same naam.
Solution: Naam mein matrix value / job name jodo, ya jaan-boojh ke `overwrite: true`.
```

```callout-mistake
Galti: Download ke baad script "Permission denied" deti hai
Kyun: Zip artifact mein executable bit nahi bachta.
Solution: `chmod +x` download ke baad, ya `tar` bana ke `archive: false` se upload.
```

```callout-mistake
Galti: Cache key mein hash nahi (`key: nuget`) — package update ke baad bhi purane packages
Kyun: Exact hit hamesha purani key pe; naya save kabhi hota hi nahi.
Solution: `hashFiles('**/packages.lock.json')` key mein, OS bhi (`runner.os`).
```

```callout-mistake
Galti: `bin/` aur `obj/` ko cache karke "incremental build" banana
Kyun: Stale outputs, galat build; cache best-effort hai.
Solution: Dependencies cache karo, build outputs artifact se pass karo.
```

## 13. Industry-level usage

- **Build once, deploy many**: CI ek baar package / image banata hai; staging aur production wahi exact artifact / image digest deploy karte hain.
- Release binaries GitHub Releases ya package registry (NuGet feed, GHCR) mein — artifacts sirf short-term.
- Docker builds mein `cache-from: type=gha` (BuildKit layer cache GitHub cache mein) — agle chapter mein.
- Badi teams cache hit rate monitor karti hain; galat keys se cache thrash hota hai.

## 14. Best practices

- Test reports chhote retention (7 din), release candidates thode lambe.
- Artifact naam mein commit SHA / matrix value.
- Setup actions ka built-in `cache:` pehle; manual `actions/cache` sirf zarurat pe.
- Cache key = OS + tool + lock file hash; `restore-keys` prefix ke saath.
- Secrets, `.env`, credentials kabhi artifact / cache mein nahi — artifacts repo read access wale download kar sakte hain.
- Storage quota pe nazar (private repos).

## 15. Beginner interview questions

### Q1. Artifact aur cache mein farak?
Artifact = run ka output (reports, binaries) share / download ke liye; cache = dependencies ko future runs mein reuse karke speed.

### Q2. Ek job ki files doosri job mein kaise bhejoge?
Pehli job mein `upload-artifact`, doosri mein `needs` + `download-artifact`.

### Q3. Artifacts kitne din rehte hain?
Default 90 din (repo / org setting se kam); `retention-days` se per-artifact kam kar sakte ho.

### Q4. NuGet cache ki key kis pe based honi chahiye?
OS aur `packages.lock.json` files ke hash pe.

## 16. Advanced interview questions

### Q1. "Build once, deploy many" kyun important hai?
Har environment ke liye dobara build karne se alag dependencies / compiler output aa sakta hai; jo test hua wahi deploy hona chahiye. Artifact / image digest promote karna traceability aur reproducibility deta hai.

### Q2. Cache poisoning risk kya hai aur kaise kam karoge?
Untrusted code (jaise PR) cache mein malicious files save kare jo baad mein trusted workflow (main / release) restore kare. GitHub caches branch scope se isolate karta hai (PR ka cache main pe nahi jaata), lekin release workflows mein sensitive builds ke liye cache avoid / clean build karna safer.

### Q3. Matrix ke 3 OS ke test results ek report mein kaise jodoge?
Har matrix job `test-results-<os>` upload kare; ek `report` job `needs` matrix, `download-artifact` with `pattern: test-results-*` aur `merge-multiple: true`, phir report generate.

## 17. Hands-on assignment

- [ ] EMS `ci.yml` mein NuGet cache on karo; do runs ka "Setup .NET" + "Restore" time compare karo
- [ ] `package` + `smoke` jobs banao (publish → upload → download → `test -f Ems.Api.dll`)
- [ ] Ek executable script artifact mein bhej ke permission problem khud dekho, phir tar se fix karo
- [ ] Repo → Actions → Caches page pe apna cache dekho, `gh cache list` chalao
- [ ] Test results ka retention 7 din set karo

## 18. Revision notes

- Artifact = output; cache = dependencies
- `upload-artifact@v7`, `download-artifact@v8`, `cache@v6` (Node 24, runner 2.327.1+)
- Artifacts immutable (v4+): unique naam ya `overwrite: true`
- Zip mein permissions nahi bachti → tar + `archive: false`
- Default retention 90 din; `retention-days`
- Cache key: OS + lock file hash; `restore-keys` fallback; 7 din unused → evict
- `setup-dotnet` / `setup-node` ka `cache:` input pehle
- Build once, deploy many
