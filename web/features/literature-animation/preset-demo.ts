export const presetPaperRatio=595.276/841.89;
export const presetPaper=(page:number)=>'/literature-animation/preset-demo/page-'+((page-1)%4+1)+'.png';
export const presetPaperRatios=(pages:readonly number[])=>Object.fromEntries(pages.map(page=>[page,presetPaperRatio]));
