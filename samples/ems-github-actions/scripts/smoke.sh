#!/usr/bin/env bash
# deploy.yml staging "Smoke test" step ka same loop (sleep 10 → 2 demo ke liye)
for i in 1 2 3 4 5; do
  if curl -fsS "$URL/health"; then echo; echo "healthy"; exit 0; fi
  echo "attempt $i failed, retry in 2s"; sleep 2
done
echo "::error::Health check fail — deploy ko healthy mat maano"
exit 1
