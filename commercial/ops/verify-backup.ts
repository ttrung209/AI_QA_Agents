import { lstat, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Read-only verification of an already-created backup. No migration or restore is performed. */
export async function verifyBackup(directory:string){
  const base=resolve(directory);
  const database=resolve(base,"workspace.sqlite");
  const dbInfo=await lstat(database);
  if(!dbInfo.isFile()||dbInfo.isSymbolicLink())throw new Error("Backup database must be a regular file.");
  const connection=new DatabaseSync(database,{readOnly:true});
  let referenced=0, bytes=0;
  const digest=createHash("sha256");
  try{
    if(connection.prepare("PRAGMA integrity_check").get()?.integrity_check!=="ok")throw new Error("Database integrity check failed.");
    if(connection.prepare("PRAGMA foreign_key_check").get())throw new Error("Database foreign-key check failed.");
    const active=connection.prepare("SELECT COUNT(*) count FROM runs WHERE status='Running'").get()?.count;
    if(active!==0)throw new Error("Backup contains active runs; quiesce the worker and repeat.");
    for(const run of connection.prepare("SELECT id,results FROM runs ORDER BY id").iterate()){
      if(typeof run.id!=="string"||!(/^[a-zA-Z0-9_-]+$/.test(run.id)))throw new Error("Unsafe run ID in backup.");
      const results=JSON.parse(String(run.results));
      if(!Array.isArray(results))throw new Error("Malformed result history.");
      for(const result of results)for(const name of [result.artifact,result.trace]){
        if(name===undefined||name===null)continue;
        if(typeof name!=="string"||!(/^[\w-]+\.(png|zip)$/.test(name)))throw new Error("Unsafe evidence reference.");
        const folder=resolve(base,"artifacts",run.id);
        for(const path of [resolve(base,"artifacts"),folder]){
          const info=await lstat(path);
          if(!info.isDirectory()||info.isSymbolicLink())throw new Error("Evidence directory is not a regular directory.");
        }
        const path=resolve(folder,name),info=await lstat(path);
        if(!info.isFile()||info.isSymbolicLink()||info.size<=0||info.size>32_000_000)throw new Error("Evidence file is missing, empty or unsupported.");
        const content=await readFile(path);
        digest.update(JSON.stringify([run.id,name,createHash("sha256").update(content).digest("hex")]));
        bytes+=content.byteLength;referenced++;
      }
    }
    const counts=Object.fromEntries(["projects","runs","reports","defects"].map(table=>[table,connection.prepare("SELECT COUNT(*) count FROM "+table).get()?.count]));
    return {integrity:"ok",schemaVersion:connection.prepare("PRAGMA user_version").get()?.user_version,counts,referencedArtifacts:referenced,artifactBytes:bytes,artifactDigest:digest.digest("hex")};
  }finally{connection.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===resolve("commercial/ops/verify-backup.ts")){
  const target=process.argv[2];
  if(!target){console.error("Usage: node --import tsx commercial/ops/verify-backup.ts BACKUP_DIRECTORY");process.exitCode=1;}
  else void verifyBackup(target).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error("Backup validation failed. Do not deploy or restore from this copy until investigated.");process.exitCode=1;});
}
