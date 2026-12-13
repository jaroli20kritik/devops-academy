---
slug: kube-prometheus-stack-on-aks
title: AKS monitoring — kube-prometheus-stack, ServiceMonitor, PrometheusRule aur Azure managed Prometheus
module: prometheus-grafana
difficulty: advanced
order: 1
estimatedMinutes: 70
prerequisites: [ems-monitoring-stack, aks-cluster-and-workload-identity]
projectStep: null
officialDocs:
  - https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack
  - https://prometheus-operator.dev/docs/developer/getting-started/
  - https://learn.microsoft.com/en-us/azure/azure-monitor/containers/kubernetes-monitoring-enable
  - https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/prometheus-metrics-overview
  - https://github.com/kubernetes/kube-state-metrics
lastVerified: 2026-12-12
---

## 1. What is it?

Kubernetes pe Prometheus chalane ke do mainstream raste:

**A) Self-managed: kube-prometheus-stack** (Helm chart, prometheus-community) — ek install mein:

- **Prometheus Operator** — CRDs ke through Prometheus/Alertmanager manage karta hai.
- **Prometheus** + **Alertmanager** (StatefulSets).
- **Grafana** (pre-built Kubernetes dashboards ke saath).
- **kube-state-metrics** — Kubernetes objects ki state as metrics (`kube_deployment_status_replicas_available`, `kube_pod_container_status_restarts_total`).
- **node-exporter** (DaemonSet) — har node ka CPU/memory/disk/network.
- Default **recording + alerting rules** (KubePodCrashLooping, KubeNodeNotReady, etc.).

Operator ke CRDs: **ServiceMonitor** (Service ke endpoints scrape karo), **PodMonitor** (pods directly), **PrometheusRule** (rules), **AlertmanagerConfig**, **Probe** (blackbox). Ab scrape config YAML file edit nahi karte — app team apne namespace mein ServiceMonitor banati hai, Operator Prometheus config generate kar deta hai.

Chart OCI pe: `oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack` — GitHub pe latest tag `kube-prometheus-stack-96.2.1` (Dec 2026). Chart major versions jaldi badalte hain — version pin aur upgrade notes zaroori.

**B) Azure-managed:** **Azure Monitor managed service for Prometheus** — AKS pe metrics add-on (Azure Monitor agent) scrape karta hai aur **Azure Monitor workspace** mein store karta hai (Prometheus-compatible query API, 18 mahine retention ka managed store), visualization **Azure Managed Grafana** se. Enable: `az aks update --enable-azure-monitor-metrics -g <rg> -n <cluster> [--azure-monitor-workspace-resource-id ...] [--grafana-resource-id ...]`. Cost ingestion aur query samples ke hisaab se (Azure pricing page dekho); ops zero.

## 2. Why do we need it?

- Cluster mein 100s pods, dynamic IPs — static targets kaam nahi karte.
- "Kaunsa pod CrashLoopBackOff mein hai, kaunsa node memory pressure mein" — Kubernetes-level metrics chahiye (kube-state-metrics, kubelet/cAdvisor).
- App teams ko apni scraping/rules khud manage karni hain bina platform team ka central config chhue.
- Kubernetes dashboards aur alerts zero se likhna mehenga — chart mein mature defaults.

## 3. What problem does it solve?

1. **Dynamic discovery** — Kubernetes SD + ServiceMonitor label selectors.
2. **Cluster health** — nodes, pods, deployments, PVCs, control plane (jahan accessible).
3. **Self-service** — namespaced CRDs (GitOps-friendly).
4. **Batteries included** — dashboards + 100+ default rules.
5. **Managed option** — Azure managed Prometheus se storage/HA/scaling Azure ka.

## 4. Simple Hinglish explanation

**ServiceMonitor kaise kaam karta hai:**

1. EMS Service (label `app.kubernetes.io/name: ems-api`, named port `http`) — Kubernetes module se.
2. ServiceMonitor: `selector.matchLabels` = Service ke labels, `endpoints.port: http`, `path: /metrics`.
3. Prometheus CR ka `serviceMonitorSelector` decide karta hai **kaunse** ServiceMonitors pick hon. kube-prometheus-stack default mein `release: <helm-release-name>` label wale ServiceMonitors hi uthata hai — isliye EMS ServiceMonitor pe `release: kps` label. (Ya values mein `serviceMonitorSelectorNilUsesHelmValues: false` se sab uthao.)
4. Operator Prometheus ka scrape config generate karta hai; targets `serviceMonitor/ems-stg/ems-api/0` naam se dikhte hain.

**NetworkPolicy yaad hai?** EMS namespace default-deny ingress hai (Kubernetes module). Prometheus `monitoring` namespace se 8080 pe scrape karega — NetworkPolicy mein Prometheus pods ke liye allow rule chahiye, warna target DOWN.

**kube-state-metrics vs metrics-server vs cAdvisor:**

- metrics-server — HPA/`kubectl top` ke liye current CPU/memory (Prometheus nahi).
- cAdvisor (kubelet ke andar) — container CPU/memory/network usage (`container_cpu_usage_seconds_total`).
- kube-state-metrics — objects ki desired/actual state (replicas, restarts, pod phase).

**Useful Kubernetes PromQL:**

- Restarts: `increase(kube_pod_container_status_restarts_total{namespace="ems-stg"}[1h]) > 3`
- OOMKilled: `kube_pod_container_status_last_terminated_reason{reason="OOMKilled"}`
- CPU vs request: `sum by (pod) (rate(container_cpu_usage_seconds_total{namespace="ems-stg", container!=""}[5m])) / sum by (pod) (kube_pod_container_resource_requests{namespace="ems-stg", resource="cpu"})`
- Replicas mismatch: `kube_deployment_spec_replicas != kube_deployment_status_replicas_available`

**Self-managed vs Azure managed — kaise chunein:**

| | kube-prometheus-stack | Azure managed Prometheus + Managed Grafana |
| --- | --- | --- |
| Ops | Tum (upgrades, storage, HA) | Azure |
| Cost | Cluster resources (Prometheus RAM/disk) | Ingestion/query + Grafana Standard |
| Retention | Disk jitna (ya Thanos/remote_write) | Managed long retention |
| Rules/alerts | PrometheusRule + Alertmanager | Azure Monitor rule groups (Prometheus syntax) + Azure alerts/action groups |
| Portability | Kahin bhi | Azure-specific |

Dono ek saath bhi: self-managed Prometheus `remote_write` se Azure Monitor workspace ko bhej sakta hai.

## 5. Normal-life example

```analogy
Hospital ka central monitoring room                          → Prometheus (kube-prometheus-stack)
Har ward ka form: "humare patients ke monitors yahan hain"    → ServiceMonitor (app team apne namespace mein)
Monitoring room ka rule: sirf "release: kps" stamp wale forms → serviceMonitorSelector
Bed occupancy register (kitne bed bhare, kitne patient discharge) → kube-state-metrics
Har bed ka BP/pulse monitor                                   → cAdvisor / node-exporter
Bahar ki agency jo poora monitoring room chalaye               → Azure managed Prometheus
```

Farak: hospital form bhool jaao to doctor yaad dilata hai; ServiceMonitor ka label bhool gaye to Prometheus chupchaap usse ignore karta hai — koi error nahi.

## 6. Software development example

EMS ServiceMonitor (`samples/ems-monitoring/k8s/servicemonitor.yaml`):

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: ems-api
  namespace: ems-stg
  labels:
    release: kps
spec:
  selector:
    matchLabels:
      app.kubernetes.io/name: ems-api
  endpoints:
    - port: http
      path: /metrics
      interval: 30s
```

PrometheusRule (`k8s/prometheusrule.yaml`) `scripts/make_prometheusrule.py` se same rules files se generate — 8 rules (4 recording + 4 alerts).

kube-prometheus-stack values (`k8s/kps-values.yaml`, short):

```yaml
prometheus:
  prometheusSpec:
    retention: 15d
    retentionSize: 40GB
    resources: { requests: { cpu: 500m, memory: 2Gi }, limits: { memory: 4Gi } }
    storageSpec:
      volumeClaimTemplate:
        spec: { storageClassName: managed-csi, accessModes: ["ReadWriteOnce"], resources: { requests: { storage: 50Gi } } }
alertmanager:
  alertmanagerSpec: { replicas: 2 }
grafana:
  admin: { existingSecret: grafana-admin, userKey: admin-user, passwordKey: admin-password }
  sidecar: { dashboards: { enabled: true, label: grafana_dashboard } }
```

EMS NetworkPolicy addition (Prometheus ko allow):

```yaml
- from:
    - namespaceSelector:
        matchLabels: { kubernetes.io/metadata.name: monitoring }
      podSelector:
        matchLabels: { app.kubernetes.io/name: prometheus }
  ports: [{ protocol: TCP, port: 8080 }]
```

Dashboard ConfigMap: `kubectl create configmap ems-dashboard -n monitoring --from-file=grafana/dashboards/ems-overview.json` + label `grafana_dashboard=1`.

## 7. Architecture diagram

Diagram AKS pe kube-prometheus-stack ke components aur EMS ke saath unka rishta dikhata hai, managed alternative ke saath.

```mermaid
flowchart TB
    subgraph MON["namespace monitoring (kube-prometheus-stack)"]
        OP["Prometheus Operator"] -->|"generates config"| PROM["Prometheus (StatefulSet, PVC 50Gi)"]
        PROM --> AM["Alertmanager x2"]
        GRAF["Grafana + dashboards sidecar"] --> PROM
        KSM["kube-state-metrics"]
        NE["node-exporter (DaemonSet)"]
    end
    subgraph EMS["namespace ems-stg"]
        SM["ServiceMonitor ems-api (release: kps)"]
        PR["PrometheusRule ems-rules"]
        SVC["Service ems-api :80 → http"] --> PODS["EMS pods /metrics :8080"]
        NP["NetworkPolicy: allow monitoring/prometheus → 8080"]
    end
    SM -.->|"watched"| OP
    PR -.->|"watched"| OP
    PROM -->|"scrape"| PODS
    PROM --> KSM
    PROM --> NE
    PROM -->|"kubelet/cAdvisor"| NODES["AKS nodes"]
    PROM -.->|"optional remote_write"| AMW["Azure Monitor workspace (managed Prometheus)"]
    AMW --> AMG["Azure Managed Grafana"]
```

## 8. Step-by-step working process

```visual-steps
1. Namespace `monitoring`; Grafana admin secret banao
2. `helm upgrade --install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack --version 96.2.1 -n monitoring -f k8s/kps-values.yaml`
3. EMS NetworkPolicy mein Prometheus allow rule
4. `kubectl apply -f k8s/servicemonitor.yaml -f k8s/prometheusrule.yaml` (ya EMS Helm chart ke andar templates)
5. Prometheus UI (port-forward) → Status > Targets: `serviceMonitor/ems-stg/ems-api/0` UP
6. Grafana: default Kubernetes dashboards + EMS dashboard ConfigMap
7. Alertmanager receivers (AlertmanagerConfig CRD ya values) — test alert
8. Ya Azure route: `az aks update --enable-azure-monitor-metrics ... --grafana-resource-id ...`
```

## 9. Installation and configuration

- Helm 4 (Kubernetes module); chart OCI `ghcr.io/prometheus-community/charts/kube-prometheus-stack` ya classic repo `https://prometheus-community.github.io/helm-charts`.
- **CRDs upgrade:** chart CRDs ko Helm `upgrade` pe automatically update nahi karta (Helm CRD limitation) — chart README ke upgrade section ke hisaab se CRDs pehle apply karo. Major chart upgrades mein breaking changes padho.
- AKS sizing: Prometheus memory roughly series count pe depend — chhote cluster ke liye 2–4 GiB start, phir actual usage dekho.
- Storage: `managed-csi` (Azure Disk) PVC; zone-aware.
- Azure managed: Azure CLI 2.49+ managed identity default; Azure Monitor workspace + (optional) Azure Managed Grafana Standard; control plane metrics ke liye `--enable-control-plane-metrics` alag option (Microsoft docs).
- Free vs paid: kube-prometheus-stack free (cluster resources ka cost); Azure managed paid usage.

**Is workspace ka sach:** cluster nahi tha (Kubernetes module dekho) — Helm install, targets, Grafana outputs **simulated**. ServiceMonitor/PrometheusRule CRDs offline validator ke paas nahi (real run: WARN) — rules ka logic `promtool test rules` se pehle hi test ho chuka hai.

## 10. Practical commands and code

Ye commands monitoring namespace aur Grafana secret banate hain, chart install karte hain, EMS ke CRDs apply karte hain aur port-forward se EMS target ka `up` check karte hain. Aakhri command offline CRD validation hai.

```bash
kubectl create namespace monitoring
kubectl create secret generic grafana-admin -n monitoring --from-literal=admin-user=admin --from-literal=admin-password="$GRAFANA_ADMIN_PASSWORD"
helm upgrade --install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack --version 96.2.1 -n monitoring -f k8s/kps-values.yaml --wait
kubectl apply -f k8s/servicemonitor.yaml -f k8s/prometheusrule.yaml
kubectl port-forward -n monitoring svc/kps-kube-prometheus-stack-prometheus 9090:9090
promtool query instant http://localhost:9090 'up{job="ems-api"}'
kubernetes-validate -k 1.36.0 k8s/servicemonitor.yaml   # offline — CRD schema nahi milega
```

## 11. Expected output

Offline CRD validation — **real run**:

```terminal
#! recorded: kubernetes-validate 1.37.0 on samples/ems-monitoring/k8s (academy workspace), 12 Dec 2026
$ kubernetes-validate -k 1.36.0 k8s/servicemonitor.yaml; echo "exit=$?"
WARN k8s/servicemonitor.yaml Couldn't find schema for kind ServiceMonitor with api version monitoring.coreos.com/v1 for kubernetes version 1.36
exit=0
```

Kubernetes module jaisa hi sabak: CRDs ke liye kubeconform + CRD schema catalog, ya cluster pe `kubectl apply --dry-run=server` (CRDs install hone ke baad).

Cluster outputs — **simulated** (service naam chart/release naam pe depend; apne cluster pe `kubectl get svc -n monitoring` se confirm karo):

```terminal
$ helm upgrade --install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack --version 96.2.1 -n monitoring -f k8s/kps-values.yaml --wait
Release "kps" does not exist. Installing it now.
NAME: kps
NAMESPACE: monitoring
STATUS: deployed
REVISION: 1
$ kubectl get pods -n monitoring
NAME                                                     READY   STATUS    RESTARTS   AGE
alertmanager-kps-kube-prometheus-stack-alertmanager-0    2/2     Running   0          3m
alertmanager-kps-kube-prometheus-stack-alertmanager-1    2/2     Running   0          3m
kps-grafana-6b8d9c7f5d-q2w8x                             3/3     Running   0          3m
kps-kube-prometheus-stack-operator-7c9f8d6b4-lm4zp       1/1     Running   0          3m
kps-kube-state-metrics-5d7b9c8f6-8xk2j                   1/1     Running   0          3m
kps-prometheus-node-exporter-7h2kq                       1/1     Running   0          3m
kps-prometheus-node-exporter-x9w4m                       1/1     Running   0          3m
prometheus-kps-kube-prometheus-stack-prometheus-0        2/2     Running   0          3m
$ promtool query instant http://localhost:9090 'up{job="ems-api"}'
up{container="api", endpoint="http", instance="10.244.1.17:8080", job="ems-api", namespace="ems-stg", pod="ems-api-6d9f7c8b5d-k2x9p", service="ems-api"} => 1 @[1797071000.123]
up{container="api", endpoint="http", instance="10.244.2.5:8080", job="ems-api", namespace="ems-stg", pod="ems-api-6d9f7c8b5d-w7qzt", service="ems-api"} => 1 @[1797071000.123]
```

Dhyan do: Operator khud `namespace`, `pod`, `service`, `container` labels jodta hai — dashboards mein pod-level drill-down free.

## 12. Common errors and solutions

```callout-mistake
Galti: ServiceMonitor bana diya, Targets page pe EMS dikh hi nahi raha
Kyun: `release: kps` label missing (serviceMonitorSelector match nahi), ya selector labels Service se match nahi, ya port naam galat.
Solution: `kubectl get prometheus -n monitoring -o yaml` mein serviceMonitorSelector dekho; Service labels aur named port verify.
```

```callout-mistake
Error: Target dikh raha hai lekin DOWN — "context deadline exceeded"
Kyun: EMS namespace ki default-deny NetworkPolicy Prometheus ko block kar rahi hai.
Solution: monitoring/prometheus pods ke liye ingress allow rule (section 6).
```

```callout-mistake
Error: Helm upgrade ke baad "no matches for kind ... in version monitoring.coreos.com/v1" ya naye CRD fields ignore
Kyun: CRDs upgrade nahi hue (Helm CRDs ko upgrade pe touch nahi karta).
Solution: Chart README ke mutabik CRDs pehle `kubectl apply --server-side` se upgrade, phir helm upgrade.
```

## 13. Industry-level usage

- kube-prometheus-stack sabse common self-managed Kubernetes monitoring install.
- Platform team chart chalati hai; app teams ServiceMonitor/PrometheusRule apne Helm charts mein ship karti hain.
- Bade orgs: per-cluster Prometheus (short retention) + central Mimir/Thanos/Azure Monitor workspace via remote_write.
- Azure-first orgs: managed Prometheus + Managed Grafana + Azure alerts (action groups) — ops kam.

## 14. Best practices

- Chart version pin; CRDs upgrade procedure follow karo.
- Prometheus ke liye PVC, retention by time + size, resource requests/limits.
- ServiceMonitor app ke Helm chart ke saath (labels consistent).
- NetworkPolicy mein monitoring allow.
- Default rules review karo — noisy ones tune/disable, apne runbooks link.
- Managed vs self-managed decision cost + ops capacity se.

## 15. Beginner interview questions

### Q1. ServiceMonitor kya hai?
Prometheus Operator CRD jo batata hai kaunsi Services (labels se) ke kaunse port/path scrape karne hain.

### Q2. kube-state-metrics kya deta hai?
Kubernetes objects ki state metrics — replicas, restarts, pod phase, resource requests.

### Q3. kube-prometheus-stack mein kya-kya aata hai?
Prometheus Operator, Prometheus, Alertmanager, Grafana, kube-state-metrics, node-exporter, default rules/dashboards.

### Q4. AKS pe managed Prometheus kaise enable karte hain?
`az aks update --enable-azure-monitor-metrics` (optionally Azure Monitor workspace aur Grafana resource IDs ke saath).

## 16. Advanced interview questions

### Q1. ServiceMonitor vs PodMonitor kab?
ServiceMonitor jab Service hai (common); PodMonitor jab pods bina Service ke (jobs, sidecars) ya har pod alag port pe expose kare.

### Q2. Prometheus Operator ka fayda static config pe?
Declarative, namespaced, GitOps-friendly CRDs; config generation + reload automatic; multiple Prometheus instances, sharding, HA config CRD se.

### Q3. Self-managed Prometheus ko Azure managed ke saath kaise combine karoge?
Local Prometheus short retention + alerting, `remote_write` (managed identity/AAD auth sidecar ya built-in) Azure Monitor workspace ko long-term + central querying ke liye; Grafana dono ko data source ki tarah.

## 17. Hands-on assignment

- [ ] Kind/AKS pe kube-prometheus-stack install karo aur default Kubernetes dashboards dekho.
- [ ] EMS (ya koi demo app) ke liye ServiceMonitor banao — pehle `release` label ke bina, phir ke saath — farak note karo.
- [ ] Default-deny NetworkPolicy ke saath target DOWN reproduce karke allow rule se fix karo.
- [ ] `kube_pod_container_status_restarts_total` pe ek alert likho aur unit test karo.

## 18. Revision notes

- kube-prometheus-stack (chart 96.2.1): Operator + Prometheus + Alertmanager + Grafana + KSM + node-exporter + rules.
- CRDs: ServiceMonitor, PodMonitor, PrometheusRule, AlertmanagerConfig, Probe.
- Default selector `release: <release>` label; NetworkPolicy allow zaroori.
- metrics-server (HPA) vs cAdvisor (usage) vs kube-state-metrics (state).
- Azure managed Prometheus: `--enable-azure-monitor-metrics`, Azure Monitor workspace, Managed Grafana.
- CRD offline validation WARN (real); cluster outputs simulated.
