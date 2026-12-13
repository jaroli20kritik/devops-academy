#!/usr/bin/env bash
# pr-checks.yml ke "gate" job ka same script; RESULTS = join(needs.*.result, ' ')
echo "results: $RESULTS"
for r in $RESULTS; do
  if [ "$r" = "failure" ] || [ "$r" = "cancelled" ]; then
    echo "::error::Koi required job fail / cancel hua"; exit 1
  fi
done
echo "gate passed"
