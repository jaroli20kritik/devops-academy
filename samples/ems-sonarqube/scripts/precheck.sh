#!/usr/bin/env bash
# SonarQube host pre-check (docs ke Linux requirements): kya badalna padega?
check() { # naam  current  minimum
  if [ "$2" -ge "$3" ]; then echo "ok    $1 = $2 (min $3)"; else echo "FIX   $1 = $2 (min $3)"; fi
}
check vm.max_map_count "$(sysctl -n vm.max_map_count)" 524288
check fs.file-max      "$(sysctl -n fs.file-max)" 131072
check "ulimit -n"      "$(ulimit -n)" 131072
check "ulimit -u"      "$( [ "$(ulimit -u)" = unlimited ] && echo 999999999 || ulimit -u)" 8192
