#!/usr/bin/env bash
# Operator-only, non-destructive live smoke against the approved QA.AI origin.
set -euo pipefail
set +x
umask 077
script=$(realpath "$(dirname "$0")/authenticated-smoke.cjs")
expected=3fe00605933575622188477c9fd62af9e357b06e42ac802bfb1a056e986502e2
revision=4202d9d51e50bb8e8ab12c092bda251469e8dc13
image=qaai-commercial:v9-4202d9d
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
  tee /root/qa-v9-authenticated-smoke.log
result=$?
unset email password
set -e
if [[ "$result" != 0 ]]; then echo 'LIVE AUTHENTICATED SMOKE FAILED'; exit "$result"; fi
echo 'LIVE AUTHENTICATED SMOKE PASS'
