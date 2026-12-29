#!/usr/bin/env bash
# Explicitly invoked, single-host QA.AI rollback-aware release. No network/security settings changed.
set -euo pipefail
umask 077
[[ $# == 5 ]] || { echo 'Usage: vps-release.sh snapshot|stage|deploy RELEASE_TAG SHA SCHEMA BACKUP_DIR'; exit 2; }
mode=$1 tag=$2 sha=$3 schema=$4 source=$5
[[ $mode == snapshot || $mode == stage || $mode == deploy ]] || exit 2
[[ $tag =~ ^qaai-commercial:v([2-9]|10)-[a-f0-9]{7}$ && $sha =~ ^[a-f0-9]{40}$ && $tag == *-${sha:0:7} && $schema =~ ^[5-7]$ ]] || exit 2
[[ $source =~ ^/root/qa-backup-[a-z0-9-]+$ && ! -L $source ]] || exit 2
if [[ $mode == snapshot ]]; then [[ ! -e $source ]] || exit 2; else [[ -d $source ]] || exit 2; fi
[[ $(id -u) == 0 ]] || { echo 'Run on the authorized VPS as root.'; exit 2; }
base=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
verify="$base/vps-release-verify.py"
cd /opt/qa-mvp
compose=(docker compose -f compose.production.yaml)
data=/var/lib/docker/volumes/qa-mvp_qa-data/_data
[[ -f "$data/workspace.sqlite" && -f compose.production.yaml ]] || exit 2
exec 9>/run/lock/qa-mvp-release.lock
flock -n 9 || { echo 'Another QA release is running.'; exit 2; }
image=$(docker image inspect "$tag" --format '{{.Id}}')
[[ $(docker image inspect "$tag" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$sha" ]] || { echo 'Image revision mismatch.'; exit 2; }
old=$(docker image inspect qaai-commercial:local --format '{{.Id}}')
for container in qa-mvp-web-1 qa-mvp-worker-1; do
    [[ $(docker inspect "$container" --format '{{.Image}}') == "$old" ]] || exit 2
    [[ $(docker inspect "$container" --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}') == "$data" ]] || exit 2
done
if [[ $mode == snapshot ]]; then
    backup=${source##*/}
    [[ ! -e "$data/$backup" ]] || exit 2
    python3 "$verify" "$data" --quiesced --summary
    trap '"${compose[@]}" start web worker || true' EXIT
    "${compose[@]}" stop web worker
    python3 "$verify" "$data" --quiesced --summary
    "${compose[@]}" run --rm --no-deps worker node --import tsx commercial/ops/manage.ts backup "/data/$backup"
    cp -a "$data/$backup" "$source"
    python3 "$verify" "$source" --quiesced --summary
    echo "SNAPSHOT PASS $source"
    exit 0
fi
stage="/root/qa-stage-${sha:0:7}"
if [[ $mode == stage ]]; then
    [[ ! -e $stage ]] || { echo 'Stage directory already exists; inspect it, do not overwrite.'; exit 2; }
    python3 "$verify" "$source" --quiesced --summary
    cp -a "$source" "$stage"
    # Only the disposable isolated copy changes ownership; never touch live DB or backup.
    chown -R 1000:1000 "$stage"
    docker run --rm --network none --mount "type=bind,source=$stage,target=/data" \
        -e QA_DB_PATH=/data/workspace.sqlite -e QA_ARTIFACT_DIR=/data/artifacts "$tag" \
        node --import tsx commercial/ops/manage.ts backup /data/migration-verified
    python3 "$verify" "$source" --quiesced > "$stage/before.json"
    python3 "$verify" "$stage" --schema "$schema" --quiesced > "$stage/after.json"
    python3 "$verify" --compare "$stage/before.json" "$stage/after.json"
    # Root-owned stamp outside the disposable copy records the validated image.
    printf '%s\n%s\n' "$sha" "$image" > "/root/qa-stage-${sha:0:7}.proof"
    python3 "$verify" "$stage" --schema "$schema" --quiesced --summary
    echo 'ISOLATED MIGRATION PASS'
    exit 0
fi
[[ $(cat "/root/qa-stage-${sha:0:7}.proof") == "$(printf '%s\n%s' "$sha" "$image")" ]] || { echo 'Stage this exact image first.'; exit 2; }
python3 "$verify" "$data" --quiesced --summary
curl -fsS http://127.0.0.1:3212/api/commercial/health >/dev/null
stamp="$(date -u +%Y%m%d-%H%M%S)-${sha:0:7}"
backup="qa-backup-pre-$stamp"
oldtag="qaai-commercial:rollback-$stamp"
[[ ! -e "$data/$backup" && ! -e "/root/$backup" ]] || exit 2
docker tag "$old" "$oldtag"
switching=0
recover() {
    result=$?
    if [[ $result != 0 ]]; then
        if [[ $switching == 0 ]]; then
            echo 'Pre-cutover failed; restarting old web and worker.'
            "${compose[@]}" start web worker || true
        else
            echo "Cutover failed; backup /root/$backup and rollback image $oldtag retained. Do not start old code against upgraded schema."
        fi
    fi
}
trap recover EXIT
"${compose[@]}" stop web worker
python3 "$verify" "$data" --quiesced --summary
"${compose[@]}" run --rm --no-deps worker node --import tsx commercial/ops/manage.ts backup "/data/$backup"
cp -a "$data/$backup" "/root/$backup"
python3 "$verify" "/root/$backup" --quiesced > "/root/$backup/preserved.json"
python3 "$verify" "/root/$backup" --quiesced --summary
switching=1
docker tag "$image" qaai-commercial:local
"${compose[@]}" up -d --no-deps --no-build --force-recreate web worker
ready=0
for i in $(seq 1 30); do
    if curl -fs http://127.0.0.1:3212/api/commercial/health >/dev/null; then ready=1; break; fi
    sleep 2
done
[[ $ready == 1 ]] || { echo 'New release health timeout.'; exit 1; }
for container in qa-mvp-web-1 qa-mvp-worker-1; do
    [[ $(docker inspect "$container" --format '{{.Image}}') == "$image" ]] || exit 1
done
python3 "$verify" "$data" --schema "$schema" > "/root/$backup/after.json"
python3 "$verify" --compare "/root/$backup/preserved.json" "/root/$backup/after.json"
python3 "$verify" "$data" --schema "$schema" --summary
"${compose[@]}" ps
echo "DEPLOY PASS $sha | rollback $oldtag | backup /root/$backup"
