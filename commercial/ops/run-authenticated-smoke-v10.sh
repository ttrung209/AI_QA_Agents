#!/usr/bin/env bash
# Operator-only, non-destructive live smoke against the approved QA.AI origin.
set -euo pipefail
set +x
umask 077
script=$(realpath "$(dirname "$0")/authenticated-smoke.cjs")
expected=01c81dd4af4d42317dd1077565bce04f630d4c9a0490c8ab98a15c78a37ee811
revision=88bf3a37e32fa2046aa0093f88d06ed45cd9f721
image=qaai-commercial:v10-88bf3a3
[[ $(sha256sum "$script" | awk '{print $1}') == "$expected" ]]
[[ $(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$revision" ]]
[[ $(docker inspect qa-mvp-web-1 --format '{{.Image}}') == $(docker image inspect "$image" --format '{{.Id}}') ]]
curl -fsS --max-time 10 https://qaagent.minhstudy.com/api/commercial/health >/dev/null
trap 'unset email password' EXIT
read -r -s -p 'QA.AI admin email (hidden): ' email </dev/tty
printf '\n'
read -r -s -p 'QA.AI admin password (hidden): ' password </dev/tty
printf '\n'
[[ -n "$email" && -n "$password" ]]
set +e
printf '%s\n%s\n' "$email" "$password" |
  docker run --rm -i --shm-size=256m --memory=768m --cpus=1 \
    --mount "type=bind,source=$script,target=/app/authenticated-smoke.cjs,readonly" \
    "$image" node /app/authenticated-smoke.cjs 2>&1 |
  tee /root/qa-v10-authenticated-smoke.log
result=$?
unset email password
set -e
if [[ "$result" != 0 ]]; then echo 'LIVE AUTHENTICATED SMOKE FAILED'; exit "$result"; fi
echo 'LIVE AUTHENTICATED SMOKE PASS'
