import {request} from './literature-web-api';
export type UpdateStatus={version:string;latestVersion?:string;status:'current'|'available'|'offline';releaseUrl:string;guideUrl:string;checkedAt:string};
export const checkForUpdates=(force=false)=>request<UpdateStatus>('/updates'+(force?'?force=1':''));
