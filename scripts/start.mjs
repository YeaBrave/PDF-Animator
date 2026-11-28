// Cross-platform production launcher.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
process.env.NODE_ENV='production';
const {createAppServer}=await import('../server/index.mjs');
const root=fileURLToPath(new URL('../',import.meta.url));
const app=await createAppServer({root,port:Number(process.env.PORT)||5201,finalDataDir:path.join(root,'.literature-final-data')});
console.log('PDF Animator: '+app.url);
let stopping=false;
for(const event of ['SIGINT','SIGTERM'])process.once(event,async()=>{if(stopping)return;stopping=true;await app.close();process.exit(0);});
