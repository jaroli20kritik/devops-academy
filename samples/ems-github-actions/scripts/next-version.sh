#!/usr/bin/env bash
# Conventional commits se agla semver: feat! / BREAKING → major, feat → minor, baaki → patch
last=$(git describe --tags --abbrev=0)
log=$(git log "$last"..HEAD --format=%s)
IFS=. read -r ma mi pa <<< "${last#v}"
if grep -qE '^[a-z]+(\(.+\))?!:|BREAKING CHANGE' <<< "$log"; then ma=$((ma+1)); mi=0; pa=0
elif grep -qE '^feat(\(.+\))?:' <<< "$log"; then mi=$((mi+1)); pa=0
else pa=$((pa+1)); fi
echo "last=$last next=v$ma.$mi.$pa"
