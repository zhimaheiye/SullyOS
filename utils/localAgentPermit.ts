/** PUBLIC_APPROVED (read-only handoff; not yet migrated). Exact, ephemeral main-API request permission; never a purpose-string bypass. */
export interface LocalAgentPermit { readonly opaque: unique symbol }
const permits = new WeakMap<object, {url:string; body:string; signal:AbortSignal; valid:()=>void; bound:boolean}>();
const marker = Symbol('local-agent-main-api');
export async function withLocalAgentPermit<T>(url:string, body:string, signal:AbortSignal, valid:()=>void, run:(permit:LocalAgentPermit)=>Promise<T>):Promise<T> {
  valid(); signal.throwIfAborted();
  const permit={} as LocalAgentPermit;
  permits.set(permit,{url,body,signal,valid,bound:false});
  try { return await run(permit); } finally { permits.delete(permit); }
}
export function checkLocalAgentPermit(permit:LocalAgentPermit|undefined,url:string,body:string):boolean {
  if(!permit)return false;
  const item=permits.get(permit);
  if(!item || item.url!==url || item.body!==body)throw Error('本次委托请求许可无效');
  item.signal.throwIfAborted(); item.valid(); return true;
}
export function bindLocalAgentPermit(url:string,options:RequestInit,permit?:LocalAgentPermit):RequestInit {
  if(!permit)return options;
  checkLocalAgentPermit(permit,url,String(options.body));
  const item=permits.get(permit)!;
  if(item.bound || item.signal!==options.signal)throw Error('本次委托请求许可已使用');
  item.bound=true; return {...options,[marker]:permit} as RequestInit;
}
export function isLocalAgentRequest(url:string,options?:RequestInit):boolean {
  const permit=options && (options as any)[marker];
  return !!permit && checkLocalAgentPermit(permit,url,String(options?.body)) && !options?.signal?.aborted;
}
