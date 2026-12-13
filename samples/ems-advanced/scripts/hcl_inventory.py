#!/usr/bin/env python3
"""Terraform files ko parse karke inventory dikhao (terraform binary ke bina — syntax check + overview).

Parser: bc-python-hcl2 (checkov ke saath aata hai: pip install checkov).
Ye `terraform validate` ka replacement NAHI: provider schema (attribute names/types) check nahi hota.
Usage: python3 hcl_inventory.py <dir>
"""
import pathlib
import sys

import hcl2


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    root = pathlib.Path(sys.argv[1])
    errors = 0
    for tf in sorted(root.rglob("*.tf")):
        try:
            with open(tf, encoding="utf-8") as fh:
                doc = hcl2.load(fh)
        except Exception as exc:  # noqa: BLE001 — parse error ko report karna hi kaam hai
            print(f"PARSE ERROR {tf}: {str(exc).splitlines()[0][:150]}")
            errors += 1
            continue
        items = []
        for res in doc.get("resource", []):
            for rtype, body in res.items():
                items += [f"resource {rtype}.{name}" for name in body]
        for mod in doc.get("module", []):
            items += [f"module {name}" for name in mod]
        for var in doc.get("variable", []):
            items += [f"variable {name}" for name in var]
        for out in doc.get("output", []):
            items += [f"output {name}" for name in out]
        print(f"{tf.relative_to(root)}: " + (", ".join(items) if items else "(terraform/provider/locals/data blocks)"))
    print(f"{errors} parse error(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
