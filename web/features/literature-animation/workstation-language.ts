import {ref,watch} from 'vue';
import translations from './workstation-translations.json';

export type Language='en'|'zh'|'ja'|'de'|'fr'|'es';
export const languages:readonly {value:Language;label:string}[]=[{value:'en',label:'English'},{value:'zh',label:'简体中文'},{value:'ja',label:'日本語'},{value:'de',label:'Deutsch'},{value:'fr',label:'Français'},{value:'es',label:'Español'}];
const key='literature-language';
const read=():Language=>{try{const saved=localStorage.getItem(key);return languages.some(l=>l.value===saved)?saved as Language:'en';}catch{return 'en';}};
export const locale=ref<Language>(read());

const entries:Record<string,string>={
 "检查更新":"Check for updates","正在检查更新…":"Checking for updates…","已是最新版本":"Up to date","暂时无法检查更新，可稍后重试":"Updates unavailable; retry later","发现新版本":"New version available","查看更新说明":"Release notes","更新本地网页版":"Update the local web app","版本":"Version","全选":"Select all","反选":"Invert selection","素材管理":"Manage sources","素材已移除，可继续导入新文件。":"Sources removed. Import more files to continue.","选择页面后即可预览":"Select pages to preview","全选或勾选左侧素材，开始编排。":"Select all or check pages in the library to start arranging.","删除所选素材？":"Remove selected sources?","更改选页并移除关联标注？":"Change selected pages and remove their annotations?","原文件保持不变；相关标注会一同移除，可撤销恢复。":"Original files stay unchanged. Related annotations are removed too; Undo restores them.","确认":"Confirm","取消":"Cancel","请至少选择一页后导出。":"Select at least one page before exporting.",
 '定位即播放':'Snap to the mark','开启后镜头直接定位到标注，不再先飞行一段':'Place the camera on the mark instead of lifting into it','单个预设最多编排 15 页，请先取消一页':'A preset arranges at most 15 pages; clear one first','单个预设最多编排 15 页，已选前 15 页':'A preset arranges at most 15 pages; the first 15 were kept',
'开源主页':'Open source homepage','开源':'Open source','画布':'Canvas','工具':'Tools',
 '拖动标注移动 · Shift 强制绘制 · 滚轮缩放 · 中键平移':'Drag a mark to move · Shift to draw over it · Scroll to zoom · Middle-drag to pan', '遮罩颜色':'Mask color','整页遮罩':'Page mask','本页暂无标注':'No annotations on this page','字号':'Type size','颜色':'Color','描边':'Outline','描边粗细':'Stroke width','羽化':'Feather','调整片段左边界':'Adjust clip start','调整片段右边界':'Adjust clip end',
 '显示文件位置':'Show file in folder','请在 macOS 或 Windows 本地工作台使用系统保存对话框。':'Use the local workspace Save dialog on macOS or Windows.', '导入PDF/jpeg/png/svg/':'Import PDF/jpeg/png/svg/', '选框':'Box','箭头':'Arrow','文字':'Text','聚光灯':'Spotlight','序号':'Number','文字内容':'Text content','标注工具':'Annotation tools',
 '拖动已选页面调整入场顺序，或按 Alt 加方向键':'Drag selected pages to reorder, or use Alt + arrow keys.',
 '左键标注 · 滚轮缩放 · 中键平移 · 播放或时间轴返回':'Draw with the left button · Wheel to zoom · Middle-drag to pan · Play or seek to return',
 '滚轮缩放 · 拖动平移 · 点击工具开始标注':'Scroll to zoom · Drag to pan · Pick a tool to annotate',
 '点击左侧页面以放大、平移并标注。':'Click a page in the library to zoom, pan, and annotate.',
 '请选择独立的静态 SVG 图片。':'Choose a standalone static SVG image.',
 '文献动效':'Literature Motion','文献动效工作台':'Literature Motion Workspace',
 '文献页序':'Literature page order','页序':'Page order','页':'pages',
 '语言':'Language','切换到英文':'Switch to English','切换到中文':'Switch to Chinese',
 '浅色主题':'Light theme','切换到深色主题':'Switch to dark theme','切换到浅色主题':'Switch to light theme',
 '调整页序栏宽度':'Resize page-order panel','调整参数栏宽度':'Resize parameters panel','调整时间轴高度':'Resize timeline',
 '导入文献':'Import document','导入图片序列':'Import image sequence',
 '缩略图缩放':'Thumbnail zoom',
 '导入 PDF 或图片序列后，在这里查看和排列页面。':'Import a PDF or image sequence to view and arrange its pages here.',
 '堆叠排序':'Stack order','有标注':'Contains annotations','上一组':'Previous group','下一组':'Next group',
 '文献画布与时间轴':'Literature canvas and timeline','文献标注工具':'Literature annotation tools','预览':'Preview',
 '框选高亮':'Highlight','框选下划线':'Underline','画下划线':'Underline','返回编排':'Back to timeline',
 '画幅':'Aspect ratio','画幅比例':'Aspect ratio','画面比例':'Aspect ratio','成片':'Output',
 '未参与堆叠排序':'Not in stack','正在读取文献…':'Reading document…','草稿尚未恢复':'Draft not restored',
 '等待导入素材':'No source imported','原草稿已保留，请重新读取后再编辑。':'The original draft was kept. Reload it before editing.',
 '从页序栏导入素材后即可预览。':'Import a document or image sequence from the Page order panel to start.',
 '重新读取草稿':'Reload draft','首帧':'First frame','暂停':'Pause','播放':'Play','秒':'sec','帧':'frames',
 '镜头时间轴':'Shot timeline','聚焦镜头时间轴':'Focus shot timeline','点击或拖动刻度定位播放头':'Click or drag the ruler to move the playhead',
 '文献播放位置':'Playhead position','文献堆叠入场':'Document stack entrance','离场':'Exit',
 '文献导出任务':'Export task','可继续编辑，切换模块后导出在后台继续。':'You can keep editing while the video exports in the background.',
 '视频生成后保存失败，恢复资料已保留。请检查磁盘后重试。':'The video rendered but could not be saved. Recovery files were kept. Check the disk and try again.',
 '正在停止…':'Stopping…','取消导出':'Cancel export','已开始下载':'Download started','视频已保存':'Video saved',
 '保存视频':'Save video','在访达中显示生成文件':'Show rendered file in Finder','已保存至：':'Saved to:',
 '文献参数':'Literature controls','参数':'Controls','运镜预设':'Camera preset',
 '本页标注':'Page annotations','尚无标注。可在画布上方框选高亮或下划线。':'No annotations yet. Use Highlight or Underline above the canvas.',
 '删除':'Delete','标注样式':'Annotation style','不透明度与粗细':'Opacity and weight','不透明度':'Opacity',
 '标注不透明度':'Annotation opacity','线条粗细':'Line weight','下划线粗细':'Underline weight',
 '拖边缘调时长 · 拖片段换顺序 · 自动贴合':'Drag edges to retime · Move clips to reorder · Magnetic snap','抽页':'Page lift','镜头时长':'Shot duration','缓速抽页':'Page lift','停留':'Hold','输出':'Output',
 '视频质量':'Video quality','导出背景':'Export background','深色':'Dark','浅色':'Light',
 '透明通道（MOV · ProRes 4444）':'Alpha channel (MOV · ProRes 4444)','MOV · ProRes 4444 · 透明':'MOV · ProRes 4444 · Alpha',
 '导出视频':'Export video','正在选择保存位置…':'Choosing save location…','重新检查':'Check again',
 '渲染环境未就绪，请到环境检查核对文献依赖。':'The render environment is not ready. Check its dependencies and retry.',
 '移除此页及高亮镜头？':'Remove this page and its focus shots?','移除这一页':'Remove page','保留':'Keep',
 '草稿尚未保存':'Draft not saved','离开':'Leave','继续编辑':'Keep editing',
 '本次保存失败，原工程未覆盖。离开会丢失尚未保存的修改。':'The original project was not overwritten. Leaving will discard unsaved changes.',
 '导入素材后可设置运镜和标注。':'Import a source to choose camera motion and edit annotations.',
 '完整页面框选':'Annotate full page','原页划线':'Underline source page',
 '滚轮缩放原页，中键拖动平移，左键框选，Home完整适配，Escape返回编排':'Scroll to zoom, middle-drag to pan, left-drag to highlight, Home to fit, Escape to return',
 '滚轮缩放原页，中键拖动平移，左键拖动划线，Home完整适配，Escape返回编排':'Scroll to zoom, middle-drag to pan, left-drag to underline, Home to fit, Escape to return',
 '左键框选 · 滚轮缩放 · 中键平移 · Esc 返回':'Left-drag to highlight · Scroll to zoom · Middle-drag to pan · Esc to return',
 '左键拖动划线 · 滚轮缩放 · 中键平移 · Esc 返回':'Left-drag to underline · Scroll to zoom · Middle-drag to pan · Esc to return',
 '下划线':'Underline','高亮':'Highlight','下一条':'Next','选中':'Selected',
 '读取草稿…':'Reading draft…','等待导出':'Waiting to export','正在保存…':'Saving…','草稿已保存':'Draft saved',
 '保存失败，原记录保留':'Save failed; the original record was kept','待保存…':'Unsaved changes…','草稿已恢复':'Draft restored',
 '等待导入文献':'Waiting for a document','草稿未恢复，原记录保留':'Draft not restored; the original record was kept',
 '请至少保留一页':'Keep at least one page.','素材尚未就绪':'The source is not ready.',
 '请先导入文献':'Import a document first.','请等待当前读取、提交或保存完成后离开':'Wait for the current read, submission, or save to finish before leaving.',
 '文献已导入；堆叠排序按勾选顺序确定，无框页不生成聚焦镜头。':'Document imported. Pages stack in selection order; only annotated pages get focus shots.',
 '纸摞揭页':'Stack reveal','法规左摞 · 上部条款':'Left statute stack · Top clauses',
 '法规右摞 · 旋退揭页':'Right statute stack · Rotating reveal','法规左摞 · 下段聚焦':'Left statute stack · Lower focus',
 '资料墙 · 斜页接力':'Document wall · Diagonal sequence','说明书 · 横排巡读':'Manual · Horizontal scan',
 '论文窄列 · 图表接入':'Narrow article · Figure entry','病历资料 · 四边铺陈':'Medical records · Four-edge spread',
 '专利散入 · 遮挡揭露':'Patent scatter · Uncover','说明书拼贴 · 段落推近':'Manual collage · Paragraph push-in',
 '横向资料带 · 图表特写':'Horizontal spread · Figure close-up','期刊页阵 · 中央图像':'Journal array · Central image',
 '方法纸摞 · 旋转下退':'Method stack · Rotating exit',
 '页面画布初始化失败，请关闭框选后重试。':'The canvas could not initialize. Close the annotation tool and retry.',
 '页面读取失败，请关闭框选后重试。':'The page could not be read. Close the annotation tool and retry.',
 '聚焦镜头须遵循堆叠排序':'Focus shots must follow the entry stack order.',
 'PDF 没有可用页面。':'The PDF contains no usable pages.','PDF读取失败，请重新选择文件':'Could not read the PDF. Select the file again.',
 'PDF读取超时，请重新导出或拆分文档后重试。':'The PDF took too long to read. Re-export it or split it into smaller files.',
 'PDF需要密码，请先导出无密码副本。':'This PDF requires a password. Export an unlocked copy first.',
 'PDF 损坏或格式不受支持，请重新导出后上传':'The PDF is damaged or unsupported. Re-export it and upload again.',
 'PDF 页数需要在 1–300 页之间':'The PDF must contain between 1 and 300 pages.',
 '请选择有效的 PDF 文件':'Select a valid PDF.','PDF 正在读取':'Reading PDF',
 '图片尺寸无效或超过4000万像素，请缩小后重试。':'The image is invalid or exceeds 40 megapixels. Resize it and retry.',
 '图片序列总量超过3GB，请减少后重试。':'The image sequence exceeds 3 GB. Reduce its total file size and retry.',
 '图片画布初始化失败':'The image canvas could not initialize.','图片读取超时，请重新选择文件。':'Reading the image timed out. Select the file again.',
 '上次成片已不在原位置，请重新导出。':'The previous render is no longer at its original location. Export again.',
 '上次渲染被中断，请重新导出。':'The last render was interrupted. Export again.',
 '上次结果记录损坏，原文件保留。':'The last render record is damaged. The original file was kept.',
 '保存最近导出记录失败，当前结果保留。':'Could not save the last export record. The current output was kept.',
 '写入所选位置失败，已保留成片，请使用「保存视频」重试。':'Could not write to the chosen location. The render was kept; use Save video to retry.',
 '另一实例正在导出文献，请等待完成。':'Another instance is exporting. Wait for it to finish.',
 '已取消，工程保留，可重新导出。':'Export cancelled. Your project was kept and can be exported again.',
 '已存素材校验不一致，原资料保留。':'Saved source validation failed. The original source was kept.',
 '已存素材页数或类型不符，原工程保留，请重新选择素材。':'The saved source no longer matches its page count or type. Your project was kept; select the source again.',
 '已有文献正在导出，请取消或等待完成。':'An export is already running. Wait for it to finish or cancel it.',
 '当前系统不支持在访达中显示，请使用下载。':'Finder is unavailable on this system. Use Download instead.',
 '成片不存在，请重新导出。':'The output no longer exists. Export again.','成片内容改变，请重新导出。':'The output contents changed. Export again.',
 '成片发布失败，已保留任务副本。':'The output could not be published. The render files were kept.',
 '成片地址无效，请重新导出。':'The output address is invalid. Export again.','成片已不可用，请重新导出。':'The output is unavailable. Export again.',
 '成片读取失败，请重试保存。':'The output could not be read. Try saving again.',
 '文件为空':'The file is empty.','文件名格式无效':'The file name is invalid.','文件身份无效，原资料保留。':'The file identity is invalid. The original source was kept.',
 '文献PDF上限50MiB':'PDF files are limited to 50 MiB.','文献图片上限30MiB':'Image files are limited to 30 MiB.',
 '文献任务仍在清理，请稍候重试。':'The previous export is still cleaning up. Try again shortly.',
 '文献导出请求无效。':'The export request is invalid.',
 '文献工程不完整或素材不属于当前工作台，请重新导入后重试。':'The project is incomplete or its source is outside this workspace. Re-import the source.',
 '文献工程读取失败，原记录保留。':'The project could not be read. The original record was kept.',
 '文献构图资源校验失败，请恢复 layout-v4 后重试。':'Composition validation failed. Restore layout-v4 and retry.',
 '文献渲染环境已就绪':'Render environment ready',
 '文献渲染至少需要4GB可用空间，请释放后重试。':'Export requires at least 4 GB of free disk space. Free up space and retry.',
 '文献渲染需要本机 Chrome、Remotion 和 FFprobe；请检查后重试。':'Export requires local Chrome, Remotion, and FFprobe. Check the installation and retry.',
 '文献素材内容与格式不一致':'The source contents do not match its file format.',
 '文献素材尺寸过大或无效':'The source dimensions are too large or invalid.',
 '文献草稿或工程列表无效。':'The draft or project list is invalid.',
 '文献视频最长5分钟，请减少页数或聚焦时长。':'Videos can be at most five minutes. Reduce the page count or focus duration.',
 '本地工作台正在关闭。':'The local workspace is closing.',
 '本地服务会话无效，请刷新后重试。':'The local service session is invalid. Reload and retry.',
 '本地服务未就绪，请刷新后重试。':'The local service is not ready. Reload and retry.',
 '正在切换兼容渲染':'Switching to compatible rendering','正在准备文献渲染':'Preparing export','正在取消':'Cancelling',
 '清理文献任务失败，任务副本保留。':'Export cleanup failed. The render files were kept.',
 '渲染任务异常，请重试。':'The render task failed. Please retry.',
 '渲染超过6小时，已停止，请缩短工程后重试。':'The render stopped after six hours. Shorten the project and retry.',
 '渲染进程意外退出，请检查运行环境后重试。':'The render process stopped unexpectedly. Check the environment and retry.',
 '生成视频不完整，请重试。':'The rendered video is incomplete. Try again.',
 '生成视频读回不符，已保留现场。':'The rendered video did not match verification. Diagnostic files were kept.',
 '目标文件已存在。请选择新文件名，原文件不会被覆盖。':'A file with this name already exists. Choose another name; the existing file will not be overwritten.',
 '图片素材解码失败，请重新导出。':'Could not decode the image. Export it again and retry.','正在生成':'Rendering','素材不存在，请重新导入。':'The source is missing. Import it again.','素材内容改变，请重新导入。':'The source contents changed. Import it again.',
 '素材副本SHA核验失败，原件未改动':'The source copy failed its checksum. The original was not changed.',
 '素材已释放':'The source has been released.','素材总大小不得超过3 GiB。':'The source cannot exceed 3 GiB in total.',
 '素材格式不受支持，请选择 PDF、PNG、JPEG 或 WebP。':'Unsupported source format. Select a PDF, PNG, JPEG, or WebP.',
 '素材身份校验失败，请重新导入。':'Source identity validation failed. Import it again.',
 '视频已保存到所选位置':'Video saved to the selected location','视频已生成':'Video rendered','视频质量无效':'Invalid video quality.',
 '请先选择视频保存路径，再开始导出。':'Choose where to save the video before exporting.',
 '请选择 PDF、PNG、JPG 或 WebP 文件':'Select a PDF, PNG, JPEG, or WebP file.',
 '请在 macOS 本地工作台使用系统保存对话框。':'Use the system Save dialog on the local macOS workspace.',
 '未能打开系统保存对话框，请重试。':'The system Save dialog could not open. Try again.',
 '所选文件夹不可访问，请重新选择。':'The selected folder cannot be accessed. Choose a different folder.',
 '导出位置已经变更。':'The export destination has changed.','导出写入校验失败。':'The saved export could not be verified.',
 '已选位置的成片读回不符。':'The output at the selected destination did not match verification.',
 '页码超出范围':'The page number is out of range.','页面画布初始化失败':'The page canvas could not initialize.',
 '页面预览尺寸无效，请重新打开框选。':'The preview size is invalid. Reopen the annotation tool.',
 '页面预览尺寸过大，请缩小查看比例后重试。':'The preview is too large. Zoom out and retry.',
 '准备渲染资源':'Preparing render assets','合成视频':'Muxing video','逐帧生成视频':'Rendering frames','检查视频':'Verifying video',
 '视频已生成，正在保存':'Video rendered; saving…','渲染失败，请检查文献文件与已登记渲染环境后重试。':'Render failed. Check the source files and render environment, then retry.',
 '文献素材校验失败，请重新导入。':'Source verification failed. Import the document again.',
 '许可媒体服务器':'Preparing media','素材核验':'Checking source','准备素材':'Preparing media','计算文献镜头':'Calculating shots',
 '读取文献构图':'Loading composition','渲染文献动效':'Rendering motion','解码核验成片':'Verifying output','完成':'Complete',
};

type Values=Record<string,string|number>;
export function tr(english:string,values:Values={}):string{
 const target=locale.value;
 const text=target==='zh'?english:target==='en'?english:(translations as Record<string,Partial<Record<Language,string>>>)[english]?.[target]??english;
 return text.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??'{'+name+'}'));
}

const formats:[RegExp,(...values:string[])=>string][]=[
 [/^查看第(\d+)页$/,n=>tr('View page {n}',{n})],
 [/^PDF 第(\d+) 页$/,n=>tr('PDF page {n}',{n})],
 [/^图片 (\d+)$/,n=>tr('Image {n}',{n})],
 [/^文献第(\d+)页$/,n=>tr('Document page {n}',{n})],
 [/^正在读取第(\d+)页…$/,n=>tr('Loading page {n}…',{n})],
 [/^第(\d+)页：堆叠排序第(\d+)位$/,(n,i)=>tr('Page {n}: Stack position {i}',{n,i})],
 [/^第(\d+)页：堆叠排序$/,n=>tr('Page {n}: Stack order',{n})],
 [/^第(\d+)页的高亮镜头将一同移除，其他页和镜头保持不变。$/,n=>tr('Page {n}’s focus shots will also be removed. Other pages and shots will not change.',{n})],
 [/^第(\d+)页 · (高亮|下划线|选框|箭头|文字|聚光灯|序号)(\d+)$/,(n,mark,i)=>tr('Page {n} · {mark} {i}',{n,mark:ui(mark),i})],
 [/^第(\d+)页$/,n=>tr('Page {n}',{n})],
 [/^堆叠排序 (\d+)$/,n=>tr('Stack {n}',{n})],
 [/^(\d+) 条标注$/,n=>tr(n==='1'?'{n} annotation':'{n} annotations',{n})],
 [/^(\d+) 条聚焦镜头$/,n=>tr(n==='1'?'{n} focus shot':'{n} focus shots',{n})],
 [/^运镜预设：(.*)$/,name=>tr('Camera preset: {name}',{name:ui(name)})],
 [/^删除(高亮|下划线|选框|箭头|文字|聚光灯|序号) (\d+)$/,(mark,i)=>tr('Delete {mark} {i}',{mark:ui(mark),i})],
 [/^(高亮|下划线|选框|箭头|文字|聚光灯|序号)颜色$/,mark=>tr('{mark} color',{mark:ui(mark)})],
 [/^(下一条|选中)(高亮|下划线|选框|箭头|文字|聚光灯|序号)$/,(which,mark)=>tr('{which} {mark}',{which:ui(which),mark:ui(mark)})],
 [/^文献堆叠入场 (.*)$/,value=>tr('Document stack entrance {value}',{value})],
 [/^堆叠排序 (.*)$/,value=>tr('Stack {value}',{value})],
 [/^(\d+(?:\.\d+)?) 秒$/,n=>tr('{n} sec',{n})],
 [/^(\d+) 帧$/,n=>tr(n==='1'?'{n} frame':'{n} frames',{n})],
 [/^页高 (\d+(?:\.\d+)?)%$/,n=>tr('{n}% of page height',{n})],
 [/^请选择有效的 (\.mp4|\.mov) 文件名。$/,ext=>tr('Choose a valid {ext} file name.',{ext})],
 [/^请选择非空文件；(PDF|图片)上限 (\d+) MiB。$/,(source,n)=>tr('Choose a non-empty file. The {source} limit is {n} MiB.',{source:source==='PDF'?'PDF':tr('image'),n})],
];

export function ui(value:string):string{
 if(locale.value==='zh'||!value)return value;
 if(Object.prototype.hasOwnProperty.call(entries,value))return tr(entries[value]);
 for(const [re,format] of formats){const match=re.exec(value);if(match)return format(...match.slice(1));}
 return tr(value);
}

export function message(value:string):string{
 if(value==='聚焦镜头须遵循入摞页序')value='聚焦镜头须遵循堆叠排序';
 const translated=ui(value);
 if(locale.value!=='zh'&&translated===value&&/\p{Script=Han}/u.test(value)){
  return tr('The workspace could not complete this operation. Retry, or switch to Chinese for the original error message.');
 }
 return translated;
}

watch(locale,value=>{
 if(typeof document!=='undefined'){
  document.documentElement.lang=value==='zh'?'zh-CN':value;
  document.title=ui('文献动效工作台');
 }
 try{localStorage.setItem(key,value);}catch{/* Storage may be disabled. */}
},{flush:'sync',immediate:true});
