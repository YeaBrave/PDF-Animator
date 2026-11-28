const base='/api/final-literature';
let session:Promise<string>|undefined;

async function sessionToken():Promise<string>{
 session??=(async()=>{
  const response=await fetch('/api/session',{cache:'no-store'});
  if(!response.ok)throw Error('本地服务未就绪，请刷新后重试。');
  const {token}=await response.json() as {token?:unknown};
  if(typeof token!=='string'||!token)throw Error('本地服务会话无效，请刷新后重试。');
  return token;
 })().catch(error=>{session=undefined;throw error;});
 return session;
}

export async function request<T>(path:string,init:RequestInit={}):Promise<T>{
 const headers=new Headers(init.headers);
 const mutating=Boolean(init.method&&init.method!=='GET');
 if(mutating)headers.set('x-pdf2video-token',await sessionToken());
 const send=()=>fetch(base+path,{...init,headers,cache:'no-store'});
 let response=await send();
 if(mutating&&response.status===403){
  session=undefined;
  headers.set('x-pdf2video-token',await sessionToken());
  response=await send();
 }
 if(!response.ok){
  const value=await response.json().catch(()=>null) as {error?:string;message?:string}|null;
  throw Error(value?.error||value?.message||`本地服务请求失败（${response.status}），请重试。`);
 }
 return response.status===204?undefined as T:await response.json() as T;
}

export function json(method:'POST'|'PUT',value:unknown):RequestInit{
 return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify(value)};
}
