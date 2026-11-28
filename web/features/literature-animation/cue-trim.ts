import {updateEditorShot,type EditorProject,type EditorShot} from './core/shared/literature-v3.mjs';
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
export function trimEditorCue(p:EditorProject,shot:EditorShot,side:'left'|'right',delta:number){
 if(!p.shots.some(s=>s.id===shot.id))return p;
 const total=shot.liftDuration+shot.holdDuration,n=clamp(total+Math.round(delta)*(side==='left'?-1:1),24,330);
 const liftDuration=clamp(Math.round(shot.liftDuration*n/total),Math.max(24,n-180),Math.min(150,n));
 return updateEditorShot(p,shot.id,{liftDuration,holdDuration:n-liftDuration});
}
