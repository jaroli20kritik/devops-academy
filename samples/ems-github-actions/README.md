# EMS — GitHub Actions samples (module: GitHub Actions CI/CD)

Ye files EMS (Employee Management System) repo ke liye hain. Apni EMS repo ke root mein `.github/` copy karo
aur paths (`Ems.slnx`, `src/Ems.Api`, `tests/...`) apne structure se milao.

| File | Lesson / EMS step |
| --- | --- |
| `.github/workflows/ci.yml` | build-and-test-dotnet (step 8) |
| `.github/workflows/docker-publish.yml` | docker-build-and-push (step 9) |
| `.github/workflows/deploy.yml` | cd-to-azure-with-oidc (step 11) |
| `.github/workflows/pr-checks.yml` + `reusable-dotnet-ci.yml` + `.github/actions/setup-ems/` | required checks, reusable workflows |
| `.github/workflows/compat-matrix.yml` | triggers / matrix / concurrency |
| `.github/workflows/release.yml` + `.github/release.yml` | release workflows |
| `.github/workflows/smoke.yml` | first-workflow |
| `hardened/` | actions-security-hardening (SHA pins, persist-credentials false, Dependabot cooldown) |
| `bad-examples/` | Jaan-boojh ke galat files — actionlint / zizmor practice. Kabhi use mat karna. |
| `scripts/` | Lessons ke recorded demos ke scripts (gate, PR title, semver bump, smoke test, cost model) |

## Kya test hua, kya nahi (11 Dec 2026)

- **Tested:** saari `.github/` workflows `actionlint 1.7.12` (shellcheck ke saath) se git repo copy mein lint — 0 errors.
  `zizmor 1.33.1` (offline): `hardened/` pe 0 findings. `scripts/` ke saare scripts bash / Python pe chalaye gaye.
- **NAHI chalaya:** koi bhi workflow asli GitHub runner pe, Docker build / push, Azure deploy, `dotnet` commands
  (course workspace mein .NET SDK aur Docker daemon nahi the). Apni repo pe pehla run dhyan se dekhna.

Lint khud karna ho to (repo git project hona chahiye, warna actionlint local reusable workflows check nahi karta):

    pip install actionlint-py zizmor
    actionlint
    zizmor --offline .github hardened
