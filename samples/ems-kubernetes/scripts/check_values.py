#!/usr/bin/env python3
"""Helm values files ko chart ke values.schema.json se validate karo (helm ke bina, CI pre-check).

Helm khud bhi install/lint/template pe schema check karta hai; ye script sirf jaldi feedback ke liye.
values.yaml + overlay ko Helm ki tarah deep-merge karta hai, phir jsonschema se validate.
Usage: python3 check_values.py <chart_dir> [overlay.yaml ...]
"""
import json
import pathlib
import sys

import jsonschema
import yaml


def deep_merge(base: dict, override: dict) -> dict:
    out = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = deep_merge(out[key], value)
        else:
            out[key] = value
    return out


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    chart = pathlib.Path(sys.argv[1])
    schema = json.loads((chart / "values.schema.json").read_text())
    merged = yaml.safe_load((chart / "values.yaml").read_text()) or {}
    for overlay in sys.argv[2:]:
        merged = deep_merge(merged, yaml.safe_load(pathlib.Path(overlay).read_text()) or {})
    errors = sorted(jsonschema.Draft7Validator(schema).iter_errors(merged), key=lambda e: list(e.path))
    label = " + ".join(["values.yaml"] + [pathlib.Path(o).name for o in sys.argv[2:]])
    if not errors:
        print(f"OK: {label} schema ke hisaab se valid")
        return 0
    for err in errors:
        path = ".".join(str(p) for p in err.path) or "(root)"
        print(f"ERROR {path}: {err.message}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
