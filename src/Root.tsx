import { Composition, Folder } from "remotion";
import { BlankTemplate } from "./templates/Blank";
import { LiteratureMotion } from "./templates/LiteratureMotion";
import { LiteraturePreset, getPreset, getPresetTiming } from "./templates/LiteraturePresets";
import { getEntranceEnd, getLiteratureDuration } from "../shared/literature.mjs";
import { PdfShowcase, PdfShowcaseSchema } from "./templates/PdfShowcase";
import { z } from "zod";
import { getDuration } from '../shared/project.mjs';

// Calculate video duration dynamically based on props
const calculatePdfShowcaseMetadata = ({ props }: { props: z.infer<typeof PdfShowcaseSchema> }) => ({
  durationInFrames: getDuration(props),
});

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Folder name="Templates">
        <Composition
          id="LiteratureMotion"
          component={LiteratureMotion}
          calculateMetadata={({props}) => ({durationInFrames: getLiteratureDuration(props)})}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            src: '/demo.pdf', sourceKind: 'pdf', pages: [1, 2, 3, 4],
            entrance: 'up', background: 'dark', opacity: 'medium',
            cues: [{id: 'first', page: 1, start: getEntranceEnd(4) + 12,
              liftDuration: 42, holdDuration: 60, rect: null}],
          }}
        />
        <Composition
          id="LiteraturePreset"
          component={LiteraturePreset}
          calculateMetadata={({props}) => ({durationInFrames: getPresetTiming(getPreset(String(props.presetId??'00002370')),props).outputFrames})}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{src:'/demo.pdf',sourceKind:'pdf' as const,presetId:'00002370',pages:[1,2,3,4,5],background:'dark' as const,opacity:'medium' as const,
            focusCues:[{page:1,rect:{x:.12,y:.38,width:.56,height:.07},highlight:true}]}}
        />
        <Composition
          id="Blank"
          component={BlankTemplate}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="PdfShowcase"
          component={PdfShowcase}
          schema={PdfShowcaseSchema}
          calculateMetadata={calculatePdfShowcaseMetadata}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            src: '/demo.pdf',
            title: '把知识变成画面',
            subtitle: '让每一页，都有自己的出场方式',
            highlights: [1, 2, 3],
            pageTitles: {'1': '开始一个新的表达', '2': '建立阅读路径', '3': '让重点被看见'},
            pageDescriptions: {'1': '从静态纸页到动态叙事。', '2': '保留内容，让节奏服务于阅读。', '3': '用聚焦与转场组织你的故事。'},
            endingText: '感谢观看',
          }}
        />
      </Folder>
    </>
  );
};
