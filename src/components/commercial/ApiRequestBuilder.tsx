"use client";

import { useState, type FormEvent } from "react";
import type { ApiCase, TestDefinition } from "@/lib/commercial/definitions";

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
        approved:form.get("approved")==="on",method:field("method") as ApiCase["method"],path:field("path"),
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
      setError("");
      onChange(selected.id ? cases.map((item)=>item.id===test.id?test:item) : [...cases,test]);
      setEdited(test.id);
    } catch {
      setError("Headers, query, body, assertions and extractions must use valid JSON.");
    }
  }

  return <details>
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
          <label className="cq-field">Assertions<textarea className="cq-code" name="assertions" defaultValue={dataField(selected.assertions)} /></label>
          <label className="cq-field">Response fields to extract<textarea className="cq-code" name="extract" defaultValue={dataField(selected.extract || {})} /></label>
        </div>
        <label className="cq-check"><input type="checkbox" name="approved" defaultChecked={false}/> Approve this request for execution</label>
        <button className="cq-button secondary" type="submit">Apply request to suite draft</button>
      </form>
    </div>
  </details>;
}
