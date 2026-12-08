import {clamp,quint,ratioFor,type PresetSpec,type PresetScene,type RevealProps,type RevealPage} from './shared.ts';

const poses:Record<string,number>={
 '00002370':0,'00006144':1,'00007092':2,'00007809':3,'00003381':4,'00005352':5,
 '00011436':6,'00000651':7,'00002592':8,'00001458':9,'00006249':10,'00006690':11,'00010578':12,
};

type Place={cx:number;cy:number;width:number;maxHeight:number;angle:number};
function place(style:number,i:number,n:number):Place{
 const u=i/Math.max(1,n-1),v=u-.5,side=i%2?1:-1,level=Math.ceil(i/2);
 if(style===0)return {cx:960+(i?side*level*29:0),cy:535+level*5,width:700,maxHeight:960,angle:i?side*level*2.2:0};
 if(style===1||style===2){const s=style===1?1:-1;return {cx:(style===1?610:1310)+s*v*340,cy:530+v*180,width:600,maxHeight:880,angle:(style===1?-10:10)+v*18};}
 if(style===3){const g=Math.floor(i/5),k=i%5;return {cx:540+g*365+k*20,cy:490+g*85+k*12,width:620-g*60,maxHeight:880-g*85,angle:-12+g*8+k*1.8};}
 if(style===4)return {cx:155+(i%5)*401+(Math.floor(i/5)%2)*34,cy:100+Math.floor(i/5)*425,width:356,maxHeight:535,angle:[-3,2,0,-2,4][i%5]};
 if(style===5)return {cx:160+(i%5)*385+(Math.floor(i/5)%2)*65,cy:75+Math.floor(i/5)*460,width:427,maxHeight:615,angle:[-7,-3,4,-5,6][i%5]};
 if(style===6)return {cx:275+Math.floor(i/5)*420,cy:60+(i%5)*230,width:364,maxHeight:515,angle:Math.floor(i/5)*2-3};
 if(style===7){const a=(i*137.507)*Math.PI/180,r= i?310+Math.sqrt(i/(n-1))*470:0;return {cx:960+Math.cos(a)*r,cy:530+Math.sin(a)*r*.64,width:i?355:594,maxHeight:i?540:835,angle:i?Math.sin(a)*19:0};}
 if(style===8)return {cx:190+(i%5)*385+(Math.floor(i/5)%2)*78,cy:165+Math.floor(i/5)*389,width:460,maxHeight:630,angle:[-13,7,-4,12,-8][i%5]+Math.floor(i/5)*2};
 if(style===9){
  if(!i)return {cx:960,cy:540,width:572,maxHeight:815,angle:0};
  const e=(i-1)%4,k=Math.floor((i-1)/4);
  return {cx:e===0?100:e===1?1820:360+k*390,cy:e===2?60:e===3?1020:100+k*276,width:382,maxHeight:540,angle:e===0?-15:e===1?15:(k%2?7:-7)};
 }
 if(style===10)return {cx:170+(i%5)*396,cy:170+Math.floor(i/5)*362,width:414,maxHeight:565,angle:[6,-4,2,-6,4][i%5]};
 if(style===11){if(!i)return {cx:960,cy:540,width:620,maxHeight:875,angle:0};const a=((i-1)%7)*Math.PI*2/7+.15,r=i>7?910:640;return {cx:960+Math.cos(a)*r,cy:540+Math.sin(a)*r*.60,width:338,maxHeight:488,angle:Math.sin(a)*12};}
 const g=Math.floor(i/5),k=i%5;
 return {cx:510+g*445+k*18,cy:590-g*60+k*11,width:g===1?604:462,maxHeight:g===1?850:655,angle:(g-1)*18+(k-2)*3};
}

function styleFor(spec:PresetSpec){return poses[spec.id]??0;}

export function expandedViewportLayout(source:RevealPage[],frame:{width:number;height:number},presetId:string):RevealPage[]|null{
 if(source.length<=8)return null;
 const portrait=frame.height>frame.width,style=poses[presetId]??0;
 if(portrait&&[4,5,6,8,10,11].includes(style)){
  const cols=3,rows=Math.ceil(Math.min(15,source.length)/cols);
  return source.map((p,i)=>{
   const slot=i%15,col=slot%cols,row=Math.floor(slot/cols),ratio=p.width/p.height;
   const w=Math.min(frame.width*.265,frame.height/(rows+1)*.93*ratio),h=w/ratio;
   const cx=frame.width*(.18+col*.32),cy=frame.height*((row+.65)/(rows+.3));
   return {...p,x:cx-w/2,y:cy-h/2,width:w,height:h,shadow:Math.min(12,p.shadow),rotation:p.rotation*.55};
  });
 }
 const cx=(p:RevealPage)=>p.x+p.width/2,cy=(p:RevealPage)=>p.y+p.height/2;
 const bounds=source.map(p=>{const a=p.rotation*Math.PI/180,w=Math.abs(p.width*Math.cos(a))+Math.abs(p.height*Math.sin(a)),h=Math.abs(p.width*Math.sin(a))+Math.abs(p.height*Math.cos(a));return {left:cx(p)-w/2,right:cx(p)+w/2,top:cy(p)-h/2,bottom:cy(p)+h/2};});
 const l=Math.min(...bounds.map(b=>b.left)),r=Math.max(...bounds.map(b=>b.right)),t=Math.min(...bounds.map(b=>b.top)),b=Math.max(...bounds.map(b=>b.bottom));
 const scale=Math.min(frame.width*.94/Math.max(1,r-l),frame.height*.92/Math.max(1,b-t)),x=(l+r)/2,y=(t+b)/2;
 return source.map(p=>({...p,x:frame.width/2+(cx(p)-x)*scale-p.width*scale/2,y:frame.height/2+(cy(p)-y)*scale-p.height*scale/2,width:p.width*scale,height:p.height*scale,shadow:p.shadow*scale}));
}

/** Dense document sets retain a preset-specific composition instead of cloning the rear sheet. */
export function expandedPresetScene(spec:PresetSpec,t:number,props:RevealProps,aspects:Record<number,number>):PresetScene|null{
 const ids=[...new Set((props.pages??[]).filter(p=>Number.isInteger(p)&&p>0))];
 if(ids.length<=8)return null;
 const style=styleFor(spec),slots=Math.min(15,ids.length),time=Math.max(0,Number.isFinite(t)?t:0);
 const introEnd=spec.entryEnd,exitEnd=spec.durationSeconds-1/60;
 const departure=quint((time-spec.exitStart)/Math.max(.001,exitEnd-spec.exitStart));
 const pages:RevealPage[]=ids.map((id,i)=>{
  const slot=i%slots,group=Math.floor(i/slots),p=place(style,slot,slots),ratio=ratioFor(id,props,aspects);
  const width=Math.min(p.width,p.maxHeight*ratio),height=width/ratio;
  const delay=(slots-1-slot)/Math.max(1,slots-1)*Math.min(.34,introEnd*.24);
  const q=quint((time-delay-.025)/Math.max(.2,introEnd-delay-.025));
  let dx=0,dy=0,angle=p.angle;
  if([0,1,2,3,12].includes(style)){dy=1540*(1-q);angle+=(style===12?38:4)*(1-q);}
  else if([4,5,8].includes(style))dx=2450*(1-q);
  else if([6,10].includes(style))dx=-2450*(1-q);
  else{const e=slot%4;if(e===0)dx=-2450*(1-q);if(e===1)dx=2450*(1-q);if(e===2)dy=-1780*(1-q);if(e===3)dy=1780*(1-q);angle+=((slot%2?1:-1)*12)*(1-q);}
  const exits=style%4;
  if(exits===0)dx+=2800*departure;if(exits===1)dx-=2800*departure;if(exits===2)dy-=2400*departure;if(exits===3)dy+=2400*departure;
  const offset=group?Math.min(100,group*14):0;
  return {page:id,index:i,x:p.cx-width/2+dx-offset,y:p.cy-height/2+dy+offset,width,height,rotation:angle-group*.6,zIndex:1000-i,depth:-i,shadow:13};
 });
 return {pages,camera:{centerX:960,centerY:540,scale:1},highlights:[],phaseLabel:time<spec.entryEnd?'Document entrance':time>=spec.exitStart?'Document exit':'Document arrangement'};
}
