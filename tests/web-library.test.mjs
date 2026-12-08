import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditorProject,normalizeEditorProject,reconcileEditorPages,removeEditorPages,availableEditorPages,getEditorDuration} from '../web/features/literature-animation/core/shared/literature-v3.mjs';

test('library removal is non-destructive, retains identities and accepts an empty editable draft',()=>{
 const old=createEditorProject(4,'source');
 const withMark={...old,shots:[{id:'mark',page:2,start:20,liftDuration:45,holdDuration:30,rect:{x:.1,y:.1,width:.3,height:.1}}]};
 const changed=removeEditorPages(withMark,[2]);
 assert.deepEqual(changed.removedPages,[2]);assert.deepEqual(changed.pages,[1,3,4]);assert.equal(changed.shots.length,0);
 assert.deepEqual(old.pages,[1,2,3,4]);
 const normalized=normalizeEditorProject(changed,{pageCount:4});assert.deepEqual(availableEditorPages(normalized,4),[1,3,4]);
 const empty=normalizeEditorProject(reconcileEditorPages(normalized,[]),{pageCount:4});assert.deepEqual(empty.pages,[]);assert.equal(getEditorDuration(empty),1);
 const deleted=normalizeEditorProject(removeEditorPages(normalized,[1,3,4]),{pageCount:4});assert.deepEqual(availableEditorPages(deleted,4),[]);
 const appended=normalizeEditorProject({...deleted,sourceKind:'mixed',pages:[5,6]},{pageCount:6});assert.deepEqual(availableEditorPages(appended,6),[5,6]);
 assert.throws(()=>normalizeEditorProject({...old,removedPages:[2]},{pageCount:4}));
 assert.throws(()=>normalizeEditorProject({...old,removedPages:[5]},{pageCount:4}));
 assert.deepEqual(normalizeEditorProject(old,{pageCount:4}),old);
});

test('undo restores the selected page group using the restored library mask',async()=>{
 const old=createEditorProject(35,'source');
 const changed=removeEditorPages(old,Array.from({length:20},(_,i)=>i+1));
 const selectedPage=35;
 assert.equal(Math.floor(availableEditorPages(changed,35).indexOf(selectedPage)/20),0);
 assert.equal(Math.floor(availableEditorPages(old,35).indexOf(selectedPage)/20),1);
 const {readFile}=await import('node:fs/promises');
 const component=await readFile(new URL('../web/features/literature-animation/LiteratureAnimationPage.vue',import.meta.url),'utf8');
 assert(component.includes('pageGroup.value=Math.max(0,Math.floor(availableEditorPages(old.p,session.value?.source.pageCount??0).indexOf(old.page)/20))'));
});
