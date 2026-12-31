"use client";
import { useState } from "react";
import { webCaseSchema, type TestDefinition, type WebCase } from "@/lib/commercial/definitions";

type Structured = Extract<WebCase,{steps:unknown}>;
type Step = Structured["steps"][number];
const roles=["button","link","heading","textbox","checkbox","status","tab","region"] as const;
function newStep(action:Step["action"]):Step {
  switch(action) {
    case "goto":case "url":return {action,path:"/"};
    case "fieldVisible":return {action,label:""};
    case "attribute":return {action,label:"",name:"type",value:"password"};
    case "fill":return {action,label:"",value:""};
    case "pageText":return {action,value:""};
    case "text":return {action,target:{role:"heading",name:""},value:""};
    default:return {action,target:{role:"button",name:""}};
  }
}
export function BrowserStepBuilder({cases,onChange}:{cases:TestDefinition[];onChange:(cases:TestDefinition[])=>void}) {
  const [chosen,setChosen]=useState("");
  const [error,setError]=useState("");
  const current=cases.find((test):test is Structured=>test.id===chosen && test.kind==="web" && "steps" in test);
  function add() {
    const test:Structured={id:crypto.randomUUID(),name:"New browser scenario",kind:"web",approved:false,steps:[{action:"goto",path:"/"},{action:"visible",target:{role:"heading",name:"Welcome"}}]};
    onChange([...cases,test]);setChosen(test.id);
  }
  function update(test:Structured) {
    // Changed steps must be reviewed again. Drop prior source claims rather than
    // imply the generated evidence necessarily supports newly edited behavior.
    const {sourceEvidence,sourceVersion,requirementIds,...rest}=test;
    void sourceEvidence;void sourceVersion;void requirementIds;
    onChange(cases.map(item=>item.id===test.id?{...rest,approved:false}:item));
    setError("");
  }
  return <div className="cq-form">
    <div className="cq-toolbar"><label className="cq-field">Browser scenario<select value={chosen} onChange={e=>{setChosen(e.target.value);setError("");}}><option value="">Select scenario</option>{cases.filter(test=>test.kind==="web"&&"steps" in test).map(test=><option key={test.id} value={test.id}>{test.name}</option>)}</select></label>
      <button className="cq-button secondary" type="button" onClick={add}>Add browser scenario</button></div>
    {current && <>
      <button type="button" className="cq-link" onClick={()=>{onChange(cases.filter(test=>test.id!==current.id));setChosen("");setError("")}}>Remove scenario</button>
      <label className="cq-field">Scenario name<input value={current.name} onChange={e=>update({...current,name:e.target.value})}/></label>
      {current.steps.map((step,index)=>{
        const replace=(value:Step)=>update({...current,steps:current.steps.map((item,i)=>i===index?value:item)});
        return <div className="cq-test cq-form" key={index}><div className="cq-row"><strong>Step {index+1}</strong><button type="button" className="cq-link" onClick={()=>update({...current,steps:current.steps.filter((_,i)=>i!==index)})}>Remove step</button></div>
          <label className="cq-field">Action<select value={step.action} onChange={e=>replace(newStep(e.target.value as Step["action"]))}>{["goto","click","fill","visible","text","pageText","url","fieldVisible","attribute"].map(action=><option key={action}>{action}</option>)}</select></label>
          {step.action==="pageText"?<label className="cq-field">Expected page text<input value={step.value} onChange={e=>replace({...step,value:e.target.value})}/></label>:(step.action==="goto"||step.action==="url")?<label className="cq-field">Relative path<input value={step.path} onChange={e=>replace({...step,path:e.target.value})}/></label>:
            step.action==="fieldVisible"?<label className="cq-field">Field label<input value={step.label} onChange={e=>replace({...step,label:e.target.value})}/></label>:
            step.action==="attribute"?<div className="cq-fields"><label className="cq-field">Field label<input value={step.label} onChange={e=>replace({...step,label:e.target.value})}/></label><label className="cq-field">Expected type<input value={step.value} onChange={e=>replace({...step,value:e.target.value})}/></label></div>:
            step.action==="fill"?<div className="cq-fields"><label className="cq-field">Field label<input value={step.label} onChange={e=>replace({...step,label:e.target.value})}/></label><label className="cq-field">Value<input value={step.value} onChange={e=>replace({...step,value:e.target.value})}/></label></div>:
              <div className="cq-fields"><label className="cq-field">Accessible role<select value={step.target.role} onChange={e=>replace({...step,target:{...step.target,role:e.target.value as typeof roles[number]}})}>{roles.map(role=><option key={role}>{role}</option>)}</select></label><label className="cq-field">Accessible name<input value={step.target.name} onChange={e=>replace({...step,target:{...step.target,name:e.target.value}})}/></label>{step.action==="text"&&<label className="cq-field">Expected text<input value={step.value} onChange={e=>replace({...step,value:e.target.value})}/></label>}</div>}
        </div>;
      })}
      <div className="cq-toolbar"><button className="cq-button secondary" type="button" disabled={current.steps.length>=35} onClick={()=>update({...current,steps:[...current.steps,newStep("visible")]})}>Add step</button>
        <button className="cq-button secondary" type="button" onClick={()=>{const parsed=webCaseSchema.safeParse(current);setError(parsed.success?"Scenario schema is valid. Review before approving.":parsed.error.issues[0]?.message||"Invalid scenario.");}}>Validate scenario</button></div>
      {error&&<p className="cq-muted" role="status">{error}</p>}
    </>}
  </div>;
}
