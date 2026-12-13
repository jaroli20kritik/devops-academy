#!/usr/bin/env bash
# pr-checks.yml ke "pr-title" step ka same script (TITLE env se aata hai)
if printf '%s' "$TITLE" | grep -Eq '^(feat|fix|docs|chore|refactor|test|ci)(\([a-z0-9-]+\))?: .+'; then
  echo "Title OK: $TITLE"
else
  echo "::error::PR title 'type(scope): message' format mein ho (jaise 'feat(api): add employee search')"
  exit 1
fi
