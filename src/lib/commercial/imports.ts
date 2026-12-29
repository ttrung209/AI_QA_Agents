import { parse as parseYaml } from "yaml";
import { apiCaseSchema, type ApiCase } from "./definitions";
import { CommercialError, id } from "./db";
import { normalizeContract } from "./contract-lab";

const methods = ["GET","POST","PUT","PATCH","DELETE"] as const;
type Method = typeof methods[number];
const supports = (method: string): method is Method => (methods as readonly string[]).includes(method);
const relative = (value: string) => {
  if (value.startsWith("/")) return value;
  return (value.replace(/^\{\{[^{}]+\}\}/,"").replace(/^https?:\/\/[^/]+/i,"")) || "/";
};

function sample(name: string, method: Method, path: string, status = 200): ApiCase {
  return { id: id(), name: name.slice(0,140), method, path, kind: "api", approved: false, assertions: [{ kind: "status", value: status }] };
}

export function importApi(format: "openapi" | "postman" | "curl", source: string) {
  const warnings = new Set<string>();
  const cases: ApiCase[] = [];

  if (format === "openapi") {
    const spec = parseYaml(source, { maxAliasCount: 0 });
    if (!spec?.paths || (!spec.openapi && !spec.swagger)) throw new CommercialError(400, "Provide a Swagger or OpenAPI document with paths.");
    warnings.add("Check parameters, authentication, request bodies, and response assertions before approval. Server URLs and referenced schemas require manual configuration.");
    for (const [path, item] of Object.entries(spec.paths as Record<string, Record<string, any>>)) {
      for (const [verb, operation] of Object.entries(item || {})) {
        const method = verb.toUpperCase();
        if (!supports(method)) {
          if (["head","options","trace"].includes(verb)) warnings.add(`Unsupported method ${method} was omitted.`);
          continue;
        }
        const statuses = Object.keys(operation.responses || {}).filter((code) => /^\d{3}$/.test(code));
        if (!statuses.length) {
          warnings.add(`${method} ${path}: no concrete response status; operation withheld rather than inventing an oracle.`);
          continue;
        }
        const claimed=String(operation.summary||"").match(/\b(?:return|returns|respond|responds)(?: with)?(?: HTTP)? (\d{3})\b/i)?.[1];
        if (claimed && !statuses.includes(claimed)) warnings.add(`${method} ${path}: summary and declared responses disagree (HTTP ${claimed}). Review before approval.`);
        const status = Number(statuses.find((code) => code.startsWith("2")) || statuses[0]);
        const test = sample(operation.summary || operation.operationId || `${method} ${path}`, method, path.replace(/\{([A-Za-z_]\w*)\}/g, "{{var:$1}}"),status);
        const body = operation.requestBody?.content?.["application/json"]?.example;
        if (body !== undefined) test.body = body;
        const responseSchema=operation.responses?.[String(status)]?.content?.["application/json"]?.schema;
        if(responseSchema!==undefined){
          try{test.assertions.push({kind:"schema",value:normalizeContract(responseSchema)});}
          catch{warnings.add(`${method} ${path}: response schema uses unsupported constraints or references; manual contract assertion required.`);}
        }
        cases.push(test);
      }
    }
  }

  if (format === "postman") {
    const collection = JSON.parse(source);
    if (!Array.isArray(collection.item)) throw new CommercialError(400,"Expected a Postman collection.");
    warnings.add("Server origins, variables, authentication and scripts require manual review. Imported cases start with a proposed HTTP 200 assertion.");
    function visit(items: any[], prefix = "", depth = 0) {
      if (depth > 8) throw new CommercialError(400, "Collection nesting exceeds the supported depth.");
      for (const item of items) {
        if (cases.length > 100) throw new CommercialError(400, "Import at most 100 requests at a time.");
        const name = prefix + (item.name || "Request");
        if (item.item) { visit(item.item, name + " / ", depth + 1); continue; }
        const req = item.request;
        if (!req || !supports(req.method)) { warnings.add("A request with an unsupported method or format was omitted."); continue; }
        const test = sample(name, req.method, relative(typeof req.url === "string" ? req.url : req.url?.raw || "/"));
        test.headers = Object.fromEntries((req.header || []).filter((header: any) => !header.disabled && !/authorization|cookie|api[-_]?key/i.test(header.key)).map((header: any) => [header.key, header.value]));
        if (req.body?.mode === "raw") {
          try { test.body = JSON.parse(req.body.raw); }
          catch { warnings.add("A non-JSON raw body requires manual setup."); }
        } else if (["urlencoded","formdata"].includes(req.body?.mode)) {
          const fields = req.body[req.body.mode] || [];
          test.form = Object.fromEntries(fields.filter((entry: any) => !entry.disabled && entry.type !== "file").map((entry: any) => [entry.key, entry.value]));
          if (fields.some((entry: any) => entry.type === "file")) warnings.add("File uploads require manual setup.");
        } else if (req.body) warnings.add("An unsupported Postman body requires manual setup.");
        cases.push(test);
      }
    }
    visit(collection.item);
  }

  if (format === "curl") {
    const tokens = source.trim().match(/"(?:\\.|[^"\\])*"|'[^']*'|[^\s]+/g) || [];
    if (tokens.shift() !== "curl" || /[`\n\r]/.test(source)) throw new CommercialError(400,"Use a single literal cURL command.");
    const value = (token: string | undefined) => {
      if (!token) throw new CommercialError(400,"cURL option requires a value.");
      if (token.endsWith('"') && token.startsWith('"')) return JSON.parse(token) as string;
      return token.replace(/^'|'$/g,"");
    };
    let method: Method = "GET";
    let url = "";
    let body: unknown;
    const headers: Record<string,string> = {};
    for (const token of tokens.slice()) {
      if (!tokens.length) break;
      const flag = tokens.shift();
      if (flag === "-X" || flag === "--request") {
        const requested = value(tokens.shift()).toUpperCase();
        if (!supports(requested)) throw new CommercialError(400,"Unsupported HTTP method.");
        method = requested;
      } else if (flag === "-H" || flag === "--header") {
        const header = value(tokens.shift());
        const separator = header.indexOf(":");
        if (separator < 1) throw new CommercialError(400,"Invalid cURL header.");
        const key = header.slice(0,separator);
        if (/authorization|cookie|api[-_]?key/i.test(key)) warnings.add("Credential headers were omitted. Use a credential reference.");
        else headers[key] = header.slice(separator+1).trim();
      } else if (flag === "--data" || flag === "--data-raw" || flag === "-d") {
        body = JSON.parse(value(tokens.shift()));
        if (!source.includes("-X ") && !source.includes("--request ")) method = "POST";
      } else if (flag && !flag.startsWith("-") && !url) url = value(flag);
      else throw new CommercialError(400,`Unsupported cURL option ${token.slice(0,50)}.`);
    }
    if (!/^https?:\/\//.test(url)) throw new CommercialError(400, "cURL requires an HTTP(S) URL.");
    warnings.add("The selected environment supplies the origin. Review the proposed HTTP 200 assertion.");
    const test = sample("Imported request",method,relative(url));
    test.headers = headers;
    if (body !== undefined) test.body = body as ApiCase["body"];
    cases.push(test);
  }

  if (!cases.length || cases.length > 100) throw new CommercialError(400, "Import between 1 and 100 supported requests.");
  return { cases: cases.map((test) => apiCaseSchema.parse(test)), warnings: [...warnings] };
}
