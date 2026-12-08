const repository='https://github.com/YeaBrave/PDF-Animator';
export const releaseEndpoint='https://api.github.com/repos/YeaBrave/PDF-Animator/releases/latest';
export function parseVersion(value){
 if(typeof value!=='string')return null;
 const m=/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
 if(!m)return null;const v=m.slice(1).map(Number);return v.every(Number.isSafeInteger)?v:null;
}
export function isNewerVersion(value,current){const a=parseVersion(value),b=parseVersion(current);if(!a||!b)return false;for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;}
export function inspectRelease(input,currentVersion){
 if(!parseVersion(currentVersion))throw Error('Invalid application version');
 if(!input||typeof input!=='object'||input.draft||input.prerelease||!parseVersion(input.tag_name))throw Error('Not a stable release');
 const tag=input.tag_name;
 const releaseUrl=repository+'/releases/tag/'+encodeURIComponent(tag);
 if(input.html_url!==releaseUrl)throw Error('Untrusted release location');
 // Web installations update from the documented source procedure, never from an arbitrary executable URL.
 return {version:currentVersion,latestVersion:tag.replace(/^v/,''),status:isNewerVersion(tag,currentVersion)?'available':'current',releaseUrl,guideUrl:repository+'/blob/main/docs/INSTALL.md#web',checkedAt:new Date().toISOString()};
}
const latestPage=repository+'/releases/latest';
function trustedReleasePage(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.hostname!=='github.com'||url.port||url.username||url.password||url.search||url.hash)throw Error('Untrusted update redirect');
 const prefix='/YeaBrave/PDF-Animator/releases/tag/';
 if(url.pathname!=='/YeaBrave/PDF-Animator/releases/latest'&&!(url.pathname.startsWith(prefix)&&parseVersion(url.pathname.slice(prefix.length))))throw Error('Untrusted update redirect');
 return url;
}
async function inspectLatestPage(currentVersion,fetchRelease,deadline){
 let url=trustedReleasePage(latestPage);
 for(let hops=0;hops<=3;hops++){
  const remaining=deadline-Date.now();if(remaining<=0)throw Error('Update check timed out');
  const response=await fetchRelease(url.href,{method:'HEAD',headers:{Accept:'text/html','User-Agent':'PDF-Animator/'+currentVersion},signal:AbortSignal.timeout(remaining),redirect:'manual'});
  if([301,302,303,307,308].includes(response.status)){
   if(hops===3)throw Error('Too many update redirects');
   const location=response.headers.get('location');if(!location)throw Error('Missing update redirect');
   url=trustedReleasePage(new URL(location,url).href);continue;
  }
  if(response.status!==200)throw Error('Update page unavailable');
  const prefix='/YeaBrave/PDF-Animator/releases/tag/';if(!url.pathname.startsWith(prefix))throw Error('No stable release tag');
  const tag=url.pathname.slice(prefix.length);
  return inspectRelease({tag_name:tag,html_url:url.href,draft:false,prerelease:false},currentVersion);
 }
 throw Error('Update page unavailable');
}
export function createUpdateChecker(currentVersion,{fetchRelease=fetch,now=Date.now,timeout=8000}={}){
 let cached,pending;
 return async function check(force=false){
  if(pending)return pending;
  if(!force&&cached&&now()-cached.at<10*60*1000)return cached.value;
  pending=(async()=>{
   let value;const deadline=Date.now()+timeout;
   try{
    const response=await fetchRelease(releaseEndpoint,{headers:{Accept:'application/vnd.github+json','User-Agent':'PDF-Animator/'+currentVersion},signal:AbortSignal.timeout(Math.max(1,Math.min(3500,Math.floor(timeout/2)))),redirect:'error'});
    if(!response.ok)throw Error('Update check failed');
    const text=await response.text();if(Buffer.byteLength(text)>2*1024*1024)throw Error('Release response too large');
    value=inspectRelease(JSON.parse(text),currentVersion);
   }catch{
    try{value=await inspectLatestPage(currentVersion,fetchRelease,deadline);}
    catch{value={version:currentVersion,status:'offline',releaseUrl:latestPage,guideUrl:repository+'/blob/main/docs/INSTALL.md#web',checkedAt:new Date().toISOString()};}
   }
   cached={at:now(),value};return value;
  })().finally(()=>{pending=undefined;});
  return pending;
 };
}
