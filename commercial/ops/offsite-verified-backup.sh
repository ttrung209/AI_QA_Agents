#!/usr/bin/env bash
# Upload only a previously verified, quiesced snapshot to an operator-selected restic repository.
set -euo pipefail
set +x
umask 077
[[ $# == 2 && $(id -u) == 0 ]] || { echo 'Usage: offsite-verified-backup.sh /root/qa-backup-NAME /root/private-restic.env'; exit 2; }
snapshot=$(realpath "$1")
config=$(realpath "$2")
[[ "$snapshot" == /root/qa-backup-* && ! -L "$1" && -f "$snapshot/workspace.sqlite" ]]
[[ "$config" == /root/* && -f "$config" && ! -L "$2" ]]
[[ $(stat -c %u "$config") == 0 && $(stat -c %a "$config") == 600 ]]
command -v restic >/dev/null
# This root-owned config is managed by the authorized operator and may contain credentials.
source "$config"
: "${RESTIC_REPOSITORY:?Set approved offsite repository}"
: "${RESTIC_PASSWORD_FILE:?Set independently recoverable encryption password file}"
[[ "$RESTIC_REPOSITORY" == s3:https://* || "$RESTIC_REPOSITORY" == sftp:* || "$RESTIC_REPOSITORY" == rest:https://* ]]
[[ -f "$RESTIC_PASSWORD_FILE" ]]
export RESTIC_REPOSITORY RESTIC_PASSWORD_FILE
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
base=$(cd "$(dirname "$0")" && pwd)
exec 9>/run/lock/qa-offsite-backup.lock
flock -n 9 || { echo 'Backup already running.'; exit 2; }
python3 "$base/vps-release-verify.py" "$snapshot" --schema 7 --quiesced --summary
# No automatic repository init, prune or retention deletion. Destination and recovery key are explicit prerequisites.
restic snapshots --json >/dev/null
result=$(mktemp /root/qa-offsite-result-XXXXXX)
trap 'rm -f "$result"' EXIT
restic backup --json --host qa-mvp --tag qa-verified "$snapshot" > "$result"
id=$(python3 - "$result" <<'PY'
import json,re,sys
rows=[json.loads(x) for x in open(sys.argv[1]) if x.strip()]
ids=[x.get('snapshot_id','') for x in rows if x.get('message_type')=='summary']
if len(ids)!=1 or not re.fullmatch('[a-f0-9]{64}',ids[0]):raise SystemExit('Missing exact snapshot ID')
print(ids[0])
PY
)
restic check --read-data
restore=$(mktemp -d /root/qa-offsite-restore-XXXXXX)
restic restore "$id" --target "$restore" >/dev/null
python3 "$base/vps-release-verify.py" "$restore$snapshot" --schema 7 --quiesced > "$restore/after.json"
python3 "$base/vps-release-verify.py" "$snapshot" --schema 7 --quiesced > "$restore/before.json"
python3 "$base/vps-release-verify.py" --compare "$restore/before.json" "$restore/after.json"
printf 'OFFSITE RESTORE PASS snapshot=%s proof=%s\n' "$id" "$restore"
