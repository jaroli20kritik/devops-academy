#!/usr/bin/env python3
"""GitOps promotion: stg overlay ka image tag+digest prod overlay mein copy karo (PR ke liye diff dikhao).

Usage: python3 promote.py <gitops_dir> [--write]
"""
import difflib
import pathlib
import sys

import yaml


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    root = pathlib.Path(sys.argv[1])
    stg_p, prod_p = root / "overlays/stg/kustomization.yaml", root / "overlays/prod/kustomization.yaml"
    stg = yaml.safe_load(stg_p.read_text())
    prod_text = prod_p.read_text()
    prod = yaml.safe_load(prod_text)
    src = {i["name"]: i for i in stg.get("images", [])}
    changed = False
    lines = prod_text.splitlines(keepends=True)
    new_lines = []
    current = None
    for line in lines:
        s = line.strip()
        if s.startswith("- name:"):
            current = s.split(":", 1)[1].strip()
        if current in src and s.startswith("newTag:"):
            indent = line[: len(line) - len(line.lstrip())]
            new = f'{indent}newTag: "{src[current]["newTag"]}"\n'
            changed |= new != line
            line = new
        elif current in src and s.startswith("digest:"):
            indent = line[: len(line) - len(line.lstrip())]
            new = f'{indent}digest: {src[current]["digest"]}\n'
            changed |= new != line
            line = new
        new_lines.append(line)
    if not changed:
        print("prod already matches stg — kuch promote nahi karna")
        return 0
    sys.stdout.writelines(difflib.unified_diff(lines, new_lines, "a/overlays/prod/kustomization.yaml", "b/overlays/prod/kustomization.yaml"))
    if "--write" in sys.argv:
        prod_p.write_text("".join(new_lines))
        print("written — ab PR kholo (prod approval ke saath)")
    assert prod is not None
    return 0


if __name__ == "__main__":
    sys.exit(main())
