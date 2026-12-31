#!/usr/bin/env python3
"""Run privately on the VPS; print only fixed checks, never credentials or responses."""
import base64,json,subprocess,urllib.request,urllib.error
from pathlib import Path
secret=Path('/root/qa-observability-secrets')
def get(url,headers=None):
    with urllib.request.urlopen(urllib.request.Request(url,headers=headers or {}),timeout=10) as r:
        return r.status,r.read()
def check(name,fn):
    try:
        fn()
        print(name+': PASS',flush=True)
    except Exception:
        print(name+': FAIL (sensitive details withheld)',flush=True)
        raise SystemExit(1)
def health():
    assert get('https://qaagent.minhstudy.com/api/commercial/health')[0]==200
    assert get('http://127.0.0.1:9090/-/ready')[0]==200
    assert json.loads(get('http://127.0.0.1:3300/api/health')[1])['database']=='ok'
def metrics():
    url='https://qaagent.minhstudy.com/api/metrics'
    try:get(url)
    except urllib.error.HTTPError as e:assert e.code==401
    else:raise AssertionError()
    token=(secret/'qa_metrics_token').read_text()
    body=get(url,{'Authorization':'Bearer '+token})[1].decode()
    assert '\nqa_worker_ready 1\n' in body
    assert 'qa_retained_run_records' in body

def scrape():
    targets=json.loads(get('http://127.0.0.1:9090/api/v1/targets')[1])['data']['activeTargets']
    qa=[x for x in targets if x['labels'].get('job')=='qa_workspace']
    assert len(qa)==1 and qa[0]['health']=='up' and not qa[0]['lastError']
def dashboard():
    auth=base64.b64encode(('qaadmin:'+(secret/'grafana_admin_password').read_text()).encode()).decode()
    headers={'Authorization':'Basic '+auth}
    h=json.loads(get('http://127.0.0.1:3300/api/datasources/uid/qa-prometheus/health',headers)[1])
    assert h['status']=='OK'
    d=json.loads(get('http://127.0.0.1:3300/api/dashboards/uid/qa-operational-evidence',headers)[1])
    assert d['dashboard']['uid']=='qa-operational-evidence'
def ports():
    for name in ['prometheus','grafana']:
        raw=subprocess.check_output(['docker','inspect','--format','{{json .NetworkSettings.Ports}}','qa-observability-'+name+'-1'])
        mappings=json.loads(raw)
        hosts=[b for v in mappings.values() if v for b in v]
        assert hosts and all(b['HostIp']=='127.0.0.1' for b in hosts)
for name,fn in [('service-health',health),('authenticated-metrics-and-worker',metrics),('prometheus-target-up',scrape),('grafana-datasource-and-dashboard',dashboard),('loopback-bindings',ports)]:check(name,fn)
print('MONITORING ACCEPTANCE PASS')
