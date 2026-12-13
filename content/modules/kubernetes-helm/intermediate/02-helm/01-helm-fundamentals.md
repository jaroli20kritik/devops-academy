---
slug: helm-fundamentals
title: Helm 4 fundamentals — charts, releases, repositories/OCI, upgrade aur rollback
module: kubernetes-helm
difficulty: intermediate
order: 1
estimatedMinutes: 55
prerequisites: [ems-on-kubernetes-manifests]
projectStep: null
officialDocs:
  - https://helm.sh/docs/
  - https://helm.sh/docs/overview/
  - https://helm.sh/blog/helm-4-released
  - https://helm.sh/docs/intro/install/
  - https://helm.sh/docs/topics/registries/
lastVerified: 2026-12-12
---

## 1. What is it?

**Helm** Kubernetes ka **package manager** hai — jaise .NET ke liye NuGet ya Ubuntu ke liye apt. Teen core concepts:

- **Chart** — ek package: templates (Kubernetes YAML with placeholders) + `values.yaml` (defaults) + `Chart.yaml` (metadata, version).
- **Release** — chart ka ek installed instance cluster mein, ek naam ke saath (jaise `ems` namespace `ems-stg` mein). Ek chart se kai releases (stg, prod, ya same cluster mein do customers).
- **Repository / Registry** — charts kahan se aate hain: classic HTTP chart repo (`index.yaml`) ya **OCI registry** (ACR, GHCR, Docker Hub) — `oci://` URLs.

Helm har release ka **history** cluster mein (default Secrets mein) rakhta hai — isliye `helm rollback ems 3` jaise kaam possible hain.

**Versions (Dec 2026):** Helm **4** current major hai — v4.0.0 Nov 2025 mein KubeCon pe release hua, chhe saal baad pehla naya major. Latest patch line **v4.3.x** (GitHub pe v4.3.3 tag). Helm 3 ke liye helm.sh blog ke mutabik security fixes 11 Nov 2026 tak the aur Helm 3 ka koi naya minor nahi aayega — naya kaam Helm 4 pe karo. Charts ke liye achhi khabar: `apiVersion: v2` charts Helm 4 mein bhi chalte hain (chart compatibility maintained; CLI flags/output aur SDK mein breaking changes hain).

## 2. Why do we need it?

- EMS ke liye 9 YAML files — stg aur prod mein sirf 10–15 values alag (replicas, hostname, resources). Do copies maintain karna = drift aur galtiyan.
- Third-party software (Prometheus, Grafana, cert-manager, Argo CD) khud ke YAML se install karna mushkil — unke official Helm charts hain.
- "Kaunsa version chal raha hai aur pichla kya tha?" — plain `kubectl apply` mein release history nahi.
- Upgrade fail hua to sab objects ek saath purane state pe laana — Helm rollback.

## 3. What problem does it solve?

1. **Parameterization** — ek template, environment-specific values files.
2. **Packaging & distribution** — `helm package` + `helm push` OCI registry pe, versioned.
3. **Release lifecycle** — install, upgrade, rollback, uninstall ek unit ki tarah.
4. **Dependency management** — chart doosre charts pe depend kar sakta hai (`dependencies` in Chart.yaml).
5. **Hooks & tests** — pre-upgrade migrations, `helm test` smoke checks.

## 4. Simple Hinglish explanation

**Helm kaise kaam karta hai:** `helm upgrade --install ems ./helm/ems -f values-stg.yaml`:

1. Chart load + values merge (chart `values.yaml` ← `-f` files ← `--set` flags; baad wala jeet-ta hai).
2. `values.schema.json` ho to merged values validate.
3. Templates Go template engine (+ Sprig functions) se render → plain Kubernetes YAML.
4. Objects cluster pe apply. **Helm 4 naye installs ke liye default server-side apply** use karta hai; upgrades/rollbacks release ka pichla apply method follow karte hain (helm.sh Helm 4 overview).
5. Release record (manifest + values + status) namespace mein Secret ke roop mein save → `helm history`.

**Important commands:**

- `helm lint` — chart structure aur templates check (`--strict` warnings ko bhi fail).
- `helm template` — sirf render karke YAML print (cluster nahi chahiye) — CI mein validators ko pipe karo.
- `helm install / upgrade --install` — deploy; `--atomic`/`--rollback-on-failure` jaisa behaviour, `--wait` (resources ready hone tak), `--timeout`.
- `helm diff` (plugin) — upgrade se pehle kya badlega.
- `helm history`, `helm rollback`, `helm uninstall`, `helm get values/manifest`.

**Chart version vs appVersion:** `version` = chart package ka SemVer (templates badle to bump); `appVersion` = andar ki app (EMS image) ka version. Dono alag cheezein track karte hain.

**OCI registries:** `helm push ems-0.3.0.tgz oci://emsacr.azurecr.io/helm` aur `helm install ems oci://emsacr.azurecr.io/helm/ems --version 0.3.0`. ACR natively OCI artifacts store karta hai — images aur charts ek jagah, same RBAC.

## 5. Normal-life example

```analogy
NuGet package (DLL + .nuspec)                  → Helm chart (templates + Chart.yaml)
Project mein PackageReference ka version        → release ka chart version
appsettings.Staging.json                         → values-stg.yaml
NuGet.org / Azure Artifacts feed                 → chart repo / OCI registry (ACR)
"Pichli build pe wapas jao"                      → helm rollback
Installer ka "uninstall" (sab files hatao)       → helm uninstall
```

Farak: NuGet compile time pe kaam karta hai; Helm runtime pe live cluster ko badalta hai — isliye `--wait`, rollback aur diff zyada important hain.

## 6. Software development example

EMS chart ka `Chart.yaml` (`samples/ems-kubernetes/helm/ems/Chart.yaml`):

```yaml
apiVersion: v2
name: ems
description: Employee Management System (ASP.NET Core API)
type: application
version: 0.3.0          # chart version
appVersion: "1.4.0"     # EMS image version
kubeVersion: ">=1.33.0-0"
```

Environment overlay (`values-stg.yaml`) — sirf differences:

```yaml
config:
  aspnetcoreEnvironment: Staging
autoscaling:
  maxReplicas: 3
gateway:
  enabled: true
  hostname: ems-stg.example.com
```

Third-party chart install ka typical pattern (Prometheus module mein use karenge):

```bash
helm install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack \
  --namespace monitoring --create-namespace --version <pinned-version>
```

(Version hamesha pin karo; latest chart version Artifact Hub ya project ke releases se dekho.)

## 7. Architecture diagram

Diagram Helm ke render-aur-apply flow aur release history ko dikhata hai — values kahan se aate hain aur cluster mein kya store hota hai.

```mermaid
flowchart LR
    C["Chart: templates/ + values.yaml + values.schema.json"] --> M{"Merge values"}
    F["-f values-stg.yaml"] --> M
    S["--set image.digest=sha256:..."] --> M
    M --> V["Schema validation"] --> R["Render (Go templates + Sprig)"]
    R --> Y["Plain Kubernetes YAML"]
    Y -->|"server-side apply (Helm 4 default for new installs)"| K["Cluster: Deployment, Service, HPA..."]
    Y --> H[("Release record v1, v2, v3 (Secrets in namespace)")]
    H -->|"helm rollback ems 2"| K
    OCI["OCI registry (ACR / GHCR)"] -->|"helm pull / install oci://"| C
```

## 8. Step-by-step working process

```visual-steps
1. Helm 4 install karo (official install docs: winget/brew/script/binary)
2. `helm create` se skeleton ya apna chart likho (agla lesson)
3. `helm lint --strict` + `helm template | validators` CI mein
4. `helm upgrade --install ems ./helm/ems -n ems-stg -f values-stg.yaml --set image.digest=... --wait --timeout 5m`
5. `helm test ems -n ems-stg` — smoke test pod
6. `helm history ems` — revision dekho; problem → `helm rollback ems <rev> --wait`
7. Release ke liye chart package + OCI push; prod same chart version + values-prod.yaml
```

## 9. Installation and configuration

Official: helm.sh/docs/intro/install. Options (version pin karna best):

- Windows: `winget install Helm.Helm` (ya Chocolatey/Scoop).
- macOS: `brew install helm`.
- Linux/WSL: GitHub release binary (`helm-v4.3.3-linux-amd64.tar.gz`) checksum verify ke saath, ya distro packages (Fedora mein helm 4.x package hai), ya installer script (pehle padh lo phir chalao).
- GitHub Actions: `azure/setup-helm@v5` with `version: v4.3.3` (EMS workflow mein yahi).

**Is academy workspace ka sach:** yahan Helm binary download/build ke hosts (get.helm.sh, Go module proxy) network policy se blocked the, isliye **is module mein koi bhi `helm` command actually nahi chali** — saare helm outputs **simulated** hain. Chart ka `values.schema.json` hamne Python `jsonschema` se validate kiya (next lesson, recorded). Pehli baar `helm lint` tumhare machine/CI pe chalega — koi error aaye to batana.

Helm cost: free, open source (Apache 2.0, CNCF graduated project).

## 10. Practical commands and code

Release lifecycle ke commands — install se rollback tak. `helm template` cluster ke bina bhi chalta hai, isliye CI mein validators ke saath pipe karte hain.

```bash
helm version
helm lint helm/ems --strict -f helm/ems/values-stg.yaml
helm template ems helm/ems -n ems-stg -f helm/ems/values-stg.yaml > /tmp/stg.yaml
helm upgrade --install ems helm/ems -n ems-stg --create-namespace -f helm/ems/values-stg.yaml --wait --timeout 5m
helm list -n ems-stg
helm history ems -n ems-stg
helm rollback ems 1 -n ems-stg --wait
```

## 11. Expected output

Helm is workspace mein install nahi ho saka — neeche ka poora output **simulated** hai (Helm 4 ke format jaisa; tumhare run mein exact text/columns thode alag ho sakte hain):

```terminal
$ helm version
version.BuildInfo{Version:"v4.3.3", GitCommit:"…", GitTreeState:"clean", GoVersion:"go1.25.x"}
$ helm lint helm/ems --strict -f helm/ems/values-stg.yaml
==> Linting helm/ems

1 chart(s) linted, 0 chart(s) failed
$ helm upgrade --install ems helm/ems -n ems-stg --create-namespace -f helm/ems/values-stg.yaml --wait --timeout 5m
Release "ems" does not exist. Installing it now.
NAME: ems
NAMESPACE: ems-stg
STATUS: deployed
REVISION: 1
$ helm history ems -n ems-stg
REVISION  STATUS      CHART      APP VERSION  DESCRIPTION
1         superseded  ems-0.3.0  1.4.0        Install complete
2         failed      ems-0.3.0  1.5.0        Upgrade "ems" failed: context deadline exceeded
3         deployed    ems-0.3.0  1.4.0        Rollback to 1
```

History padhna seekho: revision 2 (`1.5.0`) `--wait` timeout pe fail hua (pods Ready nahi hue), revision 3 rollback hai jo revision 1 ki state wapas laaya. Rollback naya revision banata hai — history kabhi rewrite nahi hoti.

## 12. Common errors and solutions

```callout-mistake
Error: "Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress"
Kyun: Pichla helm command beech mein kill hua (CI cancel) aur release `pending-upgrade` mein atak gaya.
Solution: `helm history` dekho, `helm rollback ems <last-good-rev>` se clean state; CI mein concurrency group lagao taaki do deploys ek saath na chalein.
```

```callout-mistake
Error: "rendered manifests contain a resource that already exists. Unable to continue with install: Service "ems-api" ... exists and cannot be imported into the current release"
Kyun: Wahi objects pehle `kubectl apply -k` se bane the; Helm unka owner nahi.
Solution: Purane objects delete karke Helm se install, ya Helm ownership labels/annotations (`app.kubernetes.io/managed-by: Helm`, `meta.helm.sh/release-name`) add karke adopt — dhyan se, downtime plan ke saath.
```

```callout-mistake
Galti: `helm install ... --version` pin nahi kiya third-party chart ke liye
Kyun: Kal naya chart version aaya jisme breaking values change — CI ne chupchaap upgrade kar diya.
Solution: Har chart version pin, upgrade PR ke through (Renovate/Dependabot), release notes padh ke.
```

## 13. Industry-level usage

- Almost har third-party Kubernetes software Helm chart ke roop mein ship hota hai (Artifact Hub pe hazaron charts).
- Apni services ke liye company-internal "library chart" (common templates) + har service ka chhota chart.
- GitOps: Argo CD / Flux Helm charts ko render/apply karte hain — Git mein values files, cluster auto-sync.
- Charts OCI registries mein (ACR/GHCR), cosign se signed; Helm 4 chart signing/verification improve karta hai.
- Helm 3 → 4 migration: CLI scripts aur SDK integrations check karo (flags/output changes), charts mostly as-is.

## 14. Best practices

- Chart aur dependencies ke versions pin; Renovate/Dependabot se updates.
- CI: `helm lint --strict` + `helm template | kubernetes-validate/kubeconform` + policy scan.
- Deploy: `upgrade --install --wait --timeout` aur fail pe rollback; CI concurrency group.
- Secrets values files mein mat rakho — existing Secret ya Key Vault CSI refer karo.
- `values.schema.json` likho — galat values install se pehle hi reject.
- Helm 4 use karo; Helm 3 support khatam.

## 15. Beginner interview questions

### Q1. Helm chart aur release mein farak?
Chart = package/template; release = chart ka cluster mein installed named instance.

### Q2. `helm template` kab use karte ho?
Cluster ke bina rendered YAML dekhne/validate karne ke liye (CI, debugging).

### Q3. Chart `version` aur `appVersion` mein farak?
version chart package ka SemVer; appVersion andar ki application ka version.

### Q4. Helm rollback kaise kaam karta hai?
Release history se purane revision ka manifest dobara apply karta hai aur naya revision record banata hai.

## 16. Advanced interview questions

### Q1. Helm 4 mein server-side apply default ka kya matlab hai?
Naye installs objects ko server-side apply se create karte hain — API server field ownership track karta hai, doosre controllers/tools ke saath conflicts detect hote hain; existing releases apne pichle apply method pe latch rehte hain.

### Q2. Values precedence order?
Chart ka values.yaml < parent chart values (subcharts ke liye) < `-f` files (left to right) < `--set`/`--set-string`/`--set-file` (left to right).

### Q3. Release state kahan store hoti hai aur iska security implication?
Default release namespace mein Secrets (type `helm.sh/release.v1`) — rendered manifests aur values gzip+base64. Values mein secrets daale to wo release Secret mein bhi aa jaate hain; isliye secrets values mein mat do.

## 17. Hands-on assignment

- [ ] Apne machine pe Helm 4 install karo aur `helm version` ka output note karo.
- [ ] `helm create demo` chala ke generated files padho — templates aur values ka rishta samjho.
- [ ] Local kind cluster pe demo chart install, upgrade (replicaCount badal ke), history aur rollback karo.
- [ ] Ek third-party chart (jaise metrics-server ka official chart) pinned version ke saath install karo.

## 18. Revision notes

- Helm = Kubernetes package manager: chart, release, repo/OCI registry.
- Helm 4 current (v4.3.x); Helm 3 security support 11 Nov 2026 tak tha; v2 charts compatible.
- Flow: values merge → schema → render → apply (SSA for new installs) → release record.
- lint, template, upgrade --install --wait, history, rollback, uninstall.
- version (chart) vs appVersion (app); versions pin karo.
- Is workspace mein Helm nahi chala — helm outputs simulated.
