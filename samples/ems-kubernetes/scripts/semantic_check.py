#!/usr/bin/env python3
"""Schema validators jo NAHI pakadte, wo common EMS mistakes pakdo (offline, cluster ke bina).

Checks:
  - removed/deprecated apiVersion (schema tool sirf WARN deta hai, exit 0)
  - Deployment/StatefulSet selector.matchLabels template labels se match karte hain ya nahi
  - image tag :latest / tag missing
  - har container pe resources.requests aur readinessProbe
Usage: python3 semantic_check.py <file.yaml> [...]
"""
import sys

import yaml

REMOVED = {
    ("extensions/v1beta1", "Deployment"): "apps/v1 (1.16 mein removed)",
    ("apps/v1beta1", "Deployment"): "apps/v1 (1.16 mein removed)",
    ("apps/v1beta2", "Deployment"): "apps/v1 (1.16 mein removed)",
    ("extensions/v1beta1", "Ingress"): "networking.k8s.io/v1 (1.22 mein removed)",
    ("networking.k8s.io/v1beta1", "Ingress"): "networking.k8s.io/v1 (1.22 mein removed)",
    ("policy/v1beta1", "PodDisruptionBudget"): "policy/v1 (1.25 mein removed)",
    ("autoscaling/v2beta2", "HorizontalPodAutoscaler"): "autoscaling/v2 (1.26 mein removed)",
    ("batch/v1beta1", "CronJob"): "batch/v1 (1.25 mein removed)",
}
WORKLOADS = {"Deployment", "StatefulSet", "DaemonSet"}


def check(doc: dict, where: str) -> list[str]:
    problems = []
    kind, api = doc.get("kind"), doc.get("apiVersion")
    name = (doc.get("metadata") or {}).get("name", "?")
    tag = f"{where} {kind}/{name}"
    if (api, kind) in REMOVED:
        problems.append(f"{tag}: apiVersion {api} removed hai -> {REMOVED[(api, kind)]}")
    if kind not in WORKLOADS:
        return problems
    spec = doc.get("spec") or {}
    template = spec.get("template") or {}
    selector = (spec.get("selector") or {}).get("matchLabels")
    labels = (template.get("metadata") or {}).get("labels") or {}
    if not selector:
        problems.append(f"{tag}: spec.selector.matchLabels missing")
    else:
        for k, v in selector.items():
            if labels.get(k) != v:
                problems.append(f"{tag}: selector {k}={v} template labels mein nahi (mila: {labels.get(k)})")
    for c in (template.get("spec") or {}).get("containers") or []:
        image = c.get("image", "")
        last = image.rsplit("/", 1)[-1]
        if "@sha256:" not in image and (":" not in last or last.endswith(":latest")):
            problems.append(f"{tag}: container {c.get('name')} image '{image}' fixed tag/digest use nahi karta")
        if not (c.get("resources") or {}).get("requests"):
            problems.append(f"{tag}: container {c.get('name')} resources.requests missing")
        if kind != "StatefulSet" and "readinessProbe" not in c:
            problems.append(f"{tag}: container {c.get('name')} readinessProbe missing")
    return problems


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    problems = []
    for path in sys.argv[1:]:
        with open(path, encoding="utf-8") as fh:
            for i, doc in enumerate(yaml.safe_load_all(fh)):
                if isinstance(doc, dict):
                    problems += check(doc, f"{path}#{i}")
    for p in problems:
        print("FAIL", p)
    print(f"{len(problems)} problem(s), {len(sys.argv) - 1} file(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
