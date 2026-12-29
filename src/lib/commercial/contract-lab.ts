import Ajv from "ajv";
import { z } from "zod";
import { CommercialError } from "./db";

type JSONValue=z.infer<ReturnType<typeof z.json>>;
type Schema=Record<string,JSONValue>;
const keywords=new Set(["type","required","properties","items","additionalProperties","minimum","maximum","minLength","maxLength","minItems","maxItems","enum","const"]);
const annotations=new Set(["title","description","example","examples","deprecated","readOnly","writeOnly","default"]);
const unsafeKeys=new Set(["__proto__","constructor","prototype"]);
const types=new Set(["object","array","string","integer","number","boolean","null"]);
const invalid=()=>new CommercialError(422,"Unsupported, unsafe or unsatisfiable schema. Use bounded inline JSON Schema types, properties, required, items, enum, const and min/max constraints.");
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==="object"&&!Array.isArray(value));

/** The same deliberately small, non-networked subset that executable API assertions support. */
export function normalizeContract(input:unknown):Schema{
  let nodes=0;
  function visit(value:unknown,depth=0):Schema{
    if(!object(value)||depth>7||++nodes>80)throw invalid();
    const out:Schema=Object.create(null);
    for(const [key,item] of Object.entries(value)){
      if(annotations.has(key))continue;
      if(!keywords.has(key))throw invalid();
      if(key==="properties"){
        if(!object(item)||Object.keys(item).length>20)throw invalid();
        const props:Schema=Object.create(null);
        for(const [name,child] of Object.entries(item)){
          if(unsafeKeys.has(name)||name.length>128)throw invalid();
          props[name]=visit(child,depth+1);
        }
        out.properties=props;
      }else if(key==="items")out.items=visit(item,depth+1);
      else if(key==="type"){
        if(typeof item!=="string"||!types.has(item))throw invalid();
        out.type=item;
      }else if(key==="additionalProperties"){
        if(typeof item!=="boolean")throw invalid();out[key]=item;
      }else if(key==="required"){
        if(!Array.isArray(item)||item.length>20||!item.every(name=>typeof name==="string"&&!unsafeKeys.has(name)))throw invalid();
        out.required=item;
      }else if(key==="enum"||key==="const"){
        if(key==="enum"&&(!Array.isArray(item)||!item.length||item.length>20))throw invalid();
        const parsed=z.json().safeParse(item);
        if(!parsed.success||JSON.stringify(parsed.data).length>4000)throw invalid();
        out[key]=parsed.data;
      }else{
        const length=/Length$|Items$/.test(key);
        if(typeof item!=="number"||!Number.isFinite(item)||Math.abs(item)>1e9||
          (length&&(!Number.isInteger(item)||item<0||item>(key.endsWith("Items")?12:256))))throw invalid();
        out[key]=item;
      }
    }
    if(!out.type&&!("enum" in out)&&!("const" in out))throw invalid();
    return out;
  }
  const schema=visit(input);
  try{new Ajv({strict:true,addUsedSchema:false}).compile(schema);}catch{throw invalid();}
  return schema;
}

export function syntheticData(input:unknown){
  const schema=normalizeContract(input);
  const validate=new Ajv({strict:true,addUsedSchema:false}).compile(schema);
  function create(s:Schema,high:boolean,budget:{remaining:number}):JSONValue{
    if(--budget.remaining<0)throw invalid();
    if("const" in s)return s.const;
    if(Array.isArray(s.enum))return s.enum[high?s.enum.length-1:0];
    const n=(key:string,fallback:number)=>typeof s[key]==="number"?s[key]:fallback;
    switch(s.type){
      case "string":return (high?"Z":"A").repeat(high?n("maxLength",Math.max(8,n("minLength",1))):n("minLength",0));
      case "integer":
      case "number":{
        const min=n("minimum",Math.min(0,n("maximum",0))),max=n("maximum",Math.max(10,min));
        if(s.type==="integer")return high?Math.floor(max):Math.ceil(min);
        return high?max:min;
      }
      case "boolean":return high;
      case "null":return null;
      case "object":{
        const props=object(s.properties)?s.properties as Record<string,Schema>:{};
        const required=Array.isArray(s.required)?s.required:[];
        const result:Schema=Object.create(null);
        for(const [key,child] of Object.entries(props))if(high||required.includes(key))result[key]=create(child,high,budget);
        return result;
      }
      case "array":{
        const size=high?n("maxItems",Math.max(2,n("minItems",0))):n("minItems",0);
        const item=object(s.items)?s.items as Schema:{type:"null"};
        return Array.from({length:size},()=>create(item,high,budget));
      }
      default:throw invalid();
    }
  }
  const rows:{label:string;expected:"valid"|"invalid";data:JSONValue}[]=[];
  for(const high of [false,true]){
    const data=create(schema,high,{remaining:800});
    if(JSON.stringify(data).length>32_000||!validate(data))throw invalid();
    if(!rows.some(row=>JSON.stringify(row.data)===JSON.stringify(data)))rows.push({label:high?"Upper boundary":"Lower boundary",expected:"valid",data});
  }
  const base=rows[0].data;
  const candidates:JSONValue[]=[null,false,0,"",[],{}];
  if(object(base)&&Array.isArray(schema.required))for(const key of schema.required){
    if(typeof key!=="string")continue;
    const copy={...base} as Schema;delete copy[key];candidates.unshift(copy);
  }
  for(const data of candidates){
    if(!validate(data)&&!rows.some(row=>JSON.stringify(row.data)===JSON.stringify(data))){
      rows.push({label:"Rejected by schema",expected:"invalid",data});
      if(rows.filter(row=>row.expected==="invalid").length===3)break;
    }
  }
  return {schema,rows,notice:"Deterministic synthetic examples validated locally; not a proof of application acceptance. Invalid examples are not HTTP status predictions."};
}
