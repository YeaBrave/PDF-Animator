import {dampedArrival} from './damping.ts';
import {
  clamp, mix, progress, quint, selectedPages, makePage, mixCamera, rectBounds,
  focusRect, focusCamera, makeHighlight, exitPages,
  type PresetSpec, type PresetScene, type RevealProps, type RevealPage, type RevealCamera, type RevealRect,
} from './shared.ts';

const origin: RevealCamera = {centerX: 960, centerY: 540, scale: 1};
const ntsc = 30000 / 1001;
const time = (t: number) => Number.isFinite(t) ? Math.max(0, t) : 0;
const ease = (t: number, a: number, b: number) => quint(progress(t, a, b));
// Integrated Beta(3,5): a single speed peak followed by a long settling tail, C2 at both ends.
const settle = (t: number, a: number, b: number) => {
  const p = progress(t,a,b); return 1-(1-p)**5*(1+5*p+15*p*p);
};

function readingCamera(page: RevealPage, rect: RevealRect, scale: number, x = 960, y = 540): RevealCamera {
  const camera = focusCamera(page,rect,scale), bounds = rectBounds(page,rect);
  camera.centerX -= (x-960)/camera.scale; camera.centerY -= (y-540)/camera.scale;
  // Shift, never squeeze, the requested reading rectangle into the title-safe frame.
  camera.centerX = clamp(camera.centerX,bounds.right-864/camera.scale,bounds.left+864/camera.scale);
  camera.centerY = clamp(camera.centerY,bounds.bottom-468/camera.scale,bounds.top+468/camera.scale);
  return camera;
}
function finish(pages: RevealPage[], camera: RevealCamera, t: number, props: RevealProps,
  targetIndex: number, rect: RevealRect, sweep: [number,number], exit: [number,number],
  direction: 'left'|'right'|'up'|'down', label: string): PresetScene {
  const target = pages[targetIndex];
  return {pages: exitPages(pages,camera,t,exit[0],exit[1],direction),camera,
    highlights: target ? [makeHighlight(target.page,rect,t,sweep[0],sweep[1],props)] : [],
    phaseLabel: t >= exit[0] ? `${direction === 'left' ? '左' : direction === 'right' ? '右' : direction === 'up' ? '上' : '下'}向离场（设计补齐）` : label};
}
function entryBelow(page: RevealPage, p: number) {
  const b = rectBounds(page,{x:0,y:0,width:1,height:1});
  return {...page,y:page.y+(Math.max(0,1240-b.top))*(1-p)};
}
function entryFromRight(page: RevealPage, p: number, distance = 2200) {
  const b = rectBounds(page,{x:0,y:0,width:1,height:1});
  return {...page,x:page.x+Math.max(distance,2080-b.left)*(1-p)};
}
function entryFromLeft(page: RevealPage, p: number) {
  const b = rectBounds(page,{x:0,y:0,width:1,height:1});
  return {...page,x:page.x-(Math.max(0,b.right+180))*(1-p)};
}
const paperGap = (i: number, n: number, amount: number) => i * Math.min(amount,120/Math.max(1,n-1));

// 06144: left stack rises; its cover peels left while the camera pushes into the upper regulation.
function regulationsLeft(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,4), n=ids.length, targetIndex=Math.min(1,n-1);
  const q=ease(t,49/30,74/30), rect=focusRect(props,{x:.12,y:.145,width:.57,height:.07});
  const rest=ids.map((id,i)=>makePage(id,i,250-paperGap(i,n,20),70+paperGap(i,n,15),1040,-9,props,aspects));
  const target=rest[targetIndex], camera=target ? mixCamera(origin,readingCamera(target,rect,1.55,815,490),q) : origin;
  const pages=rest.map((page,i)=>{
    const entry=settle(t,.20-Math.min(.15,i*.05),1.25-Math.min(.12,i*.04));
    const p=entryBelow(page,entry);
    if(n>1 && i===0) {
      // The old cover clears the entire view; later pages keep their original surfaces and z order.
      const b=rectBounds(page,{x:0,y:0,width:1,height:1});
      p.x-= (b.right+1700)*q; p.y-=100*q; p.rotation-=4*q;
    }
    return p;
  });
  return finish(pages,camera,t,props,targetIndex,rect,[60/30,77/30],[4.9,6.4],'left',
    t<1.25?'左侧纸摞 · 错相上升':t<49/30?'封面建立':t<74/30?'旧封面左退 · 推近上部条款':t<3.2?'上部条款阅读':'延长阅读（设计补齐）');
}

// 07092: a right-hand stack, longer cover establishment, clockwise/downward cover release.
function regulationsRight(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,4), n=ids.length, targetIndex=Math.min(1,n-1);
  const q=ease(t,60/30,83/30), rect=focusRect(props,{x:.16,y:.065,width:.65,height:.055});
  const rest=ids.map((id,i)=>makePage(id,i,760-paperGap(i,n,21),290+paperGap(i,n,12),1040,-9,props,aspects));
  const target=rest[targetIndex], camera=target ? mixCamera(origin,readingCamera(target,rect,1.32,1230,500),q) : origin;
  const pages=rest.map((page,i)=>{
    const p=entryBelow(page,settle(t,.20-Math.min(.16,i*.055),1.30-Math.min(.12,i*.04)));
    if(n>1 && i===0) {p.x+=2400*q;p.y+=1600*q;p.rotation+=43*q;}
    return p;
  });
  return finish(pages,camera,t,props,targetIndex,rect,[67/30,84/30],[5.4,6.9],'right',
    t<1.3?'右侧纸摞 · 逐页上升':t<2?'封面与右侧构图保持':t<83/30?'封面顺时针右下退让':t<4.7?'顶部短条款阅读':'延长阅读（设计补齐）');
}

// 07809: lower paragraph lifts into view, while a cover corner remains hanging at lower right.
function regulationsLower(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,4), n=ids.length, targetIndex=Math.min(1,n-1);
  const q=ease(t,50/30,77/30), rect=focusRect(props,{x:.13,y:.47,width:.63,height:.065});
  const rest=ids.map((id,i)=>makePage(id,i,210-paperGap(i,n,20),120+paperGap(i,n,14),1040,-9,props,aspects));
  const target=rest[targetIndex], camera=target ? mixCamera(origin,readingCamera(target,rect,1.34,770,680),q) : origin;
  const pages=rest.map((page,i)=>{
    const p=entryBelow(page,settle(t,.22-Math.min(.16,i*.055),1.28-Math.min(.12,i*.04)));
    if(n>1 && i===0) {
      // Screen-space placement preserves the reference's visible residual corner without hiding text.
      const endCamera=target ? readingCamera(target,rect,1.34,770,680) : origin;
      const cover=makePage(page.page,i,0,0,page.width,19,props,aspects);
      const b=rectBounds(cover,{x:0,y:0,width:1,height:1});
      const endX=endCamera.centerX+(1550-960)/endCamera.scale-b.left;
      const endY=endCamera.centerY+(925-540)/endCamera.scale-b.top;
      p.x=mix(page.x,endX,q); p.y+= (endY-page.y)*q; p.rotation=mix(-9,19,q);
    }
    return p;
  });
  return finish(pages,camera,t,props,targetIndex,rect,[59/30,78/30],[4.8,6.4],'down',
    t<1.28?'左侧斜纸摞 · 逐页上升':t<50/30?'封面短暂停留':t<77/30?'封面右下斜挂 · 正文上提':t<3.9?'中下段条款阅读':'延长阅读（设计补齐）');
}

// 03381 has a document wall first; a reserved foreground page enters only after four seconds.
function staggeredWall(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,5), n=ids.length;
  const a=126/ntsc,b=181/ntsc,q=dampedArrival(t,a,b,6.8),rect=focusRect(props,{x:.12,y:.21,width:.38,height:.06});
  const hero=ids.length ? makePage(ids[0],0,550,20,1130,-13,props,aspects) : null;
  const camera=hero ? mixCamera(origin,readingCamera(hero,rect,1.47,930,props.focus==='whole'?540:480),q) : origin;
  const slots=[{x:-220,y:-220},{x:390,y:270},{x:980,y:90},{x:1560,y:-170}];
  const pages=ids.map((id,i)=>{
    if(i===0) {
      const page=hero!;
      return entryFromRight(page,n===1 ? dampedArrival(t,2/ntsc,43/ntsc) : q,2200);
    }
    const slot=slots[(i-1)%slots.length], band=Math.floor((i-1)/slots.length);
    const p=makePage(id,i,slot.x+band*64,slot.y-band*26,760,0,props,aspects);
    return entryFromRight(p,dampedArrival(t,(2+(i-1)*1.6)/ntsc,(43+(i-1)*1.6)/ntsc,7.4),3100);
  });
  // One-page input enters at the opening instead of waiting four seconds for a nonexistent wall.
  return finish(pages,camera,t,props,0,rect,[168/ntsc,185/ntsc],[7.1,8.7],'up',
    t<49/ntsc?'资料页由右向左错列铺开':t<a?'多页资料墙保持':t<181/ntsc?'斜页从右接力 · 连续推近':'前景条目阅读（尾部延长为设计补齐）');
}

// 05352 is an overlapping manual spread, not an unbounded row of disjoint full pages.
function manualPan(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,6), n=ids.length, targetIndex=Math.min(3,n-1);
  const full={x:0,y:0,width:1,height:1}, rect=focusRect(props,{x:.52,y:.24,width:.34,height:.42});
  const rest=ids.map((id,i)=>{
    const p=makePage(id,i,0,0,840,[-4,-7,2,-4,3,-2][i%6],props,aspects);
    const scale=Math.min(1,1180/p.height);p.width*=scale;p.height*=scale;
    const b=rectBounds(p,full);p.y=-50+[0,16,5,12,2,8][i%6]-b.top;return p;
  });
  const widths=rest.map(p=>rectBounds(p,full).width);
  const firstRight=-60+Math.max(0,...widths);
  const spread=Math.min(1900-firstRight,Math.max(0,n-1)*Math.min(...widths)*.6);
  rest.forEach((page,i)=>{
    const b=rectBounds(page,full);
    // Monotone exposed right edges also work when a narrow portrait follows a wide landscape.
    page.x=n===1 ? (1920-b.width)/2-b.left : firstRight+spread*i/(n-1)-b.right;
  });
  const q=dampedArrival(t,110/ntsc,164/ntsc,6.8),target=rest[targetIndex];
  const endCamera=target ? readingCamera(target,rect,props.focus==='whole'?.9:1.28,props.focus==='whole'?960:1100,540) : origin;
  const ends=rest.map(page=>({...page,
    x:960+(page.x+page.width/2-endCamera.centerX)*endCamera.scale-page.width*endCamera.scale/2,
    y:540+(page.y+page.height/2-endCamera.centerY)*endCamera.scale-page.height*endCamera.scale/2,
    width:page.width*endCamera.scale,height:page.height*endCamera.scale,
  }));
  const focusLeft=ends[targetIndex] ? rectBounds(ends[targetIndex],rect).left : 0;
  ends.forEach((page,i)=>{if(i<targetIndex)page.x-=Math.max(0,rectBounds(page,full).right-focusLeft+48);});
  const pages=rest.map((page,i)=>{
    const entry=entryFromRight(page,dampedArrival(t,(10+i*1.5)/ntsc,(54+i*1.5)/ntsc,6.5),3200),end=ends[i];
    // A single screen-space interpolation avoids camera-scale / paper-motion cancellation.
    return {...page,x:mix(entry.x,end.x,q),y:mix(entry.y,end.y,q),width:mix(page.width,end.width,q),height:mix(page.height,end.height,q)};
  });
  return finish(pages,origin,t,props,targetIndex,rect,[150/ntsc,179/ntsc],[7,8.6],'down',
    t<94/ntsc?'重叠说明书从右错相铺入':t<110/ntsc?'封面、目录与正文资料带':t<164/ntsc?'沿资料带推近正文 · 前页左侧让开':'正文阅读（黄标及下退为设计补齐）');
}

// 11436's final chart is a real last entrant; every paper follows one horizontal screen path.
function chartRelay(tSeconds: number, props: RevealProps, aspects: Record<number,number>): PresetScene {
  const t=time(tSeconds), ids=selectedPages(props,5), n=ids.length;
  const rect=focusRect(props,{x:.15,y:.10,width:.46,height:.28});
  const rest=ids.map((id,i)=>{
    const p=makePage(id,i,0,0,805,i===0?6.7:i===1?4:0,props,aspects);
    const scale=Math.min(1,1140/p.height);p.width*=scale;p.height*=scale;
    p.x=650-p.width/2-i*Math.min(55,220/Math.max(1,n-1));p.y=650-p.height/2-Math.min(70,i*35);return p;
  });
  const target=rest[0], reference=!props.focus || props.focus==='reference';
  const endCamera=target && !reference ? readingCamera(target,rect,props.focus==='whole' ? .9 : 1.08,660,props.focus==='whole'?540:400) : origin;
  const pages=rest.map((page,i)=>{
    const end={...page,
      x:960+(page.x+page.width/2-endCamera.centerX)*endCamera.scale-page.width*endCamera.scale/2,
      y:540+(page.y+page.height/2-endCamera.centerY)*endCamera.scale-page.height*endCamera.scale/2,
      width:page.width*endCamera.scale,height:page.height*endCamera.scale,
    };
    const delay=Math.min(.58,Math.max(0,n-1)*.145)*(n-1-i)/Math.max(1,n-1);
    return entryFromLeft(end,dampedArrival(t,.24+delay,1.13+delay,5.6));
  });
  return finish(pages,origin,t,props,0,rect,[49/ntsc,76/ntsc],[4.4,6],'left',
    t<32/ntsc?'左侧窄纸列 · 后页先入':t<76/ntsc?'图表页水平接入 · 阻尼落稳':t<88/ntsc?'左侧图表阅读（黄色聚焦为设计补齐）':'延长阅读（设计补齐）');
}

export const stackPresets: PresetSpec[] = [
  {id:'00006144',name:'法规左摞 · 上部条款',description:'下方错相升起，封面左退，连续推近上部条款。',referenceFile:'/reference-presets/00006144.mp4',
    referenceFps:30,referenceFrames:96,durationSeconds:6.4,defaultPages:4,entryEnd:1.25,focusStart:49/30,readStart:77/30,exitStart:4.9,
    sourceNote:'原片3.2秒，左斜纸摞、封面左让和上部条款推近来自逐帧观察；原青绿标记按产品统一黄色。阅读延长及左向出场为设计补齐。',sample:regulationsLeft},
  {id:'00007092',name:'法规右摞 · 旋退揭页',description:'右侧纸摞建立，封面顺时针向右下退，露出顶部短条款。',referenceFile:'/reference-presets/00007092.mp4',
    referenceFps:30,referenceFrames:141,durationSeconds:6.9,defaultPages:4,entryEnd:1.3,focusStart:60/30,readStart:84/30,exitStart:5.4,
    sourceNote:'原片4.7秒，右侧构图、较长封面停留、右下旋退和顶部短条款来自参考；青绿标记统一黄色。阅读延长及右向出场为设计补齐。',sample:regulationsRight},
  {id:'00007809',name:'法规左摞 · 下段聚焦',description:'左侧纸摞上提正文，旧封面在右下角保留斜挂边缘。',referenceFile:'/reference-presets/00007809.mp4',
    referenceFps:30,referenceFrames:117,durationSeconds:6.4,defaultPages:4,entryEnd:1.28,focusStart:50/30,readStart:78/30,exitStart:4.8,
    sourceNote:'原片3.9秒，前页右下残角和中下部条款上提为此片独特编排；青绿标记统一黄色。阅读延长及下向出场为设计补齐。',sample:regulationsLower},
  {id:'00003381',name:'资料墙 · 斜页接力',description:'横向错列资料墙先建立，再由右侧斜页接管前景并推近条目。',referenceFile:'/reference-presets/00003381.mp4',
    referenceFps:ntsc,referenceFrames:182,durationSeconds:8.7,defaultPages:5,entryEnd:49/ntsc,focusStart:126/ntsc,readStart:185/ntsc,exitStart:7.1,
    sourceNote:'原片182帧/29.97002997fps，f126后斜页从右接入，f181可见小黄标。原片聚焦剪断时仍在运动，后续落稳是设计续接。默认黄标矩形替代原条目标记，完成扫入、阅读延长及上向出场为设计补齐。',sample:staggeredWall},
  {id:'00005352',name:'说明书 · 横排巡读',description:'封面、目录与正文重叠成资料带，保留不同纸面倾角，沿正文推进。',referenceFile:'/reference-presets/00005352.mp4',
    referenceFps:ntsc,referenceFrames:180,durationSeconds:8.6,defaultPages:6,entryEnd:94/ntsc,focusStart:110/ntsc,readStart:179/ntsc,exitStart:7,
    sourceNote:'原片180帧/29.97002997fps，至少六张可辨资料面重叠展开、不同倾角，后段横向推近正文。默认六页，1–12页与混合比例使用有限宽度自适应资料带，不宣称恢复画外总页数。后续落稳、前页避让、固定黄标、阅读延长和整体下退为设计补齐；原片没有显著高亮或完整出口。',sample:manualPan},
  {id:'00011436',name:'论文窄列 · 图表接入',description:'后页先从左侧进入，图表页最后接到前景，保留右侧留白。',referenceFile:'/reference-presets/00011436.mp4',
    referenceFps:ntsc,referenceFrames:88,durationSeconds:6,defaultPages:5,entryEnd:76/ntsc,focusStart:32/ntsc,readStart:76/ntsc,exitStart:4.4,
    sourceNote:'原片88帧/29.97002997fps，同页特征跟踪显示图表页纯水平从左接入，约f76落稳，无额外纵向相机推拉。角落与整页聚焦以最终构图的单一路径接入，保留同页身份。固定黄标、非默认聚焦适配、阅读延长和左向出场为设计补齐；不复刻原片右侧地图与字幕。',sample:chartRelay},
];
