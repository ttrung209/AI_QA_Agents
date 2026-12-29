// Optional k6 smoke for a separately authorized disposable loopback environment.
// No auth credentials, production/external targets, mutations or stress ramp.
import http from "k6/http";
import {check,sleep} from "k6";
const target=__ENV.QA_K6_LOCAL_ORIGIN;
if (!/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(target??"") ||
    Number(target.split(":").at(-1))<1 || Number(target.split(":").at(-1))>65535)
  throw Error("Explicit disposable loopback origin required.");
export const options={vus:1,duration:"15s",maxRedirects:0,
  thresholds:{http_req_failed:["rate==0"],checks:["rate==1"],http_req_duration:["p(95)<1000"]}};
export default function(){
  const res=http.get(target+"/api/commercial/health",{timeout:"3s",redirects:0});
  check(res,{"health HTTP 200":r=>r.status===200,"ready":r=>{try{return r.json("ready")===true;}catch{return false;}}});
  sleep(1);
}
