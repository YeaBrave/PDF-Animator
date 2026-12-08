import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseVersion,isNewerVersion,inspectRelease,createUpdateChecker,releaseEndpoint} from '../server/update-check.mjs';
const release=(tag='v0.7.0')=>({tag_name:tag,html_url:'https://github.com/YeaBrave/PDF-Animator/releases/tag/'+encodeURIComponent(tag),draft:false,prerelease:false});
test('stable semver comparisons and trusted release URLs',()=>{
 assert.deepEqual(parseVersion('v0.6.0'),[0,6,0]);assert.equal(parseVersion('v0.6.0-beta'),null);
 assert(isNewerVersion('v0.10.0','0.6.0'));assert(!isNewerVersion('v0.5.0','0.6.0'));assert(!isNewerVersion('v0.6.0','0.6.0'));
 assert.equal(inspectRelease(release(),'0.6.0').status,'available');assert.equal(inspectRelease(release('v0.5.0'),'0.6.0').status,'current');
 for(const r of [{...release(),draft:true},{...release(),prerelease:true},{...release(),html_url:'https://evil.example/install'},{...release(),tag_name:'v00.7.0'}])assert.throws(()=>inspectRelease(r,'0.6.0'));
});
test('startup checks stay non-blocking on offline and coalesce/cache requests',async()=>{
 let n=0;const c=createUpdateChecker('0.6.0',{fetchRelease:async(url,opts)=>{n++;assert.equal(url,releaseEndpoint);assert(!('Authorization' in opts.headers));return {ok:true,text:async()=>JSON.stringify(release())};}});
 const [a,b]=await Promise.all([c(),c()]);assert.deepEqual(a,b);assert.equal(n,1);await c();assert.equal(n,1);await c(true);assert.equal(n,2);
 const offline=createUpdateChecker('0.6.0',{fetchRelease:async()=>{throw Error('offline');}});assert.equal((await offline()).status,'offline');
 const redirect=createUpdateChecker('0.6.0',{fetchRelease:async()=>({ok:true,text:async()=>JSON.stringify({...release(),html_url:'http://github.com/YeaBrave/PDF-Animator'})})});assert.equal((await redirect()).status,'offline');
});

test('rate-limited API falls back to bounded official HEAD redirects',async()=>{
 const calls=[];
 const checker=createUpdateChecker('0.6.0',{fetchRelease:async(url,opts)=>{
  calls.push({url,method:opts.method??'GET'});assert(!opts.headers.Authorization);
  if(url===releaseEndpoint)return {ok:false,status:403};
  assert.equal(opts.method,'HEAD');assert.equal(opts.redirect,'manual');
  if(url.endsWith('/latest'))return {status:302,headers:new Headers({location:'/YeaBrave/PDF-Animator/releases/tag/v0.7.0'})};
  return {status:200};
 }});
 const value=await checker();assert.equal(value.status,'available');assert.equal(value.latestVersion,'0.7.0');assert.equal(calls.length,3);
 assert.equal(value.releaseUrl,'https://github.com/YeaBrave/PDF-Animator/releases/tag/v0.7.0');
});

test('fallback never follows nonofficial hosts, credentials, queries, unstable tags, or long chains',async()=>{
 for(const location of ['https://evil.example/update','http://github.com/YeaBrave/PDF-Animator/releases/tag/v0.7.0','https://github.com/another/repo/releases/tag/v0.7.0','https://name:password@github.com/YeaBrave/PDF-Animator/releases/tag/v0.7.0','https://github.com/YeaBrave/PDF-Animator/releases/tag/v0.7.0?token=abc','/YeaBrave/PDF-Animator/releases/tag/v0.7.0-beta']){
  let heads=0;const checker=createUpdateChecker('0.6.0',{fetchRelease:async(url,opts)=>{if(url===releaseEndpoint)return {ok:false,status:403};heads++;return {status:302,headers:new Headers({location})};}});
  assert.equal((await checker()).status,'offline',location);assert.equal(heads,1,location);
 }
 let heads=0;const loop=createUpdateChecker('0.6.0',{fetchRelease:async(url)=>{if(url===releaseEndpoint)throw Error('network');heads++;return {status:302,headers:new Headers({location:'/YeaBrave/PDF-Animator/releases/latest'})};}});
 assert.equal((await loop()).status,'offline');assert.equal(heads,4);
});

test('API and HEAD fallback share one overall deadline',async()=>{
 let calls=0;const start=Date.now();
 const checker=createUpdateChecker('0.6.0',{timeout:80,fetchRelease:async(_url,options)=>{calls++;return new Promise((_,reject)=>{options.signal.addEventListener('abort',()=>reject(Error('timeout')),{once:true});});}});
 const keepAlive=setTimeout(()=>{},500);
 try{assert.equal((await checker()).status,'offline');assert.equal(calls,2);assert(Date.now()-start<250);}finally{clearTimeout(keepAlive);}
});
