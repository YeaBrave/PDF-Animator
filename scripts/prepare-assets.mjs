// Materialize locally served PDF.js assets from the version pinned in package-lock.json.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),vendor=path.join(root,'node_modules/pdfjs-dist');
for(const folder of ['public/literature-animation/pdfjs','public/pdfjs']){
 const target=path.join(root,folder);await fs.mkdir(target,{recursive:true});
 await fs.copyFile(path.join(vendor,'build/pdf.worker.min.mjs'),path.join(target,'pdf.worker.min.mjs'));
 await fs.copyFile(path.join(vendor,'LICENSE'),path.join(target,'LICENSE'));
 for(const name of ['cmaps','standard_fonts','wasm'])await fs.cp(path.join(vendor,name),path.join(target,name),{recursive:true});
}
console.log('PDF.js worker, character maps, fonts and licenses are ready.');
