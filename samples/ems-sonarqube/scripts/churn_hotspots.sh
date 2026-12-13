#!/usr/bin/env bash
# Refactoring targets: file kitni baar badli (churn) × kitni badi (lines). Usage: churn_hotspots.sh <since-date> [top-n]
since=${1:-2025-01-01}; top=${2:-5}
git log --format= --name-only --since="$since" -- '*.cs' | grep -v '^$' | sort | uniq -c | sort -rn | head -20 |
while read -r churn file; do
  lines=$(git show "HEAD:$file" 2>/dev/null | wc -l) || lines=0
  [ "$lines" -gt 0 ] && echo "$((churn * lines)) $churn $lines $file"
done | sort -rn | head -"$top" | awk 'BEGIN{print "score churn lines file"} {print}'
