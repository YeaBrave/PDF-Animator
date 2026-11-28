import {json,request} from './literature-web-api';

export function readUserData(_key:'literatureAnimationState'):Promise<unknown>{
 return request('/state');
}

export function saveUserData(_key:'literatureAnimationState',value:unknown):Promise<void>{
 return request('/state',json('PUT',value));
}
