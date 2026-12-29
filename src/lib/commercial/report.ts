import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { resolveAIConfig } from "../ai";
import { measuredAIJSON } from "./ai-usage";
import { artifactDirectory } from "./runner";
import PDFDocument from "pdfkit";
import { all, CommercialError, id, now, write } from "./db";
import type { Result, Run, RunSnapshot } from "./definitions";
import type { Project } from "./project";

export interface Filters { from:number; to:number; environment?:string; suite?:string; kind?: "api" | "web" }
interface Defect { id:string; run_id:string; case_id:string; title:string; severity:string; classification:string; approved:number; status:string }

export function reportData(project:Project,filters:Filters,approvedOnly = true) {
  const runs = all<Run>(`SELECT * FROM runs WHERE project_id=? AND demo=? AND created BETWEEN ? AND ?
    AND (?='' OR environment_id=?) AND (?='' OR suite_id=?) AND (?='' OR kind IN (?,'both'))
    ORDER BY created DESC LIMIT 250`,project.id,project.demo,filters.from,filters.to,filters.environment || "",filters.environment || "",
    filters.suite || "",filters.suite || "",filters.kind || "",filters.kind || "");
  const results = runs.filter(run=>["Passed","Failed"].includes(run.status)).flatMap((run) => {
    const snapshot = JSON.parse(run.snapshot) as RunSnapshot;
    const types = new Map(snapshot.cases.map((item)=>[item.id,item.kind]));
    return (JSON.parse(run.results) as Result[]).flatMap((result) => {
      const kind = types.get(result.id);
      return !kind || (filters.kind && kind !== filters.kind) ? [] : [{
        id:result.id,name:result.name,status:result.status,duration:result.duration,profile:result.profile,
        assertions:result.assertions,kind,runId:run.id,environment:snapshot.environment.name,
        artifact:result.artifact,trace:result.trace,message:result.message,
      }];
    });
  });
  const defects = all<Defect>("SELECT * FROM defects WHERE project_id=? AND (?=0 OR approved=1)",project.id,Number(approvedOnly))
    .filter((item)=>runs.some((run)=>run.id === item.run_id));
  const passed = results.filter((item)=>item.status==="passed").length;
  const failed = results.filter((item)=>item.status==="failed").length;
  const skipped = results.filter((item)=>item.status==="skipped").length;
  const passRate = passed + failed ? Number((passed*100/(passed+failed)).toFixed(1)) : null;
  const critical = all<{id:string}>(`SELECT defects.id FROM defects JOIN runs ON runs.id=defects.run_id
    WHERE defects.project_id=? AND defects.approved=1 AND defects.severity='critical' AND defects.status='open'
    AND (?='' OR runs.environment_id=?) AND (?='' OR runs.suite_id=?) AND (?='' OR runs.kind IN (?,'both'))`,
    project.id,filters.environment||"",filters.environment||"",filters.suite||"",filters.suite||"",filters.kind||"",filters.kind||"").length;
  const incomplete=Boolean(runs[0] && !["Passed","Failed"].includes(runs[0].status));
  const readiness = critical ? "Not Ready" : passRate === null ? "Insufficient Evidence" : passRate < project.min_pass_rate ?
    "Not Ready" : failed || skipped || incomplete ? "Ready with Risks" : "Ready";
  const explanation = critical ? `${critical} approved critical defects remain open.` :
    passRate === null ? "No completed tests match this reporting period." : passRate < project.min_pass_rate ?
      `The pass rate is ${passRate}%. The project target is ${project.min_pass_rate}%.` : failed ?
        `The suite meets the ${project.min_pass_rate}% pass-rate target with ${failed} failed results that need review.` :
      incomplete ? "The latest execution did not finish with a test outcome." :
        skipped ? "Some checks were skipped; review missing evidence." :
        `All executed tests passed. The project target is ${project.min_pass_rate}%.`;
  return {
    project:project.name,company:project.company,logo:project.logo.startsWith("data:image/png;base64,") ? project.logo : "",demo:Boolean(project.demo),from:filters.from,to:filters.to,
    readiness,explanation,passed,failed,skipped,passRate,critical,defects,filters,
    cases:new Set(results.map((item)=>item.id)).size,
    runs:runs.map((run)=>({
      id:run.id,kind:run.kind,status:run.status,created:run.created,started:run.started,finished:run.finished,
      counts:results.filter((item)=>item.runId===run.id).reduce((counts,item)=>{
        counts[item.status]++;
        return counts;
      },{passed:0,failed:0,skipped:0}),
    })),
    results,
  };
}
export type ReportData = ReturnType<typeof reportData>;

export async function renderPdf(title:string,data:ReportData,focus?:string) {
  const doc = new PDFDocument({size:"A4",margin:54,bufferPages:true,info:{Title:title,Author:"QA.AI"}});
  const parts:Buffer[] = [];
  doc.on("data",(chunk:Buffer)=>parts.push(chunk));
  const done = new Promise<Buffer>((resolve,reject)=>{
    doc.on("end",()=>resolve(Buffer.concat(parts)));
    doc.on("error",reject);
  });
  const ink="#172044";
  const accent="#483eba";
  const muted="#52617c";
  const heading = (value:string) => {
    doc.moveDown(0.9).font("Helvetica-Bold").fontSize(15).fillColor(ink).text(value).moveDown(0.35);
  };
  const paragraph = (value:string) => {
    doc.font("Helvetica").fontSize(10).fillColor(muted).text(value,{lineGap:3}).moveDown(0.4);
  };
  const date = (value:number) => new Date(value).toISOString().slice(0,10);
  doc.rect(0,0,doc.page.width,234).fill("#171536");
  doc.fillColor("#c5bcff").font("Helvetica-Bold").fontSize(12).text("QA.AI   |   QUALITY ASSURANCE",54,78);
  doc.fillColor("#ffffff").fontSize(26).text(title.slice(0,100),54,113,{width:487,height:72,ellipsis:true});
  doc.fillColor("#d5d2ff").font("Helvetica").fontSize(11).text(data.demo ? "SYNTHETIC DEMONSTRATION" : "CUSTOMER QUALITY REPORT",54,201);
  if (data.logo) {
    try { doc.image(Buffer.from(data.logo.slice(22),"base64"),468,245,{fit:[72,58],align:"right",valign:"center"}); }
    catch { /* A logo should not prevent report generation. */ }
  } else if (data.demo) {
    doc.roundedRect(492,249,49,49,10).fill("#e5deff");
    doc.font("Helvetica-Bold").fontSize(15).fillColor("#483eba").text("DC",502,266,{width:29,align:"center"});
  }
  doc.x=54;
  doc.y=280;
  heading(data.company);
  paragraph(data.project);
  paragraph(`Reporting period ${date(data.from)} to ${date(data.to)} UTC`);
  paragraph(`Prepared ${date(now())} UTC`);
  heading("Executive summary");
  doc.fillColor(accent).font("Helvetica-Bold").fontSize(17).text(data.readiness).moveDown(0.35);
  paragraph(data.explanation);
  if (focus) paragraph(focus);
  const environments = [...new Set(data.results.map((item)=>item.environment))];
  heading("Testing scope");
  paragraph(`${data.runs.length} executions and ${data.cases} distinct cases. Environment coverage: ${environments.join(", ") || "None recorded"}.`);
  const total = data.passed+data.failed+data.skipped;
  if (total) {
    let x=54;
    for (const [count,color] of [[data.passed,"#278d75"],[data.failed,"#b64362"],[data.skipped,"#aab4c7"]] as const) {
      const width=487*count/total;
      if (width) doc.rect(x,doc.y,width,12).fill(color);
      x+=width;
    }
    doc.y+=20;
  }
  paragraph(`Passed ${data.passed}   /   Failed ${data.failed}   /   Skipped ${data.skipped}   /   Approved critical defects ${data.critical}`);

  doc.addPage();
  heading("API and browser results");
  for (const kind of ["api","web"] as const) {
    const group = data.results.filter((item)=>item.kind===kind);
    paragraph(`${kind === "api" ? "API" : "Browser"}: ${group.filter((item)=>item.status==="passed").length} passed, ${group.filter((item)=>item.status==="failed").length} failed, ${group.filter((item)=>item.status==="skipped").length} skipped.`);
  }
  heading("Failed cases");
  const failed = data.results.filter((item)=>item.status==="failed");
  if (!failed.length) paragraph("No failed tests in scope.");
  for (const failure of failed.slice(0,40)) {
    const failedChecks = failure.assertions.filter((item)=>!item.passed).map((item)=>item.label);
    if (doc.y > 680) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(11).fillColor(ink).text(failure.name,{lineGap:2});
    paragraph(`${failure.environment} | ${failure.profile || failure.kind.toUpperCase()} | ${Math.round(failure.duration)} ms. ${failedChecks.join("; ") || failure.message || "Review the run in the project portal."}`);
    if (failure.trace || failure.artifact) paragraph(`Evidence in QA.AI run ${failure.runId.slice(0,8)}.`);
  }
  if (failed.length>40) paragraph("Additional failures are available in the project portal.");
  heading("Execution history");
  for (const run of data.runs.slice(0,12)) {
    paragraph(`${date(run.created)}   ${run.kind.toUpperCase()}   ${run.status}   ${run.counts.passed} pass / ${run.counts.failed} fail / ${run.counts.skipped} skip${run.finished ? `   ${((run.finished-(run.started ?? run.created))/1000).toFixed(1)} s wall time` : ""}`);
  }
  if (data.demo) {
    const example=failed.find((item)=>item.artifact?.endsWith(".png"));
    if (example?.artifact) {
      const image=await readFile(resolve(artifactDirectory(example.runId),example.artifact)).catch(()=>null);
      if (image) {
        if (doc.y>490) doc.addPage();
        heading("Failure evidence");
        paragraph(example.name);
        const top=doc.y;
        doc.image(image,54,top,{fit:[487,210]});
        doc.y=top+220;
      }
    }
  }
  heading("Defects and next actions");
  for (const severity of ["critical","high","medium","low"]) {
    const count=data.defects.filter((item)=>item.status==="open" && item.severity===severity).length;
    if (count) paragraph(`${count} open ${severity} defect(s).`);
  }
  paragraph(data.failed ? "Review each failing assertion, confirm defects and run the affected scenarios again before release." :
    "Review the configured environment and date range before using this report in a release decision.");
  paragraph("The report covers completed checks in scope. It does not measure full product coverage. Raw requests, secrets and internal notes are excluded.");
  const range=doc.bufferedPageRange();
  for (let index=range.start;index<range.start+range.count;index++) {
    doc.switchToPage(index);
    doc.save().moveTo(54,doc.page.height-47).lineTo(doc.page.width-54,doc.page.height-47).stroke("#dde3ef").restore();
    doc.font("Helvetica").fontSize(8).fillColor(muted).text(
      `QA.AI  |  CONFIDENTIAL                                      ${index+1} / ${range.count}`,
      54,doc.page.height-36,{lineBreak:false});
  }
  doc.end();
  return done;
}

async function modelFocus(projectId:string,data:ReportData) {
  if (process.env.QA_AI_REPORT_SUMMARY !== "1") return undefined;
  const priorities:Record<string,string>={ fail:"Review failing assertions and confirm which defects block release.",
    readiness:"Use the project release rule and verify the period before making the release decision.",
    coverage:"Review the executed scenarios and identify missing coverage for the next regression." };
  try {
    const {provider,model,apiKey}=resolveAIConfig(new Headers({"x-ai-provider":process.env.QA_COMMERCIAL_AI_PROVIDER || "gemini"}));
    if (!apiKey) return undefined;
    const response=await measuredAIJSON<{focus:string}>(projectId,"report-summary",{provider,model,apiKey,
      systemInstruction:'Return JSON with one key, focus. Choose fail, readiness or coverage using only the supplied metrics.',
      prompt:JSON.stringify({passed:data.passed,failed:data.failed,critical:data.critical,readiness:data.readiness}),
    });
    return Object.hasOwn(priorities,response.focus) ? priorities[response.focus] : undefined;
  } catch { return undefined; }
}

export async function createReport(project:Project,title:string,filters:Filters) {
  if (filters.from > filters.to) throw new CommercialError(400,"Enter a valid reporting period.");
  const reportId=id();
  const data=reportData(project,filters);
  const pdf=await renderPdf(title,data,await modelFocus(project.id,data));
  write("INSERT INTO reports VALUES (?,?,?,'draft',?,?,?)",reportId,project.id,title,now(),JSON.stringify(data),pdf);
  return reportId;
}
