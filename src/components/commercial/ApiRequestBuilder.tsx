"use client";

import { useState, type FormEvent } from "react";
import { apiCaseSchema, type ApiCase, type TestDefinition } from "@/lib/commercial/definitions";

type Assertion=ApiCase["assertions"][number];
function AssertionEditor({initial}:{initial:Assertion[]}) {
  const [rows,setRows]=useState(initial);
  const replace=(i:number,value:Assertion)=>setRows(old=>old.map((item,index)=>index===i?value:item));
  const defaults=(kind:string):Assertion=>{
    switch(kind){
      case "milliseconds":return {kind,value:500};
      case "exists":return {kind,field:"id"};
      case "equals":return {kind,field:"id",value:""};
      case "type":return {kind,field:"id",value:"string"};
      case "header":return {kind,field:"content-type",value:"application/json"};
      case "rule":return {kind,field:"stock",operator:"gte",value:0};
      case "schema":return {kind,value:{type:"object"}};
      default:return {kind:"status",value:200};
    }
  };
  return <div className="cq-form"><strong>Assertions</strong>
    {rows.map((row,i)=><div className="cq-test cq-form" key={i}>
      <div className="cq-fields"><label className="cq-field">Check<select value={row.kind} onChange={event=>replace(i,defaults(event.target.value))}>{["status","milliseconds","exists","equals","type","header","rule","schema"].map(kind=><option key={kind}>{kind}</option>)}</select></label>
      {"field" in row && <label className="cq-field">Field<input value={row.field} onChange={e=>replace(i,{...row,field:e.target.value})}/></label>}
      {row.kind==="rule"&&<label className="cq-field">Operator<select value={row.operator} onChange={e=>replace(i,{...row,operator:e.target.value as typeof row.operator,value:e.target.value==="contains"?"":0})}>{["gte","lte","contains"].map(op=><option key={op}>{op}</option>)}</select></label>}
      {(row.kind==="status"||row.kind==="milliseconds")&&<label className="cq-field">Expected<input type="number" value={row.value} onChange={e=>replace(i,{...row,value:Number(e.target.value)})}/></label>}
      {row.kind==="header"&&<label className="cq-field">Expected header<input value={row.value} onChange={e=>replace(i,{...row,value:e.target.value})}/></label>}
      {row.kind==="rule"&&<label className="cq-field">Expected value<input type={row.operator==="contains"?"text":"number"} value={row.value} onChange={e=>replace(i,{...row,value:row.operator==="contains"?e.target.value:Number(e.target.value)})}/></label>}
      {row.kind==="type"&&<label className="cq-field">JSON type<select value={row.value} onChange={e=>replace(i,{...row,value:e.target.value as typeof row.value})}>{["string","number","boolean","object","array","null"].map(type=><option key={type}>{type}</option>)}</select></label>}
      </div>
      {(row.kind==="equals"||row.kind==="schema")&&<JsonValue key={row.kind} value={row.value} onValid={value=>replace(i,{...row,value} as Assertion)}/>}
      <button type="button" className="cq-link" disabled={rows.length===1} onClick={()=>setRows(old=>old.filter((_,index)=>index!==i))}>Remove assertion</button>
    </div>)}
    <button type="button" className="cq-button secondary" disabled={rows.length>=30} onClick={()=>setRows(old=>[...old,defaults("status")])}>Add assertion</button>
    <input type="hidden" name="assertions" value={JSON.stringify(rows)}/>
  </div>;
}
function JsonValue({value,onValid}:{value:unknown;onValid:(value:unknown)=>void}) {
  const [raw,setRaw]=useState(JSON.stringify(value));
  return <label className="cq-field">Expected JSON value<textarea className="cq-code" required value={raw} onChange={event=>{
    setRaw(event.target.value);try{onValid(JSON.parse(event.target.value));event.target.setCustomValidity("");}catch{event.target.setCustomValidity("Enter valid JSON.");}
  }}/></label>;
}

const initial:ApiCase={
  id:"",name:"",kind:"api",approved:false,method:"GET",path:"/health",
  assertions:[{kind:"status",value:200}],
};

export function ApiRequestBuilder({cases,onChange}:{cases:TestDefinition[];onChange:(cases:TestDefinition[])=>void}) {
  const [edited,setEdited]=useState("");
  const [error,setError]=useState("");
  const selected=cases.find((item):item is ApiCase=>item.id===edited && item.kind==="api") || initial;
  const dataField=(value:unknown)=>JSON.stringify(value,null,2);
  const auth=selected.auth;
  const alias=auth?.type==="basic" ? auth.password : auth?.type==="apiKey" ? auth.value : auth?.token;
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const form=new FormData(event.currentTarget);
      const field=(name:string)=>String(form.get(name) || "").trim();
      const type=field("auth");
      const authentication=type==="bearer" ? {type,token:field("authValue")} as const :
        type==="basic" ? {type,username:field("authParam"),password:field("authValue")} as const :
        type==="apiKey" ? {type,header:field("authParam"),value:field("authValue")} as const : undefined;
      const test:ApiCase={
        id:selected.id || crypto.randomUUID(),name:field("name"),kind:"api",
        approved:false,method:field("method") as ApiCase["method"],path:field("path"),
        query:JSON.parse(field("query") || "{}"),headers:JSON.parse(field("headers") || "{}"),
        body:field("json") ? JSON.parse(field("json")) : undefined,
        form:field("formData") ? JSON.parse(field("formData")) : undefined,
        assertions:JSON.parse(field("assertions") || "[]"),extract:JSON.parse(field("extract") || "{}"),
        auth:authentication,
      };
      if (!test.name || !test.path || !Array.isArray(test.assertions) || !test.assertions.length) {
        setError("Enter a name, relative path, and at least one assertion.");
        return;
      }
      if (test.body!==undefined && test.form) {setError("Choose JSON or form data.");return;}
      for (const field of ["query","headers","extract"] as const) if(test[field] && Object.keys(test[field]!).length===0) delete test[field];
      const validated=apiCaseSchema.safeParse(test);
      if(!validated.success){setError(validated.error.issues[0]?.message||"Invalid request");return;}
      setError("");
      onChange(selected.id ? cases.map((item)=>item.id===test.id?test:item) : [...cases,test]);
      setEdited(test.id);
    } catch {
      setError("Headers, query, body, assertions and extractions must use valid JSON.");
    }
  }

  return <details open>
    <summary className="cq-link">Open API request builder</summary>
    <div className="cq-form">
      <label className="cq-field">Request<select value={edited} onChange={(event)=>setEdited(event.target.value)}>
        <option value="">New request</option>{cases.filter((item)=>item.kind==="api").map((item)=>
          <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <form onSubmit={save} key={selected.id} className="cq-form">
        {error && <p role="alert" className="cq-error">{error}</p>}
        <div className="cq-fields">
          <label className="cq-field">Name<input name="name" defaultValue={selected.name} required /></label>
          <label className="cq-field">Method<select name="method" defaultValue={selected.method}>
            {["GET","POST","PUT","PATCH","DELETE"].map((item)=><option key={item}>{item}</option>)}
          </select></label>
          <label className="cq-field">Relative URL<input name="path" defaultValue={selected.path} required /></label>
          <label className="cq-field">Authentication<select name="auth" defaultValue={auth?.type || ""}>
            <option value="">None</option><option value="bearer">Bearer</option><option value="apiKey">API key</option><option value="basic">Basic</option>
          </select></label>
          <label className="cq-field">API key header or Basic username reference<input name="authParam"
            defaultValue={auth?.type==="basic" ? auth.username : auth?.type==="apiKey" ? auth.header : ""}/></label>
          <label className="cq-field">Token, key or password reference<input name="authValue" defaultValue={alias} placeholder="{{secret:staging_token}}"/></label>
          <label className="cq-field">Query parameters<textarea className="cq-code" name="query" defaultValue={dataField(selected.query || {})}/></label>
          <label className="cq-field">Headers<textarea className="cq-code" name="headers" defaultValue={dataField(selected.headers || {})}/></label>
          <label className="cq-field">JSON request body<textarea className="cq-code" name="json" defaultValue={dataField(selected.body)}/></label>
          <label className="cq-field">Form fields<textarea className="cq-code" name="formData" defaultValue={dataField(selected.form)}/></label>

          <label className="cq-field">Response fields to extract<textarea className="cq-code" name="extract" defaultValue={dataField(selected.extract || {})} /></label>
        </div>
        <AssertionEditor key={selected.id} initial={selected.assertions}/>
        <p className="cq-muted">Edited requests return to draft; review and approve after applying.</p>
        <button className="cq-button secondary" type="submit">Apply request to suite draft</button>
      </form>
    </div>
  </details>;
}
