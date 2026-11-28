export type SceneType = 'stack' | 'focus' | 'switch' | 'fan';
export type CompositionScene = {type:'stack';duration:number} | {type:'focus'|'switch'|'fan';page:number;duration:number;title?:string};
export type ProjectScene = CompositionScene & {id:string};
export interface Project {
 version:1;name:string;title:string;subtitle:string;endingText:string;pdfAssetId:string;audioAssetId:string|null;audioVolume:number;
 pages:number[];pageTitles:Record<string,string>;pageDescriptions:Record<string,string>;script:ProjectScene[];
 output:{resolution:720|1080;fps:30;codec:'h264';crf:18|20|23};
}
export interface CompositionProps {
 src:string;title:string;subtitle:string;endingText:string;pages:number[];pageTitles:Record<string,string>;pageDescriptions:Record<string,string>;
 script:CompositionScene[];audioSrc?:string;audioVolume:number;
}
export interface ScriptInput { script?: Array<{type:SceneType;duration?:number;page?:number;title?:string}>; highlights?:number[];pages?:number[] }
export const LIMITS: Readonly<{maxPages:300;maxSelectedPages:30;maxScenes:60;minSceneFrames:30;maxSceneFrames:900;maxFrames:9000}>;
export const SCENE_DURATIONS: Readonly<{stack:60;focus:90;switch:90;fan:120}>;
export function createDefaultProject(pageCount:number,pdfAssetId:string):Project;
export function normalizeProject(input:unknown,options:{pageCount:number;assetIds?:Set<string>|string[]}):Project;
export function resolveScript(input?:ScriptInput):CompositionScene[];
export function getDuration(project:ScriptInput):number;
export function buildCompositionProps(project:Project,urls:{pdfUrl:string;audioUrl?:string|null}):CompositionProps;
