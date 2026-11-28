import {dampedArrival,matchedDampedTail} from './damping.ts';
import {Easing} from 'remotion';
import {clamp, mix, progress, quint, selectedPages, makePage, focusRect, focusCamera, rectBounds,
  makeHighlight, exitPages, type PresetSpec, type RevealPage, type RevealProps, type RevealCamera} from './shared.ts';

type Pose = readonly [cx: number, cy: number, width: number, rotation: number];
const home: RevealCamera = {centerX: 960, centerY: 540, scale: 1};
const sourceFps = 30000 / 1001;
const ease = (t: number, from: number, to: number) => quint(progress(t, from, to));
const time = (t: number, end: number) => clamp(Number.isFinite(t) ? t : 0, 0, end);

function paper(page: number, index: number, pose: Pose, props: RevealProps, aspects: Record<number, number>): RevealPage {
  const result = makePage(page, index, 0, 0, pose[2], pose[3], props, aspects);
  result.x = pose[0] - result.width / 2; result.y = pose[1] - result.height / 2;
  return result;
}
const blend = (a: Pose, b: Pose, p: number): Pose => [mix(a[0],b[0],p),mix(a[1],b[1],p),mix(a[2],b[2],p),mix(a[3],b[3],p)];
// Interpolate the projected transform, not world centre plus logarithmic zoom: every fixed paper point shares one progress.
function screenCamera(a: RevealCamera, b: RevealCamera, p: number): RevealCamera {
  const scale = mix(a.scale,b.scale,p);
  return {scale,centerX:mix(a.centerX*a.scale,b.centerX*b.scale,p)/scale,
    centerY:mix(a.centerY*a.scale,b.centerY*b.scale,p)/scale};
}
// Extra selected pages extend the border field, without cloning a page or changing its fixed paint order.
function slot(poses: readonly Pose[], index: number): Pose {
  const p = poses[index % poses.length], ring = Math.floor(index / poses.length);
  return [p[0] + (p[0] < 960 ? -1 : 1) * ring * 95, p[1] + (p[1] < 540 ? -1 : 1) * ring * 70, p[2], p[3] + ring * 3];
}

const medicalPoses: readonly Pose[] = [[970,420,660,-7],[370,140,650,-34],[1480,240,670,22],
  [1770,700,670,18],[170,720,640,8],[650,1040,610,-21],[1260,1080,670,5],[1780,-80,570,12]];
const medicalVectors = [[0,-1],[-1,-1],[1,-1],[1,0],[-1,0],[0,1],[1,1],[0,-1]];
const medicalDelays = [.40,.12,.34,.72,.54,.82,.92,.48];
const medical: PresetSpec = {
  id: '00001458', name: '病历资料 · 四边铺陈', description: '多份报告从四边错相进入，保留不规则资料场与独立旋转，不抽换页面。',
  referenceFile: '/reference-presets/00001458.mp4', referenceFps: 30, referenceFrames: 109,
  durationSeconds: 6, defaultPages: 8, entryEnd: 2, focusStart: 2, readStart: 2, exitStart: 4.5,
  sourceNote: '原片约0.3秒起四边散入，纸面长尾至约3秒，保持各页入场旋转；不再叠加反向漂移；没有抽页或高亮。阅读延长与反向散离为设计补齐，未复制原片末端剪切/变暗。',
  sample(input, props, aspects) {
    const t = time(input, 6), out = ease(t, 4.5, 6);
    const pages = selectedPages(props,8).map((page,i) => {
      const p = slot(medicalPoses,i), vector = medicalVectors[i % medicalVectors.length], delay = medicalDelays[i % medicalDelays.length];
      const start: Pose = [p[0]+vector[0]*2700,p[1]+vector[1]*2700,p[2],p[3]+vector[0]*14];
      const pose = blend(start,p,dampedArrival(t,delay,delay+1.08,6.8));
      const rotation=pose[3]+(i===0?3.431*Math.exp(-.057*(t*30-29))*(1-ease(t*30,49,88)):0);
      return paper(page,i,[pose[0]+vector[0]*3300*out,pose[1]+vector[1]*3300*out,pose[2],rotation],props,aspects);
    });
    return {pages,camera: home,highlights: [],phaseLabel: t<2?'报告四边散入':t<4.5?'多份资料保持':'反向散离（设计补齐）'};
  },
};

const patentPoses: readonly Pose[] = [[960,430,850,30],[1000,550,900,-6],[170,700,690,-21],
  [1780,830,730,24],[1500,-40,780,8],[370,-50,670,-12],[1070,1120,770,-7]];
const patentVectors = [[-1,1],[0,1],[-1,0],[1,1],[1,-1],[0,-1],[0,1]];
const patents: PresetSpec = {
  id: '00000651', name: '专利散入 · 遮挡揭露', description: '不同倾角的专利铺满资料场，前方图纸独立让开，再连续推向后方专利主体。',
  referenceFile: '/reference-presets/00000651.mp4', referenceFps: sourceFps, referenceFrames: 281,
  durationSeconds: 11.8, defaultPages: 7, entryEnd: 2.2, focusStart: 204/sourceFps, readStart: 8.65, exitStart: 10.2,
  sourceNote: '复用v3每3源帧细查：多向铺陈约0.3–2.2秒，7.3秒起遮挡页让开，8.65秒仍在推近，至9.2秒附近长尾减速。资料场保留共同慢拉远再推近，前遮挡纸保留约20度旋转让开，左页/下页独立转动，没有齐叠或中心弹页；延长阅读和末段向上散离为设计补齐。',
  sample(input, props, aspects) {
    const t = time(input,11.8), reveal = dampedArrival(t,7.2,8.25,8);
    const ids = selectedPages(props,7), targetIndex = Math.min(1,ids.length-1);
    let pages = ids.map((page,i) => {
      const p = slot(patentPoses,i), v = patentVectors[i % patentVectors.length], delay = [.42,.62,.18,.5,.12,.28,.7][i % 7];
      const pose = blend([p[0]+v[0]*2800,p[1]+v[1]*2800,p[2],p[3]+v[0]*18],p,dampedArrival(t,delay,delay+1.4,7.5));
      const cover = i===0 && ids.length>1;
      const dx = cover ? 2300*reveal : 0;
      const dy = cover ? -650*reveal : 0;
      const turn=(cover?32:i===2?4.5:i===6?14.35:0)*reveal;
      return paper(page,i,[pose[0]+dx,pose[1]+dy,pose[2],pose[3]+turn],props,aspects);
    });
    const target = pages[targetIndex], rect = focusRect(props,{x:.16,y:.28,width:.68,height:.52});
    const resting = target ? paper(target.page,targetIndex,slot(patentPoses,targetIndex),props,aspects) : null;
    // Three independently tracked papers share this slow pullback; only their subsequent rotations differ.
    const frame=t*sourceFps,overviewScale=.854+.426/(1+Math.exp(.06*(frame-116)))*(1-ease(frame,178,204));
    const overview={...home,scale:overviewScale};
    const camera = resting ? screenCamera(overview,focusCamera(resting,rect,1.42),dampedArrival(t,204/sourceFps,8.65,6.3)) : overview;
    const highlights = target ? [makeHighlight(target.page,rect,t,7.9,8.65,props)] : [];
    // Keep all peripheral documents alive; the cover leaves physically rather than losing its paint order.
    pages = exitPages(pages,camera,t,10.2,11.8,'up');
    return {pages,camera,highlights,phaseLabel:t<2.2?'专利多向散入':t<204/sourceFps?'多页铺陈 · 资料场慢拉远':t<8.65?'遮挡页让开 · 推向专利':t<10.2?'专利主体阅读':'向上离场（设计补齐）'};
  },
};

const manualPoses: readonly Pose[] = [[980,520,960,-11],[240,760,760,-39],[1740,650,740,9],
  [1130,-180,750,16],[660,1130,770,32],[1880,-80,680,38]];
const manualVectors = [[0,-1],[-1,0],[1,0],[1,-1],[0,1],[1,-1]];
const manualEase = Easing.bezier(.556,.156,.170,.955);
function manualFocusProgress(t: number) {
  const u = progress(t,57/sourceFps,93/sourceFps), edge = 1/12;
  const endpoint = (x: number) => x*x*x*(6+x*(-8+3*x));
  const warped = u<edge ? edge*endpoint(u/edge) : u>1-edge ? 1-edge*endpoint((1-u)/edge) : u;
  return manualEase(warped);
}
const manualSettling = matchedDampedTail(manualFocusProgress,81/sourceFps,8.2);
const manuals: PresetSpec = {
  id: '00002592', name: '说明书拼贴 · 段落推近', description: '保留已有资料拼贴，对说明书段落连续推近，三行标记与后半程运镜交叠。',
  referenceFile: '/reference-presets/00002592.mp4', referenceFps: sourceFps, referenceFrames: 103,
  durationSeconds: 6.2, defaultPages: 6, entryEnd: 1.7, focusStart: 57/sourceFps, readStart: 96/sourceFps, exitStart: 4.5,
  sourceNote: '使用既有DOOR DESIGN尺度跟踪，f57–93约2.296倍推近；f73后扫入与运镜交叠。原片绿色改为工具固定黄；阅读延长和向左离场为设计补齐；没有额外反向拉回镜头。',
  sample(input, props, aspects) {
    const t = time(input,6.2);
    let pages = selectedPages(props,6).map((page,i) => {
      const p = slot(manualPoses,i), v = manualVectors[i%6], delay=[.2,.35,.4,.12,.6,.48][i%6];
      const entry=dampedArrival(t,delay,delay+1.08,9);
      const arrival=i===0?mix(entry,1,ease(t,1.3,1.85)):entry;
      const pose=blend([p[0]+v[0]*2800,p[1]+v[1]*2800,p[2],p[3]-v[0]*20],p,arrival);
      const turn=i===0?24/(1+Math.exp(.14*(t*sourceFps-20)))*(1-ease(t*sourceFps,46,56)):0;
      return paper(page,i,[pose[0],pose[1],pose[2],pose[3]+turn],props,aspects);
    });
    const target = pages[0], rect = focusRect(props,{x:.11,y:.29,width:.41,height:.13});
    const resting = target ? paper(target.page,0,manualPoses[0],props,aspects) : null;
    const goal = resting ? focusCamera(resting,rect,1.86/.81) : home;
    const camera = screenCamera(home,goal,manualSettling(t));
    const highlights = target ? (props.focus && props.focus!=='reference' ? [makeHighlight(target.page,rect,t,73/sourceFps,96/sourceFps,props)]
      : [0,1,2].map(i=>makeHighlight(target.page,{x:rect.x,y:rect.y+i*.035,width:rect.width-(i===2?.07:0),height:.027},t,(73+i*4)/sourceFps,(86+i*4)/sourceFps,props,`manual-line-${i}`))) : [];
    pages = exitPages(pages,camera,t,5,6.2,'left');
    return {pages,camera,highlights,phaseLabel:t<1.7?'说明书散入拼贴':t<57/sourceFps?'拼贴短停':t<96/sourceFps?'已有段落连续推近 · 逐行扫入':t<4.5?'段落阅读':'向左离场（设计补齐）'};
  },
};

const geologyPoses: readonly Pose[] = [[1050,580,800,-3],[100,570,710,-7],[460,520,700,2],
  [1690,550,810,9],[770,510,730,-1]];
const geology: PresetSpec = {
  id:'00006249',name:'横向资料带 · 图表特写',description:'文献从左侧逐张横穿铺开，再沿原有资料带推近图表，保留左右文章上下文。',
  referenceFile:'/reference-presets/00006249.mp4',referenceFps:sourceFps,referenceFrames:146,
  durationSeconds:7.5,defaultPages:5,entryEnd:2.05,focusStart:3.85,readStart:4.85,exitStart:6,
  sourceNote:'原片f12–48文献由左向右入场，后到页加入宽幅资料带；约3.9秒起推近图表，原片剪断时仍在运动。没有抽换新纸，图表推近保留约3.7度旋转，使用样本文献区域；延长阅读和右向续行出场为设计补齐。',
  sample(input,props,aspects){
    const t=time(input,7.5),rotation=4.15*dampedArrival(t,116/sourceFps,146/sourceFps,5.5);
    let pages=selectedPages(props,5).map((page,i)=>{
      const p=slot(geologyPoses,i), delay=[.96,.60,.36,.20,.77][i%5];
      const q=dampedArrival(t,delay,delay+[1.05,1.0,1.15,1.3,1.08][i%5],7.5);
      const pose=blend([-1700-i*30,p[1]+70,p[2],p[3]-8],p,q);
      return paper(page,i,[pose[0],pose[1],pose[2],pose[3]+(i===0?rotation:0)],props,aspects);
    });
    const target=pages[0],rect=focusRect(props,{x:.15,y:.27,width:.45,height:.32});
    const [cx,cy,width,angle]=geologyPoses[0],finalPose:Pose=[cx,cy,width,angle+4.15];
    const resting=target?paper(target.page,0,finalPose,props,aspects):null;
    const camera=resting?screenCamera(home,focusCamera(resting,rect,2.8),dampedArrival(t,3.85,4.85,6.5)):home;
    const highlights=target?[makeHighlight(target.page,rect,t,3.95,4.8,props)]:[];
    pages=exitPages(pages,camera,t,6,7.5,'right');
    return {pages,camera,highlights,phaseLabel:t<2.05?'文献左入 · 横向铺陈':t<3.85?'宽幅资料带':t<4.85?'图表区域连续推近':t<6?'图表特写阅读':'右向续行（设计补齐）'};
  },
};

const journalPoses:readonly Pose[]=[[1030,650,720,2],[140,610,740,-4],[580,420,760,-7],
  [1660,590,830,-3],[1100,-180,680,6]];
const journal:PresetSpec={
  id:'00006690',name:'期刊页阵 · 中央图像',description:'论文从上侧错相落成齐整错位页阵，镜头对中央图页的已有图像区域持续推近。',
  referenceFile:'/reference-presets/00006690.mp4',referenceFps:sourceFps,referenceFrames:103,
  durationSeconds:6.3,defaultPages:5,entryEnd:1.65,focusStart:2.65,readStart:3.4,exitStart:4.8,
  sourceNote:'原片多页从上侧散入，约1.6秒成页阵，2.7秒起聚焦中央图像，3.4秒片尾仍在推进。原片末段图像有脱离纸页/黑框过渡；本工具保持单页图像作为编辑适配，不声称复原抠图，工具高亮统一黄。阅读延长与下方退出为设计补齐。',
  sample(input,props,aspects){
    const t=time(input,6.3);
    let pages=selectedPages(props,5).map((page,i)=>{
      const p=slot(journalPoses,i),delay=[.42,.16,.28,.22,.36][i%5];
      const start:Pose=[p[0]+[-460,-700,-330,520,180][i%5],p[1]-3000,p[2],p[3]+[-6,8,-8,6,4][i%5]];
      const entry=dampedArrival(t,delay,delay+1.2,6.8);
      // Finish the remaining arrival before the independent zoom starts; its direction must not fight the camera.
      return paper(page,i,blend(start,p,mix(entry,1,ease(t,2,2.6))),props,aspects);
    });
    const target=pages[0],rect=focusRect(props,{x:.15,y:.10,width:.68,height:.32});
    const resting=target?paper(target.page,0,journalPoses[0],props,aspects):null;
    const camera=resting?screenCamera(home,focusCamera(resting,rect,3.1),dampedArrival(t,2.65,3.4,5.8)):home;
    const highlights=target?[makeHighlight(target.page,rect,t,2.85,3.4,props)]:[];
    pages=exitPages(pages,camera,t,4.8,6.3,'down');
    return {pages,camera,highlights,phaseLabel:t<1.65?'期刊从上侧错相落入':t<2.65?'齐整错位页阵':t<3.4?'中央图像连续推近':t<4.8?'图像特写保持':'整组下退（设计补齐）'};
  },
};

const method:PresetSpec={
  id:'00010578',name:'方法纸摞 · 旋转下退',description:'资料从右侧进入并转向展示重点区域，末段每张纸独立错相旋正，密集重叠向下离开。',
  referenceFile:'/reference-presets/00010578.mp4',referenceFps:sourceFps,referenceFrames:280,
  durationSeconds:280/sourceFps,defaultPages:5,entryEnd:1.7,focusStart:2.65,readStart:3.3,exitStart:210/sourceFps,
  sourceNote:'保留右入、正负角扇摞与双区域黄标。退出角度和持续放大依f225–269实测拟合：前页约-8.7度、右后页约+10.1度，后页保留小残角；不是整摞固定尺寸下移。每页旋转/退出独立采样；隐藏页每张0.5源帧错相及画幅外锚点为页数/画幅适配，不宣称逐页时序实测。',
  sample(input,props,aspects){
    const t=time(input,280/sourceFps),ids=selectedPages(props,5),turn=dampedArrival(t,2.65,3.3,6.3);
    const exitDelay=(i:number)=>i*.5;
    const restingAngle=(i:number)=>[0,.45,-.65,.15,-.35][i%5];
    const reading=(i:number):Pose=>[1330+i*15,580-i*12,950-i*7,[-8.7,10.1,-5.5,6.5,-2.5][i%5]];
    // Fit to SIFT scale ratios f252–269; exp minus its first terms starts with zero velocity and acceleration.
    const exitScale=(frame:number)=>{const u=Math.max(0,frame-225)*.135;return 1+.0006343437048043556*(Math.expm1(u)-u-u*u/2);};
    let pages=ids.map((page,i)=>{
      const inPose:Pose=[1470-i*26,570-i*9,920-i*7,6-i*.4];
      const incoming=blend([3500-i*20,inPose[1],inPose[2],inPose[3]],inPose,dampedArrival(t,.52+(ids.length-i)*.02,1.7,5.2));
      const turned=blend(incoming,reading(i),turn);
      const rotationFrame=t*sourceFps-i*.35;
      const straighten=ease(rotationFrame,210,218)/(1+Math.exp(-.296*(rotationFrame-242)));
      const aligned:Pose=[turned[0],turned[1],turned[2],mix(turned[3],restingAngle(i),straighten)];
      return paper(page,i,aligned,props,aspects);
    });
    const target=ids.length?paper(ids[0],0,reading(0),props,aspects):null;
    const rect=focusRect(props,{x:.52,y:.24,width:.34,height:.54});
    let readingCamera=home;
    if(target){
      if(props.focus&&props.focus!=='reference') readingCamera=focusCamera(target,rect,1.8);
      else {
        const boxes=[{x:.11,y:.10,width:.75,height:.085},rect].map(r=>rectBounds(target,r));
        const left=Math.min(...boxes.map(b=>b.left)),right=Math.max(...boxes.map(b=>b.right));
        const top=Math.min(...boxes.map(b=>b.top)),bottom=Math.max(...boxes.map(b=>b.bottom));
        // Keep the source's edge-to-edge A4 composition; adapt only a source ratio that clips a marked region.
        if(left<0||right>1920||top<0||bottom>1080){
          const scale=Math.min(1,1728/(right-left),936/(bottom-top));
          readingCamera={centerX:clamp(960,right-864/scale,left+864/scale),centerY:clamp(540,bottom-468/scale,top+468/scale),scale};
        }
      }
    }
    const camera=screenCamera(home,readingCamera,turn);
    const highlights=target?(props.focus&&props.focus!=='reference'?[makeHighlight(target.page,rect,t,87/sourceFps,99/sourceFps,props)]
      :[makeHighlight(target.page,{x:.11,y:.10,width:.75,height:.085},t,87/sourceFps,94/sourceFps,props,'method-heading'),
        makeHighlight(target.page,rect,t,88/sourceFps,100/sourceFps,props,'method-panel')]):[];
    // The source pushes outward/downward as it grows: a high screen-space scale anchor reproduces both, without opposing translations.
    pages=pages.map((p,i)=>{
      const pose=reading(i),final=paper(p.page,i,[pose[0],pose[1],pose[2],restingAngle(i)],props,aspects);
      const top=540+(rectBounds(final,{x:0,y:0,width:1,height:1}).top-readingCamera.centerY)*readingCamera.scale;
      // The export samples 0…outputFrames-1; durationSeconds is never rendered.
      const lastTime=(Math.round(280/sourceFps*60)-1)/60;
      const endScale=exitScale(lastTime*sourceFps-exitDelay(i));
      const anchorY=Math.min(-3200,(1200-endScale*top)/(1-endScale));
      const pivotX=readingCamera.centerX+(800-960)/readingCamera.scale;
      const pivotY=readingCamera.centerY+(anchorY-540)/readingCamera.scale;
      const scale=exitScale(t*sourceFps-exitDelay(i)),cx=p.x+p.width/2,cy=p.y+p.height/2;
      const width=p.width*scale,height=p.height*scale;
      return {...p,width,height,x:pivotX+(cx-pivotX)*scale-width/2,y:pivotY+(cy-pivotY)*scale-height/2};
    });
    return {pages,camera,highlights,phaseLabel:t<1.7?'资料整摞从右入画':t<2.65?'右侧纸摞保持':t<3.3?'整摞转向 · 双区域标记':t<210/sourceFps?'方法区域阅读':'逐页旋正 · 错相下退（隐藏页时序适配）'};
  },
};

export const collagePresets: PresetSpec[] = [patents,manuals,medical,geology,journal,method];
