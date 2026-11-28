// Rebuild the offline composition and its validation contract from the same editor sources.
import {bundle} from '@remotion/bundler';
import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const parent=path.join(root,'runtime/literature-animation/payloads');
const target=path.join(parent,'layout-v4');
const stage=path.join(parent,'.build-'+randomUUID());
const old=path.join(parent,'.previous-'+randomUUID());
const hash=b=>createHash('sha256').update(b).digest('hex');
await fs.mkdir(stage,{recursive:true});
try{
 await build({stdin:{contents:"export * from './web/features/literature-animation/core/shared/literature-v3.mjs'; export * from './web/features/literature-animation/core/shared/frame.mjs';",resolveDir:root},bundle:true,platform:'node',format:'cjs',target:'node22',outfile:path.join(stage,'contract.cjs'),logLevel:'warning'});
 const contract=createRequire(import.meta.url)(path.join(stage,'contract.cjs'));
 assert.equal(contract.getEditorFps(),60);
 for(const name of ['buildEditorProps','normalizeEditorProject','resolveEditorMark','resolveLiteratureFrame'])assert.equal(typeof contract[name],'function');
 await bundle({entryPoint:path.join(root,'web/features/literature-animation/render-entry.tsx'),rootDir:root,outDir:path.join(stage,'bundle'),publicDir:path.join(root,'public'),enableCaching:false,onProgress:p=>{if(p===100)console.log('Composition bundled.');}});
 const files=[];
 async function visit(dir){
  for(const e of await fs.readdir(dir,{withFileTypes:true})){
   const file=path.join(dir,e.name);if(e.isDirectory())await visit(file);
   else if(e.isFile()){const b=await fs.readFile(file);files.push({path:path.relative(stage,file).split(path.sep).join('/'),bytes:b.length,sha256:hash(b)});}
   else throw Error('Unexpected runtime entry: '+file);
  }
 }
 await visit(stage);files.sort((a,b)=>a.path.localeCompare(b.path));
 const manifest=JSON.stringify({schema:1,version:'layout-v4',files},null,2)+'\n';
 await fs.writeFile(path.join(stage,'manifest.json'),manifest);
 let prior=false;
 try{await fs.rename(target,old);prior=true;}catch(e){if(e.code!=='ENOENT')throw e;}
 try{await fs.rename(stage,target);}catch(e){if(prior)await fs.rename(old,target);throw e;}
 const server=path.join(root,'server/final-literature.mjs');
 const workerHash=hash(await fs.readFile(path.join(root,'runtime/literature-animation/worker.mjs')));
 let s=await fs.readFile(server,'utf8');
 assert.match(s,/const workerDigest='[a-f0-9]{64}';/);assert.match(s,/const manifestDigest='[a-f0-9]{64}';/);
 s=s.replace(/const workerDigest='[a-f0-9]{64}';/,"const workerDigest='"+workerHash+"';").replace(/const manifestDigest='[a-f0-9]{64}';/,"const manifestDigest='"+hash(manifest)+"';");
 await fs.writeFile(server,s);
 if(prior)await fs.rm(old,{recursive:true});
 console.log('PASS: offline contract + composition ('+files.length+' files), manifest and worker digests bound.');
}catch(e){await fs.rm(stage,{recursive:true,force:true});throw e;}
