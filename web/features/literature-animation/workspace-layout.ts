import {computed, onBeforeUnmount, ref, watch} from 'vue';

export const defaultWorkspaceSizes={pages:304, inspector:332, timeline:164};
export const minimumWorkspaceSizes={pages:232, inspector:252, timeline:132};
export type WorkspacePane=keyof typeof defaultWorkspaceSizes;
type Sizes=Record<WorkspacePane,number>;
const storageKey='literature-workspace-layout-v1',themeKey='literature-workspace-theme';
const constrain=(value:number,min:number,max:number)=>Math.round(Math.max(min,Math.min(max,value)));

function read(key:string){
 try{return localStorage.getItem(key);}catch{return null;}
}
function write(key:string,value:string){
 try{localStorage.setItem(key,value);}catch{/* The active workspace still works without persistence. */}
}
function restoreSizes():Sizes{
 try{
  const data=JSON.parse(read(storageKey)??'{}');
  return Object.fromEntries(Object.entries(defaultWorkspaceSizes).map(([key,value])=>{
   const pane=key as WorkspacePane,saved=data?.[key];
   return [pane,Number.isFinite(saved)?constrain(saved,minimumWorkspaceSizes[pane],pane==='timeline'?1400:720):value];
  })) as Sizes;
 }catch{return {...defaultWorkspaceSizes};}
}
export function fitWorkspace(preferred:Sizes, width:number,height:number){
 const min=minimumWorkspaceSizes;
 const available=Math.max(min.pages+min.inspector,width-44-376);
 // Fit both side panes without allowing them to squeeze the canvas below its working width.
 const pages=constrain(preferred.pages,min.pages,Math.min(720,available-min.inspector));
 const inspector=constrain(preferred.inspector,min.inspector,Math.min(720,available-pages));
 const timelineMax=Math.max(min.timeline,height-292);
 const timeline=constrain(preferred.timeline,min.timeline,timelineMax);
 return {
  sizes:{pages,inspector,timeline},
  limits:{pages:Math.min(720,available-inspector),inspector:Math.min(720,available-pages),timeline:timelineMax},
 };
}
export function useWorkspaceLayout(){
 const workspaceRoot=ref<HTMLElement>();
 const box=ref({width:1440,height:900});
 const preferences=ref(restoreSizes());
 const layout=computed(()=>fitWorkspace(preferences.value,box.value.width,box.value.height));
 const workspaceStyle=computed(()=>({
  '--pages-width':layout.value.sizes.pages+'px',
  '--inspector-width':layout.value.sizes.inspector+'px',
  '--timeline-height':layout.value.sizes.timeline+'px',
 }));
 let observer:ResizeObserver|undefined;
 function measure(){
  const node=workspaceRoot.value;
  if(node?.clientWidth&&node.clientHeight)box.value={width:node.clientWidth,height:node.clientHeight};
 }
 watch(workspaceRoot,node=>{
  observer?.disconnect();
  if(node&&typeof ResizeObserver!=='undefined'){
   observer=new ResizeObserver(measure);observer.observe(node);
  }
  measure();
 },{flush:'post'});
 onBeforeUnmount(()=>observer?.disconnect());
 function resizeWorkspace(pane:WorkspacePane,value:number,commit=true){
  const size=constrain(value,minimumWorkspaceSizes[pane],layout.value.limits[pane]);
  if(size!==layout.value.sizes[pane]){
   preferences.value={...preferences.value,[pane]:size};
  }
  if(commit)write(storageKey,JSON.stringify(preferences.value));
 }
 const theme=ref<'dark'|'light'>(read(themeKey)==='light'?'light':'dark');
 watch(theme,value=>{
  document.documentElement.dataset.theme=value;
  document.documentElement.style.colorScheme=value;
  write(themeKey,value);
 },{immediate:true});
 function toggleTheme(){theme.value=theme.value==='dark'?'light':'dark';}
 return {workspaceRoot,workspaceStyle,layout,resizeWorkspace,theme,toggleTheme};
}

const thumbnailZoomKey='literature-thumbnail-zoom';
export const thumbnailZoomLimits={min:70,max:300,step:5};

export function useThumbnailLayout(){
 const saved=Number(read(thumbnailZoomKey));
 const thumbnailZoom=ref(saved&&Number.isFinite(saved)?constrain(saved,thumbnailZoomLimits.min,thumbnailZoomLimits.max):100);
 const thumbnailWidth=computed(()=>Math.round(126*thumbnailZoom.value/100));
 const thumbnailRasterWidth=ref(thumbnailWidth.value);
 const thumbnailDpr=Math.min(2,window.devicePixelRatio||1);
 const thumbnailGrid=ref<HTMLElement>();
 const thumbnailStyle=computed(()=>({'--thumbnail-width':thumbnailWidth.value+'px'}));
 let observer:ResizeObserver|undefined,timer:ReturnType<typeof setTimeout>|undefined,resizing=false;
 function queueThumbnailRaster(){
  clearTimeout(timer);
  if(resizing)return;
  timer=setTimeout(()=>{
   const width=thumbnailGrid.value?.querySelector<HTMLElement>('.page-visual')?.clientWidth;
   if(width)thumbnailRasterWidth.value=width;
  },170);
 }
 function setThumbnailResizing(active:boolean){
  // The responsive grid follows each drag frame; keep the old bitmaps until it settles.
  resizing=active;
  queueThumbnailRaster();
 }
 function persistThumbnailZoom(){write(thumbnailZoomKey,String(thumbnailZoom.value));}
 watch(thumbnailZoom,queueThumbnailRaster,{flush:'post'});
 watch(thumbnailGrid,node=>{
  observer?.disconnect();
  if(node&&typeof ResizeObserver!=='undefined'){
   observer=new ResizeObserver(queueThumbnailRaster);observer.observe(node);
  }
  queueThumbnailRaster();
 },{flush:'post'});
 onBeforeUnmount(()=>{observer?.disconnect();clearTimeout(timer);});
 return {thumbnailZoom,thumbnailGrid,thumbnailStyle,thumbnailRasterWidth,thumbnailDpr,setThumbnailResizing,persistThumbnailZoom};
}
