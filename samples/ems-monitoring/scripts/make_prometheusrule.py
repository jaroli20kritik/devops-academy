#!/usr/bin/env python3
"""prometheus/rules/*.yml ko ek PrometheusRule CRD (k8s/prometheusrule.yaml) mein badlo — ek source of truth."""
import yaml

alerts = yaml.safe_load(open("prometheus/rules/ems-alerts.yml"))
rec = yaml.safe_load(open("prometheus/rules/ems-recording.yml"))
doc = {
    "apiVersion": "monitoring.coreos.com/v1",
    "kind": "PrometheusRule",
    "metadata": {"name": "ems-rules", "namespace": "ems-stg", "labels": {"release": "kps"}},
    "spec": {"groups": rec["groups"] + alerts["groups"]},
}
with open("k8s/prometheusrule.yaml", "w") as f:
    f.write("# prometheus/rules/*.yml se generate (scripts/make_prometheusrule.py) — same rules, CRD form mein.\n")
    yaml.safe_dump(doc, f, sort_keys=False, width=200)
print("k8s/prometheusrule.yaml written:", sum(len(g["rules"]) for g in doc["spec"]["groups"]), "rules")
