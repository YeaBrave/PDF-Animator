import type { HighlightRect } from './literature.mjs';
type Paint={color:string;opacity:number};
export type EditorMark = Paint & (
 | {kind:'highlight'} | {kind:'spotlight';feather?:number} | {kind:'underline'|'box';thickness:number}
 | {kind:'arrow';thickness:number;flipX:boolean;flipY:boolean}
 | {kind:'text';text:string;fontScale?:number;strokeColor?:string;strokeWidth?:number} | {kind:'number';number:number});
export const DEFAULT_EDITOR_MARKS={
 highlight:{kind:'highlight',color:'#ffe14c',opacity:38},
 underline:{kind:'underline',color:'#ef4444',opacity:85,thickness:3},
 box:{kind:'box',color:'#ef4444',opacity:100,thickness:3},
 arrow:{kind:'arrow',color:'#ef4444',opacity:100,thickness:4,flipX:false,flipY:false},
 text:{kind:'text',color:'#df3f3f',opacity:100,text:'文字'},
 spotlight:{kind:'spotlight',color:'#000000',opacity:52},
 number:{kind:'number',color:'#ef4444',opacity:100,number:1},
} as const;
export function legacyEditorMark(opacity:'weak'|'medium'|'strong'='medium'):EditorMark{return {...DEFAULT_EDITOR_MARKS.highlight,opacity:{weak:22,medium:38,strong:55}[opacity]};}
export function normalizeEditorMark(input:unknown):EditorMark{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('文献标记格式无效');
 const value=input as Record<string,unknown>,kind=value.kind;
 if(typeof kind!=='string'||!Object.prototype.hasOwnProperty.call(DEFAULT_EDITOR_MARKS,kind))throw Error('文献标记类型无效');
 const allowed=Object.keys(DEFAULT_EDITOR_MARKS[kind as keyof typeof DEFAULT_EDITOR_MARKS]);
 const optional=kind==='text'?['fontScale','strokeColor','strokeWidth']:kind==='spotlight'?['feather']:[];
 if(allowed.some(k=>!Object.prototype.hasOwnProperty.call(value,k))||Object.keys(value).some(k=>!allowed.includes(k)&&!optional.includes(k)))throw Error('文献标记字段无效');
 const {opacity,color,thickness,text,number,flipX,flipY}=value;
 if(typeof color!=='string'||color.length!==7||!/^#[\da-f]{6}$/i.test(color))throw Error('文献标记颜色无效');
 if(typeof opacity!=='number'||!Number.isInteger(opacity)||opacity<0||opacity>100)throw Error('文献标记不透明度须为0至100的整数');
 const paint={color:color.toLowerCase(),opacity};
 const numeric=(key:string,lo:number,hi:number)=>{const v=value[key];if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error('标注参数超出范围');return v;};
 if(kind==='highlight')return {...paint,kind};
 if(kind==='spotlight')return {...paint,kind,...(value.feather===undefined?{}:{feather:numeric('feather',0,40)})};
 if(kind==='text'){if(typeof text!=='string'||!text.trim()||Array.from(text).length>200||/[\u0000-\u001f]/.test(text))throw Error('标注文字须为1至200个字符');const stroke=value.strokeColor;if(stroke!==undefined&&(typeof stroke!=='string'||!/^#[\da-f]{6}$/i.test(stroke)))throw Error('文字描边颜色无效');
 return {...paint,kind,text,...(value.fontScale===undefined?{}:{fontScale:numeric('fontScale',.25,4)}),...(value.strokeWidth===undefined?{}:{strokeWidth:numeric('strokeWidth',0,12)}),...(typeof stroke==='string'?{strokeColor:stroke.toLowerCase()}:{})};}
 if(kind==='number'){if(typeof number!=='number'||!Number.isSafeInteger(number)||number<1||number>999999)throw Error('标注序号无效');return {...paint,kind,number};}
 if(typeof thickness!=='number'||!Number.isInteger(thickness)||thickness<1||thickness>12)throw Error('文献下划线粗细须为1至12的整数');
 if(kind==='arrow'){if(typeof flipX!=='boolean'||typeof flipY!=='boolean')throw Error('标注箭头方向无效');return {...paint,kind,thickness,flipX,flipY};}
 return {...paint,kind:kind as 'underline'|'box',thickness};
}
export function editorMarkRect(rect:HighlightRect,mark:EditorMark):HighlightRect{
 if(mark.kind!=='underline')return rect;const bottom=Math.min(1,rect.y+rect.height),height=Math.min(mark.thickness/1000,bottom-rect.y);
 return {x:rect.x,y:bottom-height,width:Math.min(rect.width,1-rect.x),height};
}
type Layer={rect:HighlightRect;mark:EditorMark;progress?:number};
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function markSvgMarkup(input:Layer[],ratio:number,prefix=''){
 const layers:Layer[]=input.map(l=>({...l,mark:normalizeEditorMark(l.mark),progress:Math.max(0,Math.min(1,Number(l.progress??1)))}));
 const key=prefix.replace(/[^a-zA-Z0-9_-]/g,'');
 const W=1000*ratio,H=1000;
 const boxes=(v:Layer)=>({x:v.rect.x*W,y:v.rect.y*H,w:v.rect.width*W,h:v.rect.height*H});
 const svg=layers.map(layer=>{
  const {mark:m}=layer,{x,y,w,h}=boxes(layer),fill=m.color;
  if(m.kind==='spotlight'||m.kind==='highlight'||m.kind==='underline')return '';
  let s='';
  if(m.kind==='box')s='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="'+fill+'" stroke-width="'+m.thickness+'"/>';
  if(m.kind==='arrow'){
   const x1=x+(m.flipX?w:0),x2=x+(m.flipX?0:w),y1=y+(m.flipY?h:0),y2=y+(m.flipY?0:h);
   const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len,ah=Math.min(len*.5,Math.max(13,m.thickness*4.5)),aw=ah*.45;
   const bx=x2-ux*ah,by=y2-uy*ah;
   s='<path d="M '+x1+' '+y1+' L '+(bx+ux*m.thickness*.5)+' '+(by+uy*m.thickness*.5)+'" stroke="'+fill+'" stroke-width="'+m.thickness+'" stroke-linecap="round"/><path d="M '+x2+' '+y2+' L '+(bx-uy*aw)+' '+(by+ux*aw)+' L '+(bx+uy*aw)+' '+(by-ux*aw)+' Z" fill="'+fill+'"/>';
  }
  if(m.kind==='text'){
   const units=Array.from(m.text).reduce((n,c)=>n+(c.codePointAt(0)!>255?1:.62),0);const size=Math.min(h*.83,w/Math.max(.65,units))*(m.fontScale??1);
   s='<text x="'+x+'" y="'+(y+(h-size)*.5+size*.83)+'" font-size="'+size+'" fill="'+fill+'" stroke="'+(m.strokeColor??'#ffffff')+'" stroke-width="'+(m.strokeWidth??0)+'" paint-order="stroke fill" stroke-linejoin="round">'+esc(m.text)+'</text>';
  }
  if(m.kind==='number'){
   const r=Math.min(w,h)/2,cx=x+w/2,cy=y+h/2,size=Math.min(r*1.24,r*2.2/String(m.number).length);
   s='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+fill+'"/><text x="'+cx+'" y="'+(cy+size*.35)+'" text-anchor="middle" font-size="'+size+'" font-weight="bold" fill="white">'+m.number+'</text>';
  }
  return '<g opacity="'+m.opacity/100*(layer.progress??1)+'">'+s+'</g>';
 }).join('');
 const spots=layers.filter((l):l is Layer&{mark:Extract<EditorMark,{kind:'spotlight'}>}=>l.mark.kind==='spotlight'&&(l.progress??1)>0),first=spots[0];
 const radii=spots.map(v=>v.mark.feather??12);
 const filters=radii.map((v,i)=>v?'<filter id="f'+i+'" filterUnits="userSpaceOnUse" x="-'+3*v+'" y="-'+3*v+'" width="'+(W+6*v)+'" height="'+(H+6*v)+'"><feGaussianBlur stdDeviation="'+v*.45+'"/></filter>':'').join('');
 const holes=spots.map((v,i)=>{const {x,y,w,h}=boxes(v);return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="black" opacity="'+(v.progress??1)+'"'+(radii[i]?' filter="url(#f'+i+')"':'')+'/>';}).join('');
 const shade=first?'<defs>'+filters+'<mask id="cut"><rect width="100%" height="100%" fill="white"/>'+holes+'</mask></defs><rect width="100%" height="100%" fill="'+first.mark.color+'" opacity="'+first.mark.opacity/100*(first.progress??1)+'" mask="url(#cut)"/>':'';
 return '<svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' 1000" preserveAspectRatio="none" font-family="system-ui,sans-serif">'+(shade+svg).replace(/(id="|url\(#)(cut|f\d+)(?=["\)])/g,(_,lead,id)=>lead+key+id)+'</svg>';
}

export function markSvg(layers:Layer[],ratio:number){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markSvgMarkup(layers,ratio));}
