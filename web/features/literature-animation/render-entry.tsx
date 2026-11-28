/** @jsxRuntime automatic @jsxImportSource react */
// 文献专属离线Composition：与宿主预览复用同一LiteraturePreset及60fps时间契约。
import {Composition,registerRoot} from 'remotion';
import {LiteraturePreset,getPreset,getPresetTiming,type LiteraturePresetProps} from './core/src/templates/LiteraturePresets';
import {resolveLiteratureFrame} from './core/shared/frame.mjs';
registerRoot(()=> <Composition id="LiteraturePreset" component={LiteraturePreset} fps={60} width={1920} height={1080} defaultProps={{src:'',pages:[1],presetId:'00002370',sourceKind:'image',focusCues:[]}} calculateMetadata={({props}:{props:LiteraturePresetProps})=>{const {width,height}=resolveLiteratureFrame(props);return {width,height,durationInFrames:getPresetTiming(getPreset(props.presetId),props).outputFrames};}}/>);
