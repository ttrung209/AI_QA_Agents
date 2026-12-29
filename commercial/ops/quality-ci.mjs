// Run only in a trusted pipeline after staging deployment. Does not deploy the AUT.
const base=process.env.QA_WORKSPACE_URL;
const token=process.env.QA_CI_TOKEN;
const buildRef=process.env.QA_BUILD_REF;
const requestId=process.env.QA_CI_REQUEST_ID;
if(!base||!token||!buildRef||!requestId||!base.startsWith("https://")){
  console.error("Configure QA_WORKSPACE_URL (HTTPS), QA_CI_TOKEN, QA_BUILD_REF, QA_CI_REQUEST_ID.");
  process.exit(2);
}
async function call(action) {
  const url=new URL("/api/quality-ci",base);
  const res=await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),headers:{
    "Content-Type":"application/json",Authorization:"Bearer "+token,
  },body:JSON.stringify({action,buildRef,requestId})});
  if(!res.ok)throw new Error("Quality CI request failed (HTTP "+res.status+").");
  return res.json();
}
try{
  const queued=await call("queue");
  console.log("Queued suites:",queued.runIds.length);
  const deadline=Date.now()+30*60*1000;
  while(Date.now()<deadline){
    const gate=await call("gate");
    console.log("Quality gate:",gate.status);
    if(gate.releaseAllowed===true&&gate.status==="PASS")process.exit(0);
    if(gate.status==="FAIL"||gate.checks?.some(check=>/Timed Out|Infrastructure Error|Cancelled/.test(check.detail)))process.exit(1);
    await new Promise(resolve=>setTimeout(resolve,10000));
  }
  console.error("Release evidence incomplete before timeout.");
  process.exit(1);
}catch(error){console.error(error.message);process.exit(1);}
