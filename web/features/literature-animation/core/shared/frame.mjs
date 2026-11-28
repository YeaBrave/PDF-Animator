// 文献成片画幅：只解释输出比例，不改变源页比例或允许任意像素尺寸。
const frames = {'16:9':[1920,1080],'9:16':[1080,1920],'4:3':[1440,1080],'3:4':[1080,1440]};

export function resolveLiteratureFrame(input = {}) {
 if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('文献画面比例无效');
 const aspectRatio = input.frameAspectRatio === undefined ? '16:9' : input.frameAspectRatio;
 if (typeof aspectRatio !== 'string' || !Object.hasOwn(frames, aspectRatio)) throw Error('文献画面比例无效');
 const [width,height] = frames[aspectRatio];
 return {aspectRatio,width,height};
}


// Capture at twice the device scale for UHD without changing composition coordinates.
export function resolveLiteratureOutput(input = {}) {
 const {aspectRatio,width,height}=resolveLiteratureFrame(input);
 const quality=input.outputQuality===undefined?'1080':input.outputQuality;
 if(quality!=='1080'&&quality!=='4k')throw Error('视频质量无效');
 const scale=quality==='4k'?2:1;
 return {aspectRatio,width:width*scale,height:height*scale,quality};
}
