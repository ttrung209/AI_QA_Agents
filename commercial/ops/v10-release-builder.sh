#!/usr/bin/env bash
# Operator-invoked rollout helper for the exact CI-verified V10 commit.
# Image build and stage are intentionally separate from cutover.
set -euo pipefail
umask 077
[[ $(id -u) == 0 ]] || { echo 'Authorized VPS root required.'; exit 2; }
source=/opt/qa-mvp-v10-88bf3a3
sha=88bf3a37e32fa2046aa0093f88d06ed45cd9f721
tree=c5b02041dcf7ebdf412d09a0168e61a8e666e516
base=qaai-commercial:v9-4202d9d
base_sha=4202d9d51e50bb8e8ab12c092bda251469e8dc13
tag=qaai-commercial:v10-88bf3a3
backup=/root/qa-backup-prev10-20261230-01
log=/root/qa-release-v10-88bf3a3.log
helper=$(readlink -f "$0")
check_source() {
    [[ $(git -C "$source" rev-parse HEAD) == "$sha" ]]
    [[ $(git -C "$source" rev-parse HEAD^{tree}) == "$tree" ]]
    [[ -z $(git -C "$source" status --porcelain --untracked-files=no) ]]
}
release() {
    bash "$(dirname "$helper")/vps-release.sh" "$@"
}
inspect() {
    python3 "$source/commercial/ops/vps-release-verify.py" "$@"
}
build() {
    local context
    [[ ! -e /root/qa-stage-88bf3a3 ]] || { echo 'Existing stage; inspect before continuing.'; exit 2; }
    [[ $(docker image inspect "$base" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$base_sha" ]]
    echo 'Base image ID:'
    docker image inspect "$base" --format '{{.Id}}'
    local lock old_lock
    lock=$(sha256sum "$source/package-lock.json" | awk '{print $1}')
    old_lock=$(docker run --rm --network none "$base" sha256sum /app/package-lock.json | awk '{print $1}')
    [[ "$lock" == "$old_lock" ]] || { echo 'Lockfile mismatch; refusing offline dependency reuse.'; exit 2; }
    echo "Identical lockfile SHA-256: $lock"
    context=$(mktemp -d /var/tmp/qa-release-v9-XXXXXX)
    trap 'rm -rf -- "$context"' RETURN
    git -C "$source" archive "$sha" | tar -x -C "$context"
    cat > "$context/.release-Dockerfile" <<DOCKERFILE
FROM $base
USER root
WORKDIR /app
RUN find /app -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf -- {} +
COPY --chown=node:node . /app
RUN chown node:node /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
LABEL org.opencontainers.image.revision="$sha"
DOCKERFILE
    docker build --pull=false --network=none --progress=plain -t "$tag" -f "$context/.release-Dockerfile" "$context"
    [[ $(docker image inspect "$tag" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$sha" ]]
    [[ $(docker run --rm --network none "$tag" sha256sum /app/package-lock.json | awk '{print $1}') == "$lock" ]]
    docker run --rm --network none "$tag" test -s /app/.next/BUILD_ID
    echo 'V10 image build PASS'
}
[[ $# == 1 ]] || { echo 'Usage: v9-release-builder.sh start|prepare|status|deploy|public'; exit 2; }
check_source
case "$1" in
    start)
        [[ ! -e "$log" ]] || { echo 'Existing log; inspect status. Do not launch duplicate build.'; exit 2; }
        nohup bash "$helper" prepare </dev/null > "$log" 2>&1 &
        echo "Started V10 backup/build/stage PID $!; log $log"
        ;;
    prepare)
        exec 8>/run/lock/qa-v10-build.lock
        flock -n 8 || { echo 'Build already running.'; exit 2; }
        if [[ ! -e "$backup" ]]; then
            release snapshot "$base" "$base_sha" 7 "$backup"
        fi
        inspect "$backup" --schema 7 --quiesced --summary
        build
        release stage "$tag" "$sha" 7 "$backup"
        echo 'V10 PREPARE PASS — production remains V9 until explicit deploy'
        ;;
    status)
        tail -n 24 "$log"
        ;;
    deploy)
        release deploy "$tag" "$sha" 7 "$backup"
        ;;
    public)
        docker run --rm --shm-size=256m --memory=768m --cpus=1 "$tag" node commercial/ops/public-smoke.cjs
        ;;
    *) exit 2 ;;
esac
