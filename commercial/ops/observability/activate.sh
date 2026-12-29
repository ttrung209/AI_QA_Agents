#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077
[[ $(id -u) == 0 && $# == 1 ]] || { echo 'Usage: activate.sh /absolute/runtime-env-file'; exit 2; }
runtime=$(realpath "$1")
[[ "$runtime" == /opt/qa-mvp/* && -f "$runtime" && ! -L "$1" ]]
base=$(cd "$(dirname "$0")" && pwd)
secret=/root/qa-observability-secrets
mkdir -p "$secret"
chmod 700 "$secret"
# Preserve all existing runtime configuration. Never print secret values.
python3 - "$runtime" "$secret" <<'PY'
import os,re,secrets,sys
from pathlib import Path
p=Path(sys.argv[1]); d=Path(sys.argv[2]); s=p.read_text()
lines=re.findall(r'^QA_METRICS_TOKEN=(.*)$',s,re.M)
if len(lines)>1: raise SystemExit('Duplicate metrics token; inspect privately.')
if lines:
 token=lines[0].strip().strip('"').strip("'")
 if not re.fullmatch(r'[A-Za-z0-9._~-]{32,256}',token): raise SystemExit('Invalid existing metrics token; inspect privately.')
else:
 token=secrets.token_urlsafe(48)
 backup=d/'runtime-before-metrics.env'
 if backup.exists(): raise SystemExit('Existing activation backup; inspect before retry.')
 backup.write_text(s); os.chmod(backup,0o600)
 with p.open('a') as f:f.write('\nQA_METRICS_TOKEN='+token+'\n')
q=d/'qa_metrics_token';q.write_text(token);os.chmod(q,0o444)
g=d/'grafana_admin_password'
if not g.exists():g.write_text(secrets.token_urlsafe(40))
os.chmod(g,0o444)
PY
# Pin the pulled official release images by resolved digest before starting.
docker pull prom/prometheus:v3.17.0
docker pull grafana/grafana:13.4.0
prom=$(docker image inspect prom/prometheus:v3.17.0 --format '{{index .RepoDigests 0}}')
graf=$(docker image inspect grafana/grafana:13.4.0 --format '{{index .RepoDigests 0}}')
[[ "$prom" == prom/prometheus@sha256:* && "$graf" == grafana/grafana@sha256:* ]]
export QA_PROMETHEUS_IMAGE="$prom" QA_GRAFANA_IMAGE="$graf" QA_OBSERVABILITY_SECRET_DIR="$secret"
printf 'QA_PROMETHEUS_IMAGE=%s\nQA_GRAFANA_IMAGE=%s\nQA_OBSERVABILITY_SECRET_DIR=%s\n' "$prom" "$graf" "$secret" > "$secret/compose.env"
docker compose --env-file "$secret/compose.env" -f "$base/compose.yaml" config --quiet
docker run --rm --network none --entrypoint promtool -v "$base:/etc/prometheus:ro" -v "$secret/qa_metrics_token:/run/secrets/qa_metrics_token:ro" "$prom" check config /etc/prometheus/prometheus.example.yml
# Existing web image only; worker and production database stay mounted as before.
cd /opt/qa-mvp
QA_RUNTIME_ENV_FILE="$runtime" docker compose -f compose.production.yaml up -d --no-deps --no-build --force-recreate web
ready=0
for i in $(seq 1 30);do
 if curl -fsS --max-time 3 http://127.0.0.1:3212/api/commercial/health >/dev/null;then ready=1;break;fi
 sleep 2
done
[[ "$ready" == 1 ]]
docker compose --env-file "$secret/compose.env" -f "$base/compose.yaml" up -d --no-build
printf 'Monitoring started on loopback only. Validate scrape and dashboard health before declaring PASS.\n'
