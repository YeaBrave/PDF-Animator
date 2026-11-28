// Render after compositing the papers: aperture geometry follows the original animated page, not the window.
import type {EditorMark} from '../../../shared/literature-marks.ts';
import type {RevealRect, RevealPage} from '../ReferenceReveal/motion.ts';
export type Spot={rect:RevealRect;mark:Extract<EditorMark,{kind:'spotlight'}>;progress:number};
type Pose=Pick<RevealPage,'x'|'y'|'width'|'height'|'rotation'>;
export function canvasSpotSvg(width:number,height:number,pose:Pose,lights:Spot[],opacity:number,scope:string){
 if(!lights.length||!(opacity>0)||width<=0||height<=0)return '';
 const id='light'+scope.replace(/[^a-zA-Z0-9_-]/g,''),ink=lights[0].mark;
 if(!/^#[0-9a-f]{6}$/i.test(ink.color))return '';
 const pw=pose.width,ph=pose.height,cx=pose.x+pw/2,cy=pose.y+ph/2;
 const node=(s:Spot,i:number)=>{const r=s.rect,f=(s.mark.feather??12)*ph/1000*.45,filter=id+'f'+i;return (f>0?'<defs><filter id="'+filter+'" filterUnits="userSpaceOnUse" x="'+(-3*f)+'" y="'+(-3*f)+'" width="'+(pw+6*f)+'" height="'+(ph+6*f)+'"><feGaussianBlur stdDeviation="'+f+'"/></filter></defs>':'')+'<rect x="'+r.x*pw+'" y="'+r.y*ph+'" width="'+r.width*pw+'" height="'+r.height*ph+'" fill="black" opacity="'+s.progress+'"'+(f>0?' filter="url(#'+filter+')"':'')+'/>';};
 return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none"><defs><mask id="'+id+'" maskUnits="userSpaceOnUse" x="0" y="0" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="white"/><g transform="translate('+cx+' '+cy+') rotate('+pose.rotation+') translate('+(-pw/2)+' '+(-ph/2)+')">'+lights.map(node).join('')+'</g></mask></defs><rect width="100%" height="100%" fill="'+ink.color+'" opacity="'+Math.max(0,Math.min(1,ink.opacity/100*opacity))+'" mask="url(#'+id+')"/></svg>';
}
export function visibleSpotPage(cues:readonly {page:number}[],windows:readonly {start:number;end:number}[],t:number,exitStart=Infinity,lastFrameTime=Infinity){
 let n=windows.length-1;while(n>=0&&windows[n].start>t)n--;if(n<0)return [];
 const page=cues[n].page,d=.25,into=t-windows[n].start,next=windows[n+1],prev=cues[n-1];
 let opacity=1;if(prev&&prev.page!==page)opacity=Math.min(opacity,into/d);
 if(next&&cues[n+1].page!==page)opacity=Math.min(opacity,(next.start-t)/d);
 if(t>=exitStart){const span=Math.min(d,lastFrameTime-exitStart);opacity=Math.min(opacity,span<=1e-8?0:1-(t-exitStart)/span);}
 const k=Math.max(0,Math.min(1,opacity));return k>1e-8?[{page,opacity:k*k*(3-2*k)}]:[];
}
