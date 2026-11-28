// An image asset is also navigable by URL: parse, reject executable/linked content, and serve with a sandbox CSP.
import {SaxesParser} from 'saxes';
export function inspectLiteratureSvg(bytes){
 const parser=new SaxesParser({xmlns:true});let root,metadataDepth=0;
 const invalid=()=>{throw Error('请选择独立的静态 SVG 图片。');};
 parser.on('doctype',invalid);parser.on('processinginstruction',invalid);parser.on('error',invalid);
 parser.on('opentag',n=>{
  if(!root){if(n.local!=='svg'||n.uri!=='http://www.w3.org/2000/svg')invalid();root=Object.fromEntries(Object.values(n.attributes).map(a=>[a.name,a.value]));}
  if(n.local==='metadata'&&n.uri==='http://www.w3.org/2000/svg'||metadataDepth)metadataDepth++;
  if((!metadataDepth&&n.uri!=='http://www.w3.org/2000/svg')||/^(?:script|foreignObject|animate.*|set|discard)$/i.test(n.local))invalid();
  for(const a of Object.values(n.attributes)){
   const embedded=n.local==='image'&&/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=\s]+$/i.test(a.value);
   if(/^on/i.test(a.local)||a.local==='href'&&!a.value.startsWith('#')&&!embedded)invalid();
  }
 });
 parser.on('closetag',()=>{if(metadataDepth)metadataDepth--;});
 parser.write(new TextDecoder('utf-8',{fatal:true}).decode(bytes)).close();if(!root)invalid();
 const vb=(root.viewBox||'').trim().split(/[\s,]+/).map(Number);
 const len=v=>{const m=/^([+]?(?:\d+(?:\.\d*)?|\.\d+))(px|in|pt|pc|cm|mm)?$/.exec(v||'');return m?Number(m[1])*({in:96,pt:96/72,pc:16,cm:96/2.54,mm:96/25.4,px:1}[m[2]||'px']):0;};
 const ratio=vb.length===4&&vb[2]>0&&vb[3]>0?vb[2]/vb[3]:0;
 const w=len(root.width),h=len(root.height),width=w||(ratio?(h||vb[3])*ratio:300),height=h||(ratio?width/ratio:150);
 if(!(width>0&&height>0&&Number.isFinite(width)&&Number.isFinite(height)))invalid();
 return {width,height,pageCount:1};
}
