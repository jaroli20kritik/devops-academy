---
slug: writing-the-ems-helm-chart
title: EMS Helm chart likhna — templates, helpers, values.schema.json, environments aur helm test
module: kubernetes-helm
difficulty: intermediate
order: 2
estimatedMinutes: 75
prerequisites: [helm-fundamentals]
projectStep: 14
officialDocs:
  - https://helm.sh/docs/chart_template_guide/
  - https://helm.sh/docs/chart_best_practices/
  - https://helm.sh/docs/topics/charts/#schema-files
  - https://helm.sh/docs/topics/chart_tests/
  - https://helm.sh/docs/howto/charts_tips_and_tricks/
lastVerified: 2026-12-12
---

## 1. What is it?

**EMS project step 14:** step 13 ke plain manifests ko ek reusable **Helm chart** mein badalna — `samples/ems-kubernetes/helm/ems/`:

```text
helm/ems/
├── Chart.yaml              # name, version 0.3.0, appVersion 1.4.0, kubeVersion
├── values.yaml             # defaults (production-safe)
├── values.schema.json      # values ka contract (JSON Schema draft-07)
├── values-stg.yaml         # staging differences
├── values-prod.yaml        # production differences
├── .helmignore
└── templates/
    ├── _helpers.tpl        # naming, labels, image reference
    ├── configmap.yaml  serviceaccount.yaml  deployment.yaml  service.yaml
    ├── hpa.yaml  pdb.yaml  gateway.yaml  networkpolicy.yaml
    ├── NOTES.txt           # install ke baad user ko message
    └── tests/test-health.yaml   # `helm test` hook pod
```

Chart ka design principle: **values.yaml production-safe defaults** rakhta hai; environment files sirf farak override karti hain; secrets chart kabhi nahi banata (`existingSecret` refer karta hai).

## 2. Why do we need it?

- Step 13 ke manifests mein namespace, replicas, hostname hardcoded the — stg aur prod ke liye copy-paste karna padta.
- Image tag/digest har deploy pe CI se aana chahiye — `--set image.digest=...` se, YAML edit ke bina.
- Galat value (jaise `replicaCount: 0` ya `aspnetcoreEnvironment: Prod` typo) production tak na pahunche — schema se pehle hi reject.
- Deploy ke baad automatic smoke test — `helm test`.

## 3. What problem does it solve?

1. **DRY** — ek template set, teen environments.
2. **Consistent naming/labels** — helpers se, har object pe same `app.kubernetes.io/*` labels.
3. **Safe inputs** — `values.schema.json` typos/invalid ranges block karta hai.
4. **Config-driven rollouts** — `checksum/config` annotation.
5. **Optional features** — Gateway, HPA, PDB, NetworkPolicy flags se on/off.
6. **Post-deploy verification** — test hook.

## 4. Simple Hinglish explanation

**Go template basics jo chart mein use hue:**

- `{{ .Values.replicaCount }}` — values se; `{{ .Release.Name }}`, `{{ .Release.Namespace }}`, `{{ .Chart.AppVersion }}` — built-in objects.
- `{{- ... -}}` — dash whitespace trim karta hai (YAML indentation bachane ke liye bahut important).
- `{{ include "ems.labels" . | nindent 4 }}` — helper template call karke result ko newline + 4 spaces indent. `template` ke bajaye `include` use karo kyunki uska output pipe ho sakta hai.
- `{{- if .Values.autoscaling.enabled }} ... {{- end }}` — conditional objects.
- `{{- with .Values.serviceAccount.workloadIdentityClientId }} ... {{ . }} {{- end }}` — value ho tabhi block, aur andar `.` wahi value.
- `{{ toYaml .Values.resources | nindent 12 }}` — poora map YAML mein.
- `| quote` — strings ko quote (YAML mein `"true"`/`"1.4.0"` type confusion se bachne ke liye).
- `default`, `printf`, `trunc 63`, `trimSuffix "-"`, `sha256sum` — Sprig functions.

**Helpers (`_helpers.tpl`):** `_` se shuru hone wali files render nahi hoti — sirf `define` blocks. EMS helpers:

- `ems.fullname` — `<release>-ems`, 63 chars tak (Kubernetes DNS label limit).
- `ems.selectorLabels` — sirf `name` + `instance` (stable — selector immutable hai!).
- `ems.labels` — selector labels + chart version + appVersion + managed-by + part-of.
- `ems.image` — digest diya ho to `repo@sha256:...`, warna `repo:tag` (tag khaali → appVersion).

**HPA aur replicas:** jab `autoscaling.enabled` true hai, Deployment mein `replicas` field **render hi nahi hota** — warna har `helm upgrade` HPA ke scale kiye replicas ko wapas values ki number pe reset kar deta.

**values.schema.json:** Helm install/upgrade/lint/template pe merged values ko is schema se validate karta hai. EMS schema enforce karta hai: `replicaCount ≥ 1`, digest ya to khaali ya `sha256:` + 64 hex, `aspnetcoreEnvironment` sirf Development/Staging/Production, CPU target 1–100, `existingSecret` required.

Kyunki is workspace mein Helm binary nahi chal saka, hamne same schema check ek chhote Python script (`scripts/check_values.py`) se kiya jo Helm ki tarah values.yaml + overlay deep-merge karke `jsonschema` (draft-07) se validate karta hai — section 11 mein real output. Ye Helm ka replacement nahi, sirf early feedback hai; asli `helm lint` CI mein chalega.

**helm test:** `templates/tests/` mein pod jiski annotation `"helm.sh/hook": test` hai — normal install mein nahi banta, sirf `helm test ems` pe. EMS test pod curl image se `http://<fullname>:80/health/ready` hit karta hai; exit 0 = pass. NetworkPolicy default-deny hai, isliye policy test pod (label `ems.academy/helm-test: "true"`) ko explicitly allow karti hai — warna test hamesha fail hota.

## 5. Normal-life example

```analogy
Wedding card ka ek design template                  → templates/deployment.yaml
Har family ka naam, date, venue                      → values-stg.yaml / values-prod.yaml
Printer ka rule: "naam 30 akshar se zyada nahi"      → values.schema.json
Logo aur border jo har card pe same                  → _helpers.tpl (labels, naming)
Printing ke baad ek card khol ke check karna         → helm test
```

Farak: galat card print ho jaaye to bas kaagaz waste; galat chart values production pods ko down kar sakti hain — isliye schema aur test dono.

## 6. Software development example

Helpers (`templates/_helpers.tpl`, short):

```yaml
{{- define "ems.selectorLabels" -}}
app.kubernetes.io/name: {{ include "ems.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "ems.image" -}}
{{- if .Values.image.digest -}}
{{- printf "%s@%s" .Values.image.repository .Values.image.digest -}}
{{- else -}}
{{- printf "%s:%s" .Values.image.repository (default .Chart.AppVersion .Values.image.tag) -}}
{{- end -}}
{{- end -}}
```

Deployment template ka important hissa:

```yaml
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  selector:
    matchLabels:
      {{- include "ems.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      annotations:
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
    spec:
      containers:
        - name: api
          image: {{ include "ems.image" . | quote }}
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

CI deploy step (GitHub Actions, OIDC ke baad AKS credentials):

```bash
helm upgrade --install ems samples/ems-kubernetes/helm/ems \
  -n ems-stg --create-namespace \
  -f samples/ems-kubernetes/helm/ems/values-stg.yaml \
  --set image.digest="${{ steps.build.outputs.digest }}" \
  --wait --timeout 5m
helm test ems -n ems-stg --logs
```

## 7. Architecture diagram

Diagram dikhata hai chart ke files kaise jud ke har environment ke liye alag rendered manifests banate hain.

```mermaid
flowchart TB
    V["values.yaml (prod-safe defaults)"] --> MG{"merge"}
    STG["values-stg.yaml"] --> MG
    PRD["values-prod.yaml"] -.-> MG2{"merge"}
    V --> MG2
    CI["CI: --set image.digest"] --> MG
    CI --> MG2
    MG --> SCH["values.schema.json"]
    MG2 --> SCH
    SCH --> T["templates/* + _helpers.tpl"]
    T --> RS["ems-stg: 2..3 pods, Gateway ems-stg.example.com"]
    T --> RP["ems-prod: 3..10 pods, PDB 2, Gateway ems.example.com"]
    RS --> TEST["helm test → curl /health/ready"]
```

## 8. Step-by-step working process

```visual-steps
1. `helm create ems` se skeleton, phir step 13 manifests ko templates mein convert
2. Har hardcoded value ko values.yaml mein nikaalo (name, image, resources, flags)
3. Helpers: fullname, selectorLabels (stable), labels, image
4. values.schema.json likho; `scripts/check_values.py` se stg/prod/bad overlays check
5. `helm lint --strict` teen environments ke liye; `helm template | kubernetes-validate | semantic_check`
6. Local kind pe `helm upgrade --install` + `helm test`
7. Chart version bump (0.3.0 → 0.3.1) jab templates badlein; appVersion jab app badle
8. `helm package` + `helm push oci://<acr>.azurecr.io/helm` (release pipeline)
```

## 9. Installation and configuration

- Helm 4 (pichla lesson). Editor: VS Code Kubernetes extension Helm templates samajhta hai; "YAML" extension schema validation deta hai.
- Python early check ke liye: `pip install jsonschema pyyaml` (CI mein pehle se).
- `helm plugin install https://github.com/databus23/helm-diff` — `helm diff upgrade` (plugin; Helm 4 plugin system ke saath compatibility plugin ke release notes mein check karo).
- `.helmignore` — `values-*.yaml` aur docs package se bahar (environment files repo mein rehti hain, chart package mein nahi).

## 10. Practical commands and code

Pehle teen commands real hain (Python schema check, bina Helm). Baaki Helm commands tumhare machine/CI pe chalenge.

```bash
python3 scripts/check_values.py helm/ems helm/ems/values-stg.yaml
python3 scripts/check_values.py helm/ems helm/ems/values-prod.yaml
python3 scripts/check_values.py helm/ems bad-examples/values-bad.yaml; echo "exit=$?"
helm lint helm/ems --strict -f helm/ems/values-prod.yaml
helm template ems helm/ems -n ems-stg -f helm/ems/values-stg.yaml > /tmp/stg.yaml && kubernetes-validate -k 1.36.0 /tmp/stg.yaml
helm upgrade --install ems helm/ems -n ems-stg --create-namespace -f helm/ems/values-stg.yaml --wait
helm test ems -n ems-stg --logs
```

## 11. Expected output

Schema checks — **real run**:

```terminal
#! recorded: python3 scripts/check_values.py with jsonschema (samples/ems-kubernetes, academy workspace), 12 Dec 2026
$ python3 scripts/check_values.py helm/ems helm/ems/values-stg.yaml
OK: values.yaml + values-stg.yaml schema ke hisaab se valid
$ python3 scripts/check_values.py helm/ems helm/ems/values-prod.yaml
OK: values.yaml + values-prod.yaml schema ke hisaab se valid
$ python3 scripts/check_values.py helm/ems bad-examples/values-bad.yaml; echo "exit=$?"
ERROR autoscaling.targetCPUUtilizationPercentage: 150 is greater than the maximum of 100
ERROR config.aspnetcoreEnvironment: 'Prod' is not one of ['Development', 'Staging', 'Production']
ERROR image.digest: 'latest' does not match '^$|^sha256:[a-f0-9]{64}$'
ERROR replicaCount: 0 is less than the minimum of 1
exit=1
```

Ek bad overlay mein chaar galtiyan — chaaron pakdi gayin. Helm khud bhi install/upgrade pe yahi schema laagu karta hai.

Helm commands — **simulated** (Helm yahan nahi chala; ye tumhara pehla real verification hoga):

```terminal
$ helm upgrade --install ems helm/ems -n ems-stg --create-namespace -f helm/ems/values-stg.yaml --wait
Release "ems" does not exist. Installing it now.
NAME: ems
NAMESPACE: ems-stg
STATUS: deployed
REVISION: 1
NOTES:
EMS 1.4.0 release "ems" namespace "ems-stg" mein install hua.

Status dekho:
  kubectl rollout status deployment/ems-ems -n ems-stg

Gateway address:
  kubectl get gateway ems-ems -n ems-stg
  Host: ems-stg.example.com
$ helm test ems -n ems-stg --logs
NAME: ems
STATUS: deployed
TEST SUITE:     ems-ems-test-health
Last Started:   Sat Dec 12 11:20:41 2026
Last Completed: Sat Dec 12 11:20:46 2026
Phase:          Succeeded
```

Dhyan do: fullname `ems-ems` bana (release `ems` + chart `ems`). Common helm pattern hai ki jab release naam mein chart naam already ho to sirf release naam use ho — chaho to `fullnameOverride: ems-api` set karo.

## 12. Common errors and solutions

```callout-mistake
Error: "Error: INSTALLATION FAILED: values don't meet the specifications of the schema(s) in the following chart(s): ems: - replicaCount: Must be greater than or equal to 1"
Kyun: values.schema.json ne galat value pakdi — yahi uska kaam hai.
Solution: Values file theek karo; schema ko dheela mat karo jab tak requirement sach mein na badle.
```

```callout-mistake
Error: "error converting YAML to JSON: yaml: line 23: did not find expected key"
Kyun: Template whitespace/indent galat — `nindent` value galat ya `{{-` trim ne line jod di.
Solution: `helm template --debug` se rendered output dekho; helpers ke saath `nindent` consistent rakho.
```

```callout-mistake
Galti: HPA enabled hai phir bhi Deployment template mein hamesha `replicas:` render
Kyun: Har helm upgrade replicas ko reset karta hai — HPA ka scale-up undo, traffic spike mein capacity girti hai.
Solution: `{{- if not .Values.autoscaling.enabled }} replicas: ... {{- end }}` (EMS chart pattern).
```

```callout-mistake
Galti: `helm test` hamesha fail — "connection timed out"
Kyun: Default-deny NetworkPolicy test pod ko block karti hai.
Solution: Test pod pe label aur NetworkPolicy mein us label ke liye allow rule (EMS chart mein `ems.academy/helm-test`).
```

## 13. Industry-level usage

- Company "golden chart" / library chart: probes, securityContext, labels standard — har team sirf values deti hai.
- Charts CI mein `chart-testing` (`ct lint`, `ct install` kind pe) se test hote hain.
- `values.schema.json` mature charts (Bitnami, prometheus-community) mein common.
- Chart releases OCI mein, semver + changelog; consumers Renovate se upgrade PR paate hain.
- Image digest CI se inject, GitOps repo mein values update commit (Argo CD Image Updater jaisa pattern).

## 14. Best practices

- Selector labels minimal aur stable; version/chart labels sirf metadata mein.
- values.yaml production-safe defaults; env files sirf differences.
- Secrets kabhi values mein nahi — `existingSecret`/CSI.
- Schema likho, aur CI mein lint + template + validators.
- HPA on ho to replicas mat render karo; config ke liye checksum annotation.
- Chart version har template change pe bump; NOTES.txt helpful rakho.

## 15. Beginner interview questions

### Q1. `_helpers.tpl` kya hota hai?
Named templates (`define`) ki file jo render nahi hoti; naming, labels jaise reusable snippets ke liye.

### Q2. `include` aur `nindent` saath kyun use karte hain?
`include` helper ka output string deta hai jise pipe karke `nindent` sahi indentation ke saath YAML mein daal deta hai.

### Q3. values.schema.json ka fayda?
Merged values ko install/upgrade/lint/template se pehle validate karke galat inputs reject karta hai.

### Q4. `helm test` kya karta hai?
`helm.sh/hook: test` annotation wale resources (usually pod) chalata hai; pod success = test pass.

## 16. Advanced interview questions

### Q1. HPA wale chart mein replicas field kyun conditionally render karte hain?
Warna har upgrade Deployment spec.replicas ko values ki value pe set karke HPA ke decision ko override kar dega (server-side apply mein field ownership conflict bhi ho sakta hai).

### Q2. Chart mein Secret kyun nahi banana chahiye?
Values (secret samet) release record Secret mein store hote hain, Git/CI logs mein leak risk, rotation ke liye redeploy; behtar Key Vault CSI/External Secrets ya pre-created Secret refer karna.

### Q3. Do releases same namespace mein — naming collisions kaise rokte ho?
Fullname mein `.Release.Name` include karo, selectorLabels mein `app.kubernetes.io/instance: {{ .Release.Name }}` — taaki do releases ke Services ek doosre ke pods select na karein.

## 17. Hands-on assignment

- [ ] `check_values.py` teeno overlays pe chalao aur output section 11 se match karo.
- [ ] Apne machine pe `helm lint helm/ems --strict` aur `helm template` chalao — jo bhi warning/error aaye, fix karo (ye chart ka pehla real Helm run hoga).
- [ ] `fullnameOverride: ems-api` add karke render compare karo.
- [ ] kind pe install + `helm test`; phir NetworkPolicy ka test-allow rule hata ke test fail hote dekho.

## 18. Revision notes

- EMS step 14: chart = Chart.yaml + values (+stg/prod) + schema + templates + helpers + tests.
- Helpers: fullname (63 chars), selectorLabels (stable), labels, image (digest > tag > appVersion).
- `include ... | nindent`, `toYaml`, `quote`, `with`, `if`; whitespace `{{-`.
- HPA on → replicas render nahi; checksum/config → auto rollout.
- Schema checks real (Python jsonschema): stg/prod OK, bad overlay 4 errors.
- Helm commands is workspace mein nahi chale — pehla real `helm lint` tumhara.
