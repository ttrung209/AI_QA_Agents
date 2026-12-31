/** Apply only forward-moving snapshots. A delayed poll must never resurrect a completed job. */
export function mergeDraftJob<T extends {id:string;created:number;status:string}>(previous:T|null,incoming:T|null):T|null {
 if(!incoming)return previous;
 if(!previous)return incoming;
 if(incoming.created<previous.created)return previous;
 if(incoming.id===previous.id){
  const rank:Record<string,number>={queued:0,generating:1,validating:2,completed:3,failed:3};
  if(['completed','failed'].includes(previous.status)&&incoming.status!==previous.status)return previous;
  if((rank[incoming.status]??-1)<(rank[previous.status]??-1))return previous;
 }
 return incoming;
}
