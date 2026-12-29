import { collectMetrics, metricAccess, renderMetrics } from "@/lib/commercial/metrics";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export function GET(request:Request) {
  const status=metricAccess(process.env,request.headers.get("authorization"));
  if(status!==200)return new Response(status===404?"Not found.":"Unauthorized.",{
    status,headers:{...headers,"Content-Type":"text/plain",...(status===401?{"WWW-Authenticate":'Bearer realm="qa-metrics"'}:{})},
  });
  try {
    return new Response(renderMetrics(collectMetrics()),{headers:{...headers,"Content-Type":"text/plain; version=0.0.4; charset=utf-8"}});
  } catch {return new Response("Metrics unavailable.",{status:503,headers});}
}
