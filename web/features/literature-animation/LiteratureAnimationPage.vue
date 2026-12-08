<!-- 文献动效：Vue/Mk编排工作台；源v3页序、聚焦与13款预设算法在独立核心内复用。 -->
<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref,shallowRef,watch,type FunctionDirective} from 'vue';
import {onBeforeRouteLeave} from 'vue-router';
import {MkButton,MkField,MkSelect,MkRange,MkCheckbox,MkConfirmDialog,MkProgressBar} from '@/design-system';
import {disposeWorkbenchModule} from '@/services/media-workbench-service';
import {createLiteratureStore,type LiteratureDocument} from '@/services/literature-animation-service';
import {addEditorShot,buildEditorFocusCues,buildEditorProps,createEditorProject,migrateEditorProject,normalizeEditorProject,reconcileEditorPages,removeEditorShot,resolveEditorMark,updateEditorShot,scheduleEditorShots,removeEditorPages,availableEditorPages,MAX_EDITOR_PAGES,type EditorProject,type EditorShot,type EditorMark} from './core/shared/literature-v3.mjs';
import {DEFAULT_EDITOR_MARKS} from './core/shared/literature-marks';
import {getEntranceEnd,type HighlightRect} from './core/shared/literature.mjs';
import {PRESETS,getPreset} from './core/src/templates/LiteraturePresets/catalog';
import {getPresetTiming} from './core/src/templates/LiteraturePresets/focus-scenarios';
import {mountLiteraturePreview} from './preview';
import {chooseLiteratureSource,restoreLiteratureSource,type LiteratureSession} from './source';
import {checkLiteratureRuntime,chooseLiteratureDestination,pollLiteratureRender,startLiteratureRender,cancelLiteratureRender,saveLiteratureRender,revealLiteratureRender,type LiteratureRenderStatus} from '@/services/literature-render-service';
import PageCanvas from './PageCanvas.vue';
import LiteraturePageInspector from './LiteraturePageInspector.vue';
import LiteraturePresetThumbnail from './LiteraturePresetThumbnail.vue';
import LiteraturePresetPreview from './LiteraturePresetPreview.vue';
import WorkspaceDivider from './WorkspaceDivider.vue';
import {defaultWorkspaceSizes,minimumWorkspaceSizes,thumbnailZoomLimits,useThumbnailLayout,useWorkspaceLayout} from './workspace-layout';
import {pageRenderWidth} from './selection-viewport';
import {resolveLiteratureFrame,resolveLiteratureOutput,type LiteratureOutputQuality} from './core/shared/frame.mjs';
import {attachMagneticTimeline,type MagneticClip} from './magnetic-timeline';
import {trimEditorCue} from './cue-trim';
import {languages, locale, message, tr, ui} from './workstation-language';
import {checkForUpdates,type UpdateStatus} from '@/services/update-service';
import appPackage from '../../../package.json';
const {workspaceRoot,workspaceStyle,layout,resizeWorkspace,theme,toggleTheme}=useWorkspaceLayout();
const {thumbnailZoom,thumbnailGrid,thumbnailStyle,thumbnailRasterWidth,thumbnailDpr,setThumbnailResizing,persistThumbnailZoom}=useThumbnailLayout();
const studioLogo='/pdf-animator-mark.svg';
const appVersion=appPackage.version,updateStatus=shallowRef<UpdateStatus>(),checkingUpdate=ref(false);
const updateLabel=computed(()=>checkingUpdate.value?ui('正在检查更新…'):updateStatus.value?.status==='available'?ui('发现新版本')+' '+(updateStatus.value.latestVersion??''):updateStatus.value?.status==='current'?ui('已是最新版本'):updateStatus.value?.status==='offline'?ui('暂时无法检查更新，可稍后重试'):ui('检查更新'));
async function checkUpdates(force=false){if(checkingUpdate.value)return;checkingUpdate.value=true;try{const value=await checkForUpdates(force);if(alive)updateStatus.value=value;}catch{if(alive)updateStatus.value={version:appVersion,status:'offline',releaseUrl:'https://github.com/YeaBrave/PDF-Animator/releases/latest',guideUrl:'https://github.com/YeaBrave/PDF-Animator/blob/main/docs/INSTALL.md#web',checkedAt:new Date().toISOString()};}finally{if(alive)checkingUpdate.value=false;}}
const pageAction=shallowRef<{kind:'remove'|'select';pages:number[]}|null>(null);
const project=shallowRef<EditorProject|null>(null),session=shallowRef<LiteratureSession|null>(null),previewRoot=ref<HTMLElement>(),selectedPage=ref(1),activeShotId=ref('');
const timelineHost=ref<HTMLElement>();let track:ReturnType<typeof attachMagneticTimeline>|undefined;
let previewFrame=0;
const frame=ref(0),playing=ref(false),loading=ref(true),ready=ref(false),restoreFailed=ref(false),error=ref(''),notice=ref(''),saveState=ref('读取草稿…');
const projectId=ref(crypto.randomUUID() as string),inspecting=ref(false),pageGroup=ref(0),removePage=ref<number|null>(null);
const store=createLiteratureStore(),lifetime=new AbortController();let alive=true,revision=0,timer:ReturnType<typeof setTimeout>|undefined,preview:ReturnType<typeof mountLiteraturePreview>|undefined,saveFailed=false,importToken=0;
const renderStatus=shallowRef<LiteratureRenderStatus>({state:'idle',stage:'等待导出',progress:0}),renderReady=ref(false),renderEnvironment=ref(''),renderPending=ref(false);let pollTimer:ReturnType<typeof setTimeout>|undefined;
const savedVideo=shallowRef<{source:string|undefined;downloading?:boolean}>(),presetsOpen=ref(false);
const demo=shallowRef<{id:string;label:string;owner:HTMLElement;left:number;top:number;width:number}>();
function closePresetDemo(event?:Event){
 if(!event||!demo.value||event.currentTarget===demo.value.owner)demo.value=undefined;
}
function openPresetDemo(event:PointerEvent|FocusEvent,id:string,label:string){
 if(!presetsOpen.value||loading.value||inspecting.value||(event instanceof PointerEvent?event.pointerType==='touch':!(event.target as HTMLElement).matches(':focus-visible')))return;
 const owner=event.currentTarget as HTMLElement,box=owner.getBoundingClientRect();
 const width=Math.min(248,window.innerWidth-24),height=width*9/16+34;
 const left=box.left>=width+18?box.left-width-10:Math.max(12,Math.min(window.innerWidth-width-12,box.left));
 const top=Math.max(12,Math.min(window.innerHeight-height-12,box.top));
 demo.value={id,label,owner,left,top,width};
}
function closeDemoOnScroll(){closePresetDemo();}
watch([presetsOpen,loading,inspecting],()=>{if(!presetsOpen.value||loading.value||inspecting.value)closePresetDemo();});
const rendering=computed(()=>renderStatus.value.state==='running');
const selectingDestination=ref(false);
// MkButton 不透传原生属性；仅在本页补齐编排控件的无障碍状态。
const vButtonAttrs: FunctionDirective<HTMLButtonElement,Record<string,string|boolean>>=(element,{value})=>{
 for(const [name,state] of Object.entries(value))element.setAttribute(name,String(state));
};
const vPageCheckLabel: FunctionDirective<HTMLLabelElement,string>=(element,{value})=>element.querySelector('input')?.setAttribute('aria-label',value);
const leaveOpen=ref(false);let leaveResolve:((ok:boolean)=>void)|undefined;
const armed=ref(false),editingNext=ref(false);
let returnFrame=0;
const canvasViewport=ref<HTMLElement>(),viewportSize=ref({width:0,height:0});let viewportObserver:ResizeObserver|undefined;
const canvasZoom=ref(1),canvasPan=ref({x:0,y:0});
const canvasTransform=computed(()=>canvasZoom.value===1&&!canvasPan.value.x&&!canvasPan.value.y?'':`transform:translate(${canvasPan.value.x}px,${canvasPan.value.y}px) scale(${canvasZoom.value})`);
function clampCanvasPan(box:DOMRect){const maxX=(canvasZoom.value-1)*box.width/2,maxY=(canvasZoom.value-1)*box.height/2;
 canvasPan.value={x:Math.min(maxX,Math.max(-maxX,canvasPan.value.x)),y:Math.min(maxY,Math.max(-maxY,canvasPan.value.y))};}
function zoomCanvas(e:WheelEvent){
 if(!project.value)return;e.preventDefault();
 const box=(e.currentTarget as HTMLElement).getBoundingClientRect();
 if(e.ctrlKey||e.metaKey){
  const next=Math.min(4,Math.max(1,canvasZoom.value*Math.exp(-Math.max(-60,Math.min(60,e.deltaY))*.003)));
  if(next===canvasZoom.value)return;
  const cx=e.clientX-box.left-box.width/2,cy=e.clientY-box.top-box.height/2,ratio=next/canvasZoom.value;
  canvasPan.value={x:cx-(cx-canvasPan.value.x)*ratio,y:cy-(cy-canvasPan.value.y)*ratio};
  canvasZoom.value=next;
 }else if(canvasZoom.value>1){
  canvasPan.value={x:canvasPan.value.x-e.deltaX,y:canvasPan.value.y-e.deltaY};
 }
 clampCanvasPan(box);
}
function resetCanvasView(){canvasZoom.value=1;canvasPan.value={x:0,y:0};}
let dragOrigin:EditorProject|null=null,dragResult:EditorProject|null=null;
const activeShot=computed(()=>project.value?.shots.find(s=>s.id===activeShotId.value)),pageShots=computed(()=>project.value?.shots.filter(s=>s.page===selectedPage.value)??[]);
const drawingMark=shallowRef<EditorMark>(DEFAULT_EDITOR_MARKS.highlight);
const nextMarkStyle:Record<EditorMark['kind'],EditorMark>={...DEFAULT_EDITOR_MARKS};
const markToDraw=computed<EditorMark>(()=>drawingMark.value.kind==='number'?{...drawingMark.value,number:(project.value?.shots.reduce((n,s)=>s.mark?.kind==='number'?Math.max(n,s.mark.number):n,0)??0)+1}:drawingMark.value);
const markKind=(shot:EditorShot):EditorMark['kind']=>shot.mark?.kind??'highlight';
const markLabels={highlight:'高亮',underline:'下划线',box:'选框',arrow:'箭头',text:'文字',spotlight:'聚光灯',number:'序号'};
const allTools=['highlight','underline','box','arrow','text','spotlight','number'] as const;
const icons={highlight:'M4 14h13v6H4z M8 12l7-8 4 4-8 7',underline:'M4 19h16 M7 4v6a5 5 0 0 0 10 0V4',box:'M4 5h16v14H4z',arrow:'M4 19L19 5M10 5h9v9',text:'M3 5h18M12 5v15M8 20h8',spotlight:'M3 3h18v18H3z M7 8h10v8H7z',number:'M7 3L5 21M16 3l-2 18M3 9h17M2 15h17'};
const toolTitle=(k:EditorMark['kind'])=>ui(k==='highlight'?'框选高亮':k==='underline'?'画下划线':markLabels[k]);
const markName=(kind:EditorMark['kind'])=>markLabels[kind];
const pageShade=computed(()=>pageShots.value.find(s=>s.mark?.kind==='spotlight')?.mark);
const styleMark=computed(()=>{const mark=editingNext.value&&armed.value?drawingMark.value:project.value&&activeShot.value?resolveEditorMark(activeShot.value,project.value.opacity):undefined;
 return mark?.kind==='spotlight'&&pageShade.value?{...mark,color:pageShade.value.color,opacity:pageShade.value.opacity}:mark;
});
const timing=computed(()=>{
 const p=project.value;return p?.pages.length?getPresetTiming(getPreset(p.presetId),{pages:p.pages,introFrames:p.introFrames,outroFrames:p.outroFrames,focusCues:buildEditorFocusCues(p)}):null;
});
const duration=computed(()=>timing.value?.outputFrames??1);
const timelineShots=computed(()=>{
 const counts=new Map<number,number>();
 return project.value?.shots.map((shot,index)=>{
  const window=timing.value!.windows[index],n=(counts.get(shot.page)??0)+1,kind=markKind(shot);
  counts.set(shot.page,n);
  return {shot,kind,label:`第${shot.page}页 · ${markName(kind)}${n}`,start:Math.round(window.start*60),end:Math.round(window.end*60)};
 })??[];
});
const framePercent=(value:number)=>value/duration.value*100+'%';
const pageOrder=computed(()=>new Map(project.value?.pages.map((page,i)=>[page,i+1])));
const markedPages=computed(()=>new Set(project.value?.shots.map(shot=>shot.page)));
const pages=computed(()=>availableEditorPages(project.value,session.value?.source.pageCount??0));
const hasSelection=computed(()=>Boolean(project.value?.pages.length));
const visiblePages=computed(()=>pages.value.slice(pageGroup.value*20,(pageGroup.value+1)*20));
const presetOptions=PRESETS.map(p=>({value:p.id,label:p.name.replace(' · 已确认','')}));
const currentPreset=computed(()=>ui(presetOptions.find(p=>p.value===project.value?.presetId)?.label??''));
const outputSize=computed(()=>resolveLiteratureOutput(project.value??{}));
const qualityOptions=[{value:'1080',label:'1080'},{value:'4k',label:'4K'}];
const ratioOptions=computed(()=>['16:9','9:16','4:3','3:4'].map(value=>{
 const {width,height}=resolveLiteratureOutput({frameAspectRatio:value,outputQuality:project.value?.outputQuality});
 return {value,label:`${value} · ${width} × ${height}`};
}));
const ratioPicker=ref<HTMLElement>(),ratioTrigger=ref<HTMLButtonElement>(),ratioOpen=ref(false);
const currentRatioLabel=computed(()=>ratioOptions.value.find(option=>option.value===outputSize.value.aspectRatio)?.label??outputSize.value.aspectRatio);
function toggleRatioPicker(){
 if(ratioOpen.value){closeRatioPicker();return;}
 ratioOpen.value=true;
 void nextTick(()=>ratioPicker.value?.querySelector<HTMLButtonElement>('.aspect-choice[aria-pressed="true"]')?.focus());
}
function closeRatioPicker(restoreFocus=false){
 if(!ratioOpen.value)return;
 ratioOpen.value=false;
 if(restoreFocus)ratioTrigger.value?.focus();
}
function ratioBlur(event:FocusEvent){
 if(!(event.relatedTarget instanceof Node)||!ratioPicker.value?.contains(event.relatedTarget))closeRatioPicker();
}
function chooseAspect(value:string){setFrameAspect(value);closeRatioPicker(true);}
const playerStyle=computed(()=>{
 const {width,height}=resolveLiteratureFrame(project.value??{}),box=viewportSize.value,scale=box.width&&box.height?Math.min(box.width/width,box.height/height):0;
 return {aspectRatio:width+'/'+height,width:scale?width*scale+'px':'100%',height:scale?height*scale+'px':'auto'};
});
function resizePreview(){
 
 const node=canvasViewport.value;if(!node)return;const box=node.getBoundingClientRect(),style=getComputedStyle(node);
 const horizontal=(parseFloat(style.paddingLeft)||0)+(parseFloat(style.paddingRight)||0),vertical=(parseFloat(style.paddingTop)||0)+(parseFloat(style.paddingBottom)||0);
 viewportSize.value={width:Math.max(0,box.width-horizontal),height:Math.max(0,box.height-vertical)};
}
function setFrameAspect(value:string){
 if(!project.value)return;resolveLiteratureFrame({frameAspectRatio:value});const next={...project.value};delete next.frameAspectRatio;
 if(value!=='16:9')next.frameAspectRatio=value as NonNullable<EditorProject['frameAspectRatio']>;change(next);
}
function setOutputQuality(value:string){
 if(!project.value||!qualityOptions.some(option=>option.value===value))return;
 const next={...project.value};delete next.outputQuality;
 if(value!=='1080')next.outputQuality=value as LiteratureOutputQuality;
 change(next);
}
function fail(e:unknown){if(alive)error.value=e instanceof Error?e.message:String(e);}
function pause(){preview?.pause();playing.value=false;frame.value=previewFrame;}
function seek(value:number){pause();previewFrame=frame.value=Math.round(Math.max(0,Math.min(duration.value-1,value)));preview?.seek(frame.value);}
function outputFrame(p:EditorProject,modelFrame:number){return Math.round((getPresetTiming(getPreset(p.presetId),{pages:p.pages,introFrames:p.introFrames}).introEnd+(modelFrame-getEntranceEnd(p.pages.length))/30)*60);}
function checked(p:EditorProject){if(!session.value)throw Error('素材尚未就绪');return normalizeEditorProject(p,{pageCount:session.value.source.pageCount,assetIds:[session.value.source.id],sourceKind:session.value.source.kind});}
function syncPreview(){if(!preview||!project.value?.pages.length||!session.value)return;const ss=session.value;preview.update(buildEditorProps(project.value,{sourceUrl:ss.sourceUrl,width:ss.source.files[0].width,height:ss.source.files[0].height,pageSources:ss.pageSources,pdfPages:ss.pdfPages,aspectRatios:ss.ratios}),duration.value,ss.source.id,locale.value,ss);}
function snapshot():LiteratureDocument{if(!project.value||!session.value)throw Error('请先导入文献');return {id:projectId.value,project:checked(project.value),source:JSON.parse(JSON.stringify(session.value.source)),updatedAt:Date.now()};}
async function persist(){clearTimeout(timer);if(!ready.value||!project.value)return;const rev=revision;saveState.value='正在保存…';try{await Promise.all([store.saveDraft(snapshot()),store.flush()]);if(alive&&rev===revision){saveState.value='草稿已保存';saveFailed=false;}}catch(e){if(alive){saveState.value='保存失败，原记录保留';saveFailed=true;fail(e);}throw e;}}
type EditState={p:EditorProject;page:number;id:string;source:boolean;armed:boolean;next:boolean;pen:EditorMark};
const undoStack:EditState[]=[],redoStack:EditState[]=[];let restoring=false,held:EditState|null=null,holding=false,holdChanged=false;
function checkpoint():EditState|null{const p=project.value;return p?{p,page:selectedPage.value,id:activeShotId.value,source:inspecting.value,armed:armed.value,next:editingNext.value,pen:drawingMark.value}:null;}
function pushUndo(v:EditState){undoStack.push(v);if(undoStack.length>80)undoStack.shift();redoStack.length=0;}
function remember(){if(restoring||!project.value)return;if(holding){holdChanged=true;return;}const v=checkpoint();if(v)pushUndo(v);}
function beginHistory(e:PointerEvent){if(!(e.target instanceof HTMLInputElement)||e.target.type!=='range'||holding)return;holding=true;holdChanged=false;held=checkpoint();}
function endHistory(){if(holding&&held&&holdChanged)pushUndo(held);holding=holdChanged=false;held=null;}
function undo(redo=false){endHistory();const from=redo?redoStack:undoStack,to=redo?undoStack:redoStack,old=from.pop(),now=checkpoint();if(!old||!now)return;
 to.push(now);restoring=true;try{selectedPage.value=old.page;pageGroup.value=Math.max(0,Math.floor(availableEditorPages(old.p,session.value?.source.pageCount??0).indexOf(old.page)/20));activeShotId.value=old.id;inspecting.value=old.source;armed.value=old.armed;editingNext.value=old.next;
 drawingMark.value=old.p.shots.find(s=>s.id===old.id)?.mark??old.pen;change(old.p);}finally{restoring=false;}}
function change(next:EditorProject,refreshPreview=true){try{const valid=checked(next);remember();project.value=valid;revision++;if(!inspecting.value)pause();if(refreshPreview){syncPreview();if(!inspecting.value)seek(frame.value);else if(frame.value>=duration.value){returnFrame=duration.value-1;seek(returnFrame);}}saveState.value='待保存…';clearTimeout(timer);timer=setTimeout(()=>void persist().catch(fail),600);}catch(e){fail(e);}}
function setOption(key:'presetId'|'background',value:string){if(project.value)change({...project.value,[key]:value} as EditorProject);}
function setInstantFocus(value:boolean){const p=project.value;if(!p)return;const next={...p};if(value)next.instantFocus=true;else delete next.instantFocus;change(next);}
function togglePage(page:number,value:boolean,confirmed=false){if(!project.value)return;if(value&&!project.value.pages.includes(page)&&project.value.pages.length>=MAX_EDITOR_PAGES){notice.value=ui('单个预设最多编排 15 页，请先取消一页');return;}if(!value&&!confirmed&&project.value.shots.some(s=>s.page===page)){removePage.value=page;return;}const selected=value?[...project.value.pages,page]:project.value.pages.filter(n=>n!==page);change(reconcileEditorPages(project.value,selected));if(!project.value.shots.some(s=>s.id===activeShotId.value))activeShotId.value='';}
function selectPages(next:number[]){
 const p=project.value;if(!p||loading.value)return;
 const drops=p.shots.some(s=>!next.includes(s.page));
 if(drops){pageAction.value={kind:'select',pages:next};return;}
 applyPageSelection(next);
}
function applyPageSelection(next:number[]){const p=project.value;if(!p)return;if(next.length>MAX_EDITOR_PAGES){next=next.slice(0,MAX_EDITOR_PAGES);notice.value=ui('单个预设最多编排 15 页，已选前 15 页');}change(reconcileEditorPages(p,next));if(!next.length)leaveSource();if(!project.value?.shots.some(s=>s.id===activeShotId.value))activeShotId.value='';}
function selectAllPages(){const p=project.value;if(p)selectPages([...p.pages,...pages.value.filter(n=>!p.pages.includes(n))]);}
function invertPages(){const p=project.value;if(p)selectPages(pages.value.filter(n=>!p.pages.includes(n)));}
function removeAssets(ids:number[]){const p=project.value;if(!p||!ids.length||loading.value)return;
 const target=new Set(ids);const next=removeEditorPages(p,ids);change(next);
 if(target.has(selectedPage.value)){leaveSource();selectedPage.value=availableEditorPages(next,session.value?.source.pageCount??0)[0]??0;}
 if(!next.shots.some(s=>s.id===activeShotId.value))activeShotId.value='';
 pageGroup.value=Math.max(0,Math.min(pageGroup.value,Math.ceil(pages.value.length/20)-1));
}
function requestAssetRemoval(ids:number[]){if(ids.length>1)pageAction.value={kind:'remove',pages:[...ids]};else removeAssets(ids);}
function confirmPageAction(){const action=pageAction.value;pageAction.value=null;if(action?.kind==='remove')removeAssets(action.pages);else if(action)applyPageSelection(action.pages);}
function sourceView(page:number){if(loading.value)return;if(!inspecting.value){pause();returnFrame=frame.value;}selectedPage.value=page;pageGroup.value=Math.max(0,Math.floor(pages.value.indexOf(page)/20));inspecting.value=true;}
function viewPage(page:number){insertionAnchor.value='';sourceView(page);activeShotId.value='';editingNext.value=true;}
function scenePage(){
 const current=playing.value?previewFrame:frame.value,visible=timelineShots.value.find(c=>current>=c.start&&current<c.end);
 if(visible)return visible.shot.page;
 const stage=previewRoot.value,box=stage?.getBoundingClientRect();
 if(stage&&box?.width&&box.height){
  const cx=box.left+box.width/2,cy=box.top+box.height/2;
  const layers=Array.from(stage.querySelectorAll<HTMLElement>('[data-reveal-page]')).map(el=>{const r=el.getBoundingClientRect(),area=Math.max(0,Math.min(box.right,r.right)-Math.max(box.left,r.left))*Math.max(0,Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top));return {page:Number(el.dataset.revealPage),area,mid:cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom,z:Number(el.style.zIndex)||0};}).filter(p=>p.area>4);
  layers.sort((a,b)=>Number(b.mid)-Number(a.mid)||(a.mid?b.z-a.z:b.area-a.area)||b.z-a.z);if(layers.length)return layers[0].page;
 }
 return pageOrder.value.has(selectedPage.value)?selectedPage.value:project.value?.pages[0]??1;
}
const insertionAnchor=ref('');
const dragPage=ref<number>();
function movePage(page:number|undefined,target:number){const p=project.value;if(!p||page===undefined||page===target||!p.pages.includes(page)||!p.pages.includes(target))return;const to=p.pages.indexOf(target),order=p.pages.filter(n=>n!==page);order.splice(to,0,page);change(reconcileEditorPages(p,order));}
function moveByKey(page:number,event:KeyboardEvent){if(!event.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||!project.value)return;event.preventDefault();const order=project.value.pages,index=order.indexOf(page),other=order[index+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)];if(other)movePage(page,other);}

function syncPageCheck(event:Event,page:number){const input=event.target;if(input instanceof HTMLInputElement)input.checked=pageOrder.value.has(page);}
function patchShot(patch:Partial<EditorShot>,refreshPreview=true){if(project.value&&activeShot.value)change(updateEditorShot(project.value,activeShot.value.id,patch),refreshPreview);}
function selectShot(shot:EditorShot){insertionAnchor.value=shot.id;sourceView(shot.page);activeShotId.value=shot.id;editingNext.value=false;armed.value=true;drawingMark.value=resolveEditorMark(shot,project.value?.opacity??'medium');}
function selectById(id:string){const shot=project.value?.shots.find(s=>s.id===id);if(shot)selectShot(shot);}
function moveMark(id:string,rect:HighlightRect){const p=project.value;if(p)change(updateEditorShot(p,id,{rect}));}
function deleteShot(shot:EditorShot,event?:MouseEvent){
 if(!project.value)return;
 const button=event?.currentTarget as HTMLButtonElement|undefined;
 const hadFocus=document.activeElement===button;
 const row=button?.parentElement;
 const focusTarget=(row?.nextElementSibling??row?.previousElementSibling)?.querySelector<HTMLButtonElement>('button');
 change(removeEditorShot(project.value,shot.id));if(activeShotId.value===shot.id){activeShotId.value='';editingNext.value=true;}
 if(hadFocus)void nextTick(()=>(focusTarget??document.getElementById('literature-highlight-tool'))?.focus());
}
function editStyle(patch:{color?:string;opacity?:number;thickness?:number;text?:string;fontScale?:number;strokeColor?:string;strokeWidth?:number;feather?:number}){
 const current=styleMark.value;if(!current||loading.value||patch.text!==undefined&&!patch.text.trim())return;
 const next={...current,...patch} as EditorMark;
 drawingMark.value=next;nextMarkStyle[next.kind]=next;
 if(next.kind==='spotlight'&&project.value){
  const p=project.value,global=patch.color!==undefined||patch.opacity!==undefined;
  if((global&&pageShade.value)||(!editingNext.value&&activeShot.value))change({...p,shots:p.shots.map(s=>{
    if(s.page!==selectedPage.value||s.mark?.kind!=='spotlight')return s;
    if(!editingNext.value&&s.id===activeShotId.value)return {...s,mark:next};
    return global?{...s,mark:{...s.mark,color:next.color,opacity:next.opacity}}:s;
  })});return;
 }
 if(!editingNext.value&&activeShot.value)patchShot({mark:next});
}
function openInspector(kind:EditorMark['kind']){
 const p=project.value;if(loading.value||!p)return;
 if(inspecting.value&&armed.value&&drawingMark.value.kind===kind){closeInspector();return;}
 const page=inspecting.value?selectedPage.value:scenePage();if(!p.pages.includes(page))return;
 sourceView(page);armed.value=true;activeShotId.value='';editingNext.value=true;drawingMark.value=nextMarkStyle[kind];
 if(drawingMark.value.kind==='text'&&drawingMark.value.text==='文字')drawingMark.value={...drawingMark.value,text:ui('文字')};
 if(kind==='number')drawingMark.value={...nextMarkStyle.number,kind:'number',number:p.shots.reduce((n,s)=>s.mark?.kind==='number'?Math.max(n,s.mark.number):n,0)+1};
}
function leaveSource(){inspecting.value=false;editingNext.value=false;armed.value=false;}
function closeInspector(){leaveSource();seek(Math.min(returnFrame,duration.value-1));}
function addRect(rect:HighlightRect,mark:EditorMark){const p=project.value;if(!p||!pageOrder.value.has(selectedPage.value))return;
 if(mark.kind==='spotlight'&&pageShade.value)mark={...mark,color:pageShade.value.color,opacity:pageShade.value.opacity};
 const id=crypto.randomUUID();if(mark.kind==='number')mark={...mark,number:p.shots.reduce((n,s)=>s.mark?.kind==='number'?Math.max(n,s.mark.number):n,0)+1};
 change(addEditorShot(p,selectedPage.value,rect,id,activeShotId.value||insertionAnchor.value||undefined,mark));insertionAnchor.value=id;activeShotId.value=id;editingNext.value=false;drawingMark.value=mark.kind==='number'?{...mark,number:mark.number+1}:mark;
}
function chino(n:number){const d='零一二三四五六七八九';return n<10?d[n]:n<100?(n<20?'':d[Math.floor(n/10)])+'十'+(n%10?d[n%10]:''):String(n);}
const effects={highlight:'高亮效果',underline:'划线效果',box:'选框效果',arrow:'箭头效果',text:'文字效果',spotlight:'聚光效果',number:'序号效果'};
function magneticClips(p:EditorProject|null):MagneticClip[]{if(!p?.pages.length)return [];const t=getPresetTiming(getPreset(p.presetId),{...p,focusCues:buildEditorFocusCues(p)}),zh=locale.value==='zh';
 const names={highlight:'Highlight effect',underline:'Underline effect',box:'Box effect',arrow:'Arrow effect',text:'Text effect',spotlight:'Spotlight effect',number:'Number effect'};
 return [{id:'__intro',kind:'intro',title:zh?'文献堆叠':tr('Document stack'),detail:zh?'入场效果':tr('Entrance'),start:0,end:Math.round(t.introEnd*60),selected:false},
 ...p.shots.map((s,i)=>({id:s.id,kind:markKind(s),title:zh?'第'+chino(s.page)+'页':tr('Page {n}',{n:s.page}),detail:zh?effects[markKind(s)]:tr(names[markKind(s)]),selected:s.id===activeShotId.value,start:Math.round(t.windows[i].start*60),end:Math.round(t.windows[i].end*60)})),
 {id:'__outro',kind:'outro',title:zh?'文献堆叠':tr('Document stack'),detail:zh?'离场效果':tr('Exit'),start:Math.round(t.exitStart*60),end:t.outputFrames,selected:false}];}
const visibleClips=computed(()=>magneticClips(project.value));
function selectClip(id:string){const p=project.value;if(!p)return;if(id==='__intro'||id==='__outro')viewPage(id==='__intro'?p.pages[0]:p.pages.at(-1)!);else selectById(id);}
function proposeClip(c:{id:string;start:number;end:number;mode:'left'|'right'|'move'}){
 const p=dragOrigin;if(!p)return visibleClips.value;const orig=magneticClips(p),old=orig.find(x=>x.id===c.id);if(!old)return orig;
 if(old.kind==='intro'||old.kind==='outro'){const key=old.kind==='intro'?'introFrames':'outroFrames';dragResult={...p,[key]:Math.max(1,Math.min(1800,c.end-c.start))};}
 else{const shot=p.shots.find(s=>s.id===c.id)!;
 if(c.mode==='move'){const middle=(c.start+c.end)/2,others=p.shots.filter(s=>s.id!==shot.id);let pos=others.findIndex(s=>{const x=orig.find(t=>t.id===s.id)!;return middle<(x.start+x.end)/2;});if(pos<0)pos=others.length;others.splice(pos,0,shot);dragResult=scheduleEditorShots(p,others);}
 else{const delta=c.mode==='right'?c.end-old.end:c.start-old.start;dragResult=trimEditorCue(p,shot,c.mode,Math.round(delta/2));}}
 return magneticClips(dragResult);
}
function endDrag(abort=false){const p=dragResult,old=dragOrigin;dragResult=dragOrigin=null;if(!abort&&p&&old&&JSON.stringify(p)!==JSON.stringify(old))change(p);}
function showPreviewFrame(value:number){if(!alive||inspecting.value)return;previewFrame=value;track?.setTime(value);if(!playing.value||Math.abs(frame.value-value)>=3)frame.value=value;}
watch(timelineHost,node=>{track?.dispose();track=undefined;if(!node)return;track=attachMagneticTimeline(node,{
 seek(f){leaveSource();seek(f);},select:selectClip,begin(id){if(id)selectClip(id);if(!inspecting.value)pause();dragOrigin=project.value;dragResult=null;},propose:proposeClip,finish:endDrag});track.update(visibleClips.value);track.setTime(frame.value);},{flush:'post'});
watch(visibleClips,items=>track?.update(items),{flush:'post'});watch(frame,f=>track?.setTime(f));onBeforeUnmount(()=>track?.dispose());
function trackKey(e:KeyboardEvent){if(!project.value||e.target instanceof HTMLElement&&e.target.closest('[data-mag-clip]'))return;
 const keys:Record<string,number>={Home:0,End:duration.value-1,ArrowLeft:frame.value-(e.shiftKey?10:1),ArrowRight:frame.value+(e.shiftKey?10:1)};
 if(e.key in keys){e.preventDefault();leaveSource();seek(keys[e.key]);}}
async function install(next:LiteratureSession,p:EditorProject,id:string){
 if(!alive){await next.dispose();return;}const validated=migrateEditorProject(p,{pageCount:next.source.pageCount,assetIds:[next.source.id],sourceKind:next.source.kind});const previous=session.value;endHistory();undoStack.length=redoStack.length=0;pause();session.value=next;project.value=validated;projectId.value=id;selectedPage.value=validated.shots[0]?.page??availableEditorPages(validated,next.source.pageCount)[0]??0;activeShotId.value=validated.shots[0]?.id??'';pageGroup.value=Math.max(0,Math.floor(pages.value.indexOf(selectedPage.value)/20));inspecting.value=false;await nextTick();if(!alive)return;syncPreview();seek(validated.shots.length?outputFrame(validated,validated.shots[0].start+validated.shots[0].liftDuration):Math.round(getPresetTiming(getPreset(validated.presetId),{pages:validated.pages,introFrames:validated.introFrames}).introEnd*60));await previous?.dispose();
}
async function choose(){if(loading.value||!ready.value)return;loading.value=true;error.value='';pause();const token=++importToken;let next:LiteratureSession|null=null;
 try{const prev=session.value,old=project.value;next=await chooseLiteratureSource(lifetime.signal,persist,prev?.source);if(!next)return;if(!alive||token!==importToken){await next.dispose();return;}
 const appended=prev&&old?[...old.pages,...Array.from({length:next.source.pageCount-prev.source.pageCount},(_,i)=>prev.source.pageCount+i+1)]:[];
 const offset=old?getEntranceEnd(appended.length)-getEntranceEnd(old.pages.length):0;
 const fresh=old&&prev?reconcileEditorPages({...old,sourceKind:next.source.kind,shots:old.shots.map(s=>({...s,start:s.start+offset}))},appended):{...createEditorProject(next.source.pageCount,next.source.id,next.source.kind,next.source.files[0].name.replace(/\.[^.]+$/,'')),pages:Array.from({length:next.source.kind==='pdf'?Math.min(5,next.source.pageCount):next.source.pageCount},(_,i)=>i+1),background:'transparent' as const};
 await install(next,fresh,old?projectId.value:crypto.randomUUID());await persist();notice.value='文献已导入；堆叠排序按勾选顺序确定，无框页不生成聚焦镜头。';}catch(e){if(next&&next!==session.value)await next.dispose().catch(()=>{});fail(e);}finally{if(alive)loading.value=false;}}
async function restore(){let next:LiteratureSession|undefined;loading.value=true;restoreFailed.value=false;error.value='';try{const saved=await store.draft();if(!alive)return;if(saved){next=await restoreLiteratureSource(saved.source,lifetime.signal);await install(next,saved.project,saved.id);}if(alive){ready.value=true;saveState.value=project.value?'草稿已恢复':'等待导入文献';}}catch(e){if(next&&next!==session.value)await next.dispose().catch(()=>{});fail(e);if(alive){ready.value=false;restoreFailed.value=true;saveState.value='草稿未恢复，原记录保留';}}finally{if(alive)loading.value=false;}}
function play(){if(loading.value||!project.value?.pages.length)return;leaveSource();if(playing.value)pause();else{if(frame.value>=duration.value-1)seek(0);preview?.play();}}
async function checkRender(){try{const runtime=await checkLiteratureRuntime();if(alive){renderReady.value=runtime.ready;renderEnvironment.value=runtime.message;}}catch(e){fail(e);}}
async function refreshRender(){clearTimeout(pollTimer);try{const value=await pollLiteratureRender();if(!alive)return;renderStatus.value=value;if(value.cleanupError||value.recordError)error.value=value.cleanupError||value.recordError||'';if(value.state==='running')pollTimer=setTimeout(()=>void refreshRender(),650);}catch(e){fail(e);if(alive)pollTimer=setTimeout(()=>void refreshRender(),2000);}}
async function generate(){
 if(!project.value?.pages.length||loading.value||renderPending.value||rendering.value||!renderReady.value)return;
 pause();renderPending.value=true;error.value='';
 try{
  const document=snapshot();
  selectingDestination.value=true;
  const destination=await chooseLiteratureDestination(document,locale.value);
  selectingDestination.value=false;
  if(!destination||!alive)return;
  await persist();
  const value=await startLiteratureRender(document,destination);
  if(alive){savedVideo.value=undefined;renderStatus.value=value;void refreshRender();}
 }catch(e){fail(e);}finally{if(alive){selectingDestination.value=false;renderPending.value=false;}}
}
async function cancelRender(){renderPending.value=true;try{const value=await cancelLiteratureRender();if(alive){renderStatus.value=value;clearTimeout(pollTimer);if(value.cleanupError)error.value=value.cleanupError;}}catch(e){fail(e);}finally{if(alive)renderPending.value=false;}}
async function saveVideo(){const source=renderStatus.value.path;renderPending.value=true;try{const saved=await saveLiteratureRender();if(alive&&saved){savedVideo.value={source,downloading:saved.downloading};if(saved.warning)error.value=saved.warning;}}catch(e){fail(e);}finally{if(alive)renderPending.value=false;}}
async function canLeave(){if(loading.value||renderPending.value){notice.value='请等待当前读取、提交或保存完成后离开';return false;}endDrag(true);try{await persist();await store.flush();return true;}catch{leaveOpen.value=true;return new Promise<boolean>(resolve=>leaveResolve=resolve);}}
function answerLeave(ok:boolean){leaveOpen.value=false;leaveResolve?.(ok);leaveResolve=undefined;}
function beforeUnload(e:BeforeUnloadEvent){if(loading.value||rendering.value||renderPending.value||saveFailed||saveState.value==='待保存…'||saveState.value==='正在保存…'){e.preventDefault();e.returnValue='';}}
function keydown(e:KeyboardEvent){if(e.defaultPrevented||e.isComposing)return;const el=e.target as HTMLElement,typing=el?.isContentEditable||el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&!['range','checkbox','color','button','radio'].includes(el.type);
 if(!typing&&project.value&&!loading.value){
  const k=e.key.toLowerCase();if((e.metaKey||e.ctrlKey)&&!e.altKey&&(k==='z'||k==='y')){e.preventDefault();undo(k==='y'||e.shiftKey);return;}
  if((e.key==='Delete'||e.key==='Backspace')&&activeShot.value&&!removePage.value&&!pageAction.value){e.preventDefault();deleteShot(activeShot.value);return;}
 }
 if(typing)return;if(inspecting.value){if(e.key==='Escape'){e.preventDefault();closeInspector();return;}}if(e.code==='Space'&&!['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes((e.target as HTMLElement).tagName)&&!(e.target as HTMLElement).isContentEditable){e.preventDefault();play();}}
watch(locale,syncPreview);
watch(canvasViewport,node=>{viewportObserver?.disconnect();if(node){if(typeof ResizeObserver!=='undefined'){viewportObserver=new ResizeObserver(resizePreview);viewportObserver.observe(node);}resizePreview();}},{flush:'post'});
watch(previewRoot,node=>{preview?.dispose();preview=undefined;if(node){preview=mountLiteraturePreview(node,{frame:showPreviewFrame,playing:p=>{if(alive){playing.value=p;if(!p)frame.value=previewFrame;}}});syncPreview();}},{flush:'post'});
onBeforeRouteLeave(canLeave);
onMounted(async()=>{void checkUpdates(true);window.addEventListener('beforeunload',beforeUnload);window.addEventListener('scroll',closeDemoOnScroll,true);window.addEventListener('resize',closeDemoOnScroll);document.addEventListener('keydown',keydown,true);window.addEventListener('pointerup',endHistory);window.addEventListener('pointercancel',endHistory);window.addEventListener('blur',endHistory);await restore();if(alive){void checkRender();void refreshRender();}});
onBeforeUnmount(()=>{viewportObserver?.disconnect();alive=false;importToken++;lifetime.abort();clearTimeout(timer);clearTimeout(pollTimer);preview?.dispose();void session.value?.dispose().catch(()=>{});window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('scroll',closeDemoOnScroll,true);window.removeEventListener('resize',closeDemoOnScroll);document.removeEventListener('keydown',keydown,true);window.removeEventListener('pointerup',endHistory);window.removeEventListener('pointercancel',endHistory);window.removeEventListener('blur',endHistory);answerLeave(false);void disposeWorkbenchModule('literature-animation').catch(()=>console.error('文献媒体清理未完成，请重新进入后重试。'));});
</script>
<template>
  <section
    class="literature-page"
    :aria-label="ui('文献动效工作台')"
  >
    <header class="studio-bar">
      <div class="studio-brand">
        <span class="studio-mark" aria-hidden="true"><img :src="studioLogo" alt="" width="33" height="33"></span>
        <h1>{{ ui('文献动效工作台') }}</h1>
        <span class="app-version" :aria-label="ui('版本')">v{{appVersion}}</span>
      </div>
      <div class="studio-controls">
        <label class="language-switch">
          <span class="sr-only">{{ui('语言')}}</span>
          <select id="literature-language" v-model="locale" :aria-label="ui('语言')">
            <option v-for="language in languages" :key="language.value" :value="language.value" :lang="language.value==='zh'?'zh-CN':language.value">{{language.label}}</option>
          </select>
        </label>
        <button
          class="theme-switch"
          type="button"
          :aria-label="ui('浅色主题')"
          :aria-pressed="theme==='light'"
          :title="theme==='light'?ui('切换到深色主题'):ui('切换到浅色主题')"
          @click="toggleTheme"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 18h6m-5 3h4m-7-9.2A6 6 0 1 1 17 12c-1.1 1.2-2 2.2-2 4H9c0-1.8-.8-2.9-2-4.2Z" />
            <path d="M2 9h2m16 0h2M5 3l1.4 1.4M19 3l-1.4 1.4" />
          </svg>
        </button>
      </div>
      <button id="check-app-updates" class="update-check" type="button" :disabled="checkingUpdate" :title="updateLabel" @click="checkUpdates(true)">{{checkingUpdate?ui('正在检查更新…'):ui('检查更新')}}</button>
      <a class="source-link" href="https://github.com/YeaBrave" target="_blank" rel="noopener noreferrer" :aria-label="ui('开源主页')" :title="ui('开源主页')">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.76-.24.76-.54v-2.09c-3.12.68-3.78-1.33-3.78-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.69.08-.68.08-.68 1.12.08 1.7 1.15 1.7 1.15 1 1.71 2.62 1.22 3.26.93.1-.73.39-1.22.71-1.5-2.49-.28-5.1-1.24-5.1-5.54 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.1-2.96 0 0 .94-.3 3.08 1.15a10.72 10.72 0 0 1 5.6 0c2.14-1.45 3.08-1.15 3.08-1.15.6 1.54.22 2.68.1 2.96.72.78 1.15 1.78 1.15 3 0 4.31-2.61 5.25-5.1 5.53.4.35.75 1.02.75 2.07v3.11c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z"/></svg>
        <span>{{ui('开源')}}</span>
      </a>
    </header>
    <div v-if="updateStatus?.status==='available'" class="update-banner" role="status">
      <strong>{{ui('发现新版本')+' '+(updateStatus.latestVersion??'')}}</strong>
      <a :href="updateStatus.releaseUrl" target="_blank" rel="noopener noreferrer">{{ui('查看更新说明')}}</a>
      <a :href="updateStatus.guideUrl" target="_blank" rel="noopener noreferrer">{{ui('更新本地网页版')}}</a>
    </div>
    <div ref="workspaceRoot" class="workspace" :style="workspaceStyle">
      <aside
        id="literature-pages-panel"
        class="pages"
        :aria-label="ui('文献页序')"
      >
        <header class="panel-title">
          <div class="region-title"><h2>{{ ui("页序") }}</h2></div>
          <small>{{ project?.pages.length??0 }} / {{ pages.length }} {{ ui("页") }}</small>
        </header>
        <div class="rail-actions">
          <MkButton id="literature-import" size="sm" :variant="project?'secondary':'primary'" :disabled="loading||!ready" @click="choose">{{ ui('导入PDF/jpeg/png/svg/') }}</MkButton>
        </div>
        <div class="library-actions" role="group" :aria-label="ui('素材管理')">
          <button id="library-select-all" type="button" :disabled="loading||!pages.length" @click="selectAllPages">{{ui('全选')}}</button>
          <button id="library-invert" type="button" :disabled="loading||!pages.length" @click="invertPages">{{ui('反选')}}</button>
          <button id="library-remove" type="button" :disabled="loading||!hasSelection" @click="project&&requestAssetRemoval(project.pages)">{{ui('删除')}}</button>
        </div>
        <div class="thumbnail-controls" @change="persistThumbnailZoom">
          <label for="literature-thumbnail-zoom">{{ ui('缩略图缩放') }}</label>
          <MkRange
            id="literature-thumbnail-zoom"
            v-model="thumbnailZoom"
            :min="thumbnailZoomLimits.min"
            :max="thumbnailZoomLimits.max"
            :step="thumbnailZoomLimits.step"
            :label="ui('缩略图缩放')"
            :value-label="thumbnailZoom+'%'"
          />
        </div>
        <div
          v-if="project&&session&&pages.length"
          ref="thumbnailGrid"
          class="page-grid"
          :class="{'page-grid--full':thumbnailZoom===thumbnailZoomLimits.max}"
          :style="thumbnailStyle"
        >
          <div
            v-for="page in visiblePages"
            :key="page"
            class="page-tile"
            :draggable="!loading&&pageOrder.has(page)"
            :title="ui('拖动已选页面调整入场顺序，或按 Alt 加方向键')"
            @dragstart="dragPage=page;$event.dataTransfer?.setData('text/plain',String(page))"
            @dragover.prevent @drop.prevent="movePage(dragPage,page);dragPage=undefined" @dragend="dragPage=undefined"
            @keydown="moveByKey(page,$event)"
            :class="{'page-tile--active':selectedPage===page}"
            @change="syncPageCheck($event,page)"
          >
            <button class="asset-remove" type="button" :data-remove-page="page" :disabled="loading" :aria-label="ui('删除')+' · '+ui('第'+page+'页')" :title="ui('删除')+' · '+ui('第'+page+'页')" @click.stop="requestAssetRemoval([page])" @pointerdown.stop>×</button>
            <div class="page-visual">
              <PageCanvas
                :session="session"
                :page="page"
                :width="pageRenderWidth(thumbnailRasterWidth,session.ratios[page]||1,thumbnailDpr)"
              />
              <MkButton
                v-button-attrs="{'aria-label':ui('查看第'+page+'页'),'aria-pressed':selectedPage===page}"
                size="sm"
                variant="ghost"
                :disabled="loading"
                @click="viewPage(page)"
              />
            </div>
            <div class="page-meta">
              <div class="page-meta-heading">
                <span class="page-id">
                  {{ ui(session.pdfPages?.[page]||session.source.kind==='pdf'?'PDF 第'+(session.pdfPages?.[page]??page)+' 页':'图片 '+page) }}
                </span>
                <span
                  v-if="markedPages.has(page)"
                  class="page-mark-dot"
                  role="img"
                  :aria-label="ui('有标注')"
                  :title="ui('有标注')"
                />
              </div>
              <MkCheckbox
                :id="'literature-page-'+page"
                v-page-check-label="ui('第'+page+'页：'+(pageOrder.has(page)?'堆叠排序第'+pageOrder.get(page)+'位':'堆叠排序'))"
                :model-value="pageOrder.has(page)"
                :label="ui('堆叠排序')"
                :disabled="loading"
                @update:model-value="togglePage(page,$event)"
              >
                <template #indicator>
                  <span class="stack-order-badge" :class="{'stack-order-badge--empty':!pageOrder.has(page)}" :style="{'--badge-size':Math.max(24,String(pageOrder.get(page)??'').length*7+5)+'px'}" aria-hidden="true">{{ pageOrder.get(page) }}</span>
                </template>
              </MkCheckbox>
            </div>
          </div>
        </div>
        <p v-else class="panel-placeholder">{{ui(project?'素材已移除，可继续导入新文件。':'导入 PDF 或图片序列后，在这里查看和排列页面。')}}</p>
        <div
          v-if="pages.length>20"
          class="pagination"
        >
          <MkButton
            size="sm"
            :disabled="loading||pageGroup===0"
            @click="pageGroup--"
          >
            {{ ui("上一组") }}
          </MkButton>
          <MkButton
            size="sm"
            :disabled="loading||(pageGroup+1)*20>=pages.length"
            @click="pageGroup++"
          >
            {{ ui("下一组") }}
          </MkButton>
        </div>
      </aside>
      <WorkspaceDivider
        class="workspace-divider--pages"
        :label="ui('调整页序栏宽度')" controls="literature-pages-panel" orientation="vertical"
        :value="layout.sizes.pages" :min="minimumWorkspaceSizes.pages" :max="layout.limits.pages"
        :default-value="defaultWorkspaceSizes.pages"
        @resize="(value,commit)=>resizeWorkspace('pages',value,commit)"
        @drag-state="setThumbnailResizing"
      />
      <section
        class="main-stage"
        :aria-label="ui('文献画布与时间轴')"
      >
        <header
          class="canvas-toolbar annotation-toolbar"
          :aria-label="ui('文献标注工具')"
        >

          <div class="actions canvas-tools">
            <div class="frame-config">
              <span class="toolbar-group-label">{{ui('画布')}}</span>
            <div ref="ratioPicker" class="canvas-aspect" @focusout="ratioBlur" @keydown.esc.stop="closeRatioPicker(true)">
              <button
                ref="ratioTrigger"
                id="literature-frame-aspect"
                type="button"
                class="aspect-trigger"
                :aria-label="ui('画幅比例')+' · '+currentRatioLabel"
                aria-controls="literature-ratio-options"
                :aria-expanded="ratioOpen"
                :data-aspect="outputSize.aspectRatio"
                :disabled="!project||loading||inspecting"
                @click="toggleRatioPicker"
              >
                <span class="aspect-summary"><strong>{{outputSize.aspectRatio}}</strong><small>{{outputSize.width}} × {{outputSize.height}}</small></span>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
                  <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
              <div v-show="ratioOpen" id="literature-ratio-options" class="aspect-choices" role="group" :aria-label="ui('画幅比例')">
                <button
                  v-for="option in ratioOptions" :key="option.value" type="button" class="aspect-choice"
                  :data-ratio="option.value" :aria-pressed="outputSize.aspectRatio===option.value"
                  @click="chooseAspect(option.value)"
                >{{ option.label }}</button>
              </div>
            </div>
            </div>
            <div class="annotation-toolset" role="toolbar" :aria-label="ui('标注工具')">
            <button v-for="kind in allTools" :key="kind" type="button" :id="kind==='highlight'?'literature-highlight-tool':undefined"
              class="ink-tool" :data-mark-tool="kind" :aria-label="toolTitle(kind)" :title="toolTitle(kind)" :aria-pressed="inspecting&&armed&&drawingMark.kind===kind"
              :disabled="loading||!project||(inspecting&&!pageOrder.has(selectedPage))" @click="openInspector(kind)">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="icons[kind]"/></svg><span>{{ toolTitle(kind) }}</span>
            </button>
            <button v-if="inspecting" class="ink-tool back-to-cut" type="button" :aria-label="ui('返回编排')" :title="ui('返回编排')" @click="closeInspector">↩</button>
            </div>
          </div>
          <small v-if="project">{{ ui("第"+selectedPage+"页") }} · {{ ui(pageOrder.has(selectedPage)?pageShots.length+' 条标注':'未参与堆叠排序') }}</small>
          <div v-if="inspecting&&armed&&styleMark" class="tool-properties" @pointerdown.capture="beginHistory" role="group" :aria-label="ui('标注样式')">
            <span class="prop-context">{{ ui(markName(styleMark.kind)) }}</span>
            <label class="tool-prop"><span>{{ui(styleMark.kind==='spotlight'?'遮罩颜色':'颜色')}}</span><input id="literature-mark-color" type="color" :aria-label="ui(markName(styleMark.kind)+'颜色')" :value="styleMark.color" @input="editStyle({color:($event.target as HTMLInputElement).value})"/></label>
            <label class="tool-prop"><span>{{ui(styleMark.kind==='spotlight'?'整页遮罩':'不透明度')}}</span><input id="literature-mark-opacity" type="range" min="0" max="100" :value="styleMark.opacity" @input="editStyle({opacity:+($event.target as HTMLInputElement).value})"/><output>{{styleMark.opacity}}%</output></label>
            <label v-if="'thickness' in styleMark" class="tool-prop">{{ui('线条粗细')}}<input id="literature-mark-thickness" type="range" min="1" max="12" :value="styleMark.thickness" @input="editStyle({thickness:+($event.target as HTMLInputElement).value})"/><output>{{styleMark.thickness/10}}%</output></label>
            <template v-if="styleMark.kind==='text'">
              <label class="tool-prop">{{ui('文字内容')}}<input id="literature-mark-text" maxlength="200" :value="styleMark.text" @change="editStyle({text:($event.target as HTMLInputElement).value})"/></label>
              <label class="tool-prop">{{ui('字号')}}<input id="literature-font-scale" type="number" min="25" max="400" step="5" :value="Math.round((styleMark.fontScale??1)*100)" @change="editStyle({fontScale:Math.max(.25,Math.min(4,+($event.target as HTMLInputElement).value/100))})"/>%</label>
              <label class="tool-prop">{{ui('描边')}}<input id="literature-stroke-color" type="color" :value="styleMark.strokeColor??'#ffffff'" @input="editStyle({strokeColor:($event.target as HTMLInputElement).value})"/></label>
              <label class="tool-prop">{{ui('描边粗细')}}<input id="literature-stroke-width" type="number" min="0" max="1.2" step="0.1" :value="(styleMark.strokeWidth??0)/10" @change="editStyle({strokeWidth:Math.max(0,Math.min(12,+($event.target as HTMLInputElement).value*10))})"/>%</label>
            </template>
            <label v-if="styleMark.kind==='spotlight'" class="tool-prop">{{ui('羽化')}}<input id="literature-feather" type="range" min="0" max="40" :value="styleMark.feather??12" @input="editStyle({feather:+($event.target as HTMLInputElement).value})"/><output>{{(styleMark.feather??12)/10}}%</output></label>
            <button v-if="activeShot&&!editingNext" class="ink-action" type="button" @click="deleteShot(activeShot,$event)">{{ui('删除')}}</button>
          </div>
          <section class="always-timing" :aria-label="ui('镜头时长')" @pointerdown.capture="beginHistory">
            <h3>{{ui('镜头时长')}}</h3>
            <label>{{ui('抽页')}} <input id="literature-lift" type="number" min="0.8" max="5" step="0.1" :disabled="!activeShot" :value="activeShot?(activeShot.liftDuration/30).toFixed(2):''" @change="patchShot({liftDuration:Math.max(24,Math.min(150,Math.round(+($event.target as HTMLInputElement).value*30)))})"/> {{ui('秒')}}</label>
            <label>{{ui('停留')}} <input id="literature-hold" type="number" min="0" max="6" step="0.1" :disabled="!activeShot" :value="activeShot?(activeShot.holdDuration/30).toFixed(2):''" @change="patchShot({holdDuration:Math.max(0,Math.min(180,Math.round(+($event.target as HTMLInputElement).value*30)))})"/> {{ui('秒')}}</label>
            <label class="instant-focus" :title="ui('开启后镜头直接定位到标注，不再先飞行一段')"><input id="literature-instant-focus" type="checkbox" :checked="!!project?.instantFocus" @change="setInstantFocus(($event.target as HTMLInputElement).checked)"/> {{ui('定位即播放')}}</label>
          </section>
        </header>
        <div
          ref="canvasViewport"
          class="canvas-stage"
        >
          <div
            v-if="hasSelection&&project"
            class="film-frame"
            :class="{'player--transparent':project.background==='transparent'}"
            :style="playerStyle"
            @wheel="zoomCanvas"
            @dblclick="resetCanvasView"
          >
            <div
              ref="previewRoot"
              class="player"
              :style="canvasTransform"
            />
            <span class="film-format">{{ ui("成片") }} {{ outputSize.aspectRatio }}</span>
          </div>
          <div v-else class="canvas-empty" :aria-busy="loading">
            <div class="canvas-empty-icon" aria-hidden="true">
              <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M7 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h6m-6 4h6m-6 4h3M8 22h9a5 5 0 0 0 5-5V8"/>
              </svg>
            </div>
            <strong>{{ loading?ui('正在读取文献…'):restoreFailed?ui('草稿尚未恢复'):ui(project?'选择页面后即可预览':'等待导入素材') }}</strong>
            <p>{{ restoreFailed?ui('原草稿已保留，请重新读取后再编辑。'):ui(project?'全选或勾选左侧素材，开始编排。':'从页序栏导入素材后即可预览。') }}</p>
            <MkButton v-if="restoreFailed" variant="primary" :disabled="loading" @click="restore">{{ ui('重新读取草稿') }}</MkButton>
          </div>
          <LiteraturePageInspector
            v-if="inspecting&&session&&project"
            :session="session"
            :page="selectedPage"
            :shots="pageShots"
            :mark="markToDraw" :selected-id="editingNext?undefined:activeShotId" :armed="armed&&pageOrder.has(selectedPage)" @select="selectById" @move="moveMark" @play="play"
            :legacy-opacity="project.opacity"
            @close="closeInspector"
            @add="addRect"
          />
          <section v-if="rendering" class="render-progress" :aria-label="ui('文献导出任务')">
            <div class="render-progress-card">
              <div class="task-header">
                <strong aria-live="polite">{{ message(renderStatus.stage) }}</strong>
                <span aria-hidden="true">{{ Math.round(renderStatus.progress) }}%</span>
              </div>
              <MkProgressBar :value="renderStatus.progress" :label="message(renderStatus.stage)" />
              <MkButton size="sm" :disabled="renderPending" @click="cancelRender">
                {{ ui(renderPending?'正在停止…':'取消导出') }}
              </MkButton>
            </div>
          </section>
        </div>
        <div class="transport">
          <div class="actions">
            <MkButton
              size="sm"
              :disabled="!hasSelection||loading"
              @click="leaveSource();seek(0)"
            >
              {{ ui("首帧") }}
            </MkButton>
            <MkButton
              size="sm"
              :disabled="!hasSelection||loading"
              @click="play"
            >
              {{ ui(playing?'暂停':'播放') }}
            </MkButton>
          </div>
          <span class="timecode"><strong>{{ (frame/60).toFixed(2) }}</strong> / {{ (project?duration/60:0).toFixed(2) }} {{ ui("秒") }}</span>
          <small>{{ frame }} / {{ project?duration-1:0 }} {{ ui("帧") }}</small>
        </div>
        <WorkspaceDivider
          class="workspace-divider--timeline"
          :label="ui('调整时间轴高度')" controls="literature-timeline" orientation="horizontal" :direction="-1"
          :value="layout.sizes.timeline" :min="minimumWorkspaceSizes.timeline" :max="layout.limits.timeline"
          :default-value="defaultWorkspaceSizes.timeline" @resize="(value,commit)=>resizeWorkspace('timeline',value,commit)"
        />
        <div id="literature-timeline" class="timeline magnetic" tabindex="0" :aria-label="ui('镜头时间轴')" @keydown="trackKey">
          <div class="timeline-heading"><h3>{{ui('镜头时间轴')}}</h3><span class="mag-hint">{{ui('拖边缘调时长 · 拖片段换顺序 · 自动贴合')}}</span><small>{{ui(timelineShots.length+' 条聚焦镜头')}}</small></div>
          <div ref="timelineHost" class="magnetic-host" data-component="@xzdarcy/react-timeline-editor" :data-frame="frame" :data-duration="duration"/>
        </div>
      </section>
      <WorkspaceDivider
        class="workspace-divider--inspector"
        :label="ui('调整参数栏宽度')" controls="literature-inspector-panel" orientation="vertical" :direction="-1"
        :value="layout.sizes.inspector" :min="minimumWorkspaceSizes.inspector" :max="layout.limits.inspector"
        :default-value="defaultWorkspaceSizes.inspector" @resize="(value,commit)=>resizeWorkspace('inspector',value,commit)"
      />
      <aside
        id="literature-inspector-panel"
        class="inspector"
        :aria-label="ui('文献参数')"
      >
        <header class="panel-title">
          <div class="region-title"><h2>{{ ui("参数") }}</h2></div><small>{{ ui(saveState) }}</small>
        </header>
        <div v-if="project" class="inspector-body">
          <section
            class="parameter-group"
            aria-labelledby="literature-preset-heading"
          >
            <h3 id="literature-preset-heading">
              {{ ui("运镜预设") }}
            </h3>
            <div
              id="literature-preset"
              class="preset-group"
              role="group"
              :aria-label="ui('运镜预设')"
            >
              <MkButton
                v-button-attrs="{'aria-label':ui('运镜预设：'+currentPreset),'aria-expanded':presetsOpen,'aria-controls':'literature-preset-grid'}"
                size="sm"
                @click="presetsOpen=!presetsOpen"
              >
                <span class="preset-current">{{ currentPreset }} {{ presetsOpen?'▴':'▾' }}</span>
              </MkButton>
              <div
                v-show="presetsOpen"
                id="literature-preset-grid"
                class="preset-grid"
              >
                <div
                  v-for="preset in presetOptions"
                  :key="preset.value"
                  class="preset-card"
                  :class="{'preset-card--selected':project.presetId===preset.value}"
                  @pointerenter="openPresetDemo($event,preset.value,preset.label)"
                  @pointerleave="closePresetDemo"
                  @focusin="openPresetDemo($event,preset.value,preset.label)"
                  @focusout="closePresetDemo"
                  @keydown.esc="closePresetDemo()"
                >
                  <MkButton
                    v-button-attrs="{'aria-pressed':project.presetId===preset.value}"
                    size="sm"
                    :disabled="loading||inspecting"
                    @click="setOption('presetId',preset.value)"
                  >
                    <span class="preset-label"><LiteraturePresetThumbnail :preset-id="preset.value" /><span>{{ ui(preset.label) }}</span></span>
                  </MkButton>
                </div>
              </div>
            </div>
            <LiteraturePresetPreview v-if="demo" :key="demo.id" :preset-id="demo.id" :label="ui(demo.label)" :left="demo.left" :top="demo.top" :width="demo.width" />
          </section>
          <section class="parameter-group annotation-list" :aria-label="ui('本页标注')">
            <h3>{{ ui('本页标注') }} <small>{{ ui('第'+selectedPage+'页') }} · {{ pageShots.length }}</small></h3>
            <p class="note" v-if="!pageShots.length">{{ui('本页暂无标注')}}</p>
            <div class="shot-row" v-for="(shot,index) in pageShots" :key="shot.id" :class="{'shot-row--active':activeShotId===shot.id}">
              <button type="button" class="shot-pick" :aria-pressed="shot.id===activeShotId" @click="selectShot(shot)">{{ui(markName(markKind(shot)))}} {{index+1}}</button>
              <button type="button" class="ink-action" :aria-label="ui('删除'+markName(markKind(shot))+' '+(index+1))" @click="deleteShot(shot,$event)">{{ui('删除')}}</button>
            </div>
          </section>

        </div>
        <div v-else class="inspector-body">
          <p class="panel-placeholder">{{ ui('导入素材后可设置运镜和标注。') }}</p>
        </div>
        <section class="parameter-group output-panel">
          <h2>{{ ui("输出") }}</h2>
          <MkField id="literature-output-quality" :label="ui('视频质量')">
            <MkSelect
              id="literature-output-quality" :model-value="project?.outputQuality??'1080'"
              :options="qualityOptions" :disabled="!project||loading"
              @update:model-value="setOutputQuality"
            />
          </MkField>
          <MkField
            id="literature-background"
            :label="ui('导出背景')"
          >
            <MkSelect
              id="literature-background"
              :model-value="project?.background??'transparent'"
              :options="[{value:'dark',label:ui('深色')},{value:'light',label:ui('浅色')},{value:'transparent',label:ui('透明通道（MOV · ProRes 4444）')}]"
              :disabled="!project||loading"
              @update:model-value="setOption('background',$event)"
            />
          </MkField>
          <p class="note">
            {{ ui(!project||project.background==='transparent'?'MOV · ProRes 4444 · 透明':'MP4 · H.264') }} · {{ outputSize.width }} × {{ outputSize.height }} · 60 fps
          </p>
          <MkButton
            :disabled="!hasSelection||loading||inspecting||renderPending||rendering||!renderReady"
            variant="primary"
            @click="generate"
          >
            {{ ui(selectingDestination?'正在选择保存位置…':'导出视频') }}
          </MkButton>
          <template v-if="!renderReady&&!!renderEnvironment">
            <p class="note">
              {{ message(renderEnvironment||'渲染环境未就绪，请到环境检查核对文献依赖。') }}
            </p>
            <MkButton
              size="sm"
              :disabled="renderPending"
              @click="checkRender"
            >
              {{ ui("重新检查") }}
            </MkButton>
          </template>
        </section>
        <section
          v-if="!rendering&&renderStatus.state!=='idle'"
          class="render-task"
          :data-state="renderStatus.state"
          :aria-label="ui('文献导出任务')"
          aria-live="polite"
        >
          <div class="task-header">
            <strong>{{ message(renderStatus.stage) }}</strong>
            <small v-if="renderStatus.frames">{{ ui(renderStatus.frames+" 帧") }} · 60 fps</small>
          </div>
          <p v-if="renderStatus.recoveryPath" class="note">
            {{ ui("视频生成后保存失败，恢复资料已保留。请检查磁盘后重试。") }}
          </p>
          <p v-if="renderStatus.savedPath" class="note saved-path" :title="renderStatus.savedPath">
            {{ ui('已保存至：') }} <bdi>{{ renderStatus.savedPath }}</bdi>
          </p>
          <p v-if="renderStatus.saveError" class="note" role="alert">{{ message(renderStatus.saveError) }}</p>
          <div v-if="renderStatus.cleanupError||renderStatus.state==='complete'" class="actions">
            <MkButton v-if="renderStatus.cleanupError" size="sm" :disabled="renderPending" @click="cancelRender">
              {{ ui(renderPending?'正在停止…':'取消导出') }}
            </MkButton>
            <template v-if="renderStatus.state==='complete'">
              <span v-if="savedVideo&&savedVideo.source===renderStatus.path" class="saved-result">
                {{ ui(savedVideo.downloading?'已开始下载':'视频已保存') }}
              </span>
              <MkButton size="sm" :disabled="renderPending" @click="saveVideo">{{ ui("保存视频") }}</MkButton>
              <MkButton size="sm" :disabled="renderPending" @click="revealLiteratureRender().catch(fail)">
                {{ ui("显示文件位置") }}
              </MkButton>
            </template>
          </div>
        </section>
      </aside>
    </div>
    <MkConfirmDialog
      id="literature-remove-page"
      :model-value="removePage!==null"
      :title="ui('移除此页及高亮镜头？')"
      :confirm-label="ui('移除这一页')"
      :cancel-label="ui('保留')"
      @confirm="removePage!==null&&togglePage(removePage,false,true);removePage=null"
      @cancel="removePage=null"
      @update:model-value="!$event&&(removePage=null)"
    >
      <p>{{ ui("第"+removePage+"页的高亮镜头将一同移除，其他页和镜头保持不变。") }}</p>
    </MkConfirmDialog>
    <MkConfirmDialog id="library-page-action" :model-value="!!pageAction" :title="ui(pageAction?.kind==='remove'?'删除所选素材？':'更改选页并移除关联标注？')" :confirm-label="ui('确认')" :cancel-label="ui('取消')" @confirm="confirmPageAction" @cancel="pageAction=null" @update:model-value="!$event&&(pageAction=null)">
      <p>{{ui('原文件保持不变；相关标注会一同移除，可撤销恢复。')}}</p>
    </MkConfirmDialog>
    <footer
      class="status"
      aria-live="polite"
    >
      <span
        :class="{'status--error':!!error}"
        :role="error?'alert':'status'"
      >{{ message(error||notice||(!project?saveState:'')) }}</span><span class="update-status">{{updateLabel}}</span>
    </footer>
    <MkConfirmDialog
      id="literature-leave"
      :model-value="leaveOpen"
      :title="ui('草稿尚未保存')"
      :confirm-label="ui('离开')"
      :cancel-label="ui('继续编辑')"
      @confirm="answerLeave(true)"
      @cancel="answerLeave(false)"
      @update:model-value="!$event&&answerLeave(false)"
    >
      <p>{{ ui("本次保存失败，原工程未覆盖。离开会丢失尚未保存的修改。") }}</p>
    </MkConfirmDialog>
  </section>
</template>
<style scoped>
.app-version{font:12px var(--paper-mono,monospace);white-space:nowrap;color:var(--mk-color-text-secondary)}
.update-check,.library-actions button{font:inherit;color:inherit;background:var(--mk-color-bg-control);border:1px solid var(--mk-color-border-subtle);border-radius:6px;padding:7px 10px;cursor:pointer}
.update-check{margin-inline-start:auto;font-size:13px;white-space:nowrap}.update-check:disabled,.library-actions button:disabled{opacity:.45;cursor:default}
.update-banner{display:flex;gap:14px;flex-wrap:wrap;align-items:center;border:1px solid var(--mk-color-action-primary);border-radius:7px;padding:9px 14px;background:var(--mk-color-bg-panel);font-size:14px}.update-banner a{color:var(--mk-color-action-primary)}
.library-actions{display:flex;gap:7px;padding:0 12px 10px}.library-actions button{flex:1;font-size:13px;padding:6px 3px}.page-tile{position:relative}
.asset-remove{position:absolute;z-index:3;inset-block-start:7px;inset-inline-end:7px;width:25px;height:25px;border-radius:50%;border:1px solid #ffffff65;background:#1a241ed9;color:#fff;font:22px/20px sans-serif;cursor:pointer;box-shadow:0 1px 4px #0005}
.asset-remove:hover{background:#9e3838}.asset-remove:focus-visible,.library-actions button:focus-visible,.update-check:focus-visible{outline:2px solid var(--mk-color-border-focus);outline-offset:2px}
.status{display:flex;gap:12px;flex-wrap:wrap}.update-status{margin-inline-start:auto;font-size:12px;color:var(--mk-color-text-secondary)}

.extra-mark-tools{display:flex;flex-wrap:wrap;gap:6px;margin:5px 0 10px}.annotation-copy{display:grid;gap:4px;margin-bottom:8px}.annotation-copy input{color:inherit;background:var(--mk-color-bg-control);border:1px solid var(--mk-color-border-default);border-radius:5px;font:inherit;padding:5px 8px;}

.literature-page{display:flex;flex-direction:column;gap:var(--mk-space-2);height:100%;min-height:0;padding:var(--mk-space-4);color:var(--mk-color-text-primary);background:var(--mk-color-bg-workspace);overflow:hidden}
.workspace{display:grid;flex:1;min-height:0}
.saved-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.language-switch{display:inline-flex;align-items:center;border:1px solid var(--mk-color-border-subtle);border-radius:7px;padding:2px;gap:2px}
.language-switch button{appearance:none;border:0;border-radius:4px;min-width:28px;min-height:25px;background:transparent;color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs);font-weight:700;cursor:pointer}
.language-switch button[aria-pressed=true]{background:var(--color-background-surface-emphasized,var(--mk-color-bg-workspace));color:var(--mk-color-text-primary)}
.language-switch button:focus-visible{outline:2px solid var(--mk-color-border-focus);outline-offset:2px}
@media(pointer:coarse){.language-switch button{min-height:36px;min-width:34px}}
.pages,.main-stage,.inspector{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;border:var(--mk-border-width-default) solid var(--mk-color-border-subtle);border-radius:10px;background:var(--mk-color-bg-panel)}
.panel-title,.task-header,.transport,.actions,.pagination{display:flex;align-items:center;gap:var(--mk-space-2)}
.panel-title,.task-header,.pagination{justify-content:space-between}
.panel-title{flex:none;min-height:44px;padding:0 var(--mk-space-4);border-bottom:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.panel-title h2{margin:0;font-size:var(--mk-font-size-lg);font-weight:var(--mk-font-weight-semibold);white-space:nowrap}
.panel-title small,.task-header small{color:var(--mk-color-text-secondary)}
.actions{flex-wrap:wrap}
.rail-actions{display:grid;grid-template-columns:minmax(0,1fr);padding:8px}
.rail-actions button{padding-inline:4px}
.page-grid{display:grid;flex:1;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:max-content;gap:8px;align-content:start;min-height:0;padding:0 8px 8px;overflow:auto}
.page-tile{display:flex;flex-direction:column;min-width:0;border:var(--mk-border-width-default) solid var(--mk-color-border-subtle);border-radius:6px;background:var(--mk-color-bg-control)}
.page-tile--active{border-color:var(--mk-color-border-focus);outline:2px solid var(--mk-color-border-focus);outline-offset:-2px;background:var(--mk-color-bg-selected)}
.page-meta{display:grid;gap:2px;min-width:0;padding:5px 5px 4px;border-top:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.page-meta-heading{display:flex;align-items:center;gap:5px;min-width:0}
.page-id{flex:1;overflow-wrap:anywhere;font-size:var(--mk-font-size-xs);font-weight:var(--mk-font-weight-semibold)}
.page-tile--active .page-id{color:var(--mk-color-border-focus)}
.page-visual{position:relative;flex:none;width:100%;aspect-ratio:3/4;overflow:hidden;border-radius:5px 5px 0 0;background:var(--mk-color-bg-workspace)}
.page-visual > button{position:absolute;inset:0;min-height:0}
.page-mark-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--mk-color-status-success)}
.page-meta .mk-checkbox{gap:4px;min-height:24px;font-size:var(--mk-font-size-xs)}
.pagination{padding:8px;border-top:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.canvas-toolbar{display:flex;flex:none;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;min-height:44px;padding:4px 12px;border-bottom:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.canvas-toolbar small,.transport small{color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs)}
.canvas-stage{position:relative;display:grid;flex:1;place-items:center;min-height:0;padding:12px;overflow:hidden;background:var(--mk-color-bg-workspace)}
.film-frame{position:relative;max-width:100%;max-height:100%;overflow:hidden}
.film-frame::after{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 0 1px var(--mk-color-status-success);content:""}
.player{width:100%;height:100%;overflow:hidden}
.player.mark-composition-zoom{transform-origin:0 0}
.player :deep([data-preset-phase]){will-change:transform}
.player :deep([data-reveal-page]){will-change:transform}
.film-format{position:absolute;top:3px;left:3px;padding:2px 5px;border-radius:var(--mk-radius-sm);color:var(--mk-color-status-success);background:var(--mk-color-bg-panel);font-size:var(--mk-font-size-xs);pointer-events:none}

.player--transparent{
 --literature-checker-light:color-mix(in srgb,var(--mk-color-text-secondary) 76%,var(--mk-color-bg-panel));
 --literature-checker-dark:color-mix(in srgb,var(--mk-color-text-secondary) 46%,var(--mk-color-bg-panel));

 background:conic-gradient(var(--literature-checker-light) 25%,var(--literature-checker-dark) 0 50%,var(--literature-checker-light) 0 75%,var(--literature-checker-dark) 0) 0 0/18px 18px
}
.transport,.timeline{padding:4px 12px;color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs)}
.transport{flex:none;justify-content:space-between;flex-wrap:wrap;font-variant-numeric:tabular-nums}
.timeline{display:grid;flex:none;gap:4px}
.inspector-body{flex:1;min-height:0;padding:12px 14px;overflow:auto;overscroll-behavior:contain}
.parameter-group,.preset-group{display:grid;gap:8px}
.parameter-group + .parameter-group{margin-top:12px;padding-top:12px;border-top:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.parameter-group h2,.parameter-group h3{margin:0;font-size:var(--mk-font-size-sm);font-weight:var(--mk-font-weight-semibold)}
.preset-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.preset-card > button{justify-content:stretch;width:100%;height:100%;min-width:0;min-height:44px;padding:5px;text-align:left;white-space:normal;font-size:var(--mk-font-size-sm);line-height:1.3}
.preset-card--selected > button{border-color:var(--mk-color-border-focus);background:var(--mk-color-bg-selected)}
.preset-card :deep(.mk-button__label){width:100%}
.preset-label{display:grid;width:100%;min-width:0;gap:4px;overflow-wrap:anywhere}
.shot-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px}
.shot-row > button{min-height:30px}
.output-panel{flex:none;gap:6px;padding:10px 16px;border-top:var(--mk-border-width-default) solid var(--mk-color-border-subtle)}
.render-progress{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:8px;pointer-events:none}
.render-progress-card{box-sizing:border-box;display:grid;gap:7px;width:min(100%,340px);max-height:100%;overflow:auto;padding:9px 12px;border:1px solid var(--mk-color-border-default);border-radius:var(--mk-radius-sm);background:var(--mk-color-bg-panel);box-shadow:0 6px 24px rgb(0 0 0 / 19%);pointer-events:auto}
.render-progress-card .task-header{min-width:0;font-size:var(--mk-font-size-sm)}
.render-progress-card :deep(.mk-progress){height:8px;background:color-mix(in srgb,var(--mk-color-text-primary) 16%,var(--mk-color-bg-panel))}
.render-progress-card .task-header strong{overflow-wrap:anywhere}
.render-progress-card .task-header span{flex:none;font-variant-numeric:tabular-nums;color:var(--mk-color-action-primary)}
.render-progress-card > button{justify-self:end}
.inspector .render-task{display:grid;flex:0 1 auto;min-height:0;gap:6px;max-height:38%;padding:10px 14px;overflow:auto;border-top:var(--mk-border-width-default) solid var(--mk-color-border-subtle);background:var(--mk-color-bg-control);font-size:var(--mk-font-size-sm)}
.render-task .task-header{flex-wrap:wrap}
.render-task[data-state=complete] .task-header strong{color:var(--mk-color-status-success)}
.render-task[data-state=failed] .task-header strong,.render-task [role=alert]{color:var(--mk-color-status-error)}
.saved-result{color:var(--mk-color-status-success)}
.note{margin:0;color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs);line-height:var(--mk-line-height-relaxed)}
.status{display:flex;flex:none;min-height:1em;align-items:center;color:var(--mk-color-text-secondary);font-size:var(--mk-font-size-xs)}
.status--error{color:var(--mk-color-status-error)}
.section-context{margin-inline-start:4px;color:var(--mk-color-text-secondary);font-weight:var(--mk-font-weight-medium)}
.preset-current{overflow:hidden;text-overflow:ellipsis}
.preset-group > button{min-width:0}
.mark-style-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px}
.mark-color{display:flex;flex-direction:row;align-items:center;gap:8px}
.mark-detail{display:grid;gap:8px;min-width:0;padding:8px;border:var(--mk-border-width-default) solid var(--mk-color-border-subtle);border-radius:var(--mk-radius-sm);background:var(--mk-color-bg-workspace)}
#literature-shot-timing-toggle{position:relative;justify-content:flex-start;width:100%;padding-inline:4px 20px;color:var(--mk-color-text-primary);font-weight:var(--mk-font-weight-semibold)}
.timing-chevron{position:absolute;right:4px;color:var(--mk-color-text-secondary)}
.shot-row > button:first-child{justify-content:flex-start;min-width:0}
.shot-row > button:last-child{padding-inline:8px}
.shot-row--active > button:first-child{color:var(--mk-color-text-primary);background:var(--mk-color-bg-selected);box-shadow:inset 2px 0 var(--mk-color-border-focus)}
.page-visual > button:focus-visible{outline-offset:-2px}
.page-visual > button:hover:not(:disabled){background:transparent;box-shadow:inset 0 0 0 1px var(--mk-color-border-focus)}

.preset-card--selected > button:hover:not(:disabled){border-color:var(--mk-color-border-focus);background:var(--mk-color-bg-selected)}

</style>

<style>

/* 只收紧文献私有卡片中的共享控件子元素，不改组件契约。 */
.literature-page .page-visual .page-canvas{position:absolute;inset:0;min-height:0}
.literature-page .page-visual canvas{position:absolute;inset:0;height:100%}
.literature-page .page-tile .mk-checkbox__label{overflow-wrap:anywhere}
.literature-page .page-tile .mk-checkbox__indicator{width:14px;min-width:14px;height:14px}
.literature-page .page-tile .mk-checkbox__indicator:has(.stack-order-badge){flex:none;width:auto;height:auto;border:0;background:none}
.stack-order-badge{display:inline-grid;place-items:center;width:var(--badge-size);height:var(--badge-size);border-radius:50%;background:var(--paper-accent);color:var(--paper-accent-ink,var(--mk-color-text-on-action));font:600 11px/1 var(--paper-mono,monospace);font-variant-numeric:tabular-nums}
.stack-order-badge--empty{background:none;box-shadow:inset 0 0 0 1px var(--mk-color-border-strong)}
</style>
<style scoped src="./workstation.css"></style>
<style scoped src="./materials-bin.css"></style>
